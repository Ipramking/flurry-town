// The NFTs a player hangs on their igloo's walls (lane K3). The worker reads each one from Sui itself (any
// collection): a picture only goes up if that NFT is really in the player's wallet, and only the NFT's own picture
// (its Display) is used, never a link the player sends.
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { normalizeSuiAddress, isValidSuiObjectId } from '@mysten/sui/utils';
import { READ_URLS, MAX_PICKS, nftImage } from '../../shared/nft.js';

const clients = {};
const reader = (network) => (clients[network] ??= new SuiGrpcClient({ baseUrl: READ_URLS[network], network }));

// local test runs only (DEV_TOOLS): pretend NFTs, so the tests need no wallet holding real ones
function devPicks(ids) {
  return ids.map((id, i) => {
    if (id.includes('notmine')) throw new Error("One of those NFTs isn't in your wallet.");
    return { object: id, name: `Test picture ${i + 1}`, image: '/trophies/record.png' };
  });
}

// [{ object, name, image }] for the picks, in order, or throws with a message for the player
export async function checkNfts(env, network, owner, ids) {
  if (!READ_URLS[network]) throw new Error('Pick mainnet or testnet.');
  if (!Array.isArray(ids)) throw new Error('No pictures sent.');
  if (ids.length > MAX_PICKS) throw new Error(`Up to ${MAX_PICKS} pictures fit on the walls.`);
  if (new Set(ids).size !== ids.length) throw new Error('The same picture twice.');
  if (!ids.length) return [];
  if (env.DEV_TOOLS === '1' && ids.every((id) => typeof id === 'string' && id.startsWith('dev-nft-'))) return devPicks(ids);
  if (!ids.every((id) => typeof id === 'string' && isValidSuiObjectId(id))) throw new Error("That isn't a Sui object.");
  let res;
  try {
    res = await reader(network).core.getObjects({ objectIds: ids, include: { display: true } });
  } catch {
    throw new Error(`Couldn't reach Sui ${network}. Try again in a moment.`);
  }
  const me = normalizeSuiAddress(owner);
  return res.objects.map((o) => {
    if (!o || o instanceof Error || !o.objectId) throw new Error('One of those NFTs could not be found.');
    if (o.owner?.$kind !== 'AddressOwner' || normalizeSuiAddress(o.owner.AddressOwner) !== me) throw new Error("One of those NFTs isn't in your wallet.");
    const d = o.display?.output ?? {};
    const image = nftImage(d.image_url ?? d.img_url ?? d.image);
    if (!image) throw new Error('One of those NFTs has no picture we can show.');
    return { object: o.objectId, name: String(d.name ?? 'NFT').slice(0, 60), image };
  });
}
