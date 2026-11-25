// The story arcs (lane F2): three to start, four missions each, cartoon tone, with the townsfolk where they fit.
// Each mission needs the one before it; each pays once. Places: the village (radius 110, gates on the four roads),
// the Grumble Gang's west camp (-214, 140), the old quarry south-east where the Rogue yeti prowls (164, -145), and the
// north woods where the rogue snowmen lurk (-88, 238). The Lucky Igloo stands by the plaza (10.5, 12.5). Every spot is clear of the igloos (server/test/stories.mjs checks).
export const STORIES = {
  // ---- The Grumble Gang: robbed on the road, their tracks, into their camp, and their boss
  gg1: {
    arc: 'The Grumble Gang',
    title: 'Held up on the road',
    giver: 'sprocket',
    intro: "Run this crate of spare parts out to Tundra's cabin, west of town? Watch the road: the Grumble Gang's been bold lately.",
    pay: 40,
    steps: [
      { kind: 'goto', at: [-110, 0], r: 6, text: 'Take the crate out of the west gate' },
      { kind: 'defend', at: [-140, 12], r: 18, foes: 3, seconds: 70, lives: 3, checkpoint: true, text: 'Ambush! Keep the Grumble Gang off the crate' },
      { kind: 'chase', from: [-150, 18], seconds: 60, speed: 5.5, checkpoint: true, text: 'One of them grabbed the crate and ran! Catch him!' },
      { kind: 'deliver', to: 'tundra', item: 'the crate', line: "My spare parts! Bandits on the road, eh? That gang's getting bolder by the day.", text: "Take the crate to Tundra, by the campfire west of town" },
    ],
  },
  gg2: {
    arc: 'The Grumble Gang',
    title: 'Tracks in the snow',
    giver: 'tundra',
    needs: ['gg1'],
    intro: "Those bandits left tracks a blind penguin could follow. Follow them, and find out where the gang's hiding.",
    pay: 40,
    steps: [
      { kind: 'collect', items: [[-160, 60], [-172, 82], [-186, 104], [-196, 118]], item: 'bandit tracks', text: "Follow the bandits' tracks into the hills" },
      { kind: 'goto', at: [-196, 124], r: 5, text: 'Creep up to the ridge above their camp' },
      { kind: 'survive', at: [-196, 124], r: 8, seconds: 10, text: 'Keep still and count the bandits...' },
      { kind: 'talk', npc: 'hailey', line: "Three of them, camped at the old west fire pit? Good work. The Patrol will take it from here... for now.", text: 'Tell Chief Hailey what you saw' },
    ],
  },
  gg3: {
    arc: 'The Grumble Gang',
    title: 'Into the camp',
    giver: 'hailey',
    needs: ['gg2'],
    intro: "The gang's stash is in that camp: everything they've pinched this month. Sneak in, take it back, and get out fast.",
    pay: 50,
    steps: [
      { kind: 'goto', at: [-196, 124], r: 5, checkpoint: true, text: 'Get back to the ridge above the camp' },
      { kind: 'collect', items: [[-218, 146], [-210, 133], [-221, 136]], item: 'stolen goods', text: 'Sneak in and take back the stolen goods' },
      { kind: 'race', at: [-110, 0], r: 6, seconds: 75, checkpoint: true, text: "Out! Back through the west gate before they catch you" },
      { kind: 'deliver', to: 'hailey', item: 'the stolen goods', line: "Every last mitten! The gang will be hopping mad. Which means their boss will come out...", text: 'Bring the stolen goods to Chief Hailey' },
    ],
  },
  gg4: {
    arc: 'The Grumble Gang',
    title: "The Gang's boss",
    giver: 'hailey',
    needs: ['gg3'],
    intro: "The boss is holed up at the old quarry south-east, with that Rogue yeti for muscle. Today, we end this. Carefully.",
    pay: 80,
    steps: [
      { kind: 'goto', at: [150, -125], r: 8, text: 'Head to the old quarry, south-east of town' },
      { kind: 'defend', at: [150, -125], r: 22, foes: 4, seconds: 90, lives: 3, checkpoint: true, text: 'The boss sends the whole gang! Hold the quarry gate' },
      { kind: 'chase', from: [168, -134], seconds: 75, speed: 5.5, checkpoint: true, text: "The boss is running for it! Catch him!" },
      { kind: 'talk', npc: 'hailey', line: "The boss of the Grumble Gang, cooling his heels in the Cooler! Flurry Town owes you one.", text: 'Bring the news to Chief Hailey' },
    ],
  },

  // ---- Snow Patrol rookie: the beat, lost property, a hat snatcher, the night watch (ties into lane D)
  pr1: {
    arc: 'Snow Patrol rookie',
    title: 'First day on the beat',
    giver: 'hailey',
    intro: "So you want to be Patrol? Walk the beat with Officer Brr today. Keep up, and keep your eyes open.",
    pay: 30,
    steps: [
      { kind: 'escort', npc: 'brr', at: [0, 18], r: 6, text: 'Walk the beat with Officer Brr: the plaza first' },
      { kind: 'escort', npc: 'brr', at: [0, 104], r: 6, text: 'On to the north gate' },
      { kind: 'escort', npc: 'brr', at: [-30, 5], r: 6, text: 'And back to the Patrol post' },
      { kind: 'talk', npc: 'hailey', line: "Not bad for a first day, rookie. Not bad at all.", text: 'Report to Chief Hailey' },
    ],
  },
  pr2: {
    arc: 'Snow Patrol rookie',
    title: 'Lost and found',
    giver: 'hailey',
    needs: ['pr1'],
    intro: "Four reports of lost property this morning. A Patrol officer always returns what's lost.",
    pay: 30,
    steps: [
      { kind: 'collect', items: [[-40, 40], [40, 50], [55, -20], [-46, -39]], item: 'lost property', text: 'Collect the lost property reported round the village' },
      { kind: 'deliver', to: 'frosty', item: 'the lost property', line: "My mittens! And my... other mittens! And somebody's teapot?", text: 'Take it all to Frosty at lost & found' },
    ],
  },
  pr3: {
    arc: 'Snow Patrol rookie',
    title: 'Stop, thief!',
    giver: 'hailey',
    needs: ['pr2'],
    intro: "The Mayor's been robbed! Get over to the Town Hall, rookie. Quick!",
    pay: 40,
    steps: [
      { kind: 'talk', npc: 'mayor', line: "My top hat! A bandit snatched it right off my head and ran off north!", text: 'Talk to Mayor Plume' },
      { kind: 'chase', from: [-10, 41.5], seconds: 60, speed: 5, checkpoint: true, text: 'Catch the hat snatcher!' },
      { kind: 'deliver', to: 'mayor', item: 'the top hat', line: "My hat! Rookie, you're a credit to the Patrol. I'll be telling the Chief.", text: 'Give the Mayor back his hat' },
    ],
  },
  pr4: {
    arc: 'Snow Patrol rookie',
    title: 'Night watch',
    giver: 'dusk',
    needs: ['pr3'],
    intro: "Chief says you're ready for the night watch. The north gate. Nobody gets in who shouldn't.",
    pay: 60,
    steps: [
      { kind: 'goto', at: [0, 104], r: 6, text: 'Take the night watch at the north gate' },
      { kind: 'defend', at: [0, 104], r: 20, foes: 4, seconds: 90, lives: 3, checkpoint: true, text: 'Bandits are sneaking in! Stop them at the gate' },
      { kind: 'talk', npc: 'dusk', line: "Quiet as snow, thanks to you. Here: your badge, Officer.", text: 'Report to Officer Dusk' },
    ],
  },

  // ---- The Snowglobe Rescue: the Lucky Igloo's prize snowglobe is stolen (a rescue, never a heist: the Flakes rule)
  sr1: {
    arc: 'The Snowglobe Rescue',
    title: "The snowglobe's gone!",
    giver: 'sirflake',
    intro: "HEAR YE! The Lucky Igloo's prize snowglobe has been STOLEN! A hero is needed! You'll do!",
    pay: 40,
    steps: [
      { kind: 'goto', at: [13, 16.5], r: 4, text: 'Go to the Lucky Igloo' },
      { kind: 'collect', items: [[24, 24], [14, 30], [-24, -8]], item: 'clue', text: 'Look for clues: by the cafe, the bakery and the Games Hall' },
      { kind: 'talk', npc: 'frosty', line: "That glove? Not a yeti's. Knitted in the Grumble Gang's colours, that is.", text: 'Ask Frosty about the glove you found' },
      { kind: 'talk', npc: 'sirflake', line: 'HEAR YE! The thief is a Grumble! But which one, and where?', text: 'Tell Sir Flake' },
    ],
  },
  sr2: {
    arc: 'The Snowglobe Rescue',
    title: 'Friends in need',
    giver: 'sirflake',
    needs: ['sr1'],
    intro: 'A hero needs friends! Ask someone who owes you a good turn to help you track the thief.',
    pay: 40,
    steps: [
      { kind: 'talk', npc: 'friend', line: 'Count me in! I saw sled tracks heading out of the north gate last night.', text: "Ask a friend in town for help (anyone you've done three good turns for)" },
      { kind: 'goto', at: [0, 110], r: 6, text: 'Follow the sled tracks to the north gate' },
      { kind: 'collect', items: [[-20, 140], [-40, 170], [-60, 198]], item: 'sled tracks', text: 'Follow the tracks into the north woods' },
      { kind: 'goto', at: [-70, 212], r: 5, text: "Up to the lookout above the thief's hideout" },
    ],
  },
  sr3: {
    arc: 'The Snowglobe Rescue',
    title: "The thief's hideout",
    giver: 'sirflake',
    needs: ['sr2'],
    intro: "The hideout's watched by rogue snowmen. Patience, then the snowglobe, then RUN.",
    pay: 60,
    steps: [
      { kind: 'goto', at: [-72, 214], r: 5, checkpoint: true, text: 'Back to the lookout above the hideout' },
      { kind: 'survive', at: [-72, 214], r: 10, seconds: 12, text: 'Wait for the rogue snowmen to look away' },
      { kind: 'collect', items: [[-84, 230]], item: 'the snowglobe', text: 'Grab the snowglobe!' },
      { kind: 'chase', from: [-80, 236], seconds: 90, speed: 6.8, checkpoint: true, text: "The thief's after it on a sled! Catch them (a ride helps)!" },
    ],
  },
  sr4: {
    arc: 'The Snowglobe Rescue',
    title: 'Home again',
    giver: 'sirflake',
    needs: ['sr3'],
    intro: "You have it? Then bring it home where it belongs!",
    pay: 50,
    steps: [
      { kind: 'deliver', at: [13, 16.5], r: 4, item: 'the snowglobe', text: 'Carry the snowglobe back to the Lucky Igloo' },
      { kind: 'talk', npc: 'sirflake', line: 'HEAR YE, HEAR YE! The snowglobe is HOME, thanks to our very own hero!', text: 'Tell Sir Flake the good news' },
    ],
  },
};
