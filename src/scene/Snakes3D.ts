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
  tongueMesh: THREE.Object3D;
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

/**
 * Skin for the head: top half of the picture is the crown (seen from above, snout at the top),
 * bottom half is the pale underside of the jaw.
 */
function createSnakeHeadTexture(primaryHex: number, secondaryHex: number, bellyHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const p = new THREE.Color(primaryHex);
  const dark = p.clone().multiplyScalar(0.62);
  const sec = new THREE.Color(secondaryHex);
  const belly = new THREE.Color(bellyHex);
  const hex = (col: THREE.Color) => '#' + col.getHexString();

  // underside
  ctx.fillStyle = hex(belly);
  ctx.fillRect(0, 128, 256, 128);
  ctx.strokeStyle = 'rgba(40,25,10,0.25)';
  ctx.lineWidth = 1.2;
  for (let y = 136; y < 256; y += 9) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // crown: darker along the middle, lighter towards the lips
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, hex(belly));
  g.addColorStop(0.07, hex(p));
  g.addColorStop(0.5, hex(dark));
  g.addColorStop(0.93, hex(p));
  g.addColorStop(1, hex(belly));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  // dark stripe from the eye back to the jaw on each side, edged with the accent colour
  for (const x of [34, 222]) {
    ctx.fillStyle = hex(sec);
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x - 11, 34, 22, 94);
    ctx.fillStyle = hex(dark.clone().multiplyScalar(0.7));
    ctx.globalAlpha = 1;
    ctx.fillRect(x - 6, 30, 12, 98);
  }
  // V mark on the back of the head
  ctx.strokeStyle = hex(sec);
  ctx.lineWidth = 9;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(70, 124);
  ctx.lineTo(128, 70);
  ctx.lineTo(186, 124);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // small scales behind, big plates on the snout
  ctx.strokeStyle = 'rgba(15,8,2,0.35)';
  ctx.lineWidth = 1;
  for (let row = 0; row < 7; row++) {
    const y = 128 - row * 8;
    for (let x = (row % 2) * 5; x < 256; x += 10) {
      ctx.beginPath();
      ctx.arc(x, y, 5.5, Math.PI, 0);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(15,8,2,0.45)';
  ctx.lineWidth = 1.6;
  const plates: [number, number, number, number][] = [
    [96, 52, 64, 26], [100, 26, 56, 22], [108, 4, 40, 18], [70, 48, 24, 30], [162, 48, 24, 30],
  ];
  for (const [x, y, w, h] of plates) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Sculpted snake head: wide at the jaw, narrowing to a rounded snout, flat chin, brow ridges.
 * +Z is forward. UVs map the skin from above (back pattern on top, belly colour underneath).
 */
function createHeadGeometry(len: number, wid: number, hgt: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 48, 32);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const f = (v.z + 1) / 2; // 0 back .. 1 snout
    const taper = 1 - 0.58 * Math.pow(f, 1.05);
    const cheeks = 1 + 0.14 * Math.exp(-Math.pow((f - 0.3) / 0.18, 2));
    const x = v.x * wid * taper * cheeks;
    let y = v.y * hgt * (1 - 0.4 * Math.pow(f, 1.3));
    if (y > 0) y = hgt * (1 - 0.4 * Math.pow(f, 1.3)) * Math.pow(v.y, 0.75) * 0.92; // flatter crown
    else y *= 0.75;
    y += Math.max(0, v.y) * hgt * 0.3 * Math.exp(-Math.pow((f - 0.64) / 0.12, 2)) * Math.pow(Math.abs(v.x), 2);
    const z = v.z * len;
    pos.setXYZ(i, x, y, z);
    const side = Math.max(-1, Math.min(1, v.x)); // -1 right .. 1 left
    const across = (side + 1) / 2;
    // crown in the top half of the picture (snout at the top), underside in the bottom half
    uv.setXY(i, across, v.y >= 0 ? 0.5 + 0.5 * f : 0.5 - 0.5 * f);
  }
  geo.computeVertexNormals();
  return geo;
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

    // Sculpted snake head (no hood) + swallowing jaw
    const headGroup = new THREE.Group();
    const headBasePos = spinePoints[0].clone();
    headGroup.position.copy(headBasePos);
    const neckTangent = new THREE.Vector3().subVectors(spinePoints[0], spinePoints[2]);
    neckTangent.y = 0;
    neckTangent.normalize();
    headGroup.rotation.y = Math.atan2(neckTangent.x, neckTangent.z);
    headGroup.rotation.x = -0.06; // nose a little up

    // sized to the neck so the head is just a little wider than the body behind it
    const hs = def.hooded ? 1.38 : 1.0; // follows the neck thickness
    const L = 0.16 * hs, Wd = 0.108 * hs, Hh = 0.08 * hs;

    const headSkin = createSnakeHeadTexture(def.colorPrimary, def.colorSecondary, def.bellyColor);
    const headMat = new THREE.MeshStandardMaterial({ map: headSkin, roughness: 0.32, metalness: 0.14 });
    const head = new THREE.Mesh(createHeadGeometry(L, Wd, Hh), headMat);
    head.position.set(0, -0.004 * hs, L * 0.42);
    head.castShadow = true;
    headGroup.add(head);

    // red mouth inside, and the lower jaw that opens to swallow a coin
    const mouthInnerMat = new THREE.MeshStandardMaterial({ color: 0x7a121b, roughness: 0.65 });
    const cavityGeo = new THREE.SphereGeometry(1, 16, 10);
    cavityGeo.scale(Wd * 0.42, Hh * 0.22, L * 0.62);
    const cavity = new THREE.Mesh(cavityGeo, mouthInnerMat);
    cavity.position.set(0, -0.01 * hs, L * 0.42);
    headGroup.add(cavity);
    const jawGroup = new THREE.Group();
    jawGroup.position.set(0, -0.008 * hs, 0);
    const jawMat = new THREE.MeshStandardMaterial({ color: def.bellyColor, roughness: 0.4 });
    const jawGeo = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
    jawGeo.scale(Wd * 0.82, Hh * 0.4, L * 0.92);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.position.set(0, -0.006 * hs, L * 0.45);
    jawGroup.add(jawMesh);
    headGroup.add(jawGroup);

    // amber eyes with a black slit pupil
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xf2c21a, emissive: 0x6a3a00, emissiveIntensity: 0.35, roughness: 0.1 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x050302, roughness: 0.1 });
    const eyeGeo = new THREE.SphereGeometry(0.013 * hs, 16, 12);
    const pupilGeo = new THREE.SphereGeometry(0.0145 * hs, 12, 10);
    pupilGeo.scale(0.3, 0.85, 0.3);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * Wd * 0.5, Hh * 0.42, L * 0.72);
      headGroup.add(eye);
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(sx * (Wd * 0.5 + 0.008 * hs), Hh * 0.43, L * 0.75);
      pupil.rotation.y = sx * 0.9;
      headGroup.add(pupil);
    }
    // nostrils
    const nosGeo = new THREE.SphereGeometry(0.0032 * hs, 8, 6);
    for (const sx of [-1, 1]) {
      const n = new THREE.Mesh(nosGeo, pupilMat);
      n.position.set(sx * 0.013 * hs, Hh * 0.2, L * 1.33);
      headGroup.add(n);
    }

    // forked red tongue
    const tongueMat = new THREE.MeshStandardMaterial({ color: 0xd0142a, roughness: 0.45 });
    const tongueMesh = new THREE.Group();
    const stemGeo = new THREE.CylinderGeometry(0.005, 0.006, 0.1, 6);
    stemGeo.rotateX(Math.PI / 2);
    stemGeo.translate(0, 0, 0.05);
    tongueMesh.add(new THREE.Mesh(stemGeo, tongueMat));
    const forkGeo = new THREE.CylinderGeometry(0.0025, 0.0045, 0.05, 6);
    forkGeo.rotateX(Math.PI / 2);
    forkGeo.translate(0, 0, 0.025);
    for (const sx of [-1, 1]) {
      const fk = new THREE.Mesh(forkGeo, tongueMat);
      fk.position.set(0, 0, 0.095);
      fk.rotation.y = sx * 0.38;
      tongueMesh.add(fk);
    }
    tongueMesh.position.set(0, -0.012 * hs, L * 1.3);
    tongueMesh.scale.setScalar(hs);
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
    inst.jawGroup.rotation.x = jawOpen * 0.9; // Wide open gulping jaw!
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
        inst.tongueMesh.scale.z = inst.tongueMesh.scale.x * (0.7 + 0.3 * Math.sin(flickCycle * Math.PI * 12));
      }
      // Keep jaw angle synced
      inst.jawGroup.rotation.x = inst.jawOpen * 0.9;
    }
  }
}
