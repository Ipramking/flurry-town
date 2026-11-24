// Reading a player's own Sui wallet (lane K): the networks we read, how many NFTs fit on an igloo's walls, which
// pictures we're happy to show, and where a Sui explorer shows a transaction, an object or an account.
// Read-only: nothing here signs anything.
export const READ_URLS = {
  mainnet: 'https://fullnode.mainnet.sui.io:443',
  testnet: 'https://fullnode.testnet.sui.io:443',
};
export const MAX_PICKS = 6; // NFT pictures on an igloo's walls

// an NFT's picture as a URL we'll load: https, IPFS (through a public gateway) or a small inline raster image.
// Anything else (http, scripts, SVG, odd characters) gets no picture.
export function nftImage(raw) {
  const u = String(raw ?? '').trim();
  if (!u) return null;
  if (/^ipfs:\/\//i.test(u)) {
    const path = u.replace(/^ipfs:\/\/(ipfs\/)?/i, '');
    return path.length <= 300 && /^[\w./%-]+$/.test(path) ? `https://ipfs.io/ipfs/${path}` : null;
  }
  if (/^https:\/\/[^\s"'<>\\]+$/i.test(u)) return u.length <= 600 ? u : null;
  if (/^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(u)) return u.length <= 150000 ? u : null;
  return null;
}

// a Suiscan page for a transaction ('tx'), an object ('object') or an account ('account'); none on a local network
export function explorer(network, what, id) {
  if (!['mainnet', 'testnet', 'devnet'].includes(network) || !id) return null;
  return `https://suiscan.xyz/${network}/${what}/${id}`;
}
