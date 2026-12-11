import React, { useMemo } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import { useSceneStore } from '../../store/useSceneStore';
import { getSunEnvironment } from '../../utils/color';
import { ProceduralObjectMesh } from './ProceduralMeshes';
import { RealLocationWorld } from './RealLocationWorld';
import { SceneObject } from '../../types/scene';

interface SceneContentProps {
  mode: 'editor' | 'viewfinder';
  onFocusClick?: (worldPoint: THREE.Vector3) => void;
  hasStreetPhotoBackdrop?: boolean;
}

export const SceneContent: React.FC<SceneContentProps> = ({
  mode,
  onFocusClick,
  hasStreetPhotoBackdrop = false,
}) => {
  const objects = useSceneStore((s) => s.objects);
  const activeCameraId = useSceneStore((s) => s.activeCameraId);
  const environment = useSceneStore((s) => s.environment);
  const ui = useSceneStore((s) => s.ui);

  const isSatellite = ui.mapMode === 'satellite';
  const sunEnv = useMemo(
    () =>
      isSatellite
        ? getSunEnvironment(environment.timeOfDay, ui.location.lat, ui.location.lng)
        : getSunEnvironment(environment.timeOfDay),
    [isSatellite, environment.timeOfDay, ui.location.lat, ui.location.lng]
  );

  const handleObjectClick = (e: ThreeEvent<MouseEvent>, _obj: SceneObject) => {
    e.stopPropagation();
    if (mode === 'viewfinder' && onFocusClick) {
      onFocusClick(e.point.clone());
    }
  };

  return (
    <>
      {/* Background & Atmospheric Fog */}
      {!hasStreetPhotoBackdrop && !isSatellite && (
        <color
          attach="background"
          args={[environment.skyEnabled ? sunEnv.skyColor : '#0a0b0f']}
        />
      )}
      {!hasStreetPhotoBackdrop && (environment.fogDensity > 0 || isSatellite) && (
        <fogExp2
          attach="fog"
          args={[
            sunEnv.fogColor,
            isSatellite
              ? Math.min(0.0045, Math.max(0.0025, environment.fogDensity * 0.25))
              : environment.fogDensity,
          ]}
        />
      )}

      {/* Ambient & Hemisphere Base Lighting */}
      <ambientLight intensity={environment.ambientIntensity} />
      {(environment.skyEnabled || isSatellite) && (
        <>
          <hemisphereLight
            args={[sunEnv.hemisphereSky, sunEnv.hemisphereGround, isSatellite ? 0.6 : 0.45]}
          />
          <directionalLight
            position={sunEnv.sunPosition}
            color={sunEnv.sunColor}
            intensity={sunEnv.sunIntensity}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-camera-near={1}
            shadow-camera-far={160}
            shadow-camera-left={isSatellite ? -75 : -18}
            shadow-camera-right={isSatellite ? 75 : 18}
            shadow-camera-top={isSatellite ? 75 : 18}
            shadow-camera-bottom={isSatellite ? -75 : -18}
            shadow-bias={-0.0005}
          />
        </>
      )}

      {/* Real Location 5x5 Satellite Ground + Textured 3D OSM Buildings + Atmospheric Sky */}
      {isSatellite && mode === 'viewfinder' && (
        <RealLocationWorld
          lat={ui.location.lat}
          lng={ui.location.lng}
          syncNonce={ui.buildingSyncNonce}
          sunEnv={sunEnv}
          hideEnvironmentGeometry={hasStreetPhotoBackdrop}
        />
      )}

      {/* Scene Objects */}
      {objects.map((obj) => {
        if (isSatellite && mode === 'viewfinder' && obj.category === 'set' && obj.subType === 'floor') {
          return null;
        }
        const isActiveCamera = obj.category === 'camera' && obj.id === activeCameraId;

        return (
          <group
            key={obj.id}
            position={obj.position}
            rotation={[obj.rotation[0], obj.rotation[1], obj.rotation[2]]}
            scale={obj.scale}
            onClick={(e) => handleObjectClick(e, obj)}
          >
            <ProceduralObjectMesh
              obj={obj}
              mode={mode}
              isActiveCamera={isActiveCamera}
            />
          </group>
        );
      })}
    </>
  );
};
