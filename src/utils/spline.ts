import * as THREE from 'three';
import { Vec3 } from '../types/scene';

export interface SplineSample {
  position: Vec3;
  yaw: number; // Y-axis rotation in radians facing along tangent
}

/**
 * Evaluates a smooth Catmull-Rom curve at progress t in [0, 1].
 */
export function evaluateSpline(points: Vec3[], t: number): SplineSample | null {
  if (!points || points.length < 2) return null;
  const clampedT = Math.max(0, Math.min(1, t));
  const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.5);
  const pos = curve.getPointAt(clampedT);
  const tangent = curve.getTangentAt(clampedT);
  const yaw = Math.atan2(tangent.x, tangent.z);
  return {
    position: [pos.x, pos.y, pos.z],
    yaw,
  };
}

/**
 * Generates dense sampled points along a Catmull-Rom curve for rendering in 2D/3D.
 */
export function sampleSplinePoints(points: Vec3[], segments = 48): Vec3[] {
  if (!points || points.length < 2) return points || [];
  const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.5);
  return curve.getPoints(segments).map((p) => [p.x, p.y, p.z]);
}
