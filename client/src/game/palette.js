// Shared colour palette: mirrors art/scripts/ftlib.py PALETTE so code-built scenery matches the Blender assets.
// Material names drive the toon pipeline: "Emit*" glows (and dims by day), "Ink*" is never outlined.
import * as THREE from 'three';

export const PALETTE = {
  Fur: 0xeef3fa, FurLight: 0xdde8f6, Face: 0x6b86d4, Muzzle: 0xb4c7f1, InkMouth: 0x3b1838, Skin: 0x4b86c8, SkinLight: 0x86b6e6, EyeWhite: 0xf6f9ff, Ink: 0x0b1226,
  Snow: 0xeaf2fb, Snowball: 0xeaf2fb, SnowShade: 0xbcd0e8, Ice: 0x7cc3f0, IceDeep: 0x2d6eb4,
  Glacier: 0xa8d3f2, GlacierDeep: 0x6b9fd4, Frost: 0xdcedfa,
  Rock: 0x5c6c88, RockDark: 0x2c3752, Pine: 0x2f6e60, PineDark: 0x1f4b49,
  Wood: 0x7b5339, WoodDark: 0x4f3524,
  Cyan: 0x38bdf8, Lime: 0x8ce04f, Gold: 0xf4c84a, Orange: 0xe8761c, Jersey: 0x2f6bd1,
  Scarf: 0xd9453d, Purple: 0x8657da, Teal: 0x1da78c, Pink: 0xe58bd3, Red: 0xd9453d,
  Starlight: 0xc6d4ff, GoldDark: 0xb8892a, // (found, never sold: lane F5)
  EmitCyan: 0x38bdf8, EmitWarm: 0xffb347, EmitWindow: 0xffd27a, EmitLime: 0x8ce04f, EmitWhite: 0xffffff,
};

// fur colours offered in the wardrobe (owner: "Flakes" buys more later)
export const FUR_SWATCHES = ['eef3fa', 'e8761c', '8657da', '1da78c', 'e58bd3', '38bdf8', 'f4c84a', '5c6c88'];
export const ACCESSORIES = ['headset', 'bandana', 'halo', 'jersey', 'beanie', 'scarf', 'goggles', 'earmuffs', 'backpack', 'shades'];

export function mat(name, extra = {}) {
  const color = PALETTE[name] ?? 0xffffff;
  const m = new THREE.MeshStandardMaterial({ name, color, ...extra });
  if (name.startsWith('Emit')) {
    m.emissive.setHex(color);
    m.emissiveIntensity = 1.5;
  }
  return m;
}
