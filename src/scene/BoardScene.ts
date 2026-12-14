import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BOARD_SURFACE_Y, BOARD_WORLD_H, BOARD_WORLD_W } from '../boardData';
import { Coins3DManager } from './Coins3D';
import { Ladders3DManager } from './Ladders3D';
import { Snakes3DManager } from './Snakes3D';

export class BoardScene {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;

  public readonly snakes: Snakes3DManager;
  public readonly ladders: Ladders3DManager;
  public readonly coins: Coins3DManager;

  private canvas: HTMLCanvasElement;
  private diyaLights: THREE.PointLight[] = [];
  private confettiGroup: THREE.Group | null = null;
  private confettiVelocities: THREE.Vector3[] = [];
  private elapsed = 0;

  private followOn = false;
  private followFocus: THREE.Vector3 | null = null;
  private defaultCamPos = new THREE.Vector3(0, 15.6, 8.8);
  private defaultTarget = new THREE.Vector3(0, 0.2, 0.35);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x211108);
    this.scene.fog = new THREE.FogExp2(0x211108, 0.015);

    this.camera = new THREE.PerspectiveCamera(40, 1.33, 0.2, 100);
    this.camera.position.copy(this.defaultCamPos);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.copy(this.defaultTarget);
    this.controls.minDistance = 8.0;
    this.controls.maxDistance = 26.0;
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

    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.resize();
    this.resetView();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xfff5de, 0x3b2212, 1.55);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0cf, 2.35);
    sun.position.set(7.5, 19.0, 9.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 42;
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xffcb78, 0.75);
    rim.position.set(-9, 10, -10);
    this.scene.add(rim);
  }

  private buildTableAndBoard(): void {
    const texLoader = new THREE.TextureLoader();

    // 1. Carved Indian Rosewood / Teak Tabletop
    const woodTex = texLoader.load('assets/textures/table_wood.png');
    woodTex.colorSpace = THREE.SRGBColorSpace;
    woodTex.wrapS = THREE.RepeatWrapping;
    woodTex.wrapT = THREE.RepeatWrapping;
    woodTex.repeat.set(3, 3);
    woodTex.anisotropy = 4;

    const tableGeo = new THREE.PlaneGeometry(52, 52);
    const tableMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.08,
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.rotation.x = -Math.PI / 2;
    table.position.y = 0;
    table.receiveShadow = true;
    this.scene.add(table);

    // 2. Ornate 3D Wooden Temple Frame around the 132-square Board
    const framePad = 0.56;
    const frameW = BOARD_WORLD_W + framePad * 2;
    const frameH = BOARD_WORLD_H + framePad * 2;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x45210e,
      roughness: 0.42,
      metalness: 0.14,
    });
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: 0xdba842,
      roughness: 0.28,
      metalness: 0.86,
    });

    const boardBase = new THREE.Mesh(
      new THREE.BoxGeometry(frameW, BOARD_SURFACE_Y, frameH),
      frameMat
    );
    boardBase.position.y = BOARD_SURFACE_Y * 0.5;
    boardBase.castShadow = true;
    boardBase.receiveShadow = true;
    this.scene.add(boardBase);

    // Raised beveled outer brass trim border
    const borderH = 0.07;
    const borderThick = 0.12;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(frameW + 0.04, borderH, borderThick), brassTrimMat);
    topBar.position.set(0, BOARD_SURFACE_Y + borderH * 0.3, -frameH * 0.5 + borderThick * 0.5);
    this.scene.add(topBar);

    const botBar = topBar.clone();
    botBar.position.z = frameH * 0.5 - borderThick * 0.5;
    this.scene.add(botBar);

    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(borderThick, borderH, frameH), brassTrimMat);
    leftBar.position.set(-frameW * 0.5 + borderThick * 0.5, BOARD_SURFACE_Y + borderH * 0.3, 0);
    this.scene.add(leftBar);

    const rightBar = leftBar.clone();
    rightBar.position.x = frameW * 0.5 - borderThick * 0.5;
    this.scene.add(rightBar);

    // Decorative brass corner medallions
    const cornerGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.1, 16);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(cornerGeo, brassTrimMat);
        corner.position.set(sx * (frameW * 0.5 - 0.06), BOARD_SURFACE_Y + 0.04, sz * (frameH * 0.5 - 0.06));
        corner.castShadow = true;
        this.scene.add(corner);
      }
    }

    // 3. High-Resolution Traditional Paramapadham Board Artwork Surface
    const boardTex = texLoader.load('assets/textures/board.png');
    boardTex.colorSpace = THREE.SRGBColorSpace;
    boardTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const boardPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(BOARD_WORLD_W, BOARD_WORLD_H),
      new THREE.MeshStandardMaterial({
        map: boardTex,
        roughness: 0.55,
        metalness: 0.04,
      })
    );
    boardPlane.rotation.x = -Math.PI / 2;
    boardPlane.position.y = BOARD_SURFACE_Y + 0.002;
    boardPlane.receiveShadow = true;
    this.scene.add(boardPlane);

    // 4. Two Flanking Brass Temple Diya Lamps on the Tabletop for Warm Atmosphere
    this.buildTempleDiya(-frameW * 0.5 - 1.35, -frameH * 0.34, brassTrimMat);
    this.buildTempleDiya(frameW * 0.5 + 1.35, -frameH * 0.34, brassTrimMat);
  }

  private buildTempleDiya(x: number, z: number, brassMat: THREE.Material): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.16, 20), brassMat);
    base.position.y = 0.08;
    base.castShadow = true;
    g.add(base);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.28, 0.24, 20), brassMat);
    bowl.position.y = 0.28;
    bowl.castShadow = true;
    g.add(bowl);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.32, 10),
      new THREE.MeshBasicMaterial({ color: 0xffd25a })
    );
    flame.position.set(0, 0.52, 0.14);
    g.add(flame);

    const light = new THREE.PointLight(0xffa73b, 6.5, 9.5, 2);
    light.position.set(0, 0.85, 0.14);
    g.add(light);
    this.diyaLights.push(light);

    this.scene.add(g);
  }

  public triggerVictoryParticles(): void {
    if (this.confettiGroup) {
      this.scene.remove(this.confettiGroup);
    }
    const group = new THREE.Group();
    const colors = [0xffd859, 0xff6b4a, 0x6ef09c, 0x7ab8ff, 0xfff3c4];
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    this.confettiVelocities = [];

    for (let i = 0; i < 65; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        emissive: colors[i % colors.length],
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.6,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(
        (Math.random() - 0.5) * 9.5,
        4.5 + Math.random() * 5.0,
        (Math.random() - 0.5) * 10.5
      );
      group.add(m);
      this.confettiVelocities.push(
        new THREE.Vector3((Math.random() - 0.5) * 1.4, -1.5 - Math.random() * 1.5, (Math.random() - 0.5) * 1.4)
      );
    }
    this.confettiGroup = group;
    this.scene.add(group);
  }

  public clearVictoryParticles(): void {
    if (this.confettiGroup) {
      this.scene.remove(this.confettiGroup);
      this.confettiGroup = null;
      this.confettiVelocities = [];
    }
  }

  public resetView(): void {
    const aspect = this.camera.aspect || 1.3;
    // Automatically pull back on narrower viewports so the full 132-square board & waiting rail fit cleanly
    const distScale = aspect < 1.05 ? 1.24 : aspect < 1.25 ? 1.12 : 1.0;
    this.defaultTarget.set(0, 0.2, 0.55);
    this.defaultCamPos.set(0, 17.5 * distScale, 9.2 * distScale);
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
  }

  /**
   * Zoom mode (the 2D game's 🔍 button): the camera moves in close and keeps following the coin that
   * is moving, or the coin whose turn it is. Turning it off goes back to the whole-board view.
   */
  public setFollow(on: boolean, focus?: THREE.Vector3): void {
    this.followOn = on;
    if (on) {
      const f = focus ?? this.controls.target.clone();
      this.followFocus = f.clone();
      const offset = new THREE.Vector3(0, 7.2, 4.6);
      this.controls.target.copy(f);
      this.camera.position.copy(f).add(offset);
      this.controls.update();
    } else {
      this.followFocus = null;
      this.resetView();
    }
  }

  public isFollowing(): boolean {
    return this.followOn;
  }

  /** The point the zoomed camera should keep in view. */
  public setFocus(p: THREE.Vector3): void {
    if (!this.followOn) return;
    if (!this.followFocus) this.followFocus = new THREE.Vector3();
    this.followFocus.set(
      THREE.MathUtils.clamp(p.x, -5.5, 5.5),
      THREE.MathUtils.clamp(p.y, 0.0, 1.5),
      THREE.MathUtils.clamp(p.z, -6.5, 7.8)
    );
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(200, parent.clientWidth);
    const h = Math.max(200, parent.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public update(dt: number): void {
    this.elapsed += dt;

    // Gentle flicker on temple diya lamps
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

    // Zoom mode: glide the camera (keeping the player's own angle and distance) towards the coin in focus
    if (this.followOn && this.followFocus) {
      const k = 1 - Math.exp(-dt * 3.2);
      const delta = this.followFocus.clone().sub(this.controls.target).multiplyScalar(k);
      this.controls.target.add(delta);
      this.camera.position.add(delta);
    }

    // Clamp OrbitControls target over the board area
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -5.5, 5.5);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -6.5, 7.8);
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 0.0, 1.5);
    this.controls.update();

    this.renderer.render(this.scene, this.camera);
  }
}
