// src/main.ts
import * as THREE7 from "three";

// src/platform.ts
var memStore = /* @__PURE__ */ new Map();
function safeLoadSetting(key, fallback) {
  try {
    const val = window.localStorage?.getItem(key);
    if (val !== null && val !== void 0) return val;
  } catch {
  }
  return memStore.get(key) ?? fallback;
}
function safeSaveSetting(key, value) {
  memStore.set(key, value);
  try {
    window.localStorage?.setItem(key, value);
  } catch {
  }
  try {
    window.pillowfort?.storage?.setItem?.(key, value);
  } catch {
  }
}
function vibrateLight(ms = 15) {
  try {
    navigator.vibrate?.(ms);
  } catch {
  }
}

// src/audio.ts
var SFX_FILES = {
  dice_roll: "assets/audio/dice_roll.wav",
  coin_hop: "assets/audio/coin_hop.wav",
  ladder_step: "assets/audio/ladder_step.wav",
  ladder_complete: "assets/audio/ladder_complete.wav",
  snake_hiss: "assets/audio/snake_hiss.wav",
  snake_swallow: "assets/audio/snake_swallow.wav",
  win_fanfare: "assets/audio/win_fanfare.wav",
  turn_chime: "assets/audio/turn_chime.wav",
  ui_click: "assets/audio/ui_click.wav"
};
var AudioManager = class {
  ctx = null;
  buffers = /* @__PURE__ */ new Map();
  bgmEl = null;
  muted;
  unlocked = false;
  loadingStarted = false;
  constructor() {
    this.muted = safeLoadSetting("paramapadham_muted", "0") === "1";
  }
  isMuted() {
    return this.muted;
  }
  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      if (!this.muted && this.bgmEl && this.bgmEl.paused) {
        void this.bgmEl.play().catch(() => {
        });
      }
      return;
    }
    this.unlocked = true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      this.ctx = new AudioCtx();
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadAllSfx();
    }
    if (!this.bgmEl) {
      this.bgmEl = new Audio("assets/audio/temple_bgm.mp3");
      this.bgmEl.loop = true;
      this.bgmEl.volume = 0.24;
    }
    if (!this.muted) {
      void this.bgmEl.play().catch(() => {
      });
    }
  }
  async preloadAllSfx() {
    if (!this.ctx) return;
    const entries = Object.entries(SFX_FILES);
    await Promise.all(
      entries.map(async ([name, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          if (!this.ctx) return;
          const decoded = await this.ctx.decodeAudioData(arr);
          this.buffers.set(name, decoded);
        } catch {
        }
      })
    );
  }
  toggleMute() {
    this.muted = !this.muted;
    safeSaveSetting("paramapadham_muted", this.muted ? "1" : "0");
    if (this.bgmEl) {
      if (this.muted) {
        this.bgmEl.pause();
      } else if (this.unlocked) {
        void this.bgmEl.play().catch(() => {
        });
      }
    }
    return this.muted;
  }
  play(name, volume = 0.78, playbackRate = 1) {
    if (this.muted || !this.unlocked || !this.ctx) return;
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    const buf = this.buffers.get(name);
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = playbackRate;
      const gain = this.ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(0);
    } catch {
    }
  }
};

// src/boardData.ts
import * as THREE from "three";
var BOARD_IMG_W = 1162;
var BOARD_IMG_H = 1353;
var BOARD_WORLD_H = 14;
var BOARD_WORLD_W = BOARD_WORLD_H * (BOARD_IMG_W / BOARD_IMG_H);
var BOARD_SURFACE_Y = 0.24;
var X_LINES = [18, 119.5, 221.5, 323.5, 423.5, 525, 630, 733, 834.5, 938.5, 1042.5, 1144.5];
var Y_LINES = [189.5, 269, 369.5, 462, 558.5, 652, 744, 834, 921.5, 1009, 1096, 1185, 1269];
var PLAYER_PALETTES = [
  { id: "red", name: "Red", hex: "#d92b3a", emissiveHex: "#5a0c14", velvetHex: "#7d1824", cssColor: "#d92b3a" },
  { id: "blue", name: "Blue", hex: "#1e64e6", emissiveHex: "#0a2468", velvetHex: "#0e2d8a", cssColor: "#2570f5" },
  { id: "green", name: "Green", hex: "#1ea84c", emissiveHex: "#0a441e", velvetHex: "#125e2e", cssColor: "#24b556" },
  { id: "amber", name: "Amber", hex: "#e69118", emissiveHex: "#5c3305", velvetHex: "#7a4508", cssColor: "#eb9921" },
  { id: "lavender", name: "Lavender", hex: "#8b46d9", emissiveHex: "#351263", velvetHex: "#56218a", cssColor: "#9854e6" },
  { id: "pearl", name: "Pearl", hex: "#e6e0d2", emissiveHex: "#524b3d", velvetHex: "#2c4f59", cssColor: "#e8e2d5" }
];
var SNAKES = [
  { id: "s_17_6", head: 17, tail: 6, colorPrimary: 3112269, colorSecondary: 14268490, bellyColor: 15260059, hooded: false },
  { id: "s_26_3", head: 26, tail: 3, colorPrimary: 3897943, colorSecondary: 14926427, bellyColor: 15391902, hooded: false, viaSquares: [20] },
  { id: "s_43_21", head: 43, tail: 21, colorPrimary: 2976591, colorSecondary: 13937986, bellyColor: 15259290, hooded: false, viaSquares: [24] },
  { id: "s_47_25", head: 47, tail: 25, colorPrimary: 3965528, colorSecondary: 14596430, bellyColor: 15391906, hooded: false, viaSquares: [42] },
  { id: "s_55_33", head: 55, tail: 33, colorPrimary: 3042888, colorSecondary: 14267466, bellyColor: 14931092, hooded: false, viaSquares: [34] },
  { id: "s_59_8", head: 59, tail: 8, colorPrimary: 9391650, colorSecondary: 15253082, bellyColor: 15916968, hooded: true, viaSquares: [53, 36, 14] },
  { id: "s_75_10", head: 75, tail: 10, colorPrimary: 10245412, colorSecondary: 15582044, bellyColor: 16114347, hooded: true, viaSquares: [57, 35, 13] },
  { id: "s_97_73", head: 97, tail: 73, colorPrimary: 4554055, colorSecondary: 14728531, bellyColor: 15457186, hooded: false, viaSquares: [80] },
  { id: "s_106_1", head: 106, tail: 1, colorPrimary: 11029794, colorSecondary: 15778388, bellyColor: 16245676, hooded: true, viaSquares: [92, 86, 68, 67, 45, 22] },
  { id: "s_111_88", head: 111, tail: 88, colorPrimary: 3700814, colorSecondary: 14598228, bellyColor: 15457440, hooded: false, viaSquares: [110] },
  { id: "s_113_109", head: 113, tail: 109, colorPrimary: 6061106, colorSecondary: 15057746, bellyColor: 15589542, hooded: false },
  { id: "s_119_95", head: 119, tail: 95, colorPrimary: 3308114, colorSecondary: 14270034, bellyColor: 15260318, hooded: false, viaSquares: [103] },
  { id: "s_121_100", head: 121, tail: 100, colorPrimary: 4355397, colorSecondary: 14268490, bellyColor: 15259547, hooded: false }
];
var LADDERS = [
  { id: "l_16_28", foot: 16, top: 28 },
  { id: "l_19_39", foot: 19, top: 39 },
  { id: "l_30_50", foot: 30, top: 50 },
  { id: "l_41_61", foot: 41, top: 61 },
  { id: "l_52_72", foot: 52, top: 72 },
  { id: "l_63_83", foot: 63, top: 83 },
  { id: "l_65_105", foot: 65, top: 105 },
  { id: "l_74_94", foot: 74, top: 94 },
  { id: "l_79_117", foot: 79, top: 117 },
  { id: "l_87_115", foot: 87, top: 115 }
];
var SNAKE_BY_HEAD = new Map(SNAKES.map((s) => [s.head, s]));
var LADDER_BY_FOOT = new Map(LADDERS.map((l) => [l.foot, l]));
function getSquareWorldPos(square, yOffset = 0) {
  const clamped = Math.max(1, Math.min(132, Math.round(square)));
  const rowFromBottom = Math.floor((clamped - 1) / 11);
  const colInRow = (clamped - 1) % 11;
  const col = rowFromBottom % 2 === 0 ? colInRow : 10 - colInRow;
  const rowFromTop = 11 - rowFromBottom;
  const pxCenter = (X_LINES[col] + X_LINES[col + 1]) * 0.5;
  const pyCenter = (Y_LINES[rowFromTop] + Y_LINES[rowFromTop + 1]) * 0.5;
  const u = pxCenter / BOARD_IMG_W;
  const v = pyCenter / BOARD_IMG_H;
  const worldX = (u - 0.5) * BOARD_WORLD_W;
  const worldZ = (v - 0.5) * BOARD_WORLD_H;
  return new THREE.Vector3(worldX, BOARD_SURFACE_Y + yOffset, worldZ);
}
function getWaitingWorldPos(playerIndex, totalPlayers) {
  const spread = Math.min(totalPlayers, 6);
  const spacing = 0.82;
  const startX = -((spread - 1) * spacing) * 0.5 - 1.6;
  const x = startX + playerIndex * spacing;
  const z = BOARD_WORLD_H * 0.5 + 0.72;
  return new THREE.Vector3(x, BOARD_SURFACE_Y - 0.14, z);
}
function getMultiCoinOffset(slotIndex, slotCount) {
  if (slotCount <= 1) return new THREE.Vector3(0, 0, 0);
  const radius = slotCount === 2 ? 0.21 : slotCount <= 4 ? 0.25 : 0.28;
  const angle = slotIndex / slotCount * Math.PI * 2 + Math.PI * 0.25;
  return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
}

// src/rules.ts
var BONUS_TOTALS = /* @__PURE__ */ new Set([1, 5, 6, 12]);
function computeDhayakattaiRoll(d1, d2) {
  const die1 = d1 !== void 0 ? d1 : Math.floor(Math.random() * 4);
  const die2 = d2 !== void 0 ? d2 : Math.floor(Math.random() * 4);
  const raw = die1 + die2;
  const total = raw === 0 ? 12 : raw;
  return {
    die1,
    die2,
    total,
    isBonus: BONUS_TOTALS.has(total)
  };
}
function resolveRoll(player, roll) {
  const fromSquare = player.square;
  if (fromSquare === 0) {
    if (roll.total === 1) {
      return {
        roll,
        enteredBoard: true,
        fromSquare: 0,
        landedSquare: 1,
        finalSquare: 1,
        wastedOvershoot: false,
        snake: null,
        ladder: null,
        grantBonusRoll: true,
        usedRoll: true,
        finishedNow: false,
        message: `${player.config.name} rolled 1 \u2014 entered Square 1! Roll again!`
      };
    }
    const msg = roll.isBonus ? `${player.config.name} rolled ${roll.total} \u2014 needs 1 to enter. Roll again!` : `${player.config.name} rolled ${roll.total} \u2014 needs 1 to enter.`;
    return {
      roll,
      enteredBoard: false,
      fromSquare: 0,
      landedSquare: 0,
      finalSquare: 0,
      wastedOvershoot: false,
      snake: null,
      ladder: null,
      grantBonusRoll: roll.isBonus,
      usedRoll: false,
      finishedNow: false,
      message: msg
    };
  }
  if (fromSquare >= 122) {
    if (roll.total === 1) {
      const nextSq = fromSquare + 1;
      const finishedNow = nextSq >= 132;
      return {
        roll,
        enteredBoard: false,
        fromSquare,
        landedSquare: nextSq,
        finalSquare: nextSq,
        wastedOvershoot: false,
        snake: null,
        ladder: null,
        grantBonusRoll: !finishedNow,
        usedRoll: true,
        finishedNow,
        message: finishedNow ? `${player.config.name} reached 132 \u2014 PARAMAPADHAM!` : `${player.config.name} rolled 1 \u2014 ascends to ${nextSq}! Roll another 1!`
      };
    }
    const canKeepRolling = !player.rolledOneInEndgame && roll.isBonus;
    const msg = canKeepRolling ? `${player.config.name} rolled ${roll.total} \u2014 needs 1 on top row. Roll again!` : `${player.config.name} rolled ${roll.total} \u2014 needs 1 to advance. Turn ends.`;
    return {
      roll,
      enteredBoard: false,
      fromSquare,
      landedSquare: fromSquare,
      finalSquare: fromSquare,
      wastedOvershoot: false,
      snake: null,
      ladder: null,
      grantBonusRoll: canKeepRolling,
      usedRoll: false,
      finishedNow: false,
      message: msg
    };
  }
  const target = fromSquare + roll.total;
  if (target > 122) {
    return {
      roll,
      enteredBoard: false,
      fromSquare,
      landedSquare: fromSquare,
      finalSquare: player.turnStartSquare,
      wastedOvershoot: true,
      snake: null,
      ladder: null,
      grantBonusRoll: false,
      usedRoll: false,
      finishedNow: false,
      message: `${player.config.name} rolled ${roll.total} \u2014 overshot 122! Round wasted.`
    };
  }
  if (target === 122) {
    return {
      roll,
      enteredBoard: false,
      fromSquare,
      landedSquare: 122,
      finalSquare: 122,
      wastedOvershoot: false,
      snake: null,
      ladder: null,
      grantBonusRoll: roll.isBonus,
      usedRoll: true,
      finishedNow: false,
      message: roll.isBonus ? `${player.config.name} reached 122! Roll a 1 to keep climbing!` : `${player.config.name} reached Square 122!`
    };
  }
  const snake = SNAKE_BY_HEAD.get(target) ?? null;
  const ladder = LADDER_BY_FOOT.get(target) ?? null;
  const finalSquare = snake ? snake.tail : ladder ? ladder.top : target;
  let message = `${player.config.name} rolled ${roll.total}`;
  if (snake) {
    message += ` \u2014 Swallowed by Snake ${snake.head} \u2192 ${snake.tail}!`;
  } else if (ladder) {
    message += ` \u2014 Climbed Ladder ${ladder.foot} \u2192 ${ladder.top}!`;
  } else {
    message += ` \u2014 moved to ${target}.`;
  }
  if (roll.isBonus) {
    message += " Roll again!";
  }
  return {
    roll,
    enteredBoard: false,
    fromSquare,
    landedSquare: target,
    finalSquare,
    wastedOvershoot: false,
    snake,
    ladder,
    grantBonusRoll: roll.isBonus,
    usedRoll: true,
    finishedNow: false,
    message
  };
}

// src/scene/BoardScene.ts
import * as THREE5 from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// src/scene/Coins3D.ts
import * as THREE2 from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
var Coins3DManager = class {
  group = new THREE2.Group();
  templateScene = null;
  coins = [];
  activePlayerIndex = 0;
  constructor() {
    this.group.name = "PlayerCoins3D";
  }
  async loadModel() {
    const loader = new GLTFLoader();
    try {
      const gltf = await loader.loadAsync("assets/models/coin.glb");
      this.templateScene = gltf.scene;
    } catch {
      this.templateScene = this.createFallbackCoin();
    }
  }
  createFallbackCoin() {
    const g = new THREE2.Group();
    const base = new THREE2.Mesh(
      new THREE2.CylinderGeometry(0.45, 0.5, 0.22, 24),
      new THREE2.MeshStandardMaterial({ color: 13935164, metalness: 0.85, roughness: 0.25 })
    );
    base.position.y = 0.11;
    g.add(base);
    const body = new THREE2.Mesh(
      new THREE2.CylinderGeometry(0.18, 0.42, 0.65, 24),
      new THREE2.MeshStandardMaterial({ name: "CoinJewel", color: 16777215, metalness: 0.25, roughness: 0.15 })
    );
    body.position.y = 0.52;
    g.add(body);
    const top = new THREE2.Mesh(
      new THREE2.SphereGeometry(0.22, 20, 16),
      new THREE2.MeshStandardMaterial({ name: "CoinJewel", color: 16777215, metalness: 0.25, roughness: 0.15 })
    );
    top.position.y = 1;
    g.add(top);
    return g;
  }
  rebuildForPlayers(players) {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.coins = [];
    const source = this.templateScene ?? this.createFallbackCoin();
    const coinScale = 0.54;
    for (const p of players) {
      const root = new THREE2.Group();
      root.name = `Coin_${p.config.name}`;
      const model = source.clone(true);
      model.scale.setScalar(coinScale);
      const jewelMat = new THREE2.MeshPhysicalMaterial({
        color: new THREE2.Color(p.config.palette.hex),
        emissive: new THREE2.Color(p.config.palette.emissiveHex),
        emissiveIntensity: 0.28,
        metalness: 0.22,
        roughness: 0.14,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12
      });
      const brassMat = new THREE2.MeshStandardMaterial({
        color: 14725704,
        metalness: 0.88,
        roughness: 0.26
      });
      model.traverse((obj) => {
        if (obj.isMesh) {
          const mesh = obj;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const origName = mesh.material?.name || "";
          if (origName.includes("Jewel") || mesh.name.includes("Body") || mesh.name.includes("Finial")) {
            mesh.material = jewelMat;
          } else {
            mesh.material = brassMat;
          }
        }
      });
      root.add(model);
      const haloGeo = new THREE2.RingGeometry(0.28, 0.38, 28);
      haloGeo.rotateX(-Math.PI / 2);
      const haloMat = new THREE2.MeshBasicMaterial({
        color: 16766827,
        transparent: true,
        opacity: 0.85,
        side: THREE2.DoubleSide
      });
      const haloRing = new THREE2.Mesh(haloGeo, haloMat);
      haloRing.position.y = 0.02;
      haloRing.visible = false;
      root.add(haloRing);
      this.group.add(root);
      this.coins.push({
        playerIndex: p.index,
        root,
        model,
        haloRing,
        baseScale: coinScale
      });
    }
    this.layoutAllResting(players);
  }
  setActivePlayer(index) {
    this.activePlayerIndex = index;
    for (const c of this.coins) {
      c.haloRing.visible = c.playerIndex === index;
    }
  }
  getCoin(playerIndex) {
    return this.coins[playerIndex];
  }
  getRestingPosition(players, playerIndex) {
    const p = players[playerIndex];
    if (!p) return new THREE2.Vector3();
    if (p.square <= 0) {
      return getWaitingWorldPos(playerIndex, players.length);
    }
    const sameSq = players.filter((other) => other.square === p.square);
    const slot = sameSq.findIndex((other) => other.index === playerIndex);
    const base = getSquareWorldPos(p.square, 0);
    const off = getMultiCoinOffset(slot, sameSq.length);
    return base.add(off);
  }
  layoutAllResting(players, excludePlayerIndex = -1) {
    for (const p of players) {
      if (p.index === excludePlayerIndex) continue;
      const coin = this.coins[p.index];
      if (!coin) continue;
      const pos = this.getRestingPosition(players, p.index);
      coin.root.position.copy(pos);
      coin.root.visible = true;
      coin.model.scale.setScalar(coin.baseScale);
      coin.model.rotation.set(0, 0, 0);
    }
  }
  updateIdle(elapsed) {
    const active = this.coins[this.activePlayerIndex];
    if (active && active.haloRing.visible) {
      const pulse = 1 + 0.1 * Math.sin(elapsed * 4.5);
      active.haloRing.scale.setScalar(pulse);
      active.haloRing.material.opacity = 0.55 + 0.3 * Math.sin(elapsed * 4.5);
    }
  }
  getSquareHopPos(fromSq, toSq, t, players, playerIndex) {
    const p0 = fromSq <= 0 ? getWaitingWorldPos(playerIndex, players.length) : getSquareWorldPos(fromSq, 0);
    const p1 = toSq <= 0 ? getWaitingWorldPos(playerIndex, players.length) : getSquareWorldPos(toSq, 0);
    const pos = p0.clone().lerp(p1, t);
    const arcHeight = fromSq <= 0 ? 0.65 : 0.44;
    pos.y = Math.max(BOARD_SURFACE_Y, pos.y) + Math.sin(t * Math.PI) * arcHeight;
    return pos;
  }
};

// src/scene/Ladders3D.ts
import * as THREE3 from "three";
var Ladders3DManager = class {
  group = new THREE3.Group();
  instances = /* @__PURE__ */ new Map();
  constructor() {
    this.group.name = "Ladders3D";
    const railMat = new THREE3.MeshStandardMaterial({
      color: 10249516,
      roughness: 0.52,
      metalness: 0.08
    });
    const rungMat = new THREE3.MeshStandardMaterial({
      color: 12157503,
      roughness: 0.48,
      metalness: 0.08
    });
    const lashingMat = new THREE3.MeshStandardMaterial({
      color: 3875085,
      roughness: 0.75,
      metalness: 0.05
    });
    for (const def of LADDERS) {
      const inst = this.buildLadder(def, railMat, rungMat, lashingMat);
      this.instances.set(def.foot, inst);
      this.group.add(inst.group);
    }
  }
  getLadderByFoot(footSquare) {
    return this.instances.get(footSquare);
  }
  getClimbPoint(footSquare, t) {
    const inst = this.instances.get(footSquare);
    if (!inst) return new THREE3.Vector3();
    const clamped = Math.max(0, Math.min(1, t));
    const p = inst.startPos.clone().lerp(inst.endPos, clamped);
    const rungBounce = Math.abs(Math.sin(clamped * inst.rungCount * Math.PI)) * 0.09;
    p.y += 0.09 + rungBounce;
    return p;
  }
  buildLadder(def, railMat, rungMat, lashingMat) {
    const ladderGroup = new THREE3.Group();
    ladderGroup.name = `Ladder_${def.foot}_${def.top}`;
    const startPos = getSquareWorldPos(def.foot, 0.06);
    const endPos = getSquareWorldPos(def.top, 0.14);
    const delta = new THREE3.Vector3().subVectors(endPos, startPos);
    const length = delta.length();
    const mid = startPos.clone().add(endPos).multiplyScalar(0.5);
    const dir = delta.clone().normalize();
    const up = new THREE3.Vector3(0, 1, 0);
    const right = new THREE3.Vector3().crossVectors(dir, up).normalize();
    const halfWidth = 0.21;
    const railRadius = 0.032;
    const quat = new THREE3.Quaternion().setFromUnitVectors(new THREE3.Vector3(0, 1, 0), dir);
    const railGeo = new THREE3.CylinderGeometry(railRadius, railRadius * 1.06, length + 0.16, 10);
    for (const side of [-1, 1]) {
      const rail = new THREE3.Mesh(railGeo, railMat);
      rail.position.copy(mid).addScaledVector(right, side * halfWidth);
      rail.quaternion.copy(quat);
      rail.castShadow = true;
      rail.receiveShadow = true;
      ladderGroup.add(rail);
    }
    const rungSpacing = 0.36;
    const rungCount = Math.max(4, Math.floor(length / rungSpacing));
    const rungGeo = new THREE3.CylinderGeometry(0.022, 0.022, halfWidth * 2.18, 8);
    const rungQuat = new THREE3.Quaternion().setFromUnitVectors(new THREE3.Vector3(0, 1, 0), right);
    const lashGeo = new THREE3.TorusGeometry(railRadius * 1.15, 0.012, 6, 12);
    for (let i = 1; i <= rungCount; i++) {
      const frac = i / (rungCount + 1);
      const pos = startPos.clone().lerp(endPos, frac);
      pos.y = Math.max(BOARD_SURFACE_Y + 0.045, pos.y);
      const rung = new THREE3.Mesh(rungGeo, rungMat);
      rung.position.copy(pos);
      rung.quaternion.copy(rungQuat);
      rung.castShadow = true;
      rung.receiveShadow = true;
      ladderGroup.add(rung);
      for (const side of [-1, 1]) {
        const lash = new THREE3.Mesh(lashGeo, lashingMat);
        lash.position.copy(pos).addScaledVector(right, side * halfWidth);
        lash.quaternion.copy(quat);
        ladderGroup.add(lash);
      }
    }
    return {
      def,
      group: ladderGroup,
      startPos,
      endPos,
      rungCount
    };
  }
};

// src/scene/Snakes3D.ts
import * as THREE4 from "three";
function createSnakeScaleTexture(primaryHex, secondaryHex, bellyHex) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const pCol = new THREE4.Color(primaryHex);
  const sCol = new THREE4.Color(secondaryHex);
  const bCol = new THREE4.Color(bellyHex);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#" + pCol.getHexString());
  grad.addColorStop(0.38, "#" + pCol.clone().multiplyScalar(0.82).getHexString());
  grad.addColorStop(0.55, "#" + bCol.getHexString());
  grad.addColorStop(0.72, "#" + pCol.clone().multiplyScalar(0.82).getHexString());
  grad.addColorStop(1, "#" + pCol.getHexString());
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const cols = 10;
  const rows = 8;
  const cw = 256 / cols;
  const ch = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const cx = (col + (r % 2 === 0 ? 0.5 : 0)) * cw;
      const cy = (r + 0.5) * ch;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ch * 0.48);
      ctx.lineTo(cx + cw * 0.48, cy);
      ctx.lineTo(cx, cy + ch * 0.48);
      ctx.lineTo(cx - cw * 0.48, cy);
      ctx.closePath();
      if ((r === 0 || r === 1 || r === 6 || r === 7) && (col + r) % 2 === 0) {
        ctx.fillStyle = "#" + sCol.getHexString();
        ctx.globalAlpha = 0.72;
        ctx.fill();
      }
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = "#1b1106";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE4.CanvasTexture(c);
  tex.colorSpace = THREE4.SRGBColorSpace;
  tex.wrapS = THREE4.RepeatWrapping;
  tex.wrapT = THREE4.RepeatWrapping;
  tex.repeat.set(9, 1);
  tex.anisotropy = 4;
  return tex;
}
var Snakes3DManager = class {
  group = new THREE4.Group();
  instances = /* @__PURE__ */ new Map();
  constructor() {
    this.group.name = "Snakes3D";
    for (let i = 0; i < SNAKES.length; i++) {
      const inst = this.buildSnake(SNAKES[i], i);
      this.instances.set(SNAKES[i].head, inst);
      this.group.add(inst.group);
    }
  }
  getSnakeByHead(headSquare) {
    return this.instances.get(headSquare);
  }
  buildSnake(def, index) {
    const snakeGroup = new THREE4.Group();
    snakeGroup.name = `Snake_${def.head}_${def.tail}`;
    const headPos = getSquareWorldPos(def.head, 0.28);
    const tailPos = getSquareWorldPos(def.tail, 0.05);
    const ctrlPts = [headPos.clone()];
    if (def.viaSquares && def.viaSquares.length > 0) {
      for (let i = 0; i < def.viaSquares.length; i++) {
        const p = getSquareWorldPos(def.viaSquares[i], 0.14);
        const sign = i % 2 === 0 ? 1 : -1;
        p.x += sign * 0.16;
        ctrlPts.push(p);
      }
    } else {
      const dir = new THREE4.Vector3().subVectors(tailPos, headPos);
      const perp = new THREE4.Vector3(-dir.z, 0, dir.x).normalize();
      const sway = Math.min(0.45, dir.length() * 0.22);
      const p1 = headPos.clone().lerp(tailPos, 0.33).addScaledVector(perp, sway);
      p1.y = BOARD_SURFACE_Y + 0.15;
      const p2 = headPos.clone().lerp(tailPos, 0.68).addScaledVector(perp, -sway * 0.85);
      p2.y = BOARD_SURFACE_Y + 0.11;
      ctrlPts.push(p1, p2);
    }
    ctrlPts.push(tailPos.clone());
    const curve = new THREE4.CatmullRomCurve3(ctrlPts, false, "catmullrom", 0.5);
    const curveLen = curve.getLength();
    const tubularSegs = Math.max(36, Math.min(96, Math.round(curveLen * 10)));
    const radialSegs = 12;
    const spinePoints = [];
    const spineNormals = [];
    const spineBinormals = [];
    const baseRadii = [];
    const frames = curve.computeFrenetFrames(tubularSegs, false);
    const maxRadius = def.hooded ? 0.145 : 0.105;
    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      const pt = curve.getPointAt(t);
      const neckLift = Math.exp(-t * 14) * (def.hooded ? 0.26 : 0.14);
      const radius = maxRadius * (0.35 + 0.65 * Math.sin(Math.pow(1 - t, 0.72) * Math.PI * 0.82)) * (1 - 0.82 * Math.pow(t, 2.2));
      const clampedR = Math.max(0.018, radius);
      pt.y = BOARD_SURFACE_Y + clampedR * 0.88 + neckLift;
      spinePoints.push(pt);
      spineNormals.push(frames.normals[i].clone());
      spineBinormals.push(frames.binormals[i].clone());
      baseRadii.push(clampedR);
    }
    const vertCount = (tubularSegs + 1) * (radialSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices = [];
    for (let i = 0; i <= tubularSegs; i++) {
      const u = i / tubularSegs;
      for (let j = 0; j <= radialSegs; j++) {
        const v = j / radialSegs;
        const idx = i * (radialSegs + 1) + j;
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = v;
      }
    }
    for (let i = 0; i < tubularSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * (radialSegs + 1) + j;
        const b = (i + 1) * (radialSegs + 1) + j;
        const c = (i + 1) * (radialSegs + 1) + (j + 1);
        const d = i * (radialSegs + 1) + (j + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }
    const bodyGeo = new THREE4.BufferGeometry();
    bodyGeo.setAttribute("position", new THREE4.BufferAttribute(positions, 3));
    bodyGeo.setAttribute("uv", new THREE4.BufferAttribute(uvs, 2));
    bodyGeo.setIndex(indices);
    const scaleTex = createSnakeScaleTexture(def.colorPrimary, def.colorSecondary, def.bellyColor);
    const bodyMat = new THREE4.MeshStandardMaterial({
      map: scaleTex,
      roughness: 0.34,
      metalness: 0.14
    });
    const bodyMesh = new THREE4.Mesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    snakeGroup.add(bodyMesh);
    const headGroup = new THREE4.Group();
    const headBasePos = spinePoints[0].clone();
    headGroup.position.copy(headBasePos);
    const neckTangent = new THREE4.Vector3().subVectors(spinePoints[0], spinePoints[2]).normalize();
    const yaw = Math.atan2(neckTangent.x, neckTangent.z);
    headGroup.rotation.y = yaw;
    const headScale = def.hooded ? 1.28 : 0.94;
    const headMat = new THREE4.MeshStandardMaterial({
      color: def.colorPrimary,
      roughness: 0.32,
      metalness: 0.18
    });
    const accentMat = new THREE4.MeshStandardMaterial({
      color: def.colorSecondary,
      roughness: 0.38,
      metalness: 0.25
    });
    const mouthInnerMat = new THREE4.MeshStandardMaterial({
      color: 8000027,
      roughness: 0.65
    });
    const skullGeo = new THREE4.SphereGeometry(0.15 * headScale, 16, 12);
    skullGeo.scale(1.08, 0.65, 1.48);
    const skull = new THREE4.Mesh(skullGeo, headMat);
    skull.position.set(0, 0.045 * headScale, 0.08 * headScale);
    skull.castShadow = true;
    headGroup.add(skull);
    const cavityGeo = new THREE4.SphereGeometry(0.11 * headScale, 12, 10);
    cavityGeo.scale(0.95, 0.55, 1.15);
    const cavity = new THREE4.Mesh(cavityGeo, mouthInnerMat);
    cavity.position.set(0, 0.01 * headScale, 0.07 * headScale);
    headGroup.add(cavity);
    const jawGroup = new THREE4.Group();
    jawGroup.position.set(0, -0.01 * headScale, 0);
    const jawGeo = new THREE4.SphereGeometry(0.12 * headScale, 14, 10);
    jawGeo.scale(0.95, 0.42, 1.38);
    const jawMesh = new THREE4.Mesh(jawGeo, accentMat);
    jawMesh.position.set(0, -0.02 * headScale, 0.09 * headScale);
    jawGroup.add(jawMesh);
    const fangGeo = new THREE4.ConeGeometry(0.014 * headScale, 0.065 * headScale, 6);
    const fangMat = new THREE4.MeshStandardMaterial({ color: 16775399, roughness: 0.25 });
    for (const sx of [-0.065, 0.065]) {
      const fang = new THREE4.Mesh(fangGeo, fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(sx * headScale, -5e-3 * headScale, 0.18 * headScale);
      headGroup.add(fang);
    }
    headGroup.add(jawGroup);
    const eyeMat = new THREE4.MeshStandardMaterial({
      color: 16764966,
      emissive: 10242048,
      emissiveIntensity: 0.6,
      roughness: 0.15
    });
    const pupilMat = new THREE4.MeshBasicMaterial({ color: 656900 });
    const eyeGeo = new THREE4.SphereGeometry(0.032 * headScale, 10, 8);
    const pupilGeo = new THREE4.SphereGeometry(0.016 * headScale, 8, 6);
    for (const sx of [-0.095, 0.095]) {
      const eye = new THREE4.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * headScale, 0.08 * headScale, 0.11 * headScale);
      headGroup.add(eye);
      const pupil = new THREE4.Mesh(pupilGeo, pupilMat);
      pupil.position.set(sx * headScale * 1.12, 0.082 * headScale, 0.132 * headScale);
      headGroup.add(pupil);
    }
    if (def.hooded) {
      const hoodGeo = new THREE4.SphereGeometry(0.27, 18, 12);
      hoodGeo.scale(1.18, 0.24, 1.35);
      const hood = new THREE4.Mesh(hoodGeo, accentMat);
      hood.position.set(0, -0.02, -0.14);
      hood.rotation.x = 0.28;
      hood.castShadow = true;
      headGroup.add(hood);
      const markGeo = new THREE4.TorusGeometry(0.055, 0.014, 8, 16);
      const markMat = new THREE4.MeshStandardMaterial({ color: 3872776, roughness: 0.5 });
      for (const sx of [-0.11, 0.11]) {
        const mark = new THREE4.Mesh(markGeo, markMat);
        mark.rotation.x = Math.PI / 2 + 0.28;
        mark.position.set(sx, 0.04, -0.14);
        headGroup.add(mark);
      }
    }
    const tongueGeo = new THREE4.BoxGeometry(0.022 * headScale, 8e-3 * headScale, 0.18 * headScale);
    const tongueMat = new THREE4.MeshBasicMaterial({ color: 15080494 });
    const tongueMesh = new THREE4.Mesh(tongueGeo, tongueMat);
    tongueMesh.position.set(0, 8e-3 * headScale, 0.25 * headScale);
    headGroup.add(tongueMesh);
    snakeGroup.add(headGroup);
    const inst = {
      def,
      group: snakeGroup,
      curve,
      bodyMesh,
      bodyGeo,
      headGroup,
      jawGroup,
      tongueMesh,
      tubularSegs,
      radialSegs,
      spinePoints,
      spineNormals,
      spineBinormals,
      baseRadii,
      bulgeT: -1,
      bulgeStrength: 0,
      jawOpen: 0,
      baseHeadPos: headBasePos.clone(),
      phaseOffset: index * 1.17
    };
    this.updateSnakeBodyGeometry(inst);
    return inst;
  }
  /**
   * Rebuilds vertex positions along the serpent tube, applying the real-time
   * muscular swallowing bulge at inst.bulgeT (0 = head, 1 = tail).
   */
  updateSnakeBodyGeometry(inst) {
    const posAttr = inst.bodyGeo.getAttribute("position");
    const arr = posAttr.array;
    const { tubularSegs, radialSegs, spinePoints, spineNormals, spineBinormals, baseRadii, bulgeT, bulgeStrength } = inst;
    const sigma = 0.065;
    const inv2Sig2 = 1 / (2 * sigma * sigma);
    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      const center = spinePoints[i];
      const N = spineNormals[i];
      const B = spineBinormals[i];
      let r = baseRadii[i];
      let liftY = 0;
      if (bulgeT >= 0 && bulgeStrength > 1e-3) {
        const dt = t - bulgeT;
        const gauss = Math.exp(-dt * dt * inv2Sig2) * bulgeStrength;
        r += gauss * 0.24;
        liftY = gauss * 0.15;
      }
      for (let j = 0; j <= radialSegs; j++) {
        const angle = j / radialSegs * Math.PI * 2;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const vx = center.x + r * (cosA * N.x + sinA * B.x);
        const vy = center.y + liftY + r * (cosA * N.y + sinA * B.y);
        const vz = center.z + r * (cosA * N.z + sinA * B.z);
        const idx = (i * (radialSegs + 1) + j) * 3;
        arr[idx] = vx;
        arr[idx + 1] = Math.max(BOARD_SURFACE_Y + 0.01, vy);
        arr[idx + 2] = vz;
      }
    }
    posAttr.needsUpdate = true;
    inst.bodyGeo.computeVertexNormals();
  }
  /**
   * Set swallowing state for a specific snake (called during swallowing animation).
   */
  setSwallowState(headSquare, bulgeT, bulgeStrength, jawOpen) {
    const inst = this.instances.get(headSquare);
    if (!inst) return;
    inst.bulgeT = bulgeT;
    inst.bulgeStrength = bulgeStrength;
    inst.jawOpen = jawOpen;
    inst.jawGroup.rotation.x = jawOpen * 1.15;
    this.updateSnakeBodyGeometry(inst);
  }
  getSpinePoint(headSquare, t) {
    const inst = this.instances.get(headSquare);
    if (!inst) return new THREE4.Vector3();
    const clamped = Math.max(0, Math.min(1, t));
    const idxFloat = clamped * inst.tubularSegs;
    const i0 = Math.floor(idxFloat);
    const i1 = Math.min(inst.tubularSegs, i0 + 1);
    const frac = idxFloat - i0;
    return inst.spinePoints[i0].clone().lerp(inst.spinePoints[i1], frac);
  }
  updateIdle(elapsed) {
    for (const inst of this.instances.values()) {
      const p = elapsed * 2.2 + inst.phaseOffset;
      inst.headGroup.position.y = inst.baseHeadPos.y + Math.sin(p) * 0.018;
      const flickCycle = (elapsed * 0.55 + inst.phaseOffset) % 3.4;
      const showTongue = flickCycle < 0.35 && inst.jawOpen < 0.1;
      inst.tongueMesh.visible = showTongue;
      if (showTongue) {
        inst.tongueMesh.scale.z = 0.65 + 0.55 * Math.sin(flickCycle * Math.PI * 12);
      }
      inst.jawGroup.rotation.x = inst.jawOpen * 1.15;
    }
  }
};

// src/scene/BoardScene.ts
var BoardScene = class {
  renderer;
  scene;
  camera;
  controls;
  snakes;
  ladders;
  coins;
  canvas;
  diyaLights = [];
  confettiGroup = null;
  confettiVelocities = [];
  elapsed = 0;
  defaultCamPos = new THREE5.Vector3(0, 15.6, 8.8);
  defaultTarget = new THREE5.Vector3(0, 0.2, 0.35);
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE5.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE5.SRGBColorSpace;
    this.renderer.toneMapping = THREE5.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE5.PCFShadowMap;
    this.scene = new THREE5.Scene();
    this.scene.background = new THREE5.Color(2167048);
    this.scene.fog = new THREE5.FogExp2(2167048, 0.015);
    this.camera = new THREE5.PerspectiveCamera(40, 1.33, 0.2, 100);
    this.camera.position.copy(this.defaultCamPos);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.copy(this.defaultTarget);
    this.controls.minDistance = 8;
    this.controls.maxDistance = 26;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = 1.08;
    this.controls.panSpeed = 0.7;
    this.setupLighting();
    this.buildTableAndBoard();
    this.ladders = new Ladders3DManager();
    this.snakes = new Snakes3DManager();
    this.coins = new Coins3DManager();
    this.scene.add(this.ladders.group);
    this.scene.add(this.snakes.group);
    this.scene.add(this.coins.group);
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    this.resize();
    this.resetView();
  }
  setupLighting() {
    const hemi = new THREE5.HemisphereLight(16774622, 3875346, 1.55);
    this.scene.add(hemi);
    const sun = new THREE5.DirectionalLight(16773327, 2.35);
    sun.position.set(7.5, 19, 9.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 42;
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.bias = -5e-4;
    this.scene.add(sun);
    const rim = new THREE5.DirectionalLight(16763768, 0.75);
    rim.position.set(-9, 10, -10);
    this.scene.add(rim);
  }
  buildTableAndBoard() {
    const texLoader = new THREE5.TextureLoader();
    const woodTex = texLoader.load("assets/textures/table_wood.png");
    woodTex.colorSpace = THREE5.SRGBColorSpace;
    woodTex.wrapS = THREE5.RepeatWrapping;
    woodTex.wrapT = THREE5.RepeatWrapping;
    woodTex.repeat.set(3, 3);
    woodTex.anisotropy = 4;
    const tableGeo = new THREE5.PlaneGeometry(52, 52);
    const tableMat = new THREE5.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.08
    });
    const table = new THREE5.Mesh(tableGeo, tableMat);
    table.rotation.x = -Math.PI / 2;
    table.position.y = 0;
    table.receiveShadow = true;
    this.scene.add(table);
    const framePad = 0.56;
    const frameW = BOARD_WORLD_W + framePad * 2;
    const frameH = BOARD_WORLD_H + framePad * 2;
    const frameMat = new THREE5.MeshStandardMaterial({
      color: 4530446,
      roughness: 0.42,
      metalness: 0.14
    });
    const brassTrimMat = new THREE5.MeshStandardMaterial({
      color: 14395458,
      roughness: 0.28,
      metalness: 0.86
    });
    const boardBase = new THREE5.Mesh(
      new THREE5.BoxGeometry(frameW, BOARD_SURFACE_Y, frameH),
      frameMat
    );
    boardBase.position.y = BOARD_SURFACE_Y * 0.5;
    boardBase.castShadow = true;
    boardBase.receiveShadow = true;
    this.scene.add(boardBase);
    const borderH = 0.07;
    const borderThick = 0.12;
    const topBar = new THREE5.Mesh(new THREE5.BoxGeometry(frameW + 0.04, borderH, borderThick), brassTrimMat);
    topBar.position.set(0, BOARD_SURFACE_Y + borderH * 0.3, -frameH * 0.5 + borderThick * 0.5);
    this.scene.add(topBar);
    const botBar = topBar.clone();
    botBar.position.z = frameH * 0.5 - borderThick * 0.5;
    this.scene.add(botBar);
    const leftBar = new THREE5.Mesh(new THREE5.BoxGeometry(borderThick, borderH, frameH), brassTrimMat);
    leftBar.position.set(-frameW * 0.5 + borderThick * 0.5, BOARD_SURFACE_Y + borderH * 0.3, 0);
    this.scene.add(leftBar);
    const rightBar = leftBar.clone();
    rightBar.position.x = frameW * 0.5 - borderThick * 0.5;
    this.scene.add(rightBar);
    const cornerGeo = new THREE5.CylinderGeometry(0.24, 0.28, 0.1, 16);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE5.Mesh(cornerGeo, brassTrimMat);
        corner.position.set(sx * (frameW * 0.5 - 0.06), BOARD_SURFACE_Y + 0.04, sz * (frameH * 0.5 - 0.06));
        corner.castShadow = true;
        this.scene.add(corner);
      }
    }
    const boardTex = texLoader.load("assets/textures/board.png");
    boardTex.colorSpace = THREE5.SRGBColorSpace;
    boardTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const boardPlane = new THREE5.Mesh(
      new THREE5.PlaneGeometry(BOARD_WORLD_W, BOARD_WORLD_H),
      new THREE5.MeshStandardMaterial({
        map: boardTex,
        roughness: 0.55,
        metalness: 0.04
      })
    );
    boardPlane.rotation.x = -Math.PI / 2;
    boardPlane.position.y = BOARD_SURFACE_Y + 2e-3;
    boardPlane.receiveShadow = true;
    this.scene.add(boardPlane);
    this.buildTempleDiya(-frameW * 0.5 - 1.35, -frameH * 0.34, brassTrimMat);
    this.buildTempleDiya(frameW * 0.5 + 1.35, -frameH * 0.34, brassTrimMat);
  }
  buildTempleDiya(x, z, brassMat) {
    const g = new THREE5.Group();
    g.position.set(x, 0, z);
    const base = new THREE5.Mesh(new THREE5.CylinderGeometry(0.32, 0.44, 0.16, 20), brassMat);
    base.position.y = 0.08;
    base.castShadow = true;
    g.add(base);
    const bowl = new THREE5.Mesh(new THREE5.CylinderGeometry(0.54, 0.28, 0.24, 20), brassMat);
    bowl.position.y = 0.28;
    bowl.castShadow = true;
    g.add(bowl);
    const flame = new THREE5.Mesh(
      new THREE5.ConeGeometry(0.11, 0.32, 10),
      new THREE5.MeshBasicMaterial({ color: 16765530 })
    );
    flame.position.set(0, 0.52, 0.14);
    g.add(flame);
    const light = new THREE5.PointLight(16754491, 6.5, 9.5, 2);
    light.position.set(0, 0.85, 0.14);
    g.add(light);
    this.diyaLights.push(light);
    this.scene.add(g);
  }
  triggerVictoryParticles() {
    if (this.confettiGroup) {
      this.scene.remove(this.confettiGroup);
    }
    const group = new THREE5.Group();
    const colors = [16767065, 16739146, 7270556, 8042751, 16774084];
    const geo = new THREE5.OctahedronGeometry(0.11, 0);
    this.confettiVelocities = [];
    for (let i = 0; i < 65; i++) {
      const mat = new THREE5.MeshStandardMaterial({
        color: colors[i % colors.length],
        emissive: colors[i % colors.length],
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.6
      });
      const m = new THREE5.Mesh(geo, mat);
      m.position.set(
        (Math.random() - 0.5) * 9.5,
        4.5 + Math.random() * 5,
        (Math.random() - 0.5) * 10.5
      );
      group.add(m);
      this.confettiVelocities.push(
        new THREE5.Vector3((Math.random() - 0.5) * 1.4, -1.5 - Math.random() * 1.5, (Math.random() - 0.5) * 1.4)
      );
    }
    this.confettiGroup = group;
    this.scene.add(group);
  }
  clearVictoryParticles() {
    if (this.confettiGroup) {
      this.scene.remove(this.confettiGroup);
      this.confettiGroup = null;
      this.confettiVelocities = [];
    }
  }
  resetView() {
    const aspect = this.camera.aspect || 1.3;
    const distScale = aspect < 1.05 ? 1.24 : aspect < 1.25 ? 1.12 : 1;
    this.defaultTarget.set(0, 0.2, 0.55);
    this.defaultCamPos.set(0, 17.5 * distScale, 9.2 * distScale);
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
  }
  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(200, parent.clientWidth);
    const h = Math.max(200, parent.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }
  update(dt) {
    this.elapsed += dt;
    for (let i = 0; i < this.diyaLights.length; i++) {
      this.diyaLights[i].intensity = 6.2 + Math.sin(this.elapsed * 7.5 + i * 2.1) * 0.9;
    }
    this.snakes.updateIdle(this.elapsed);
    this.coins.updateIdle(this.elapsed);
    if (this.confettiGroup) {
      for (let i = 0; i < this.confettiGroup.children.length; i++) {
        const p = this.confettiGroup.children[i];
        const v = this.confettiVelocities[i];
        p.position.addScaledVector(v, dt);
        p.rotation.x += dt * 3.5;
        p.rotation.y += dt * 2.7;
        if (p.position.y < BOARD_SURFACE_Y + 0.1) {
          p.position.y = 7.5 + Math.random() * 2.5;
        }
      }
    }
    this.controls.target.x = THREE5.MathUtils.clamp(this.controls.target.x, -5.5, 5.5);
    this.controls.target.z = THREE5.MathUtils.clamp(this.controls.target.z, -6.5, 6.5);
    this.controls.target.y = THREE5.MathUtils.clamp(this.controls.target.y, 0, 1.5);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
};

// src/scene/DiceTray3D.ts
import * as THREE6 from "three";
import { GLTFLoader as GLTFLoader2 } from "three/addons/loaders/GLTFLoader.js";
function faceToTargetRotX(face) {
  switch (face) {
    case 0:
      return 0;
    case 1:
      return Math.PI * 0.5;
    case 2:
      return Math.PI;
    case 3:
      return -Math.PI * 0.5;
  }
}
var DiceTray3D = class {
  canvas;
  renderer;
  scene;
  camera;
  die1 = null;
  die2 = null;
  rolling = false;
  rollElapsed = 0;
  rollDuration = 0.88;
  anims = [];
  onRollComplete = null;
  idleTime = 0;
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE6.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE6.SRGBColorSpace;
    this.renderer.toneMapping = THREE6.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE6.PCFShadowMap;
    this.scene = new THREE6.Scene();
    this.camera = new THREE6.PerspectiveCamera(34, 2.1, 0.1, 30);
    this.camera.position.set(0, 6.4, 2.3);
    this.camera.lookAt(0, 0.1, 0);
    const hemi = new THREE6.HemisphereLight(16774358, 3875600, 1.85);
    this.scene.add(hemi);
    const key = new THREE6.DirectionalLight(16771514, 3.2);
    key.position.set(2.8, 7.5, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -3;
    this.scene.add(key);
    const rim = new THREE6.DirectionalLight(16764784, 1.4);
    rim.position.set(-3.5, 4, -2.5);
    this.scene.add(rim);
    const shadowPlane = new THREE6.Mesh(
      new THREE6.PlaneGeometry(12, 6),
      new THREE6.ShadowMaterial({ opacity: 0.42 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0;
    shadowPlane.receiveShadow = true;
    this.scene.add(shadowPlane);
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    this.resize();
  }
  async loadModels() {
    const loader = new GLTFLoader2();
    let baseDie;
    try {
      const gltf = await loader.loadAsync("assets/models/dhayakattai.glb");
      baseDie = gltf.scene;
    } catch {
      baseDie = this.createFallbackDie();
    }
    const setupDie = (x, z, rotY, initialFace) => {
      const d = baseDie.clone(true);
      d.traverse((obj) => {
        if (obj.isMesh) {
          const m = obj;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      d.position.set(x, 0.39, z);
      d.rotation.set(faceToTargetRotX(initialFace), rotY, 0);
      this.scene.add(d);
      return d;
    };
    this.die1 = setupDie(-1.38, -0.05, 0.08, 1);
    this.die2 = setupDie(1.38, 0.08, -0.14, 2);
  }
  createFallbackDie() {
    const g = new THREE6.Group();
    const box = new THREE6.Mesh(
      new THREE6.BoxGeometry(2.3, 0.72, 0.72),
      new THREE6.MeshStandardMaterial({ color: 14264126, metalness: 0.85, roughness: 0.28 })
    );
    g.add(box);
    return g;
  }
  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(120, parent.clientWidth);
    const h = Math.max(80, parent.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }
  startRoll(d1, d2, onComplete) {
    this.onRollComplete = onComplete;
    this.rolling = true;
    this.rollElapsed = 0;
    if (!this.die1 || !this.die2) {
      this.rolling = false;
      onComplete();
      return;
    }
    const r1y = (Math.random() - 0.5) * 0.38;
    const r2y = (Math.random() - 0.5) * 0.38;
    this.anims = [
      {
        mesh: this.die1,
        startPos: this.die1.position.clone(),
        endPos: new THREE6.Vector3(-1.38 + (Math.random() - 0.5) * 0.24, 0.39, (Math.random() - 0.5) * 0.38),
        startRot: this.die1.rotation.clone(),
        targetRotX: faceToTargetRotX(d1),
        targetRotY: r1y,
        spinTurnsX: 3 + Math.floor(Math.random() * 2),
        spinTurnsY: 1,
        bouncePhase: 0
      },
      {
        mesh: this.die2,
        startPos: this.die2.position.clone(),
        endPos: new THREE6.Vector3(1.38 + (Math.random() - 0.5) * 0.24, 0.39, (Math.random() - 0.5) * 0.38),
        startRot: this.die2.rotation.clone(),
        targetRotX: faceToTargetRotX(d2),
        targetRotY: r2y,
        spinTurnsX: 4 + Math.floor(Math.random() * 2),
        spinTurnsY: -1,
        bouncePhase: 0.18
      }
    ];
  }
  update(dt) {
    this.idleTime += dt;
    if (this.rolling) {
      this.rollElapsed += dt;
      const t = Math.min(1, this.rollElapsed / this.rollDuration);
      const easeOut = 1 - Math.pow(1 - t, 3);
      for (const a of this.anims) {
        a.mesh.position.x = THREE6.MathUtils.lerp(a.startPos.x, a.endPos.x, easeOut);
        a.mesh.position.z = THREE6.MathUtils.lerp(a.startPos.z, a.endPos.z, easeOut);
        const bounce = Math.abs(Math.sin((t * 2.6 + a.bouncePhase) * Math.PI)) * (1 - t) * 1.45;
        a.mesh.position.y = 0.39 + bounce;
        const totalX = a.targetRotX + a.spinTurnsX * Math.PI * 2;
        a.mesh.rotation.x = THREE6.MathUtils.lerp(a.startRot.x, totalX, easeOut);
        a.mesh.rotation.y = THREE6.MathUtils.lerp(a.startRot.y, a.targetRotY + a.spinTurnsY * Math.PI * 2, easeOut);
        a.mesh.rotation.z = Math.sin(t * Math.PI * 3) * (1 - t) * 0.32;
      }
      if (t >= 1) {
        for (const a of this.anims) {
          a.mesh.position.copy(a.endPos);
          a.mesh.rotation.set(a.targetRotX, a.targetRotY, 0);
        }
        this.rolling = false;
        const cb = this.onRollComplete;
        this.onRollComplete = null;
        cb?.();
      }
    } else if (this.die1 && this.die2) {
      this.die1.position.y = 0.39 + Math.sin(this.idleTime * 2.2) * 0.012;
      this.die2.position.y = 0.39 + Math.sin(this.idleTime * 2.2 + 1.1) * 0.012;
    }
    this.renderer.render(this.scene, this.camera);
  }
};

// src/ui/HudController.ts
var HudController = class {
  callbacks;
  // Setup state (defaults to 2 players: Red Human vs Blue AI)
  selectedCount = 2;
  slotIsAI = [false, true, true, true, true, true];
  // DOM refs
  playersGrid = document.getElementById("players-grid");
  rollsTitle = document.getElementById("rolls-title");
  rollsStatus = document.getElementById("rolls-status");
  rollChips = document.getElementById("roll-chips");
  diceTrayWrap = document.getElementById("dice-tray-wrap");
  diceTotalBadge = document.getElementById("dice-total-badge");
  dicePrompt = document.getElementById("dice-prompt");
  turnSwatch = document.getElementById("turn-swatch");
  turnPlayerTitle = document.getElementById("turn-player-title");
  turnDetail = document.getElementById("turn-detail");
  eventBanner = document.getElementById("event-banner");
  setupModal = document.getElementById("setup-modal");
  countSelector = document.getElementById("player-count-selector");
  setupPlayersList = document.getElementById("setup-players-list");
  rulesModal = document.getElementById("rules-modal");
  victoryModal = document.getElementById("victory-modal");
  victoryTitle = document.getElementById("victory-title");
  victoryDesc = document.getElementById("victory-desc");
  btnContinuePlay = document.getElementById("btn-continue-play");
  btnAudio = document.getElementById("btn-audio");
  bannerTimer = null;
  isCoarsePointer = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  constructor(callbacks, initialMuted) {
    this.callbacks = callbacks;
    this.updateAudioButton(initialMuted);
    this.populateRulesMappings();
    this.renderSetupControls();
    this.bindEvents();
  }
  bindEvents() {
    document.getElementById("btn-reset-view")?.addEventListener("click", () => {
      this.callbacks.onUiClick();
      this.callbacks.onResetView();
    });
    document.getElementById("btn-rules")?.addEventListener("click", () => {
      this.callbacks.onUiClick();
      this.rulesModal.classList.remove("hidden");
    });
    document.getElementById("btn-setup-rules")?.addEventListener("click", () => {
      this.callbacks.onUiClick();
      this.rulesModal.classList.remove("hidden");
    });
    document.getElementById("btn-close-rules")?.addEventListener("click", () => {
      this.callbacks.onUiClick();
      this.rulesModal.classList.add("hidden");
    });
    this.btnAudio.addEventListener("click", () => {
      const muted = this.callbacks.onToggleAudio();
      this.updateAudioButton(muted);
    });
    document.getElementById("btn-new-game")?.addEventListener("click", () => {
      this.callbacks.onUiClick();
      this.callbacks.onOpenNewGame();
      this.showSetupModal();
    });
    document.getElementById("btn-start-game")?.addEventListener("click", () => {
      this.callbacks.onUiClick();
      this.hideSetupModal();
      this.callbacks.onStartGame(this.buildSelectedConfigs());
    });
    document.getElementById("btn-play-again")?.addEventListener("click", () => {
      this.callbacks.onUiClick();
      this.victoryModal.classList.add("hidden");
      this.showSetupModal();
    });
    this.btnContinuePlay.addEventListener("click", () => {
      this.callbacks.onUiClick();
      this.victoryModal.classList.add("hidden");
      this.callbacks.onContinuePlaying();
    });
    this.diceTrayWrap.addEventListener("click", () => {
      this.callbacks.onRollRequested();
    });
    this.diceTrayWrap.addEventListener("keydown", (e) => {
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        this.callbacks.onRollRequested();
      }
    });
  }
  updateAudioButton(muted) {
    this.btnAudio.textContent = muted ? "Sound Off" : "Sound On";
  }
  populateRulesMappings() {
    const snakesEl = document.getElementById("rules-snakes-grid");
    if (snakesEl) {
      snakesEl.innerHTML = SNAKES.map(
        (s) => `<div>\u{1F40D} <strong>${s.head}</strong> &rarr; ${s.tail}</div>`
      ).join("");
    }
    const laddersEl = document.getElementById("rules-ladders-grid");
    if (laddersEl) {
      laddersEl.innerHTML = LADDERS.map(
        (l) => `<div>\u{1FA9C} <strong>${l.foot}</strong> &rarr; ${l.top}</div>`
      ).join("");
    }
  }
  renderSetupControls() {
    this.countSelector.innerHTML = "";
    for (let n = 2; n <= 6; n++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `count-pill ${n === this.selectedCount ? "selected" : ""}`;
      btn.textContent = `${n}P`;
      btn.addEventListener("click", () => {
        this.callbacks.onUiClick();
        this.selectedCount = n;
        this.renderSetupControls();
      });
      this.countSelector.appendChild(btn);
    }
    this.setupPlayersList.innerHTML = "";
    for (let i = 0; i < this.selectedCount; i++) {
      const pal = PLAYER_PALETTES[i];
      const slot = document.createElement("div");
      slot.className = "setup-slot";
      const left = document.createElement("div");
      left.className = "setup-slot-left";
      const sw = document.createElement("span");
      sw.className = "coin-swatch";
      sw.style.background = pal.cssColor;
      left.appendChild(sw);
      const lbl = document.createElement("span");
      lbl.textContent = pal.name;
      left.appendChild(lbl);
      const toggle = document.createElement("button");
      toggle.type = "button";
      const isAI = i === 0 ? false : this.slotIsAI[i];
      toggle.className = `role-toggle ${isAI ? "ai" : ""}`;
      toggle.textContent = i === 0 ? "Human" : isAI ? "AI Bot" : "Human";
      if (i > 0) {
        toggle.addEventListener("click", () => {
          this.callbacks.onUiClick();
          this.slotIsAI[i] = !this.slotIsAI[i];
          this.renderSetupControls();
        });
      }
      slot.appendChild(left);
      slot.appendChild(toggle);
      this.setupPlayersList.appendChild(slot);
    }
  }
  buildSelectedConfigs() {
    const list = [];
    for (let i = 0; i < this.selectedCount; i++) {
      const pal = PLAYER_PALETTES[i];
      list.push({
        id: pal.id,
        name: pal.name,
        isAI: i === 0 ? false : this.slotIsAI[i],
        palette: pal
      });
    }
    return list;
  }
  showSetupModal() {
    document.body.classList.add("title-open");
    this.setupModal.classList.remove("hidden");
  }
  hideSetupModal() {
    document.body.classList.remove("title-open");
    this.setupModal.classList.add("hidden");
  }
  showVictoryModal(winnerName, rank, canContinue) {
    const ordinal = rank === 1 ? "1st Place" : rank === 2 ? "2nd Place" : `${rank}th Place`;
    this.victoryTitle.textContent = `${winnerName} Wins!`;
    this.victoryDesc.textContent = `${winnerName} reached Square 132 \u2014 Paramapadham (${ordinal})!`;
    this.btnContinuePlay.style.display = canContinue ? "inline-flex" : "none";
    this.victoryModal.classList.remove("hidden");
  }
  showBanner(text, variant = "default", durationMs = 2600) {
    this.eventBanner.textContent = text;
    this.eventBanner.className = `visible ${variant === "default" ? "" : variant}`;
    if (this.bannerTimer !== null) {
      window.clearTimeout(this.bannerTimer);
    }
    this.bannerTimer = window.setTimeout(() => {
      this.eventBanner.classList.remove("visible");
      this.bannerTimer = null;
    }, durationMs);
  }
  renderHud(players, activeIndex, canHumanRoll, statusText, diceTotal, rollsStatusText) {
    this.playersGrid.innerHTML = "";
    for (const p of players) {
      const card = document.createElement("div");
      card.className = "player-card";
      if (p.index === activeIndex && p.finishedRank === null) card.classList.add("active");
      if (p.finishedRank !== null) card.classList.add("finished");
      const sw = document.createElement("span");
      sw.className = "coin-swatch";
      sw.style.background = p.config.palette.cssColor;
      card.appendChild(sw);
      const meta = document.createElement("div");
      meta.className = "player-meta";
      const nameRow = document.createElement("div");
      nameRow.className = "player-name-row";
      nameRow.textContent = p.config.name;
      if (p.config.isAI) {
        const tag = document.createElement("span");
        tag.className = "ai-tag";
        tag.textContent = "AI";
        nameRow.appendChild(tag);
      }
      const pos = document.createElement("div");
      pos.className = "player-pos";
      if (p.finishedRank !== null) {
        pos.textContent = `\u{1F3C6} #${p.finishedRank} (132)`;
      } else if (p.square === 0) {
        pos.textContent = "Needs 1";
      } else {
        pos.textContent = `Square ${p.square}`;
      }
      meta.appendChild(nameRow);
      meta.appendChild(pos);
      card.appendChild(meta);
      this.playersGrid.appendChild(card);
    }
    const active = players[activeIndex];
    if (!active) return;
    this.rollsTitle.textContent = `${active.config.name}'s rolls`;
    this.rollsStatus.textContent = rollsStatusText;
    this.rollChips.innerHTML = "";
    for (const r of active.rollsThisTurn) {
      const chip = document.createElement("span");
      chip.className = `roll-chip ${r.bonus ? "bonus" : ""} ${!r.used ? "unused" : ""}`;
      chip.textContent = String(r.value);
      this.rollChips.appendChild(chip);
    }
    this.diceTrayWrap.style.setProperty("--velvet-accent", active.config.palette.velvetHex);
    this.diceTrayWrap.classList.toggle("disabled", !canHumanRoll);
    this.diceTotalBadge.textContent = diceTotal !== null ? String(diceTotal) : "";
    const rollVerb = this.isCoarsePointer ? "Tap the dice to roll" : "Click dice or press Space";
    if (active.config.isAI) {
      this.dicePrompt.textContent = `${active.config.name} (AI) is playing...`;
    } else if (canHumanRoll) {
      this.dicePrompt.textContent = active.rollsThisTurn.length > 0 ? "Roll again \u2014 tap the dice!" : rollVerb;
    } else {
      this.dicePrompt.textContent = rollsStatusText;
    }
    this.turnSwatch.style.background = active.config.palette.cssColor;
    this.turnPlayerTitle.textContent = active.config.isAI ? `${active.config.name} (AI)` : active.config.name;
    this.turnDetail.textContent = statusText;
  }
};

// src/main.ts
var ParamapadhamGame = class {
  boardScene;
  diceTray;
  audio;
  hud;
  screen = "title";
  phase = "idle";
  paused = false;
  players = [];
  currentPlayerIdx = 0;
  finishedCount = 0;
  lastRoll = null;
  lastStatusText = "Tap dice to roll (needs 1 to enter)";
  lastRollsStatus = "Ready";
  winnerName = null;
  aiTimer = 0;
  activeAnim = null;
  timer = new THREE7.Timer();
  gamepadWasPressed = false;
  constructor() {
    const boardCanvas = document.getElementById("board-canvas");
    const diceCanvas = document.getElementById("dice-canvas");
    this.audio = new AudioManager();
    this.boardScene = new BoardScene(boardCanvas);
    this.diceTray = new DiceTray3D(diceCanvas);
    this.hud = new HudController(
      {
        onStartGame: (configs) => {
          this.audio.unlock();
          this.startNewMatch(configs);
        },
        onRollRequested: () => {
          this.audio.unlock();
          this.tryHumanRoll();
        },
        onResetView: () => this.boardScene.resetView(),
        onToggleAudio: () => {
          this.audio.unlock();
          return this.audio.toggleMute();
        },
        onContinuePlaying: () => {
          this.screen = "playing";
          this.boardScene.clearVictoryParticles();
          this.advanceToNextActivePlayer();
        },
        onOpenNewGame: () => {
          this.boardScene.clearVictoryParticles();
        },
        onUiClick: () => {
          this.audio.unlock();
          this.audio.play("ui_click", 0.55);
        }
      },
      this.audio.isMuted()
    );
    this.bindGlobalInputs();
    this.registerWindowHandle();
    void this.initAssets();
  }
  async initAssets() {
    await Promise.all([this.boardScene.coins.loadModel(), this.diceTray.loadModels()]);
    const defaultConfigs = [
      { id: "red", name: "Red", isAI: false, palette: PLAYER_PALETTES[0] },
      { id: "blue", name: "Blue", isAI: true, palette: PLAYER_PALETTES[1] }
    ];
    this.setupPlayers(defaultConfigs);
    this.syncHud();
    this.syncWindowState();
    this.timer.reset();
    requestAnimationFrame(this.loop);
  }
  bindGlobalInputs() {
    window.addEventListener("resize", () => {
      this.boardScene.resize();
      this.diceTray.resize();
    });
    window.addEventListener("keydown", (e) => {
      if (this.screen !== "playing") return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        this.audio.unlock();
        this.tryHumanRoll();
      } else if (e.code === "KeyR") {
        this.boardScene.resetView();
      }
    });
    const unlockOnce = () => {
      this.audio.unlock();
      window.removeEventListener("pointerdown", unlockOnce);
    };
    window.addEventListener("pointerdown", unlockOnce, { passive: true });
  }
  setupPlayers(configs) {
    this.players = configs.map((config, index) => ({
      index,
      config,
      square: 0,
      finishedRank: null,
      turnStartSquare: 0,
      rolledOneInEndgame: false,
      rollsThisTurn: []
    }));
    this.currentPlayerIdx = 0;
    this.finishedCount = 0;
    this.winnerName = null;
    this.lastRoll = null;
    this.activeAnim = null;
    this.boardScene.coins.rebuildForPlayers(this.players);
    this.boardScene.coins.setActivePlayer(0);
  }
  startNewMatch(configs) {
    this.boardScene.clearVictoryParticles();
    this.setupPlayers(configs);
    this.screen = "playing";
    this.phase = "idle";
    this.lastStatusText = "Tap dice to roll (needs 1 to enter)";
    this.lastRollsStatus = "Your turn";
    this.audio.play("turn_chime", 0.65);
    this.hud.showBanner(`${this.players[0].config.name}'s turn \u2014 roll a 1 to enter!`);
    this.syncHud();
    this.syncWindowState();
    this.scheduleAIIfNeeded();
  }
  tryHumanRoll() {
    if (this.screen !== "playing" || this.phase !== "idle") return;
    const p = this.players[this.currentPlayerIdx];
    if (!p || p.config.isAI) return;
    this.triggerRoll();
  }
  triggerRoll(forcedD1, forcedD2) {
    if (this.screen !== "playing") return;
    if (this.phase !== "idle" && this.phase !== "ai_thinking") return;
    const player = this.players[this.currentPlayerIdx];
    if (!player || player.finishedRank !== null) return;
    this.phase = "rolling";
    const roll = computeDhayakattaiRoll(forcedD1, forcedD2);
    this.lastRoll = roll;
    this.lastRollsStatus = "Rolling...";
    this.lastStatusText = `${player.config.name} throws the brass dhayakattai...`;
    vibrateLight(18);
    this.audio.play("dice_roll", 0.85, 0.94 + Math.random() * 0.12);
    this.syncHud();
    this.syncWindowState();
    this.diceTray.startRoll(roll.die1, roll.die2, () => {
      this.onDiceSettled(player, roll);
    });
  }
  onDiceSettled(player, roll) {
    const res = resolveRoll(player, roll);
    player.rollsThisTurn.push({
      value: roll.total,
      used: res.usedRoll,
      bonus: res.grantBonusRoll
    });
    this.lastStatusText = res.message;
    this.lastRollsStatus = res.grantBonusRoll ? "Roll again!" : "Moving...";
    this.syncHud();
    if (res.landedSquare >= 122 && (res.usedRoll || res.landedSquare === 122)) {
      player.rolledOneInEndgame = true;
    }
    if (res.wastedOvershoot) {
      this.hud.showBanner(`${player.config.name} overshot 122 \u2014 round wasted!`, "snake", 2600);
      if (player.square !== res.finalSquare) {
        this.startReturnAnimation(player, player.square, res.finalSquare, () => {
          player.square = res.finalSquare;
          this.boardScene.coins.layoutAllResting(this.players);
          this.finishTurn(false);
        });
      } else {
        this.finishTurn(false);
      }
      return;
    }
    if (!res.usedRoll) {
      this.finishTurn(res.grantBonusRoll);
      return;
    }
    const path = [];
    if (res.enteredBoard) {
      path.push(1);
    } else {
      for (let sq = res.fromSquare + 1; sq <= res.landedSquare; sq++) {
        path.push(sq);
      }
    }
    this.startHopAnimation(player, res.fromSquare, path, () => {
      player.square = res.landedSquare;
      this.boardScene.coins.layoutAllResting(this.players);
      this.afterLanding(player, res);
    });
  }
  afterLanding(player, res) {
    if (res.ladder) {
      const ladder = res.ladder;
      this.hud.showBanner(`\u{1FA9C} ${player.config.name} climbs Ladder ${ladder.foot} \u2192 ${ladder.top}!`, "ladder", 2800);
      this.startLadderAnimation(player, ladder.foot, ladder.top, () => {
        player.square = ladder.top;
        this.boardScene.coins.layoutAllResting(this.players);
        this.audio.play("ladder_complete", 0.85);
        this.finishTurn(res.grantBonusRoll);
      });
      return;
    }
    if (res.snake) {
      const snake = res.snake;
      this.hud.showBanner(`\u{1F40D} ${player.config.name} swallowed by Snake ${snake.head} \u2192 ${snake.tail}!`, "snake", 3200);
      this.startSnakeSwallowAnimation(player, snake.head, snake.tail, () => {
        player.square = snake.tail;
        this.boardScene.coins.layoutAllResting(this.players);
        this.finishTurn(res.grantBonusRoll);
      });
      return;
    }
    if (res.finishedNow) {
      this.finishedCount++;
      player.finishedRank = this.finishedCount;
      if (!this.winnerName) {
        this.winnerName = player.config.name;
      }
      this.audio.play("win_fanfare", 0.9);
      this.boardScene.triggerVictoryParticles();
      this.hud.showBanner(`\u{1F3C6} ${player.config.name} reached 132 \u2014 PARAMAPADHAM!`, "ladder", 4e3);
      this.phase = "victory";
      this.screen = "gameover";
      const remainingActive = this.players.filter((p) => p.finishedRank === null).length;
      this.hud.showVictoryModal(player.config.name, player.finishedRank, remainingActive >= 2);
      this.syncHud();
      this.syncWindowState();
      return;
    }
    this.finishTurn(res.grantBonusRoll);
  }
  finishTurn(grantBonusRoll) {
    if (grantBonusRoll) {
      this.phase = "idle";
      this.lastRollsStatus = "Bonus roll!";
      this.audio.play("turn_chime", 0.52, 1.18);
      this.syncHud();
      this.syncWindowState();
      this.scheduleAIIfNeeded();
    } else {
      this.advanceToNextActivePlayer();
    }
  }
  advanceToNextActivePlayer() {
    const n = this.players.length;
    let nextIdx = this.currentPlayerIdx;
    for (let step = 1; step <= n; step++) {
      const cand = (this.currentPlayerIdx + step) % n;
      if (this.players[cand].finishedRank === null) {
        nextIdx = cand;
        break;
      }
    }
    this.currentPlayerIdx = nextIdx;
    const nextPlayer = this.players[nextIdx];
    nextPlayer.turnStartSquare = nextPlayer.square;
    nextPlayer.rolledOneInEndgame = false;
    nextPlayer.rollsThisTurn = [];
    this.boardScene.coins.setActivePlayer(nextIdx);
    this.phase = "idle";
    this.lastRollsStatus = "Ready";
    this.lastStatusText = nextPlayer.square === 0 ? "Tap dice to roll (needs 1 to enter)" : nextPlayer.square >= 122 ? "Top row \u2014 roll 1s to ascend!" : `Square ${nextPlayer.square} \u2014 tap dice to roll`;
    this.audio.play("turn_chime", 0.45, 0.96);
    this.syncHud();
    this.syncWindowState();
    this.scheduleAIIfNeeded();
  }
  scheduleAIIfNeeded() {
    const p = this.players[this.currentPlayerIdx];
    if (this.screen === "playing" && this.phase === "idle" && p && p.config.isAI && p.finishedRank === null) {
      this.phase = "ai_thinking";
      this.aiTimer = 0.68;
      this.syncHud();
      this.syncWindowState();
    }
  }
  // ==================== 3D ANIMATIONS ====================
  startHopAnimation(player, startSquare, pathSquares, onComplete) {
    this.phase = "moving";
    this.activeAnim = {
      kind: "hop",
      playerIndex: player.index,
      elapsed: 0,
      duration: 0.24,
      fromSquare: startSquare,
      pathSquares,
      stepIndex: 0,
      onComplete
    };
    this.syncWindowState();
  }
  startLadderAnimation(player, foot, _top, onComplete) {
    this.phase = "climbing";
    const ladder = this.boardScene.ladders.getLadderByFoot(foot);
    const rungs = ladder ? ladder.rungCount : 6;
    this.activeAnim = {
      kind: "ladder",
      playerIndex: player.index,
      elapsed: 0,
      duration: Math.max(0.95, Math.min(1.85, rungs * 0.16)),
      ladderFoot: foot,
      lastRungSound: -1,
      onComplete
    };
    this.syncWindowState();
  }
  startSnakeSwallowAnimation(player, head, tail, onComplete) {
    this.phase = "swallowing";
    this.audio.play("snake_hiss", 0.85);
    vibrateLight(35);
    this.activeAnim = {
      kind: "snake",
      playerIndex: player.index,
      elapsed: 0,
      duration: 2.35,
      // Stage 1: gulp (0..0.55s), Stage 2: bulge travels body (0.55..2.05s), Stage 3: emerge at tail (2.05..2.35s)
      snakeHead: head,
      snakeTail: tail,
      swallowSoundPlayed: false,
      onComplete
    };
    this.syncWindowState();
  }
  startReturnAnimation(player, fromSq, toSq, onComplete) {
    this.phase = "returning";
    this.activeAnim = {
      kind: "return",
      playerIndex: player.index,
      elapsed: 0,
      duration: 0.72,
      fromSquare: fromSq,
      toSquare: toSq,
      onComplete
    };
    this.syncWindowState();
  }
  stepSimulation(dt) {
    this.pollGamepad();
    if (this.phase === "ai_thinking") {
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        this.triggerRoll();
      }
    }
    if (this.activeAnim) {
      const a = this.activeAnim;
      const coin = this.boardScene.coins.getCoin(a.playerIndex);
      a.elapsed += dt;
      if (a.kind === "hop" && a.pathSquares && coin) {
        const stepIdx = a.stepIndex ?? 0;
        const fromSq = stepIdx === 0 ? a.fromSquare ?? 0 : a.pathSquares[stepIdx - 1];
        const toSq = a.pathSquares[stepIdx];
        const t = Math.min(1, a.elapsed / a.duration);
        const pos = this.boardScene.coins.getSquareHopPos(fromSq, toSq, t, this.players, a.playerIndex);
        coin.root.position.copy(pos);
        if (t >= 1) {
          this.audio.play("coin_hop", 0.65, 0.96 + stepIdx * 0.04);
          if (stepIdx + 1 < a.pathSquares.length) {
            a.stepIndex = stepIdx + 1;
            a.elapsed = 0;
          } else {
            this.activeAnim = null;
            a.onComplete();
          }
        }
      } else if (a.kind === "ladder" && a.ladderFoot !== void 0 && coin) {
        const t = Math.min(1, a.elapsed / a.duration);
        const pos = this.boardScene.ladders.getClimbPoint(a.ladderFoot, t);
        coin.root.position.copy(pos);
        const ladder = this.boardScene.ladders.getLadderByFoot(a.ladderFoot);
        const rungs = ladder ? ladder.rungCount : 6;
        const rungIdx = Math.floor(t * rungs);
        if (rungIdx !== a.lastRungSound && rungIdx < rungs) {
          a.lastRungSound = rungIdx;
          this.audio.play("ladder_step", 0.62, 0.92 + rungIdx / Math.max(1, rungs) * 0.35);
        }
        if (t >= 1) {
          this.activeAnim = null;
          a.onComplete();
        }
      } else if (a.kind === "snake" && a.snakeHead !== void 0 && coin) {
        const totalT = Math.min(1, a.elapsed / a.duration);
        const headPos = this.boardScene.snakes.getSpinePoint(a.snakeHead, 0);
        const tailPos = this.boardScene.snakes.getSpinePoint(a.snakeHead, 1);
        if (totalT < 0.24) {
          const u = totalT / 0.24;
          const jawOpen = Math.sin(u * Math.PI * 0.85);
          this.boardScene.snakes.setSwallowState(a.snakeHead, 0, u * 0.45, jawOpen);
          coin.root.visible = true;
          coin.root.position.lerp(headPos, Math.min(1, u * 1.4));
          const shrink = Math.max(0.08, 1 - u * 0.92);
          coin.model.scale.setScalar(coin.baseScale * shrink);
        } else if (totalT < 0.88) {
          if (!a.swallowSoundPlayed) {
            a.swallowSoundPlayed = true;
            this.audio.play("snake_swallow", 0.88);
          }
          coin.root.visible = false;
          const u = (totalT - 0.24) / (0.88 - 0.24);
          const bulgeT = u * u * (3 - 2 * u);
          const jawClose = Math.max(0, 1 - u * 5);
          this.boardScene.snakes.setSwallowState(a.snakeHead, bulgeT, 1, jawClose);
        } else {
          const u = (totalT - 0.88) / 0.12;
          this.boardScene.snakes.setSwallowState(a.snakeHead, 1, Math.max(0, 1 - u), 0);
          coin.root.visible = true;
          coin.root.position.copy(tailPos);
          coin.root.position.y += Math.sin(u * Math.PI) * 0.35;
          coin.model.scale.setScalar(coin.baseScale * (0.25 + 0.75 * u));
        }
        if (totalT >= 1) {
          this.boardScene.snakes.setSwallowState(a.snakeHead, -1, 0, 0);
          coin.root.visible = true;
          coin.model.scale.setScalar(coin.baseScale);
          this.activeAnim = null;
          a.onComplete();
        }
      } else if (a.kind === "return" && coin) {
        const t = Math.min(1, a.elapsed / a.duration);
        const pos = this.boardScene.coins.getSquareHopPos(
          a.fromSquare ?? 1,
          a.toSquare ?? 1,
          t,
          this.players,
          a.playerIndex
        );
        coin.root.position.copy(pos);
        if (t >= 1) {
          this.activeAnim = null;
          a.onComplete();
        }
      }
    }
  }
  pollGamepad() {
    if (this.screen !== "playing" || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let pressed = false;
    for (const pad of pads) {
      if (pad && pad.buttons[0]?.pressed) {
        pressed = true;
        break;
      }
    }
    if (pressed && !this.gamepadWasPressed) {
      this.audio.unlock();
      this.tryHumanRoll();
    }
    this.gamepadWasPressed = pressed;
  }
  syncHud() {
    const active = this.players[this.currentPlayerIdx];
    const canHumanRoll = this.screen === "playing" && this.phase === "idle" && !!active && !active.config.isAI && active.finishedRank === null;
    this.hud.renderHud(
      this.players,
      this.currentPlayerIdx,
      canHumanRoll,
      this.lastStatusText,
      this.lastRoll ? this.lastRoll.total : null,
      this.lastRollsStatus
    );
  }
  syncWindowState() {
    if (!window.game) return;
    const p0 = this.players[0];
    window.game.state = {
      screen: this.screen,
      phase: this.phase,
      score: p0 ? p0.square : 0,
      lives: 1,
      currentPlayer: this.currentPlayerIdx,
      players: this.players.map((p) => ({
        name: p.config.name,
        square: p.square,
        isAI: p.config.isAI,
        finishedRank: p.finishedRank
      })),
      lastRoll: this.lastRoll,
      winner: this.winnerName
    };
  }
  registerWindowHandle() {
    window.game = {
      state: {
        screen: this.screen,
        phase: this.phase,
        score: 0,
        lives: 1,
        currentPlayer: 0,
        players: [],
        lastRoll: null,
        winner: null
      },
      sim: (seconds) => {
        const steps = Math.max(1, Math.round(seconds / (1 / 60)));
        const dt = 1 / 60;
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(dt);
          this.diceTray.update(dt);
        }
        this.syncHud();
        this.syncWindowState();
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      rollDice: (d1, d2) => {
        this.triggerRoll(d1, d2);
      },
      teleportPlayer: (playerIndex, square) => {
        const p = this.players[playerIndex];
        if (!p) return;
        p.square = Math.max(0, Math.min(132, square));
        p.turnStartSquare = p.square;
        this.boardScene.coins.layoutAllResting(this.players);
        this.syncHud();
        this.syncWindowState();
      }
    };
  }
  loop = (time) => {
    requestAnimationFrame(this.loop);
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.05);
    if (!this.paused) {
      this.stepSimulation(dt);
    }
    this.boardScene.update(dt);
    this.diceTray.update(dt);
  };
};
document.fonts?.ready?.catch(() => {
}).finally(() => {
  new ParamapadhamGame();
});
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vc3JjL21haW4udHMiLCAiLi4vc3JjL3BsYXRmb3JtLnRzIiwgIi4uL3NyYy9hdWRpby50cyIsICIuLi9zcmMvYm9hcmREYXRhLnRzIiwgIi4uL3NyYy9ydWxlcy50cyIsICIuLi9zcmMvc2NlbmUvQm9hcmRTY2VuZS50cyIsICIuLi9zcmMvc2NlbmUvQ29pbnMzRC50cyIsICIuLi9zcmMvc2NlbmUvTGFkZGVyczNELnRzIiwgIi4uL3NyYy9zY2VuZS9TbmFrZXMzRC50cyIsICIuLi9zcmMvc2NlbmUvRGljZVRyYXkzRC50cyIsICIuLi9zcmMvdWkvSHVkQ29udHJvbGxlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0ICogYXMgVEhSRUUgZnJvbSAndGhyZWUnO1xuaW1wb3J0IHsgQXVkaW9NYW5hZ2VyIH0gZnJvbSAnLi9hdWRpbyc7XG5pbXBvcnQgeyBQTEFZRVJfUEFMRVRURVMgfSBmcm9tICcuL2JvYXJkRGF0YSc7XG5pbXBvcnQgeyB2aWJyYXRlTGlnaHQgfSBmcm9tICcuL3BsYXRmb3JtJztcbmltcG9ydCB7IGNvbXB1dGVEaGF5YWthdHRhaVJvbGwsIHJlc29sdmVSb2xsIH0gZnJvbSAnLi9ydWxlcyc7XG5pbXBvcnQgeyBCb2FyZFNjZW5lIH0gZnJvbSAnLi9zY2VuZS9Cb2FyZFNjZW5lJztcbmltcG9ydCB7IERpY2VUcmF5M0QgfSBmcm9tICcuL3NjZW5lL0RpY2VUcmF5M0QnO1xuaW1wb3J0IHtcbiAgRGljZVJvbGxSZXN1bHQsXG4gIE1vdmVSZXNvbHV0aW9uLFxuICBQbGF5ZXJDb25maWcsXG4gIFBsYXllclN0YXRlLFxuICBTY3JlZW5Nb2RlLFxuICBUdXJuUGhhc2UsXG59IGZyb20gJy4vdHlwZXMnO1xuaW1wb3J0IHsgSHVkQ29udHJvbGxlciB9IGZyb20gJy4vdWkvSHVkQ29udHJvbGxlcic7XG5cbmludGVyZmFjZSBBY3RpdmVBbmltIHtcbiAga2luZDogJ2hvcCcgfCAnbGFkZGVyJyB8ICdzbmFrZScgfCAncmV0dXJuJztcbiAgcGxheWVySW5kZXg6IG51bWJlcjtcbiAgZWxhcHNlZDogbnVtYmVyO1xuICBkdXJhdGlvbjogbnVtYmVyO1xuICAvLyBIb3Agc3RlcHNcbiAgcGF0aFNxdWFyZXM/OiBudW1iZXJbXTtcbiAgc3RlcEluZGV4PzogbnVtYmVyO1xuICAvLyBMYWRkZXJcbiAgbGFkZGVyRm9vdD86IG51bWJlcjtcbiAgbGFzdFJ1bmdTb3VuZD86IG51bWJlcjtcbiAgLy8gU25ha2Ugc3dhbGxvd1xuICBzbmFrZUhlYWQ/OiBudW1iZXI7XG4gIHNuYWtlVGFpbD86IG51bWJlcjtcbiAgc3dhbGxvd1NvdW5kUGxheWVkPzogYm9vbGVhbjtcbiAgLy8gUmV0dXJuIG92ZXJzaG9vdFxuICBmcm9tU3F1YXJlPzogbnVtYmVyO1xuICB0b1NxdWFyZT86IG51bWJlcjtcbiAgb25Db21wbGV0ZTogKCkgPT4gdm9pZDtcbn1cblxuY2xhc3MgUGFyYW1hcGFkaGFtR2FtZSB7XG4gIHByaXZhdGUgYm9hcmRTY2VuZTogQm9hcmRTY2VuZTtcbiAgcHJpdmF0ZSBkaWNlVHJheTogRGljZVRyYXkzRDtcbiAgcHJpdmF0ZSBhdWRpbzogQXVkaW9NYW5hZ2VyO1xuICBwcml2YXRlIGh1ZDogSHVkQ29udHJvbGxlcjtcblxuICBwcml2YXRlIHNjcmVlbjogU2NyZWVuTW9kZSA9ICd0aXRsZSc7XG4gIHByaXZhdGUgcGhhc2U6IFR1cm5QaGFzZSA9ICdpZGxlJztcbiAgcHJpdmF0ZSBwYXVzZWQgPSBmYWxzZTtcblxuICBwcml2YXRlIHBsYXllcnM6IFBsYXllclN0YXRlW10gPSBbXTtcbiAgcHJpdmF0ZSBjdXJyZW50UGxheWVySWR4ID0gMDtcbiAgcHJpdmF0ZSBmaW5pc2hlZENvdW50ID0gMDtcbiAgcHJpdmF0ZSBsYXN0Um9sbDogRGljZVJvbGxSZXN1bHQgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBsYXN0U3RhdHVzVGV4dCA9ICdUYXAgZGljZSB0byByb2xsIChuZWVkcyAxIHRvIGVudGVyKSc7XG4gIHByaXZhdGUgbGFzdFJvbGxzU3RhdHVzID0gJ1JlYWR5JztcbiAgcHJpdmF0ZSB3aW5uZXJOYW1lOiBzdHJpbmcgfCBudWxsID0gbnVsbDtcblxuICBwcml2YXRlIGFpVGltZXIgPSAwO1xuICBwcml2YXRlIGFjdGl2ZUFuaW06IEFjdGl2ZUFuaW0gfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSB0aW1lciA9IG5ldyBUSFJFRS5UaW1lcigpO1xuICBwcml2YXRlIGdhbWVwYWRXYXNQcmVzc2VkID0gZmFsc2U7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgY29uc3QgYm9hcmRDYW52YXMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYm9hcmQtY2FudmFzJykgYXMgSFRNTENhbnZhc0VsZW1lbnQ7XG4gICAgY29uc3QgZGljZUNhbnZhcyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkaWNlLWNhbnZhcycpIGFzIEhUTUxDYW52YXNFbGVtZW50O1xuXG4gICAgdGhpcy5hdWRpbyA9IG5ldyBBdWRpb01hbmFnZXIoKTtcbiAgICB0aGlzLmJvYXJkU2NlbmUgPSBuZXcgQm9hcmRTY2VuZShib2FyZENhbnZhcyk7XG4gICAgdGhpcy5kaWNlVHJheSA9IG5ldyBEaWNlVHJheTNEKGRpY2VDYW52YXMpO1xuXG4gICAgdGhpcy5odWQgPSBuZXcgSHVkQ29udHJvbGxlcihcbiAgICAgIHtcbiAgICAgICAgb25TdGFydEdhbWU6IChjb25maWdzKSA9PiB7XG4gICAgICAgICAgdGhpcy5hdWRpby51bmxvY2soKTtcbiAgICAgICAgICB0aGlzLnN0YXJ0TmV3TWF0Y2goY29uZmlncyk7XG4gICAgICAgIH0sXG4gICAgICAgIG9uUm9sbFJlcXVlc3RlZDogKCkgPT4ge1xuICAgICAgICAgIHRoaXMuYXVkaW8udW5sb2NrKCk7XG4gICAgICAgICAgdGhpcy50cnlIdW1hblJvbGwoKTtcbiAgICAgICAgfSxcbiAgICAgICAgb25SZXNldFZpZXc6ICgpID0+IHRoaXMuYm9hcmRTY2VuZS5yZXNldFZpZXcoKSxcbiAgICAgICAgb25Ub2dnbGVBdWRpbzogKCkgPT4ge1xuICAgICAgICAgIHRoaXMuYXVkaW8udW5sb2NrKCk7XG4gICAgICAgICAgcmV0dXJuIHRoaXMuYXVkaW8udG9nZ2xlTXV0ZSgpO1xuICAgICAgICB9LFxuICAgICAgICBvbkNvbnRpbnVlUGxheWluZzogKCkgPT4ge1xuICAgICAgICAgIHRoaXMuc2NyZWVuID0gJ3BsYXlpbmcnO1xuICAgICAgICAgIHRoaXMuYm9hcmRTY2VuZS5jbGVhclZpY3RvcnlQYXJ0aWNsZXMoKTtcbiAgICAgICAgICB0aGlzLmFkdmFuY2VUb05leHRBY3RpdmVQbGF5ZXIoKTtcbiAgICAgICAgfSxcbiAgICAgICAgb25PcGVuTmV3R2FtZTogKCkgPT4ge1xuICAgICAgICAgIHRoaXMuYm9hcmRTY2VuZS5jbGVhclZpY3RvcnlQYXJ0aWNsZXMoKTtcbiAgICAgICAgfSxcbiAgICAgICAgb25VaUNsaWNrOiAoKSA9PiB7XG4gICAgICAgICAgdGhpcy5hdWRpby51bmxvY2soKTtcbiAgICAgICAgICB0aGlzLmF1ZGlvLnBsYXkoJ3VpX2NsaWNrJywgMC41NSk7XG4gICAgICAgIH0sXG4gICAgICB9LFxuICAgICAgdGhpcy5hdWRpby5pc011dGVkKClcbiAgICApO1xuXG4gICAgdGhpcy5iaW5kR2xvYmFsSW5wdXRzKCk7XG4gICAgdGhpcy5yZWdpc3RlcldpbmRvd0hhbmRsZSgpO1xuICAgIHZvaWQgdGhpcy5pbml0QXNzZXRzKCk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGluaXRBc3NldHMoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgYXdhaXQgUHJvbWlzZS5hbGwoW3RoaXMuYm9hcmRTY2VuZS5jb2lucy5sb2FkTW9kZWwoKSwgdGhpcy5kaWNlVHJheS5sb2FkTW9kZWxzKCldKTtcbiAgICAvLyBQb3B1bGF0ZSBwcmV2aWV3IGNvaW5zIG9uIHRoZSBsaXZlIDNEIGJvYXJkIGJlaGluZCB0aGUgdGl0bGUgbW9kYWxcbiAgICBjb25zdCBkZWZhdWx0Q29uZmlnczogUGxheWVyQ29uZmlnW10gPSBbXG4gICAgICB7IGlkOiAncmVkJywgbmFtZTogJ1JlZCcsIGlzQUk6IGZhbHNlLCBwYWxldHRlOiBQTEFZRVJfUEFMRVRURVNbMF0gfSxcbiAgICAgIHsgaWQ6ICdibHVlJywgbmFtZTogJ0JsdWUnLCBpc0FJOiB0cnVlLCBwYWxldHRlOiBQTEFZRVJfUEFMRVRURVNbMV0gfSxcbiAgICBdO1xuICAgIHRoaXMuc2V0dXBQbGF5ZXJzKGRlZmF1bHRDb25maWdzKTtcbiAgICB0aGlzLnN5bmNIdWQoKTtcbiAgICB0aGlzLnN5bmNXaW5kb3dTdGF0ZSgpO1xuXG4gICAgdGhpcy50aW1lci5yZXNldCgpO1xuICAgIHJlcXVlc3RBbmltYXRpb25GcmFtZSh0aGlzLmxvb3ApO1xuICB9XG5cbiAgcHJpdmF0ZSBiaW5kR2xvYmFsSW5wdXRzKCk6IHZvaWQge1xuICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdyZXNpemUnLCAoKSA9PiB7XG4gICAgICB0aGlzLmJvYXJkU2NlbmUucmVzaXplKCk7XG4gICAgICB0aGlzLmRpY2VUcmF5LnJlc2l6ZSgpO1xuICAgIH0pO1xuXG4gICAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCAoZSkgPT4ge1xuICAgICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycpIHJldHVybjtcbiAgICAgIGlmIChlLmNvZGUgPT09ICdTcGFjZScgfHwgZS5jb2RlID09PSAnRW50ZXInKSB7XG4gICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgdGhpcy5hdWRpby51bmxvY2soKTtcbiAgICAgICAgdGhpcy50cnlIdW1hblJvbGwoKTtcbiAgICAgIH0gZWxzZSBpZiAoZS5jb2RlID09PSAnS2V5UicpIHtcbiAgICAgICAgdGhpcy5ib2FyZFNjZW5lLnJlc2V0VmlldygpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgLy8gVW5sb2NrIGF1ZGlvIG9uIGFueSBmaXJzdCBwb2ludGVyIGdlc3R1cmVcbiAgICBjb25zdCB1bmxvY2tPbmNlID0gKCkgPT4ge1xuICAgICAgdGhpcy5hdWRpby51bmxvY2soKTtcbiAgICAgIHdpbmRvdy5yZW1vdmVFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsIHVubG9ja09uY2UpO1xuICAgIH07XG4gICAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJkb3duJywgdW5sb2NrT25jZSwgeyBwYXNzaXZlOiB0cnVlIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBzZXR1cFBsYXllcnMoY29uZmlnczogUGxheWVyQ29uZmlnW10pOiB2b2lkIHtcbiAgICB0aGlzLnBsYXllcnMgPSBjb25maWdzLm1hcCgoY29uZmlnLCBpbmRleCkgPT4gKHtcbiAgICAgIGluZGV4LFxuICAgICAgY29uZmlnLFxuICAgICAgc3F1YXJlOiAwLFxuICAgICAgZmluaXNoZWRSYW5rOiBudWxsLFxuICAgICAgdHVyblN0YXJ0U3F1YXJlOiAwLFxuICAgICAgcm9sbGVkT25lSW5FbmRnYW1lOiBmYWxzZSxcbiAgICAgIHJvbGxzVGhpc1R1cm46IFtdLFxuICAgIH0pKTtcbiAgICB0aGlzLmN1cnJlbnRQbGF5ZXJJZHggPSAwO1xuICAgIHRoaXMuZmluaXNoZWRDb3VudCA9IDA7XG4gICAgdGhpcy53aW5uZXJOYW1lID0gbnVsbDtcbiAgICB0aGlzLmxhc3RSb2xsID0gbnVsbDtcbiAgICB0aGlzLmFjdGl2ZUFuaW0gPSBudWxsO1xuICAgIHRoaXMuYm9hcmRTY2VuZS5jb2lucy5yZWJ1aWxkRm9yUGxheWVycyh0aGlzLnBsYXllcnMpO1xuICAgIHRoaXMuYm9hcmRTY2VuZS5jb2lucy5zZXRBY3RpdmVQbGF5ZXIoMCk7XG4gIH1cblxuICBwcml2YXRlIHN0YXJ0TmV3TWF0Y2goY29uZmlnczogUGxheWVyQ29uZmlnW10pOiB2b2lkIHtcbiAgICB0aGlzLmJvYXJkU2NlbmUuY2xlYXJWaWN0b3J5UGFydGljbGVzKCk7XG4gICAgdGhpcy5zZXR1cFBsYXllcnMoY29uZmlncyk7XG4gICAgdGhpcy5zY3JlZW4gPSAncGxheWluZyc7XG4gICAgdGhpcy5waGFzZSA9ICdpZGxlJztcbiAgICB0aGlzLmxhc3RTdGF0dXNUZXh0ID0gJ1RhcCBkaWNlIHRvIHJvbGwgKG5lZWRzIDEgdG8gZW50ZXIpJztcbiAgICB0aGlzLmxhc3RSb2xsc1N0YXR1cyA9ICdZb3VyIHR1cm4nO1xuICAgIHRoaXMuYXVkaW8ucGxheSgndHVybl9jaGltZScsIDAuNjUpO1xuICAgIHRoaXMuaHVkLnNob3dCYW5uZXIoYCR7dGhpcy5wbGF5ZXJzWzBdLmNvbmZpZy5uYW1lfSdzIHR1cm4gXHUyMDE0IHJvbGwgYSAxIHRvIGVudGVyIWApO1xuICAgIHRoaXMuc3luY0h1ZCgpO1xuICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG4gICAgdGhpcy5zY2hlZHVsZUFJSWZOZWVkZWQoKTtcbiAgfVxuXG4gIHByaXZhdGUgdHJ5SHVtYW5Sb2xsKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnIHx8IHRoaXMucGhhc2UgIT09ICdpZGxlJykgcmV0dXJuO1xuICAgIGNvbnN0IHAgPSB0aGlzLnBsYXllcnNbdGhpcy5jdXJyZW50UGxheWVySWR4XTtcbiAgICBpZiAoIXAgfHwgcC5jb25maWcuaXNBSSkgcmV0dXJuO1xuICAgIHRoaXMudHJpZ2dlclJvbGwoKTtcbiAgfVxuXG4gIHB1YmxpYyB0cmlnZ2VyUm9sbChmb3JjZWREMT86IDAgfCAxIHwgMiB8IDMsIGZvcmNlZEQyPzogMCB8IDEgfCAyIHwgMyk6IHZvaWQge1xuICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnKSByZXR1cm47XG4gICAgaWYgKHRoaXMucGhhc2UgIT09ICdpZGxlJyAmJiB0aGlzLnBoYXNlICE9PSAnYWlfdGhpbmtpbmcnKSByZXR1cm47XG4gICAgY29uc3QgcGxheWVyID0gdGhpcy5wbGF5ZXJzW3RoaXMuY3VycmVudFBsYXllcklkeF07XG4gICAgaWYgKCFwbGF5ZXIgfHwgcGxheWVyLmZpbmlzaGVkUmFuayAhPT0gbnVsbCkgcmV0dXJuO1xuXG4gICAgdGhpcy5waGFzZSA9ICdyb2xsaW5nJztcbiAgICBjb25zdCByb2xsID0gY29tcHV0ZURoYXlha2F0dGFpUm9sbChmb3JjZWREMSwgZm9yY2VkRDIpO1xuICAgIHRoaXMubGFzdFJvbGwgPSByb2xsO1xuICAgIHRoaXMubGFzdFJvbGxzU3RhdHVzID0gJ1JvbGxpbmcuLi4nO1xuICAgIHRoaXMubGFzdFN0YXR1c1RleHQgPSBgJHtwbGF5ZXIuY29uZmlnLm5hbWV9IHRocm93cyB0aGUgYnJhc3MgZGhheWFrYXR0YWkuLi5gO1xuICAgIHZpYnJhdGVMaWdodCgxOCk7XG4gICAgdGhpcy5hdWRpby5wbGF5KCdkaWNlX3JvbGwnLCAwLjg1LCAwLjk0ICsgTWF0aC5yYW5kb20oKSAqIDAuMTIpO1xuICAgIHRoaXMuc3luY0h1ZCgpO1xuICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG5cbiAgICB0aGlzLmRpY2VUcmF5LnN0YXJ0Um9sbChyb2xsLmRpZTEsIHJvbGwuZGllMiwgKCkgPT4ge1xuICAgICAgdGhpcy5vbkRpY2VTZXR0bGVkKHBsYXllciwgcm9sbCk7XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIG9uRGljZVNldHRsZWQocGxheWVyOiBQbGF5ZXJTdGF0ZSwgcm9sbDogRGljZVJvbGxSZXN1bHQpOiB2b2lkIHtcbiAgICBjb25zdCByZXMgPSByZXNvbHZlUm9sbChwbGF5ZXIsIHJvbGwpO1xuXG4gICAgcGxheWVyLnJvbGxzVGhpc1R1cm4ucHVzaCh7XG4gICAgICB2YWx1ZTogcm9sbC50b3RhbCxcbiAgICAgIHVzZWQ6IHJlcy51c2VkUm9sbCxcbiAgICAgIGJvbnVzOiByZXMuZ3JhbnRCb251c1JvbGwsXG4gICAgfSk7XG5cbiAgICB0aGlzLmxhc3RTdGF0dXNUZXh0ID0gcmVzLm1lc3NhZ2U7XG4gICAgdGhpcy5sYXN0Um9sbHNTdGF0dXMgPSByZXMuZ3JhbnRCb251c1JvbGwgPyAnUm9sbCBhZ2FpbiEnIDogJ01vdmluZy4uLic7XG4gICAgdGhpcy5zeW5jSHVkKCk7XG5cbiAgICAvLyBVcGRhdGUgZW5kZ2FtZSBmbGFnOiBvbmNlIHBsYXllciByZWFjaGVzIDEyMiBvciByb2xscyBhIDEgb24gMTIyKywgbmV4dCByb2xsIG11c3QgYmUgMVxuICAgIGlmIChyZXMubGFuZGVkU3F1YXJlID49IDEyMiAmJiAocmVzLnVzZWRSb2xsIHx8IHJlcy5sYW5kZWRTcXVhcmUgPT09IDEyMikpIHtcbiAgICAgIHBsYXllci5yb2xsZWRPbmVJbkVuZGdhbWUgPSB0cnVlO1xuICAgIH1cblxuICAgIC8vIDEuIE92ZXJzaG90IDEyMiAtPiB3YXN0ZSByb3VuZCAmIHJldHVybiB0byB0dXJuU3RhcnRTcXVhcmVcbiAgICBpZiAocmVzLndhc3RlZE92ZXJzaG9vdCkge1xuICAgICAgdGhpcy5odWQuc2hvd0Jhbm5lcihgJHtwbGF5ZXIuY29uZmlnLm5hbWV9IG92ZXJzaG90IDEyMiBcdTIwMTQgcm91bmQgd2FzdGVkIWAsICdzbmFrZScsIDI2MDApO1xuICAgICAgaWYgKHBsYXllci5zcXVhcmUgIT09IHJlcy5maW5hbFNxdWFyZSkge1xuICAgICAgICB0aGlzLnN0YXJ0UmV0dXJuQW5pbWF0aW9uKHBsYXllciwgcGxheWVyLnNxdWFyZSwgcmVzLmZpbmFsU3F1YXJlLCAoKSA9PiB7XG4gICAgICAgICAgcGxheWVyLnNxdWFyZSA9IHJlcy5maW5hbFNxdWFyZTtcbiAgICAgICAgICB0aGlzLmJvYXJkU2NlbmUuY29pbnMubGF5b3V0QWxsUmVzdGluZyh0aGlzLnBsYXllcnMpO1xuICAgICAgICAgIHRoaXMuZmluaXNoVHVybihmYWxzZSk7XG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5maW5pc2hUdXJuKGZhbHNlKTtcbiAgICAgIH1cbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyAyLiBVbnVzZWQgcm9sbCAoZS5nLiBuZWVkcyAxIHRvIGVudGVyIG9yIG5vbi0xIG9uIDEyMi4uMTMxKVxuICAgIGlmICghcmVzLnVzZWRSb2xsKSB7XG4gICAgICB0aGlzLmZpbmlzaFR1cm4ocmVzLmdyYW50Qm9udXNSb2xsKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyAzLiBIb3Agc3F1YXJlLWJ5LXNxdWFyZSBmcm9tIGZyb21TcXVhcmUgLT4gbGFuZGVkU3F1YXJlXG4gICAgY29uc3QgcGF0aDogbnVtYmVyW10gPSBbXTtcbiAgICBpZiAocmVzLmVudGVyZWRCb2FyZCkge1xuICAgICAgcGF0aC5wdXNoKDEpO1xuICAgIH0gZWxzZSB7XG4gICAgICBmb3IgKGxldCBzcSA9IHJlcy5mcm9tU3F1YXJlICsgMTsgc3EgPD0gcmVzLmxhbmRlZFNxdWFyZTsgc3ErKykge1xuICAgICAgICBwYXRoLnB1c2goc3EpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHRoaXMuc3RhcnRIb3BBbmltYXRpb24ocGxheWVyLCByZXMuZnJvbVNxdWFyZSwgcGF0aCwgKCkgPT4ge1xuICAgICAgcGxheWVyLnNxdWFyZSA9IHJlcy5sYW5kZWRTcXVhcmU7XG4gICAgICB0aGlzLmJvYXJkU2NlbmUuY29pbnMubGF5b3V0QWxsUmVzdGluZyh0aGlzLnBsYXllcnMpO1xuICAgICAgdGhpcy5hZnRlckxhbmRpbmcocGxheWVyLCByZXMpO1xuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBhZnRlckxhbmRpbmcocGxheWVyOiBQbGF5ZXJTdGF0ZSwgcmVzOiBNb3ZlUmVzb2x1dGlvbik6IHZvaWQge1xuICAgIGlmIChyZXMubGFkZGVyKSB7XG4gICAgICBjb25zdCBsYWRkZXIgPSByZXMubGFkZGVyO1xuICAgICAgdGhpcy5odWQuc2hvd0Jhbm5lcihgXHVEODNFXHVERTlDICR7cGxheWVyLmNvbmZpZy5uYW1lfSBjbGltYnMgTGFkZGVyICR7bGFkZGVyLmZvb3R9IFx1MjE5MiAke2xhZGRlci50b3B9IWAsICdsYWRkZXInLCAyODAwKTtcbiAgICAgIHRoaXMuc3RhcnRMYWRkZXJBbmltYXRpb24ocGxheWVyLCBsYWRkZXIuZm9vdCwgbGFkZGVyLnRvcCwgKCkgPT4ge1xuICAgICAgICBwbGF5ZXIuc3F1YXJlID0gbGFkZGVyLnRvcDtcbiAgICAgICAgdGhpcy5ib2FyZFNjZW5lLmNvaW5zLmxheW91dEFsbFJlc3RpbmcodGhpcy5wbGF5ZXJzKTtcbiAgICAgICAgdGhpcy5hdWRpby5wbGF5KCdsYWRkZXJfY29tcGxldGUnLCAwLjg1KTtcbiAgICAgICAgdGhpcy5maW5pc2hUdXJuKHJlcy5ncmFudEJvbnVzUm9sbCk7XG4gICAgICB9KTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAocmVzLnNuYWtlKSB7XG4gICAgICBjb25zdCBzbmFrZSA9IHJlcy5zbmFrZTtcbiAgICAgIHRoaXMuaHVkLnNob3dCYW5uZXIoYFx1RDgzRFx1REMwRCAke3BsYXllci5jb25maWcubmFtZX0gc3dhbGxvd2VkIGJ5IFNuYWtlICR7c25ha2UuaGVhZH0gXHUyMTkyICR7c25ha2UudGFpbH0hYCwgJ3NuYWtlJywgMzIwMCk7XG4gICAgICB0aGlzLnN0YXJ0U25ha2VTd2FsbG93QW5pbWF0aW9uKHBsYXllciwgc25ha2UuaGVhZCwgc25ha2UudGFpbCwgKCkgPT4ge1xuICAgICAgICBwbGF5ZXIuc3F1YXJlID0gc25ha2UudGFpbDtcbiAgICAgICAgdGhpcy5ib2FyZFNjZW5lLmNvaW5zLmxheW91dEFsbFJlc3RpbmcodGhpcy5wbGF5ZXJzKTtcbiAgICAgICAgdGhpcy5maW5pc2hUdXJuKHJlcy5ncmFudEJvbnVzUm9sbCk7XG4gICAgICB9KTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAocmVzLmZpbmlzaGVkTm93KSB7XG4gICAgICB0aGlzLmZpbmlzaGVkQ291bnQrKztcbiAgICAgIHBsYXllci5maW5pc2hlZFJhbmsgPSB0aGlzLmZpbmlzaGVkQ291bnQ7XG4gICAgICBpZiAoIXRoaXMud2lubmVyTmFtZSkge1xuICAgICAgICB0aGlzLndpbm5lck5hbWUgPSBwbGF5ZXIuY29uZmlnLm5hbWU7XG4gICAgICB9XG4gICAgICB0aGlzLmF1ZGlvLnBsYXkoJ3dpbl9mYW5mYXJlJywgMC45KTtcbiAgICAgIHRoaXMuYm9hcmRTY2VuZS50cmlnZ2VyVmljdG9yeVBhcnRpY2xlcygpO1xuICAgICAgdGhpcy5odWQuc2hvd0Jhbm5lcihgXHVEODNDXHVERkM2ICR7cGxheWVyLmNvbmZpZy5uYW1lfSByZWFjaGVkIDEzMiBcdTIwMTQgUEFSQU1BUEFESEFNIWAsICdsYWRkZXInLCA0MDAwKTtcbiAgICAgIHRoaXMucGhhc2UgPSAndmljdG9yeSc7XG4gICAgICB0aGlzLnNjcmVlbiA9ICdnYW1lb3Zlcic7XG4gICAgICBjb25zdCByZW1haW5pbmdBY3RpdmUgPSB0aGlzLnBsYXllcnMuZmlsdGVyKChwKSA9PiBwLmZpbmlzaGVkUmFuayA9PT0gbnVsbCkubGVuZ3RoO1xuICAgICAgdGhpcy5odWQuc2hvd1ZpY3RvcnlNb2RhbChwbGF5ZXIuY29uZmlnLm5hbWUsIHBsYXllci5maW5pc2hlZFJhbmssIHJlbWFpbmluZ0FjdGl2ZSA+PSAyKTtcbiAgICAgIHRoaXMuc3luY0h1ZCgpO1xuICAgICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLmZpbmlzaFR1cm4ocmVzLmdyYW50Qm9udXNSb2xsKTtcbiAgfVxuXG4gIHByaXZhdGUgZmluaXNoVHVybihncmFudEJvbnVzUm9sbDogYm9vbGVhbik6IHZvaWQge1xuICAgIGlmIChncmFudEJvbnVzUm9sbCkge1xuICAgICAgdGhpcy5waGFzZSA9ICdpZGxlJztcbiAgICAgIHRoaXMubGFzdFJvbGxzU3RhdHVzID0gJ0JvbnVzIHJvbGwhJztcbiAgICAgIHRoaXMuYXVkaW8ucGxheSgndHVybl9jaGltZScsIDAuNTIsIDEuMTgpO1xuICAgICAgdGhpcy5zeW5jSHVkKCk7XG4gICAgICB0aGlzLnN5bmNXaW5kb3dTdGF0ZSgpO1xuICAgICAgdGhpcy5zY2hlZHVsZUFJSWZOZWVkZWQoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5hZHZhbmNlVG9OZXh0QWN0aXZlUGxheWVyKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhZHZhbmNlVG9OZXh0QWN0aXZlUGxheWVyKCk6IHZvaWQge1xuICAgIGNvbnN0IG4gPSB0aGlzLnBsYXllcnMubGVuZ3RoO1xuICAgIGxldCBuZXh0SWR4ID0gdGhpcy5jdXJyZW50UGxheWVySWR4O1xuICAgIGZvciAobGV0IHN0ZXAgPSAxOyBzdGVwIDw9IG47IHN0ZXArKykge1xuICAgICAgY29uc3QgY2FuZCA9ICh0aGlzLmN1cnJlbnRQbGF5ZXJJZHggKyBzdGVwKSAlIG47XG4gICAgICBpZiAodGhpcy5wbGF5ZXJzW2NhbmRdLmZpbmlzaGVkUmFuayA9PT0gbnVsbCkge1xuICAgICAgICBuZXh0SWR4ID0gY2FuZDtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgfVxuXG4gICAgdGhpcy5jdXJyZW50UGxheWVySWR4ID0gbmV4dElkeDtcbiAgICBjb25zdCBuZXh0UGxheWVyID0gdGhpcy5wbGF5ZXJzW25leHRJZHhdO1xuICAgIG5leHRQbGF5ZXIudHVyblN0YXJ0U3F1YXJlID0gbmV4dFBsYXllci5zcXVhcmU7XG4gICAgbmV4dFBsYXllci5yb2xsZWRPbmVJbkVuZGdhbWUgPSBmYWxzZTtcbiAgICBuZXh0UGxheWVyLnJvbGxzVGhpc1R1cm4gPSBbXTtcblxuICAgIHRoaXMuYm9hcmRTY2VuZS5jb2lucy5zZXRBY3RpdmVQbGF5ZXIobmV4dElkeCk7XG4gICAgdGhpcy5waGFzZSA9ICdpZGxlJztcbiAgICB0aGlzLmxhc3RSb2xsc1N0YXR1cyA9ICdSZWFkeSc7XG4gICAgdGhpcy5sYXN0U3RhdHVzVGV4dCA9XG4gICAgICBuZXh0UGxheWVyLnNxdWFyZSA9PT0gMFxuICAgICAgICA/ICdUYXAgZGljZSB0byByb2xsIChuZWVkcyAxIHRvIGVudGVyKSdcbiAgICAgICAgOiBuZXh0UGxheWVyLnNxdWFyZSA+PSAxMjJcbiAgICAgICAgPyAnVG9wIHJvdyBcdTIwMTQgcm9sbCAxcyB0byBhc2NlbmQhJ1xuICAgICAgICA6IGBTcXVhcmUgJHtuZXh0UGxheWVyLnNxdWFyZX0gXHUyMDE0IHRhcCBkaWNlIHRvIHJvbGxgO1xuXG4gICAgdGhpcy5hdWRpby5wbGF5KCd0dXJuX2NoaW1lJywgMC40NSwgMC45Nik7XG4gICAgdGhpcy5zeW5jSHVkKCk7XG4gICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgICB0aGlzLnNjaGVkdWxlQUlJZk5lZWRlZCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBzY2hlZHVsZUFJSWZOZWVkZWQoKTogdm9pZCB7XG4gICAgY29uc3QgcCA9IHRoaXMucGxheWVyc1t0aGlzLmN1cnJlbnRQbGF5ZXJJZHhdO1xuICAgIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3BsYXlpbmcnICYmIHRoaXMucGhhc2UgPT09ICdpZGxlJyAmJiBwICYmIHAuY29uZmlnLmlzQUkgJiYgcC5maW5pc2hlZFJhbmsgPT09IG51bGwpIHtcbiAgICAgIHRoaXMucGhhc2UgPSAnYWlfdGhpbmtpbmcnO1xuICAgICAgdGhpcy5haVRpbWVyID0gMC42ODtcbiAgICAgIHRoaXMuc3luY0h1ZCgpO1xuICAgICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgICB9XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PSAzRCBBTklNQVRJT05TID09PT09PT09PT09PT09PT09PT09XG5cbiAgcHJpdmF0ZSBzdGFydEhvcEFuaW1hdGlvbihcbiAgICBwbGF5ZXI6IFBsYXllclN0YXRlLFxuICAgIHN0YXJ0U3F1YXJlOiBudW1iZXIsXG4gICAgcGF0aFNxdWFyZXM6IG51bWJlcltdLFxuICAgIG9uQ29tcGxldGU6ICgpID0+IHZvaWRcbiAgKTogdm9pZCB7XG4gICAgdGhpcy5waGFzZSA9ICdtb3ZpbmcnO1xuICAgIHRoaXMuYWN0aXZlQW5pbSA9IHtcbiAgICAgIGtpbmQ6ICdob3AnLFxuICAgICAgcGxheWVySW5kZXg6IHBsYXllci5pbmRleCxcbiAgICAgIGVsYXBzZWQ6IDAsXG4gICAgICBkdXJhdGlvbjogMC4yNCxcbiAgICAgIGZyb21TcXVhcmU6IHN0YXJ0U3F1YXJlLFxuICAgICAgcGF0aFNxdWFyZXMsXG4gICAgICBzdGVwSW5kZXg6IDAsXG4gICAgICBvbkNvbXBsZXRlLFxuICAgIH07XG4gICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhcnRMYWRkZXJBbmltYXRpb24oXG4gICAgcGxheWVyOiBQbGF5ZXJTdGF0ZSxcbiAgICBmb290OiBudW1iZXIsXG4gICAgX3RvcDogbnVtYmVyLFxuICAgIG9uQ29tcGxldGU6ICgpID0+IHZvaWRcbiAgKTogdm9pZCB7XG4gICAgdGhpcy5waGFzZSA9ICdjbGltYmluZyc7XG4gICAgY29uc3QgbGFkZGVyID0gdGhpcy5ib2FyZFNjZW5lLmxhZGRlcnMuZ2V0TGFkZGVyQnlGb290KGZvb3QpO1xuICAgIGNvbnN0IHJ1bmdzID0gbGFkZGVyID8gbGFkZGVyLnJ1bmdDb3VudCA6IDY7XG4gICAgdGhpcy5hY3RpdmVBbmltID0ge1xuICAgICAga2luZDogJ2xhZGRlcicsXG4gICAgICBwbGF5ZXJJbmRleDogcGxheWVyLmluZGV4LFxuICAgICAgZWxhcHNlZDogMCxcbiAgICAgIGR1cmF0aW9uOiBNYXRoLm1heCgwLjk1LCBNYXRoLm1pbigxLjg1LCBydW5ncyAqIDAuMTYpKSxcbiAgICAgIGxhZGRlckZvb3Q6IGZvb3QsXG4gICAgICBsYXN0UnVuZ1NvdW5kOiAtMSxcbiAgICAgIG9uQ29tcGxldGUsXG4gICAgfTtcbiAgICB0aGlzLnN5bmNXaW5kb3dTdGF0ZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGFydFNuYWtlU3dhbGxvd0FuaW1hdGlvbihcbiAgICBwbGF5ZXI6IFBsYXllclN0YXRlLFxuICAgIGhlYWQ6IG51bWJlcixcbiAgICB0YWlsOiBudW1iZXIsXG4gICAgb25Db21wbGV0ZTogKCkgPT4gdm9pZFxuICApOiB2b2lkIHtcbiAgICB0aGlzLnBoYXNlID0gJ3N3YWxsb3dpbmcnO1xuICAgIHRoaXMuYXVkaW8ucGxheSgnc25ha2VfaGlzcycsIDAuODUpO1xuICAgIHZpYnJhdGVMaWdodCgzNSk7XG4gICAgdGhpcy5hY3RpdmVBbmltID0ge1xuICAgICAga2luZDogJ3NuYWtlJyxcbiAgICAgIHBsYXllckluZGV4OiBwbGF5ZXIuaW5kZXgsXG4gICAgICBlbGFwc2VkOiAwLFxuICAgICAgZHVyYXRpb246IDIuMzUsIC8vIFN0YWdlIDE6IGd1bHAgKDAuLjAuNTVzKSwgU3RhZ2UgMjogYnVsZ2UgdHJhdmVscyBib2R5ICgwLjU1Li4yLjA1cyksIFN0YWdlIDM6IGVtZXJnZSBhdCB0YWlsICgyLjA1Li4yLjM1cylcbiAgICAgIHNuYWtlSGVhZDogaGVhZCxcbiAgICAgIHNuYWtlVGFpbDogdGFpbCxcbiAgICAgIHN3YWxsb3dTb3VuZFBsYXllZDogZmFsc2UsXG4gICAgICBvbkNvbXBsZXRlLFxuICAgIH07XG4gICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhcnRSZXR1cm5BbmltYXRpb24oXG4gICAgcGxheWVyOiBQbGF5ZXJTdGF0ZSxcbiAgICBmcm9tU3E6IG51bWJlcixcbiAgICB0b1NxOiBudW1iZXIsXG4gICAgb25Db21wbGV0ZTogKCkgPT4gdm9pZFxuICApOiB2b2lkIHtcbiAgICB0aGlzLnBoYXNlID0gJ3JldHVybmluZyc7XG4gICAgdGhpcy5hY3RpdmVBbmltID0ge1xuICAgICAga2luZDogJ3JldHVybicsXG4gICAgICBwbGF5ZXJJbmRleDogcGxheWVyLmluZGV4LFxuICAgICAgZWxhcHNlZDogMCxcbiAgICAgIGR1cmF0aW9uOiAwLjcyLFxuICAgICAgZnJvbVNxdWFyZTogZnJvbVNxLFxuICAgICAgdG9TcXVhcmU6IHRvU3EsXG4gICAgICBvbkNvbXBsZXRlLFxuICAgIH07XG4gICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgfVxuXG4gIHByaXZhdGUgc3RlcFNpbXVsYXRpb24oZHQ6IG51bWJlcik6IHZvaWQge1xuICAgIC8vIFBvbGwgaGFyZHdhcmUgZ2FtZXBhZCBBL0Nyb3NzIGJ1dHRvbiB0byByb2xsXG4gICAgdGhpcy5wb2xsR2FtZXBhZCgpO1xuXG4gICAgaWYgKHRoaXMucGhhc2UgPT09ICdhaV90aGlua2luZycpIHtcbiAgICAgIHRoaXMuYWlUaW1lciAtPSBkdDtcbiAgICAgIGlmICh0aGlzLmFpVGltZXIgPD0gMCkge1xuICAgICAgICB0aGlzLnRyaWdnZXJSb2xsKCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuYWN0aXZlQW5pbSkge1xuICAgICAgY29uc3QgYSA9IHRoaXMuYWN0aXZlQW5pbTtcbiAgICAgIGNvbnN0IGNvaW4gPSB0aGlzLmJvYXJkU2NlbmUuY29pbnMuZ2V0Q29pbihhLnBsYXllckluZGV4KTtcbiAgICAgIGEuZWxhcHNlZCArPSBkdDtcblxuICAgICAgaWYgKGEua2luZCA9PT0gJ2hvcCcgJiYgYS5wYXRoU3F1YXJlcyAmJiBjb2luKSB7XG4gICAgICAgIGNvbnN0IHN0ZXBJZHggPSBhLnN0ZXBJbmRleCA/PyAwO1xuICAgICAgICBjb25zdCBmcm9tU3EgPSBzdGVwSWR4ID09PSAwID8gKGEuZnJvbVNxdWFyZSA/PyAwKSA6IGEucGF0aFNxdWFyZXNbc3RlcElkeCAtIDFdO1xuICAgICAgICBjb25zdCB0b1NxID0gYS5wYXRoU3F1YXJlc1tzdGVwSWR4XTtcbiAgICAgICAgY29uc3QgdCA9IE1hdGgubWluKDEsIGEuZWxhcHNlZCAvIGEuZHVyYXRpb24pO1xuXG4gICAgICAgIGNvbnN0IHBvcyA9IHRoaXMuYm9hcmRTY2VuZS5jb2lucy5nZXRTcXVhcmVIb3BQb3MoZnJvbVNxLCB0b1NxLCB0LCB0aGlzLnBsYXllcnMsIGEucGxheWVySW5kZXgpO1xuICAgICAgICBjb2luLnJvb3QucG9zaXRpb24uY29weShwb3MpO1xuXG4gICAgICAgIGlmICh0ID49IDEpIHtcbiAgICAgICAgICB0aGlzLmF1ZGlvLnBsYXkoJ2NvaW5faG9wJywgMC42NSwgMC45NiArIHN0ZXBJZHggKiAwLjA0KTtcbiAgICAgICAgICBpZiAoc3RlcElkeCArIDEgPCBhLnBhdGhTcXVhcmVzLmxlbmd0aCkge1xuICAgICAgICAgICAgYS5zdGVwSW5kZXggPSBzdGVwSWR4ICsgMTtcbiAgICAgICAgICAgIGEuZWxhcHNlZCA9IDA7XG4gICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIHRoaXMuYWN0aXZlQW5pbSA9IG51bGw7XG4gICAgICAgICAgICBhLm9uQ29tcGxldGUoKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSBpZiAoYS5raW5kID09PSAnbGFkZGVyJyAmJiBhLmxhZGRlckZvb3QgIT09IHVuZGVmaW5lZCAmJiBjb2luKSB7XG4gICAgICAgIGNvbnN0IHQgPSBNYXRoLm1pbigxLCBhLmVsYXBzZWQgLyBhLmR1cmF0aW9uKTtcbiAgICAgICAgY29uc3QgcG9zID0gdGhpcy5ib2FyZFNjZW5lLmxhZGRlcnMuZ2V0Q2xpbWJQb2ludChhLmxhZGRlckZvb3QsIHQpO1xuICAgICAgICBjb2luLnJvb3QucG9zaXRpb24uY29weShwb3MpO1xuXG4gICAgICAgIGNvbnN0IGxhZGRlciA9IHRoaXMuYm9hcmRTY2VuZS5sYWRkZXJzLmdldExhZGRlckJ5Rm9vdChhLmxhZGRlckZvb3QpO1xuICAgICAgICBjb25zdCBydW5ncyA9IGxhZGRlciA/IGxhZGRlci5ydW5nQ291bnQgOiA2O1xuICAgICAgICBjb25zdCBydW5nSWR4ID0gTWF0aC5mbG9vcih0ICogcnVuZ3MpO1xuICAgICAgICBpZiAocnVuZ0lkeCAhPT0gYS5sYXN0UnVuZ1NvdW5kICYmIHJ1bmdJZHggPCBydW5ncykge1xuICAgICAgICAgIGEubGFzdFJ1bmdTb3VuZCA9IHJ1bmdJZHg7XG4gICAgICAgICAgdGhpcy5hdWRpby5wbGF5KCdsYWRkZXJfc3RlcCcsIDAuNjIsIDAuOTIgKyAocnVuZ0lkeCAvIE1hdGgubWF4KDEsIHJ1bmdzKSkgKiAwLjM1KTtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmICh0ID49IDEpIHtcbiAgICAgICAgICB0aGlzLmFjdGl2ZUFuaW0gPSBudWxsO1xuICAgICAgICAgIGEub25Db21wbGV0ZSgpO1xuICAgICAgICB9XG4gICAgICB9IGVsc2UgaWYgKGEua2luZCA9PT0gJ3NuYWtlJyAmJiBhLnNuYWtlSGVhZCAhPT0gdW5kZWZpbmVkICYmIGNvaW4pIHtcbiAgICAgICAgY29uc3QgdG90YWxUID0gTWF0aC5taW4oMSwgYS5lbGFwc2VkIC8gYS5kdXJhdGlvbik7XG4gICAgICAgIGNvbnN0IGhlYWRQb3MgPSB0aGlzLmJvYXJkU2NlbmUuc25ha2VzLmdldFNwaW5lUG9pbnQoYS5zbmFrZUhlYWQsIDApO1xuICAgICAgICBjb25zdCB0YWlsUG9zID0gdGhpcy5ib2FyZFNjZW5lLnNuYWtlcy5nZXRTcGluZVBvaW50KGEuc25ha2VIZWFkLCAxKTtcblxuICAgICAgICBpZiAodG90YWxUIDwgMC4yNCkge1xuICAgICAgICAgIC8vIFN0YWdlIDE6IFNlcnBlbnQgb3BlbnMgamF3cyB3aWRlOyBjb2luIGlzIHB1bGxlZCB1cCBpbnRvIHRoZSBtb3V0aCBhbmQgc2hyaW5rcyBpbnNpZGUhXG4gICAgICAgICAgY29uc3QgdSA9IHRvdGFsVCAvIDAuMjQ7XG4gICAgICAgICAgY29uc3QgamF3T3BlbiA9IE1hdGguc2luKHUgKiBNYXRoLlBJICogMC44NSk7XG4gICAgICAgICAgdGhpcy5ib2FyZFNjZW5lLnNuYWtlcy5zZXRTd2FsbG93U3RhdGUoYS5zbmFrZUhlYWQsIDAuMCwgdSAqIDAuNDUsIGphd09wZW4pO1xuXG4gICAgICAgICAgY29pbi5yb290LnZpc2libGUgPSB0cnVlO1xuICAgICAgICAgIGNvaW4ucm9vdC5wb3NpdGlvbi5sZXJwKGhlYWRQb3MsIE1hdGgubWluKDEsIHUgKiAxLjQpKTtcbiAgICAgICAgICBjb25zdCBzaHJpbmsgPSBNYXRoLm1heCgwLjA4LCAxIC0gdSAqIDAuOTIpO1xuICAgICAgICAgIGNvaW4ubW9kZWwuc2NhbGUuc2V0U2NhbGFyKGNvaW4uYmFzZVNjYWxlICogc2hyaW5rKTtcbiAgICAgICAgfSBlbHNlIGlmICh0b3RhbFQgPCAwLjg4KSB7XG4gICAgICAgICAgLy8gU3RhZ2UgMjogQ29pbiBpcyBlbmd1bGZlZCBpbnNpZGUgdGhlIHNuYWtlIFx1MjAxNCB2aXNpYmxlIG11c2N1bGFyIGJ1bGdlIHNsaWRlcyBmcm9tIGhlYWQgdG8gdGFpbCFcbiAgICAgICAgICBpZiAoIWEuc3dhbGxvd1NvdW5kUGxheWVkKSB7XG4gICAgICAgICAgICBhLnN3YWxsb3dTb3VuZFBsYXllZCA9IHRydWU7XG4gICAgICAgICAgICB0aGlzLmF1ZGlvLnBsYXkoJ3NuYWtlX3N3YWxsb3cnLCAwLjg4KTtcbiAgICAgICAgICB9XG4gICAgICAgICAgY29pbi5yb290LnZpc2libGUgPSBmYWxzZTtcbiAgICAgICAgICBjb25zdCB1ID0gKHRvdGFsVCAtIDAuMjQpIC8gKDAuODggLSAwLjI0KTtcbiAgICAgICAgICAvLyBFYXNlIHNsaWdodGx5IHNvIHRoZSBndWxwIGFjY2VsZXJhdGVzIHRoZW4gc2xvd3MgbmVhciB0YWlsXG4gICAgICAgICAgY29uc3QgYnVsZ2VUID0gdSAqIHUgKiAoMyAtIDIgKiB1KTtcbiAgICAgICAgICBjb25zdCBqYXdDbG9zZSA9IE1hdGgubWF4KDAsIDEgLSB1ICogNS4wKTtcbiAgICAgICAgICB0aGlzLmJvYXJkU2NlbmUuc25ha2VzLnNldFN3YWxsb3dTdGF0ZShhLnNuYWtlSGVhZCwgYnVsZ2VULCAxLjAsIGphd0Nsb3NlKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAvLyBTdGFnZSAzOiBDb2luIHBvcHMgYmFjayBvdXQgYXQgdGhlIHNuYWtlJ3MgdGFpbCFcbiAgICAgICAgICBjb25zdCB1ID0gKHRvdGFsVCAtIDAuODgpIC8gMC4xMjtcbiAgICAgICAgICB0aGlzLmJvYXJkU2NlbmUuc25ha2VzLnNldFN3YWxsb3dTdGF0ZShhLnNuYWtlSGVhZCwgMS4wLCBNYXRoLm1heCgwLCAxIC0gdSksIDApO1xuICAgICAgICAgIGNvaW4ucm9vdC52aXNpYmxlID0gdHJ1ZTtcbiAgICAgICAgICBjb2luLnJvb3QucG9zaXRpb24uY29weSh0YWlsUG9zKTtcbiAgICAgICAgICBjb2luLnJvb3QucG9zaXRpb24ueSArPSBNYXRoLnNpbih1ICogTWF0aC5QSSkgKiAwLjM1O1xuICAgICAgICAgIGNvaW4ubW9kZWwuc2NhbGUuc2V0U2NhbGFyKGNvaW4uYmFzZVNjYWxlICogKDAuMjUgKyAwLjc1ICogdSkpO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKHRvdGFsVCA+PSAxKSB7XG4gICAgICAgICAgdGhpcy5ib2FyZFNjZW5lLnNuYWtlcy5zZXRTd2FsbG93U3RhdGUoYS5zbmFrZUhlYWQsIC0xLCAwLCAwKTtcbiAgICAgICAgICBjb2luLnJvb3QudmlzaWJsZSA9IHRydWU7XG4gICAgICAgICAgY29pbi5tb2RlbC5zY2FsZS5zZXRTY2FsYXIoY29pbi5iYXNlU2NhbGUpO1xuICAgICAgICAgIHRoaXMuYWN0aXZlQW5pbSA9IG51bGw7XG4gICAgICAgICAgYS5vbkNvbXBsZXRlKCk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSBpZiAoYS5raW5kID09PSAncmV0dXJuJyAmJiBjb2luKSB7XG4gICAgICAgIGNvbnN0IHQgPSBNYXRoLm1pbigxLCBhLmVsYXBzZWQgLyBhLmR1cmF0aW9uKTtcbiAgICAgICAgY29uc3QgcG9zID0gdGhpcy5ib2FyZFNjZW5lLmNvaW5zLmdldFNxdWFyZUhvcFBvcyhcbiAgICAgICAgICBhLmZyb21TcXVhcmUgPz8gMSxcbiAgICAgICAgICBhLnRvU3F1YXJlID8/IDEsXG4gICAgICAgICAgdCxcbiAgICAgICAgICB0aGlzLnBsYXllcnMsXG4gICAgICAgICAgYS5wbGF5ZXJJbmRleFxuICAgICAgICApO1xuICAgICAgICBjb2luLnJvb3QucG9zaXRpb24uY29weShwb3MpO1xuICAgICAgICBpZiAodCA+PSAxKSB7XG4gICAgICAgICAgdGhpcy5hY3RpdmVBbmltID0gbnVsbDtcbiAgICAgICAgICBhLm9uQ29tcGxldGUoKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgcG9sbEdhbWVwYWQoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycgfHwgIW5hdmlnYXRvci5nZXRHYW1lcGFkcykgcmV0dXJuO1xuICAgIGNvbnN0IHBhZHMgPSBuYXZpZ2F0b3IuZ2V0R2FtZXBhZHMoKTtcbiAgICBsZXQgcHJlc3NlZCA9IGZhbHNlO1xuICAgIGZvciAoY29uc3QgcGFkIG9mIHBhZHMpIHtcbiAgICAgIGlmIChwYWQgJiYgcGFkLmJ1dHRvbnNbMF0/LnByZXNzZWQpIHtcbiAgICAgICAgcHJlc3NlZCA9IHRydWU7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAocHJlc3NlZCAmJiAhdGhpcy5nYW1lcGFkV2FzUHJlc3NlZCkge1xuICAgICAgdGhpcy5hdWRpby51bmxvY2soKTtcbiAgICAgIHRoaXMudHJ5SHVtYW5Sb2xsKCk7XG4gICAgfVxuICAgIHRoaXMuZ2FtZXBhZFdhc1ByZXNzZWQgPSBwcmVzc2VkO1xuICB9XG5cbiAgcHJpdmF0ZSBzeW5jSHVkKCk6IHZvaWQge1xuICAgIGNvbnN0IGFjdGl2ZSA9IHRoaXMucGxheWVyc1t0aGlzLmN1cnJlbnRQbGF5ZXJJZHhdO1xuICAgIGNvbnN0IGNhbkh1bWFuUm9sbCA9XG4gICAgICB0aGlzLnNjcmVlbiA9PT0gJ3BsYXlpbmcnICYmXG4gICAgICB0aGlzLnBoYXNlID09PSAnaWRsZScgJiZcbiAgICAgICEhYWN0aXZlICYmXG4gICAgICAhYWN0aXZlLmNvbmZpZy5pc0FJICYmXG4gICAgICBhY3RpdmUuZmluaXNoZWRSYW5rID09PSBudWxsO1xuXG4gICAgdGhpcy5odWQucmVuZGVySHVkKFxuICAgICAgdGhpcy5wbGF5ZXJzLFxuICAgICAgdGhpcy5jdXJyZW50UGxheWVySWR4LFxuICAgICAgY2FuSHVtYW5Sb2xsLFxuICAgICAgdGhpcy5sYXN0U3RhdHVzVGV4dCxcbiAgICAgIHRoaXMubGFzdFJvbGwgPyB0aGlzLmxhc3RSb2xsLnRvdGFsIDogbnVsbCxcbiAgICAgIHRoaXMubGFzdFJvbGxzU3RhdHVzXG4gICAgKTtcbiAgfVxuXG4gIHByaXZhdGUgc3luY1dpbmRvd1N0YXRlKCk6IHZvaWQge1xuICAgIGlmICghd2luZG93LmdhbWUpIHJldHVybjtcbiAgICBjb25zdCBwMCA9IHRoaXMucGxheWVyc1swXTtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZSA9IHtcbiAgICAgIHNjcmVlbjogdGhpcy5zY3JlZW4sXG4gICAgICBwaGFzZTogdGhpcy5waGFzZSxcbiAgICAgIHNjb3JlOiBwMCA/IHAwLnNxdWFyZSA6IDAsXG4gICAgICBsaXZlczogMSxcbiAgICAgIGN1cnJlbnRQbGF5ZXI6IHRoaXMuY3VycmVudFBsYXllcklkeCxcbiAgICAgIHBsYXllcnM6IHRoaXMucGxheWVycy5tYXAoKHApID0+ICh7XG4gICAgICAgIG5hbWU6IHAuY29uZmlnLm5hbWUsXG4gICAgICAgIHNxdWFyZTogcC5zcXVhcmUsXG4gICAgICAgIGlzQUk6IHAuY29uZmlnLmlzQUksXG4gICAgICAgIGZpbmlzaGVkUmFuazogcC5maW5pc2hlZFJhbmssXG4gICAgICB9KSksXG4gICAgICBsYXN0Um9sbDogdGhpcy5sYXN0Um9sbCxcbiAgICAgIHdpbm5lcjogdGhpcy53aW5uZXJOYW1lLFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHJlZ2lzdGVyV2luZG93SGFuZGxlKCk6IHZvaWQge1xuICAgIHdpbmRvdy5nYW1lID0ge1xuICAgICAgc3RhdGU6IHtcbiAgICAgICAgc2NyZWVuOiB0aGlzLnNjcmVlbixcbiAgICAgICAgcGhhc2U6IHRoaXMucGhhc2UsXG4gICAgICAgIHNjb3JlOiAwLFxuICAgICAgICBsaXZlczogMSxcbiAgICAgICAgY3VycmVudFBsYXllcjogMCxcbiAgICAgICAgcGxheWVyczogW10sXG4gICAgICAgIGxhc3RSb2xsOiBudWxsLFxuICAgICAgICB3aW5uZXI6IG51bGwsXG4gICAgICB9LFxuICAgICAgc2ltOiAoc2Vjb25kczogbnVtYmVyKSA9PiB7XG4gICAgICAgIGNvbnN0IHN0ZXBzID0gTWF0aC5tYXgoMSwgTWF0aC5yb3VuZChzZWNvbmRzIC8gKDEgLyA2MCkpKTtcbiAgICAgICAgY29uc3QgZHQgPSAxIC8gNjA7XG4gICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc3RlcHM7IGkrKykge1xuICAgICAgICAgIHRoaXMuc3RlcFNpbXVsYXRpb24oZHQpO1xuICAgICAgICAgIHRoaXMuZGljZVRyYXkudXBkYXRlKGR0KTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLnN5bmNIdWQoKTtcbiAgICAgICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgICAgIH0sXG4gICAgICBwYXVzZTogKCkgPT4ge1xuICAgICAgICB0aGlzLnBhdXNlZCA9IHRydWU7XG4gICAgICB9LFxuICAgICAgcmVzdW1lOiAoKSA9PiB7XG4gICAgICAgIHRoaXMucGF1c2VkID0gZmFsc2U7XG4gICAgICB9LFxuICAgICAgcm9sbERpY2U6IChkMT86IDAgfCAxIHwgMiB8IDMsIGQyPzogMCB8IDEgfCAyIHwgMykgPT4ge1xuICAgICAgICB0aGlzLnRyaWdnZXJSb2xsKGQxLCBkMik7XG4gICAgICB9LFxuICAgICAgdGVsZXBvcnRQbGF5ZXI6IChwbGF5ZXJJbmRleDogbnVtYmVyLCBzcXVhcmU6IG51bWJlcikgPT4ge1xuICAgICAgICBjb25zdCBwID0gdGhpcy5wbGF5ZXJzW3BsYXllckluZGV4XTtcbiAgICAgICAgaWYgKCFwKSByZXR1cm47XG4gICAgICAgIHAuc3F1YXJlID0gTWF0aC5tYXgoMCwgTWF0aC5taW4oMTMyLCBzcXVhcmUpKTtcbiAgICAgICAgcC50dXJuU3RhcnRTcXVhcmUgPSBwLnNxdWFyZTtcbiAgICAgICAgdGhpcy5ib2FyZFNjZW5lLmNvaW5zLmxheW91dEFsbFJlc3RpbmcodGhpcy5wbGF5ZXJzKTtcbiAgICAgICAgdGhpcy5zeW5jSHVkKCk7XG4gICAgICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG4gICAgICB9LFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIGxvb3AgPSAodGltZTogbnVtYmVyKTogdm9pZCA9PiB7XG4gICAgcmVxdWVzdEFuaW1hdGlvbkZyYW1lKHRoaXMubG9vcCk7XG4gICAgdGhpcy50aW1lci51cGRhdGUodGltZSk7XG4gICAgY29uc3QgZHQgPSBNYXRoLm1pbih0aGlzLnRpbWVyLmdldERlbHRhKCksIDAuMDUpO1xuXG4gICAgaWYgKCF0aGlzLnBhdXNlZCkge1xuICAgICAgdGhpcy5zdGVwU2ltdWxhdGlvbihkdCk7XG4gICAgfVxuXG4gICAgdGhpcy5ib2FyZFNjZW5lLnVwZGF0ZShkdCk7XG4gICAgdGhpcy5kaWNlVHJheS51cGRhdGUoZHQpO1xuICB9O1xufVxuXG4vLyBXYWl0IGZvciBidW5kbGVkIFNwZWN0cmFsIGZvbnRzICh3aXRoIHNob3J0IGZhbGxiYWNrKSBiZWZvcmUgc3RhcnRpbmdcbmRvY3VtZW50LmZvbnRzPy5yZWFkeT8uY2F0Y2goKCkgPT4ge30pLmZpbmFsbHkoKCkgPT4ge1xuICBuZXcgUGFyYW1hcGFkaGFtR2FtZSgpO1xufSk7XG4iLCAiY29uc3QgbWVtU3RvcmUgPSBuZXcgTWFwPHN0cmluZywgc3RyaW5nPigpO1xuXG5leHBvcnQgZnVuY3Rpb24gc2FmZUxvYWRTZXR0aW5nKGtleTogc3RyaW5nLCBmYWxsYmFjazogc3RyaW5nKTogc3RyaW5nIHtcbiAgdHJ5IHtcbiAgICBjb25zdCB2YWwgPSB3aW5kb3cubG9jYWxTdG9yYWdlPy5nZXRJdGVtKGtleSk7XG4gICAgaWYgKHZhbCAhPT0gbnVsbCAmJiB2YWwgIT09IHVuZGVmaW5lZCkgcmV0dXJuIHZhbDtcbiAgfSBjYXRjaCB7XG4gICAgLy8gU2FuZGJveGVkIGlmcmFtZSBmYWxsYmFja1xuICB9XG4gIHJldHVybiBtZW1TdG9yZS5nZXQoa2V5KSA/PyBmYWxsYmFjaztcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIHNhZmVTYXZlU2V0dGluZyhrZXk6IHN0cmluZywgdmFsdWU6IHN0cmluZyk6IHZvaWQge1xuICBtZW1TdG9yZS5zZXQoa2V5LCB2YWx1ZSk7XG4gIHRyeSB7XG4gICAgd2luZG93LmxvY2FsU3RvcmFnZT8uc2V0SXRlbShrZXksIHZhbHVlKTtcbiAgfSBjYXRjaCB7XG4gICAgLy8gSWdub3JlIFNlY3VyaXR5RXJyb3IgaW4gc2FuZGJveGVkIGlmcmFtZXNcbiAgfVxuICB0cnkge1xuICAgIHdpbmRvdy5waWxsb3dmb3J0Py5zdG9yYWdlPy5zZXRJdGVtPy4oa2V5LCB2YWx1ZSk7XG4gIH0gY2F0Y2gge1xuICAgIC8vIElnbm9yZSBwbGF0Zm9ybSBzdG9yYWdlIGVycm9yc1xuICB9XG59XG5cbmV4cG9ydCBmdW5jdGlvbiB2aWJyYXRlTGlnaHQobXMgPSAxNSk6IHZvaWQge1xuICB0cnkge1xuICAgIG5hdmlnYXRvci52aWJyYXRlPy4obXMpO1xuICB9IGNhdGNoIHtcbiAgICAvLyBJZ25vcmUgdW5zdXBwb3J0ZWQgZGV2aWNlc1xuICB9XG59XG4iLCAiaW1wb3J0IHsgc2FmZUxvYWRTZXR0aW5nLCBzYWZlU2F2ZVNldHRpbmcgfSBmcm9tICcuL3BsYXRmb3JtJztcblxuZXhwb3J0IHR5cGUgU2Z4TmFtZSA9XG4gIHwgJ2RpY2Vfcm9sbCdcbiAgfCAnY29pbl9ob3AnXG4gIHwgJ2xhZGRlcl9zdGVwJ1xuICB8ICdsYWRkZXJfY29tcGxldGUnXG4gIHwgJ3NuYWtlX2hpc3MnXG4gIHwgJ3NuYWtlX3N3YWxsb3cnXG4gIHwgJ3dpbl9mYW5mYXJlJ1xuICB8ICd0dXJuX2NoaW1lJ1xuICB8ICd1aV9jbGljayc7XG5cbmNvbnN0IFNGWF9GSUxFUzogUmVjb3JkPFNmeE5hbWUsIHN0cmluZz4gPSB7XG4gIGRpY2Vfcm9sbDogJ2Fzc2V0cy9hdWRpby9kaWNlX3JvbGwud2F2JyxcbiAgY29pbl9ob3A6ICdhc3NldHMvYXVkaW8vY29pbl9ob3Aud2F2JyxcbiAgbGFkZGVyX3N0ZXA6ICdhc3NldHMvYXVkaW8vbGFkZGVyX3N0ZXAud2F2JyxcbiAgbGFkZGVyX2NvbXBsZXRlOiAnYXNzZXRzL2F1ZGlvL2xhZGRlcl9jb21wbGV0ZS53YXYnLFxuICBzbmFrZV9oaXNzOiAnYXNzZXRzL2F1ZGlvL3NuYWtlX2hpc3Mud2F2JyxcbiAgc25ha2Vfc3dhbGxvdzogJ2Fzc2V0cy9hdWRpby9zbmFrZV9zd2FsbG93LndhdicsXG4gIHdpbl9mYW5mYXJlOiAnYXNzZXRzL2F1ZGlvL3dpbl9mYW5mYXJlLndhdicsXG4gIHR1cm5fY2hpbWU6ICdhc3NldHMvYXVkaW8vdHVybl9jaGltZS53YXYnLFxuICB1aV9jbGljazogJ2Fzc2V0cy9hdWRpby91aV9jbGljay53YXYnLFxufTtcblxuZXhwb3J0IGNsYXNzIEF1ZGlvTWFuYWdlciB7XG4gIHByaXZhdGUgY3R4OiBBdWRpb0NvbnRleHQgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBidWZmZXJzID0gbmV3IE1hcDxTZnhOYW1lLCBBdWRpb0J1ZmZlcj4oKTtcbiAgcHJpdmF0ZSBiZ21FbDogSFRNTEF1ZGlvRWxlbWVudCB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIG11dGVkOiBib29sZWFuO1xuICBwcml2YXRlIHVubG9ja2VkID0gZmFsc2U7XG4gIHByaXZhdGUgbG9hZGluZ1N0YXJ0ZWQgPSBmYWxzZTtcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0aGlzLm11dGVkID0gc2FmZUxvYWRTZXR0aW5nKCdwYXJhbWFwYWRoYW1fbXV0ZWQnLCAnMCcpID09PSAnMSc7XG4gIH1cblxuICBwdWJsaWMgaXNNdXRlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5tdXRlZDtcbiAgfVxuXG4gIHB1YmxpYyB1bmxvY2soKTogdm9pZCB7XG4gICAgaWYgKHRoaXMudW5sb2NrZWQpIHtcbiAgICAgIGlmICh0aGlzLmN0eCAmJiB0aGlzLmN0eC5zdGF0ZSA9PT0gJ3N1c3BlbmRlZCcpIHtcbiAgICAgICAgdm9pZCB0aGlzLmN0eC5yZXN1bWUoKTtcbiAgICAgIH1cbiAgICAgIGlmICghdGhpcy5tdXRlZCAmJiB0aGlzLmJnbUVsICYmIHRoaXMuYmdtRWwucGF1c2VkKSB7XG4gICAgICAgIHZvaWQgdGhpcy5iZ21FbC5wbGF5KCkuY2F0Y2goKCkgPT4ge30pO1xuICAgICAgfVxuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMudW5sb2NrZWQgPSB0cnVlO1xuICAgIGNvbnN0IEF1ZGlvQ3R4ID0gd2luZG93LkF1ZGlvQ29udGV4dCB8fCAod2luZG93IGFzIHVua25vd24gYXMgeyB3ZWJraXRBdWRpb0NvbnRleHQ6IHR5cGVvZiBBdWRpb0NvbnRleHQgfSkud2Via2l0QXVkaW9Db250ZXh0O1xuICAgIGlmIChBdWRpb0N0eCkge1xuICAgICAgdGhpcy5jdHggPSBuZXcgQXVkaW9DdHgoKTtcbiAgICAgIGlmICh0aGlzLmN0eC5zdGF0ZSA9PT0gJ3N1c3BlbmRlZCcpIHtcbiAgICAgICAgdm9pZCB0aGlzLmN0eC5yZXN1bWUoKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoIXRoaXMubG9hZGluZ1N0YXJ0ZWQpIHtcbiAgICAgIHRoaXMubG9hZGluZ1N0YXJ0ZWQgPSB0cnVlO1xuICAgICAgdm9pZCB0aGlzLnByZWxvYWRBbGxTZngoKTtcbiAgICB9XG5cbiAgICAvLyBMb29waW5nIHRyYWRpdGlvbmFsIEluZGlhbiBhbWJpZW50IGJhY2tncm91bmQgbXVzaWNcbiAgICBpZiAoIXRoaXMuYmdtRWwpIHtcbiAgICAgIHRoaXMuYmdtRWwgPSBuZXcgQXVkaW8oJ2Fzc2V0cy9hdWRpby90ZW1wbGVfYmdtLm1wMycpO1xuICAgICAgdGhpcy5iZ21FbC5sb29wID0gdHJ1ZTtcbiAgICAgIHRoaXMuYmdtRWwudm9sdW1lID0gMC4yNDtcbiAgICB9XG4gICAgaWYgKCF0aGlzLm11dGVkKSB7XG4gICAgICB2b2lkIHRoaXMuYmdtRWwucGxheSgpLmNhdGNoKCgpID0+IHt9KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHByZWxvYWRBbGxTZngoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgaWYgKCF0aGlzLmN0eCkgcmV0dXJuO1xuICAgIGNvbnN0IGVudHJpZXMgPSBPYmplY3QuZW50cmllcyhTRlhfRklMRVMpIGFzIFtTZnhOYW1lLCBzdHJpbmddW107XG4gICAgYXdhaXQgUHJvbWlzZS5hbGwoXG4gICAgICBlbnRyaWVzLm1hcChhc3luYyAoW25hbWUsIHVybF0pID0+IHtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICBjb25zdCByZXMgPSBhd2FpdCBmZXRjaCh1cmwpO1xuICAgICAgICAgIGlmICghcmVzLm9rKSByZXR1cm47XG4gICAgICAgICAgY29uc3QgYXJyID0gYXdhaXQgcmVzLmFycmF5QnVmZmVyKCk7XG4gICAgICAgICAgaWYgKCF0aGlzLmN0eCkgcmV0dXJuO1xuICAgICAgICAgIGNvbnN0IGRlY29kZWQgPSBhd2FpdCB0aGlzLmN0eC5kZWNvZGVBdWRpb0RhdGEoYXJyKTtcbiAgICAgICAgICB0aGlzLmJ1ZmZlcnMuc2V0KG5hbWUsIGRlY29kZWQpO1xuICAgICAgICB9IGNhdGNoIHtcbiAgICAgICAgICAvLyBJZ25vcmUgaW5kaXZpZHVhbCBhdWRpbyBkZWNvZGUgZmFpbHVyZVxuICAgICAgICB9XG4gICAgICB9KVxuICAgICk7XG4gIH1cblxuICBwdWJsaWMgdG9nZ2xlTXV0ZSgpOiBib29sZWFuIHtcbiAgICB0aGlzLm11dGVkID0gIXRoaXMubXV0ZWQ7XG4gICAgc2FmZVNhdmVTZXR0aW5nKCdwYXJhbWFwYWRoYW1fbXV0ZWQnLCB0aGlzLm11dGVkID8gJzEnIDogJzAnKTtcbiAgICBpZiAodGhpcy5iZ21FbCkge1xuICAgICAgaWYgKHRoaXMubXV0ZWQpIHtcbiAgICAgICAgdGhpcy5iZ21FbC5wYXVzZSgpO1xuICAgICAgfSBlbHNlIGlmICh0aGlzLnVubG9ja2VkKSB7XG4gICAgICAgIHZvaWQgdGhpcy5iZ21FbC5wbGF5KCkuY2F0Y2goKCkgPT4ge30pO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gdGhpcy5tdXRlZDtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5KG5hbWU6IFNmeE5hbWUsIHZvbHVtZSA9IDAuNzgsIHBsYXliYWNrUmF0ZSA9IDEuMCk6IHZvaWQge1xuICAgIGlmICh0aGlzLm11dGVkIHx8ICF0aGlzLnVubG9ja2VkIHx8ICF0aGlzLmN0eCkgcmV0dXJuO1xuICAgIGlmICh0aGlzLmN0eC5zdGF0ZSA9PT0gJ3N1c3BlbmRlZCcpIHtcbiAgICAgIHZvaWQgdGhpcy5jdHgucmVzdW1lKCk7XG4gICAgfVxuICAgIGNvbnN0IGJ1ZiA9IHRoaXMuYnVmZmVycy5nZXQobmFtZSk7XG4gICAgaWYgKCFidWYpIHJldHVybjtcbiAgICB0cnkge1xuICAgICAgY29uc3Qgc3JjID0gdGhpcy5jdHguY3JlYXRlQnVmZmVyU291cmNlKCk7XG4gICAgICBzcmMuYnVmZmVyID0gYnVmO1xuICAgICAgc3JjLnBsYXliYWNrUmF0ZS52YWx1ZSA9IHBsYXliYWNrUmF0ZTtcbiAgICAgIGNvbnN0IGdhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgICBnYWluLmdhaW4udmFsdWUgPSB2b2x1bWU7XG4gICAgICBzcmMuY29ubmVjdChnYWluKTtcbiAgICAgIGdhaW4uY29ubmVjdCh0aGlzLmN0eC5kZXN0aW5hdGlvbik7XG4gICAgICBzcmMuc3RhcnQoMCk7XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBJZ25vcmUgcGxheWJhY2sgcmFjZSBjb25kaXRpb25zXG4gICAgfVxuICB9XG59XG4iLCAiaW1wb3J0ICogYXMgVEhSRUUgZnJvbSAndGhyZWUnO1xuaW1wb3J0IHsgTGFkZGVyRGVmLCBQbGF5ZXJQYWxldHRlLCBTbmFrZURlZiB9IGZyb20gJy4vdHlwZXMnO1xuXG4vLyBFeGFjdCBib2FyZCB0ZXh0dXJlIGRpbWVuc2lvbnM6IDExNjIgeCAxMzUzIHB4XG5leHBvcnQgY29uc3QgQk9BUkRfSU1HX1cgPSAxMTYyO1xuZXhwb3J0IGNvbnN0IEJPQVJEX0lNR19IID0gMTM1MztcblxuLy8gV29ybGQgZGltZW5zaW9ucyBvZiB0aGUgYm9hcmQgYXJ0d29yayBwbGFuZSAoaGVpZ2h0ID0gMTQuMCB1bml0cywgd2lkdGggcHJvcG9ydGlvbmFsKVxuZXhwb3J0IGNvbnN0IEJPQVJEX1dPUkxEX0ggPSAxNC4wO1xuZXhwb3J0IGNvbnN0IEJPQVJEX1dPUkxEX1cgPSBCT0FSRF9XT1JMRF9IICogKEJPQVJEX0lNR19XIC8gQk9BUkRfSU1HX0gpOyAvLyB+MTIuMDI0IHVuaXRzXG5leHBvcnQgY29uc3QgQk9BUkRfU1VSRkFDRV9ZID0gMC4yNDsgLy8gVG9wIHN1cmZhY2UgaGVpZ2h0IG9mIHRoZSB3b29kZW4gYm9hcmRcblxuLy8gUGl4ZWwtZXhhY3QgZ3JpZCBsaW5lIGNvb3JkaW5hdGVzIG1lYXN1cmVkIGZyb20gYXNzZXRzL3RleHR1cmVzL2JvYXJkLnBuZ1xuLy8gMTIgdmVydGljYWwgbGluZXMgLT4gMTEgY29sdW1ucyAoMC4uMTAgbGVmdCB0byByaWdodClcbmNvbnN0IFhfTElORVMgPSBbMTguMCwgMTE5LjUsIDIyMS41LCAzMjMuNSwgNDIzLjUsIDUyNS4wLCA2MzAuMCwgNzMzLjAsIDgzNC41LCA5MzguNSwgMTA0Mi41LCAxMTQ0LjVdO1xuLy8gMTMgaG9yaXpvbnRhbCBsaW5lcyAtPiAxMiByb3dzICgwLi4xMSB0b3AgdG8gYm90dG9tKVxuY29uc3QgWV9MSU5FUyA9IFsxODkuNSwgMjY5LjAsIDM2OS41LCA0NjIuMCwgNTU4LjUsIDY1Mi4wLCA3NDQuMCwgODM0LjAsIDkyMS41LCAxMDA5LjAsIDEwOTYuMCwgMTE4NS4wLCAxMjY5LjBdO1xuXG5leHBvcnQgY29uc3QgUExBWUVSX1BBTEVUVEVTOiBQbGF5ZXJQYWxldHRlW10gPSBbXG4gIHsgaWQ6ICdyZWQnLCBuYW1lOiAnUmVkJywgaGV4OiAnI2Q5MmIzYScsIGVtaXNzaXZlSGV4OiAnIzVhMGMxNCcsIHZlbHZldEhleDogJyM3ZDE4MjQnLCBjc3NDb2xvcjogJyNkOTJiM2EnIH0sXG4gIHsgaWQ6ICdibHVlJywgbmFtZTogJ0JsdWUnLCBoZXg6ICcjMWU2NGU2JywgZW1pc3NpdmVIZXg6ICcjMGEyNDY4JywgdmVsdmV0SGV4OiAnIzBlMmQ4YScsIGNzc0NvbG9yOiAnIzI1NzBmNScgfSxcbiAgeyBpZDogJ2dyZWVuJywgbmFtZTogJ0dyZWVuJywgaGV4OiAnIzFlYTg0YycsIGVtaXNzaXZlSGV4OiAnIzBhNDQxZScsIHZlbHZldEhleDogJyMxMjVlMmUnLCBjc3NDb2xvcjogJyMyNGI1NTYnIH0sXG4gIHsgaWQ6ICdhbWJlcicsIG5hbWU6ICdBbWJlcicsIGhleDogJyNlNjkxMTgnLCBlbWlzc2l2ZUhleDogJyM1YzMzMDUnLCB2ZWx2ZXRIZXg6ICcjN2E0NTA4JywgY3NzQ29sb3I6ICcjZWI5OTIxJyB9LFxuICB7IGlkOiAnbGF2ZW5kZXInLCBuYW1lOiAnTGF2ZW5kZXInLCBoZXg6ICcjOGI0NmQ5JywgZW1pc3NpdmVIZXg6ICcjMzUxMjYzJywgdmVsdmV0SGV4OiAnIzU2MjE4YScsIGNzc0NvbG9yOiAnIzk4NTRlNicgfSxcbiAgeyBpZDogJ3BlYXJsJywgbmFtZTogJ1BlYXJsJywgaGV4OiAnI2U2ZTBkMicsIGVtaXNzaXZlSGV4OiAnIzUyNGIzZCcsIHZlbHZldEhleDogJyMyYzRmNTknLCBjc3NDb2xvcjogJyNlOGUyZDUnIH0sXG5dO1xuXG4vKipcbiAqIEV4YWN0IDEzIFNuYWtlcyAoaGVhZCAtPiB0YWlsKSBmcm9tIFBhcmFtYXBhZGhhbSBydWxlcyAocF8wMy5wbmcpXG4gKiBJbnRlcm1lZGlhdGUgdmlhU3F1YXJlcyBjdXJ2ZSBlYWNoIDNEIHNlcnBlbnQgZ3JhY2VmdWxseSBhbG9uZyB0aGUgcGFpbnRlZCBib2FyZCBhcnR3b3JrLlxuICovXG5leHBvcnQgY29uc3QgU05BS0VTOiBTbmFrZURlZltdID0gW1xuICB7IGlkOiAnc18xN182JywgaGVhZDogMTcsIHRhaWw6IDYsIGNvbG9yUHJpbWFyeTogMHgyZjdkNGQsIGNvbG9yU2Vjb25kYXJ5OiAweGQ5Yjg0YSwgYmVsbHlDb2xvcjogMHhlOGQ5OWIsIGhvb2RlZDogZmFsc2UgfSxcbiAgeyBpZDogJ3NfMjZfMycsIGhlYWQ6IDI2LCB0YWlsOiAzLCBjb2xvclByaW1hcnk6IDB4M2I3YTU3LCBjb2xvclNlY29uZGFyeTogMHhlM2MyNWIsIGJlbGx5Q29sb3I6IDB4ZWFkYzllLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMjBdIH0sXG4gIHsgaWQ6ICdzXzQzXzIxJywgaGVhZDogNDMsIHRhaWw6IDIxLCBjb2xvclByaW1hcnk6IDB4MmQ2YjRmLCBjb2xvclNlY29uZGFyeTogMHhkNGFkNDIsIGJlbGx5Q29sb3I6IDB4ZThkNjlhLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMjRdIH0sXG4gIHsgaWQ6ICdzXzQ3XzI1JywgaGVhZDogNDcsIHRhaWw6IDI1LCBjb2xvclByaW1hcnk6IDB4M2M4MjU4LCBjb2xvclNlY29uZGFyeTogMHhkZWI5NGUsIGJlbGx5Q29sb3I6IDB4ZWFkY2EyLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbNDJdIH0sXG4gIHsgaWQ6ICdzXzU1XzMzJywgaGVhZDogNTUsIHRhaWw6IDMzLCBjb2xvclByaW1hcnk6IDB4MmU2ZTQ4LCBjb2xvclNlY29uZGFyeTogMHhkOWI0NGEsIGJlbGx5Q29sb3I6IDB4ZTNkNDk0LCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMzRdIH0sXG4gIHsgaWQ6ICdzXzU5XzgnLCBoZWFkOiA1OSwgdGFpbDogOCwgY29sb3JQcmltYXJ5OiAweDhmNGUyMiwgY29sb3JTZWNvbmRhcnk6IDB4ZThiZTVhLCBiZWxseUNvbG9yOiAweGYyZGZhOCwgaG9vZGVkOiB0cnVlLCB2aWFTcXVhcmVzOiBbNTMsIDM2LCAxNF0gfSxcbiAgeyBpZDogJ3NfNzVfMTAnLCBoZWFkOiA3NSwgdGFpbDogMTAsIGNvbG9yUHJpbWFyeTogMHg5YzU1MjQsIGNvbG9yU2Vjb25kYXJ5OiAweGVkYzM1YywgYmVsbHlDb2xvcjogMHhmNWUyYWIsIGhvb2RlZDogdHJ1ZSwgdmlhU3F1YXJlczogWzU3LCAzNSwgMTNdIH0sXG4gIHsgaWQ6ICdzXzk3XzczJywgaGVhZDogOTcsIHRhaWw6IDczLCBjb2xvclByaW1hcnk6IDB4NDU3ZDQ3LCBjb2xvclNlY29uZGFyeTogMHhlMGJkNTMsIGJlbGx5Q29sb3I6IDB4ZWJkYmEyLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbODBdIH0sXG4gIHsgaWQ6ICdzXzEwNl8xJywgaGVhZDogMTA2LCB0YWlsOiAxLCBjb2xvclByaW1hcnk6IDB4YTg0ZDIyLCBjb2xvclNlY29uZGFyeTogMHhmMGMyNTQsIGJlbGx5Q29sb3I6IDB4ZjdlM2FjLCBob29kZWQ6IHRydWUsIHZpYVNxdWFyZXM6IFs5MiwgODYsIDY4LCA2NywgNDUsIDIyXSB9LFxuICB7IGlkOiAnc18xMTFfODgnLCBoZWFkOiAxMTEsIHRhaWw6IDg4LCBjb2xvclByaW1hcnk6IDB4Mzg3ODRlLCBjb2xvclNlY29uZGFyeTogMHhkZWMwNTQsIGJlbGx5Q29sb3I6IDB4ZWJkY2EwLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMTEwXSB9LFxuICB7IGlkOiAnc18xMTNfMTA5JywgaGVhZDogMTEzLCB0YWlsOiAxMDksIGNvbG9yUHJpbWFyeTogMHg1YzdjMzIsIGNvbG9yU2Vjb25kYXJ5OiAweGU1YzM1MiwgYmVsbHlDb2xvcjogMHhlZGUwYTYsIGhvb2RlZDogZmFsc2UgfSxcbiAgeyBpZDogJ3NfMTE5Xzk1JywgaGVhZDogMTE5LCB0YWlsOiA5NSwgY29sb3JQcmltYXJ5OiAweDMyN2E1MiwgY29sb3JTZWNvbmRhcnk6IDB4ZDliZTUyLCBiZWxseUNvbG9yOiAweGU4ZGE5ZSwgaG9vZGVkOiBmYWxzZSwgdmlhU3F1YXJlczogWzEwM10gfSxcbiAgeyBpZDogJ3NfMTIxXzEwMCcsIGhlYWQ6IDEyMSwgdGFpbDogMTAwLCBjb2xvclByaW1hcnk6IDB4NDI3NTQ1LCBjb2xvclNlY29uZGFyeTogMHhkOWI4NGEsIGJlbGx5Q29sb3I6IDB4ZThkNzliLCBob29kZWQ6IGZhbHNlIH0sXG5dO1xuXG4vKipcbiAqIEV4YWN0IDEwIExhZGRlcnMgKGZvb3QgLT4gdG9wKSBmcm9tIFBhcmFtYXBhZGhhbSBydWxlcyAocF8wMy5wbmcpXG4gKi9cbmV4cG9ydCBjb25zdCBMQURERVJTOiBMYWRkZXJEZWZbXSA9IFtcbiAgeyBpZDogJ2xfMTZfMjgnLCBmb290OiAxNiwgdG9wOiAyOCB9LFxuICB7IGlkOiAnbF8xOV8zOScsIGZvb3Q6IDE5LCB0b3A6IDM5IH0sXG4gIHsgaWQ6ICdsXzMwXzUwJywgZm9vdDogMzAsIHRvcDogNTAgfSxcbiAgeyBpZDogJ2xfNDFfNjEnLCBmb290OiA0MSwgdG9wOiA2MSB9LFxuICB7IGlkOiAnbF81Ml83MicsIGZvb3Q6IDUyLCB0b3A6IDcyIH0sXG4gIHsgaWQ6ICdsXzYzXzgzJywgZm9vdDogNjMsIHRvcDogODMgfSxcbiAgeyBpZDogJ2xfNjVfMTA1JywgZm9vdDogNjUsIHRvcDogMTA1IH0sXG4gIHsgaWQ6ICdsXzc0Xzk0JywgZm9vdDogNzQsIHRvcDogOTQgfSxcbiAgeyBpZDogJ2xfNzlfMTE3JywgZm9vdDogNzksIHRvcDogMTE3IH0sXG4gIHsgaWQ6ICdsXzg3XzExNScsIGZvb3Q6IDg3LCB0b3A6IDExNSB9LFxuXTtcblxuZXhwb3J0IGNvbnN0IFNOQUtFX0JZX0hFQUQgPSBuZXcgTWFwPG51bWJlciwgU25ha2VEZWY+KFNOQUtFUy5tYXAoKHMpID0+IFtzLmhlYWQsIHNdKSk7XG5leHBvcnQgY29uc3QgTEFEREVSX0JZX0ZPT1QgPSBuZXcgTWFwPG51bWJlciwgTGFkZGVyRGVmPihMQURERVJTLm1hcCgobCkgPT4gW2wuZm9vdCwgbF0pKTtcblxuLyoqXG4gKiBDb252ZXJ0IHNxdWFyZSAxLi4xMzIgdG8gaXRzIGV4YWN0IDNEIHdvcmxkIGNlbnRlciBvbiB0aGUgYm9hcmQgdG9wIHN1cmZhY2UuXG4gKiBVc2VzIHNlcnBlbnRpbmUgKGJvdXN0cm9waGVkb24pIDExeDEyIGxheW91dCBtYXRjaGluZyBib2FyZC5wbmcuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZXRTcXVhcmVXb3JsZFBvcyhzcXVhcmU6IG51bWJlciwgeU9mZnNldCA9IDApOiBUSFJFRS5WZWN0b3IzIHtcbiAgY29uc3QgY2xhbXBlZCA9IE1hdGgubWF4KDEsIE1hdGgubWluKDEzMiwgTWF0aC5yb3VuZChzcXVhcmUpKSk7XG4gIGNvbnN0IHJvd0Zyb21Cb3R0b20gPSBNYXRoLmZsb29yKChjbGFtcGVkIC0gMSkgLyAxMSk7IC8vIDAuLjExXG4gIGNvbnN0IGNvbEluUm93ID0gKGNsYW1wZWQgLSAxKSAlIDExOyAvLyAwLi4xMFxuICBjb25zdCBjb2wgPSByb3dGcm9tQm90dG9tICUgMiA9PT0gMCA/IGNvbEluUm93IDogMTAgLSBjb2xJblJvdztcbiAgY29uc3Qgcm93RnJvbVRvcCA9IDExIC0gcm93RnJvbUJvdHRvbTsgLy8gMC4uMTFcblxuICBjb25zdCBweENlbnRlciA9IChYX0xJTkVTW2NvbF0gKyBYX0xJTkVTW2NvbCArIDFdKSAqIDAuNTtcbiAgY29uc3QgcHlDZW50ZXIgPSAoWV9MSU5FU1tyb3dGcm9tVG9wXSArIFlfTElORVNbcm93RnJvbVRvcCArIDFdKSAqIDAuNTtcblxuICBjb25zdCB1ID0gcHhDZW50ZXIgLyBCT0FSRF9JTUdfVzsgLy8gMCAobGVmdCkgLT4gMSAocmlnaHQpXG4gIGNvbnN0IHYgPSBweUNlbnRlciAvIEJPQVJEX0lNR19IOyAvLyAwICh0b3ApIC0+IDEgKGJvdHRvbSlcblxuICBjb25zdCB3b3JsZFggPSAodSAtIDAuNSkgKiBCT0FSRF9XT1JMRF9XO1xuICBjb25zdCB3b3JsZFogPSAodiAtIDAuNSkgKiBCT0FSRF9XT1JMRF9IO1xuXG4gIHJldHVybiBuZXcgVEhSRUUuVmVjdG9yMyh3b3JsZFgsIEJPQVJEX1NVUkZBQ0VfWSArIHlPZmZzZXQsIHdvcmxkWik7XG59XG5cbi8qKlxuICogV2FpdGluZyBwb3NpdGlvbiBvZmYgdGhlIGJvdHRvbS1sZWZ0IGVkZ2Ugb2YgdGhlIGJvYXJkIGZvciBjb2lucyBub3QgeWV0IGVudGVyZWQgKHNxdWFyZSA9PT0gMCkuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZXRXYWl0aW5nV29ybGRQb3MocGxheWVySW5kZXg6IG51bWJlciwgdG90YWxQbGF5ZXJzOiBudW1iZXIpOiBUSFJFRS5WZWN0b3IzIHtcbiAgY29uc3Qgc3ByZWFkID0gTWF0aC5taW4odG90YWxQbGF5ZXJzLCA2KTtcbiAgY29uc3Qgc3BhY2luZyA9IDAuODI7XG4gIGNvbnN0IHN0YXJ0WCA9IC0oKHNwcmVhZCAtIDEpICogc3BhY2luZykgKiAwLjUgLSAxLjY7XG4gIGNvbnN0IHggPSBzdGFydFggKyBwbGF5ZXJJbmRleCAqIHNwYWNpbmc7XG4gIGNvbnN0IHogPSBCT0FSRF9XT1JMRF9IICogMC41ICsgMC43MjtcbiAgcmV0dXJuIG5ldyBUSFJFRS5WZWN0b3IzKHgsIEJPQVJEX1NVUkZBQ0VfWSAtIDAuMTQsIHopO1xufVxuXG4vKipcbiAqIE5lYXQgY2lyY3VsYXIgb2Zmc2V0IHdoZW4gbXVsdGlwbGUgY29pbnMgc2hhcmUgdGhlIHNhbWUgc3F1YXJlLlxuICovXG5leHBvcnQgZnVuY3Rpb24gZ2V0TXVsdGlDb2luT2Zmc2V0KHNsb3RJbmRleDogbnVtYmVyLCBzbG90Q291bnQ6IG51bWJlcik6IFRIUkVFLlZlY3RvcjMge1xuICBpZiAoc2xvdENvdW50IDw9IDEpIHJldHVybiBuZXcgVEhSRUUuVmVjdG9yMygwLCAwLCAwKTtcbiAgY29uc3QgcmFkaXVzID0gc2xvdENvdW50ID09PSAyID8gMC4yMSA6IHNsb3RDb3VudCA8PSA0ID8gMC4yNSA6IDAuMjg7XG4gIGNvbnN0IGFuZ2xlID0gKHNsb3RJbmRleCAvIHNsb3RDb3VudCkgKiBNYXRoLlBJICogMiArIE1hdGguUEkgKiAwLjI1O1xuICByZXR1cm4gbmV3IFRIUkVFLlZlY3RvcjMoTWF0aC5jb3MoYW5nbGUpICogcmFkaXVzLCAwLCBNYXRoLnNpbihhbmdsZSkgKiByYWRpdXMpO1xufVxuIiwgImltcG9ydCB7IExBRERFUl9CWV9GT09ULCBTTkFLRV9CWV9IRUFEIH0gZnJvbSAnLi9ib2FyZERhdGEnO1xuaW1wb3J0IHsgRGljZVJvbGxSZXN1bHQsIE1vdmVSZXNvbHV0aW9uLCBQbGF5ZXJTdGF0ZSB9IGZyb20gJy4vdHlwZXMnO1xuXG5jb25zdCBCT05VU19UT1RBTFMgPSBuZXcgU2V0KFsxLCA1LCA2LCAxMl0pO1xuXG5leHBvcnQgZnVuY3Rpb24gY29tcHV0ZURoYXlha2F0dGFpUm9sbChcbiAgZDE/OiAwIHwgMSB8IDIgfCAzLFxuICBkMj86IDAgfCAxIHwgMiB8IDNcbik6IERpY2VSb2xsUmVzdWx0IHtcbiAgY29uc3QgZGllMSA9IChkMSAhPT0gdW5kZWZpbmVkID8gZDEgOiBNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiA0KSkgYXMgMCB8IDEgfCAyIHwgMztcbiAgY29uc3QgZGllMiA9IChkMiAhPT0gdW5kZWZpbmVkID8gZDIgOiBNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiA0KSkgYXMgMCB8IDEgfCAyIHwgMztcbiAgY29uc3QgcmF3ID0gZGllMSArIGRpZTI7XG4gIGNvbnN0IHRvdGFsID0gcmF3ID09PSAwID8gMTIgOiByYXc7XG4gIHJldHVybiB7XG4gICAgZGllMSxcbiAgICBkaWUyLFxuICAgIHRvdGFsLFxuICAgIGlzQm9udXM6IEJPTlVTX1RPVEFMUy5oYXModG90YWwpLFxuICB9O1xufVxuXG4vKipcbiAqIFJlc29sdmUgb25lIGRoYXlha2F0dGFpIHJvbGwgZm9yIHRoZSBhY3RpdmUgcGxheWVyIGFjY29yZGluZyB0byB0cmFkaXRpb25hbCBQYXJhbWFwYWRoYW0gcnVsZXM6XG4gKiAtIEVudHJ5IG9uIDE6IGNvaW4gZW50ZXJzIHNxdWFyZSAxOyBlYXJsaWVyIG5vbi0xIHJvbGxzIGFyZSB1bnVzZWQgKDUsNiwxMiBzdGlsbCByb2xsIGFnYWluKS5cbiAqIC0gTXVzdCBsYW5kIG9uIDEyMiBleGFjdGx5OiBvdmVyc2hvb3RpbmcgMTIyIHdhc3RlcyB0aGUgZW50aXJlIHJvdW5kIGFuZCByZXR1cm5zIHRvIHR1cm5TdGFydFNxdWFyZS5cbiAqIC0gMTIyLi4xMzI6IG9ubHkgMXMgYWR2YW5jZSAoMSBzcXVhcmUgZWFjaCkuIDUsNiwxMiBnaXZlIGFub3RoZXIgcm9sbCB3aXRob3V0IG1vdmluZyB1bmxlc3NcbiAqICAgdGhlIHBsYXllciBhbHJlYWR5IHJvbGxlZCBhIDEgKG9yIHJlYWNoZWQgMTIyKSB0aGlzIHR1cm4sIGluIHdoaWNoIGNhc2UgYW55dGhpbmcgb3RoZXIgdGhhbiAxIGVuZHMgdGhlIHR1cm4uXG4gKiAtIFJlYWNoaW5nIDEzMiB3aW5zL2ZpbmlzaGVzIGltbWVkaWF0ZWx5LlxuICovXG5leHBvcnQgZnVuY3Rpb24gcmVzb2x2ZVJvbGwocGxheWVyOiBQbGF5ZXJTdGF0ZSwgcm9sbDogRGljZVJvbGxSZXN1bHQpOiBNb3ZlUmVzb2x1dGlvbiB7XG4gIGNvbnN0IGZyb21TcXVhcmUgPSBwbGF5ZXIuc3F1YXJlO1xuXG4gIC8vIENhc2UgMTogQ29pbiBoYXMgbm90IGVudGVyZWQgdGhlIGJvYXJkIHlldCAoc3F1YXJlID09PSAwKVxuICBpZiAoZnJvbVNxdWFyZSA9PT0gMCkge1xuICAgIGlmIChyb2xsLnRvdGFsID09PSAxKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICByb2xsLFxuICAgICAgICBlbnRlcmVkQm9hcmQ6IHRydWUsXG4gICAgICAgIGZyb21TcXVhcmU6IDAsXG4gICAgICAgIGxhbmRlZFNxdWFyZTogMSxcbiAgICAgICAgZmluYWxTcXVhcmU6IDEsXG4gICAgICAgIHdhc3RlZE92ZXJzaG9vdDogZmFsc2UsXG4gICAgICAgIHNuYWtlOiBudWxsLFxuICAgICAgICBsYWRkZXI6IG51bGwsXG4gICAgICAgIGdyYW50Qm9udXNSb2xsOiB0cnVlLFxuICAgICAgICB1c2VkUm9sbDogdHJ1ZSxcbiAgICAgICAgZmluaXNoZWROb3c6IGZhbHNlLFxuICAgICAgICBtZXNzYWdlOiBgJHtwbGF5ZXIuY29uZmlnLm5hbWV9IHJvbGxlZCAxIFx1MjAxNCBlbnRlcmVkIFNxdWFyZSAxISBSb2xsIGFnYWluIWAsXG4gICAgICB9O1xuICAgIH1cblxuICAgIGNvbnN0IG1zZyA9IHJvbGwuaXNCb251c1xuICAgICAgPyBgJHtwbGF5ZXIuY29uZmlnLm5hbWV9IHJvbGxlZCAke3JvbGwudG90YWx9IFx1MjAxNCBuZWVkcyAxIHRvIGVudGVyLiBSb2xsIGFnYWluIWBcbiAgICAgIDogYCR7cGxheWVyLmNvbmZpZy5uYW1lfSByb2xsZWQgJHtyb2xsLnRvdGFsfSBcdTIwMTQgbmVlZHMgMSB0byBlbnRlci5gO1xuICAgIHJldHVybiB7XG4gICAgICByb2xsLFxuICAgICAgZW50ZXJlZEJvYXJkOiBmYWxzZSxcbiAgICAgIGZyb21TcXVhcmU6IDAsXG4gICAgICBsYW5kZWRTcXVhcmU6IDAsXG4gICAgICBmaW5hbFNxdWFyZTogMCxcbiAgICAgIHdhc3RlZE92ZXJzaG9vdDogZmFsc2UsXG4gICAgICBzbmFrZTogbnVsbCxcbiAgICAgIGxhZGRlcjogbnVsbCxcbiAgICAgIGdyYW50Qm9udXNSb2xsOiByb2xsLmlzQm9udXMsXG4gICAgICB1c2VkUm9sbDogZmFsc2UsXG4gICAgICBmaW5pc2hlZE5vdzogZmFsc2UsXG4gICAgICBtZXNzYWdlOiBtc2csXG4gICAgfTtcbiAgfVxuXG4gIC8vIENhc2UgMjogU2FjcmVkIEZpbmFsIFJvdyAoMTIyLi4xMzEpIFx1MjAxNCBvbmx5IDFzIGNvdW50IVxuICBpZiAoZnJvbVNxdWFyZSA+PSAxMjIpIHtcbiAgICBpZiAocm9sbC50b3RhbCA9PT0gMSkge1xuICAgICAgY29uc3QgbmV4dFNxID0gZnJvbVNxdWFyZSArIDE7XG4gICAgICBjb25zdCBmaW5pc2hlZE5vdyA9IG5leHRTcSA+PSAxMzI7XG4gICAgICByZXR1cm4ge1xuICAgICAgICByb2xsLFxuICAgICAgICBlbnRlcmVkQm9hcmQ6IGZhbHNlLFxuICAgICAgICBmcm9tU3F1YXJlLFxuICAgICAgICBsYW5kZWRTcXVhcmU6IG5leHRTcSxcbiAgICAgICAgZmluYWxTcXVhcmU6IG5leHRTcSxcbiAgICAgICAgd2FzdGVkT3ZlcnNob290OiBmYWxzZSxcbiAgICAgICAgc25ha2U6IG51bGwsXG4gICAgICAgIGxhZGRlcjogbnVsbCxcbiAgICAgICAgZ3JhbnRCb251c1JvbGw6ICFmaW5pc2hlZE5vdyxcbiAgICAgICAgdXNlZFJvbGw6IHRydWUsXG4gICAgICAgIGZpbmlzaGVkTm93LFxuICAgICAgICBtZXNzYWdlOiBmaW5pc2hlZE5vd1xuICAgICAgICAgID8gYCR7cGxheWVyLmNvbmZpZy5uYW1lfSByZWFjaGVkIDEzMiBcdTIwMTQgUEFSQU1BUEFESEFNIWBcbiAgICAgICAgICA6IGAke3BsYXllci5jb25maWcubmFtZX0gcm9sbGVkIDEgXHUyMDE0IGFzY2VuZHMgdG8gJHtuZXh0U3F9ISBSb2xsIGFub3RoZXIgMSFgLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICAvLyBPbmNlIHlvdSByb2xsZWQgYSAxIChvciByZWFjaGVkIDEyMikgdGhpcyB0dXJuLCBhbnl0aGluZyBvdGhlciB0aGFuIDEgZW5kcyB5b3VyIHR1cm4uXG4gICAgY29uc3QgY2FuS2VlcFJvbGxpbmcgPSAhcGxheWVyLnJvbGxlZE9uZUluRW5kZ2FtZSAmJiByb2xsLmlzQm9udXM7XG4gICAgY29uc3QgbXNnID0gY2FuS2VlcFJvbGxpbmdcbiAgICAgID8gYCR7cGxheWVyLmNvbmZpZy5uYW1lfSByb2xsZWQgJHtyb2xsLnRvdGFsfSBcdTIwMTQgbmVlZHMgMSBvbiB0b3Agcm93LiBSb2xsIGFnYWluIWBcbiAgICAgIDogYCR7cGxheWVyLmNvbmZpZy5uYW1lfSByb2xsZWQgJHtyb2xsLnRvdGFsfSBcdTIwMTQgbmVlZHMgMSB0byBhZHZhbmNlLiBUdXJuIGVuZHMuYDtcbiAgICByZXR1cm4ge1xuICAgICAgcm9sbCxcbiAgICAgIGVudGVyZWRCb2FyZDogZmFsc2UsXG4gICAgICBmcm9tU3F1YXJlLFxuICAgICAgbGFuZGVkU3F1YXJlOiBmcm9tU3F1YXJlLFxuICAgICAgZmluYWxTcXVhcmU6IGZyb21TcXVhcmUsXG4gICAgICB3YXN0ZWRPdmVyc2hvb3Q6IGZhbHNlLFxuICAgICAgc25ha2U6IG51bGwsXG4gICAgICBsYWRkZXI6IG51bGwsXG4gICAgICBncmFudEJvbnVzUm9sbDogY2FuS2VlcFJvbGxpbmcsXG4gICAgICB1c2VkUm9sbDogZmFsc2UsXG4gICAgICBmaW5pc2hlZE5vdzogZmFsc2UsXG4gICAgICBtZXNzYWdlOiBtc2csXG4gICAgfTtcbiAgfVxuXG4gIC8vIENhc2UgMzogU3RhbmRhcmQgYm9hcmQgKDEuLjEyMSkgXHUyMDE0IG11c3QgbGFuZCBvbiAxMjIgZXhhY3RseSFcbiAgY29uc3QgdGFyZ2V0ID0gZnJvbVNxdWFyZSArIHJvbGwudG90YWw7XG4gIGlmICh0YXJnZXQgPiAxMjIpIHtcbiAgICByZXR1cm4ge1xuICAgICAgcm9sbCxcbiAgICAgIGVudGVyZWRCb2FyZDogZmFsc2UsXG4gICAgICBmcm9tU3F1YXJlLFxuICAgICAgbGFuZGVkU3F1YXJlOiBmcm9tU3F1YXJlLFxuICAgICAgZmluYWxTcXVhcmU6IHBsYXllci50dXJuU3RhcnRTcXVhcmUsXG4gICAgICB3YXN0ZWRPdmVyc2hvb3Q6IHRydWUsXG4gICAgICBzbmFrZTogbnVsbCxcbiAgICAgIGxhZGRlcjogbnVsbCxcbiAgICAgIGdyYW50Qm9udXNSb2xsOiBmYWxzZSxcbiAgICAgIHVzZWRSb2xsOiBmYWxzZSxcbiAgICAgIGZpbmlzaGVkTm93OiBmYWxzZSxcbiAgICAgIG1lc3NhZ2U6IGAke3BsYXllci5jb25maWcubmFtZX0gcm9sbGVkICR7cm9sbC50b3RhbH0gXHUyMDE0IG92ZXJzaG90IDEyMiEgUm91bmQgd2FzdGVkLmAsXG4gICAgfTtcbiAgfVxuXG4gIC8vIEV4YWN0IGxhbmRpbmcgb24gMTIyIVxuICBpZiAodGFyZ2V0ID09PSAxMjIpIHtcbiAgICByZXR1cm4ge1xuICAgICAgcm9sbCxcbiAgICAgIGVudGVyZWRCb2FyZDogZmFsc2UsXG4gICAgICBmcm9tU3F1YXJlLFxuICAgICAgbGFuZGVkU3F1YXJlOiAxMjIsXG4gICAgICBmaW5hbFNxdWFyZTogMTIyLFxuICAgICAgd2FzdGVkT3ZlcnNob290OiBmYWxzZSxcbiAgICAgIHNuYWtlOiBudWxsLFxuICAgICAgbGFkZGVyOiBudWxsLFxuICAgICAgZ3JhbnRCb251c1JvbGw6IHJvbGwuaXNCb251cyxcbiAgICAgIHVzZWRSb2xsOiB0cnVlLFxuICAgICAgZmluaXNoZWROb3c6IGZhbHNlLFxuICAgICAgbWVzc2FnZTogcm9sbC5pc0JvbnVzXG4gICAgICAgID8gYCR7cGxheWVyLmNvbmZpZy5uYW1lfSByZWFjaGVkIDEyMiEgUm9sbCBhIDEgdG8ga2VlcCBjbGltYmluZyFgXG4gICAgICAgIDogYCR7cGxheWVyLmNvbmZpZy5uYW1lfSByZWFjaGVkIFNxdWFyZSAxMjIhYCxcbiAgICB9O1xuICB9XG5cbiAgLy8gQ2hlY2sgU25ha2Ugb3IgTGFkZGVyIG9uIGxhbmRlZCBzcXVhcmVcbiAgY29uc3Qgc25ha2UgPSBTTkFLRV9CWV9IRUFELmdldCh0YXJnZXQpID8/IG51bGw7XG4gIGNvbnN0IGxhZGRlciA9IExBRERFUl9CWV9GT09ULmdldCh0YXJnZXQpID8/IG51bGw7XG4gIGNvbnN0IGZpbmFsU3F1YXJlID0gc25ha2UgPyBzbmFrZS50YWlsIDogbGFkZGVyID8gbGFkZGVyLnRvcCA6IHRhcmdldDtcblxuICBsZXQgbWVzc2FnZSA9IGAke3BsYXllci5jb25maWcubmFtZX0gcm9sbGVkICR7cm9sbC50b3RhbH1gO1xuICBpZiAoc25ha2UpIHtcbiAgICBtZXNzYWdlICs9IGAgXHUyMDE0IFN3YWxsb3dlZCBieSBTbmFrZSAke3NuYWtlLmhlYWR9IFx1MjE5MiAke3NuYWtlLnRhaWx9IWA7XG4gIH0gZWxzZSBpZiAobGFkZGVyKSB7XG4gICAgbWVzc2FnZSArPSBgIFx1MjAxNCBDbGltYmVkIExhZGRlciAke2xhZGRlci5mb290fSBcdTIxOTIgJHtsYWRkZXIudG9wfSFgO1xuICB9IGVsc2Uge1xuICAgIG1lc3NhZ2UgKz0gYCBcdTIwMTQgbW92ZWQgdG8gJHt0YXJnZXR9LmA7XG4gIH1cbiAgaWYgKHJvbGwuaXNCb251cykge1xuICAgIG1lc3NhZ2UgKz0gJyBSb2xsIGFnYWluISc7XG4gIH1cblxuICByZXR1cm4ge1xuICAgIHJvbGwsXG4gICAgZW50ZXJlZEJvYXJkOiBmYWxzZSxcbiAgICBmcm9tU3F1YXJlLFxuICAgIGxhbmRlZFNxdWFyZTogdGFyZ2V0LFxuICAgIGZpbmFsU3F1YXJlLFxuICAgIHdhc3RlZE92ZXJzaG9vdDogZmFsc2UsXG4gICAgc25ha2UsXG4gICAgbGFkZGVyLFxuICAgIGdyYW50Qm9udXNSb2xsOiByb2xsLmlzQm9udXMsXG4gICAgdXNlZFJvbGw6IHRydWUsXG4gICAgZmluaXNoZWROb3c6IGZhbHNlLFxuICAgIG1lc3NhZ2UsXG4gIH07XG59XG4iLCAiaW1wb3J0ICogYXMgVEhSRUUgZnJvbSAndGhyZWUnO1xuaW1wb3J0IHsgT3JiaXRDb250cm9scyB9IGZyb20gJ3RocmVlL2FkZG9ucy9jb250cm9scy9PcmJpdENvbnRyb2xzLmpzJztcbmltcG9ydCB7IEJPQVJEX1NVUkZBQ0VfWSwgQk9BUkRfV09STERfSCwgQk9BUkRfV09STERfVyB9IGZyb20gJy4uL2JvYXJkRGF0YSc7XG5pbXBvcnQgeyBDb2luczNETWFuYWdlciB9IGZyb20gJy4vQ29pbnMzRCc7XG5pbXBvcnQgeyBMYWRkZXJzM0RNYW5hZ2VyIH0gZnJvbSAnLi9MYWRkZXJzM0QnO1xuaW1wb3J0IHsgU25ha2VzM0RNYW5hZ2VyIH0gZnJvbSAnLi9TbmFrZXMzRCc7XG5cbmV4cG9ydCBjbGFzcyBCb2FyZFNjZW5lIHtcbiAgcHVibGljIHJlYWRvbmx5IHJlbmRlcmVyOiBUSFJFRS5XZWJHTFJlbmRlcmVyO1xuICBwdWJsaWMgcmVhZG9ubHkgc2NlbmU6IFRIUkVFLlNjZW5lO1xuICBwdWJsaWMgcmVhZG9ubHkgY2FtZXJhOiBUSFJFRS5QZXJzcGVjdGl2ZUNhbWVyYTtcbiAgcHVibGljIHJlYWRvbmx5IGNvbnRyb2xzOiBPcmJpdENvbnRyb2xzO1xuXG4gIHB1YmxpYyByZWFkb25seSBzbmFrZXM6IFNuYWtlczNETWFuYWdlcjtcbiAgcHVibGljIHJlYWRvbmx5IGxhZGRlcnM6IExhZGRlcnMzRE1hbmFnZXI7XG4gIHB1YmxpYyByZWFkb25seSBjb2luczogQ29pbnMzRE1hbmFnZXI7XG5cbiAgcHJpdmF0ZSBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50O1xuICBwcml2YXRlIGRpeWFMaWdodHM6IFRIUkVFLlBvaW50TGlnaHRbXSA9IFtdO1xuICBwcml2YXRlIGNvbmZldHRpR3JvdXA6IFRIUkVFLkdyb3VwIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgY29uZmV0dGlWZWxvY2l0aWVzOiBUSFJFRS5WZWN0b3IzW10gPSBbXTtcbiAgcHJpdmF0ZSBlbGFwc2VkID0gMDtcblxuICBwcml2YXRlIGRlZmF1bHRDYW1Qb3MgPSBuZXcgVEhSRUUuVmVjdG9yMygwLCAxNS42LCA4LjgpO1xuICBwcml2YXRlIGRlZmF1bHRUYXJnZXQgPSBuZXcgVEhSRUUuVmVjdG9yMygwLCAwLjIsIDAuMzUpO1xuXG4gIGNvbnN0cnVjdG9yKGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQpIHtcbiAgICB0aGlzLmNhbnZhcyA9IGNhbnZhcztcblxuICAgIHRoaXMucmVuZGVyZXIgPSBuZXcgVEhSRUUuV2ViR0xSZW5kZXJlcih7XG4gICAgICBjYW52YXMsXG4gICAgICBhbnRpYWxpYXM6IHRydWUsXG4gICAgICBwb3dlclByZWZlcmVuY2U6ICdoaWdoLXBlcmZvcm1hbmNlJyxcbiAgICB9KTtcbiAgICB0aGlzLnJlbmRlcmVyLnNldFBpeGVsUmF0aW8oTWF0aC5taW4od2luZG93LmRldmljZVBpeGVsUmF0aW8gfHwgMSwgMikpO1xuICAgIHRoaXMucmVuZGVyZXIub3V0cHV0Q29sb3JTcGFjZSA9IFRIUkVFLlNSR0JDb2xvclNwYWNlO1xuICAgIHRoaXMucmVuZGVyZXIudG9uZU1hcHBpbmcgPSBUSFJFRS5BQ0VTRmlsbWljVG9uZU1hcHBpbmc7XG4gICAgdGhpcy5yZW5kZXJlci50b25lTWFwcGluZ0V4cG9zdXJlID0gMS4xMjtcbiAgICB0aGlzLnJlbmRlcmVyLnNoYWRvd01hcC5lbmFibGVkID0gdHJ1ZTtcbiAgICB0aGlzLnJlbmRlcmVyLnNoYWRvd01hcC50eXBlID0gVEhSRUUuUENGU2hhZG93TWFwO1xuXG4gICAgdGhpcy5zY2VuZSA9IG5ldyBUSFJFRS5TY2VuZSgpO1xuICAgIHRoaXMuc2NlbmUuYmFja2dyb3VuZCA9IG5ldyBUSFJFRS5Db2xvcigweDIxMTEwOCk7XG4gICAgdGhpcy5zY2VuZS5mb2cgPSBuZXcgVEhSRUUuRm9nRXhwMigweDIxMTEwOCwgMC4wMTUpO1xuXG4gICAgdGhpcy5jYW1lcmEgPSBuZXcgVEhSRUUuUGVyc3BlY3RpdmVDYW1lcmEoNDAsIDEuMzMsIDAuMiwgMTAwKTtcbiAgICB0aGlzLmNhbWVyYS5wb3NpdGlvbi5jb3B5KHRoaXMuZGVmYXVsdENhbVBvcyk7XG5cbiAgICB0aGlzLmNvbnRyb2xzID0gbmV3IE9yYml0Q29udHJvbHModGhpcy5jYW1lcmEsIGNhbnZhcyk7XG4gICAgdGhpcy5jb250cm9scy5lbmFibGVEYW1waW5nID0gdHJ1ZTtcbiAgICB0aGlzLmNvbnRyb2xzLmRhbXBpbmdGYWN0b3IgPSAwLjA4O1xuICAgIHRoaXMuY29udHJvbHMudGFyZ2V0LmNvcHkodGhpcy5kZWZhdWx0VGFyZ2V0KTtcbiAgICB0aGlzLmNvbnRyb2xzLm1pbkRpc3RhbmNlID0gOC4wO1xuICAgIHRoaXMuY29udHJvbHMubWF4RGlzdGFuY2UgPSAyNi4wO1xuICAgIHRoaXMuY29udHJvbHMubWluUG9sYXJBbmdsZSA9IDAuMDg7XG4gICAgdGhpcy5jb250cm9scy5tYXhQb2xhckFuZ2xlID0gMS4wODtcbiAgICB0aGlzLmNvbnRyb2xzLnBhblNwZWVkID0gMC43O1xuXG4gICAgdGhpcy5zZXR1cExpZ2h0aW5nKCk7XG4gICAgdGhpcy5idWlsZFRhYmxlQW5kQm9hcmQoKTtcblxuICAgIHRoaXMubGFkZGVycyA9IG5ldyBMYWRkZXJzM0RNYW5hZ2VyKCk7XG4gICAgdGhpcy5zbmFrZXMgPSBuZXcgU25ha2VzM0RNYW5hZ2VyKCk7XG4gICAgdGhpcy5jb2lucyA9IG5ldyBDb2luczNETWFuYWdlcigpO1xuXG4gICAgdGhpcy5zY2VuZS5hZGQodGhpcy5sYWRkZXJzLmdyb3VwKTtcbiAgICB0aGlzLnNjZW5lLmFkZCh0aGlzLnNuYWtlcy5ncm91cCk7XG4gICAgdGhpcy5zY2VuZS5hZGQodGhpcy5jb2lucy5ncm91cCk7XG5cbiAgICBjYW52YXMuYWRkRXZlbnRMaXN0ZW5lcignd2ViZ2xjb250ZXh0bG9zdCcsIChlKSA9PiBlLnByZXZlbnREZWZhdWx0KCkpO1xuICAgIHRoaXMucmVzaXplKCk7XG4gICAgdGhpcy5yZXNldFZpZXcoKTtcbiAgfVxuXG4gIHByaXZhdGUgc2V0dXBMaWdodGluZygpOiB2b2lkIHtcbiAgICBjb25zdCBoZW1pID0gbmV3IFRIUkVFLkhlbWlzcGhlcmVMaWdodCgweGZmZjVkZSwgMHgzYjIyMTIsIDEuNTUpO1xuICAgIHRoaXMuc2NlbmUuYWRkKGhlbWkpO1xuXG4gICAgY29uc3Qgc3VuID0gbmV3IFRIUkVFLkRpcmVjdGlvbmFsTGlnaHQoMHhmZmYwY2YsIDIuMzUpO1xuICAgIHN1bi5wb3NpdGlvbi5zZXQoNy41LCAxOS4wLCA5LjUpO1xuICAgIHN1bi5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICBzdW4uc2hhZG93Lm1hcFNpemUuc2V0KDIwNDgsIDIwNDgpO1xuICAgIHN1bi5zaGFkb3cuY2FtZXJhLm5lYXIgPSA0O1xuICAgIHN1bi5zaGFkb3cuY2FtZXJhLmZhciA9IDQyO1xuICAgIHN1bi5zaGFkb3cuY2FtZXJhLmxlZnQgPSAtMTA7XG4gICAgc3VuLnNoYWRvdy5jYW1lcmEucmlnaHQgPSAxMDtcbiAgICBzdW4uc2hhZG93LmNhbWVyYS50b3AgPSAxMDtcbiAgICBzdW4uc2hhZG93LmNhbWVyYS5ib3R0b20gPSAtMTA7XG4gICAgc3VuLnNoYWRvdy5iaWFzID0gLTAuMDAwNTtcbiAgICB0aGlzLnNjZW5lLmFkZChzdW4pO1xuXG4gICAgY29uc3QgcmltID0gbmV3IFRIUkVFLkRpcmVjdGlvbmFsTGlnaHQoMHhmZmNiNzgsIDAuNzUpO1xuICAgIHJpbS5wb3NpdGlvbi5zZXQoLTksIDEwLCAtMTApO1xuICAgIHRoaXMuc2NlbmUuYWRkKHJpbSk7XG4gIH1cblxuICBwcml2YXRlIGJ1aWxkVGFibGVBbmRCb2FyZCgpOiB2b2lkIHtcbiAgICBjb25zdCB0ZXhMb2FkZXIgPSBuZXcgVEhSRUUuVGV4dHVyZUxvYWRlcigpO1xuXG4gICAgLy8gMS4gQ2FydmVkIEluZGlhbiBSb3Nld29vZCAvIFRlYWsgVGFibGV0b3BcbiAgICBjb25zdCB3b29kVGV4ID0gdGV4TG9hZGVyLmxvYWQoJ2Fzc2V0cy90ZXh0dXJlcy90YWJsZV93b29kLnBuZycpO1xuICAgIHdvb2RUZXguY29sb3JTcGFjZSA9IFRIUkVFLlNSR0JDb2xvclNwYWNlO1xuICAgIHdvb2RUZXgud3JhcFMgPSBUSFJFRS5SZXBlYXRXcmFwcGluZztcbiAgICB3b29kVGV4LndyYXBUID0gVEhSRUUuUmVwZWF0V3JhcHBpbmc7XG4gICAgd29vZFRleC5yZXBlYXQuc2V0KDMsIDMpO1xuICAgIHdvb2RUZXguYW5pc290cm9weSA9IDQ7XG5cbiAgICBjb25zdCB0YWJsZUdlbyA9IG5ldyBUSFJFRS5QbGFuZUdlb21ldHJ5KDUyLCA1Mik7XG4gICAgY29uc3QgdGFibGVNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgbWFwOiB3b29kVGV4LFxuICAgICAgcm91Z2huZXNzOiAwLjYyLFxuICAgICAgbWV0YWxuZXNzOiAwLjA4LFxuICAgIH0pO1xuICAgIGNvbnN0IHRhYmxlID0gbmV3IFRIUkVFLk1lc2godGFibGVHZW8sIHRhYmxlTWF0KTtcbiAgICB0YWJsZS5yb3RhdGlvbi54ID0gLU1hdGguUEkgLyAyO1xuICAgIHRhYmxlLnBvc2l0aW9uLnkgPSAwO1xuICAgIHRhYmxlLnJlY2VpdmVTaGFkb3cgPSB0cnVlO1xuICAgIHRoaXMuc2NlbmUuYWRkKHRhYmxlKTtcblxuICAgIC8vIDIuIE9ybmF0ZSAzRCBXb29kZW4gVGVtcGxlIEZyYW1lIGFyb3VuZCB0aGUgMTMyLXNxdWFyZSBCb2FyZFxuICAgIGNvbnN0IGZyYW1lUGFkID0gMC41NjtcbiAgICBjb25zdCBmcmFtZVcgPSBCT0FSRF9XT1JMRF9XICsgZnJhbWVQYWQgKiAyO1xuICAgIGNvbnN0IGZyYW1lSCA9IEJPQVJEX1dPUkxEX0ggKyBmcmFtZVBhZCAqIDI7XG5cbiAgICBjb25zdCBmcmFtZU1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBjb2xvcjogMHg0NTIxMGUsXG4gICAgICByb3VnaG5lc3M6IDAuNDIsXG4gICAgICBtZXRhbG5lc3M6IDAuMTQsXG4gICAgfSk7XG4gICAgY29uc3QgYnJhc3NUcmltTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgIGNvbG9yOiAweGRiYTg0MixcbiAgICAgIHJvdWdobmVzczogMC4yOCxcbiAgICAgIG1ldGFsbmVzczogMC44NixcbiAgICB9KTtcblxuICAgIGNvbnN0IGJvYXJkQmFzZSA9IG5ldyBUSFJFRS5NZXNoKFxuICAgICAgbmV3IFRIUkVFLkJveEdlb21ldHJ5KGZyYW1lVywgQk9BUkRfU1VSRkFDRV9ZLCBmcmFtZUgpLFxuICAgICAgZnJhbWVNYXRcbiAgICApO1xuICAgIGJvYXJkQmFzZS5wb3NpdGlvbi55ID0gQk9BUkRfU1VSRkFDRV9ZICogMC41O1xuICAgIGJvYXJkQmFzZS5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICBib2FyZEJhc2UucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgdGhpcy5zY2VuZS5hZGQoYm9hcmRCYXNlKTtcblxuICAgIC8vIFJhaXNlZCBiZXZlbGVkIG91dGVyIGJyYXNzIHRyaW0gYm9yZGVyXG4gICAgY29uc3QgYm9yZGVySCA9IDAuMDc7XG4gICAgY29uc3QgYm9yZGVyVGhpY2sgPSAwLjEyO1xuICAgIGNvbnN0IHRvcEJhciA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5Cb3hHZW9tZXRyeShmcmFtZVcgKyAwLjA0LCBib3JkZXJILCBib3JkZXJUaGljayksIGJyYXNzVHJpbU1hdCk7XG4gICAgdG9wQmFyLnBvc2l0aW9uLnNldCgwLCBCT0FSRF9TVVJGQUNFX1kgKyBib3JkZXJIICogMC4zLCAtZnJhbWVIICogMC41ICsgYm9yZGVyVGhpY2sgKiAwLjUpO1xuICAgIHRoaXMuc2NlbmUuYWRkKHRvcEJhcik7XG5cbiAgICBjb25zdCBib3RCYXIgPSB0b3BCYXIuY2xvbmUoKTtcbiAgICBib3RCYXIucG9zaXRpb24ueiA9IGZyYW1lSCAqIDAuNSAtIGJvcmRlclRoaWNrICogMC41O1xuICAgIHRoaXMuc2NlbmUuYWRkKGJvdEJhcik7XG5cbiAgICBjb25zdCBsZWZ0QmFyID0gbmV3IFRIUkVFLk1lc2gobmV3IFRIUkVFLkJveEdlb21ldHJ5KGJvcmRlclRoaWNrLCBib3JkZXJILCBmcmFtZUgpLCBicmFzc1RyaW1NYXQpO1xuICAgIGxlZnRCYXIucG9zaXRpb24uc2V0KC1mcmFtZVcgKiAwLjUgKyBib3JkZXJUaGljayAqIDAuNSwgQk9BUkRfU1VSRkFDRV9ZICsgYm9yZGVySCAqIDAuMywgMCk7XG4gICAgdGhpcy5zY2VuZS5hZGQobGVmdEJhcik7XG5cbiAgICBjb25zdCByaWdodEJhciA9IGxlZnRCYXIuY2xvbmUoKTtcbiAgICByaWdodEJhci5wb3NpdGlvbi54ID0gZnJhbWVXICogMC41IC0gYm9yZGVyVGhpY2sgKiAwLjU7XG4gICAgdGhpcy5zY2VuZS5hZGQocmlnaHRCYXIpO1xuXG4gICAgLy8gRGVjb3JhdGl2ZSBicmFzcyBjb3JuZXIgbWVkYWxsaW9uc1xuICAgIGNvbnN0IGNvcm5lckdlbyA9IG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KDAuMjQsIDAuMjgsIDAuMSwgMTYpO1xuICAgIGZvciAoY29uc3Qgc3ggb2YgWy0xLCAxXSkge1xuICAgICAgZm9yIChjb25zdCBzeiBvZiBbLTEsIDFdKSB7XG4gICAgICAgIGNvbnN0IGNvcm5lciA9IG5ldyBUSFJFRS5NZXNoKGNvcm5lckdlbywgYnJhc3NUcmltTWF0KTtcbiAgICAgICAgY29ybmVyLnBvc2l0aW9uLnNldChzeCAqIChmcmFtZVcgKiAwLjUgLSAwLjA2KSwgQk9BUkRfU1VSRkFDRV9ZICsgMC4wNCwgc3ogKiAoZnJhbWVIICogMC41IC0gMC4wNikpO1xuICAgICAgICBjb3JuZXIuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgICAgIHRoaXMuc2NlbmUuYWRkKGNvcm5lcik7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gMy4gSGlnaC1SZXNvbHV0aW9uIFRyYWRpdGlvbmFsIFBhcmFtYXBhZGhhbSBCb2FyZCBBcnR3b3JrIFN1cmZhY2VcbiAgICBjb25zdCBib2FyZFRleCA9IHRleExvYWRlci5sb2FkKCdhc3NldHMvdGV4dHVyZXMvYm9hcmQucG5nJyk7XG4gICAgYm9hcmRUZXguY29sb3JTcGFjZSA9IFRIUkVFLlNSR0JDb2xvclNwYWNlO1xuICAgIGJvYXJkVGV4LmFuaXNvdHJvcHkgPSB0aGlzLnJlbmRlcmVyLmNhcGFiaWxpdGllcy5nZXRNYXhBbmlzb3Ryb3B5KCk7XG5cbiAgICBjb25zdCBib2FyZFBsYW5lID0gbmV3IFRIUkVFLk1lc2goXG4gICAgICBuZXcgVEhSRUUuUGxhbmVHZW9tZXRyeShCT0FSRF9XT1JMRF9XLCBCT0FSRF9XT1JMRF9IKSxcbiAgICAgIG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICAgIG1hcDogYm9hcmRUZXgsXG4gICAgICAgIHJvdWdobmVzczogMC41NSxcbiAgICAgICAgbWV0YWxuZXNzOiAwLjA0LFxuICAgICAgfSlcbiAgICApO1xuICAgIGJvYXJkUGxhbmUucm90YXRpb24ueCA9IC1NYXRoLlBJIC8gMjtcbiAgICBib2FyZFBsYW5lLnBvc2l0aW9uLnkgPSBCT0FSRF9TVVJGQUNFX1kgKyAwLjAwMjtcbiAgICBib2FyZFBsYW5lLnJlY2VpdmVTaGFkb3cgPSB0cnVlO1xuICAgIHRoaXMuc2NlbmUuYWRkKGJvYXJkUGxhbmUpO1xuXG4gICAgLy8gNC4gVHdvIEZsYW5raW5nIEJyYXNzIFRlbXBsZSBEaXlhIExhbXBzIG9uIHRoZSBUYWJsZXRvcCBmb3IgV2FybSBBdG1vc3BoZXJlXG4gICAgdGhpcy5idWlsZFRlbXBsZURpeWEoLWZyYW1lVyAqIDAuNSAtIDEuMzUsIC1mcmFtZUggKiAwLjM0LCBicmFzc1RyaW1NYXQpO1xuICAgIHRoaXMuYnVpbGRUZW1wbGVEaXlhKGZyYW1lVyAqIDAuNSArIDEuMzUsIC1mcmFtZUggKiAwLjM0LCBicmFzc1RyaW1NYXQpO1xuICB9XG5cbiAgcHJpdmF0ZSBidWlsZFRlbXBsZURpeWEoeDogbnVtYmVyLCB6OiBudW1iZXIsIGJyYXNzTWF0OiBUSFJFRS5NYXRlcmlhbCk6IHZvaWQge1xuICAgIGNvbnN0IGcgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICBnLnBvc2l0aW9uLnNldCh4LCAwLCB6KTtcblxuICAgIGNvbnN0IGJhc2UgPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuQ3lsaW5kZXJHZW9tZXRyeSgwLjMyLCAwLjQ0LCAwLjE2LCAyMCksIGJyYXNzTWF0KTtcbiAgICBiYXNlLnBvc2l0aW9uLnkgPSAwLjA4O1xuICAgIGJhc2UuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgZy5hZGQoYmFzZSk7XG5cbiAgICBjb25zdCBib3dsID0gbmV3IFRIUkVFLk1lc2gobmV3IFRIUkVFLkN5bGluZGVyR2VvbWV0cnkoMC41NCwgMC4yOCwgMC4yNCwgMjApLCBicmFzc01hdCk7XG4gICAgYm93bC5wb3NpdGlvbi55ID0gMC4yODtcbiAgICBib3dsLmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgIGcuYWRkKGJvd2wpO1xuXG4gICAgY29uc3QgZmxhbWUgPSBuZXcgVEhSRUUuTWVzaChcbiAgICAgIG5ldyBUSFJFRS5Db25lR2VvbWV0cnkoMC4xMSwgMC4zMiwgMTApLFxuICAgICAgbmV3IFRIUkVFLk1lc2hCYXNpY01hdGVyaWFsKHsgY29sb3I6IDB4ZmZkMjVhIH0pXG4gICAgKTtcbiAgICBmbGFtZS5wb3NpdGlvbi5zZXQoMCwgMC41MiwgMC4xNCk7XG4gICAgZy5hZGQoZmxhbWUpO1xuXG4gICAgY29uc3QgbGlnaHQgPSBuZXcgVEhSRUUuUG9pbnRMaWdodCgweGZmYTczYiwgNi41LCA5LjUsIDIpO1xuICAgIGxpZ2h0LnBvc2l0aW9uLnNldCgwLCAwLjg1LCAwLjE0KTtcbiAgICBnLmFkZChsaWdodCk7XG4gICAgdGhpcy5kaXlhTGlnaHRzLnB1c2gobGlnaHQpO1xuXG4gICAgdGhpcy5zY2VuZS5hZGQoZyk7XG4gIH1cblxuICBwdWJsaWMgdHJpZ2dlclZpY3RvcnlQYXJ0aWNsZXMoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuY29uZmV0dGlHcm91cCkge1xuICAgICAgdGhpcy5zY2VuZS5yZW1vdmUodGhpcy5jb25mZXR0aUdyb3VwKTtcbiAgICB9XG4gICAgY29uc3QgZ3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICBjb25zdCBjb2xvcnMgPSBbMHhmZmQ4NTksIDB4ZmY2YjRhLCAweDZlZjA5YywgMHg3YWI4ZmYsIDB4ZmZmM2M0XTtcbiAgICBjb25zdCBnZW8gPSBuZXcgVEhSRUUuT2N0YWhlZHJvbkdlb21ldHJ5KDAuMTEsIDApO1xuICAgIHRoaXMuY29uZmV0dGlWZWxvY2l0aWVzID0gW107XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IDY1OyBpKyspIHtcbiAgICAgIGNvbnN0IG1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICAgIGNvbG9yOiBjb2xvcnNbaSAlIGNvbG9ycy5sZW5ndGhdLFxuICAgICAgICBlbWlzc2l2ZTogY29sb3JzW2kgJSBjb2xvcnMubGVuZ3RoXSxcbiAgICAgICAgZW1pc3NpdmVJbnRlbnNpdHk6IDAuNDUsXG4gICAgICAgIHJvdWdobmVzczogMC4yNSxcbiAgICAgICAgbWV0YWxuZXNzOiAwLjYsXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IG0gPSBuZXcgVEhSRUUuTWVzaChnZW8sIG1hdCk7XG4gICAgICBtLnBvc2l0aW9uLnNldChcbiAgICAgICAgKE1hdGgucmFuZG9tKCkgLSAwLjUpICogOS41LFxuICAgICAgICA0LjUgKyBNYXRoLnJhbmRvbSgpICogNS4wLFxuICAgICAgICAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAxMC41XG4gICAgICApO1xuICAgICAgZ3JvdXAuYWRkKG0pO1xuICAgICAgdGhpcy5jb25mZXR0aVZlbG9jaXRpZXMucHVzaChcbiAgICAgICAgbmV3IFRIUkVFLlZlY3RvcjMoKE1hdGgucmFuZG9tKCkgLSAwLjUpICogMS40LCAtMS41IC0gTWF0aC5yYW5kb20oKSAqIDEuNSwgKE1hdGgucmFuZG9tKCkgLSAwLjUpICogMS40KVxuICAgICAgKTtcbiAgICB9XG4gICAgdGhpcy5jb25mZXR0aUdyb3VwID0gZ3JvdXA7XG4gICAgdGhpcy5zY2VuZS5hZGQoZ3JvdXApO1xuICB9XG5cbiAgcHVibGljIGNsZWFyVmljdG9yeVBhcnRpY2xlcygpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5jb25mZXR0aUdyb3VwKSB7XG4gICAgICB0aGlzLnNjZW5lLnJlbW92ZSh0aGlzLmNvbmZldHRpR3JvdXApO1xuICAgICAgdGhpcy5jb25mZXR0aUdyb3VwID0gbnVsbDtcbiAgICAgIHRoaXMuY29uZmV0dGlWZWxvY2l0aWVzID0gW107XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHJlc2V0VmlldygpOiB2b2lkIHtcbiAgICBjb25zdCBhc3BlY3QgPSB0aGlzLmNhbWVyYS5hc3BlY3QgfHwgMS4zO1xuICAgIC8vIEF1dG9tYXRpY2FsbHkgcHVsbCBiYWNrIG9uIG5hcnJvd2VyIHZpZXdwb3J0cyBzbyB0aGUgZnVsbCAxMzItc3F1YXJlIGJvYXJkICYgd2FpdGluZyByYWlsIGZpdCBjbGVhbmx5XG4gICAgY29uc3QgZGlzdFNjYWxlID0gYXNwZWN0IDwgMS4wNSA/IDEuMjQgOiBhc3BlY3QgPCAxLjI1ID8gMS4xMiA6IDEuMDtcbiAgICB0aGlzLmRlZmF1bHRUYXJnZXQuc2V0KDAsIDAuMiwgMC41NSk7XG4gICAgdGhpcy5kZWZhdWx0Q2FtUG9zLnNldCgwLCAxNy41ICogZGlzdFNjYWxlLCA5LjIgKiBkaXN0U2NhbGUpO1xuICAgIHRoaXMuY2FtZXJhLnBvc2l0aW9uLmNvcHkodGhpcy5kZWZhdWx0Q2FtUG9zKTtcbiAgICB0aGlzLmNvbnRyb2xzLnRhcmdldC5jb3B5KHRoaXMuZGVmYXVsdFRhcmdldCk7XG4gICAgdGhpcy5jb250cm9scy51cGRhdGUoKTtcbiAgfVxuXG4gIHB1YmxpYyByZXNpemUoKTogdm9pZCB7XG4gICAgY29uc3QgcGFyZW50ID0gdGhpcy5jYW52YXMucGFyZW50RWxlbWVudDtcbiAgICBpZiAoIXBhcmVudCkgcmV0dXJuO1xuICAgIGNvbnN0IHcgPSBNYXRoLm1heCgyMDAsIHBhcmVudC5jbGllbnRXaWR0aCk7XG4gICAgY29uc3QgaCA9IE1hdGgubWF4KDIwMCwgcGFyZW50LmNsaWVudEhlaWdodCk7XG4gICAgdGhpcy5jYW1lcmEuYXNwZWN0ID0gdyAvIGg7XG4gICAgdGhpcy5jYW1lcmEudXBkYXRlUHJvamVjdGlvbk1hdHJpeCgpO1xuICAgIHRoaXMucmVuZGVyZXIuc2V0U2l6ZSh3LCBoLCBmYWxzZSk7XG4gIH1cblxuICBwdWJsaWMgdXBkYXRlKGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLmVsYXBzZWQgKz0gZHQ7XG5cbiAgICAvLyBHZW50bGUgZmxpY2tlciBvbiB0ZW1wbGUgZGl5YSBsYW1wc1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5kaXlhTGlnaHRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICB0aGlzLmRpeWFMaWdodHNbaV0uaW50ZW5zaXR5ID0gNi4yICsgTWF0aC5zaW4odGhpcy5lbGFwc2VkICogNy41ICsgaSAqIDIuMSkgKiAwLjk7XG4gICAgfVxuXG4gICAgdGhpcy5zbmFrZXMudXBkYXRlSWRsZSh0aGlzLmVsYXBzZWQpO1xuICAgIHRoaXMuY29pbnMudXBkYXRlSWRsZSh0aGlzLmVsYXBzZWQpO1xuXG4gICAgaWYgKHRoaXMuY29uZmV0dGlHcm91cCkge1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLmNvbmZldHRpR3JvdXAuY2hpbGRyZW4ubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgcCA9IHRoaXMuY29uZmV0dGlHcm91cC5jaGlsZHJlbltpXTtcbiAgICAgICAgY29uc3QgdiA9IHRoaXMuY29uZmV0dGlWZWxvY2l0aWVzW2ldO1xuICAgICAgICBwLnBvc2l0aW9uLmFkZFNjYWxlZFZlY3Rvcih2LCBkdCk7XG4gICAgICAgIHAucm90YXRpb24ueCArPSBkdCAqIDMuNTtcbiAgICAgICAgcC5yb3RhdGlvbi55ICs9IGR0ICogMi43O1xuICAgICAgICBpZiAocC5wb3NpdGlvbi55IDwgQk9BUkRfU1VSRkFDRV9ZICsgMC4xKSB7XG4gICAgICAgICAgcC5wb3NpdGlvbi55ID0gNy41ICsgTWF0aC5yYW5kb20oKSAqIDIuNTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIC8vIENsYW1wIE9yYml0Q29udHJvbHMgdGFyZ2V0IG92ZXIgdGhlIGJvYXJkIGFyZWFcbiAgICB0aGlzLmNvbnRyb2xzLnRhcmdldC54ID0gVEhSRUUuTWF0aFV0aWxzLmNsYW1wKHRoaXMuY29udHJvbHMudGFyZ2V0LngsIC01LjUsIDUuNSk7XG4gICAgdGhpcy5jb250cm9scy50YXJnZXQueiA9IFRIUkVFLk1hdGhVdGlscy5jbGFtcCh0aGlzLmNvbnRyb2xzLnRhcmdldC56LCAtNi41LCA2LjUpO1xuICAgIHRoaXMuY29udHJvbHMudGFyZ2V0LnkgPSBUSFJFRS5NYXRoVXRpbHMuY2xhbXAodGhpcy5jb250cm9scy50YXJnZXQueSwgMC4wLCAxLjUpO1xuICAgIHRoaXMuY29udHJvbHMudXBkYXRlKCk7XG5cbiAgICB0aGlzLnJlbmRlcmVyLnJlbmRlcih0aGlzLnNjZW5lLCB0aGlzLmNhbWVyYSk7XG4gIH1cbn1cbiIsICJpbXBvcnQgKiBhcyBUSFJFRSBmcm9tICd0aHJlZSc7XG5pbXBvcnQgeyBHTFRGTG9hZGVyIH0gZnJvbSAndGhyZWUvYWRkb25zL2xvYWRlcnMvR0xURkxvYWRlci5qcyc7XG5pbXBvcnQge1xuICBCT0FSRF9TVVJGQUNFX1ksXG4gIGdldE11bHRpQ29pbk9mZnNldCxcbiAgZ2V0U3F1YXJlV29ybGRQb3MsXG4gIGdldFdhaXRpbmdXb3JsZFBvcyxcbn0gZnJvbSAnLi4vYm9hcmREYXRhJztcbmltcG9ydCB7IFBsYXllclN0YXRlIH0gZnJvbSAnLi4vdHlwZXMnO1xuXG5leHBvcnQgaW50ZXJmYWNlIENvaW5WaXN1YWwge1xuICBwbGF5ZXJJbmRleDogbnVtYmVyO1xuICByb290OiBUSFJFRS5Hcm91cDtcbiAgbW9kZWw6IFRIUkVFLk9iamVjdDNEO1xuICBoYWxvUmluZzogVEhSRUUuTWVzaDtcbiAgYmFzZVNjYWxlOiBudW1iZXI7XG59XG5cbmV4cG9ydCBjbGFzcyBDb2luczNETWFuYWdlciB7XG4gIHB1YmxpYyByZWFkb25seSBncm91cCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICBwcml2YXRlIHRlbXBsYXRlU2NlbmU6IFRIUkVFLk9iamVjdDNEIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgY29pbnM6IENvaW5WaXN1YWxbXSA9IFtdO1xuICBwcml2YXRlIGFjdGl2ZVBsYXllckluZGV4ID0gMDtcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0aGlzLmdyb3VwLm5hbWUgPSAnUGxheWVyQ29pbnMzRCc7XG4gIH1cblxuICBwdWJsaWMgYXN5bmMgbG9hZE1vZGVsKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IGxvYWRlciA9IG5ldyBHTFRGTG9hZGVyKCk7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGdsdGYgPSBhd2FpdCBsb2FkZXIubG9hZEFzeW5jKCdhc3NldHMvbW9kZWxzL2NvaW4uZ2xiJyk7XG4gICAgICB0aGlzLnRlbXBsYXRlU2NlbmUgPSBnbHRmLnNjZW5lO1xuICAgIH0gY2F0Y2gge1xuICAgICAgdGhpcy50ZW1wbGF0ZVNjZW5lID0gdGhpcy5jcmVhdGVGYWxsYmFja0NvaW4oKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGNyZWF0ZUZhbGxiYWNrQ29pbigpOiBUSFJFRS5Hcm91cCB7XG4gICAgY29uc3QgZyA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICAgIGNvbnN0IGJhc2UgPSBuZXcgVEhSRUUuTWVzaChcbiAgICAgIG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KDAuNDUsIDAuNSwgMC4yMiwgMjQpLFxuICAgICAgbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHsgY29sb3I6IDB4ZDRhMjNjLCBtZXRhbG5lc3M6IDAuODUsIHJvdWdobmVzczogMC4yNSB9KVxuICAgICk7XG4gICAgYmFzZS5wb3NpdGlvbi55ID0gMC4xMTtcbiAgICBnLmFkZChiYXNlKTtcblxuICAgIGNvbnN0IGJvZHkgPSBuZXcgVEhSRUUuTWVzaChcbiAgICAgIG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KDAuMTgsIDAuNDIsIDAuNjUsIDI0KSxcbiAgICAgIG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7IG5hbWU6ICdDb2luSmV3ZWwnLCBjb2xvcjogMHhmZmZmZmYsIG1ldGFsbmVzczogMC4yNSwgcm91Z2huZXNzOiAwLjE1IH0pXG4gICAgKTtcbiAgICBib2R5LnBvc2l0aW9uLnkgPSAwLjUyO1xuICAgIGcuYWRkKGJvZHkpO1xuXG4gICAgY29uc3QgdG9wID0gbmV3IFRIUkVFLk1lc2goXG4gICAgICBuZXcgVEhSRUUuU3BoZXJlR2VvbWV0cnkoMC4yMiwgMjAsIDE2KSxcbiAgICAgIG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7IG5hbWU6ICdDb2luSmV3ZWwnLCBjb2xvcjogMHhmZmZmZmYsIG1ldGFsbmVzczogMC4yNSwgcm91Z2huZXNzOiAwLjE1IH0pXG4gICAgKTtcbiAgICB0b3AucG9zaXRpb24ueSA9IDEuMDtcbiAgICBnLmFkZCh0b3ApO1xuICAgIHJldHVybiBnO1xuICB9XG5cbiAgcHVibGljIHJlYnVpbGRGb3JQbGF5ZXJzKHBsYXllcnM6IFBsYXllclN0YXRlW10pOiB2b2lkIHtcbiAgICAvLyBDbGVhciBwcmV2aW91cyBjb2luc1xuICAgIHdoaWxlICh0aGlzLmdyb3VwLmNoaWxkcmVuLmxlbmd0aCA+IDApIHtcbiAgICAgIHRoaXMuZ3JvdXAucmVtb3ZlKHRoaXMuZ3JvdXAuY2hpbGRyZW5bMF0pO1xuICAgIH1cbiAgICB0aGlzLmNvaW5zID0gW107XG5cbiAgICBjb25zdCBzb3VyY2UgPSB0aGlzLnRlbXBsYXRlU2NlbmUgPz8gdGhpcy5jcmVhdGVGYWxsYmFja0NvaW4oKTtcbiAgICBjb25zdCBjb2luU2NhbGUgPSAwLjU0O1xuXG4gICAgZm9yIChjb25zdCBwIG9mIHBsYXllcnMpIHtcbiAgICAgIGNvbnN0IHJvb3QgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICAgIHJvb3QubmFtZSA9IGBDb2luXyR7cC5jb25maWcubmFtZX1gO1xuXG4gICAgICBjb25zdCBtb2RlbCA9IHNvdXJjZS5jbG9uZSh0cnVlKTtcbiAgICAgIG1vZGVsLnNjYWxlLnNldFNjYWxhcihjb2luU2NhbGUpO1xuXG4gICAgICBjb25zdCBqZXdlbE1hdCA9IG5ldyBUSFJFRS5NZXNoUGh5c2ljYWxNYXRlcmlhbCh7XG4gICAgICAgIGNvbG9yOiBuZXcgVEhSRUUuQ29sb3IocC5jb25maWcucGFsZXR0ZS5oZXgpLFxuICAgICAgICBlbWlzc2l2ZTogbmV3IFRIUkVFLkNvbG9yKHAuY29uZmlnLnBhbGV0dGUuZW1pc3NpdmVIZXgpLFxuICAgICAgICBlbWlzc2l2ZUludGVuc2l0eTogMC4yOCxcbiAgICAgICAgbWV0YWxuZXNzOiAwLjIyLFxuICAgICAgICByb3VnaG5lc3M6IDAuMTQsXG4gICAgICAgIGNsZWFyY29hdDogMC44NSxcbiAgICAgICAgY2xlYXJjb2F0Um91Z2huZXNzOiAwLjEyLFxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IGJyYXNzTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgICAgY29sb3I6IDB4ZTBiMjQ4LFxuICAgICAgICBtZXRhbG5lc3M6IDAuODgsXG4gICAgICAgIHJvdWdobmVzczogMC4yNixcbiAgICAgIH0pO1xuXG4gICAgICBtb2RlbC50cmF2ZXJzZSgob2JqKSA9PiB7XG4gICAgICAgIGlmICgob2JqIGFzIFRIUkVFLk1lc2gpLmlzTWVzaCkge1xuICAgICAgICAgIGNvbnN0IG1lc2ggPSBvYmogYXMgVEhSRUUuTWVzaDtcbiAgICAgICAgICBtZXNoLmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgICAgICAgIG1lc2gucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgICAgICAgY29uc3Qgb3JpZ05hbWUgPSAobWVzaC5tYXRlcmlhbCBhcyBUSFJFRS5NYXRlcmlhbCk/Lm5hbWUgfHwgJyc7XG4gICAgICAgICAgaWYgKG9yaWdOYW1lLmluY2x1ZGVzKCdKZXdlbCcpIHx8IG1lc2gubmFtZS5pbmNsdWRlcygnQm9keScpIHx8IG1lc2gubmFtZS5pbmNsdWRlcygnRmluaWFsJykpIHtcbiAgICAgICAgICAgIG1lc2gubWF0ZXJpYWwgPSBqZXdlbE1hdDtcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgbWVzaC5tYXRlcmlhbCA9IGJyYXNzTWF0O1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfSk7XG5cbiAgICAgIHJvb3QuYWRkKG1vZGVsKTtcblxuICAgICAgLy8gU3VidGxlIGdsb3dpbmcgZ29sZGVuIGhhbG8gcmluZyB1bmRlciBhY3RpdmUgcGxheWVyJ3MgY29pblxuICAgICAgY29uc3QgaGFsb0dlbyA9IG5ldyBUSFJFRS5SaW5nR2VvbWV0cnkoMC4yOCwgMC4zOCwgMjgpO1xuICAgICAgaGFsb0dlby5yb3RhdGVYKC1NYXRoLlBJIC8gMik7XG4gICAgICBjb25zdCBoYWxvTWF0ID0gbmV3IFRIUkVFLk1lc2hCYXNpY01hdGVyaWFsKHtcbiAgICAgICAgY29sb3I6IDB4ZmZkNzZiLFxuICAgICAgICB0cmFuc3BhcmVudDogdHJ1ZSxcbiAgICAgICAgb3BhY2l0eTogMC44NSxcbiAgICAgICAgc2lkZTogVEhSRUUuRG91YmxlU2lkZSxcbiAgICAgIH0pO1xuICAgICAgY29uc3QgaGFsb1JpbmcgPSBuZXcgVEhSRUUuTWVzaChoYWxvR2VvLCBoYWxvTWF0KTtcbiAgICAgIGhhbG9SaW5nLnBvc2l0aW9uLnkgPSAwLjAyO1xuICAgICAgaGFsb1JpbmcudmlzaWJsZSA9IGZhbHNlO1xuICAgICAgcm9vdC5hZGQoaGFsb1JpbmcpO1xuXG4gICAgICB0aGlzLmdyb3VwLmFkZChyb290KTtcbiAgICAgIHRoaXMuY29pbnMucHVzaCh7XG4gICAgICAgIHBsYXllckluZGV4OiBwLmluZGV4LFxuICAgICAgICByb290LFxuICAgICAgICBtb2RlbCxcbiAgICAgICAgaGFsb1JpbmcsXG4gICAgICAgIGJhc2VTY2FsZTogY29pblNjYWxlLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgdGhpcy5sYXlvdXRBbGxSZXN0aW5nKHBsYXllcnMpO1xuICB9XG5cbiAgcHVibGljIHNldEFjdGl2ZVBsYXllcihpbmRleDogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5hY3RpdmVQbGF5ZXJJbmRleCA9IGluZGV4O1xuICAgIGZvciAoY29uc3QgYyBvZiB0aGlzLmNvaW5zKSB7XG4gICAgICBjLmhhbG9SaW5nLnZpc2libGUgPSBjLnBsYXllckluZGV4ID09PSBpbmRleDtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgZ2V0Q29pbihwbGF5ZXJJbmRleDogbnVtYmVyKTogQ29pblZpc3VhbCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuY29pbnNbcGxheWVySW5kZXhdO1xuICB9XG5cbiAgcHVibGljIGdldFJlc3RpbmdQb3NpdGlvbihwbGF5ZXJzOiBQbGF5ZXJTdGF0ZVtdLCBwbGF5ZXJJbmRleDogbnVtYmVyKTogVEhSRUUuVmVjdG9yMyB7XG4gICAgY29uc3QgcCA9IHBsYXllcnNbcGxheWVySW5kZXhdO1xuICAgIGlmICghcCkgcmV0dXJuIG5ldyBUSFJFRS5WZWN0b3IzKCk7XG4gICAgaWYgKHAuc3F1YXJlIDw9IDApIHtcbiAgICAgIHJldHVybiBnZXRXYWl0aW5nV29ybGRQb3MocGxheWVySW5kZXgsIHBsYXllcnMubGVuZ3RoKTtcbiAgICB9XG4gICAgY29uc3Qgc2FtZVNxID0gcGxheWVycy5maWx0ZXIoKG90aGVyKSA9PiBvdGhlci5zcXVhcmUgPT09IHAuc3F1YXJlKTtcbiAgICBjb25zdCBzbG90ID0gc2FtZVNxLmZpbmRJbmRleCgob3RoZXIpID0+IG90aGVyLmluZGV4ID09PSBwbGF5ZXJJbmRleCk7XG4gICAgY29uc3QgYmFzZSA9IGdldFNxdWFyZVdvcmxkUG9zKHAuc3F1YXJlLCAwKTtcbiAgICBjb25zdCBvZmYgPSBnZXRNdWx0aUNvaW5PZmZzZXQoc2xvdCwgc2FtZVNxLmxlbmd0aCk7XG4gICAgcmV0dXJuIGJhc2UuYWRkKG9mZik7XG4gIH1cblxuICBwdWJsaWMgbGF5b3V0QWxsUmVzdGluZyhwbGF5ZXJzOiBQbGF5ZXJTdGF0ZVtdLCBleGNsdWRlUGxheWVySW5kZXggPSAtMSk6IHZvaWQge1xuICAgIGZvciAoY29uc3QgcCBvZiBwbGF5ZXJzKSB7XG4gICAgICBpZiAocC5pbmRleCA9PT0gZXhjbHVkZVBsYXllckluZGV4KSBjb250aW51ZTtcbiAgICAgIGNvbnN0IGNvaW4gPSB0aGlzLmNvaW5zW3AuaW5kZXhdO1xuICAgICAgaWYgKCFjb2luKSBjb250aW51ZTtcbiAgICAgIGNvbnN0IHBvcyA9IHRoaXMuZ2V0UmVzdGluZ1Bvc2l0aW9uKHBsYXllcnMsIHAuaW5kZXgpO1xuICAgICAgY29pbi5yb290LnBvc2l0aW9uLmNvcHkocG9zKTtcbiAgICAgIGNvaW4ucm9vdC52aXNpYmxlID0gdHJ1ZTtcbiAgICAgIGNvaW4ubW9kZWwuc2NhbGUuc2V0U2NhbGFyKGNvaW4uYmFzZVNjYWxlKTtcbiAgICAgIGNvaW4ubW9kZWwucm90YXRpb24uc2V0KDAsIDAsIDApO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyB1cGRhdGVJZGxlKGVsYXBzZWQ6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IGFjdGl2ZSA9IHRoaXMuY29pbnNbdGhpcy5hY3RpdmVQbGF5ZXJJbmRleF07XG4gICAgaWYgKGFjdGl2ZSAmJiBhY3RpdmUuaGFsb1JpbmcudmlzaWJsZSkge1xuICAgICAgY29uc3QgcHVsc2UgPSAxLjAgKyAwLjEgKiBNYXRoLnNpbihlbGFwc2VkICogNC41KTtcbiAgICAgIGFjdGl2ZS5oYWxvUmluZy5zY2FsZS5zZXRTY2FsYXIocHVsc2UpO1xuICAgICAgKGFjdGl2ZS5oYWxvUmluZy5tYXRlcmlhbCBhcyBUSFJFRS5NZXNoQmFzaWNNYXRlcmlhbCkub3BhY2l0eSA9IDAuNTUgKyAwLjMgKiBNYXRoLnNpbihlbGFwc2VkICogNC41KTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgZ2V0U3F1YXJlSG9wUG9zKGZyb21TcTogbnVtYmVyLCB0b1NxOiBudW1iZXIsIHQ6IG51bWJlciwgcGxheWVyczogUGxheWVyU3RhdGVbXSwgcGxheWVySW5kZXg6IG51bWJlcik6IFRIUkVFLlZlY3RvcjMge1xuICAgIGNvbnN0IHAwID0gZnJvbVNxIDw9IDAgPyBnZXRXYWl0aW5nV29ybGRQb3MocGxheWVySW5kZXgsIHBsYXllcnMubGVuZ3RoKSA6IGdldFNxdWFyZVdvcmxkUG9zKGZyb21TcSwgMCk7XG4gICAgY29uc3QgcDEgPSB0b1NxIDw9IDAgPyBnZXRXYWl0aW5nV29ybGRQb3MocGxheWVySW5kZXgsIHBsYXllcnMubGVuZ3RoKSA6IGdldFNxdWFyZVdvcmxkUG9zKHRvU3EsIDApO1xuICAgIGNvbnN0IHBvcyA9IHAwLmNsb25lKCkubGVycChwMSwgdCk7XG4gICAgY29uc3QgYXJjSGVpZ2h0ID0gZnJvbVNxIDw9IDAgPyAwLjY1IDogMC40NDtcbiAgICBwb3MueSA9IE1hdGgubWF4KEJPQVJEX1NVUkZBQ0VfWSwgcG9zLnkpICsgTWF0aC5zaW4odCAqIE1hdGguUEkpICogYXJjSGVpZ2h0O1xuICAgIHJldHVybiBwb3M7XG4gIH1cbn1cbiIsICJpbXBvcnQgKiBhcyBUSFJFRSBmcm9tICd0aHJlZSc7XG5pbXBvcnQgeyBCT0FSRF9TVVJGQUNFX1ksIGdldFNxdWFyZVdvcmxkUG9zLCBMQURERVJTIH0gZnJvbSAnLi4vYm9hcmREYXRhJztcbmltcG9ydCB7IExhZGRlckRlZiB9IGZyb20gJy4uL3R5cGVzJztcblxuZXhwb3J0IGludGVyZmFjZSBMYWRkZXIzREluc3RhbmNlIHtcbiAgZGVmOiBMYWRkZXJEZWY7XG4gIGdyb3VwOiBUSFJFRS5Hcm91cDtcbiAgc3RhcnRQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIGVuZFBvczogVEhSRUUuVmVjdG9yMztcbiAgcnVuZ0NvdW50OiBudW1iZXI7XG59XG5cbmV4cG9ydCBjbGFzcyBMYWRkZXJzM0RNYW5hZ2VyIHtcbiAgcHVibGljIHJlYWRvbmx5IGdyb3VwID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gIHByaXZhdGUgaW5zdGFuY2VzID0gbmV3IE1hcDxudW1iZXIsIExhZGRlcjNESW5zdGFuY2U+KCk7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5ncm91cC5uYW1lID0gJ0xhZGRlcnMzRCc7XG5cbiAgICBjb25zdCByYWlsTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgIGNvbG9yOiAweDljNjUyYyxcbiAgICAgIHJvdWdobmVzczogMC41MixcbiAgICAgIG1ldGFsbmVzczogMC4wOCxcbiAgICB9KTtcbiAgICBjb25zdCBydW5nTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgIGNvbG9yOiAweGI5ODIzZixcbiAgICAgIHJvdWdobmVzczogMC40OCxcbiAgICAgIG1ldGFsbmVzczogMC4wOCxcbiAgICB9KTtcbiAgICBjb25zdCBsYXNoaW5nTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgIGNvbG9yOiAweDNiMjEwZCxcbiAgICAgIHJvdWdobmVzczogMC43NSxcbiAgICAgIG1ldGFsbmVzczogMC4wNSxcbiAgICB9KTtcblxuICAgIGZvciAoY29uc3QgZGVmIG9mIExBRERFUlMpIHtcbiAgICAgIGNvbnN0IGluc3QgPSB0aGlzLmJ1aWxkTGFkZGVyKGRlZiwgcmFpbE1hdCwgcnVuZ01hdCwgbGFzaGluZ01hdCk7XG4gICAgICB0aGlzLmluc3RhbmNlcy5zZXQoZGVmLmZvb3QsIGluc3QpO1xuICAgICAgdGhpcy5ncm91cC5hZGQoaW5zdC5ncm91cCk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIGdldExhZGRlckJ5Rm9vdChmb290U3F1YXJlOiBudW1iZXIpOiBMYWRkZXIzREluc3RhbmNlIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5pbnN0YW5jZXMuZ2V0KGZvb3RTcXVhcmUpO1xuICB9XG5cbiAgcHVibGljIGdldENsaW1iUG9pbnQoZm9vdFNxdWFyZTogbnVtYmVyLCB0OiBudW1iZXIpOiBUSFJFRS5WZWN0b3IzIHtcbiAgICBjb25zdCBpbnN0ID0gdGhpcy5pbnN0YW5jZXMuZ2V0KGZvb3RTcXVhcmUpO1xuICAgIGlmICghaW5zdCkgcmV0dXJuIG5ldyBUSFJFRS5WZWN0b3IzKCk7XG4gICAgY29uc3QgY2xhbXBlZCA9IE1hdGgubWF4KDAsIE1hdGgubWluKDEsIHQpKTtcbiAgICBjb25zdCBwID0gaW5zdC5zdGFydFBvcy5jbG9uZSgpLmxlcnAoaW5zdC5lbmRQb3MsIGNsYW1wZWQpO1xuICAgIC8vIFN1YnRsZSBob3AgYXJjIHBlciBydW5nIHdoaWxlIGNsaW1iaW5nXG4gICAgY29uc3QgcnVuZ0JvdW5jZSA9IE1hdGguYWJzKE1hdGguc2luKGNsYW1wZWQgKiBpbnN0LnJ1bmdDb3VudCAqIE1hdGguUEkpKSAqIDAuMDk7XG4gICAgcC55ICs9IDAuMDkgKyBydW5nQm91bmNlO1xuICAgIHJldHVybiBwO1xuICB9XG5cbiAgcHJpdmF0ZSBidWlsZExhZGRlcihcbiAgICBkZWY6IExhZGRlckRlZixcbiAgICByYWlsTWF0OiBUSFJFRS5NYXRlcmlhbCxcbiAgICBydW5nTWF0OiBUSFJFRS5NYXRlcmlhbCxcbiAgICBsYXNoaW5nTWF0OiBUSFJFRS5NYXRlcmlhbFxuICApOiBMYWRkZXIzREluc3RhbmNlIHtcbiAgICBjb25zdCBsYWRkZXJHcm91cCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICAgIGxhZGRlckdyb3VwLm5hbWUgPSBgTGFkZGVyXyR7ZGVmLmZvb3R9XyR7ZGVmLnRvcH1gO1xuXG4gICAgLy8gRm9vdCByZXN0cyBzbGlnaHRseSBsb3dlciwgdG9wIHJlc3RzIHNsaWdodGx5IGhpZ2hlciBmb3IgcmVhbGlzdGljIDNEIGRlcHRoXG4gICAgY29uc3Qgc3RhcnRQb3MgPSBnZXRTcXVhcmVXb3JsZFBvcyhkZWYuZm9vdCwgMC4wNik7XG4gICAgY29uc3QgZW5kUG9zID0gZ2V0U3F1YXJlV29ybGRQb3MoZGVmLnRvcCwgMC4xNCk7XG5cbiAgICBjb25zdCBkZWx0YSA9IG5ldyBUSFJFRS5WZWN0b3IzKCkuc3ViVmVjdG9ycyhlbmRQb3MsIHN0YXJ0UG9zKTtcbiAgICBjb25zdCBsZW5ndGggPSBkZWx0YS5sZW5ndGgoKTtcbiAgICBjb25zdCBtaWQgPSBzdGFydFBvcy5jbG9uZSgpLmFkZChlbmRQb3MpLm11bHRpcGx5U2NhbGFyKDAuNSk7XG5cbiAgICBjb25zdCBkaXIgPSBkZWx0YS5jbG9uZSgpLm5vcm1hbGl6ZSgpO1xuICAgIGNvbnN0IHVwID0gbmV3IFRIUkVFLlZlY3RvcjMoMCwgMSwgMCk7XG4gICAgY29uc3QgcmlnaHQgPSBuZXcgVEhSRUUuVmVjdG9yMygpLmNyb3NzVmVjdG9ycyhkaXIsIHVwKS5ub3JtYWxpemUoKTtcblxuICAgIGNvbnN0IGhhbGZXaWR0aCA9IDAuMjE7XG4gICAgY29uc3QgcmFpbFJhZGl1cyA9IDAuMDMyO1xuXG4gICAgLy8gQnVpbGQgb3JpZW50YXRpb24gcXVhdGVybmlvbiBzbyBsb2NhbCArWSBhbGlnbnMgd2l0aCBsYWRkZXIgZGlyZWN0aW9uXG4gICAgY29uc3QgcXVhdCA9IG5ldyBUSFJFRS5RdWF0ZXJuaW9uKCkuc2V0RnJvbVVuaXRWZWN0b3JzKG5ldyBUSFJFRS5WZWN0b3IzKDAsIDEsIDApLCBkaXIpO1xuXG4gICAgLy8gVHdvIGNhcnZlZCB3b29kZW4vYmFtYm9vIHNpZGUgcmFpbHNcbiAgICBjb25zdCByYWlsR2VvID0gbmV3IFRIUkVFLkN5bGluZGVyR2VvbWV0cnkocmFpbFJhZGl1cywgcmFpbFJhZGl1cyAqIDEuMDYsIGxlbmd0aCArIDAuMTYsIDEwKTtcbiAgICBmb3IgKGNvbnN0IHNpZGUgb2YgWy0xLCAxXSkge1xuICAgICAgY29uc3QgcmFpbCA9IG5ldyBUSFJFRS5NZXNoKHJhaWxHZW8sIHJhaWxNYXQpO1xuICAgICAgcmFpbC5wb3NpdGlvbi5jb3B5KG1pZCkuYWRkU2NhbGVkVmVjdG9yKHJpZ2h0LCBzaWRlICogaGFsZldpZHRoKTtcbiAgICAgIHJhaWwucXVhdGVybmlvbi5jb3B5KHF1YXQpO1xuICAgICAgcmFpbC5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICAgIHJhaWwucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgICBsYWRkZXJHcm91cC5hZGQocmFpbCk7XG4gICAgfVxuXG4gICAgLy8gRXZlbmx5IHNwYWNlZCAzRCBydW5ncyArIHR3aW5lIGxhc2hpbmdzIGF0IGVhY2ggcmFpbCBqdW5jdGlvblxuICAgIGNvbnN0IHJ1bmdTcGFjaW5nID0gMC4zNjtcbiAgICBjb25zdCBydW5nQ291bnQgPSBNYXRoLm1heCg0LCBNYXRoLmZsb29yKGxlbmd0aCAvIHJ1bmdTcGFjaW5nKSk7XG4gICAgY29uc3QgcnVuZ0dlbyA9IG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KDAuMDIyLCAwLjAyMiwgaGFsZldpZHRoICogMi4xOCwgOCk7XG4gICAgY29uc3QgcnVuZ1F1YXQgPSBuZXcgVEhSRUUuUXVhdGVybmlvbigpLnNldEZyb21Vbml0VmVjdG9ycyhuZXcgVEhSRUUuVmVjdG9yMygwLCAxLCAwKSwgcmlnaHQpO1xuICAgIGNvbnN0IGxhc2hHZW8gPSBuZXcgVEhSRUUuVG9ydXNHZW9tZXRyeShyYWlsUmFkaXVzICogMS4xNSwgMC4wMTIsIDYsIDEyKTtcblxuICAgIGZvciAobGV0IGkgPSAxOyBpIDw9IHJ1bmdDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBmcmFjID0gaSAvIChydW5nQ291bnQgKyAxKTtcbiAgICAgIGNvbnN0IHBvcyA9IHN0YXJ0UG9zLmNsb25lKCkubGVycChlbmRQb3MsIGZyYWMpO1xuICAgICAgcG9zLnkgPSBNYXRoLm1heChCT0FSRF9TVVJGQUNFX1kgKyAwLjA0NSwgcG9zLnkpO1xuXG4gICAgICBjb25zdCBydW5nID0gbmV3IFRIUkVFLk1lc2gocnVuZ0dlbywgcnVuZ01hdCk7XG4gICAgICBydW5nLnBvc2l0aW9uLmNvcHkocG9zKTtcbiAgICAgIHJ1bmcucXVhdGVybmlvbi5jb3B5KHJ1bmdRdWF0KTtcbiAgICAgIHJ1bmcuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgICBydW5nLnJlY2VpdmVTaGFkb3cgPSB0cnVlO1xuICAgICAgbGFkZGVyR3JvdXAuYWRkKHJ1bmcpO1xuXG4gICAgICAvLyBCaW5kaW5ncyBvbiBib3RoIHJhaWxzXG4gICAgICBmb3IgKGNvbnN0IHNpZGUgb2YgWy0xLCAxXSkge1xuICAgICAgICBjb25zdCBsYXNoID0gbmV3IFRIUkVFLk1lc2gobGFzaEdlbywgbGFzaGluZ01hdCk7XG4gICAgICAgIGxhc2gucG9zaXRpb24uY29weShwb3MpLmFkZFNjYWxlZFZlY3RvcihyaWdodCwgc2lkZSAqIGhhbGZXaWR0aCk7XG4gICAgICAgIGxhc2gucXVhdGVybmlvbi5jb3B5KHF1YXQpO1xuICAgICAgICBsYWRkZXJHcm91cC5hZGQobGFzaCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIGRlZixcbiAgICAgIGdyb3VwOiBsYWRkZXJHcm91cCxcbiAgICAgIHN0YXJ0UG9zLFxuICAgICAgZW5kUG9zLFxuICAgICAgcnVuZ0NvdW50LFxuICAgIH07XG4gIH1cbn1cbiIsICJpbXBvcnQgKiBhcyBUSFJFRSBmcm9tICd0aHJlZSc7XG5pbXBvcnQgeyBCT0FSRF9TVVJGQUNFX1ksIGdldFNxdWFyZVdvcmxkUG9zLCBTTkFLRVMgfSBmcm9tICcuLi9ib2FyZERhdGEnO1xuaW1wb3J0IHsgU25ha2VEZWYgfSBmcm9tICcuLi90eXBlcyc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgU25ha2UzREluc3RhbmNlIHtcbiAgZGVmOiBTbmFrZURlZjtcbiAgZ3JvdXA6IFRIUkVFLkdyb3VwO1xuICBjdXJ2ZTogVEhSRUUuQ2F0bXVsbFJvbUN1cnZlMztcbiAgYm9keU1lc2g6IFRIUkVFLk1lc2g7XG4gIGJvZHlHZW86IFRIUkVFLkJ1ZmZlckdlb21ldHJ5O1xuICBoZWFkR3JvdXA6IFRIUkVFLkdyb3VwO1xuICBqYXdHcm91cDogVEhSRUUuR3JvdXA7XG4gIHRvbmd1ZU1lc2g6IFRIUkVFLk1lc2g7XG4gIC8vIFByZWNvbXB1dGVkIHR1YnVsYXIgZnJhbWUgZGF0YSBmb3IgZmFzdCByZWFsLXRpbWUgc3dhbGxvd2luZyBidWxnZSBkZWZvcm1hdGlvblxuICB0dWJ1bGFyU2VnczogbnVtYmVyO1xuICByYWRpYWxTZWdzOiBudW1iZXI7XG4gIHNwaW5lUG9pbnRzOiBUSFJFRS5WZWN0b3IzW107XG4gIHNwaW5lTm9ybWFsczogVEhSRUUuVmVjdG9yM1tdO1xuICBzcGluZUJpbm9ybWFsczogVEhSRUUuVmVjdG9yM1tdO1xuICBiYXNlUmFkaWk6IG51bWJlcltdO1xuICAvLyBBbmltYXRpb24gc3RhdGVzXG4gIGJ1bGdlVDogbnVtYmVyOyAvLyAtMSA9IGluYWN0aXZlLCAwLi4xID0gY29pbiB0cmF2ZWxpbmcgaGVhZCAtPiB0YWlsXG4gIGJ1bGdlU3RyZW5ndGg6IG51bWJlcjtcbiAgamF3T3BlbjogbnVtYmVyOyAvLyAwLi4xXG4gIGJhc2VIZWFkUG9zOiBUSFJFRS5WZWN0b3IzO1xuICBwaGFzZU9mZnNldDogbnVtYmVyO1xufVxuXG5mdW5jdGlvbiBjcmVhdGVTbmFrZVNjYWxlVGV4dHVyZShwcmltYXJ5SGV4OiBudW1iZXIsIHNlY29uZGFyeUhleDogbnVtYmVyLCBiZWxseUhleDogbnVtYmVyKTogVEhSRUUuQ2FudmFzVGV4dHVyZSB7XG4gIGNvbnN0IGMgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdjYW52YXMnKTtcbiAgYy53aWR0aCA9IDI1NjtcbiAgYy5oZWlnaHQgPSAyNTY7XG4gIGNvbnN0IGN0eCA9IGMuZ2V0Q29udGV4dCgnMmQnKSE7XG5cbiAgY29uc3QgcENvbCA9IG5ldyBUSFJFRS5Db2xvcihwcmltYXJ5SGV4KTtcbiAgY29uc3Qgc0NvbCA9IG5ldyBUSFJFRS5Db2xvcihzZWNvbmRhcnlIZXgpO1xuICBjb25zdCBiQ29sID0gbmV3IFRIUkVFLkNvbG9yKGJlbGx5SGV4KTtcblxuICAvLyBCYXNlIGdyYWRpZW50IChiZWxseSBhbG9uZyBib3R0b20gZWRnZSwgZG9yc2FsIHNjYWxlcyBhbG9uZyBtaWRkbGUvdG9wKVxuICBjb25zdCBncmFkID0gY3R4LmNyZWF0ZUxpbmVhckdyYWRpZW50KDAsIDAsIDAsIDI1Nik7XG4gIGdyYWQuYWRkQ29sb3JTdG9wKDAuMCwgJyMnICsgcENvbC5nZXRIZXhTdHJpbmcoKSk7XG4gIGdyYWQuYWRkQ29sb3JTdG9wKDAuMzgsICcjJyArIHBDb2wuY2xvbmUoKS5tdWx0aXBseVNjYWxhcigwLjgyKS5nZXRIZXhTdHJpbmcoKSk7XG4gIGdyYWQuYWRkQ29sb3JTdG9wKDAuNTUsICcjJyArIGJDb2wuZ2V0SGV4U3RyaW5nKCkpO1xuICBncmFkLmFkZENvbG9yU3RvcCgwLjcyLCAnIycgKyBwQ29sLmNsb25lKCkubXVsdGlwbHlTY2FsYXIoMC44MikuZ2V0SGV4U3RyaW5nKCkpO1xuICBncmFkLmFkZENvbG9yU3RvcCgxLjAsICcjJyArIHBDb2wuZ2V0SGV4U3RyaW5nKCkpO1xuICBjdHguZmlsbFN0eWxlID0gZ3JhZDtcbiAgY3R4LmZpbGxSZWN0KDAsIDAsIDI1NiwgMjU2KTtcblxuICAvLyBEaWFtb25kIC8gY2hldnJvbiB0ZW1wbGUgc2VycGVudCBzY2FsZSBwYXR0ZXJuXG4gIGNvbnN0IGNvbHMgPSAxMDtcbiAgY29uc3Qgcm93cyA9IDg7XG4gIGNvbnN0IGN3ID0gMjU2IC8gY29scztcbiAgY29uc3QgY2ggPSAyNTYgLyByb3dzO1xuXG4gIGZvciAobGV0IHIgPSAwOyByIDwgcm93czsgcisrKSB7XG4gICAgZm9yIChsZXQgY29sID0gMDsgY29sIDwgY29sczsgY29sKyspIHtcbiAgICAgIGNvbnN0IGN4ID0gKGNvbCArIChyICUgMiA9PT0gMCA/IDAuNSA6IDApKSAqIGN3O1xuICAgICAgY29uc3QgY3kgPSAociArIDAuNSkgKiBjaDtcbiAgICAgIGN0eC5iZWdpblBhdGgoKTtcbiAgICAgIGN0eC5tb3ZlVG8oY3gsIGN5IC0gY2ggKiAwLjQ4KTtcbiAgICAgIGN0eC5saW5lVG8oY3ggKyBjdyAqIDAuNDgsIGN5KTtcbiAgICAgIGN0eC5saW5lVG8oY3gsIGN5ICsgY2ggKiAwLjQ4KTtcbiAgICAgIGN0eC5saW5lVG8oY3ggLSBjdyAqIDAuNDgsIGN5KTtcbiAgICAgIGN0eC5jbG9zZVBhdGgoKTtcblxuICAgICAgLy8gQWx0ZXJuYXRpbmcgZGlhbW9uZCBhY2NlbnQgbWFya3MgYWxvbmcgZG9yc2FsIHJpZGdlXG4gICAgICBpZiAoKHIgPT09IDAgfHwgciA9PT0gMSB8fCByID09PSA2IHx8IHIgPT09IDcpICYmIChjb2wgKyByKSAlIDIgPT09IDApIHtcbiAgICAgICAgY3R4LmZpbGxTdHlsZSA9ICcjJyArIHNDb2wuZ2V0SGV4U3RyaW5nKCk7XG4gICAgICAgIGN0eC5nbG9iYWxBbHBoYSA9IDAuNzI7XG4gICAgICAgIGN0eC5maWxsKCk7XG4gICAgICB9XG4gICAgICBjdHguZ2xvYmFsQWxwaGEgPSAwLjMyO1xuICAgICAgY3R4LnN0cm9rZVN0eWxlID0gJyMxYjExMDYnO1xuICAgICAgY3R4LmxpbmVXaWR0aCA9IDEuNjtcbiAgICAgIGN0eC5zdHJva2UoKTtcbiAgICB9XG4gIH1cbiAgY3R4Lmdsb2JhbEFscGhhID0gMS4wO1xuXG4gIGNvbnN0IHRleCA9IG5ldyBUSFJFRS5DYW52YXNUZXh0dXJlKGMpO1xuICB0ZXguY29sb3JTcGFjZSA9IFRIUkVFLlNSR0JDb2xvclNwYWNlO1xuICB0ZXgud3JhcFMgPSBUSFJFRS5SZXBlYXRXcmFwcGluZztcbiAgdGV4LndyYXBUID0gVEhSRUUuUmVwZWF0V3JhcHBpbmc7XG4gIHRleC5yZXBlYXQuc2V0KDksIDEpO1xuICB0ZXguYW5pc290cm9weSA9IDQ7XG4gIHJldHVybiB0ZXg7XG59XG5cbmV4cG9ydCBjbGFzcyBTbmFrZXMzRE1hbmFnZXIge1xuICBwdWJsaWMgcmVhZG9ubHkgZ3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgcHJpdmF0ZSBpbnN0YW5jZXMgPSBuZXcgTWFwPG51bWJlciwgU25ha2UzREluc3RhbmNlPigpO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHRoaXMuZ3JvdXAubmFtZSA9ICdTbmFrZXMzRCc7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBTTkFLRVMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGluc3QgPSB0aGlzLmJ1aWxkU25ha2UoU05BS0VTW2ldLCBpKTtcbiAgICAgIHRoaXMuaW5zdGFuY2VzLnNldChTTkFLRVNbaV0uaGVhZCwgaW5zdCk7XG4gICAgICB0aGlzLmdyb3VwLmFkZChpbnN0Lmdyb3VwKTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgZ2V0U25ha2VCeUhlYWQoaGVhZFNxdWFyZTogbnVtYmVyKTogU25ha2UzREluc3RhbmNlIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5pbnN0YW5jZXMuZ2V0KGhlYWRTcXVhcmUpO1xuICB9XG5cbiAgcHJpdmF0ZSBidWlsZFNuYWtlKGRlZjogU25ha2VEZWYsIGluZGV4OiBudW1iZXIpOiBTbmFrZTNESW5zdGFuY2Uge1xuICAgIGNvbnN0IHNuYWtlR3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICBzbmFrZUdyb3VwLm5hbWUgPSBgU25ha2VfJHtkZWYuaGVhZH1fJHtkZWYudGFpbH1gO1xuXG4gICAgLy8gQnVpbGQgb3JnYW5pYyBjdXJ2ZWQgcGF0aCBmcm9tIGhlYWQgLT4gdmlhU3F1YXJlcyAtPiB0YWlsXG4gICAgY29uc3QgaGVhZFBvcyA9IGdldFNxdWFyZVdvcmxkUG9zKGRlZi5oZWFkLCAwLjI4KTtcbiAgICBjb25zdCB0YWlsUG9zID0gZ2V0U3F1YXJlV29ybGRQb3MoZGVmLnRhaWwsIDAuMDUpO1xuXG4gICAgY29uc3QgY3RybFB0czogVEhSRUUuVmVjdG9yM1tdID0gW2hlYWRQb3MuY2xvbmUoKV07XG4gICAgaWYgKGRlZi52aWFTcXVhcmVzICYmIGRlZi52aWFTcXVhcmVzLmxlbmd0aCA+IDApIHtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZGVmLnZpYVNxdWFyZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgcCA9IGdldFNxdWFyZVdvcmxkUG9zKGRlZi52aWFTcXVhcmVzW2ldLCAwLjE0KTtcbiAgICAgICAgLy8gR2VudGxlIGxhdGVyYWwgUy13YXZlIG9mZnNldCBzbyB0aGUgc2VycGVudCB1bmR1bGF0ZXMgb3JnYW5pY2FsbHlcbiAgICAgICAgY29uc3Qgc2lnbiA9IGkgJSAyID09PSAwID8gMSA6IC0xO1xuICAgICAgICBwLnggKz0gc2lnbiAqIDAuMTY7XG4gICAgICAgIGN0cmxQdHMucHVzaChwKTtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgLy8gU2hvcnQgc25ha2U6IGluc2VydCB0d28gbmF0dXJhbCBTLWN1cnZlIGluZmxlY3Rpb24gcG9pbnRzXG4gICAgICBjb25zdCBkaXIgPSBuZXcgVEhSRUUuVmVjdG9yMygpLnN1YlZlY3RvcnModGFpbFBvcywgaGVhZFBvcyk7XG4gICAgICBjb25zdCBwZXJwID0gbmV3IFRIUkVFLlZlY3RvcjMoLWRpci56LCAwLCBkaXIueCkubm9ybWFsaXplKCk7XG4gICAgICBjb25zdCBzd2F5ID0gTWF0aC5taW4oMC40NSwgZGlyLmxlbmd0aCgpICogMC4yMik7XG4gICAgICBjb25zdCBwMSA9IGhlYWRQb3MuY2xvbmUoKS5sZXJwKHRhaWxQb3MsIDAuMzMpLmFkZFNjYWxlZFZlY3RvcihwZXJwLCBzd2F5KTtcbiAgICAgIHAxLnkgPSBCT0FSRF9TVVJGQUNFX1kgKyAwLjE1O1xuICAgICAgY29uc3QgcDIgPSBoZWFkUG9zLmNsb25lKCkubGVycCh0YWlsUG9zLCAwLjY4KS5hZGRTY2FsZWRWZWN0b3IocGVycCwgLXN3YXkgKiAwLjg1KTtcbiAgICAgIHAyLnkgPSBCT0FSRF9TVVJGQUNFX1kgKyAwLjExO1xuICAgICAgY3RybFB0cy5wdXNoKHAxLCBwMik7XG4gICAgfVxuICAgIGN0cmxQdHMucHVzaCh0YWlsUG9zLmNsb25lKCkpO1xuXG4gICAgY29uc3QgY3VydmUgPSBuZXcgVEhSRUUuQ2F0bXVsbFJvbUN1cnZlMyhjdHJsUHRzLCBmYWxzZSwgJ2NhdG11bGxyb20nLCAwLjUpO1xuICAgIGNvbnN0IGN1cnZlTGVuID0gY3VydmUuZ2V0TGVuZ3RoKCk7XG5cbiAgICBjb25zdCB0dWJ1bGFyU2VncyA9IE1hdGgubWF4KDM2LCBNYXRoLm1pbig5NiwgTWF0aC5yb3VuZChjdXJ2ZUxlbiAqIDEwKSkpO1xuICAgIGNvbnN0IHJhZGlhbFNlZ3MgPSAxMjtcblxuICAgIGNvbnN0IHNwaW5lUG9pbnRzOiBUSFJFRS5WZWN0b3IzW10gPSBbXTtcbiAgICBjb25zdCBzcGluZU5vcm1hbHM6IFRIUkVFLlZlY3RvcjNbXSA9IFtdO1xuICAgIGNvbnN0IHNwaW5lQmlub3JtYWxzOiBUSFJFRS5WZWN0b3IzW10gPSBbXTtcbiAgICBjb25zdCBiYXNlUmFkaWk6IG51bWJlcltdID0gW107XG5cbiAgICBjb25zdCBmcmFtZXMgPSBjdXJ2ZS5jb21wdXRlRnJlbmV0RnJhbWVzKHR1YnVsYXJTZWdzLCBmYWxzZSk7XG4gICAgY29uc3QgbWF4UmFkaXVzID0gZGVmLmhvb2RlZCA/IDAuMTQ1IDogMC4xMDU7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8PSB0dWJ1bGFyU2VnczsgaSsrKSB7XG4gICAgICBjb25zdCB0ID0gaSAvIHR1YnVsYXJTZWdzO1xuICAgICAgY29uc3QgcHQgPSBjdXJ2ZS5nZXRQb2ludEF0KHQpO1xuICAgICAgLy8gS2VlcCBzZXJwZW50IHJlc3RpbmcgbmF0dXJhbGx5IG9uIGJvYXJkIHdpdGggc2xpZ2h0IHJhaXNlZCBuZWNrIG5lYXIgaGVhZFxuICAgICAgY29uc3QgbmVja0xpZnQgPSBNYXRoLmV4cCgtdCAqIDE0KSAqIChkZWYuaG9vZGVkID8gMC4yNiA6IDAuMTQpO1xuICAgICAgY29uc3QgcmFkaXVzID0gbWF4UmFkaXVzICogKDAuMzUgKyAwLjY1ICogTWF0aC5zaW4oTWF0aC5wb3coMSAtIHQsIDAuNzIpICogTWF0aC5QSSAqIDAuODIpKSAqICgxIC0gMC44MiAqIE1hdGgucG93KHQsIDIuMikpO1xuICAgICAgY29uc3QgY2xhbXBlZFIgPSBNYXRoLm1heCgwLjAxOCwgcmFkaXVzKTtcbiAgICAgIHB0LnkgPSBCT0FSRF9TVVJGQUNFX1kgKyBjbGFtcGVkUiAqIDAuODggKyBuZWNrTGlmdDtcblxuICAgICAgc3BpbmVQb2ludHMucHVzaChwdCk7XG4gICAgICBzcGluZU5vcm1hbHMucHVzaChmcmFtZXMubm9ybWFsc1tpXS5jbG9uZSgpKTtcbiAgICAgIHNwaW5lQmlub3JtYWxzLnB1c2goZnJhbWVzLmJpbm9ybWFsc1tpXS5jbG9uZSgpKTtcbiAgICAgIGJhc2VSYWRpaS5wdXNoKGNsYW1wZWRSKTtcbiAgICB9XG5cbiAgICAvLyBCdWlsZCBkZWZvcm1hYmxlIHR1YmUgQnVmZmVyR2VvbWV0cnlcbiAgICBjb25zdCB2ZXJ0Q291bnQgPSAodHVidWxhclNlZ3MgKyAxKSAqIChyYWRpYWxTZWdzICsgMSk7XG4gICAgY29uc3QgcG9zaXRpb25zID0gbmV3IEZsb2F0MzJBcnJheSh2ZXJ0Q291bnQgKiAzKTtcbiAgICBjb25zdCB1dnMgPSBuZXcgRmxvYXQzMkFycmF5KHZlcnRDb3VudCAqIDIpO1xuICAgIGNvbnN0IGluZGljZXM6IG51bWJlcltdID0gW107XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8PSB0dWJ1bGFyU2VnczsgaSsrKSB7XG4gICAgICBjb25zdCB1ID0gaSAvIHR1YnVsYXJTZWdzO1xuICAgICAgZm9yIChsZXQgaiA9IDA7IGogPD0gcmFkaWFsU2VnczsgaisrKSB7XG4gICAgICAgIGNvbnN0IHYgPSBqIC8gcmFkaWFsU2VncztcbiAgICAgICAgY29uc3QgaWR4ID0gaSAqIChyYWRpYWxTZWdzICsgMSkgKyBqO1xuICAgICAgICB1dnNbaWR4ICogMl0gPSB1O1xuICAgICAgICB1dnNbaWR4ICogMiArIDFdID0gdjtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHR1YnVsYXJTZWdzOyBpKyspIHtcbiAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgcmFkaWFsU2VnczsgaisrKSB7XG4gICAgICAgIGNvbnN0IGEgPSBpICogKHJhZGlhbFNlZ3MgKyAxKSArIGo7XG4gICAgICAgIGNvbnN0IGIgPSAoaSArIDEpICogKHJhZGlhbFNlZ3MgKyAxKSArIGo7XG4gICAgICAgIGNvbnN0IGMgPSAoaSArIDEpICogKHJhZGlhbFNlZ3MgKyAxKSArIChqICsgMSk7XG4gICAgICAgIGNvbnN0IGQgPSBpICogKHJhZGlhbFNlZ3MgKyAxKSArIChqICsgMSk7XG4gICAgICAgIGluZGljZXMucHVzaChhLCBiLCBkKTtcbiAgICAgICAgaW5kaWNlcy5wdXNoKGIsIGMsIGQpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IGJvZHlHZW8gPSBuZXcgVEhSRUUuQnVmZmVyR2VvbWV0cnkoKTtcbiAgICBib2R5R2VvLnNldEF0dHJpYnV0ZSgncG9zaXRpb24nLCBuZXcgVEhSRUUuQnVmZmVyQXR0cmlidXRlKHBvc2l0aW9ucywgMykpO1xuICAgIGJvZHlHZW8uc2V0QXR0cmlidXRlKCd1dicsIG5ldyBUSFJFRS5CdWZmZXJBdHRyaWJ1dGUodXZzLCAyKSk7XG4gICAgYm9keUdlby5zZXRJbmRleChpbmRpY2VzKTtcblxuICAgIGNvbnN0IHNjYWxlVGV4ID0gY3JlYXRlU25ha2VTY2FsZVRleHR1cmUoZGVmLmNvbG9yUHJpbWFyeSwgZGVmLmNvbG9yU2Vjb25kYXJ5LCBkZWYuYmVsbHlDb2xvcik7XG4gICAgY29uc3QgYm9keU1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBtYXA6IHNjYWxlVGV4LFxuICAgICAgcm91Z2huZXNzOiAwLjM0LFxuICAgICAgbWV0YWxuZXNzOiAwLjE0LFxuICAgIH0pO1xuXG4gICAgY29uc3QgYm9keU1lc2ggPSBuZXcgVEhSRUUuTWVzaChib2R5R2VvLCBib2R5TWF0KTtcbiAgICBib2R5TWVzaC5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICBib2R5TWVzaC5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgICBzbmFrZUdyb3VwLmFkZChib2R5TWVzaCk7XG5cbiAgICAvLyBTY3VscHRlZCAzRCBIZWFkICsgQ29icmEgSG9vZCArIEFydGljdWxhdGVkIFN3YWxsb3dpbmcgSmF3XG4gICAgY29uc3QgaGVhZEdyb3VwID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gICAgY29uc3QgaGVhZEJhc2VQb3MgPSBzcGluZVBvaW50c1swXS5jbG9uZSgpO1xuICAgIGhlYWRHcm91cC5wb3NpdGlvbi5jb3B5KGhlYWRCYXNlUG9zKTtcblxuICAgIC8vIEZhY2UgZm9yd2FyZCBvcHBvc2l0ZSB0byBpbml0aWFsIG5lY2sgdGFuZ2VudCAobG9va2luZyBzbGlnaHRseSB1cHdhcmQvb3V0d2FyZClcbiAgICBjb25zdCBuZWNrVGFuZ2VudCA9IG5ldyBUSFJFRS5WZWN0b3IzKCkuc3ViVmVjdG9ycyhzcGluZVBvaW50c1swXSwgc3BpbmVQb2ludHNbMl0pLm5vcm1hbGl6ZSgpO1xuICAgIGNvbnN0IHlhdyA9IE1hdGguYXRhbjIobmVja1RhbmdlbnQueCwgbmVja1RhbmdlbnQueik7XG4gICAgaGVhZEdyb3VwLnJvdGF0aW9uLnkgPSB5YXc7XG5cbiAgICBjb25zdCBoZWFkU2NhbGUgPSBkZWYuaG9vZGVkID8gMS4yOCA6IDAuOTQ7XG5cbiAgICBjb25zdCBoZWFkTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgIGNvbG9yOiBkZWYuY29sb3JQcmltYXJ5LFxuICAgICAgcm91Z2huZXNzOiAwLjMyLFxuICAgICAgbWV0YWxuZXNzOiAwLjE4LFxuICAgIH0pO1xuICAgIGNvbnN0IGFjY2VudE1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBjb2xvcjogZGVmLmNvbG9yU2Vjb25kYXJ5LFxuICAgICAgcm91Z2huZXNzOiAwLjM4LFxuICAgICAgbWV0YWxuZXNzOiAwLjI1LFxuICAgIH0pO1xuICAgIGNvbnN0IG1vdXRoSW5uZXJNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgY29sb3I6IDB4N2ExMjFiLFxuICAgICAgcm91Z2huZXNzOiAwLjY1LFxuICAgIH0pO1xuXG4gICAgLy8gVXBwZXIgc2t1bGwgLyBzbm91dFxuICAgIGNvbnN0IHNrdWxsR2VvID0gbmV3IFRIUkVFLlNwaGVyZUdlb21ldHJ5KDAuMTUgKiBoZWFkU2NhbGUsIDE2LCAxMik7XG4gICAgc2t1bGxHZW8uc2NhbGUoMS4wOCwgMC42NSwgMS40OCk7XG4gICAgY29uc3Qgc2t1bGwgPSBuZXcgVEhSRUUuTWVzaChza3VsbEdlbywgaGVhZE1hdCk7XG4gICAgc2t1bGwucG9zaXRpb24uc2V0KDAsIDAuMDQ1ICogaGVhZFNjYWxlLCAwLjA4ICogaGVhZFNjYWxlKTtcbiAgICBza3VsbC5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICBoZWFkR3JvdXAuYWRkKHNrdWxsKTtcblxuICAgIC8vIElubmVyIGNyaW1zb24gbW91dGggY2F2aXR5ICh2aXNpYmxlIHdoZW4gamF3IG9wZW5zIHRvIHN3YWxsb3chKVxuICAgIGNvbnN0IGNhdml0eUdlbyA9IG5ldyBUSFJFRS5TcGhlcmVHZW9tZXRyeSgwLjExICogaGVhZFNjYWxlLCAxMiwgMTApO1xuICAgIGNhdml0eUdlby5zY2FsZSgwLjk1LCAwLjU1LCAxLjE1KTtcbiAgICBjb25zdCBjYXZpdHkgPSBuZXcgVEhSRUUuTWVzaChjYXZpdHlHZW8sIG1vdXRoSW5uZXJNYXQpO1xuICAgIGNhdml0eS5wb3NpdGlvbi5zZXQoMCwgMC4wMSAqIGhlYWRTY2FsZSwgMC4wNyAqIGhlYWRTY2FsZSk7XG4gICAgaGVhZEdyb3VwLmFkZChjYXZpdHkpO1xuXG4gICAgLy8gQXJ0aWN1bGF0ZWQgTG93ZXIgSmF3IHBpdm90XG4gICAgY29uc3QgamF3R3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICBqYXdHcm91cC5wb3NpdGlvbi5zZXQoMCwgLTAuMDEgKiBoZWFkU2NhbGUsIDAuMCk7XG4gICAgY29uc3QgamF3R2VvID0gbmV3IFRIUkVFLlNwaGVyZUdlb21ldHJ5KDAuMTIgKiBoZWFkU2NhbGUsIDE0LCAxMCk7XG4gICAgamF3R2VvLnNjYWxlKDAuOTUsIDAuNDIsIDEuMzgpO1xuICAgIGNvbnN0IGphd01lc2ggPSBuZXcgVEhSRUUuTWVzaChqYXdHZW8sIGFjY2VudE1hdCk7XG4gICAgamF3TWVzaC5wb3NpdGlvbi5zZXQoMCwgLTAuMDIgKiBoZWFkU2NhbGUsIDAuMDkgKiBoZWFkU2NhbGUpO1xuICAgIGphd0dyb3VwLmFkZChqYXdNZXNoKTtcblxuICAgIC8vIFR3byB0aW55IHBlYXJseSBmYW5ncyBvbiB1cHBlciBqYXdcbiAgICBjb25zdCBmYW5nR2VvID0gbmV3IFRIUkVFLkNvbmVHZW9tZXRyeSgwLjAxNCAqIGhlYWRTY2FsZSwgMC4wNjUgKiBoZWFkU2NhbGUsIDYpO1xuICAgIGNvbnN0IGZhbmdNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoeyBjb2xvcjogMHhmZmY4ZTcsIHJvdWdobmVzczogMC4yNSB9KTtcbiAgICBmb3IgKGNvbnN0IHN4IG9mIFstMC4wNjUsIDAuMDY1XSkge1xuICAgICAgY29uc3QgZmFuZyA9IG5ldyBUSFJFRS5NZXNoKGZhbmdHZW8sIGZhbmdNYXQpO1xuICAgICAgZmFuZy5yb3RhdGlvbi54ID0gTWF0aC5QSTtcbiAgICAgIGZhbmcucG9zaXRpb24uc2V0KHN4ICogaGVhZFNjYWxlLCAtMC4wMDUgKiBoZWFkU2NhbGUsIDAuMTggKiBoZWFkU2NhbGUpO1xuICAgICAgaGVhZEdyb3VwLmFkZChmYW5nKTtcbiAgICB9XG4gICAgaGVhZEdyb3VwLmFkZChqYXdHcm91cCk7XG5cbiAgICAvLyBHbG93aW5nIGdvbGRlbi9hbWJlciBleWVzXG4gICAgY29uc3QgZXllTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgIGNvbG9yOiAweGZmZDAyNixcbiAgICAgIGVtaXNzaXZlOiAweDljNDgwMCxcbiAgICAgIGVtaXNzaXZlSW50ZW5zaXR5OiAwLjYsXG4gICAgICByb3VnaG5lc3M6IDAuMTUsXG4gICAgfSk7XG4gICAgY29uc3QgcHVwaWxNYXQgPSBuZXcgVEhSRUUuTWVzaEJhc2ljTWF0ZXJpYWwoeyBjb2xvcjogMHgwYTA2MDQgfSk7XG4gICAgY29uc3QgZXllR2VvID0gbmV3IFRIUkVFLlNwaGVyZUdlb21ldHJ5KDAuMDMyICogaGVhZFNjYWxlLCAxMCwgOCk7XG4gICAgY29uc3QgcHVwaWxHZW8gPSBuZXcgVEhSRUUuU3BoZXJlR2VvbWV0cnkoMC4wMTYgKiBoZWFkU2NhbGUsIDgsIDYpO1xuICAgIGZvciAoY29uc3Qgc3ggb2YgWy0wLjA5NSwgMC4wOTVdKSB7XG4gICAgICBjb25zdCBleWUgPSBuZXcgVEhSRUUuTWVzaChleWVHZW8sIGV5ZU1hdCk7XG4gICAgICBleWUucG9zaXRpb24uc2V0KHN4ICogaGVhZFNjYWxlLCAwLjA4ICogaGVhZFNjYWxlLCAwLjExICogaGVhZFNjYWxlKTtcbiAgICAgIGhlYWRHcm91cC5hZGQoZXllKTtcblxuICAgICAgY29uc3QgcHVwaWwgPSBuZXcgVEhSRUUuTWVzaChwdXBpbEdlbywgcHVwaWxNYXQpO1xuICAgICAgcHVwaWwucG9zaXRpb24uc2V0KHN4ICogaGVhZFNjYWxlICogMS4xMiwgMC4wODIgKiBoZWFkU2NhbGUsIDAuMTMyICogaGVhZFNjYWxlKTtcbiAgICAgIGhlYWRHcm91cC5hZGQocHVwaWwpO1xuICAgIH1cblxuICAgIC8vIEZsYXJlZCBDb2JyYSBIb29kIGZvciBtYWpvciBzZXJwZW50cyAoMTA2LT4xLCA3NS0+MTAsIDU5LT44KVxuICAgIGlmIChkZWYuaG9vZGVkKSB7XG4gICAgICBjb25zdCBob29kR2VvID0gbmV3IFRIUkVFLlNwaGVyZUdlb21ldHJ5KDAuMjcsIDE4LCAxMik7XG4gICAgICBob29kR2VvLnNjYWxlKDEuMTgsIDAuMjQsIDEuMzUpO1xuICAgICAgY29uc3QgaG9vZCA9IG5ldyBUSFJFRS5NZXNoKGhvb2RHZW8sIGFjY2VudE1hdCk7XG4gICAgICBob29kLnBvc2l0aW9uLnNldCgwLCAtMC4wMiwgLTAuMTQpO1xuICAgICAgaG9vZC5yb3RhdGlvbi54ID0gMC4yODtcbiAgICAgIGhvb2QuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgICBoZWFkR3JvdXAuYWRkKGhvb2QpO1xuXG4gICAgICAvLyBUcmFkaXRpb25hbCBzcGVjdGFjbGUgbWFya2luZ3Mgb24gY29icmEgaG9vZFxuICAgICAgY29uc3QgbWFya0dlbyA9IG5ldyBUSFJFRS5Ub3J1c0dlb21ldHJ5KDAuMDU1LCAwLjAxNCwgOCwgMTYpO1xuICAgICAgY29uc3QgbWFya01hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7IGNvbG9yOiAweDNiMTgwOCwgcm91Z2huZXNzOiAwLjUgfSk7XG4gICAgICBmb3IgKGNvbnN0IHN4IG9mIFstMC4xMSwgMC4xMV0pIHtcbiAgICAgICAgY29uc3QgbWFyayA9IG5ldyBUSFJFRS5NZXNoKG1hcmtHZW8sIG1hcmtNYXQpO1xuICAgICAgICBtYXJrLnJvdGF0aW9uLnggPSBNYXRoLlBJIC8gMiArIDAuMjg7XG4gICAgICAgIG1hcmsucG9zaXRpb24uc2V0KHN4LCAwLjA0LCAtMC4xNCk7XG4gICAgICAgIGhlYWRHcm91cC5hZGQobWFyayk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gRm9ya2VkIGNyaW1zb24gdG9uZ3VlXG4gICAgY29uc3QgdG9uZ3VlR2VvID0gbmV3IFRIUkVFLkJveEdlb21ldHJ5KDAuMDIyICogaGVhZFNjYWxlLCAwLjAwOCAqIGhlYWRTY2FsZSwgMC4xOCAqIGhlYWRTY2FsZSk7XG4gICAgY29uc3QgdG9uZ3VlTWF0ID0gbmV3IFRIUkVFLk1lc2hCYXNpY01hdGVyaWFsKHsgY29sb3I6IDB4ZTYxYzJlIH0pO1xuICAgIGNvbnN0IHRvbmd1ZU1lc2ggPSBuZXcgVEhSRUUuTWVzaCh0b25ndWVHZW8sIHRvbmd1ZU1hdCk7XG4gICAgdG9uZ3VlTWVzaC5wb3NpdGlvbi5zZXQoMCwgMC4wMDggKiBoZWFkU2NhbGUsIDAuMjUgKiBoZWFkU2NhbGUpO1xuICAgIGhlYWRHcm91cC5hZGQodG9uZ3VlTWVzaCk7XG5cbiAgICBzbmFrZUdyb3VwLmFkZChoZWFkR3JvdXApO1xuXG4gICAgY29uc3QgaW5zdDogU25ha2UzREluc3RhbmNlID0ge1xuICAgICAgZGVmLFxuICAgICAgZ3JvdXA6IHNuYWtlR3JvdXAsXG4gICAgICBjdXJ2ZSxcbiAgICAgIGJvZHlNZXNoLFxuICAgICAgYm9keUdlbyxcbiAgICAgIGhlYWRHcm91cCxcbiAgICAgIGphd0dyb3VwLFxuICAgICAgdG9uZ3VlTWVzaCxcbiAgICAgIHR1YnVsYXJTZWdzLFxuICAgICAgcmFkaWFsU2VncyxcbiAgICAgIHNwaW5lUG9pbnRzLFxuICAgICAgc3BpbmVOb3JtYWxzLFxuICAgICAgc3BpbmVCaW5vcm1hbHMsXG4gICAgICBiYXNlUmFkaWksXG4gICAgICBidWxnZVQ6IC0xLFxuICAgICAgYnVsZ2VTdHJlbmd0aDogMCxcbiAgICAgIGphd09wZW46IDAsXG4gICAgICBiYXNlSGVhZFBvczogaGVhZEJhc2VQb3MuY2xvbmUoKSxcbiAgICAgIHBoYXNlT2Zmc2V0OiBpbmRleCAqIDEuMTcsXG4gICAgfTtcblxuICAgIHRoaXMudXBkYXRlU25ha2VCb2R5R2VvbWV0cnkoaW5zdCk7XG4gICAgcmV0dXJuIGluc3Q7XG4gIH1cblxuICAvKipcbiAgICogUmVidWlsZHMgdmVydGV4IHBvc2l0aW9ucyBhbG9uZyB0aGUgc2VycGVudCB0dWJlLCBhcHBseWluZyB0aGUgcmVhbC10aW1lXG4gICAqIG11c2N1bGFyIHN3YWxsb3dpbmcgYnVsZ2UgYXQgaW5zdC5idWxnZVQgKDAgPSBoZWFkLCAxID0gdGFpbCkuXG4gICAqL1xuICBwdWJsaWMgdXBkYXRlU25ha2VCb2R5R2VvbWV0cnkoaW5zdDogU25ha2UzREluc3RhbmNlKTogdm9pZCB7XG4gICAgY29uc3QgcG9zQXR0ciA9IGluc3QuYm9keUdlby5nZXRBdHRyaWJ1dGUoJ3Bvc2l0aW9uJykgYXMgVEhSRUUuQnVmZmVyQXR0cmlidXRlO1xuICAgIGNvbnN0IGFyciA9IHBvc0F0dHIuYXJyYXkgYXMgRmxvYXQzMkFycmF5O1xuICAgIGNvbnN0IHsgdHVidWxhclNlZ3MsIHJhZGlhbFNlZ3MsIHNwaW5lUG9pbnRzLCBzcGluZU5vcm1hbHMsIHNwaW5lQmlub3JtYWxzLCBiYXNlUmFkaWksIGJ1bGdlVCwgYnVsZ2VTdHJlbmd0aCB9ID0gaW5zdDtcblxuICAgIGNvbnN0IHNpZ21hID0gMC4wNjU7IC8vIFdpZHRoIG9mIHRoZSBzd2FsbG93ZWQgY29pbiBidWxnZSBhbG9uZyB0aGUgc25ha2VcbiAgICBjb25zdCBpbnYyU2lnMiA9IDEgLyAoMiAqIHNpZ21hICogc2lnbWEpO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPD0gdHVidWxhclNlZ3M7IGkrKykge1xuICAgICAgY29uc3QgdCA9IGkgLyB0dWJ1bGFyU2VncztcbiAgICAgIGNvbnN0IGNlbnRlciA9IHNwaW5lUG9pbnRzW2ldO1xuICAgICAgY29uc3QgTiA9IHNwaW5lTm9ybWFsc1tpXTtcbiAgICAgIGNvbnN0IEIgPSBzcGluZUJpbm9ybWFsc1tpXTtcblxuICAgICAgbGV0IHIgPSBiYXNlUmFkaWlbaV07XG4gICAgICBsZXQgbGlmdFkgPSAwO1xuICAgICAgaWYgKGJ1bGdlVCA+PSAwICYmIGJ1bGdlU3RyZW5ndGggPiAwLjAwMSkge1xuICAgICAgICBjb25zdCBkdCA9IHQgLSBidWxnZVQ7XG4gICAgICAgIGNvbnN0IGdhdXNzID0gTWF0aC5leHAoLWR0ICogZHQgKiBpbnYyU2lnMikgKiBidWxnZVN0cmVuZ3RoO1xuICAgICAgICAvLyBEcmFtYXRpYyB2aXNpYmxlIHN3YWxsb3dpbmcgbHVtcCB0cmF2ZWxpbmcgZG93biB0aGUgc2VycGVudCFcbiAgICAgICAgciArPSBnYXVzcyAqIDAuMjQ7XG4gICAgICAgIGxpZnRZID0gZ2F1c3MgKiAwLjE1O1xuICAgICAgfVxuXG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8PSByYWRpYWxTZWdzOyBqKyspIHtcbiAgICAgICAgY29uc3QgYW5nbGUgPSAoaiAvIHJhZGlhbFNlZ3MpICogTWF0aC5QSSAqIDI7XG4gICAgICAgIGNvbnN0IGNvc0EgPSBNYXRoLmNvcyhhbmdsZSk7XG4gICAgICAgIGNvbnN0IHNpbkEgPSBNYXRoLnNpbihhbmdsZSk7XG5cbiAgICAgICAgY29uc3QgdnggPSBjZW50ZXIueCArIHIgKiAoY29zQSAqIE4ueCArIHNpbkEgKiBCLngpO1xuICAgICAgICBjb25zdCB2eSA9IGNlbnRlci55ICsgbGlmdFkgKyByICogKGNvc0EgKiBOLnkgKyBzaW5BICogQi55KTtcbiAgICAgICAgY29uc3QgdnogPSBjZW50ZXIueiArIHIgKiAoY29zQSAqIE4ueiArIHNpbkEgKiBCLnopO1xuXG4gICAgICAgIGNvbnN0IGlkeCA9IChpICogKHJhZGlhbFNlZ3MgKyAxKSArIGopICogMztcbiAgICAgICAgYXJyW2lkeF0gPSB2eDtcbiAgICAgICAgYXJyW2lkeCArIDFdID0gTWF0aC5tYXgoQk9BUkRfU1VSRkFDRV9ZICsgMC4wMSwgdnkpO1xuICAgICAgICBhcnJbaWR4ICsgMl0gPSB2ejtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBwb3NBdHRyLm5lZWRzVXBkYXRlID0gdHJ1ZTtcbiAgICBpbnN0LmJvZHlHZW8uY29tcHV0ZVZlcnRleE5vcm1hbHMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXQgc3dhbGxvd2luZyBzdGF0ZSBmb3IgYSBzcGVjaWZpYyBzbmFrZSAoY2FsbGVkIGR1cmluZyBzd2FsbG93aW5nIGFuaW1hdGlvbikuXG4gICAqL1xuICBwdWJsaWMgc2V0U3dhbGxvd1N0YXRlKGhlYWRTcXVhcmU6IG51bWJlciwgYnVsZ2VUOiBudW1iZXIsIGJ1bGdlU3RyZW5ndGg6IG51bWJlciwgamF3T3BlbjogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgaW5zdCA9IHRoaXMuaW5zdGFuY2VzLmdldChoZWFkU3F1YXJlKTtcbiAgICBpZiAoIWluc3QpIHJldHVybjtcbiAgICBpbnN0LmJ1bGdlVCA9IGJ1bGdlVDtcbiAgICBpbnN0LmJ1bGdlU3RyZW5ndGggPSBidWxnZVN0cmVuZ3RoO1xuICAgIGluc3QuamF3T3BlbiA9IGphd09wZW47XG4gICAgaW5zdC5qYXdHcm91cC5yb3RhdGlvbi54ID0gamF3T3BlbiAqIDEuMTU7IC8vIFdpZGUgb3BlbiBndWxwaW5nIGphdyFcbiAgICB0aGlzLnVwZGF0ZVNuYWtlQm9keUdlb21ldHJ5KGluc3QpO1xuICB9XG5cbiAgcHVibGljIGdldFNwaW5lUG9pbnQoaGVhZFNxdWFyZTogbnVtYmVyLCB0OiBudW1iZXIpOiBUSFJFRS5WZWN0b3IzIHtcbiAgICBjb25zdCBpbnN0ID0gdGhpcy5pbnN0YW5jZXMuZ2V0KGhlYWRTcXVhcmUpO1xuICAgIGlmICghaW5zdCkgcmV0dXJuIG5ldyBUSFJFRS5WZWN0b3IzKCk7XG4gICAgY29uc3QgY2xhbXBlZCA9IE1hdGgubWF4KDAsIE1hdGgubWluKDEsIHQpKTtcbiAgICBjb25zdCBpZHhGbG9hdCA9IGNsYW1wZWQgKiBpbnN0LnR1YnVsYXJTZWdzO1xuICAgIGNvbnN0IGkwID0gTWF0aC5mbG9vcihpZHhGbG9hdCk7XG4gICAgY29uc3QgaTEgPSBNYXRoLm1pbihpbnN0LnR1YnVsYXJTZWdzLCBpMCArIDEpO1xuICAgIGNvbnN0IGZyYWMgPSBpZHhGbG9hdCAtIGkwO1xuICAgIHJldHVybiBpbnN0LnNwaW5lUG9pbnRzW2kwXS5jbG9uZSgpLmxlcnAoaW5zdC5zcGluZVBvaW50c1tpMV0sIGZyYWMpO1xuICB9XG5cbiAgcHVibGljIHVwZGF0ZUlkbGUoZWxhcHNlZDogbnVtYmVyKTogdm9pZCB7XG4gICAgZm9yIChjb25zdCBpbnN0IG9mIHRoaXMuaW5zdGFuY2VzLnZhbHVlcygpKSB7XG4gICAgICBjb25zdCBwID0gZWxhcHNlZCAqIDIuMiArIGluc3QucGhhc2VPZmZzZXQ7XG4gICAgICAvLyBTdWJ0bGUgbGl2aW5nIGJyZWF0aCBzd2F5IG9uIGhlYWRcbiAgICAgIGluc3QuaGVhZEdyb3VwLnBvc2l0aW9uLnkgPSBpbnN0LmJhc2VIZWFkUG9zLnkgKyBNYXRoLnNpbihwKSAqIDAuMDE4O1xuICAgICAgLy8gUGVyaW9kaWMgdG9uZ3VlIGZsaWNrXG4gICAgICBjb25zdCBmbGlja0N5Y2xlID0gKGVsYXBzZWQgKiAwLjU1ICsgaW5zdC5waGFzZU9mZnNldCkgJSAzLjQ7XG4gICAgICBjb25zdCBzaG93VG9uZ3VlID0gZmxpY2tDeWNsZSA8IDAuMzUgJiYgaW5zdC5qYXdPcGVuIDwgMC4xO1xuICAgICAgaW5zdC50b25ndWVNZXNoLnZpc2libGUgPSBzaG93VG9uZ3VlO1xuICAgICAgaWYgKHNob3dUb25ndWUpIHtcbiAgICAgICAgaW5zdC50b25ndWVNZXNoLnNjYWxlLnogPSAwLjY1ICsgMC41NSAqIE1hdGguc2luKGZsaWNrQ3ljbGUgKiBNYXRoLlBJICogMTIpO1xuICAgICAgfVxuICAgICAgLy8gS2VlcCBqYXcgYW5nbGUgc3luY2VkXG4gICAgICBpbnN0Lmphd0dyb3VwLnJvdGF0aW9uLnggPSBpbnN0Lmphd09wZW4gKiAxLjE1O1xuICAgIH1cbiAgfVxufVxuIiwgImltcG9ydCAqIGFzIFRIUkVFIGZyb20gJ3RocmVlJztcbmltcG9ydCB7IEdMVEZMb2FkZXIgfSBmcm9tICd0aHJlZS9hZGRvbnMvbG9hZGVycy9HTFRGTG9hZGVyLmpzJztcblxuaW50ZXJmYWNlIERpZUFuaW0ge1xuICBtZXNoOiBUSFJFRS5PYmplY3QzRDtcbiAgc3RhcnRQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIGVuZFBvczogVEhSRUUuVmVjdG9yMztcbiAgc3RhcnRSb3Q6IFRIUkVFLkV1bGVyO1xuICB0YXJnZXRSb3RYOiBudW1iZXI7XG4gIHRhcmdldFJvdFk6IG51bWJlcjtcbiAgc3BpblR1cm5zWDogbnVtYmVyO1xuICBzcGluVHVybnNZOiBudW1iZXI7XG4gIGJvdW5jZVBoYXNlOiBudW1iZXI7XG59XG5cbi8qKlxuICogTWFwcyBkaGF5YWthdHRhaSBmYWNlIHZhbHVlICgwLCAxLCAyLCAzIGRvdHMpIHRvIHRoZSBYLWF4aXMgcm90YXRpb25cbiAqIHRoYXQgcHV0cyB0aGF0IGZhY2UgcG9pbnRpbmcgc3RyYWlnaHQgVVAgKCtZKSB0b3dhcmQgdGhlIHRyYXkgY2FtZXJhLlxuICogVmVyaWZpZWQgYWdhaW5zdCBkaGF5YWthdHRhaS5nbGIgZ2VvbWV0cnk6XG4gKiAgIDAgZG90cyAoYmxhbmspID0gK1kgZmFjZSAtPiByb3RYID0gMFxuICogICAxIGRvdCAgICAgICAgICA9IC1aIGZhY2UgLT4gcm90WCA9ICtQSS8yXG4gKiAgIDIgZG90cyAgICAgICAgID0gLVkgZmFjZSAtPiByb3RYID0gUElcbiAqICAgMyBkb3RzICAgICAgICAgPSArWiBmYWNlIC0+IHJvdFggPSAtUEkvMlxuICovXG5mdW5jdGlvbiBmYWNlVG9UYXJnZXRSb3RYKGZhY2U6IDAgfCAxIHwgMiB8IDMpOiBudW1iZXIge1xuICBzd2l0Y2ggKGZhY2UpIHtcbiAgICBjYXNlIDA6XG4gICAgICByZXR1cm4gMDtcbiAgICBjYXNlIDE6XG4gICAgICByZXR1cm4gTWF0aC5QSSAqIDAuNTtcbiAgICBjYXNlIDI6XG4gICAgICByZXR1cm4gTWF0aC5QSTtcbiAgICBjYXNlIDM6XG4gICAgICByZXR1cm4gLU1hdGguUEkgKiAwLjU7XG4gIH1cbn1cblxuZXhwb3J0IGNsYXNzIERpY2VUcmF5M0Qge1xuICBwcml2YXRlIGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQ7XG4gIHByaXZhdGUgcmVuZGVyZXI6IFRIUkVFLldlYkdMUmVuZGVyZXI7XG4gIHByaXZhdGUgc2NlbmU6IFRIUkVFLlNjZW5lO1xuICBwcml2YXRlIGNhbWVyYTogVEhSRUUuUGVyc3BlY3RpdmVDYW1lcmE7XG4gIHByaXZhdGUgZGllMTogVEhSRUUuT2JqZWN0M0QgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBkaWUyOiBUSFJFRS5PYmplY3QzRCB8IG51bGwgPSBudWxsO1xuXG4gIHByaXZhdGUgcm9sbGluZyA9IGZhbHNlO1xuICBwcml2YXRlIHJvbGxFbGFwc2VkID0gMDtcbiAgcHJpdmF0ZSByZWFkb25seSByb2xsRHVyYXRpb24gPSAwLjg4O1xuICBwcml2YXRlIGFuaW1zOiBEaWVBbmltW10gPSBbXTtcbiAgcHJpdmF0ZSBvblJvbGxDb21wbGV0ZTogKCgpID0+IHZvaWQpIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgaWRsZVRpbWUgPSAwO1xuXG4gIGNvbnN0cnVjdG9yKGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQpIHtcbiAgICB0aGlzLmNhbnZhcyA9IGNhbnZhcztcbiAgICB0aGlzLnJlbmRlcmVyID0gbmV3IFRIUkVFLldlYkdMUmVuZGVyZXIoe1xuICAgICAgY2FudmFzLFxuICAgICAgYW50aWFsaWFzOiB0cnVlLFxuICAgICAgYWxwaGE6IHRydWUsXG4gICAgICBwb3dlclByZWZlcmVuY2U6ICdoaWdoLXBlcmZvcm1hbmNlJyxcbiAgICB9KTtcbiAgICB0aGlzLnJlbmRlcmVyLnNldFBpeGVsUmF0aW8oTWF0aC5taW4od2luZG93LmRldmljZVBpeGVsUmF0aW8gfHwgMSwgMikpO1xuICAgIHRoaXMucmVuZGVyZXIub3V0cHV0Q29sb3JTcGFjZSA9IFRIUkVFLlNSR0JDb2xvclNwYWNlO1xuICAgIHRoaXMucmVuZGVyZXIudG9uZU1hcHBpbmcgPSBUSFJFRS5BQ0VTRmlsbWljVG9uZU1hcHBpbmc7XG4gICAgdGhpcy5yZW5kZXJlci50b25lTWFwcGluZ0V4cG9zdXJlID0gMS4yNTtcbiAgICB0aGlzLnJlbmRlcmVyLnNoYWRvd01hcC5lbmFibGVkID0gdHJ1ZTtcbiAgICB0aGlzLnJlbmRlcmVyLnNoYWRvd01hcC50eXBlID0gVEhSRUUuUENGU2hhZG93TWFwO1xuXG4gICAgdGhpcy5zY2VuZSA9IG5ldyBUSFJFRS5TY2VuZSgpO1xuXG4gICAgLy8gU2xpZ2h0IHRvcC1kb3duIDNEIGFuZ2xlIGxvb2tpbmcgaW50byB0aGUgdmVsdmV0IGRpY2UgdHJheVxuICAgIHRoaXMuY2FtZXJhID0gbmV3IFRIUkVFLlBlcnNwZWN0aXZlQ2FtZXJhKDM0LCAyLjEsIDAuMSwgMzApO1xuICAgIHRoaXMuY2FtZXJhLnBvc2l0aW9uLnNldCgwLCA2LjQsIDIuMyk7XG4gICAgdGhpcy5jYW1lcmEubG9va0F0KDAsIDAuMSwgMCk7XG5cbiAgICAvLyBXYXJtIHN0dWRpbyBsaWdodGluZyBmb3IgZ2xlYW1pbmcgbWV0YWxsaWMgYnJhc3MgZGljZVxuICAgIGNvbnN0IGhlbWkgPSBuZXcgVEhSRUUuSGVtaXNwaGVyZUxpZ2h0KDB4ZmZmNGQ2LCAweDNiMjMxMCwgMS44NSk7XG4gICAgdGhpcy5zY2VuZS5hZGQoaGVtaSk7XG5cbiAgICBjb25zdCBrZXkgPSBuZXcgVEhSRUUuRGlyZWN0aW9uYWxMaWdodCgweGZmZTliYSwgMy4yKTtcbiAgICBrZXkucG9zaXRpb24uc2V0KDIuOCwgNy41LCAzLjIpO1xuICAgIGtleS5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICBrZXkuc2hhZG93Lm1hcFNpemUuc2V0KDUxMiwgNTEyKTtcbiAgICBrZXkuc2hhZG93LmNhbWVyYS5sZWZ0ID0gLTQ7XG4gICAga2V5LnNoYWRvdy5jYW1lcmEucmlnaHQgPSA0O1xuICAgIGtleS5zaGFkb3cuY2FtZXJhLnRvcCA9IDM7XG4gICAga2V5LnNoYWRvdy5jYW1lcmEuYm90dG9tID0gLTM7XG4gICAgdGhpcy5zY2VuZS5hZGQoa2V5KTtcblxuICAgIGNvbnN0IHJpbSA9IG5ldyBUSFJFRS5EaXJlY3Rpb25hbExpZ2h0KDB4ZmZjZjcwLCAxLjQpO1xuICAgIHJpbS5wb3NpdGlvbi5zZXQoLTMuNSwgNC4wLCAtMi41KTtcbiAgICB0aGlzLnNjZW5lLmFkZChyaW0pO1xuXG4gICAgLy8gU2hhZG93LWNhdGNoaW5nIHRyYW5zcGFyZW50IGZsb29yIHBsYW5lIGluc2lkZSB0aGUgdmVsdmV0IHRyYXlcbiAgICBjb25zdCBzaGFkb3dQbGFuZSA9IG5ldyBUSFJFRS5NZXNoKFxuICAgICAgbmV3IFRIUkVFLlBsYW5lR2VvbWV0cnkoMTIsIDYpLFxuICAgICAgbmV3IFRIUkVFLlNoYWRvd01hdGVyaWFsKHsgb3BhY2l0eTogMC40MiB9KVxuICAgICk7XG4gICAgc2hhZG93UGxhbmUucm90YXRpb24ueCA9IC1NYXRoLlBJIC8gMjtcbiAgICBzaGFkb3dQbGFuZS5wb3NpdGlvbi55ID0gMDtcbiAgICBzaGFkb3dQbGFuZS5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgICB0aGlzLnNjZW5lLmFkZChzaGFkb3dQbGFuZSk7XG5cbiAgICBjYW52YXMuYWRkRXZlbnRMaXN0ZW5lcignd2ViZ2xjb250ZXh0bG9zdCcsIChlKSA9PiBlLnByZXZlbnREZWZhdWx0KCkpO1xuICAgIHRoaXMucmVzaXplKCk7XG4gIH1cblxuICBwdWJsaWMgYXN5bmMgbG9hZE1vZGVscygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBsb2FkZXIgPSBuZXcgR0xURkxvYWRlcigpO1xuICAgIGxldCBiYXNlRGllOiBUSFJFRS5PYmplY3QzRDtcbiAgICB0cnkge1xuICAgICAgY29uc3QgZ2x0ZiA9IGF3YWl0IGxvYWRlci5sb2FkQXN5bmMoJ2Fzc2V0cy9tb2RlbHMvZGhheWFrYXR0YWkuZ2xiJyk7XG4gICAgICBiYXNlRGllID0gZ2x0Zi5zY2VuZTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIGJhc2VEaWUgPSB0aGlzLmNyZWF0ZUZhbGxiYWNrRGllKCk7XG4gICAgfVxuXG4gICAgY29uc3Qgc2V0dXBEaWUgPSAoeDogbnVtYmVyLCB6OiBudW1iZXIsIHJvdFk6IG51bWJlciwgaW5pdGlhbEZhY2U6IDAgfCAxIHwgMiB8IDMpID0+IHtcbiAgICAgIGNvbnN0IGQgPSBiYXNlRGllLmNsb25lKHRydWUpO1xuICAgICAgZC50cmF2ZXJzZSgob2JqKSA9PiB7XG4gICAgICAgIGlmICgob2JqIGFzIFRIUkVFLk1lc2gpLmlzTWVzaCkge1xuICAgICAgICAgIGNvbnN0IG0gPSBvYmogYXMgVEhSRUUuTWVzaDtcbiAgICAgICAgICBtLmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgICAgICAgIG0ucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgICAgIH1cbiAgICAgIH0pO1xuICAgICAgZC5wb3NpdGlvbi5zZXQoeCwgMC4zOSwgeik7XG4gICAgICBkLnJvdGF0aW9uLnNldChmYWNlVG9UYXJnZXRSb3RYKGluaXRpYWxGYWNlKSwgcm90WSwgMCk7XG4gICAgICB0aGlzLnNjZW5lLmFkZChkKTtcbiAgICAgIHJldHVybiBkO1xuICAgIH07XG5cbiAgICB0aGlzLmRpZTEgPSBzZXR1cERpZSgtMS4zOCwgLTAuMDUsIDAuMDgsIDEpO1xuICAgIHRoaXMuZGllMiA9IHNldHVwRGllKDEuMzgsIDAuMDgsIC0wLjE0LCAyKTtcbiAgfVxuXG4gIHByaXZhdGUgY3JlYXRlRmFsbGJhY2tEaWUoKTogVEhSRUUuR3JvdXAge1xuICAgIGNvbnN0IGcgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICBjb25zdCBib3ggPSBuZXcgVEhSRUUuTWVzaChcbiAgICAgIG5ldyBUSFJFRS5Cb3hHZW9tZXRyeSgyLjMsIDAuNzIsIDAuNzIpLFxuICAgICAgbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHsgY29sb3I6IDB4ZDlhNzNlLCBtZXRhbG5lc3M6IDAuODUsIHJvdWdobmVzczogMC4yOCB9KVxuICAgICk7XG4gICAgZy5hZGQoYm94KTtcbiAgICByZXR1cm4gZztcbiAgfVxuXG4gIHB1YmxpYyByZXNpemUoKTogdm9pZCB7XG4gICAgY29uc3QgcGFyZW50ID0gdGhpcy5jYW52YXMucGFyZW50RWxlbWVudDtcbiAgICBpZiAoIXBhcmVudCkgcmV0dXJuO1xuICAgIGNvbnN0IHcgPSBNYXRoLm1heCgxMjAsIHBhcmVudC5jbGllbnRXaWR0aCk7XG4gICAgY29uc3QgaCA9IE1hdGgubWF4KDgwLCBwYXJlbnQuY2xpZW50SGVpZ2h0KTtcbiAgICB0aGlzLmNhbWVyYS5hc3BlY3QgPSB3IC8gaDtcbiAgICB0aGlzLmNhbWVyYS51cGRhdGVQcm9qZWN0aW9uTWF0cml4KCk7XG4gICAgdGhpcy5yZW5kZXJlci5zZXRTaXplKHcsIGgsIGZhbHNlKTtcbiAgfVxuXG4gIHB1YmxpYyBzdGFydFJvbGwoZDE6IDAgfCAxIHwgMiB8IDMsIGQyOiAwIHwgMSB8IDIgfCAzLCBvbkNvbXBsZXRlOiAoKSA9PiB2b2lkKTogdm9pZCB7XG4gICAgdGhpcy5vblJvbGxDb21wbGV0ZSA9IG9uQ29tcGxldGU7XG4gICAgdGhpcy5yb2xsaW5nID0gdHJ1ZTtcbiAgICB0aGlzLnJvbGxFbGFwc2VkID0gMDtcblxuICAgIGlmICghdGhpcy5kaWUxIHx8ICF0aGlzLmRpZTIpIHtcbiAgICAgIHRoaXMucm9sbGluZyA9IGZhbHNlO1xuICAgICAgb25Db21wbGV0ZSgpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHIxeSA9IChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDAuMzg7XG4gICAgY29uc3QgcjJ5ID0gKE1hdGgucmFuZG9tKCkgLSAwLjUpICogMC4zODtcblxuICAgIHRoaXMuYW5pbXMgPSBbXG4gICAgICB7XG4gICAgICAgIG1lc2g6IHRoaXMuZGllMSxcbiAgICAgICAgc3RhcnRQb3M6IHRoaXMuZGllMS5wb3NpdGlvbi5jbG9uZSgpLFxuICAgICAgICBlbmRQb3M6IG5ldyBUSFJFRS5WZWN0b3IzKC0xLjM4ICsgKE1hdGgucmFuZG9tKCkgLSAwLjUpICogMC4yNCwgMC4zOSwgKE1hdGgucmFuZG9tKCkgLSAwLjUpICogMC4zOCksXG4gICAgICAgIHN0YXJ0Um90OiB0aGlzLmRpZTEucm90YXRpb24uY2xvbmUoKSxcbiAgICAgICAgdGFyZ2V0Um90WDogZmFjZVRvVGFyZ2V0Um90WChkMSksXG4gICAgICAgIHRhcmdldFJvdFk6IHIxeSxcbiAgICAgICAgc3BpblR1cm5zWDogMyArIE1hdGguZmxvb3IoTWF0aC5yYW5kb20oKSAqIDIpLFxuICAgICAgICBzcGluVHVybnNZOiAxLFxuICAgICAgICBib3VuY2VQaGFzZTogMC4wLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbWVzaDogdGhpcy5kaWUyLFxuICAgICAgICBzdGFydFBvczogdGhpcy5kaWUyLnBvc2l0aW9uLmNsb25lKCksXG4gICAgICAgIGVuZFBvczogbmV3IFRIUkVFLlZlY3RvcjMoMS4zOCArIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDAuMjQsIDAuMzksIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDAuMzgpLFxuICAgICAgICBzdGFydFJvdDogdGhpcy5kaWUyLnJvdGF0aW9uLmNsb25lKCksXG4gICAgICAgIHRhcmdldFJvdFg6IGZhY2VUb1RhcmdldFJvdFgoZDIpLFxuICAgICAgICB0YXJnZXRSb3RZOiByMnksXG4gICAgICAgIHNwaW5UdXJuc1g6IDQgKyBNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiAyKSxcbiAgICAgICAgc3BpblR1cm5zWTogLTEsXG4gICAgICAgIGJvdW5jZVBoYXNlOiAwLjE4LFxuICAgICAgfSxcbiAgICBdO1xuICB9XG5cbiAgcHVibGljIHVwZGF0ZShkdDogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5pZGxlVGltZSArPSBkdDtcblxuICAgIGlmICh0aGlzLnJvbGxpbmcpIHtcbiAgICAgIHRoaXMucm9sbEVsYXBzZWQgKz0gZHQ7XG4gICAgICBjb25zdCB0ID0gTWF0aC5taW4oMSwgdGhpcy5yb2xsRWxhcHNlZCAvIHRoaXMucm9sbER1cmF0aW9uKTtcbiAgICAgIGNvbnN0IGVhc2VPdXQgPSAxIC0gTWF0aC5wb3coMSAtIHQsIDMpO1xuXG4gICAgICBmb3IgKGNvbnN0IGEgb2YgdGhpcy5hbmltcykge1xuICAgICAgICAvLyBIb3Jpem9udGFsIHNsaWRlIGFjcm9zcyB2ZWx2ZXQgdHJheVxuICAgICAgICBhLm1lc2gucG9zaXRpb24ueCA9IFRIUkVFLk1hdGhVdGlscy5sZXJwKGEuc3RhcnRQb3MueCwgYS5lbmRQb3MueCwgZWFzZU91dCk7XG4gICAgICAgIGEubWVzaC5wb3NpdGlvbi56ID0gVEhSRUUuTWF0aFV0aWxzLmxlcnAoYS5zdGFydFBvcy56LCBhLmVuZFBvcy56LCBlYXNlT3V0KTtcblxuICAgICAgICAvLyBNdWx0aS1ib3VuY2UgdmVydGljYWwgYXJjXG4gICAgICAgIGNvbnN0IGJvdW5jZSA9IE1hdGguYWJzKE1hdGguc2luKCh0ICogMi42ICsgYS5ib3VuY2VQaGFzZSkgKiBNYXRoLlBJKSkgKiAoMSAtIHQpICogMS40NTtcbiAgICAgICAgYS5tZXNoLnBvc2l0aW9uLnkgPSAwLjM5ICsgYm91bmNlO1xuXG4gICAgICAgIC8vIFR1bWJsaW5nIHJvdGF0aW9uIHNldHRsaW5nIGNsZWFubHkgb250byB0aGUgcm9sbGVkIGZhY2VcbiAgICAgICAgY29uc3QgdG90YWxYID0gYS50YXJnZXRSb3RYICsgYS5zcGluVHVybnNYICogTWF0aC5QSSAqIDI7XG4gICAgICAgIGEubWVzaC5yb3RhdGlvbi54ID0gVEhSRUUuTWF0aFV0aWxzLmxlcnAoYS5zdGFydFJvdC54LCB0b3RhbFgsIGVhc2VPdXQpO1xuICAgICAgICBhLm1lc2gucm90YXRpb24ueSA9IFRIUkVFLk1hdGhVdGlscy5sZXJwKGEuc3RhcnRSb3QueSwgYS50YXJnZXRSb3RZICsgYS5zcGluVHVybnNZICogTWF0aC5QSSAqIDIsIGVhc2VPdXQpO1xuICAgICAgICBhLm1lc2gucm90YXRpb24ueiA9IE1hdGguc2luKHQgKiBNYXRoLlBJICogMykgKiAoMSAtIHQpICogMC4zMjtcbiAgICAgIH1cblxuICAgICAgaWYgKHQgPj0gMSkge1xuICAgICAgICBmb3IgKGNvbnN0IGEgb2YgdGhpcy5hbmltcykge1xuICAgICAgICAgIGEubWVzaC5wb3NpdGlvbi5jb3B5KGEuZW5kUG9zKTtcbiAgICAgICAgICBhLm1lc2gucm90YXRpb24uc2V0KGEudGFyZ2V0Um90WCwgYS50YXJnZXRSb3RZLCAwKTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLnJvbGxpbmcgPSBmYWxzZTtcbiAgICAgICAgY29uc3QgY2IgPSB0aGlzLm9uUm9sbENvbXBsZXRlO1xuICAgICAgICB0aGlzLm9uUm9sbENvbXBsZXRlID0gbnVsbDtcbiAgICAgICAgY2I/LigpO1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAodGhpcy5kaWUxICYmIHRoaXMuZGllMikge1xuICAgICAgLy8gVmVyeSBnZW50bGUgZ2xlYW1pbmcgYnJlYXRoaW5nIHRpbHQgd2hpbGUgd2FpdGluZyBmb3IgdGFwXG4gICAgICB0aGlzLmRpZTEucG9zaXRpb24ueSA9IDAuMzkgKyBNYXRoLnNpbih0aGlzLmlkbGVUaW1lICogMi4yKSAqIDAuMDEyO1xuICAgICAgdGhpcy5kaWUyLnBvc2l0aW9uLnkgPSAwLjM5ICsgTWF0aC5zaW4odGhpcy5pZGxlVGltZSAqIDIuMiArIDEuMSkgKiAwLjAxMjtcbiAgICB9XG5cbiAgICB0aGlzLnJlbmRlcmVyLnJlbmRlcih0aGlzLnNjZW5lLCB0aGlzLmNhbWVyYSk7XG4gIH1cbn1cbiIsICJpbXBvcnQgeyBMQURERVJTLCBQTEFZRVJfUEFMRVRURVMsIFNOQUtFUyB9IGZyb20gJy4uL2JvYXJkRGF0YSc7XG5pbXBvcnQgeyBQbGF5ZXJDb25maWcsIFBsYXllclN0YXRlIH0gZnJvbSAnLi4vdHlwZXMnO1xuXG5leHBvcnQgaW50ZXJmYWNlIEh1ZENhbGxiYWNrcyB7XG4gIG9uU3RhcnRHYW1lOiAoY29uZmlnczogUGxheWVyQ29uZmlnW10pID0+IHZvaWQ7XG4gIG9uUm9sbFJlcXVlc3RlZDogKCkgPT4gdm9pZDtcbiAgb25SZXNldFZpZXc6ICgpID0+IHZvaWQ7XG4gIG9uVG9nZ2xlQXVkaW86ICgpID0+IGJvb2xlYW47XG4gIG9uQ29udGludWVQbGF5aW5nOiAoKSA9PiB2b2lkO1xuICBvbk9wZW5OZXdHYW1lOiAoKSA9PiB2b2lkO1xuICBvblVpQ2xpY2s6ICgpID0+IHZvaWQ7XG59XG5cbmV4cG9ydCBjbGFzcyBIdWRDb250cm9sbGVyIHtcbiAgcHJpdmF0ZSBjYWxsYmFja3M6IEh1ZENhbGxiYWNrcztcblxuICAvLyBTZXR1cCBzdGF0ZSAoZGVmYXVsdHMgdG8gMiBwbGF5ZXJzOiBSZWQgSHVtYW4gdnMgQmx1ZSBBSSlcbiAgcHJpdmF0ZSBzZWxlY3RlZENvdW50ID0gMjtcbiAgcHJpdmF0ZSBzbG90SXNBSTogYm9vbGVhbltdID0gW2ZhbHNlLCB0cnVlLCB0cnVlLCB0cnVlLCB0cnVlLCB0cnVlXTtcblxuICAvLyBET00gcmVmc1xuICBwcml2YXRlIHBsYXllcnNHcmlkID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3BsYXllcnMtZ3JpZCcpITtcbiAgcHJpdmF0ZSByb2xsc1RpdGxlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3JvbGxzLXRpdGxlJykhO1xuICBwcml2YXRlIHJvbGxzU3RhdHVzID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3JvbGxzLXN0YXR1cycpITtcbiAgcHJpdmF0ZSByb2xsQ2hpcHMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncm9sbC1jaGlwcycpITtcbiAgcHJpdmF0ZSBkaWNlVHJheVdyYXAgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZGljZS10cmF5LXdyYXAnKSE7XG4gIHByaXZhdGUgZGljZVRvdGFsQmFkZ2UgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZGljZS10b3RhbC1iYWRnZScpITtcbiAgcHJpdmF0ZSBkaWNlUHJvbXB0ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2RpY2UtcHJvbXB0JykhO1xuICBwcml2YXRlIHR1cm5Td2F0Y2ggPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndHVybi1zd2F0Y2gnKSE7XG4gIHByaXZhdGUgdHVyblBsYXllclRpdGxlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3R1cm4tcGxheWVyLXRpdGxlJykhO1xuICBwcml2YXRlIHR1cm5EZXRhaWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndHVybi1kZXRhaWwnKSE7XG4gIHByaXZhdGUgZXZlbnRCYW5uZXIgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZXZlbnQtYmFubmVyJykhO1xuXG4gIHByaXZhdGUgc2V0dXBNb2RhbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdzZXR1cC1tb2RhbCcpITtcbiAgcHJpdmF0ZSBjb3VudFNlbGVjdG9yID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3BsYXllci1jb3VudC1zZWxlY3RvcicpITtcbiAgcHJpdmF0ZSBzZXR1cFBsYXllcnNMaXN0ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3NldHVwLXBsYXllcnMtbGlzdCcpITtcbiAgcHJpdmF0ZSBydWxlc01vZGFsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3J1bGVzLW1vZGFsJykhO1xuICBwcml2YXRlIHZpY3RvcnlNb2RhbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd2aWN0b3J5LW1vZGFsJykhO1xuICBwcml2YXRlIHZpY3RvcnlUaXRsZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd2aWN0b3J5LXRpdGxlJykhO1xuICBwcml2YXRlIHZpY3RvcnlEZXNjID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3ZpY3RvcnktZGVzYycpITtcbiAgcHJpdmF0ZSBidG5Db250aW51ZVBsYXkgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWNvbnRpbnVlLXBsYXknKSE7XG4gIHByaXZhdGUgYnRuQXVkaW8gPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWF1ZGlvJykhO1xuXG4gIHByaXZhdGUgYmFubmVyVGltZXI6IG51bWJlciB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGlzQ29hcnNlUG9pbnRlciA9IHdpbmRvdy5tYXRjaE1lZGlhPy4oJyhwb2ludGVyOiBjb2Fyc2UpJykubWF0Y2hlcyA/PyBmYWxzZTtcblxuICBjb25zdHJ1Y3RvcihjYWxsYmFja3M6IEh1ZENhbGxiYWNrcywgaW5pdGlhbE11dGVkOiBib29sZWFuKSB7XG4gICAgdGhpcy5jYWxsYmFja3MgPSBjYWxsYmFja3M7XG4gICAgdGhpcy51cGRhdGVBdWRpb0J1dHRvbihpbml0aWFsTXV0ZWQpO1xuICAgIHRoaXMucG9wdWxhdGVSdWxlc01hcHBpbmdzKCk7XG4gICAgdGhpcy5yZW5kZXJTZXR1cENvbnRyb2xzKCk7XG4gICAgdGhpcy5iaW5kRXZlbnRzKCk7XG4gIH1cblxuICBwcml2YXRlIGJpbmRFdmVudHMoKTogdm9pZCB7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1yZXNldC12aWV3Jyk/LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgdGhpcy5jYWxsYmFja3Mub25VaUNsaWNrKCk7XG4gICAgICB0aGlzLmNhbGxiYWNrcy5vblJlc2V0VmlldygpO1xuICAgIH0pO1xuXG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1ydWxlcycpPy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuY2FsbGJhY2tzLm9uVWlDbGljaygpO1xuICAgICAgdGhpcy5ydWxlc01vZGFsLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgIH0pO1xuXG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1zZXR1cC1ydWxlcycpPy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuY2FsbGJhY2tzLm9uVWlDbGljaygpO1xuICAgICAgdGhpcy5ydWxlc01vZGFsLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgIH0pO1xuXG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1jbG9zZS1ydWxlcycpPy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuY2FsbGJhY2tzLm9uVWlDbGljaygpO1xuICAgICAgdGhpcy5ydWxlc01vZGFsLmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5idG5BdWRpby5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIGNvbnN0IG11dGVkID0gdGhpcy5jYWxsYmFja3Mub25Ub2dnbGVBdWRpbygpO1xuICAgICAgdGhpcy51cGRhdGVBdWRpb0J1dHRvbihtdXRlZCk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLW5ldy1nYW1lJyk/LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgdGhpcy5jYWxsYmFja3Mub25VaUNsaWNrKCk7XG4gICAgICB0aGlzLmNhbGxiYWNrcy5vbk9wZW5OZXdHYW1lKCk7XG4gICAgICB0aGlzLnNob3dTZXR1cE1vZGFsKCk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXN0YXJ0LWdhbWUnKT8uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICB0aGlzLmNhbGxiYWNrcy5vblVpQ2xpY2soKTtcbiAgICAgIHRoaXMuaGlkZVNldHVwTW9kYWwoKTtcbiAgICAgIHRoaXMuY2FsbGJhY2tzLm9uU3RhcnRHYW1lKHRoaXMuYnVpbGRTZWxlY3RlZENvbmZpZ3MoKSk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXBsYXktYWdhaW4nKT8uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICB0aGlzLmNhbGxiYWNrcy5vblVpQ2xpY2soKTtcbiAgICAgIHRoaXMudmljdG9yeU1vZGFsLmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgICAgdGhpcy5zaG93U2V0dXBNb2RhbCgpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5idG5Db250aW51ZVBsYXkuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICB0aGlzLmNhbGxiYWNrcy5vblVpQ2xpY2soKTtcbiAgICAgIHRoaXMudmljdG9yeU1vZGFsLmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgICAgdGhpcy5jYWxsYmFja3Mub25Db250aW51ZVBsYXlpbmcoKTtcbiAgICB9KTtcblxuICAgIHRoaXMuZGljZVRyYXlXcmFwLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgdGhpcy5jYWxsYmFja3Mub25Sb2xsUmVxdWVzdGVkKCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmRpY2VUcmF5V3JhcC5hZGRFdmVudExpc3RlbmVyKCdrZXlkb3duJywgKGUpID0+IHtcbiAgICAgIGlmIChlLmNvZGUgPT09ICdTcGFjZScgfHwgZS5jb2RlID09PSAnRW50ZXInKSB7XG4gICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgdGhpcy5jYWxsYmFja3Mub25Sb2xsUmVxdWVzdGVkKCk7XG4gICAgICB9XG4gICAgfSk7XG4gIH1cblxuICBwdWJsaWMgdXBkYXRlQXVkaW9CdXR0b24obXV0ZWQ6IGJvb2xlYW4pOiB2b2lkIHtcbiAgICB0aGlzLmJ0bkF1ZGlvLnRleHRDb250ZW50ID0gbXV0ZWQgPyAnU291bmQgT2ZmJyA6ICdTb3VuZCBPbic7XG4gIH1cblxuICBwcml2YXRlIHBvcHVsYXRlUnVsZXNNYXBwaW5ncygpOiB2b2lkIHtcbiAgICBjb25zdCBzbmFrZXNFbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdydWxlcy1zbmFrZXMtZ3JpZCcpO1xuICAgIGlmIChzbmFrZXNFbCkge1xuICAgICAgc25ha2VzRWwuaW5uZXJIVE1MID0gU05BS0VTLm1hcChcbiAgICAgICAgKHMpID0+IGA8ZGl2Plx1RDgzRFx1REMwRCA8c3Ryb25nPiR7cy5oZWFkfTwvc3Ryb25nPiAmcmFycjsgJHtzLnRhaWx9PC9kaXY+YFxuICAgICAgKS5qb2luKCcnKTtcbiAgICB9XG4gICAgY29uc3QgbGFkZGVyc0VsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3J1bGVzLWxhZGRlcnMtZ3JpZCcpO1xuICAgIGlmIChsYWRkZXJzRWwpIHtcbiAgICAgIGxhZGRlcnNFbC5pbm5lckhUTUwgPSBMQURERVJTLm1hcChcbiAgICAgICAgKGwpID0+IGA8ZGl2Plx1RDgzRVx1REU5QyA8c3Ryb25nPiR7bC5mb290fTwvc3Ryb25nPiAmcmFycjsgJHtsLnRvcH08L2Rpdj5gXG4gICAgICApLmpvaW4oJycpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVyU2V0dXBDb250cm9scygpOiB2b2lkIHtcbiAgICB0aGlzLmNvdW50U2VsZWN0b3IuaW5uZXJIVE1MID0gJyc7XG4gICAgZm9yIChsZXQgbiA9IDI7IG4gPD0gNjsgbisrKSB7XG4gICAgICBjb25zdCBidG4gPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdidXR0b24nKTtcbiAgICAgIGJ0bi50eXBlID0gJ2J1dHRvbic7XG4gICAgICBidG4uY2xhc3NOYW1lID0gYGNvdW50LXBpbGwgJHtuID09PSB0aGlzLnNlbGVjdGVkQ291bnQgPyAnc2VsZWN0ZWQnIDogJyd9YDtcbiAgICAgIGJ0bi50ZXh0Q29udGVudCA9IGAke259UGA7XG4gICAgICBidG4uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICAgIHRoaXMuY2FsbGJhY2tzLm9uVWlDbGljaygpO1xuICAgICAgICB0aGlzLnNlbGVjdGVkQ291bnQgPSBuO1xuICAgICAgICB0aGlzLnJlbmRlclNldHVwQ29udHJvbHMoKTtcbiAgICAgIH0pO1xuICAgICAgdGhpcy5jb3VudFNlbGVjdG9yLmFwcGVuZENoaWxkKGJ0bik7XG4gICAgfVxuXG4gICAgdGhpcy5zZXR1cFBsYXllcnNMaXN0LmlubmVySFRNTCA9ICcnO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5zZWxlY3RlZENvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IHBhbCA9IFBMQVlFUl9QQUxFVFRFU1tpXTtcbiAgICAgIGNvbnN0IHNsb3QgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdkaXYnKTtcbiAgICAgIHNsb3QuY2xhc3NOYW1lID0gJ3NldHVwLXNsb3QnO1xuXG4gICAgICBjb25zdCBsZWZ0ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XG4gICAgICBsZWZ0LmNsYXNzTmFtZSA9ICdzZXR1cC1zbG90LWxlZnQnO1xuXG4gICAgICBjb25zdCBzdyA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3NwYW4nKTtcbiAgICAgIHN3LmNsYXNzTmFtZSA9ICdjb2luLXN3YXRjaCc7XG4gICAgICBzdy5zdHlsZS5iYWNrZ3JvdW5kID0gcGFsLmNzc0NvbG9yO1xuICAgICAgbGVmdC5hcHBlbmRDaGlsZChzdyk7XG5cbiAgICAgIGNvbnN0IGxibCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3NwYW4nKTtcbiAgICAgIGxibC50ZXh0Q29udGVudCA9IHBhbC5uYW1lO1xuICAgICAgbGVmdC5hcHBlbmRDaGlsZChsYmwpO1xuXG4gICAgICBjb25zdCB0b2dnbGUgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdidXR0b24nKTtcbiAgICAgIHRvZ2dsZS50eXBlID0gJ2J1dHRvbic7XG4gICAgICBjb25zdCBpc0FJID0gaSA9PT0gMCA/IGZhbHNlIDogdGhpcy5zbG90SXNBSVtpXTtcbiAgICAgIHRvZ2dsZS5jbGFzc05hbWUgPSBgcm9sZS10b2dnbGUgJHtpc0FJID8gJ2FpJyA6ICcnfWA7XG4gICAgICB0b2dnbGUudGV4dENvbnRlbnQgPSBpID09PSAwID8gJ0h1bWFuJyA6IGlzQUkgPyAnQUkgQm90JyA6ICdIdW1hbic7XG4gICAgICBpZiAoaSA+IDApIHtcbiAgICAgICAgdG9nZ2xlLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgICAgIHRoaXMuY2FsbGJhY2tzLm9uVWlDbGljaygpO1xuICAgICAgICAgIHRoaXMuc2xvdElzQUlbaV0gPSAhdGhpcy5zbG90SXNBSVtpXTtcbiAgICAgICAgICB0aGlzLnJlbmRlclNldHVwQ29udHJvbHMoKTtcbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIHNsb3QuYXBwZW5kQ2hpbGQobGVmdCk7XG4gICAgICBzbG90LmFwcGVuZENoaWxkKHRvZ2dsZSk7XG4gICAgICB0aGlzLnNldHVwUGxheWVyc0xpc3QuYXBwZW5kQ2hpbGQoc2xvdCk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIGJ1aWxkU2VsZWN0ZWRDb25maWdzKCk6IFBsYXllckNvbmZpZ1tdIHtcbiAgICBjb25zdCBsaXN0OiBQbGF5ZXJDb25maWdbXSA9IFtdO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5zZWxlY3RlZENvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IHBhbCA9IFBMQVlFUl9QQUxFVFRFU1tpXTtcbiAgICAgIGxpc3QucHVzaCh7XG4gICAgICAgIGlkOiBwYWwuaWQsXG4gICAgICAgIG5hbWU6IHBhbC5uYW1lLFxuICAgICAgICBpc0FJOiBpID09PSAwID8gZmFsc2UgOiB0aGlzLnNsb3RJc0FJW2ldLFxuICAgICAgICBwYWxldHRlOiBwYWwsXG4gICAgICB9KTtcbiAgICB9XG4gICAgcmV0dXJuIGxpc3Q7XG4gIH1cblxuICBwdWJsaWMgc2hvd1NldHVwTW9kYWwoKTogdm9pZCB7XG4gICAgZG9jdW1lbnQuYm9keS5jbGFzc0xpc3QuYWRkKCd0aXRsZS1vcGVuJyk7XG4gICAgdGhpcy5zZXR1cE1vZGFsLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICB9XG5cbiAgcHVibGljIGhpZGVTZXR1cE1vZGFsKCk6IHZvaWQge1xuICAgIGRvY3VtZW50LmJvZHkuY2xhc3NMaXN0LnJlbW92ZSgndGl0bGUtb3BlbicpO1xuICAgIHRoaXMuc2V0dXBNb2RhbC5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgfVxuXG4gIHB1YmxpYyBzaG93VmljdG9yeU1vZGFsKHdpbm5lck5hbWU6IHN0cmluZywgcmFuazogbnVtYmVyLCBjYW5Db250aW51ZTogYm9vbGVhbik6IHZvaWQge1xuICAgIGNvbnN0IG9yZGluYWwgPSByYW5rID09PSAxID8gJzFzdCBQbGFjZScgOiByYW5rID09PSAyID8gJzJuZCBQbGFjZScgOiBgJHtyYW5rfXRoIFBsYWNlYDtcbiAgICB0aGlzLnZpY3RvcnlUaXRsZS50ZXh0Q29udGVudCA9IGAke3dpbm5lck5hbWV9IFdpbnMhYDtcbiAgICB0aGlzLnZpY3RvcnlEZXNjLnRleHRDb250ZW50ID0gYCR7d2lubmVyTmFtZX0gcmVhY2hlZCBTcXVhcmUgMTMyIFx1MjAxNCBQYXJhbWFwYWRoYW0gKCR7b3JkaW5hbH0pIWA7XG4gICAgdGhpcy5idG5Db250aW51ZVBsYXkuc3R5bGUuZGlzcGxheSA9IGNhbkNvbnRpbnVlID8gJ2lubGluZS1mbGV4JyA6ICdub25lJztcbiAgICB0aGlzLnZpY3RvcnlNb2RhbC5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgfVxuXG4gIHB1YmxpYyBzaG93QmFubmVyKHRleHQ6IHN0cmluZywgdmFyaWFudDogJ2RlZmF1bHQnIHwgJ3NuYWtlJyB8ICdsYWRkZXInID0gJ2RlZmF1bHQnLCBkdXJhdGlvbk1zID0gMjYwMCk6IHZvaWQge1xuICAgIHRoaXMuZXZlbnRCYW5uZXIudGV4dENvbnRlbnQgPSB0ZXh0O1xuICAgIHRoaXMuZXZlbnRCYW5uZXIuY2xhc3NOYW1lID0gYHZpc2libGUgJHt2YXJpYW50ID09PSAnZGVmYXVsdCcgPyAnJyA6IHZhcmlhbnR9YDtcbiAgICBpZiAodGhpcy5iYW5uZXJUaW1lciAhPT0gbnVsbCkge1xuICAgICAgd2luZG93LmNsZWFyVGltZW91dCh0aGlzLmJhbm5lclRpbWVyKTtcbiAgICB9XG4gICAgdGhpcy5iYW5uZXJUaW1lciA9IHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgIHRoaXMuZXZlbnRCYW5uZXIuY2xhc3NMaXN0LnJlbW92ZSgndmlzaWJsZScpO1xuICAgICAgdGhpcy5iYW5uZXJUaW1lciA9IG51bGw7XG4gICAgfSwgZHVyYXRpb25Ncyk7XG4gIH1cblxuICBwdWJsaWMgcmVuZGVySHVkKFxuICAgIHBsYXllcnM6IFBsYXllclN0YXRlW10sXG4gICAgYWN0aXZlSW5kZXg6IG51bWJlcixcbiAgICBjYW5IdW1hblJvbGw6IGJvb2xlYW4sXG4gICAgc3RhdHVzVGV4dDogc3RyaW5nLFxuICAgIGRpY2VUb3RhbDogbnVtYmVyIHwgbnVsbCxcbiAgICByb2xsc1N0YXR1c1RleHQ6IHN0cmluZ1xuICApOiB2b2lkIHtcbiAgICAvLyAxLiBQbGF5ZXIgY2FyZHNcbiAgICB0aGlzLnBsYXllcnNHcmlkLmlubmVySFRNTCA9ICcnO1xuICAgIGZvciAoY29uc3QgcCBvZiBwbGF5ZXJzKSB7XG4gICAgICBjb25zdCBjYXJkID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XG4gICAgICBjYXJkLmNsYXNzTmFtZSA9ICdwbGF5ZXItY2FyZCc7XG4gICAgICBpZiAocC5pbmRleCA9PT0gYWN0aXZlSW5kZXggJiYgcC5maW5pc2hlZFJhbmsgPT09IG51bGwpIGNhcmQuY2xhc3NMaXN0LmFkZCgnYWN0aXZlJyk7XG4gICAgICBpZiAocC5maW5pc2hlZFJhbmsgIT09IG51bGwpIGNhcmQuY2xhc3NMaXN0LmFkZCgnZmluaXNoZWQnKTtcblxuICAgICAgY29uc3Qgc3cgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzcGFuJyk7XG4gICAgICBzdy5jbGFzc05hbWUgPSAnY29pbi1zd2F0Y2gnO1xuICAgICAgc3cuc3R5bGUuYmFja2dyb3VuZCA9IHAuY29uZmlnLnBhbGV0dGUuY3NzQ29sb3I7XG4gICAgICBjYXJkLmFwcGVuZENoaWxkKHN3KTtcblxuICAgICAgY29uc3QgbWV0YSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpO1xuICAgICAgbWV0YS5jbGFzc05hbWUgPSAncGxheWVyLW1ldGEnO1xuXG4gICAgICBjb25zdCBuYW1lUm93ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XG4gICAgICBuYW1lUm93LmNsYXNzTmFtZSA9ICdwbGF5ZXItbmFtZS1yb3cnO1xuICAgICAgbmFtZVJvdy50ZXh0Q29udGVudCA9IHAuY29uZmlnLm5hbWU7XG4gICAgICBpZiAocC5jb25maWcuaXNBSSkge1xuICAgICAgICBjb25zdCB0YWcgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzcGFuJyk7XG4gICAgICAgIHRhZy5jbGFzc05hbWUgPSAnYWktdGFnJztcbiAgICAgICAgdGFnLnRleHRDb250ZW50ID0gJ0FJJztcbiAgICAgICAgbmFtZVJvdy5hcHBlbmRDaGlsZCh0YWcpO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBwb3MgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdkaXYnKTtcbiAgICAgIHBvcy5jbGFzc05hbWUgPSAncGxheWVyLXBvcyc7XG4gICAgICBpZiAocC5maW5pc2hlZFJhbmsgIT09IG51bGwpIHtcbiAgICAgICAgcG9zLnRleHRDb250ZW50ID0gYFx1RDgzQ1x1REZDNiAjJHtwLmZpbmlzaGVkUmFua30gKDEzMilgO1xuICAgICAgfSBlbHNlIGlmIChwLnNxdWFyZSA9PT0gMCkge1xuICAgICAgICBwb3MudGV4dENvbnRlbnQgPSAnTmVlZHMgMSc7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBwb3MudGV4dENvbnRlbnQgPSBgU3F1YXJlICR7cC5zcXVhcmV9YDtcbiAgICAgIH1cblxuICAgICAgbWV0YS5hcHBlbmRDaGlsZChuYW1lUm93KTtcbiAgICAgIG1ldGEuYXBwZW5kQ2hpbGQocG9zKTtcbiAgICAgIGNhcmQuYXBwZW5kQ2hpbGQobWV0YSk7XG4gICAgICB0aGlzLnBsYXllcnNHcmlkLmFwcGVuZENoaWxkKGNhcmQpO1xuICAgIH1cblxuICAgIC8vIDIuIEFjdGl2ZSBQbGF5ZXIgUm9sbCBDaGlwcyAmIFZlbHZldCBUaW50XG4gICAgY29uc3QgYWN0aXZlID0gcGxheWVyc1thY3RpdmVJbmRleF07XG4gICAgaWYgKCFhY3RpdmUpIHJldHVybjtcblxuICAgIHRoaXMucm9sbHNUaXRsZS50ZXh0Q29udGVudCA9IGAke2FjdGl2ZS5jb25maWcubmFtZX0ncyByb2xsc2A7XG4gICAgdGhpcy5yb2xsc1N0YXR1cy50ZXh0Q29udGVudCA9IHJvbGxzU3RhdHVzVGV4dDtcbiAgICB0aGlzLnJvbGxDaGlwcy5pbm5lckhUTUwgPSAnJztcbiAgICBmb3IgKGNvbnN0IHIgb2YgYWN0aXZlLnJvbGxzVGhpc1R1cm4pIHtcbiAgICAgIGNvbnN0IGNoaXAgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzcGFuJyk7XG4gICAgICBjaGlwLmNsYXNzTmFtZSA9IGByb2xsLWNoaXAgJHtyLmJvbnVzID8gJ2JvbnVzJyA6ICcnfSAkeyFyLnVzZWQgPyAndW51c2VkJyA6ICcnfWA7XG4gICAgICBjaGlwLnRleHRDb250ZW50ID0gU3RyaW5nKHIudmFsdWUpO1xuICAgICAgdGhpcy5yb2xsQ2hpcHMuYXBwZW5kQ2hpbGQoY2hpcCk7XG4gICAgfVxuXG4gICAgLy8gVmVsdmV0IGFjY2VudCBtYXRjaGVzIHRoZSBhY3RpdmUgcGxheWVyJ3MgY29pbiBqZXdlbCBjb2xvciAobGlrZSByZWZlcmVuY2UhKVxuICAgIHRoaXMuZGljZVRyYXlXcmFwLnN0eWxlLnNldFByb3BlcnR5KCctLXZlbHZldC1hY2NlbnQnLCBhY3RpdmUuY29uZmlnLnBhbGV0dGUudmVsdmV0SGV4KTtcbiAgICB0aGlzLmRpY2VUcmF5V3JhcC5jbGFzc0xpc3QudG9nZ2xlKCdkaXNhYmxlZCcsICFjYW5IdW1hblJvbGwpO1xuICAgIHRoaXMuZGljZVRvdGFsQmFkZ2UudGV4dENvbnRlbnQgPSBkaWNlVG90YWwgIT09IG51bGwgPyBTdHJpbmcoZGljZVRvdGFsKSA6ICcnO1xuXG4gICAgY29uc3Qgcm9sbFZlcmIgPSB0aGlzLmlzQ29hcnNlUG9pbnRlciA/ICdUYXAgdGhlIGRpY2UgdG8gcm9sbCcgOiAnQ2xpY2sgZGljZSBvciBwcmVzcyBTcGFjZSc7XG4gICAgaWYgKGFjdGl2ZS5jb25maWcuaXNBSSkge1xuICAgICAgdGhpcy5kaWNlUHJvbXB0LnRleHRDb250ZW50ID0gYCR7YWN0aXZlLmNvbmZpZy5uYW1lfSAoQUkpIGlzIHBsYXlpbmcuLi5gO1xuICAgIH0gZWxzZSBpZiAoY2FuSHVtYW5Sb2xsKSB7XG4gICAgICB0aGlzLmRpY2VQcm9tcHQudGV4dENvbnRlbnQgPSBhY3RpdmUucm9sbHNUaGlzVHVybi5sZW5ndGggPiAwID8gJ1JvbGwgYWdhaW4gXHUyMDE0IHRhcCB0aGUgZGljZSEnIDogcm9sbFZlcmI7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuZGljZVByb21wdC50ZXh0Q29udGVudCA9IHJvbGxzU3RhdHVzVGV4dDtcbiAgICB9XG5cbiAgICB0aGlzLnR1cm5Td2F0Y2guc3R5bGUuYmFja2dyb3VuZCA9IGFjdGl2ZS5jb25maWcucGFsZXR0ZS5jc3NDb2xvcjtcbiAgICB0aGlzLnR1cm5QbGF5ZXJUaXRsZS50ZXh0Q29udGVudCA9IGFjdGl2ZS5jb25maWcuaXNBSVxuICAgICAgPyBgJHthY3RpdmUuY29uZmlnLm5hbWV9IChBSSlgXG4gICAgICA6IGFjdGl2ZS5jb25maWcubmFtZTtcbiAgICB0aGlzLnR1cm5EZXRhaWwudGV4dENvbnRlbnQgPSBzdGF0dXNUZXh0O1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsWUFBWUEsWUFBVzs7O0FDQXZCLElBQU0sV0FBVyxvQkFBSSxJQUFvQjtBQUVsQyxTQUFTLGdCQUFnQixLQUFhLFVBQTBCO0FBQ3JFLE1BQUk7QUFDRixVQUFNLE1BQU0sT0FBTyxjQUFjLFFBQVEsR0FBRztBQUM1QyxRQUFJLFFBQVEsUUFBUSxRQUFRLE9BQVcsUUFBTztBQUFBLEVBQ2hELFFBQVE7QUFBQSxFQUVSO0FBQ0EsU0FBTyxTQUFTLElBQUksR0FBRyxLQUFLO0FBQzlCO0FBRU8sU0FBUyxnQkFBZ0IsS0FBYSxPQUFxQjtBQUNoRSxXQUFTLElBQUksS0FBSyxLQUFLO0FBQ3ZCLE1BQUk7QUFDRixXQUFPLGNBQWMsUUFBUSxLQUFLLEtBQUs7QUFBQSxFQUN6QyxRQUFRO0FBQUEsRUFFUjtBQUNBLE1BQUk7QUFDRixXQUFPLFlBQVksU0FBUyxVQUFVLEtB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QSxNQUNBLFFBQVEsTUFBTTtBQUNaLGFBQUssU0FBUztBQUFBLE1BQ2hCO0FBQUEsTUFDQSxVQUFVLENBQUMsSUFBb0IsT0FBdUI7QUFDcEQsYUFBSyxZQUFZLElBQUksRUFBRTtBQUFBLE1BQ3pCO0FBQUEsTUFDQSxnQkFBZ0IsQ0FBQyxhQUFxQixXQUFtQjtBQUN2RCxjQUFNLElBQUksS0FBSyxRQUFRLFdBQVc7QUFDbEMsWUFBSSxDQUFDLEVBQUc7QUFDUixVQUFFLFNBQVMsS0FBSyxJQUFJLEdBQUcsS0FBSyxJQUFJLEtBQUssTUFBTSxDQUFDO0FBQzVDLFVBQUUsa0JBQWtCLEVBQUU7QUFDdEIsYUFBSyxXQUFXLE1BQU0saUJBQWlCLEtBQUssT0FBTztBQUNuRCxhQUFLLFFBQVE7QUFDYixhQUFLLGdCQUFnQjtBQUFBLE1BQ3ZCO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQSxFQUVRLE9BQU8sQ0FBQyxTQUF1QjtBQUNyQywwQkFBc0IsS0FBSyxJQUFJO0FBQy9CLFNBQUssTUFBTSxPQUFPLElBQUk7QUFDdEIsVUFBTSxLQUFLLEtBQUssSUFBSSxLQUFLLE1BQU0sU0FBUyxHQUFHLElBQUk7QUFFL0MsUUFBSSxDQUFDLEtBQUssUUFBUTtBQUNoQixXQUFLLGVBQWUsRUFBRTtBQUFBLElBQ3hCO0FBRUEsU0FBSyxXQUFXLE9BQU8sRUFBRTtBQUN6QixTQUFLLFNBQVMsT0FBTyxFQUFFO0FBQUEsRUFDekI7QUFDRjtBQUdBLFNBQVMsT0FBTyxPQUFPLE1BQU0sTUFBTTtBQUFDLENBQUMsRUFBRSxRQUFRLE1BQU07QUFDbkQsTUFBSSxpQkFBaUI7QUFDdkIsQ0FBQzsiLAogICJuYW1lcyI6IFsiVEhSRUUiLCAiVEhSRUUiLCAiVEhSRUUiLCAiVEhSRUUiLCAiVEhSRUUiLCAiVEhSRUUiLCAiR0xURkxvYWRlciJdCn0K
