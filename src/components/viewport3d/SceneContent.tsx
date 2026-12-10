import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import { Line, TransformControls } from '@react-three/drei';
import { useSceneStore } from '../../store/useSceneStore';
import { getSunEnvironment } from '../../utils/color';
import { sampleSplinePoints } from '../../utils/spline';
import { ProceduralObjectMesh } from './ProceduralMeshes';
import { CameraFrustumHelper } from './CameraFrustumHelper';
import { RealLocationWorld } from './RealLocationWorld';
import { SceneObject, Vec3 } from '../../types/scene';

interface SceneContentProps {
  mode: 'editor' | 'viewfinder';
  onGizmoDraggingChange?: (dragging: boolean) => void;
  onFocusClick?: (worldPoint: THREE.Vector3) => void;
  hasStreetPhotoBackdrop?: boolean;
}

export const SceneContent: React.FC<SceneContentProps> = ({
  mode,
  onGizmoDraggingChange,
  onFocusClick,
  hasStreetPhotoBackdrop = false,
}) => {
  const objects = useSceneStore((s) => s.objects);
  const selectedId = useSceneStore((s) => s.selectedId);
  const activeCameraId = useSceneStore((s) => s.activeCameraId);
  const environment = useSceneStore((s) => s.environment);
  const ui = useSceneStore((s) => s.ui);
  const selectObject = useSceneStore((s) => s.selectObject);
  const updateObject = useSceneStore((s) => s.updateObject);
  const addWaypoint = useSceneStore((s) => s.addWaypoint);

  const selectedRef = useRef<THREE.Group | null>(null);

  const isSatellite = ui.mapMode === 'satellite';
  const sunEnv = useMemo(
    () =>
      isSatellite
        ? getSunEnvironment(environment.timeOfDay, ui.location.lat, ui.location.lng)
        : getSunEnvironment(environment.timeOfDay),
    [isSatellite, environment.timeOfDay, ui.location.lat, ui.location.lng]
  );

  const handleObjectClick = (e: ThreeEvent<MouseEvent>, obj: SceneObject) => {
    e.stopPropagation();
    if (mode === 'viewfinder') {
      if (onFocusClick) {
        onFocusClick(e.point.clone());
      }
      return;
    }
    if (ui.pathEditObjectId) {
      addWaypoint(ui.pathEditObjectId, [e.point.x, e.point.y, e.point.z]);
      return;
    }
    selectObject(obj.id);
  };

  const handleTransformEnd = () => {
    if (!selectedId || !selectedRef.current) return;
    const g = selectedRef.current;
    const snap = (v: number) =>
      ui.gridSnap ? Math.round(v / ui.gridSize) * ui.gridSize : Number(v.toFixed(3));
    updateObject(selectedId, {
      position: [snap(g.position.x), snap(g.position.y), snap(g.position.z)],
      rotation: [
        Number(g.rotation.x.toFixed(3)),
        Number(g.rotation.y.toFixed(3)),
        Number(g.rotation.z.toFixed(3)),
      ],
      scale: [
        Math.max(0.1, Number(g.scale.x.toFixed(3))),
        Math.max(0.1, Number(g.scale.y.toFixed(3))),
        Math.max(0.1, Number(g.scale.z.toFixed(3))),
      ],
    });
  };

  const selectedObj = objects.find((o) => o.id === selectedId) ?? null;

  return (
    <>
      {/* Background & Atmospheric Fog (transparent when KartaView Street Photo backdrop is active) */}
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
            isSatellite ? Math.min(0.0045, Math.max(0.0025, environment.fogDensity * 0.25)) : environment.fogDensity,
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

      {/* Invisible ground click catcher for path editing or deselecting */}
      {mode === 'editor' && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.02, 0]}
          onClick={(e) => {
            if (ui.pathEditObjectId) {
              e.stopPropagation();
              const snap = (v: number) =>
                ui.gridSnap ? Math.round(v / ui.gridSize) * ui.gridSize : Number(v.toFixed(2));
              addWaypoint(ui.pathEditObjectId, [snap(e.point.x), 0, snap(e.point.z)]);
            }
          }}
        >
          <planeGeometry args={[120, 120]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      )}

      {/* Scene Objects */}
      {objects.map((obj) => {
        // In Real Location viewfinder mode, hide generic studio floor tiles so the asphalt ground plane shows cleanly
        if (isSatellite && mode === 'viewfinder' && obj.category === 'set' && obj.subType === 'floor') {
          return null;
        }
        const isSelected = mode === 'editor' && obj.id === selectedId;
        const isActiveCamera = obj.category === 'camera' && obj.id === activeCameraId;

        return (
          <group
            key={obj.id}
            ref={isSelected ? selectedRef : undefined}
            position={obj.position}
            rotation={[obj.rotation[0], obj.rotation[1], obj.rotation[2]]}
            scale={obj.scale}
            onClick={(e) => handleObjectClick(e, obj)}
          >
            <ProceduralObjectMesh
              obj={obj}
              mode={mode}
              isActiveCamera={isActiveCamera}
              isSelected={isSelected}
            />

            {/* 3D Frustum + DOF Band in Editor */}
            {mode === 'editor' && obj.category === 'camera' && obj.visible && (
              <CameraFrustumHelper
                camera={obj}
                isActive={isActiveCamera}
                showDof={ui.showDofOverlay}
              />
            )}
          </group>
        );
      })}

      {/* 3D Spline Paths for Dolly Tracks & Actor Blocking Paths (Editor only) */}
      {mode === 'editor' &&
        objects.map((obj) => {
          const pts: Vec3[] =
            obj.category === 'camera'
              ? obj.dollyPath
              : obj.category === 'actor'
              ? obj.path
              : [];
          if (pts.length === 0) return null;
          const sampled = pts.length >= 2 ? sampleSplinePoints(pts, 40) : pts;
          const color = obj.category === 'camera' ? '#f59e0b' : '#10b981';
          return (
            <group key={`spline-${obj.id}`}>
              {sampled.length >= 2 && (
                <Line
                  points={sampled}
                  color={color}
                  lineWidth={2.2}
                  dashed={false}
                />
              )}
              {pts.map((pt, idx) => (
                <mesh key={idx} position={pt}>
                  <sphereGeometry args={[0.1, 10, 10]} />
                  <meshBasicMaterial color={color} />
                </mesh>
              ))}
            </group>
          );
        })}

      {/* TransformControls Gizmo for Selected Object in Editor */}
      {mode === 'editor' && selectedObj && selectedRef.current && (
        <TransformControls
          object={selectedRef.current}
          mode={ui.transformMode}
          translationSnap={ui.gridSnap ? ui.gridSize : null}
          rotationSnap={ui.gridSnap ? Math.PI / 12 : null}
          scaleSnap={ui.gridSnap ? 0.25 : null}
          onMouseDown={() => onGizmoDraggingChange?.(true)}
          onMouseUp={() => {
            onGizmoDraggingChange?.(false);
            handleTransformEnd();
          }}
        />
      )}
    </>
  );
};
