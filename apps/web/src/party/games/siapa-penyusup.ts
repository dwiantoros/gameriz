// Siapa Penyusup: setiap pemain melihat kata rahasia di HP-nya. Satu pemain (dua bila 8 orang atau lebih) adalah
// penyusup yang mendapat kata mirip tapi berbeda, dan tidak tahu dirinya penyusup. Bergiliran, tiap pemain mengetik
// satu kata petunjuk; setelah diskusi singkat, semua memilih siapa penyusupnya. Penyusup yang tertangkap masih bisa
// mencuri kemenangan dengan menebak kata warga.
import type * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { Phases, Studio, lev, norm } from '../studio';
import { esc, pick, rankBy, shuffle, type GameCtx, type KitDef, type KitGame, type KPlayer, type Result } from '../types';
import { PAIRS, tr } from '../words';

type Ph = 'reveal' | 'clue' | 'discuss' | 'vote' | 'show' | 'guess' | 'end';

class Penyusup implements KitGame {
  studio: Studio;
  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  done = false;
  private ph = new Phases<Ph>('reveal', 8);
  private round = 0;
  private rounds: number;
  private clueRounds: number;
  private word = '';
  private fake = '';
  private imp = new Set<string>();
  private order: KPlayer[] = [];
  private turn = 0;
  private clues: { p: KPlayer; w: string; r: number }[] = [];
  private votes = new Map<string, string>();
  private out: KPlayer | null = null;
  private caught = false;
  private stole = false;
  private pts = new Map<string, number>();
  private used = new Set<number>();
  private dirty = true;
  private lastSec = -1;
  private msg = '';

  constructor(private ctx: GameCtx) {
    this.studio = new Studio(ctx, ctx.players, '#5b1e5e');
    this.scene = this.studio.scene;
    this.cam = this.studio.cam;
    this.rounds = ctx.opt('rounds') || 3;
    this.clueRounds = ctx.opt('clues') || 1;
    for (const p of ctx.players) this.pts.set(p.key, 0);
    this.newRound();
  }

  private players() {
    return this.ctx.players;
  }

  private newRound() {
    this.round++;
    let i = (Math.random() * PAIRS.length) | 0;
    while (this.used.has(i) && this.used.size < PAIRS.length) i = (i + 1) % PAIRS.length;
    this.used.add(i);
    const [a, b] = PAIRS[i];
    const flip = Math.random() < 0.5;
    this.word = tr(flip ? b : a);
    this.fake = tr(flip ? a : b);
    const ps = this.players();
    const nImp = ps.length >= 8 ? 2 : 1;
    this.imp = new Set(shuffle([...ps]).slice(0, nImp).map((p) => p.key));
    this.order = shuffle([...ps]);
    this.turn = 0;
    this.clues = [];
    this.votes.clear();
    this.out = null;
    this.caught = this.stole = false;
    this.ph.set('reveal', 7);
    this.dirty = true;
    for (const p of ps) this.ctx.ui(p, { k: 'info', title: L('Kata rahasiamu', 'Your secret word'), big: this.wordOf(p), text: L('Jangan tunjukkan ke siapa pun! Ada penyusup dengan kata yang sedikit berbeda.', 'Do not show anyone! An impostor has a slightly different word.'), tone: 'secret', head: L(`Ronde ${this.round}/${this.rounds}`, `Round ${this.round}/${this.rounds}`) });
    this.ctx.audio.whoosh();
  }

  private wordOf(p: KPlayer) {
    return this.imp.has(p.key) ? this.fake : this.word;
  }

  private cur() {
    return this.order[this.turn % this.order.length];
  }

  private askClue() {
    const p = this.cur();
    this.ph.set('clue', 30);
    this.dirty = true;
    this.studio.highlight([p.key]);
    this.studio.pose(p, 'think', 30);
    for (const q of this.players()) {
      if (q === p) this.ctx.ui(q, { k: 'text', q: L(`Ketik SATU kata petunjuk untuk "${this.wordOf(q)}"`, `Type ONE clue word for "${this.wordOf(q)}"`), max: 18, ph: L('satu kata', 'one word'), head: L('Giliranmu!', 'Your turn!'), hint: L('Jangan terlalu jelas, jangan terlalu samar.', 'Not too obvious, not too vague.') });
      else this.ctx.ui(q, { k: 'info', title: L(`Giliran ${p.name}`, `${p.name}’s turn`), big: this.wordOf(q), text: L('Kata rahasiamu', 'Your secret word'), tone: 'secret' });
    }
    this.ctx.buzz(p, [80, 60, 80]);
  }

  private addClue(p: KPlayer, w: string) {
    let word = w.trim().split(/\s+/)[0].slice(0, 18);
    // tidak boleh menyebut kata rahasianya sendiri
    if (norm(word) === norm(this.wordOf(p)) || norm(this.wordOf(p)).split(' ').includes(norm(word))) {
      this.ctx.ui(p, { k: 'text', q: L('Itu kata rahasianya! Ketik petunjuk lain.', 'That is the secret word! Type another clue.'), max: 18, head: L('Giliranmu!', 'Your turn!') });
      return;
    }
    if (!word) word = '…';
    this.clues.push({ p, w: word, r: Math.floor(this.turn / this.order.length) });
    this.ctx.audio.pop();
    this.studio.pose(p, 'wave', 1.2);
    this.nextTurn();
  }

  private nextTurn() {
    this.turn++;
    this.dirty = true;
    if (this.turn >= this.order.length * this.clueRounds) {
      this.studio.highlight([]);
      this.ph.set('discuss', this.ctx.opt('talk') || 45);
      for (const q of this.players()) this.ctx.ui(q, { k: 'info', title: L('Diskusi!', 'Discuss!'), big: this.wordOf(q), text: L('Bahas petunjuk di layar. Siapa yang mencurigakan?', 'Talk over the clues on screen. Who seems suspicious?'), tone: 'secret' });
      this.ctx.audio.horn();
    } else this.askClue();
  }

  private startVote() {
    this.ph.set('vote', 30);
    this.dirty = true;
    for (const q of this.players()) this.voteUi(q);
    this.ctx.audio.go();
  }

  private voteUi(q: KPlayer) {
    const others = this.players().filter((p) => p !== q);
    const sel = this.votes.get(q.key);
    this.ctx.ui(q, { k: 'choice', q: L('Siapa penyusupnya?', 'Who is the impostor?'), opts: others.map((p) => ({ t: p.name, c: p.color })), sel: sel ? others.findIndex((p) => p.key === sel) : undefined, head: L('Voting', 'Vote'), hint: L('Pilihan bisa diganti sampai waktu habis', 'You can change your vote until time runs out') });
  }

  private tally() {
    const cnt = new Map<string, number>();
    for (const v of this.votes.values()) cnt.set(v, (cnt.get(v) ?? 0) + 1);
    let top: string | null = null, n = 0, tie = false;
    for (const [k, c] of cnt) {
      if (c > n) { top = k; n = c; tie = false; }
      else if (c === n) tie = true;
    }
    return { cnt, top: tie ? null : top };
  }

  private showResult() {
    const { top } = this.tally();
    this.out = top ? this.players().find((p) => p.key === top) ?? null : null;
    this.caught = !!this.out && this.imp.has(this.out.key);
    this.dirty = true;
    if (this.caught) {
      // penyusup tertangkap: kesempatan terakhir menebak kata warga
      this.ph.set('guess', 25);
      this.msg = '';
      for (const q of this.players()) {
        if (q === this.out) this.ctx.ui(q, { k: 'text', q: L('Kamu tertangkap! Tebak kata warga untuk mencuri kemenangan.', 'You were caught! Guess the citizens’ word to steal the win.'), max: 24, head: L('Kesempatan terakhir', 'Last chance') });
        else this.ctx.ui(q, { k: 'info', title: L('Penyusup tertangkap!', 'Impostor caught!'), text: L(`${this.out!.name} sedang menebak kata kalian…`, `${this.out!.name} is guessing your word…`), tone: 'hot' });
      }
      this.ctx.audio.good();
    } else this.finish();
  }

  private finish() {
    this.ph.set('show', 8);
    this.dirty = true;
    const impWin = !this.caught || this.stole;
    for (const p of this.players()) {
      const isImp = this.imp.has(p.key);
      let g = 0;
      if (isImp && impWin) g = 4;
      if (!isImp && !impWin) g = 2 + (this.votes.get(p.key) && this.imp.has(this.votes.get(p.key)!) ? 1 : 0);
      this.pts.set(p.key, (this.pts.get(p.key) ?? 0) + g);
      this.studio.pose(p, g > 0 ? 'cheer' : 'sad', 6);
      this.ctx.ui(p, { k: 'info', title: g > 0 ? L(`Menang! +${g}`, `You win! +${g}`) : L('Kalah ronde ini', 'You lost this round'), text: L(`Kata warga: ${this.word} · Kata penyusup: ${this.fake}`, `Citizens: ${this.word} · Impostor: ${this.fake}`), tone: g > 0 ? 'ok' : 'bad' });
    }
    impWin ? this.ctx.audio.aww() : this.ctx.audio.cheer();
  }

  onPad(p: KPlayer, m: any) {
    if (this.ph.name === 'clue' && m.t === 'txt' && p === this.cur()) this.addClue(p, String(m.v || ''));
    else if (this.ph.name === 'vote' && m.t === 'pick') {
      const others = this.players().filter((q) => q !== p);
      const t = others[+m.i];
      if (!t) return;
      this.votes.set(p.key, t.key);
      this.voteUi(p);
      this.ctx.audio.pop();
      this.dirty = true;
      if (this.votes.size >= this.players().filter((x) => x.on).length) this.ph.t = Math.min(this.ph.t, 1.5);
    } else if (this.ph.name === 'guess' && m.t === 'txt' && p === this.out) {
      const g = norm(String(m.v || ''));
      this.stole = g === norm(this.word) || (g.length > 3 && lev(g, norm(this.word)) <= 1);
      this.msg = String(m.v || '').slice(0, 24);
      this.finish();
    }
  }

  update(dt: number) {
    const ctx = this.ctx;
    const r = this.ph.tick(dt);
    if (r.sec >= 0 && r.sec <= 5 && (this.ph.name === 'clue' || this.ph.name === 'vote' || this.ph.name === 'guess')) ctx.audio.tick(r.sec <= 3);
    if (ctx.demo) this.demo(dt);
    if (r.over) {
      switch (this.ph.name) {
        case 'reveal':
          this.askClue();
          break;
        case 'clue':
          this.clues.push({ p: this.cur(), w: L('(diam)', '(silent)'), r: Math.floor(this.turn / this.order.length) });
          this.nextTurn();
          break;
        case 'discuss':
          this.startVote();
          break;
        case 'vote':
          this.showResult();
          break;
        case 'guess':
          this.finish();
          break;
        case 'show':
          if (this.round >= this.rounds && !ctx.demo) this.done = true;
          else {
            if (ctx.demo && this.round >= this.rounds) this.round = 0;
            this.newRound();
          }
          break;
      }
    }
    this.studio.update(dt, this.ph.name === 'clue' || this.ph.name === 'vote' ? 'phone' : 'idle');
    const sec = Math.ceil(this.ph.t);
    if (this.dirty || sec !== this.lastSec) {
      this.dirty = false;
      this.lastSec = sec;
      this.render();
    }
  }

  private demo(dt: number) {
    if (this.ph.name === 'clue' && this.ph.max - this.ph.t > 2) this.addClue(this.cur(), pick(['manis', 'pagi', 'hangat', 'gelas', 'warung', 'enak', 'cepat', 'bulat']));
    if (this.ph.name === 'discuss' && this.ph.max - this.ph.t > 3) this.ph.t = 0;
    if (this.ph.name === 'vote') for (const p of this.players()) if (!this.votes.has(p.key) && Math.random() < dt) {
      const o = this.players().filter((q) => q !== p);
      this.votes.set(p.key, pick(o).key);
      this.dirty = true;
    }
    if (this.ph.name === 'guess' && this.ph.max - this.ph.t > 3) this.finish();
  }

  private render() {
    const b = this.ctx.board;
    const ps = this.players();
    const time = `<span class="sb-time${this.ph.t < 6 ? ' is-low' : ''}">${Math.max(0, Math.ceil(this.ph.t))}</span>`;
    const clueList = this.clues.length
      ? `<div class="sb-clues">${this.clues.map((c) => `<div class="sb-clue" style="--pc:${c.p.color}"><b>${esc(c.p.name)}</b><span>${esc(c.w)}</span></div>`).join('')}</div>`
      : '';
    const kicker = `<p class="sb-kicker">${L(`Siapa Penyusup · Ronde ${this.round}/${this.rounds}`, `Find the Impostor · Round ${this.round}/${this.rounds}`)}</p>`;
    let body = '';
    switch (this.ph.name) {
      case 'reveal':
        body = `<div class="sb-row">${kicker}${time}</div><p class="sb-q">${L('Lihat kata rahasia di HP kalian.', 'Check your secret word on your phone.')}</p><p class="sb-sub">${L(`Di antara kalian ada ${this.imp.size} penyusup dengan kata yang sedikit berbeda. Penyusup tidak tahu dirinya penyusup!`, `There ${this.imp.size === 1 ? 'is 1 impostor' : `are ${this.imp.size} impostors`} among you with a slightly different word. They do not know it!`)}</p>`;
        break;
      case 'clue': {
        const p = this.cur();
        body = `<div class="sb-row">${kicker}${time}</div><p class="sb-q">${L('Giliran', 'Turn:')} <span style="color:${p.color}">${esc(p.name)}</span> ${L('memberi petunjuk', 'gives a clue')}</p>
          <div class="sb-players">${this.order.map((q, i) => `<span class="sb-p${q === p ? ' is-turn' : ''}${this.clues.some((c) => c.p === q && c.r === Math.floor(this.turn / this.order.length)) ? ' is-done' : ''}" style="--pc:${q.color}"><i>${i + 1}</i>${esc(q.name)}</span>`).join('')}</div>${clueList}`;
        break;
      }
      case 'discuss':
        body = `<div class="sb-row">${kicker}${time}</div><p class="sb-q">${L('Diskusi! Petunjuk mana yang janggal?', 'Discuss! Which clue feels off?')}</p>${clueList}`;
        break;
      case 'vote':
        body = `<div class="sb-row">${kicker}${time}</div><p class="sb-q">${L('Pilih penyusup di HP kalian', 'Vote for the impostor on your phone')}</p>
          <div class="sb-players">${ps.map((q) => `<span class="sb-p${this.votes.has(q.key) ? ' is-done' : ''}" style="--pc:${q.color}"><i>${this.votes.has(q.key) ? '✓' : ''}</i>${esc(q.name)}</span>`).join('')}</div>${clueList}`;
        break;
      case 'guess':
        body = `<div class="sb-row">${kicker}${time}</div><p class="sb-big good">${L('Penyusup tertangkap!', 'Impostor caught!')}</p><p class="sb-q sb-center"><span style="color:${this.out!.color}">${esc(this.out!.name)}</span> ${L('menebak kata warga…', 'is guessing the citizens’ word…')}</p>`;
        break;
      case 'show': {
        const { cnt } = this.tally();
        const impNames = ps.filter((p) => this.imp.has(p.key)).map((p) => `<span style="color:${p.color}">${esc(p.name)}</span>`).join(', ');
        const impWin = !this.caught || this.stole;
        const headline = impWin
          ? this.stole ? L(`Penyusup mencuri kemenangan dengan menebak "${esc(this.msg)}"!`, `The impostor stole the win by guessing "${esc(this.msg)}"!`) : this.out ? L(`${esc(this.out.name)} bukan penyusup… Penyusup menang!`, `${esc(this.out.name)} was innocent… The impostor wins!`) : L('Suara seri, penyusup lolos!', 'A tied vote, the impostor escapes!')
          : L('Warga menang!', 'The citizens win!');
        body = `${kicker}<p class="sb-big ${impWin ? 'bad' : 'good'}">${headline}</p>
          <div class="sb-row"><div class="sb-card"><p class="sb-sub">${L('Kata warga', 'Citizens’ word')}</p><p class="sb-q">${esc(this.word)}</p></div><div class="sb-card"><p class="sb-sub">${L('Kata penyusup', 'Impostor’s word')}</p><p class="sb-q">${esc(this.fake)}</p></div><div class="sb-card"><p class="sb-sub">${L('Penyusup', 'Impostor')}</p><p class="sb-q">${impNames}</p></div></div>
          <div class="sb-players">${ps.map((q) => `<span class="sb-p" style="--pc:${q.color}"><i>${cnt.get(q.key) ?? 0}</i>${esc(q.name)} <em>${this.pts.get(q.key) ?? 0}</em></span>`).join('')}</div>`;
        break;
      }
    }
    b.innerHTML = `<div class="sb">${body}</div>`;
  }

  leave(p: KPlayer) {
    if (this.ph.name === 'clue' && this.cur() === p) this.nextTurn();
  }

  results(): Result {
    const rk = rankBy(this.players(), (p) => this.pts.get(p.key) ?? 0);
    return {
      title: L(`${rk[0].x.name} paling jeli!`, `${rk[0].x.name} is the sharpest!`),
      rows: rk.map((r) => ({ p: r.x, v: L(`${this.pts.get(r.x.key) ?? 0} poin`, `${this.pts.get(r.x.key) ?? 0} pts`), place: r.place })),
      note: L('Warga menang: +2 (+1 bila memilih penyusup). Penyusup lolos: +4.', 'Citizens win: +2 (+1 for voting the impostor). Impostor escapes: +4.'),
    };
  }

  cover() {
    this.ctx.board.innerHTML = '';
    this.studio.cover((i) => (['think', 'phone', 'wave', 'think', 'phone', 'sad'] as const)[i % 6], 'impostor');
  }

  dispose() {
    this.ctx.board.innerHTML = '';
  }
}

const def: KitDef = {
  slug: 'siapa-penyusup',
  min: 3,
  max: 16,
  cpu: false,
  social: true,
  opts: [
    { k: 'rounds', label: L('Ronde', 'Rounds'), vals: [[1, '1'], [3, '3'], [5, '5']], d: 3 },
    { k: 'clues', label: L('Petunjuk', 'Clues'), vals: [[1, L('1 putaran', '1 lap')], [2, L('2 putaran', '2 laps')]], d: 1 },
    { k: 'talk', label: L('Diskusi', 'Talk'), vals: [[30, '30 s'], [45, '45 s'], [90, '90 s']], d: 45 },
  ],
  make: (ctx) => new Penyusup(ctx),
};
export default def;
