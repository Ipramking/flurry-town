// Reading a Sui wallet from the phone (lane K): the SUI balance and the NFTs, on mainnet or testnet. Read-only: no
// signing and no transactions. The Sui client only loads the first time the Wallet app needs it.
import { READ_URLS, nftImage } from '../../../shared/nft.js';

const clients = {};
async function client(network) {
  if (!READ_URLS[network]) throw new Error(`unknown network ${network}`);
  if (!clients[network]) {
    const { SuiGrpcClient } = await import('@mysten/sui/grpc');
    clients[network] = new SuiGrpcClient({ baseUrl: READ_URLS[network], network });
  }
  return clients[network];
}

// SUI held (coins and the address balance together), in SUI
export async function suiBalance(owner, network) {
  const { balance } = await (await client(network)).core.getBalance({ owner });
  return Number(balance.balance) / 1e9;
}

const typeName = (t) => String(t).split('::').pop().replace(/<.*$/, '');
const moduleName = (t) => String(t).split('::')[1] ?? 'NFT';

// one page of the wallet's NFTs that have a picture: { nfts: [{ id, name, image, collection }], cursor (next page) }
export async function listNfts(owner, network, cursor = null) {
  const res = await (await client(network)).core.listOwnedObjects({ owner, cursor, limit: 50, include: { display: true } });
  const nfts = [];
  for (const o of res.objects) {
    if (/::coin::Coin</.test(o.type)) continue;
    const d = o.display?.output ?? {};
    const image = nftImage(d.image_url ?? d.img_url ?? d.image);
    if (!image) continue;
    nfts.push({
      id: o.objectId,
      name: String(d.name ?? typeName(o.type)).slice(0, 60),
      image,
      collection: String(d.collection_name ?? d.project_name ?? moduleName(o.type)).slice(0, 40),
    });
  }
  return { nfts, cursor: res.hasNextPage ? res.cursor : null };
}
