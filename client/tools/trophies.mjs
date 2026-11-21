// Draw the trophy images (cel-shaded cups with ink outlines, one emblem each) to client/public/trophies/*.png.
// They're what wallets show for the soulbound Trophy objects (Display image_url) and what the trophy case shows.
// node tools/trophies.mjs
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync as require_ } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/trophies');
mkdirSync(outDir, { recursive: true });

// image -> [cup colour, shade, light, emblem]
const CUPS = {
  record: ['#f4c84a', '#c99a24', '#fff1b8', 'star'],
  podium: ['#c9d6e6', '#8fa3bd', '#ffffff', 'podium'],
  win: ['#e0955a', '#b0662f', '#ffd4ad', 'laurel'],
  mvp: ['#7cd8ff', '#3a9fd6', '#e6f8ff', 'snowball'],
  helper: ['#7fd39a', '#3f9a5f', '#e2ffe9', 'house'],
  friend: ['#f49ac1', '#c9608f', '#ffe3f0', 'heart'],
  jackpot: ['#b48cff', '#7d55d6', '#efe4ff', 'clover'],
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
await page.setContent('<html><body style="margin:0;background:transparent"></body></html>');
for (const [name, [main, shade, light, emblem]] of Object.entries(CUPS)) {
  const url = await page.evaluate(
    ({ main, shade, light, emblem }) => {
      const c = document.createElement('canvas');
      c.width = c.height = 512;
      const g = c.getContext('2d');
      const INK = '#0b1226';
      g.lineJoin = 'round';
      g.lineCap = 'round';
      const path = (fn) => {
        g.beginPath();
        fn();
      };
      const fillInk = (fill, w = 14) => {
        g.fillStyle = fill;
        g.fill();
        g.lineWidth = w;
        g.strokeStyle = INK;
        g.stroke();
      };
      // soft glow behind
      const glow = g.createRadialGradient(256, 230, 40, 256, 230, 250);
      glow.addColorStop(0, `${main}66`);
      glow.addColorStop(1, `${main}00`);
      g.fillStyle = glow;
      g.fillRect(0, 0, 512, 512);
      // base
      path(() => g.roundRect(146, 404, 220, 58, 14));
      fillInk(shade);
      path(() => g.roundRect(176, 372, 160, 40, 10));
      fillInk(main);
      // stem
      path(() => {
        g.moveTo(232, 300);
        g.lineTo(280, 300);
        g.lineTo(292, 376);
        g.lineTo(220, 376);
        g.closePath();
      });
      fillInk(shade);
      // handles
      for (const s of [-1, 1]) {
        path(() => {
          g.moveTo(256 + s * 118, 120);
          g.bezierCurveTo(256 + s * 200, 110, 256 + s * 200, 250, 256 + s * 92, 262);
        });
        g.lineWidth = 34;
        g.strokeStyle = INK;
        g.stroke();
        g.lineWidth = 16;
        g.strokeStyle = main;
        g.stroke();
      }
      // bowl
      const bowl = () => {
        g.moveTo(126, 92);
        g.lineTo(386, 92);
        g.bezierCurveTo(386, 250, 340, 316, 256, 318);
        g.bezierCurveTo(172, 316, 126, 250, 126, 92);
        g.closePath();
      };
      path(bowl);
      fillInk(main);
      // cel shade: the right third darker, a light streak on the left
      g.save();
      path(bowl);
      g.clip();
      g.fillStyle = shade;
      g.beginPath();
      g.moveTo(300, 80);
      g.bezierCurveTo(330, 180, 320, 260, 270, 330);
      g.lineTo(420, 330);
      g.lineTo(420, 80);
      g.closePath();
      g.fill();
      g.fillStyle = light;
      g.beginPath();
      g.roundRect(158, 112, 26, 130, 13);
      g.fill();
      g.restore();
      path(bowl);
      g.lineWidth = 14;
      g.strokeStyle = INK;
      g.stroke();
      // rim
      path(() => g.roundRect(112, 72, 288, 36, 16));
      fillInk(light);
      // emblem on the bowl
      const cx = 256;
      const cy = 196;
      g.fillStyle = '#fffaf0';
      g.strokeStyle = INK;
      g.lineWidth = 9;
      g.beginPath();
      if (emblem === 'star') {
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 26 : 60;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        g.closePath();
      } else if (emblem === 'podium') {
        g.rect(cx - 66, cy - 6, 44, 50);
        g.rect(cx - 22, cy - 40, 44, 84);
        g.rect(cx + 22, cy + 14, 44, 30);
      } else if (emblem === 'laurel') {
        // two arcs of leaves rising from the bottom, like a wreath
        for (const s of [-1, 1]) {
          for (let i = 0; i < 5; i++) {
            const phi = 0.55 + i * 0.45;
            const x = cx + s * Math.sin(phi) * 50;
            const y = cy + 4 + Math.cos(phi) * 50;
            const rot = s * (Math.PI / 2 - phi);
            g.moveTo(x + Math.cos(rot) * 17, y + Math.sin(rot) * 17);
            g.ellipse(x, y, 17, 8, rot, 0, Math.PI * 2);
          }
        }
      } else if (emblem === 'snowball') {
        g.arc(cx, cy + 4, 44, 0, Math.PI * 2);
      } else if (emblem === 'house') {
        g.moveTo(cx - 52, cy - 2);
        g.lineTo(cx, cy - 50);
        g.lineTo(cx + 52, cy - 2);
        g.lineTo(cx + 40, cy - 2);
        g.lineTo(cx + 40, cy + 46);
        g.lineTo(cx - 40, cy + 46);
        g.lineTo(cx - 40, cy - 2);
        g.closePath();
      } else if (emblem === 'heart') {
        g.moveTo(cx, cy + 48);
        g.bezierCurveTo(cx - 80, cy - 6, cx - 40, cy - 64, cx, cy - 26);
        g.bezierCurveTo(cx + 40, cy - 64, cx + 80, cy - 6, cx, cy + 48);
        g.closePath();
      } else if (emblem === 'clover') {
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 + Math.PI / 4;
          const x = cx + Math.cos(a) * 28;
          const y = cy - 6 + Math.sin(a) * 28;
          g.moveTo(x + 26, y);
          g.arc(x, y, 26, 0, Math.PI * 2);
        }
      }
      g.fill();
      g.stroke();
      if (emblem === 'snowball') {
        // a sparkle on the snowball
        g.beginPath();
        g.fillStyle = '#ffffff';
        g.arc(cx - 14, cy - 10, 9, 0, Math.PI * 2);
        g.fill();
      } else if (emblem === 'house') {
        g.beginPath();
        g.rect(cx - 12, cy + 14, 24, 32);
        g.fillStyle = main;
        g.fill();
        g.stroke();
      } else if (emblem === 'clover') {
        g.beginPath();
        g.moveTo(cx, cy - 6);
        g.quadraticCurveTo(cx + 8, cy + 40, cx + 26, cy + 58);
        g.stroke();
      }
      // sparkles around the cup
      g.fillStyle = '#ffffff';
      for (const [x, y, r] of [
        [70, 70, 14],
        [450, 150, 11],
        [436, 380, 9],
        [86, 330, 10],
      ]) {
        g.beginPath();
        g.moveTo(x, y - r * 2);
        g.quadraticCurveTo(x, y, x + r * 2, y);
        g.quadraticCurveTo(x, y, x, y + r * 2);
        g.quadraticCurveTo(x, y, x - r * 2, y);
        g.quadraticCurveTo(x, y, x, y - r * 2);
        g.fill();
      }
      return c.toDataURL('image/png');
    },
    { main, shade, light, emblem },
  );
  writeFileSync(resolve(outDir, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(`[trophies] ${name}.png`);
}
if (process.argv.includes('--sheet')) {
  const imgs = Object.keys(CUPS).map((n) => 'data:image/png;base64,' + Buffer.from(require_(resolve(outDir, n + '.png'))).toString('base64'));
  await page.setViewportSize({ width: 7 * 180, height: 200 });
  await page.setContent('<html><body style="margin:0;background:#1d2b4f;display:flex">' + imgs.map((u) => '<img src="' + u + '" style="width:180px;height:180px;margin-top:10px">').join('') + '</body></html>');
  await page.waitForTimeout(300);
  await page.screenshot({ path: process.argv[process.argv.indexOf('--sheet') + 1] });
}
await browser.close();
process.exit(0);
