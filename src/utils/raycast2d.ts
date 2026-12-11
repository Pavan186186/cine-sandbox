import { LightSceneObject, SceneObject } from '../types/scene';

export interface Segment2D {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

/**
 * Extracts 2D occluder line segments in world (X, Z) coordinates from:
 * - Solid walls (excluding wild walls; window-wall & door-wall leave real openings!)
 * - Negative Fill Flags (grip: neg-fill)
 */
export function extractOccluderSegments(
  objects: SceneObject[],
  extraPolygons?: [number, number][][]
): Segment2D[] {
  const segments: Segment2D[] = [];

  // Add real OSM building footprints as occluders in Real Location mode
  if (extraPolygons && extraPolygons.length > 0) {
    for (const poly of extraPolygons) {
      if (poly.length < 3) continue;
      for (let i = 0; i < poly.length; i++) {
        const [x1, z1] = poly[i];
        const [x2, z2] = poly[(i + 1) % poly.length];
        segments.push({ x1, z1, x2, z2 });
      }
    }
  }

  const pushLocalSegment = (
    cx: number,
    cz: number,
    rotY: number,
    lx1: number,
    lz1: number,
    lx2: number,
    lz2: number
  ) => {
    const cos = Math.cos(-rotY);
    const sin = Math.sin(-rotY);
    // Three.js rotation around Y maps local (x, z) -> (x*cos(y) + z*sin(y), -x*sin(y) + z*cos(y))
    // Note: in Three.js, rotating by +rotY around Y moves +X toward -Z
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const wx1 = cx + lx1 * c + lz1 * s;
    const wz1 = cz - lx1 * s + lz1 * c;
    const wx2 = cx + lx2 * c + lz2 * s;
    const wz2 = cz - lx2 * s + lz2 * c;
    void cos;
    void sin;
    segments.push({ x1: wx1, z1: wz1, x2: wx2, z2: wz2 });
  };

  for (const obj of objects) {
    if (!obj.visible) continue;

    if (obj.category === 'set' && !obj.wildWall) {
      const halfW = 2 * obj.scale[0];
      const [cx, , cz] = obj.position;
      const rotY = obj.rotation[1];

      if (obj.subType === 'wall') {
        pushLocalSegment(cx, cz, rotY, -halfW, 0, halfW, 0);
      } else if (obj.subType === 'window-wall') {
        // Window opening is local x in [-0.8 * scaleX, +0.8 * scaleX]
        const gap = 0.8 * obj.scale[0];
        pushLocalSegment(cx, cz, rotY, -halfW, 0, -gap, 0);
        pushLocalSegment(cx, cz, rotY, gap, 0, halfW, 0);
      } else if (obj.subType === 'door-wall') {
        // Doorway opening is local x in [-0.55 * scaleX, +0.55 * scaleX]
        const gap = 0.55 * obj.scale[0];
        pushLocalSegment(cx, cz, rotY, -halfW, 0, -gap, 0);
        pushLocalSegment(cx, cz, rotY, gap, 0, halfW, 0);
      }
    } else if (obj.category === 'grip' && obj.subType === 'neg-fill') {
      const halfW = 0.65 * obj.scale[0];
      const [cx, , cz] = obj.position;
      pushLocalSegment(cx, cz, obj.rotation[1], -halfW, 0, halfW, 0);
    }
  }

  return segments;
}

function intersectRaySegment(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  seg: Segment2D,
  maxDist: number
): number {
  const sx = seg.x2 - seg.x1;
  const sz = seg.z2 - seg.z1;
  const denom = dx * sz - dz * sx;
  if (Math.abs(denom) < 1e-7) return maxDist;

  const qpx = seg.x1 - ox;
  const qpz = seg.z1 - oz;
  const t = (qpx * sz - qpz * sx) / denom;
  const u = (qpx * dz - qpz * dx) / denom;

  if (t > 0.04 && t < maxDist && u >= -0.001 && u <= 1.001) {
    return t;
  }
  return maxDist;
}

/**
 * Computes a 2D visibility polygon in world (X, Z) coordinates for a light fixture,
 * occluded by all solid walls and Neg Fill Flags.
 */
export function computeLightPolygon2D(
  light: LightSceneObject,
  segments: Segment2D[]
): [number, number][] {
  if (!light.visible || light.intensity <= 0) return [];

  const [ox, , oz] = light.position;
  const isOmni = light.subType === 'practical' || light.subType === 'rgb-tube';
  const maxRange = Math.max(2.5, Math.min(13, (light.intensity / 100) * 11 + 2));

  // Forward direction in Three.js for local -Z rotated by rotation[1] around Y:
  // (-sin(rotY), -cos(rotY)) -> angle in atan2(z, x)
  const rotY = light.rotation[1];
  const fwdX = -Math.sin(rotY);
  const fwdZ = -Math.cos(rotY);
  const centerAngle = Math.atan2(fwdZ, fwdX);

  const halfSpread = isOmni
    ? Math.PI
    : light.subType === 'led-panel'
    ? (58 * Math.PI) / 180
    : ((Math.min(110, Math.max(12, light.beamAngle)) / 2) * Math.PI) / 180;

  // Normalize angle delta into [-PI, PI]
  const angleDiff = (a: number, b: number) => {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };

  // Build sorted list of ray angles within [centerAngle - halfSpread, centerAngle + halfSpread]
  const relativeAngles: number[] = [];
  const steps = isOmni ? 72 : 36;
  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    relativeAngles.push(-halfSpread + frac * (halfSpread * 2));
  }

  // Add segment endpoints (+/- tiny epsilon) for crisp shadow edges
  const eps = 0.002;
  for (const seg of segments) {
    for (const [px, pz] of [
      [seg.x1, seg.z1],
      [seg.x2, seg.z2],
    ]) {
      const a = Math.atan2(pz - oz, px - ox);
      const rel = angleDiff(a, centerAngle);
      if (rel >= -halfSpread && rel <= halfSpread) {
        relativeAngles.push(rel - eps, rel, rel + eps);
      }
    }
  }

  relativeAngles.sort((a, b) => a - b);

  const pts: [number, number][] = [];
  if (!isOmni) {
    pts.push([ox, oz]);
  }

  for (const rel of relativeAngles) {
    const a = centerAngle + rel;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    let minT = maxRange;
    for (const seg of segments) {
      const t = intersectRaySegment(ox, oz, dx, dz, seg, minT);
      if (t < minT) minT = t;
    }
    pts.push([ox + dx * minT, oz + dz * minT]);
  }

  return pts;
}
