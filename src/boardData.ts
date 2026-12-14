import * as THREE from 'three';
import { LadderDef, PlayerPalette, SnakeDef } from './types';

// Exact board texture dimensions: 1162 x 1353 px
export const BOARD_IMG_W = 1162;
export const BOARD_IMG_H = 1353;

// World dimensions of the board artwork plane (height = 14.0 units, width proportional)
export const BOARD_WORLD_H = 14.0;
export const BOARD_WORLD_W = BOARD_WORLD_H * (BOARD_IMG_W / BOARD_IMG_H); // ~12.024 units
export const BOARD_SURFACE_Y = 0.24; // Top surface height of the wooden board

// Pixel-exact grid line coordinates measured from assets/textures/board.png
// 12 vertical lines -> 11 columns (0..10 left to right)
const X_LINES = [18.0, 119.5, 221.5, 323.5, 423.5, 525.0, 630.0, 733.0, 834.5, 938.5, 1042.5, 1144.5];
// 13 horizontal lines -> 12 rows (0..11 top to bottom)
const Y_LINES = [189.5, 269.0, 369.5, 462.0, 558.5, 652.0, 744.0, 834.0, 921.5, 1009.0, 1096.0, 1185.0, 1269.0];

// The 10 pawns of the 2D game, same ids so saved games and recordings load in both games.
// Default order: Red, Blue, Green, Amber, Diamond, Pearl, Black, Violet, Pink, Lavender.
export const PLAYER_PALETTES: PlayerPalette[] = [
  { id: 'red', name: 'Red', hex: '#d92b3a', emissiveHex: '#5a0c14', velvetHex: '#7d1824', cssColor: '#d92b3a' },
  { id: 'blue', name: 'Blue', hex: '#1e64e6', emissiveHex: '#0a2468', velvetHex: '#0e2d8a', cssColor: '#2570f5' },
  { id: 'green', name: 'Green', hex: '#1ea84c', emissiveHex: '#0a441e', velvetHex: '#125e2e', cssColor: '#24b556' },
  { id: 'honey', name: 'Amber', hex: '#e69118', emissiveHex: '#5c3305', velvetHex: '#7a4508', cssColor: '#eb9921' },
  { id: 'diamond', name: 'Diamond', hex: '#d6f0fb', emissiveHex: '#3d5a66', velvetHex: '#2d5f73', cssColor: '#cfeefb' },
  { id: 'pearl', name: 'Pearl', hex: '#e6e0d2', emissiveHex: '#524b3d', velvetHex: '#2c4f59', cssColor: '#e8e2d5' },
  { id: 'black', name: 'Black', hex: '#1c1c22', emissiveHex: '#08080c', velvetHex: '#2a2a30', cssColor: '#26262c' },
  { id: 'violet', name: 'Violet', hex: '#8b46d9', emissiveHex: '#351263', velvetHex: '#56218a', cssColor: '#9854e6' },
  { id: 'pink', name: 'Pink', hex: '#e0479a', emissiveHex: '#5c0f38', velvetHex: '#8a1f55', cssColor: '#ec5aa8' },
  { id: 'lavender', name: 'Lavender', hex: '#b89be8', emissiveHex: '#46356a', velvetHex: '#5b4685', cssColor: '#c2a8f0' },
];
export const PALETTE_BY_ID = new Map<string, PlayerPalette>(PLAYER_PALETTES.map((p) => [p.id, p]));

/**
 * Exact 13 Snakes (head -> tail) from Paramapadham rules (p_03.png)
 * Intermediate viaSquares curve each 3D serpent gracefully along the painted board artwork.
 */
export const SNAKES: SnakeDef[] = [
  { id: 's_17_6', head: 17, tail: 6, colorPrimary: 0x2f7d4d, colorSecondary: 0xd9b84a, bellyColor: 0xe8d99b, hooded: false },
  { id: 's_26_3', head: 26, tail: 3, colorPrimary: 0x3b7a57, colorSecondary: 0xe3c25b, bellyColor: 0xeadc9e, hooded: false, viaSquares: [20] },
  { id: 's_43_21', head: 43, tail: 21, colorPrimary: 0x2d6b4f, colorSecondary: 0xd4ad42, bellyColor: 0xe8d69a, hooded: false, viaSquares: [24] },
  { id: 's_47_25', head: 47, tail: 25, colorPrimary: 0x3c8258, colorSecondary: 0xdeb94e, bellyColor: 0xeadca2, hooded: false, viaSquares: [42] },
  { id: 's_55_33', head: 55, tail: 33, colorPrimary: 0x2e6e48, colorSecondary: 0xd9b44a, bellyColor: 0xe3d494, hooded: false, viaSquares: [34] },
  { id: 's_59_8', head: 59, tail: 8, colorPrimary: 0x8f4e22, colorSecondary: 0xe8be5a, bellyColor: 0xf2dfa8, hooded: true, viaSquares: [53, 36, 14] },
  { id: 's_75_10', head: 75, tail: 10, colorPrimary: 0x9c5524, colorSecondary: 0xedc35c, bellyColor: 0xf5e2ab, hooded: true, viaSquares: [57, 35, 13] },
  { id: 's_97_73', head: 97, tail: 73, colorPrimary: 0x457d47, colorSecondary: 0xe0bd53, bellyColor: 0xebdba2, hooded: false, viaSquares: [80] },
  { id: 's_106_1', head: 106, tail: 1, colorPrimary: 0xa84d22, colorSecondary: 0xf0c254, bellyColor: 0xf7e3ac, hooded: true, viaSquares: [92, 86, 68, 67, 45, 22] },
  { id: 's_111_88', head: 111, tail: 88, colorPrimary: 0x38784e, colorSecondary: 0xdec054, bellyColor: 0xebdca0, hooded: false, viaSquares: [110] },
  { id: 's_113_109', head: 113, tail: 109, colorPrimary: 0x5c7c32, colorSecondary: 0xe5c352, bellyColor: 0xede0a6, hooded: false },
  { id: 's_119_95', head: 119, tail: 95, colorPrimary: 0x327a52, colorSecondary: 0xd9be52, bellyColor: 0xe8da9e, hooded: false, viaSquares: [103] },
  { id: 's_121_100', head: 121, tail: 100, colorPrimary: 0x427545, colorSecondary: 0xd9b84a, bellyColor: 0xe8d79b, hooded: false },
];

/**
 * Exact 10 Ladders (foot -> top) from Paramapadham rules (p_03.png)
 */
export const LADDERS: LadderDef[] = [
  { id: 'l_16_28', foot: 16, top: 28 },
  { id: 'l_19_39', foot: 19, top: 39 },
  { id: 'l_30_50', foot: 30, top: 50 },
  { id: 'l_41_61', foot: 41, top: 61 },
  { id: 'l_52_72', foot: 52, top: 72 },
  { id: 'l_63_83', foot: 63, top: 83 },
  { id: 'l_65_105', foot: 65, top: 105 },
  { id: 'l_74_94', foot: 74, top: 94 },
  { id: 'l_79_117', foot: 79, top: 117 },
  { id: 'l_87_115', foot: 87, top: 115 },
];

export const SNAKE_BY_HEAD = new Map<number, SnakeDef>(SNAKES.map((s) => [s.head, s]));
export const LADDER_BY_FOOT = new Map<number, LadderDef>(LADDERS.map((l) => [l.foot, l]));

/**
 * Convert square 1..132 to its exact 3D world center on the board top surface.
 * Uses serpentine (boustrophedon) 11x12 layout matching board.png.
 */
export function getSquareWorldPos(square: number, yOffset = 0): THREE.Vector3 {
  const clamped = Math.max(1, Math.min(132, Math.round(square)));
  const rowFromBottom = Math.floor((clamped - 1) / 11); // 0..11
  const colInRow = (clamped - 1) % 11; // 0..10
  const col = rowFromBottom % 2 === 0 ? colInRow : 10 - colInRow;
  const rowFromTop = 11 - rowFromBottom; // 0..11

  const pxCenter = (X_LINES[col] + X_LINES[col + 1]) * 0.5;
  const pyCenter = (Y_LINES[rowFromTop] + Y_LINES[rowFromTop + 1]) * 0.5;

  const u = pxCenter / BOARD_IMG_W; // 0 (left) -> 1 (right)
  const v = pyCenter / BOARD_IMG_H; // 0 (top) -> 1 (bottom)

  const worldX = (u - 0.5) * BOARD_WORLD_W;
  const worldZ = (v - 0.5) * BOARD_WORLD_H;

  return new THREE.Vector3(worldX, BOARD_SURFACE_Y + yOffset, worldZ);
}

/**
 * Waiting position off the bottom-left edge of the board for coins not yet entered (square === 0).
 */
export function getWaitingWorldPos(playerIndex: number, totalPlayers: number): THREE.Vector3 {
  const spread = Math.min(totalPlayers, 7);
  const spacing = 0.82;
  const startX = -((spread - 1) * spacing) * 0.5 - 1.6;
  const x = startX + playerIndex * spacing;
  const z = BOARD_WORLD_H * 0.5 + 0.72;
  return new THREE.Vector3(x, BOARD_SURFACE_Y - 0.14, z);
}

/**
 * Neat circular offset when multiple coins share the same square.
 */
export function getMultiCoinOffset(slotIndex: number, slotCount: number): THREE.Vector3 {
  if (slotCount <= 1) return new THREE.Vector3(0, 0, 0);
  const radius = slotCount === 2 ? 0.21 : slotCount <= 4 ? 0.25 : 0.28;
  const angle = (slotIndex / slotCount) * Math.PI * 2 + Math.PI * 0.25;
  return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
}
