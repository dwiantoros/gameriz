// English edition of the /game-online copy (served at /en/games). One entry per game, keyed by the Indonesian slug,
// which stays the game's id everywhere else (script file, saved best scores, party room type). Facts must match the
// Indonesian copy in games.ts: when a game or its text changes there, change it here too.
import type { Game } from './games';
import { KIT_GAMES_EN } from './games-party-en';

export type GameCopy = Pick<
  Game,
  'name' | 'tagline' | 'description' | 'scoreLabel' | 'minutes' | 'intro' | 'howTo' | 'keys' | 'tips' | 'faq' | 'padA' | 'kitKicker' | 'kitNote' | 'kitHelp'
> & {
  /** URL slug in the English edition: /en/games/{slug}. */
  slug: string;
};

export const GAMES_EN: Record<string, GameCopy> = {
  ...KIT_GAMES_EN,
  tenis: {
    slug: 'tennis',
    name: 'Center Court Tennis',
    tagline: 'Singles or doubles 3D tennis: swing your phone like a racket',
    description: 'Play Center Court Tennis free: 3D singles or doubles tennis for up to 4 players. Scan a QR code and swing your phone like a racket. Right in your browser.',
    scoreLabel: 'Games',
    minutes: '3–15 minutes per match',
    intro:
      'Center Court Tennis brings a tennis match into your living room. The laptop or TV screen becomes the court, and every player’s phone turns into a racket as soon as they scan the QR code on screen. There is no app to install. ' +
      'Your player runs to the ball on their own, so all your attention goes into the moment of the hit. Swing a little early to angle the ball cross-court, a little late to send it straight down the line. ' +
      'Play singles or doubles with up to four people, together against the CPU or against each other, on four courts: hard court, grass, clay, and indoor at night. Scoring follows real tennis, complete with deuce, second serves, and tiebreaks.',
    howTo: [
      'Open this page on a laptop, PC, or smart TV. The lobby shows a QR code and a four-letter room code.',
      'Scan the QR code with your phone camera (or open gameriz.com/en/pad-tennis and type the code), enter your name, and pick a side of the court. A keyboard (Enter) or a controller (A button) works too.',
      'On your phone, choose how to hit: Swing phone uses the motion sensors, Swipe screen is the relaxed option.',
      'Set singles or doubles, the match format, CPU level, and court surface, then press Start match.',
      'When serving, swing once to toss the ball and again to hit it. In a rally, swing as the ball reaches your player.',
    ],
    keys: [
      { key: 'J / Space', touch: 'Swing your phone or swipe up', action: 'Topspin shot (hold Shift = harder)' },
      { key: 'K', touch: 'Hold SLICE + swing, or swipe down', action: 'Slice' },
      { key: 'L', touch: 'Hold LOB + swing, or the LOB button', action: 'Lob' },
      { key: '← →', touch: 'Swing timing, or an angled swipe', action: 'Aim the ball' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Timing sets the direction. Hit early for a sharp cross-court angle, slightly late for a ball straight down the sideline.',
      'You do not need a full-strength swing. A short, quick swing already reads as a hard shot and is far easier to control.',
      'A slice bounces low and forces your opponent to lift the ball. Use it when you are under pressure or when they rush the net.',
      'The lob works best when your opponent stands close to the net. In doubles, a lob over the net player often wins the point outright.',
      'Go for it on your first serve. If it misses, take some pace off the second serve to avoid a double fault.',
    ],
    faq: [
      { q: 'How does my phone become a racket?', a: 'The /en/pad-tennis page reads your phone’s gyroscope and accelerometer to detect a swing and how hard it is. Scan the QR code in the lobby, allow motion sensor access if asked, and hold the phone like a racket.' },
      { q: 'Do I have to swing my phone?', a: 'No. Choose Swipe screen on your phone: swipe up for topspin, down for slice, and angle the swipe to aim. Keyboards and game controllers are supported too.' },
      { q: 'How many people can play?', a: 'Up to four. Two players can face each other in singles, or four can play two-on-two doubles. Empty spots are filled by the CPU, with three skill levels.' },
      { q: 'Are the rules the same as real tennis?', a: 'Yes. 15-30-40 scoring, deuce and advantage, a second serve after a fault, lets, a change of server every game, and a tiebreak at 6-6 in the one-set format.' },
      { q: 'Why are the motion sensors not working?', a: 'Browsers only allow sensor access on HTTPS pages, and iPhones ask for permission first. Open the racket page through the QR code from gameriz.com. If it still fails, switch to Swipe screen.' },
    ],
  },
  'sepak-bola': {
    slug: 'football',
    name: 'Matchday Football',
    tagline: '3D football for up to 4 players, with phones as controllers',
    description: 'Play Matchday Football free: 3D 5-, 7-, or 11-a-side football for up to 4 people on one screen, with phones as controllers. No download.',
    scoreLabel: 'Goals',
    minutes: '2–6 minutes per match',
    intro:
      'Matchday Football is 3D football built to be played together on one screen. The laptop or TV shows the match, and each player simply scans the QR code to turn their phone into a controller. There is no app to install. ' +
      'Up to four people can join one team against the CPU or split into two sides. Choose 5-, 7-, or 11-a-side, eight fictional teams with their own kits, and a day game or a night match under the floodlights. A TV-style broadcast camera, a replay of every goal, and post-match stats complete the experience.',
    howTo: [
      'Open this page on a laptop, PC, or smart TV. The lobby shows a QR code and a four-letter room code.',
      'Scan the QR code with your phone camera (or open gameriz.com/en/pad-football and type the code), enter your name, pick the Left or Right team, and press Join. A keyboard (Enter) or a controller (A button) works too.',
      'Choose the teams, the 5/7/11-a-side format, match length, CPU level, and time of day, then press Start match. Player 1 can also start from their phone.',
      'Slide your left thumb to run; push to the edge to sprint. Players carry momentum: the faster they run, the wider they turn, and the ball is not glued to their feet.',
      'The phone controller is laid out like a PlayStation pad, and every button keeps the same symbol and job all match: ✕ pass, ○ shoot, □ lob or cross, △ through ball. All four use a power bar: the longer you hold, the harder and further the ball goes. Hold L2 for tight dribbling, R1 while shooting for a curled shot, and R2 to sprint.',
      'Defending uses the same buttons, as on a PS football game: hold ✕ to contain, □ for a standing tackle, ○ to slide, L1 to switch player, L2 to jockey, and R1 to send a teammate to press.',
    ],
    keys: [
      { key: 'W A S D / arrows', touch: 'Left stick', action: 'Move in any direction' },
      { key: 'Shift', touch: 'R2, or push the stick to the edge', action: 'Sprint (controller: RT / R2)' },
      { key: 'J / Space', touch: '✕', action: 'Ground pass, hold = harder · defending: hold to contain (controller: A / ✕)' },
      { key: 'K', touch: '○', action: 'Shoot, hold = more power · defending: slide tackle (controller: B / ○)' },
      { key: 'L', touch: '△', action: 'Through ball (controller: Y / △)' },
      { key: 'I', touch: '□', action: 'Lofted pass or cross · defending: standing tackle (controller: X / □)' },
      { key: 'Q', touch: 'L1', action: 'Defending: switch player (controller: LB / L1)' },
      { key: 'C', touch: 'L2', action: 'Close control · defending: jockey, facing the attacker (controller: LT / L2)' },
      { key: 'E', touch: 'R1', action: 'Hold while shooting = curled shot · defending: teammate presses (controller: RB / R1)' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Point the stick at a teammate before pressing PASS, and match the power bar to the distance. An underhit pass is easy to cut out; an overhit one is hard for the receiver to control.',
      'Hold SHOOT only briefly for a hard shot that stays low. Holding too long sends the ball over the bar. Shooting while sprinting or with your back to goal costs accuracy.',
      'Press PASS or SHOOT before the ball arrives for a first-time touch.',
      'Push the stick up or down as you shoot to pick a side of the goal. The corner farthest from the keeper is the hardest to reach.',
      'A THROUGH ball is deadliest when your striker is already running in behind the defensive line.',
      'When defending, hold ✕ (contain) or L2 (jockey) to keep your distance, then press □ to tackle when the ball leaves the attacker\'s feet. Tackles from behind and rushed slides often miss.',
      'When you sprint, the ball is knocked well ahead and can be nicked by a defender. Hold L2 near opponents to keep it tight.',
    ],
    faq: [
      { q: 'How do I use my phone as a controller?', a: 'Open the game on a laptop or TV, then scan the lobby QR code with your phone camera. The controller page opens in the browser; enter your name, pick a team, and press Join. No app needed, just make sure the phone and the laptop are online.' },
      { q: 'How many people can play together?', a: 'Up to four on one screen. Everyone can be on one team against the CPU, or split into left and right teams to play each other. The other players on the pitch are controlled by the AI.' },
      { q: 'Are the controls hard on a phone?', a: 'No. The phone works like a PlayStation pad: a stick on the left, ✕ ○ □ △ on the right, and L1/L2/R1/R2 shoulder buttons, each with a fixed job. Control also passes automatically to the player who receives the ball or is closest to it.' },
      { q: 'Are there offsides and cards?', a: 'No. Matchday Football uses arcade rules: throw-ins, corners, goal kicks, and two halves, but no offside, fouls, or cards, so the pace stays high.' },
      { q: 'Is Matchday Football free?', a: 'Yes. The game is free and runs in modern browsers such as Chrome, Edge, Safari, or Firefox with no download and no login. All teams and players in it are fictional.' },
    ],
  },
  'balap-kart': {
    slug: 'kart-racing',
    name: 'Turbo Kart',
    tagline: '3D kart racing for up to 4 players, with phones as gamepads',
    description: 'Play Turbo Kart free: 3D kart racing for up to 4 players on one screen, using phones as gamepads via a QR code. Drifts, mini-turbos, and items.',
    scoreLabel: 'Time',
    minutes: '3–5 minutes per race',
    intro:
      'Turbo Kart is 3D kart racing to play together on one screen. The laptop or TV becomes the arena, and each player just scans the QR code to turn their phone into a gamepad. There is no app to install. ' +
      'Up to four players battle in split screen alongside bot racers. There are three circuits, Sunset Beach, Pine Hills, and Neon City, with charged drifts for mini-turbos, boost pads, jumps, and item boxes holding nitro, homing rockets, bombs, oil, and shields.',
    howTo: [
      'Open this page on a laptop, PC, or smart TV. The lobby shows a QR code and a four-letter room code.',
      'Scan the QR code with your phone camera (or open gameriz.com/en/pad and type the code), enter your name, and press Join. A keyboard (Enter) or a controller (A button) works too.',
      'Pick a circuit, the number of laps, and the number of bots, then press Start race. Player 1 can also start from their phone.',
      'Slide your left thumb to steer; the throttle is automatic. Hold DRIFT through corners and let go when the sparks change color to get a mini-turbo.',
      'Drive through "?" boxes to get an item, then press ITEM to use it. Finish every lap as fast as you can and take first place.',
    ],
    keys: [
      { key: '← → / A D', touch: 'Slide the left stick, or tilt the phone', action: 'Steer' },
      { key: '↑ / W', touch: 'Automatic', action: 'Accelerate' },
      { key: '↓ / S', touch: 'BRAKE button', action: 'Brake / reverse' },
      { key: 'Space / Shift', touch: 'DRIFT button', action: 'Hop + drift' },
      { key: 'E / X', touch: 'ITEM button', action: 'Use item' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Hit the throttle just as the countdown changes from "2" to "1" for a turbo start. Going too early gets you nothing.',
      'The longer you hold a drift, the stronger it gets: blue sparks, then orange, then purple. Let go on purple for the longest boost.',
      'Take the inside line through corners and stay off the sand or grass at the edge of the track, where your speed drops sharply.',
      'Save your shield while you are leading, since it blocks one rocket or bomb. Oil works best dropped in a tight corner.',
      'Landing from a big jump gives you a small boost. Orange pads with arrows add extra speed.',
    ],
    faq: [
      { q: 'How do I use my phone as a gamepad?', a: 'Open the game on a laptop or TV, then scan the lobby QR code with your phone camera. The gamepad page opens in the browser; enter your name and press Join. No app needed, just make sure the phone and the laptop are online.' },
      { q: 'How many people can play together?', a: 'Up to four players on one screen in split view. The remaining spots on the starting grid are filled by bot racers, from 0 to 7 of them.' },
      { q: 'Do the phone and laptop need to be on the same Wi-Fi?', a: 'No. They connect through the Gameriz server, so a phone on mobile data can join too. A stable connection makes the controls feel more responsive.' },
      { q: 'Can I play alone without a phone?', a: 'Yes. Use a keyboard or controller on a laptop or PC, or open the game on your phone and choose "Play on this phone" for touch controls.' },
      { q: 'Is Turbo Kart free?', a: 'Yes. Turbo Kart is free and runs in modern browsers such as Chrome, Edge, Safari, or Firefox with no download and no login.' },
    ],
  },
  'ular-neon': {
    slug: 'neon-snake',
    name: 'Neon Snake',
    tagline: 'Classic snake in neon light that keeps getting faster',
    description: 'Play Neon Snake free with no download: steer the snake, eat orbs, grab bonus coins, and avoid the walls. Works on phones and PCs.',
    scoreLabel: 'Score',
    minutes: '2–5 minutes per round',
    intro:
      'Neon Snake brings the classic snake game back with a glow of neon. The snake never stops moving, and your job is to steer it to the green orbs so it grows longer. ' +
      'Every five orbs, it speeds up a notch. Now and then a gold coin appears, but it only lasts a few seconds. The round ends as soon as the snake’s head hits a wall or its own body.',
    howTo: [
      'Press Start or the space bar. The snake starts moving to the right.',
      'Turn the snake with the arrow keys, WASD, a swipe on the screen, or the direction buttons below the game.',
      'Eat green orbs (+10 points) to make the snake longer.',
      'Chase the flashing gold coins (+50 points) before they disappear.',
      'Avoid the walls and the snake’s own body. One crash ends the round.',
    ],
    keys: [
      { key: '← ↑ → ↓ / W A S D', touch: 'Swipe or direction buttons', action: 'Turn' },
      { key: 'P / Esc', touch: 'Pause button', action: 'Pause' },
      { key: 'Space / Enter', touch: 'Tap Start', action: 'Start / play again' },
    ],
    tips: [
      'Do not always chase an orb by the shortest route. Running along the edges keeps the middle of the arena clear.',
      'Once the snake is long, move in a tidy zig-zag so you do not trap yourself inside your own body.',
      'A gold coin is worth five orbs, but not worth the risk of a crash.',
      'Press two directions quickly in a row (for example up, then left) to turn around in two steps.',
    ],
    faq: [
      { q: 'Is Neon Snake free?', a: 'Yes. Neon Snake is free to play in a phone or PC browser, with no download and no login.' },
      { q: 'Why does the snake keep getting faster?', a: 'Every five orbs you eat, the snake speeds up a notch, up to a limit. That is what makes a high score a real challenge.' },
      { q: 'How do I play on a phone?', a: 'Swipe across the play area in the direction you want, or use the direction buttons below the screen.' },
      { q: 'Is my high score saved?', a: 'Your high score is saved in your device’s browser and is lost if the site data is cleared.' },
    ],
  },
  'pecah-bata': {
    slug: 'brick-breaker',
    name: 'Brick Breaker',
    tagline: 'Bounce the ball, bring down the brick wall, level up',
    description: 'Play Brick Breaker online free: bounce the ball off your paddle, smash colorful bricks, collect power-ups, and break through to the next level.',
    scoreLabel: 'Score',
    minutes: '3–8 minutes per round',
    intro:
      'Brick Breaker is the classic ball-and-paddle arcade game. Move the paddle along the bottom of the screen to bounce the ball into the wall of bricks above. ' +
      'Dark bricks take two hits, and some bricks drop power-ups: a wider paddle or an extra life. Clear every brick to move on to the next level, where the wall gets denser.',
    howTo: [
      'Press Start, then press space or tap the screen to launch the ball.',
      'Move the paddle with the mouse, your finger, the arrow keys, or A/D.',
      'Bounce the ball into the bricks. Normal bricks break in one hit (+10), dark bricks in two (+25).',
      'Catch falling power-ups: ↔ for a wider paddle, ♥ for an extra life.',
      'You have three lives. Every ball that gets past your paddle costs one.',
    ],
    keys: [
      { key: '← → / A D / mouse', touch: 'Slide your finger or the left/right buttons', action: 'Move the paddle' },
      { key: 'Space', touch: 'Tap the screen', action: 'Launch the ball' },
      { key: 'P / Esc', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Where the ball hits the paddle sets the angle: a ball that hits the end of the paddle bounces off more sharply.',
      'Open a gap on the left or right side of the wall. A ball that gets above the bricks breaks lots of them at once.',
      'Only go for a power-up when it is safe. Losing the ball for a power-up costs far more.',
      'The ball gets a little faster every level, so bring the paddle back to the middle after each bounce.',
    ],
    faq: [
      { q: 'How many levels does Brick Breaker have?', a: 'There is no limit. After the first few layouts, the brick patterns vary and the ball moves faster with every level.' },
      { q: 'How do I play on a phone?', a: 'Slide your finger across the play area to move the paddle, then tap the screen to launch the ball. Left/right buttons are also available below the screen.' },
      { q: 'What is different about dark bricks?', a: 'Dark bricks are tougher and need two hits to break, but they are worth more (+25).' },
      { q: 'Do I need to install an app?', a: 'No. Brick Breaker runs in your browser, is lightweight, and keeps working offline once the page has loaded.' },
    ],
  },
  'gabung-angka': {
    slug: 'number-merge',
    name: 'Number Merge',
    tagline: 'Slide the tiles, merge matching numbers, set a new record',
    description: 'Play Number Merge free: slide the tiles on a 4×4 board, merge matching numbers, and build the biggest tile you can. A relaxing puzzle for phone and PC.',
    scoreLabel: 'Score',
    minutes: '5–15 minutes per round',
    padA: 'Undo move',
    intro:
      'Number Merge is a sliding puzzle on a 4×4 board. Every slide sends all the tiles in one direction, and two tiles with the same number that meet merge into one tile worth double. ' +
      'After each move, a new tile worth 2 or 4 appears. The game ends when the board is full and no tiles can be merged.',
    howTo: [
      'Press Start. The first two tiles appear on the board.',
      'Slide up, down, left, or right with the arrow keys, WASD, or a swipe.',
      'Tiles with the same number that meet merge together, and their value is added to your score.',
      'A new tile appears after every slide that changes the board.',
      'The game is over when the board is full with no possible merges. Press U to undo one move (once per new tile).',
    ],
    keys: [
      { key: '← ↑ → ↓ / W A S D', touch: 'Swipe or direction buttons', action: 'Slide all tiles' },
      { key: 'U', touch: 'The ↶ button next to the direction buttons', action: 'Undo one move' },
      { key: 'P / Esc', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Pick one corner, for example the bottom left, and keep your biggest tile there for the whole game.',
      'Avoid sliding away from your chosen corner unless you really have to.',
      'Keep the row along your corner full so the big tile is never pushed out of place.',
      'Merge small tiles first. A board full of small tiles quickly hits a dead end.',
    ],
    faq: [
      { q: 'What is the goal in Number Merge?', a: 'There is no finish line. The goal is the highest score and the biggest tile you can make. New players usually aim for 512, then 1024 and 2048.' },
      { q: 'Can I undo a move?', a: 'Yes. Press U or the ↶ button to undo your last move. Undo is only available once before your next move.' },
      { q: 'Can I play offline?', a: 'Yes. Once the page is open, the game runs entirely in your browser without an internet connection.' },
      { q: 'Is it suitable for children?', a: 'Yes. Number Merge has no violence and helps practice logic and powers of two.' },
    ],
  },
  'kurir-lompat': {
    slug: 'rooftop-courier',
    name: 'Rooftop Courier',
    tagline: 'Run across the city rooftops at night, jump obstacles and gaps',
    description: 'Play Rooftop Courier free: an endless runner on the rooftops of a city at night. Jump, double jump, collect parcels, and set your longest run.',
    scoreLabel: 'Score',
    minutes: '1–4 minutes per round',
    intro:
      'Rooftop Courier is an endless runner set on the rooftops of a city at night. You play a parcel courier who never stops running. ' +
      'The running is automatic, so your only job is to decide when to jump over boxes, antennas, and the gaps between buildings. The pace picks up the farther you go, and every parcel you collect adds to your score.',
    howTo: [
      'Press Start. The courier starts running to the right.',
      'Press space, the up arrow, click, or tap the screen to jump.',
      'Press again in mid-air for a double jump.',
      'Hold the button longer for a higher jump.',
      'Your score is the distance in meters plus 25 per parcel. Dodge the obstacles and do not fall into a gap.',
    ],
    keys: [
      { key: 'Space / ↑ / W / click', touch: 'Tap the screen or the jump button', action: 'Jump (press again = double jump)' },
      { key: 'P / Esc', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Jump a little early at wide gaps and save the double jump to correct your landing.',
      'A short hop is safer for low boxes because you land sooner.',
      'Keep your eyes far ahead. The next obstacle always comes in from the right side of the screen.',
      'Distance is your main source of points. Do not risk a parcel in a dangerous spot.',
    ],
    faq: [
      { q: 'Does Rooftop Courier have an ending?', a: 'No. It is an endless runner: the goal is to run as far as you can before you hit an obstacle or fall.' },
      { q: 'How do I double jump?', a: 'Press the jump button once, then press it again while you are still in the air.' },
      { q: 'Does it run well on low-end phones?', a: 'Yes. The game is drawn straight onto a browser canvas with no heavy assets, so it stays smooth on entry-level phones.' },
      { q: 'Why does it keep getting faster?', a: 'Your running speed rises gradually with distance so the challenge keeps growing.' },
    ],
  },
  'ingat-kartu': {
    slug: 'memory-match',
    name: 'Memory Match',
    tagline: 'Flip the cards, find the pairs, test your memory',
    description: 'Play Memory Match free: a memory game where you match pairs of gaming-themed cards. Finish in as few moves as you can. Fun for all ages.',
    scoreLabel: 'Moves',
    minutes: '1–3 minutes per round',
    intro:
      'Memory Match is the classic memory game. Sixteen face-down cards hide eight pairs of gaming symbols. Turn over two cards each turn; if the symbols match, both stay face up, and if not, both turn back over. ' +
      'Find every pair in as few moves as you can. Your best number of moves is saved as your record.',
    howTo: [
      'Press Start. All the cards are shuffled face down.',
      'Click or tap one card, then a second card.',
      'Matching cards stay face up, while cards that do not match turn back over after a moment.',
      'Every two cards you turn over count as one move.',
      'The round ends when every pair is found. The fewer moves, the better.',
    ],
    keys: [
      { key: 'Mouse click', touch: 'Tap a card', action: 'Turn a card over' },
      { key: 'Arrows + Enter', touch: '-', action: 'Choose and turn over a card with the keyboard' },
      { key: 'P / Esc', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Turn the cards over row by row at the start so their positions are easier to remember.',
      'Name the symbol and its spot in your head, such as "controller, top left", to make it stick.',
      'If the first card you turn over is one you have seen before, go straight for its pair.',
      'The perfect record is 8 moves, but 12–16 moves is already very good.',
    ],
    faq: [
      { q: 'What is the minimum number of moves in Memory Match?', a: 'Eight, when every pair is found straight away. That only happens with a bit of luck.' },
      { q: 'Are memory games good for you?', a: 'Matching cards trains short-term working memory and concentration, for children and adults alike.' },
      { q: 'Are the cards always in the same place?', a: 'No. The cards are shuffled again every new round.' },
      { q: 'Can I play with a keyboard?', a: 'Yes. Use the arrow keys to choose a card, then Enter or space to turn it over.' },
    ],
  },
  'hujan-meteor': {
    slug: 'meteor-storm',
    name: 'Meteor Storm',
    tagline: 'A fighter ship against a storm of meteors',
    description: 'Play Meteor Storm free: shoot and dodge falling meteors, split the big rocks, and collect shields. A light arcade shooter in your browser.',
    scoreLabel: 'Score',
    minutes: '2–6 minutes per round',
    intro:
      'Meteor Storm is a vertical arcade shooter. Your ship fires upward automatically, so you only move left and right to aim and dodge at the same time. ' +
      'Big meteors split in two when you shoot them. Collect shields and double shots from the falling capsules, then hold out as long as you can as the storm gets heavier.',
    howTo: [
      'Press Start. Your ship fires automatically.',
      'Move the ship with the mouse, a finger swipe, the arrow keys, or A/D.',
      'Shoot meteors: small +10, medium +20, large +40. Large meteors split in two.',
      'Grab blue capsules for a shield and yellow capsules for 8 seconds of double shots.',
      'You have three lives. Every collision without a shield costs one.',
    ],
    keys: [
      { key: '← → / A D / mouse', touch: 'Slide your finger or the left/right buttons', action: 'Move the ship' },
      { key: 'Automatic', touch: 'Automatic', action: 'Fire' },
      { key: 'P / Esc', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Stay in the middle of the bottom third of the screen so you have room to dodge either way.',
      'Take out big meteors while they are still far away, since their fragments take time to clear.',
      'Double shots are most useful in a heavy storm, but do not force your way through a crowd of meteors to get them.',
      'After a hit, your ship flashes and is briefly invulnerable. Use that moment to move somewhere safe.',
    ],
    faq: [
      { q: 'Do I need to press a fire button?', a: 'No. Your ship fires automatically, so you can focus on moving and dodging.' },
      { q: 'What is inside the falling capsules?', a: 'Blue capsules give a shield that absorbs one collision, and yellow capsules give double shots for 8 seconds.' },
      { q: 'Can I play on a phone?', a: 'Yes. Slide your finger across the play area to move the ship, or use the left/right buttons below the screen.' },
      { q: 'Why are there more and more meteors?', a: 'The number and speed of meteors rise gradually over time, so a high score takes sharper and sharper reflexes.' },
    ],
  },
};
