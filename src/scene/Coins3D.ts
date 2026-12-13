import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  BOARD_SURFACE_Y,
  getMultiCoinOffset,
  getSquareWorldPos,
  getWaitingWorldPos,
} from '../boardData';
import { PlayerState } from '../types';

export interface CoinVisual {
  playerIndex: number;
  root: THREE.Group;
  model: THREE.Object3D;
  haloRing: THREE.Mesh;
  baseScale: number;
}

export class Coins3DManager {
  public readonly group = new THREE.Group();
  private templateScene: THREE.Object3D | null = null;
  private coins: CoinVisual[] = [];
  private activePlayerIndex = 0;

  constructor() {
    this.group.name = 'PlayerCoins3D';
  }

  public async loadModel(): Promise<void> {
    const loader = new GLTFLoader();
    try {
      const gltf = await loader.loadAsync('assets/models/coin.glb');
      this.templateScene = gltf.scene;
    } catch {
      this.templateScene = this.createFallbackCoin();
    }
  }

  private createFallbackCoin(): THREE.Group {
    const g = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.5, 0.22, 24),
      new THREE.MeshStandardMaterial({ color: 0xd4a23c, metalness: 0.85, roughness: 0.25 })
    );
    base.position.y = 0.11;
    g.add(base);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.42, 0.65, 24),
      new THREE.MeshStandardMaterial({ name: 'CoinJewel', color: 0xffffff, metalness: 0.25, roughness: 0.15 })
    );
    body.position.y = 0.52;
    g.add(body);

    const top = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 20, 16),
      new THREE.MeshStandardMaterial({ name: 'CoinJewel', color: 0xffffff, metalness: 0.25, roughness: 0.15 })
    );
    top.position.y = 1.0;
    g.add(top);
    return g;
  }

  public rebuildForPlayers(players: PlayerState[]): void {
    // Clear previous coins
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.coins = [];

    const source = this.templateScene ?? this.createFallbackCoin();
    const coinScale = 0.54;

    for (const p of players) {
      const root = new THREE.Group();
      root.name = `Coin_${p.config.name}`;

      const model = source.clone(true);
      model.scale.setScalar(coinScale);

      const jewelMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(p.config.palette.hex),
        emissive: new THREE.Color(p.config.palette.emissiveHex),
        emissiveIntensity: 0.28,
        metalness: 0.22,
        roughness: 0.14,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      });

      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xe0b248,
        metalness: 0.88,
        roughness: 0.26,
      });

      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const origName = (mesh.material as THREE.Material)?.name || '';
          if (origName.includes('Jewel') || mesh.name.includes('Body') || mesh.name.includes('Finial')) {
            mesh.material = jewelMat;
          } else {
            mesh.material = brassMat;
          }
        }
      });

      root.add(model);

      // Subtle glowing golden halo ring under active player's coin
      const haloGeo = new THREE.RingGeometry(0.28, 0.38, 28);
      haloGeo.rotateX(-Math.PI / 2);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffd76b,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      });
      const haloRing = new THREE.Mesh(haloGeo, haloMat);
      haloRing.position.y = 0.02;
      haloRing.visible = false;
      root.add(haloRing);

      this.group.add(root);
      this.coins.push({
        playerIndex: p.index,
        root,
        model,
        haloRing,
        baseScale: coinScale,
      });
    }

    this.layoutAllResting(players);
  }

  public setActivePlayer(index: number): void {
    this.activePlayerIndex = index;
    for (const c of this.coins) {
      c.haloRing.visible = c.playerIndex === index;
    }
  }

  public getCoin(playerIndex: number): CoinVisual | undefined {
    return this.coins[playerIndex];
  }

  public getRestingPosition(players: PlayerState[], playerIndex: number): THREE.Vector3 {
    const p = players[playerIndex];
    if (!p) return new THREE.Vector3();
    if (p.square <= 0) {
      return getWaitingWorldPos(playerIndex, players.length);
    }
    const sameSq = players.filter((other) => other.square === p.square);
    const slot = sameSq.findIndex((other) => other.index === playerIndex);
    const base = getSquareWorldPos(p.square, 0);
    const off = getMultiCoinOffset(slot, sameSq.length);
    return base.add(off);
  }

  public layoutAllResting(players: PlayerState[], excludePlayerIndex = -1): void {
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

  public updateIdle(elapsed: number): void {
    const active = this.coins[this.activePlayerIndex];
    if (active && active.haloRing.visible) {
      const pulse = 1.0 + 0.1 * Math.sin(elapsed * 4.5);
      active.haloRing.scale.setScalar(pulse);
      (active.haloRing.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.3 * Math.sin(elapsed * 4.5);
    }
  }

  public getSquareHopPos(fromSq: number, toSq: number, t: number, players: PlayerState[], playerIndex: number): THREE.Vector3 {
    const p0 = fromSq <= 0 ? getWaitingWorldPos(playerIndex, players.length) : getSquareWorldPos(fromSq, 0);
    const p1 = toSq <= 0 ? getWaitingWorldPos(playerIndex, players.length) : getSquareWorldPos(toSq, 0);
    const pos = p0.clone().lerp(p1, t);
    const arcHeight = fromSq <= 0 ? 0.65 : 0.44;
    pos.y = Math.max(BOARD_SURFACE_Y, pos.y) + Math.sin(t * Math.PI) * arcHeight;
    return pos;
  }
}
