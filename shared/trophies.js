// Trophies: soulbound objects minted straight to your wallet when you earn them (move/flurry/sources/trophy.move,
// `key` without `store`, so they can't be sold or moved). Each one is earned once per player. The server decides
// (server/src/ledger.js); the client shows the collection, earned or still to find.
export const GAME_NAMES = { dash: 'Avalanche Dash', race: 'Snow Race', sumo: 'Ice Sumo', snowball: 'Snowball Showdown' };
export const HELPER_JOBS = 10; // jobs done for the townsfolk
export const FRIENDS = 5; // townsfolk who call you a friend

// every trophy there is, in the order the collection shows them
export const TROPHY_KEYS = [
  'record:dash',
  'podium:dash',
  'record:race',
  'podium:race',
  'win:sumo',
  'podium:sumo',
  'record:sumo',
  'win:snowball',
  'mvp:snowball',
  'podium:snowball',
  'record:snowball',
  'helper',
  'friend',
  'jackpot',
];

// key -> how it reads. rank: the podium place for podium trophies (1-3), 1 for records, otherwise 0.
// hint: how to earn it, shown on the empty slot.
export function trophyInfo(key, rank = 0) {
  const [kind, game] = String(key).split(':');
  const g = GAME_NAMES[game];
  switch (kind) {
    case 'record':
      return g && { key, game: g, title: `${g} record`, blurb: 'Number one on the board', hint: `Top the ${g} board`, image: 'record', rank: 1 };
    case 'podium':
      return g && { key, game: g, title: `${g} podium`, blurb: rank ? `Made the top three (#${rank})` : 'Made the top three', hint: `Reach the ${g} top three`, image: 'podium', rank: Math.max(1, Math.min(3, rank || 3)) };
    case 'win':
      return g && { key, game: g, title: `First ${g} win`, blurb: 'Won a round in the Yeti Arena', hint: `Win a round of ${g}`, image: 'win', rank: 0 };
    case 'mvp':
      return g && { key, game: g, title: 'Snowball MVP', blurb: 'Most freezes in a round', hint: 'Freeze the most yetis in a Snowball Showdown round', image: 'mvp', rank: 0 };
    case 'helper':
      return { key, game: 'Flurry Town', title: 'Good neighbour', blurb: `Did ${HELPER_JOBS} jobs for the townsfolk`, hint: `Finish ${HELPER_JOBS} jobs for the townsfolk`, image: 'helper', rank: 0 };
    case 'friend':
      return { key, game: 'Flurry Town', title: 'Friend of the town', blurb: `${FRIENDS} townsfolk call you a friend`, hint: `Make ${FRIENDS} friends among the townsfolk`, image: 'friend', rank: 0 };
    case 'jackpot':
      return { key, game: 'Lucky Igloo', title: 'Lucky Igloo jackpot', blurb: 'Hit a 1% prize on the wheel', hint: 'Land a 1% prize at the Lucky Igloo', image: 'jackpot', rank: 0 };
  }
  return null;
}
