import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

interface DieAnim {
  mesh: THREE.Object3D;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startRot: THREE.Euler;
  targetRotX: number;
  targetRotY: number;
  spinTurnsX: number;
  spinTurnsY: number;
  bouncePhase: number;
}

/**
 * Maps dhayakattai face value (0, 1, 2, 3 dots) to the X-axis rotation
 * that puts that face pointing straight UP (+Y) toward the tray camera.
 * Verified against dhayakattai.glb geometry:
 *   0 dots (blank) = +Y face -> rotX = 0
 *   1 dot          = -Z face -> rotX = +PI/2
 *   2 dots         = -Y face -> rotX = PI
 *   3 dots         = +Z face -> rotX = -PI/2
 */
function faceToTargetRotX(face: 0 | 1 | 2 | 3): number {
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

export class DiceTray3D {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private die1: THREE.Object3D | null = null;
  private die2: THREE.Object3D | null = null;

  private rolling = false;
  private rollElapsed = 0;
  private readonly rollDuration = 0.88;
  private anims: DieAnim[] = [];
  private onRollComplete: (() => void) | null = null;
  private idleTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();

    // Slight top-down 3D angle looking into the velvet dice tray
    this.camera = new THREE.PerspectiveCamera(34, 2.1, 0.1, 30);
    this.camera.position.set(0, 6.4, 2.3);
    this.camera.lookAt(0, 0.1, 0);

    // Warm studio lighting for gleaming metallic brass dice
    const hemi = new THREE.HemisphereLight(0xfff4d6, 0x3b2310, 1.85);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffe9ba, 3.2);
    key.position.set(2.8, 7.5, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -3;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xffcf70, 1.4);
    rim.position.set(-3.5, 4.0, -2.5);
    this.scene.add(rim);

    // Shadow-catching transparent floor plane inside the velvet tray
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 6),
      new THREE.ShadowMaterial({ opacity: 0.42 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0;
    shadowPlane.receiveShadow = true;
    this.scene.add(shadowPlane);

    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.resize();
  }

  public async loadModels(): Promise<void> {
    const loader = new GLTFLoader();
    let baseDie: THREE.Object3D;
    try {
      const gltf = await loader.loadAsync('assets/models/dhayakattai.glb');
      baseDie = gltf.scene;
    } catch {
      baseDie = this.createFallbackDie();
    }

    const setupDie = (x: number, z: number, rotY: number, initialFace: 0 | 1 | 2 | 3) => {
      const d = baseDie.clone(true);
      d.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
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

  private createFallbackDie(): THREE.Group {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.72, 0.72),
      new THREE.MeshStandardMaterial({ color: 0xd9a73e, metalness: 0.85, roughness: 0.28 })
    );
    g.add(box);
    return g;
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(120, parent.clientWidth);
    const h = Math.max(80, parent.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public startRoll(d1: 0 | 1 | 2 | 3, d2: 0 | 1 | 2 | 3, onComplete: () => void): void {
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
        endPos: new THREE.Vector3(-1.38 + (Math.random() - 0.5) * 0.24, 0.39, (Math.random() - 0.5) * 0.38),
        startRot: this.die1.rotation.clone(),
        targetRotX: faceToTargetRotX(d1),
        targetRotY: r1y,
        spinTurnsX: 3 + Math.floor(Math.random() * 2),
        spinTurnsY: 1,
        bouncePhase: 0.0,
      },
      {
        mesh: this.die2,
        startPos: this.die2.position.clone(),
        endPos: new THREE.Vector3(1.38 + (Math.random() - 0.5) * 0.24, 0.39, (Math.random() - 0.5) * 0.38),
        startRot: this.die2.rotation.clone(),
        targetRotX: faceToTargetRotX(d2),
        targetRotY: r2y,
        spinTurnsX: 4 + Math.floor(Math.random() * 2),
        spinTurnsY: -1,
        bouncePhase: 0.18,
      },
    ];
  }

  public update(dt: number): void {
    this.idleTime += dt;

    if (this.rolling) {
      this.rollElapsed += dt;
      const t = Math.min(1, this.rollElapsed / this.rollDuration);
      const easeOut = 1 - Math.pow(1 - t, 3);

      for (const a of this.anims) {
        // Horizontal slide across velvet tray
        a.mesh.position.x = THREE.MathUtils.lerp(a.startPos.x, a.endPos.x, easeOut);
        a.mesh.position.z = THREE.MathUtils.lerp(a.startPos.z, a.endPos.z, easeOut);

        // Multi-bounce vertical arc
        const bounce = Math.abs(Math.sin((t * 2.6 + a.bouncePhase) * Math.PI)) * (1 - t) * 1.45;
        a.mesh.position.y = 0.39 + bounce;

        // Tumbling rotation settling cleanly onto the rolled face
        const totalX = a.targetRotX + a.spinTurnsX * Math.PI * 2;
        a.mesh.rotation.x = THREE.MathUtils.lerp(a.startRot.x, totalX, easeOut);
        a.mesh.rotation.y = THREE.MathUtils.lerp(a.startRot.y, a.targetRotY + a.spinTurnsY * Math.PI * 2, easeOut);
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
      // Very gentle gleaming breathing tilt while waiting for tap
      this.die1.position.y = 0.39 + Math.sin(this.idleTime * 2.2) * 0.012;
      this.die2.position.y = 0.39 + Math.sin(this.idleTime * 2.2 + 1.1) * 0.012;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
