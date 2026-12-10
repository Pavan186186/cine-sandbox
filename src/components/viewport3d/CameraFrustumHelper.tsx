import React, { useMemo } from 'react';
import * as THREE from 'three';
import { CameraSceneObject } from '../../types/scene';
import { calculateOptics } from '../../utils/optics';

interface Props {
  camera: CameraSceneObject;
  isActive: boolean;
  showDof: boolean;
}

/**
 * Renders a 3D camera FOV wireframe cone AND a translucent green in-focus DOF zone
 * (from Near Focus Limit to Far Focus Limit) in the 3D Editor Viewport.
 */
export const CameraFrustumHelper: React.FC<Props> = ({ camera, isActive, showDof }) => {
  const optics = useMemo(
    () =>
      calculateOptics(
        camera.sensor,
        camera.focalLength,
        camera.tStop,
        camera.focusDistance,
        camera.anamorphic
      ),
    [camera.sensor, camera.focalLength, camera.tStop, camera.focusDistance, camera.anamorphic]
  );

  const { frustumLines, dofGeometry } = useMemo(() => {
    const hHalf = ((optics.hFovDeg / 2) * Math.PI) / 180;
    const vHalf = ((optics.vFovDeg / 2) * Math.PI) / 180;
    const maxDist = Math.min(18, Math.max(8, camera.focusDistance + 4));

    const cornerAt = (dist: number) => {
      const hw = Math.tan(hHalf) * dist;
      const hh = Math.tan(vHalf) * dist;
      return [
        new THREE.Vector3(-hw, hh, -dist),
        new THREE.Vector3(hw, hh, -dist),
        new THREE.Vector3(hw, -hh, -dist),
        new THREE.Vector3(-hw, -hh, -dist),
      ];
    };

    // Frustum wireframe segments
    const farC = cornerAt(maxDist);
    const origin = new THREE.Vector3(0, 0, 0);
    const pts: THREE.Vector3[] = [
      origin, farC[0],
      origin, farC[1],
      origin, farC[2],
      origin, farC[3],
      farC[0], farC[1],
      farC[1], farC[2],
      farC[2], farC[3],
      farC[3], farC[0],
    ];
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);

    // Translucent Green DOF Band (truncated pyramid from nearLimitM to farLimitM)
    const nearD = Math.min(maxDist, Math.max(0.25, optics.nearLimitM));
    const farD = Math.min(maxDist, Number.isFinite(optics.farLimitM) ? optics.farLimitM : maxDist);
    const nC = cornerAt(nearD);
    const fC = cornerAt(Math.max(nearD + 0.05, farD));

    // Build 6 quads (12 triangles) for the DOF volume
    const vertices: number[] = [];
    const pushQuad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
      vertices.push(
        a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
        a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z
      );
    };
    // Near & Far planes
    pushQuad(nC[0], nC[1], nC[2], nC[3]);
    pushQuad(fC[0], fC[3], fC[2], fC[1]);
    // 4 sides
    pushQuad(nC[0], fC[0], fC[1], nC[1]);
    pushQuad(nC[1], fC[1], fC[2], nC[2]);
    pushQuad(nC[2], fC[2], fC[3], nC[3]);
    pushQuad(nC[3], fC[3], fC[0], nC[0]);

    const dofGeo = new THREE.BufferGeometry();
    dofGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    dofGeo.computeVertexNormals();

    return { frustumLines: lineGeo, dofGeometry: dofGeo };
  }, [optics, camera.focusDistance]);

  return (
    <group>
      <lineSegments geometry={frustumLines}>
        <lineBasicMaterial
          color={isActive ? '#38bdf8' : '#64748b'}
          transparent
          opacity={isActive ? 0.7 : 0.35}
        />
      </lineSegments>
      {showDof && (
        <mesh geometry={dofGeometry}>
          <meshBasicMaterial
            color="#22c55e"
            transparent
            opacity={isActive ? 0.14 : 0.06}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
};
