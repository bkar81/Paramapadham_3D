import * as THREE from 'three';
import { BOARD_SURFACE_Y, getSquareWorldPos, LADDERS } from '../boardData';
import { LadderDef } from '../types';

export interface Ladder3DInstance {
  def: LadderDef;
  group: THREE.Group;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  rungCount: number;
}

export class Ladders3DManager {
  public readonly group = new THREE.Group();
  private instances = new Map<number, Ladder3DInstance>();

  constructor() {
    this.group.name = 'Ladders3D';

    const railMat = new THREE.MeshStandardMaterial({
      color: 0x9c652c,
      roughness: 0.52,
      metalness: 0.08,
    });
    const rungMat = new THREE.MeshStandardMaterial({
      color: 0xb9823f,
      roughness: 0.48,
      metalness: 0.08,
    });
    const lashingMat = new THREE.MeshStandardMaterial({
      color: 0x3b210d,
      roughness: 0.75,
      metalness: 0.05,
    });

    for (const def of LADDERS) {
      const inst = this.buildLadder(def, railMat, rungMat, lashingMat);
      this.instances.set(def.foot, inst);
      this.group.add(inst.group);
    }
  }

  public getLadderByFoot(footSquare: number): Ladder3DInstance | undefined {
    return this.instances.get(footSquare);
  }

  public getClimbPoint(footSquare: number, t: number): THREE.Vector3 {
    const inst = this.instances.get(footSquare);
    if (!inst) return new THREE.Vector3();
    const clamped = Math.max(0, Math.min(1, t));
    const p = inst.startPos.clone().lerp(inst.endPos, clamped);
    // Subtle hop arc per rung while climbing
    const rungBounce = Math.abs(Math.sin(clamped * inst.rungCount * Math.PI)) * 0.09;
    p.y += 0.09 + rungBounce;
    return p;
  }

  private buildLadder(
    def: LadderDef,
    railMat: THREE.Material,
    rungMat: THREE.Material,
    lashingMat: THREE.Material
  ): Ladder3DInstance {
    const ladderGroup = new THREE.Group();
    ladderGroup.name = `Ladder_${def.foot}_${def.top}`;

    // Foot rests slightly lower, top rests slightly higher for realistic 3D depth
    const startPos = getSquareWorldPos(def.foot, 0.06);
    const endPos = getSquareWorldPos(def.top, 0.14);

    const delta = new THREE.Vector3().subVectors(endPos, startPos);
    const length = delta.length();
    const mid = startPos.clone().add(endPos).multiplyScalar(0.5);

    const dir = delta.clone().normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(dir, up).normalize();

    const halfWidth = 0.21;
    const railRadius = 0.032;

    // Build orientation quaternion so local +Y aligns with ladder direction
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

    // Two carved wooden/bamboo side rails
    const railGeo = new THREE.CylinderGeometry(railRadius, railRadius * 1.06, length + 0.16, 10);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.copy(mid).addScaledVector(right, side * halfWidth);
      rail.quaternion.copy(quat);
      rail.castShadow = true;
      rail.receiveShadow = true;
      ladderGroup.add(rail);
    }

    // Evenly spaced 3D rungs + twine lashings at each rail junction
    const rungSpacing = 0.36;
    const rungCount = Math.max(4, Math.floor(length / rungSpacing));
    const rungGeo = new THREE.CylinderGeometry(0.022, 0.022, halfWidth * 2.18, 8);
    const rungQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), right);
    const lashGeo = new THREE.TorusGeometry(railRadius * 1.15, 0.012, 6, 12);

    for (let i = 1; i <= rungCount; i++) {
      const frac = i / (rungCount + 1);
      const pos = startPos.clone().lerp(endPos, frac);
      pos.y = Math.max(BOARD_SURFACE_Y + 0.045, pos.y);

      const rung = new THREE.Mesh(rungGeo, rungMat);
      rung.position.copy(pos);
      rung.quaternion.copy(rungQuat);
      rung.castShadow = true;
      rung.receiveShadow = true;
      ladderGroup.add(rung);

      // Bindings on both rails
      for (const side of [-1, 1]) {
        const lash = new THREE.Mesh(lashGeo, lashingMat);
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
      rungCount,
    };
  }
}
