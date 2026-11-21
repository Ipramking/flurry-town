// Lucky Igloo prize wheel, shared by the server (pays out what the chain draws), the client (draws the wheel with
// each slice sized by its real odds) and the publish script (puts the same table on-chain, where anyone can read it).
// Flakes and cosmetics only: no cash value. Average payout is a little under the cost, so it's a Flakes sink.
export const SPIN_COST = 10;
export const SPINS_PER_DAY = 20;
export const PRIZES = [
  { flakes: 0, sku: '', weight: 37, label: 'Snowball', color: '#bcd0e8' },
  { flakes: 5, sku: '', weight: 30, label: '5', color: '#7cc3f0' },
  { flakes: 10, sku: '', weight: 16, label: '10', color: '#38bdf8' },
  { flakes: 20, sku: '', weight: 10, label: '20', color: '#2f6bd1' },
  { flakes: 50, sku: '', weight: 4, label: '50', color: '#8657da' },
  { flakes: 100, sku: '', weight: 1, label: '100', color: '#e58bd3' },
  { flakes: 0, sku: 'acc:halo', weight: 1, label: 'Halo', color: '#ffe9a0' },
  { flakes: 0, sku: 'fur:f4c84a', weight: 1, label: 'Golden fur', color: '#f4c84a' },
];
export const TOTAL = PRIZES.reduce((a, p) => a + p.weight, 0);
export const odds = (p) => `${((p.weight / TOTAL) * 100).toFixed(p.weight / TOTAL < 0.02 ? 0 : 0)}%`;
