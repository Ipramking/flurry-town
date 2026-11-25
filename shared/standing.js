// Standing pays off (lane M4): what the townsfolk, and the organisations they belong to, do for someone they like.
// The server works it out from the standing it keeps (good turns: helped, jobs done, gifts; against: snowballs
// thrown) and applies it when it charges and pays; the client only shows it.
export const FRIEND_OFF = 0.1; // a friend's shop: 10% off
export const ORG_OFF = 0.05; // 5% more where their organisation likes you too
export const MAX_OFF = 0.15;
export const FRIEND_JOB = 1.25; // a friend's jobs pay a quarter more
export const FRIEND_LEND = 2; // and a friend lends their ride for twice as long
// who keeps each shop (its counter's discount follows their standing with you)
export const SHOP_KEEPERS = { cafe: 'biscuit', clinic: 'doc', patrol: 'hailey', lodge: 'fondue', summit: 'peaks', outfits: 'velvet', garage: 'sprocket', estates: 'mortimer' };

export const goodOf = (st) => (st?.helped ?? 0) + (st?.missions ?? 0) + (st?.gifts ?? 0);

// one of the townsfolk's view of you: stranger, known, friend (three good turns), or a grudge (more harm than good)
export function relation(st) {
  if (!st) return 'stranger';
  const good = goodOf(st);
  if ((st.hurt ?? 0) > good) return 'grudge';
  if (good >= 3) return 'friend';
  return st.met ? 'known' : 'stranger';
}

// an organisation's view of you: its members' standings together (friend: six good turns across them, no grudge)
export function orgRelation(sts) {
  const good = sts.reduce((a, st) => a + goodOf(st), 0);
  const bad = sts.reduce((a, st) => a + (st?.hurt ?? 0), 0);
  if (bad > good) return 'grudge';
  if (good >= 6) return 'friend';
  return good >= 1 || sts.some((st) => st?.met) ? 'known' : 'stranger';
}

// the discount at a shop: the keeper's friendship, then their organisation's; nothing at all with a grudge
export function discount(rel, orgRel) {
  if (rel === 'grudge' || orgRel === 'grudge') return 0;
  return Math.min(MAX_OFF, (rel === 'friend' ? FRIEND_OFF : 0) + (orgRel === 'friend' ? ORG_OFF : 0));
}

// a price after a discount (never more than MAX_OFF off, never below 1 Flake)
export const priceAfter = (price, off = 0) => (price > 0 ? Math.max(1, Math.round(price * (1 - Math.min(MAX_OFF, Math.max(0, Number(off) || 0))))) : price);
