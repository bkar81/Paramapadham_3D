import * as THREE from 'three';
import { BOARD_SURFACE_Y, getSquareWorldPos, SNAKES } from '../boardData';
import { SnakeDef } from '../types';

export interface Snake3DInstance {
  def: SnakeDef;
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  bodyMesh: THREE.Mesh;
  bodyGeo: THREE.BufferGeometry;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  tongueMesh: THREE.Mesh;
  // Precomputed tubular frame data for fast real-time swallowing bulge deformation
  tubularSegs: number;
  radialSegs: number;
  spinePoints: THREE.Vector3[];
  spineNormals: THREE.Vector3[];
  spineBinormals: THREE.Vector3[];
  baseRadii: number[];
  // Animation states
  bulgeT: number; // -1 = inactive, 0..1 = coin traveling head -> tail
  bulgeStrength: number;
  jawOpen: number; // 0..1
  baseHeadPos: THREE.Vector3;
  phaseOffset: number;
}

function createSnakeScaleTexture(primaryHex: number, secondaryHex: number, bellyHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const pCol = new THREE.Color(primaryHex);
  const sCol = new THREE.Color(secondaryHex);
  const bCol = new THREE.Color(bellyHex);

  // Base gradient (belly along bottom edge, dorsal scales along middle/top)
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#' + pCol.getHexString());
  grad.addColorStop(0.38, '#' + pCol.clone().multiplyScalar(0.82).getHexString());
  grad.addColorStop(0.55, '#' + bCol.getHexString());
  grad.addColorStop(0.72, '#' + pCol.clone().multiplyScalar(0.82).getHexString());
  grad.addColorStop(1.0, '#' + pCol.getHexString());
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Diamond / chevron temple serpent scale pattern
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

      // Alternating diamond accent marks along dorsal ridge
      if ((r === 0 || r === 1 || r === 6 || r === 7) && (col + r) % 2 === 0) {
        ctx.fillStyle = '#' + sCol.getHexString();
        ctx.globalAlpha = 0.72;
        ctx.fill();
      }
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = '#1b1106';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 1);
  tex.anisotropy = 4;
  return tex;
}

export class Snakes3DManager {
  public readonly group = new THREE.Group();
  private instances = new Map<number, Snake3DInstance>();

  constructor() {
    this.group.name = 'Snakes3D';
    for (let i = 0; i < SNAKES.length; i++) {
      const inst = this.buildSnake(SNAKES[i], i);
      this.instances.set(SNAKES[i].head, inst);
      this.group.add(inst.group);
    }
  }

  public getSnakeByHead(headSquare: number): Snake3DInstance | undefined {
    return this.instances.get(headSquare);
  }

  private buildSnake(def: SnakeDef, index: number): Snake3DInstance {
    const snakeGroup = new THREE.Group();
    snakeGroup.name = `Snake_${def.head}_${def.tail}`;

    // Build organic curved path from head -> viaSquares -> tail
    const headPos = getSquareWorldPos(def.head, 0.28);
    const tailPos = getSquareWorldPos(def.tail, 0.05);

    const ctrlPts: THREE.Vector3[] = [headPos.clone()];
    if (def.viaSquares && def.viaSquares.length > 0) {
      for (let i = 0; i < def.viaSquares.length; i++) {
        const p = getSquareWorldPos(def.viaSquares[i], 0.14);
        // Gentle lateral S-wave offset so the serpent undulates organically
        const sign = i % 2 === 0 ? 1 : -1;
        p.x += sign * 0.16;
        ctrlPts.push(p);
      }
    } else {
      // Short snake: insert two natural S-curve inflection points
      const dir = new THREE.Vector3().subVectors(tailPos, headPos);
      const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
      const sway = Math.min(0.45, dir.length() * 0.22);
      const p1 = headPos.clone().lerp(tailPos, 0.33).addScaledVector(perp, sway);
      p1.y = BOARD_SURFACE_Y + 0.15;
      const p2 = headPos.clone().lerp(tailPos, 0.68).addScaledVector(perp, -sway * 0.85);
      p2.y = BOARD_SURFACE_Y + 0.11;
      ctrlPts.push(p1, p2);
    }
    ctrlPts.push(tailPos.clone());

    const curve = new THREE.CatmullRomCurve3(ctrlPts, false, 'catmullrom', 0.5);
    const curveLen = curve.getLength();

    const tubularSegs = Math.max(36, Math.min(96, Math.round(curveLen * 10)));
    const radialSegs = 12;

    const spinePoints: THREE.Vector3[] = [];
    const spineNormals: THREE.Vector3[] = [];
    const spineBinormals: THREE.Vector3[] = [];
    const baseRadii: number[] = [];

    const frames = curve.computeFrenetFrames(tubularSegs, false);
    const maxRadius = def.hooded ? 0.145 : 0.105;

    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      const pt = curve.getPointAt(t);
      // Keep serpent resting naturally on board with slight raised neck near head
      const neckLift = Math.exp(-t * 14) * (def.hooded ? 0.26 : 0.14);
      const radius = maxRadius * (0.35 + 0.65 * Math.sin(Math.pow(1 - t, 0.72) * Math.PI * 0.82)) * (1 - 0.82 * Math.pow(t, 2.2));
      const clampedR = Math.max(0.018, radius);
      pt.y = BOARD_SURFACE_Y + clampedR * 0.88 + neckLift;

      spinePoints.push(pt);
      spineNormals.push(frames.normals[i].clone());
      spineBinormals.push(frames.binormals[i].clone());
      baseRadii.push(clampedR);
    }

    // Build deformable tube BufferGeometry
    const vertCount = (tubularSegs + 1) * (radialSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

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

    const bodyGeo = new THREE.BufferGeometry();
    bodyGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    bodyGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    bodyGeo.setIndex(indices);

    const scaleTex = createSnakeScaleTexture(def.colorPrimary, def.colorSecondary, def.bellyColor);
    const bodyMat = new THREE.MeshStandardMaterial({
      map: scaleTex,
      roughness: 0.34,
      metalness: 0.14,
    });

    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    snakeGroup.add(bodyMesh);

    // Sculpted 3D Head + Cobra Hood + Articulated Swallowing Jaw
    const headGroup = new THREE.Group();
    const headBasePos = spinePoints[0].clone();
    headGroup.position.copy(headBasePos);

    // Face forward opposite to initial neck tangent (looking slightly upward/outward)
    const neckTangent = new THREE.Vector3().subVectors(spinePoints[0], spinePoints[2]).normalize();
    const yaw = Math.atan2(neckTangent.x, neckTangent.z);
    headGroup.rotation.y = yaw;

    const headScale = def.hooded ? 1.28 : 0.94;

    const headMat = new THREE.MeshStandardMaterial({
      color: def.colorPrimary,
      roughness: 0.32,
      metalness: 0.18,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: def.colorSecondary,
      roughness: 0.38,
      metalness: 0.25,
    });
    const mouthInnerMat = new THREE.MeshStandardMaterial({
      color: 0x7a121b,
      roughness: 0.65,
    });

    // Upper skull / snout
    const skullGeo = new THREE.SphereGeometry(0.15 * headScale, 16, 12);
    skullGeo.scale(1.08, 0.65, 1.48);
    const skull = new THREE.Mesh(skullGeo, headMat);
    skull.position.set(0, 0.045 * headScale, 0.08 * headScale);
    skull.castShadow = true;
    headGroup.add(skull);

    // Inner crimson mouth cavity (visible when jaw opens to swallow!)
    const cavityGeo = new THREE.SphereGeometry(0.11 * headScale, 12, 10);
    cavityGeo.scale(0.95, 0.55, 1.15);
    const cavity = new THREE.Mesh(cavityGeo, mouthInnerMat);
    cavity.position.set(0, 0.01 * headScale, 0.07 * headScale);
    headGroup.add(cavity);

    // Articulated Lower Jaw pivot
    const jawGroup = new THREE.Group();
    jawGroup.position.set(0, -0.01 * headScale, 0.0);
    const jawGeo = new THREE.SphereGeometry(0.12 * headScale, 14, 10);
    jawGeo.scale(0.95, 0.42, 1.38);
    const jawMesh = new THREE.Mesh(jawGeo, accentMat);
    jawMesh.position.set(0, -0.02 * headScale, 0.09 * headScale);
    jawGroup.add(jawMesh);

    // Two tiny pearly fangs on upper jaw
    const fangGeo = new THREE.ConeGeometry(0.014 * headScale, 0.065 * headScale, 6);
    const fangMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.25 });
    for (const sx of [-0.065, 0.065]) {
      const fang = new THREE.Mesh(fangGeo, fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(sx * headScale, -0.005 * headScale, 0.18 * headScale);
      headGroup.add(fang);
    }
    headGroup.add(jawGroup);

    // Glowing golden/amber eyes
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xffd026,
      emissive: 0x9c4800,
      emissiveIntensity: 0.6,
      roughness: 0.15,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0a0604 });
    const eyeGeo = new THREE.SphereGeometry(0.032 * headScale, 10, 8);
    const pupilGeo = new THREE.SphereGeometry(0.016 * headScale, 8, 6);
    for (const sx of [-0.095, 0.095]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * headScale, 0.08 * headScale, 0.11 * headScale);
      headGroup.add(eye);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(sx * headScale * 1.12, 0.082 * headScale, 0.132 * headScale);
      headGroup.add(pupil);
    }

    // Flared Cobra Hood for major serpents (106->1, 75->10, 59->8)
    if (def.hooded) {
      const hoodGeo = new THREE.SphereGeometry(0.27, 18, 12);
      hoodGeo.scale(1.18, 0.24, 1.35);
      const hood = new THREE.Mesh(hoodGeo, accentMat);
      hood.position.set(0, -0.02, -0.14);
      hood.rotation.x = 0.28;
      hood.castShadow = true;
      headGroup.add(hood);

      // Traditional spectacle markings on cobra hood
      const markGeo = new THREE.TorusGeometry(0.055, 0.014, 8, 16);
      const markMat = new THREE.MeshStandardMaterial({ color: 0x3b1808, roughness: 0.5 });
      for (const sx of [-0.11, 0.11]) {
        const mark = new THREE.Mesh(markGeo, markMat);
        mark.rotation.x = Math.PI / 2 + 0.28;
        mark.position.set(sx, 0.04, -0.14);
        headGroup.add(mark);
      }
    }

    // Forked crimson tongue
    const tongueGeo = new THREE.BoxGeometry(0.022 * headScale, 0.008 * headScale, 0.18 * headScale);
    const tongueMat = new THREE.MeshBasicMaterial({ color: 0xe61c2e });
    const tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
    tongueMesh.position.set(0, 0.008 * headScale, 0.25 * headScale);
    headGroup.add(tongueMesh);

    snakeGroup.add(headGroup);

    const inst: Snake3DInstance = {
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
      phaseOffset: index * 1.17,
    };

    this.updateSnakeBodyGeometry(inst);
    return inst;
  }

  /**
   * Rebuilds vertex positions along the serpent tube, applying the real-time
   * muscular swallowing bulge at inst.bulgeT (0 = head, 1 = tail).
   */
  public updateSnakeBodyGeometry(inst: Snake3DInstance): void {
    const posAttr = inst.bodyGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const { tubularSegs, radialSegs, spinePoints, spineNormals, spineBinormals, baseRadii, bulgeT, bulgeStrength } = inst;

    const sigma = 0.065; // Width of the swallowed coin bulge along the snake
    const inv2Sig2 = 1 / (2 * sigma * sigma);

    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      const center = spinePoints[i];
      const N = spineNormals[i];
      const B = spineBinormals[i];

      let r = baseRadii[i];
      let liftY = 0;
      if (bulgeT >= 0 && bulgeStrength > 0.001) {
        const dt = t - bulgeT;
        const gauss = Math.exp(-dt * dt * inv2Sig2) * bulgeStrength;
        // Dramatic visible swallowing lump traveling down the serpent!
        r += gauss * 0.24;
        liftY = gauss * 0.15;
      }

      for (let j = 0; j <= radialSegs; j++) {
        const angle = (j / radialSegs) * Math.PI * 2;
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
  public setSwallowState(headSquare: number, bulgeT: number, bulgeStrength: number, jawOpen: number): void {
    const inst = this.instances.get(headSquare);
    if (!inst) return;
    inst.bulgeT = bulgeT;
    inst.bulgeStrength = bulgeStrength;
    inst.jawOpen = jawOpen;
    inst.jawGroup.rotation.x = jawOpen * 1.15; // Wide open gulping jaw!
    this.updateSnakeBodyGeometry(inst);
  }

  public getSpinePoint(headSquare: number, t: number): THREE.Vector3 {
    const inst = this.instances.get(headSquare);
    if (!inst) return new THREE.Vector3();
    const clamped = Math.max(0, Math.min(1, t));
    const idxFloat = clamped * inst.tubularSegs;
    const i0 = Math.floor(idxFloat);
    const i1 = Math.min(inst.tubularSegs, i0 + 1);
    const frac = idxFloat - i0;
    return inst.spinePoints[i0].clone().lerp(inst.spinePoints[i1], frac);
  }

  public updateIdle(elapsed: number): void {
    for (const inst of this.instances.values()) {
      const p = elapsed * 2.2 + inst.phaseOffset;
      // Subtle living breath sway on head
      inst.headGroup.position.y = inst.baseHeadPos.y + Math.sin(p) * 0.018;
      // Periodic tongue flick
      const flickCycle = (elapsed * 0.55 + inst.phaseOffset) % 3.4;
      const showTongue = flickCycle < 0.35 && inst.jawOpen < 0.1;
      inst.tongueMesh.visible = showTongue;
      if (showTongue) {
        inst.tongueMesh.scale.z = 0.65 + 0.55 * Math.sin(flickCycle * Math.PI * 12);
      }
      // Keep jaw angle synced
      inst.jawGroup.rotation.x = inst.jawOpen * 1.15;
    }
  }
}
