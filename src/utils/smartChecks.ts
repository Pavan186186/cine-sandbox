import * as THREE from 'three';
import { ActorSceneObject, CameraSceneObject, SceneObject } from '../types/scene';
import { calculateOptics } from './optics';

export interface Rule180Result {
  active: boolean;
  actorA?: ActorSceneObject;
  actorB?: ActorSceneObject;
  cameraSides: Record<string, 1 | -1 | 0>;
  crossedLine: boolean;
  warningMessage: string | null;
}

/**
 * Evaluates the 180-degree rule between the first two actors in the scene.
 * Computes the signed side of each camera relative to the Line of Action (Actor A -> Actor B).
 */
export function evaluate180Rule(
  objects: SceneObject[],
  activeCameraId: string | null,
  previousCameraId: string | null
): Rule180Result {
  const actors = objects.filter((o): o is ActorSceneObject => o.category === 'actor' && o.visible);
  if (actors.length < 2) {
    return {
      active: false,
      cameraSides: {},
      crossedLine: false,
      warningMessage: null,
    };
  }

  const actorA = actors[0];
  const actorB = actors[1];
  const ax = actorA.position[0];
  const az = actorA.position[2];
  const bx = actorB.position[0];
  const bz = actorB.position[2];

  const dx = bx - ax;
  const dz = bz - az;

  const cameras = objects.filter((o): o is CameraSceneObject => o.category === 'camera' && o.visible);
  const cameraSides: Record<string, 1 | -1 | 0> = {};

  for (const cam of cameras) {
    const cx = cam.position[0];
    const cz = cam.position[2];
    const cross = dx * (cz - az) - dz * (cx - ax);
    if (Math.abs(cross) < 0.05) {
      cameraSides[cam.id] = 0;
    } else {
      cameraSides[cam.id] = cross > 0 ? 1 : -1;
    }
  }

  let crossedLine = false;
  let warningMessage: string | null = null;

  if (activeCameraId && previousCameraId && activeCameraId !== previousCameraId) {
    const sideActive = cameraSides[activeCameraId];
    const sidePrev = cameraSides[previousCameraId];
    if (sideActive && sidePrev && sideActive !== sidePrev) {
      const camActive = cameras.find((c) => c.id === activeCameraId);
      const camPrev = cameras.find((c) => c.id === previousCameraId);
      crossedLine = true;
      warningMessage = `180° Rule Violation: Switching from ${camPrev?.name ?? 'Prev Cam'} to ${camActive?.name ?? 'Active Cam'} crosses the Line of Action between ${actorA.name} & ${actorB.name}.`;
    }
  } else if (cameras.length >= 2) {
    // Also detect if cameras exist on both sides of the line
    const sides = new Set(Object.values(cameraSides).filter((s) => s !== 0));
    if (sides.size > 1) {
      warningMessage = `Cameras placed on opposite sides of the 180° Line of Action (${actorA.name} ↔ ${actorB.name}).`;
    }
  }

  return {
    active: true,
    actorA,
    actorB,
    cameraSides,
    crossedLine,
    warningMessage,
  };
}

export interface GearInFrameItem {
  id: string;
  name: string;
  category: string;
  distance: number;
}

/**
 * Checks whether any Light fixture, Grip gear (C-stand/flag/bounce), or other Camera
 * falls inside the active camera's optical frustum.
 */
export function detectGearInFrame(
  objects: SceneObject[],
  activeCamera: CameraSceneObject | null,
  aspectRatio = 16 / 9
): GearInFrameItem[] {
  if (!activeCamera) return [];

  const optics = calculateOptics(
    activeCamera.sensor,
    activeCamera.focalLength,
    activeCamera.tStop,
    activeCamera.focusDistance,
    activeCamera.anamorphic
  );

  const cam = new THREE.PerspectiveCamera(optics.vFovDeg, aspectRatio, 0.2, 45);
  cam.position.set(...activeCamera.position);
  cam.rotation.set(...activeCamera.rotation, 'YXZ');
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  const projScreenMatrix = new THREE.Matrix4().multiplyMatrices(
    cam.projectionMatrix,
    cam.matrixWorldInverse
  );
  const frustum = new THREE.Frustum().setFromProjectionMatrix(projScreenMatrix);

  const offending: GearInFrameItem[] = [];
  const camPos = new THREE.Vector3(...activeCamera.position);

  for (const obj of objects) {
    if (!obj.visible || obj.id === activeCamera.id) continue;
    // Check lights (except practical lamps which are often intentionally in frame), grip, and other cameras
    const isGear =
      (obj.category === 'light' && obj.subType !== 'practical') ||
      obj.category === 'grip' ||
      obj.category === 'camera';

    if (!isGear) continue;

    // Approximate fixture center point (slightly elevated for stands)
    const testPoint = new THREE.Vector3(
      obj.position[0],
      obj.position[1] + (obj.category === 'grip' ? 1.1 : 0.2),
      obj.position[2]
    );
    const sphere = new THREE.Sphere(testPoint, 0.32);

    if (frustum.intersectsSphere(sphere)) {
      offending.push({
        id: obj.id,
        name: obj.name,
        category: obj.category,
        distance: camPos.distanceTo(testPoint),
      });
    }
  }

  return offending;
}
