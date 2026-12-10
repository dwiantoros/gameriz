// English edition of the Party Kit game copy (served at /en/games). Keyed by the Indonesian slug. Facts must match
// games-party.ts: when a game or its text changes there, change it here too.
import type { GameCopy } from './games-en';

export const KIT_GAMES_EN: Record<string, GameCopy> = {
  'bom-oper': {
    slug: 'hot-bomb',
    name: 'Hot Bomb',
    tagline: 'Pass the lit bomb to a friend before it goes off in your hands',
    description: 'Play Hot Bomb free: a 3D party game for 2–12 people. Tag another player to pass the bomb before it explodes. Phones are the controllers.',
    scoreLabel: 'Wins',
    minutes: '2–5 minutes per game',
    kitKicker: '3D party · 2–12 players · phones as controllers',
    kitNote: 'The fuse time is secret and changes every round. Empty spots can be filled by the CPU.',
    kitHelp: 'Phone: slide your left thumb to run, DASH for a short burst. Keyboard: WASD/arrows run · Space/Shift dash · Esc pause. Controller: stick run · B dash.',
    intro:
      'Hot Bomb is the simplest party game to play with a crowd. A lit bomb appears in one player’s hands in a village courtyard. Whoever holds it has to chase and tag someone else to pass it on. ' +
      'Nobody knows when it will blow. The fuse sparks harder as the moment gets closer, so the living room tends to get louder in the last few seconds. ' +
      'Whoever holds the bomb when it goes off is out, a new bomb appears, and play continues until one person is left. It works for 2 to 12 people with phones as controllers, plus CPU players when you are short.',
    howTo: [
      'Open this page on a laptop, PC, or smart TV. The lobby shows a QR code and a four-letter room code.',
      'Each player scans the QR code with their phone camera (or opens gameriz.com/en/pad-party and types the code) and enters a name.',
      'Add CPU players if you are short, then press Start.',
      'The bomb holder chases and tags another player. You cannot pass the bomb straight back to the player who just gave it to you.',
      'When the bomb explodes, its holder is out. The last player standing wins.',
    ],
    keys: [
      { key: 'WASD / Arrows', touch: 'Slide left thumb', action: 'Run' },
      { key: 'Space / Shift', touch: 'DASH button', action: 'Short burst (with a cooldown)' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Save DASH for when the bomb holder is close. Burn it too early and you are helpless when you really need it.',
      'Do not get pinned against the wall. Running along the edge of the circle is safer than backing straight into it.',
      'When you hold the bomb, go after players who are not paying attention or who just used their dash.',
      'A fuse that sparks harder means the blast is near. Everyone else can see it too, so they will get harder to catch.',
    ],
    faq: [
      { q: 'How many people can play?', a: 'Two to twelve. Each player uses their own phone as a controller, and empty spots can be filled by the CPU.' },
      { q: 'When does the bomb explode?', a: 'The time is random every round and never shown. The only clue is the fuse sparking harder as the blast gets closer.' },
      { q: 'Do I need to install an app?', a: 'No. The game screen runs in the browser on a laptop or TV, and phones just open a page through the QR code.' },
      { q: 'Can the bomb be passed straight back?', a: 'Not immediately. Whoever just received the bomb has to find someone else first, so two players cannot bounce it back and forth.' },
    ],
  },  'sumo-bakpao': {
    slug: 'bun-sumo',
    name: 'Bun Sumo',
    tagline: 'Put on a puffy inflatable suit and shove rivals into the pool',
    description: 'Play Bun Sumo free: a 3D party game for 2–8 people. Wear an inflatable suit and push rivals off a floating stage into the pool. Phones are controllers.',
    scoreLabel: 'Points',
    minutes: '3–6 minutes per game',
    kitKicker: '3D party · 2–8 players · phones as controllers',
    kitNote: 'The stage shrinks after 25 seconds. Choose 1, 3 or 5 rounds. Empty spots can be filled by the CPU.',
    kitHelp: 'Phone: slide your left thumb to move, PUSH to charge. Keyboard: WASD/arrows · Space/Shift push · Esc pause. Controller: stick · B push.',
    intro:
      'Bun Sumo turns every player into a round little wrestler. Everyone wears an inflatable suit in their slot colour and stands on a floating stage in the middle of a swimming pool. ' +
      'The goal is simple: knock rivals into the water without falling in yourself. The PUSH button makes you charge hard, but a charge that misses can carry you straight off the edge. ' +
      'After 25 seconds the stage starts to shrink, so even a stubborn round always ends. You score a point for every rival who falls in before you do.',
    howTo: [
      'Open this page on a laptop, PC or smart TV and have each player scan the lobby QR code with their phone.',
      'Choose the number of rounds (1, 3 or 5), add CPU players if needed, then press Start.',
      'Steer your wrestler with your left thumb and bump into rivals. Press PUSH to charge.',
      'Anyone who leaves the stage falls in and waits for the next round.',
      'Every rival who falls before you is worth a point. Most points after the last round wins.',
    ],
    keys: [
      { key: 'WASD / Arrows', touch: 'Slide left thumb', action: 'Move' },
      { key: 'Space / Shift', touch: 'PUSH button', action: 'Charge (with a cooldown)' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Stay near the middle. A player on the edge only needs one bump to fall.',
      'Charge in from the side while two rivals are pushing each other. Both are busy and hard to dodge.',
      'Do not charge toward the edge when a rival can sidestep. Your own momentum will take you into the pool.',
      'When the stage shrinks, let the others crash into each other first and clean up what is left.',
    ],
    faq: [
      { q: 'How many people can play?', a: 'Two to eight on one stage. Empty spots can be filled by the CPU.' },
      { q: 'How are points counted?', a: 'Each round you get one point for every rival who fell in before you. The round winner scores the most.' },
      { q: 'Why does the stage shrink?', a: 'So rounds do not drag on. After 25 seconds it slowly shrinks until only a few players fit.' },
    ],
  },
  'lantai-panas': {
    slug: 'floor-is-lava',
    name: 'Floor Is Lava',
    tagline: 'Stand on the called colour before every other tile drops into the lava',
    description: 'Play Floor Is Lava free: a 3D party game for 1–12 people. Run to the called colour before the other tiles fall into the lava. Phones are controllers.',
    scoreLabel: 'Survived',
    minutes: '2–5 minutes per game',
    kitKicker: '3D party · 1–12 players · phones as controllers',
    kitNote: 'The time to find the colour gets shorter every round. You can also play solo to chase a record.',
    kitHelp: 'Phone: slide your left thumb to run, JUMP to jump. Keyboard: WASD/arrows · Space jump · Esc pause. Controller: stick · A jump.',
    intro:
      'Floor Is Lava is played on a glossy 7×7 tile floor hanging over a sea of lava. Every round the screen calls out one colour, and everyone has to run and stand on a tile of that colour before time runs out. ' +
      'When the timer hits zero, every tile of any other colour drops into the lava, along with anyone still standing on it. Then the floor rebuilds and a new colour is called. ' +
      'The time to find the colour gets shorter round after round, and players end up jostling for the same tiles. The last player standing wins.',
    howTo: [
      'Open this page on a big screen and have players scan the QR code. Floor Is Lava also works solo.',
      'Press Start. Watch for the called colour and its countdown at the top of the screen.',
      'Run to a tile of that colour before the countdown ends. Press JUMP to hop past other players.',
      'Players on the wrong tile fall into the lava and are out.',
      'Rounds keep coming, each with less time, until one player is left.',
    ],
    keys: [
      { key: 'WASD / Arrows', touch: 'Slide left thumb', action: 'Run' },
      { key: 'Space / J', touch: 'JUMP button', action: 'Jump' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Wait in the middle of the floor. From there, every colour is closer.',
      'Pick the emptiest target tile. A crowded one makes it easy to get bumped off.',
      'Use JUMP to get past a crowd, not as a last-second escape.',
    ],
    faq: [
      { q: 'Can I play alone?', a: 'Yes. One player can see how many rounds they survive, or add CPU players as rivals.' },
      { q: 'What happens when I am out?', a: 'You watch the rest on the main screen. The order players drop out decides the final ranking.' },
      { q: 'Are the colours easy to tell apart?', a: 'Each colour is also named in large text on the screen and on your phone, so nobody has to rely on colour alone.' },
    ],
  },
  'masak-rusuh': {
    slug: 'kitchen-rush',
    name: 'Kitchen Rush',
    tagline: 'Cook together in a street-food kitchen swamped with orders, and do not burn anything',
    description: 'Play Kitchen Rush free: a co-op 3D game for 1–6 people. Cook rice dishes, fried chicken and iced tea together in a busy food stall kitchen.',
    scoreLabel: 'Coins',
    minutes: '2–4 minutes per game',
    kitKicker: 'Co-op 3D · 1–6 players · phones as controllers',
    kitNote: 'Everyone is on one team. Earn coins to reach three stars before time runs out.',
    kitHelp: 'Phone: slide your left thumb to move, GRAB to pick up/put down/chop, DASH to sprint. Keyboard: WASD · Space grab · Shift dash.',
    intro:
      'Kitchen Rush puts every player in the kitchen of a busy Indonesian food stall. Orders keep arriving at the top of the screen: rice with egg, rice with chicken, iced tea and the full combo. ' +
      'Grab a plate, add rice, fry an egg or chicken on the stove, carry it to the serving counter, and get it out before the customer runs out of patience. Food left on the stove too long burns and has to go in the bin. ' +
      'This is a co-op game: everyone wins or loses together. Split the jobs, shout at each other, and go for three stars before time runs out.',
    howTo: [
      'Open this page on a laptop or TV and have players scan the QR code. It also works solo.',
      'Choose the game length (2, 3 or 4 minutes) and press Start.',
      'Walk up to a station and press GRAB. The button label changes to show what you can do there.',
      'Build each order on a plate to match the picture on screen, then take it to the serving counter.',
      'Orders served on time earn coins. Earn as many as you can for stars.',
    ],
    keys: [
      { key: 'WASD / Arrows', touch: 'Slide left thumb', action: 'Move' },
      { key: 'Space / J', touch: 'GRAB button', action: 'Pick up, put down, cook, serve' },
      { key: 'Shift / K', touch: 'DASH button', action: 'Short sprint' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Split the jobs early: one person on the stove, one on plates and rice, one serving.',
      'Eggs cook in 4 seconds and chicken in 6. Past 7 seconds it burns, so do not wander off from the stove.',
      'Iced tea needs no cooking. Make it while the stove is busy.',
      'Serve the orders that are about to run out of patience first.',
    ],
    faq: [
      { q: 'Is there an individual winner?', a: 'No. Kitchen Rush is co-op, so every player gets the same result at the end.' },
      { q: 'Can CPU players help?', a: 'No. Kitchen teamwork needs real people, but one player is enough to start.' },
      { q: 'How long is a game?', a: 'Two, three or four minutes, chosen in the lobby.' },
    ],
  },
  'siapa-penyusup': {
    slug: 'find-the-impostor',
    name: 'Find the Impostor',
    tagline: 'Everyone gets the same secret word except one. Find the impostor',
    description: 'Play Find the Impostor free: a social word game for 3–16 people. Everyone but the impostor gets a secret word. Give clues, discuss, then vote.',
    scoreLabel: 'Points',
    minutes: '5–15 minutes per game',
    kitKicker: 'Social game · 3–16 players · everyone uses a phone',
    kitNote: 'The secret word only appears on each player’s own phone, so everyone needs their own phone.',
    kitHelp: 'Everything happens on your phone: read your secret word, type a one-word clue, then pick who you suspect.',
    intro:
      'Find the Impostor is a guessing game for a get-together. At the start of each round every player receives the same secret word on their phone, say "meatball", except one person: the impostor, who does not know the word. ' +
      'Taking turns, each player types one clue word related to the secret word. A clue that is too obvious helps the impostor guess, and one that is too vague makes you look suspicious. ' +
      'After a short discussion, everyone votes for who they think the impostor is. If the impostor is caught, they still get one chance to guess the secret word and steal the win.',
    howTo: [
      'Open this page on a big screen. Every player scans the QR code with their own phone.',
      'Press Start. Check your phone: you either get the secret word or find out you are the impostor.',
      'On your turn, type one clue word. All clues appear on the big screen.',
      'Talk it over, then pick your suspect on your phone.',
      'A caught impostor may guess the secret word. A correct guess means the impostor still wins.',
    ],
    keys: [
      { key: '—', touch: 'Phone screen', action: 'See your secret word, type clues, vote' },
    ],
    tips: [
      'As a regular player, give clues only someone who knows the word would get. Avoid direct synonyms.',
      'As the impostor, listen to other clues first and pick a fairly general word.',
      'Watch for players who hesitate or whose clue just echoes someone else’s.',
    ],
    faq: [
      { q: 'Why does everyone need a phone?', a: 'Because the secret word must only be seen by its owner. There are no CPU players in this game.' },
      { q: 'How many players is ideal?', a: 'At least three, and it is best with five to ten. Up to 16 can play.' },
      { q: 'Can I change the discussion time?', a: 'Yes. Pick 30, 45 or 90 seconds in the lobby, along with the number of rounds and clue laps.' },
    ],
  },
  'gambar-tebak': {
    slug: 'draw-and-guess',
    name: 'Draw & Guess',
    tagline: 'Draw on your phone while friends guess on the big screen before time runs out',
    description: 'Play Draw & Guess free: a drawing and guessing game for 3–12 people. One player draws on their phone, the others type guesses. No download needed.',
    scoreLabel: 'Points',
    minutes: '5–15 minutes per game',
    kitKicker: 'Social game · 3–12 players · everyone uses a phone',
    kitNote: 'The drawer’s phone becomes the canvas. Guesses are typed on each player’s own phone.',
    kitHelp: 'Drawer: choose a word, then draw with your finger. Guessers: type guesses on your phone. Near misses are marked as close.',
    intro:
      'Draw & Guess is a take-turns drawing game. On your turn, pick one of a few words and draw it on your phone with your finger. Every stroke appears on the big screen as you draw. ' +
      'Everyone else types guesses on their own phone. The faster you guess, the more points you get, and the drawer scores for every player who gets it. ' +
      'As time runs down, hint letters appear one by one. Near misses are marked as close, so the room usually fills with shouts of "so close!".',
    howTo: [
      'Open this page on a laptop or TV and have every player scan the QR code.',
      'Choose the number of laps and the drawing time, then press Start.',
      'The drawer picks a word on their phone and draws. You can change colour and brush size or clear the canvas.',
      'Everyone else types guesses. A correct guess scores straight away.',
      'Everyone gets a turn to draw. Most points at the end wins.',
    ],
    keys: [
      { key: '—', touch: 'Phone screen', action: 'Draw with your finger or type guesses' },
    ],
    tips: [
      'Start with the big shapes and add detail later. Guessers usually go by the silhouette.',
      'Do not write letters or numbers. Draw the thing itself.',
      'As a guesser, type lots of short guesses. Wrong guesses cost nothing.',
    ],
    faq: [
      { q: 'Are there CPU players?', a: 'No. Draw & Guess needs at least three people, each with a phone.' },
      { q: 'What if my spelling is slightly off?', a: 'Near misses are marked as close but do not count yet, so try again with the right spelling.' },
      { q: 'What language are the words in?', a: 'English on this page, and Indonesian on the Indonesian edition of Gameriz.' },
    ],
  },
  'kuis-cepat': {
    slug: 'quick-quiz',
    name: 'Quick Quiz',
    tagline: 'Multiple-choice quiz: answer right and fastest for the most points',
    description: 'Play Quick Quiz free: a multiple-choice quiz for 1–16 people on a big screen. Answer on your phone; the faster you answer, the more you score.',
    scoreLabel: 'Points',
    minutes: '3–8 minutes per game',
    kitKicker: 'Quiz · 1–16 players · answer on your phone',
    kitNote: 'Choose 5, 10 or 15 questions and a time limit per question. Empty spots can be filled by the CPU.',
    kitHelp: 'Phone: tap one of the four answers. Keyboard: keys 1–4. Controller: A, B, X, Y.',
    intro:
      'Quick Quiz turns your TV or laptop into a quiz show set, with a podium for every player. Multiple-choice questions appear on the big screen, and each player answers by tapping one of four options on their phone. ' +
      'A correct answer is worth 500 points plus a speed bonus of up to 500. Get several right in a row for a streak bonus. ' +
      'The questions cover general knowledge, Indonesia, science, sport and food. Good for family gatherings, classrooms or killing time before dinner.',
    howTo: [
      'Open this page on a big screen and have players scan the QR code. You can also play solo with the keyboard.',
      'Choose the number of questions and the time limit, then press Start.',
      'Read the question on screen and tap your answer on your phone as fast as you can.',
      'When time is up, the correct answer and the points are shown.',
      'Most points after the last question wins.',
    ],
    keys: [
      { key: '1 – 4', touch: 'Tap an answer', action: 'Choose an answer' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Speed matters, but a wrong answer scores nothing at all. Read every option before you tap.',
      'Streak bonuses can turn the table around. Stay calm after one wrong answer.',
    ],
    faq: [
      { q: 'Can I play alone?', a: 'Yes, with a keyboard or one phone. Add CPU players if you want opponents.' },
      { q: 'Are the questions always the same?', a: 'Questions are drawn at random from a question bank, so the order and content change every game.' },
      { q: 'How many players can join?', a: 'Up to sixteen at once.' },
    ],
  },
  'jawaban-ngaco': {
    slug: 'fake-answers',
    name: 'Fake Answers',
    tagline: 'Make up convincing fake answers and fool your friends',
    description: 'Play Fake Answers free: a social game for 3–10 people. Write fake answers to odd trivia, then spot which answer is the real one. No download needed.',
    scoreLabel: 'Points',
    minutes: '5–12 minutes per game',
    kitKicker: 'Social game · 3–10 players · everyone uses a phone',
    kitNote: 'Everyone types answers on their own phone. The last round is worth double.',
    kitHelp: 'Everything happens on your phone: type a fake answer, then pick the answer you think is true.',
    intro:
      'Fake Answers uses odd but true trivia with the answer left blank. Everyone sees the same question on the big screen, then quietly types a convincing fake answer on their phone. ' +
      'All the fake answers are then mixed in with the real one, and each player picks the answer they think is true. ' +
      'Finding the real answer is worth 1,000 points, and every friend who falls for your fake answer is worth 500. The last round is worth double.',
    howTo: [
      'Open this page on a laptop or TV and have every player scan the QR code.',
      'Read the question on screen and type a fake answer on your phone before writing time runs out.',
      'All answers are shown in random order. Pick the one you think is true (you cannot pick your own).',
      'The screen reveals who wrote what, who got fooled, and the real answer.',
      'Most points after the last round wins.',
    ],
    keys: [
      { key: '—', touch: 'Phone screen', action: 'Type answers and pick answers' },
    ],
    tips: [
      'The best fake answers sound boring, not funny. Answers that are too funny rarely get picked.',
      'Match the question’s style: if it asks for a number, answer with a believable number.',
      'If you accidentally write the real answer, the game asks you to write something else.',
    ],
    faq: [
      { q: 'Are there CPU players?', a: 'No. The game needs at least three people, each with a phone.' },
      { q: 'How long is the writing time?', a: 'You can set 40, 50 or 70 seconds in the lobby.' },
      { q: 'Are the facts true?', a: 'Yes. Every real answer is a fact you can look up.' },
    ],
  },
  'tank-labirin': {
    slug: 'maze-tanks',
    name: 'Maze Tanks',
    tagline: 'Mini tank battles in a concrete maze where shells bounce off the walls',
    description: 'Play Maze Tanks free: a 3D party game for 2–8 people. Drive a mini tank through a random maze and hit rivals with bouncing shells. Phones are controllers.',
    scoreLabel: 'Rounds',
    minutes: '3–6 minutes per game',
    kitKicker: '3D party · 2–8 players · phones as controllers',
    kitNote: 'The maze changes every round. Empty spots can be filled by the CPU.',
    kitHelp: 'Phone: slide your left thumb to drive, FIRE to shoot. Keyboard: WASD/arrows · Space fire · Esc pause. Controller: stick · A fire.',
    intro:
      'Maze Tanks is a mini tank battle in a maze of concrete barriers that is generated fresh every round. Each player drives a tank in their slot colour. ' +
      'Shells bounce off walls up to twice, so an angled shot can hit a rival around a corner. A bounce can also hit you. ' +
      'Each tank can only have three shells in the air at once. The last tank standing wins the round, and the first to reach the target number of round wins is the champion.',
    howTo: [
      'Open this page on a big screen, have players scan the QR code and add CPU players if needed.',
      'Choose a target of 3 or 5 rounds, then press Start.',
      'Drive your tank with your left thumb. The barrel points where you are going.',
      'Press FIRE. Shells bounce off walls twice before they disappear.',
      'The last tank standing wins the round.',
    ],
    keys: [
      { key: 'WASD / Arrows', touch: 'Slide left thumb', action: 'Drive' },
      { key: 'Space / J', touch: 'FIRE button', action: 'Fire (up to 3 shells)' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Do not fire straight into a wall right in front of you. The shell can bounce back.',
      'Hiding behind a corner and banking a shot off a wall is often safer than a straight duel.',
      'After three shots you cannot fire until one disappears. Count your rivals’ shells too.',
    ],
    faq: [
      { q: 'Is the maze always the same?', a: 'No. A new random maze is generated every round.' },
      { q: 'Can I be hit by my own shell?', a: 'Yes. A bouncing shell does not care who fired it.' },
      { q: 'How many players can join?', a: 'Eight tanks, and empty spots can be filled by the CPU.' },
    ],
  },
  'tarik-tambang': {
    slug: 'tug-of-war',
    name: 'Tug of War',
    tagline: 'Red team vs White team: tap to the rhythm and drag them into the mud',
    description: 'Play Tug of War free: a 3D party game for 2–16 people, Red vs White. Tap two buttons in turn to the PULL beat. Phones are the controllers.',
    scoreLabel: 'Wins',
    minutes: '2–4 minutes per game',
    kitKicker: '3D team game · 2–16 players · phones as controllers',
    kitNote: 'Pick a team on your phone before the start. A team that is short gets CPU players.',
    kitHelp: 'Phone: tap LEFT and RIGHT in turn. Taps on the PULL beat are stronger. Keyboard: Space and Shift in turn.',
    intro:
      'Tug of War brings the classic Indonesian Independence Day contest into your living room. Players split into the Red team and the White team, facing each other on a village field with a mud pit in between. ' +
      'Your phone shows two big buttons, LEFT and RIGHT. Tap them in turn as fast as you can to pull. Taps that land on the "PULL!" call and the drum beat count for more, so a team with good rhythm can beat a team that just mashes. ' +
      'The team that drags the centre flag past its chalk line wins the pull. Play best of 1, 3 or 5.',
    howTo: [
      'Open this page on a big screen and have players scan the QR code. Pick Red or White on your phone.',
      'Choose best of and the CPU level, then press Start. CPU players fill a team that is short.',
      'Tap LEFT and RIGHT in turn. Tapping the same button over and over counts for very little.',
      'Try to land your taps right when PULL lights up.',
      'The first team to win the majority of pulls is the champion.',
    ],
    keys: [
      { key: 'Space / J', touch: 'LEFT button', action: 'Pull (left)' },
      { key: 'Shift / K', touch: 'RIGHT button', action: 'Pull (right)' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Rhythm beats speed. A tap on the beat is worth half again as much.',
      'Get your team to count out loud with the drum.',
      'Team strength is normalised, so a smaller team does not lose automatically.',
    ],
    faq: [
      { q: 'How do I pick a team?', a: 'After joining, tap Red or White on your phone. The lobby balances the teams and fills gaps with CPU players.' },
      { q: 'Does the bigger team always win?', a: 'No. Team strength is calculated so a difference in size does not decide the result on its own.' },
      { q: 'How many players can join?', a: 'Sixteen, eight per team.' },
    ],
  },
  'lomba-17an': {
    slug: 'independence-day-games',
    name: 'Independence Day Games',
    tagline: 'Sack race, cracker eating and marble-and-spoon on a village field',
    description: 'Play Independence Day Games free: a 3D party game for 2–12 people. Sack race, cracker eating and marble-and-spoon. Phones are the controllers.',
    scoreLabel: 'Points',
    minutes: '4–8 minutes per game',
    kitKicker: 'Village contests in 3D · 2–12 players · phones as controllers',
    kitNote: 'Play all three events in a row or pick just one. Empty spots can be filled by the CPU.',
    kitHelp: 'Sack race & crackers: tap the phone button on time. Marble: hold WALK and tilt the stick. Keyboard: Space = button, A/D = tilt.',
    intro:
      'Independence Day Games brings three classic contests from Indonesia’s 17 August celebrations to a village field decked out in red and white flags, with tents and a cheering crowd. ' +
      'The sack race tests rhythm: tap HOP right as your feet land, because tapping while still in the air makes you stumble. Cracker eating tests timing: a cracker swings on a string, and a bite only lands when it is right in front of your mouth. ' +
      'Marble-and-spoon tests balance: hold WALK to move while tilting the stick against the way the marble rolls. Each event gives points by finishing order, and the most points makes you the overall champion.',
    howTo: [
      'Open this page on a big screen and have players scan the QR code.',
      'Choose the events (all three or just one) and the CPU level, then press Start.',
      'Sack race: tap HOP every time you land. Too early = stumble.',
      'Cracker eating: watch your cracker on screen and tap BITE when it is in the middle. Finish 10 bites.',
      'Marble-and-spoon: hold WALK to move and tilt the stick to keep the marble on the spoon. Drop it and you slide back a little.',
    ],
    keys: [
      { key: 'Space / J', touch: 'HOP / BITE / WALK button', action: 'Event action' },
      { key: 'A / D or ← / →', touch: 'Slide left thumb', action: 'Tilt the spoon (marble)' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'In the sack race, a steady rhythm is faster than frantic tapping.',
      'The cracker swings wilder as it gets smaller. Wait for the next swing instead of biting blindly.',
      'In marble-and-spoon, stop walking for a moment when the marble starts rolling toward the edge.',
    ],
    faq: [
      { q: 'Can I pick just one event?', a: 'Yes. In the lobby choose All three, Sack Race, Cracker or Marble.' },
      { q: 'How are points counted?', a: 'The winner of an event gets as many points as there are players, second place one fewer, and so on.' },
      { q: 'How many players can join?', a: 'Twelve, and empty spots can be filled by the CPU.' },
    ],
  },
  'basket-jalanan': {
    slug: 'street-basketball',
    name: 'Street Basketball',
    tagline: '3-on-3 streetball on an asphalt court: pass, steal, shoot',
    description: 'Play Street Basketball free: 3-on-3 3D streetball for 2–6 people. Pass, steal and shoot from beyond the arc for 2 points. Phones are the controllers.',
    scoreLabel: 'Points',
    minutes: '3–8 minutes per game',
    kitKicker: '3D streetball · 3-on-3 · phones as controllers',
    kitNote: 'One hoop, half court. A team that is short gets CPU players.',
    kitHelp: 'Phone: slide your left thumb to move, PASS/STEAL and SHOOT. Keyboard: WASD · Space pass/steal · Shift shoot. Controller: A pass/steal · B shoot.',
    intro:
      'Street Basketball is 3-on-3 streetball on a half-court of asphalt, ringed by a chain-link fence, a brick wall with a mural, and spectators from the next street over. ' +
      'The Red and White teams fight over one hoop. Shots from inside the arc are worth 1 point, and from beyond it 2. Your chance of scoring drops with distance and with how tightly you are guarded. ' +
      'After a basket, the other team takes the ball at the top of the court. The first team to the target wins, or the team ahead when time runs out.',
    howTo: [
      'Open this page on a big screen, have players scan the QR code and pick a team on their phone.',
      'Choose the target score, game length and CPU level, then press Start.',
      'With the ball: PASS to a teammate in the direction of the stick, or SHOOT at the hoop.',
      'On defence: get close to the ball handler and press STEAL to try to take it.',
      'A loose ball off the rim belongs to whoever grabs it first.',
    ],
    keys: [
      { key: 'WASD / Arrows', touch: 'Slide left thumb', action: 'Move' },
      { key: 'Space / J', touch: 'PASS / STEAL button', action: 'Pass or steal' },
      { key: 'Shift / K', touch: 'SHOOT button', action: 'Shoot' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Open shots are far more accurate. Pass to a free teammate before you shoot.',
      'A lay-up under the hoop almost always goes in. Driving to the rim often beats a long shot.',
      'Steals are easier when the ball handler has been dribbling for a while.',
      'If the score is tied when time runs out, the next basket wins.',
    ],
    faq: [
      { q: 'How many players are needed?', a: 'Two to six human players. Any gaps on each team are filled by the CPU up to 3-on-3.' },
      { q: 'What is each shot worth?', a: 'One point from inside the arc and two from beyond it, as in 3x3 basketball.' },
      { q: 'What if it is tied when time runs out?', a: 'Play continues and the team that scores next wins.' },
    ],
  },
  'pesta-papan': {
    slug: 'party-board',
    name: 'Party Board',
    tagline: 'Roll the die, collect coins, buy stars and win mini-games',
    description: 'Play Party Board free: a 3D board game for 2–8 people. Roll dice, collect coins and stars, then battle in a mini-game every round. Phones are controllers.',
    scoreLabel: 'Stars',
    minutes: '15–40 minutes per game',
    kitKicker: '3D board game · 2–8 players · phones as controllers',
    kitNote: 'Every round ends with a random mini-game from the other Party Kit games. Empty spots can be filled by the CPU.',
    kitHelp: 'Phone: tap ROLL DIE on your turn, then follow the mini-game controls on your phone. Keyboard: Space to roll.',
    intro:
      'Party Board is a giant board game laid out in a city park, with a fountain in the middle. Each player is a piece hopping along a path of stone tiles. ' +
      'Everyone rolls at the same time and moves that many tiles. Blue tiles give 3 coins, red tiles take 3, and green tiles trigger a random event, like finding a wallet or catching a scooter taxi to the star. Pass the star with 10 coins to buy it. ' +
      'At the end of every round, everyone plays a short mini-game: Hot Bomb, Bun Sumo, Floor Is Lava, Tug of War, Independence Day Games and more. The mini-game winner earns 10 coins. Most stars wins, and coins break ties.',
    howTo: [
      'Open this page on a big screen, have players scan the QR code and add CPU players if needed.',
      'Choose the number of rounds (5, 8 or 12), then press Start.',
      'Tap ROLL DIE on your phone. Your piece moves as many tiles as you rolled.',
      'Pass the star tile with at least 10 coins to buy a star. The star then moves to another tile.',
      'Once everyone has landed, play the mini-game. Mini-game ranks pay 10, 6, 4 or 2 coins.',
    ],
    keys: [
      { key: 'Space / J', touch: 'ROLL DIE button', action: 'Roll the die' },
      { key: 'Depends on mini-game', touch: 'Phone controls', action: 'Play the mini-game' },
      { key: 'Esc / P', touch: 'Pause button', action: 'Pause' },
    ],
    tips: [
      'Mini-games pay the most coins. A mini-game winner can almost always afford the next star.',
      'Passing the GO tile pays 3 extra coins.',
      'Green tiles are a gamble. A coin swap can be a huge win or a huge loss.',
    ],
    faq: [
      { q: 'Which mini-games can come up?', a: 'Random picks from the other Party Kit games, such as Hot Bomb, Bun Sumo, Floor Is Lava, Tug of War, Independence Day Games, Maze Tanks, Quick Quiz, and Street Basketball for 6 players or fewer.' },
      { q: 'How long is a game?', a: 'About 15 minutes for 5 rounds up to 40 minutes for 12 rounds, depending on the number of players.' },
      { q: 'Who wins?', a: 'The player with the most stars. If stars are tied, most coins wins.' },
    ],
  },
};
