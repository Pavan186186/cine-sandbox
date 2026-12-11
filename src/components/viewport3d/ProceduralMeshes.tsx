import React, { useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import {
  ActorSceneObject,
  CameraSceneObject,
  GripSceneObject,
  LightSceneObject,
  MarkSceneObject,
  PropSceneObject,
  SceneObject,
  SetSceneObject,
} from '../../types/scene';
import { kelvinToHex } from '../../utils/color';

interface MeshProps {
  obj: SceneObject;
  mode: 'editor' | 'viewfinder';
  isActiveCamera?: boolean;
  isSelected?: boolean;
}

const SetPieceMesh: React.FC<{ obj: SetSceneObject; mode: 'editor' | 'viewfinder' }> = ({
  obj,
  mode,
}) => {
  // Wild Wall: invisible in Director's Viewfinder, semi-transparent in 3D Editor
  if (obj.wildWall && mode === 'viewfinder') {
    return null;
  }

  const matProps = {
    color: obj.color,
    roughness: obj.roughness,
    metalness: obj.metalness,
    transparent: obj.wildWall && mode === 'editor',
    opacity: obj.wildWall && mode === 'editor' ? 0.25 : 1,
    depthWrite: !(obj.wildWall && mode === 'editor'),
  };

  switch (obj.subType) {
    case 'floor':
      return (
        <mesh position={[0, -0.05, 0]} receiveShadow>
          <boxGeometry args={[4, 0.1, 4]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      );

    case 'ceiling':
      return (
        <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
          <boxGeometry args={[4, 0.1, 4]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      );

    case 'wall':
      return (
        <mesh position={[0, 1.6, 0]} castShadow={!obj.wildWall} receiveShadow>
          <boxGeometry args={[4, 3.2, 0.2]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      );

    case 'window-wall':
      // 4m wide x 3.2m tall wall with a real 1.6m x 1.2m window cutout (y: 1.0 to 2.2, x: -0.8 to 0.8)
      return (
        <group>
          {/* Bottom sill section */}
          <mesh position={[0, 0.5, 0]} castShadow={!obj.wildWall} receiveShadow>
            <boxGeometry args={[4, 1.0, 0.2]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          {/* Top lintel section */}
          <mesh position={[0, 2.7, 0]} castShadow={!obj.wildWall} receiveShadow>
            <boxGeometry args={[4, 1.0, 0.2]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          {/* Left pillar */}
          <mesh position={[-1.4, 1.6, 0]} castShadow={!obj.wildWall} receiveShadow>
            <boxGeometry args={[1.2, 1.2, 0.2]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          {/* Right pillar */}
          <mesh position={[1.4, 1.6, 0]} castShadow={!obj.wildWall} receiveShadow>
            <boxGeometry args={[1.2, 1.2, 0.2]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          {/* Window frame & mullions */}
          <mesh position={[0, 1.02, 0]} castShadow>
            <boxGeometry args={[1.64, 0.06, 0.26]} />
            <meshStandardMaterial color="#1f232b" roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh position={[0, 1.6, 0]} castShadow>
            <boxGeometry args={[0.04, 1.2, 0.06]} />
            <meshStandardMaterial color="#1f232b" roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh position={[0, 1.6, 0]} castShadow>
            <boxGeometry args={[1.6, 0.04, 0.06]} />
            <meshStandardMaterial color="#1f232b" roughness={0.5} metalness={0.4} />
          </mesh>
        </group>
      );

    case 'door-wall':
      // 4m wide x 3.2m tall wall with a real 1.1m x 2.2m doorway cutout (x: -0.55 to 0.55, y: 0 to 2.2)
      return (
        <group>
          {/* Top header */}
          <mesh position={[0, 2.7, 0]} castShadow={!obj.wildWall} receiveShadow>
            <boxGeometry args={[4, 1.0, 0.2]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          {/* Left wall */}
          <mesh position={[-1.275, 1.1, 0]} castShadow={!obj.wildWall} receiveShadow>
            <boxGeometry args={[1.45, 2.2, 0.2]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          {/* Right wall */}
          <mesh position={[1.275, 1.1, 0]} castShadow={!obj.wildWall} receiveShadow>
            <boxGeometry args={[1.45, 2.2, 0.2]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          {/* Door jamb frame */}
          <mesh position={[-0.53, 1.1, 0]}>
            <boxGeometry args={[0.06, 2.2, 0.24]} />
            <meshStandardMaterial color="#2a231e" roughness={0.6} />
          </mesh>
          <mesh position={[0.53, 1.1, 0]}>
            <boxGeometry args={[0.06, 2.2, 0.24]} />
            <meshStandardMaterial color="#2a231e" roughness={0.6} />
          </mesh>
          <mesh position={[0, 2.18, 0]}>
            <boxGeometry args={[1.12, 0.06, 0.24]} />
            <meshStandardMaterial color="#2a231e" roughness={0.6} />
          </mesh>
        </group>
      );

    case 'stairs': {
      const steps = 8;
      const totalH = 2.4;
      const totalD = 2.8;
      const stepH = totalH / steps;
      const stepD = totalD / steps;
      return (
        <group>
          {Array.from({ length: steps }).map((_, i) => (
            <mesh
              key={i}
              position={[0, stepH * (i + 0.5), -totalD / 2 + stepD * (i + 0.5)]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[1.6, stepH * (i + 1), stepD]} />
              <meshStandardMaterial {...matProps} />
            </mesh>
          ))}
        </group>
      );
    }
  }
};

const PropMesh: React.FC<{ obj: PropSceneObject }> = ({ obj }) => {
  const mat = {
    color: obj.color,
    roughness: obj.roughness,
    metalness: obj.metalness,
  };

  switch (obj.subType) {
    case 'table':
      return (
        <group>
          <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.5, 0.06, 0.9]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          {[
            [-0.68, 0.37, -0.38],
            [0.68, 0.37, -0.38],
            [-0.68, 0.37, 0.38],
            [0.68, 0.37, 0.38],
          ].map((p, i) => (
            <mesh key={i} position={p as [number, number, number]} castShadow receiveShadow>
              <boxGeometry args={[0.06, 0.74, 0.06]} />
              <meshStandardMaterial color="#272b33" roughness={0.5} metalness={0.6} />
            </mesh>
          ))}
        </group>
      );

    case 'chair':
      return (
        <group>
          <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.5, 0.06, 0.5]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          <mesh position={[0, 0.78, -0.22]} castShadow receiveShadow>
            <boxGeometry args={[0.5, 0.62, 0.05]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          {[
            [-0.21, 0.22, -0.21],
            [0.21, 0.22, -0.21],
            [-0.21, 0.22, 0.21],
            [0.21, 0.22, 0.21],
          ].map((p, i) => (
            <mesh key={i} position={p as [number, number, number]} castShadow>
              <boxGeometry args={[0.04, 0.44, 0.04]} />
              <meshStandardMaterial color="#1f232b" roughness={0.4} metalness={0.7} />
            </mesh>
          ))}
        </group>
      );

    case 'sofa':
      return (
        <group>
          <mesh position={[0, 0.34, 0.05]} castShadow receiveShadow>
            <boxGeometry args={[2.1, 0.38, 0.85]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          <mesh position={[0, 0.7, -0.32]} castShadow receiveShadow>
            <boxGeometry args={[2.1, 0.6, 0.2]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          <mesh position={[-0.96, 0.52, 0.05]} castShadow receiveShadow>
            <boxGeometry args={[0.18, 0.44, 0.85]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          <mesh position={[0.96, 0.52, 0.05]} castShadow receiveShadow>
            <boxGeometry args={[0.18, 0.44, 0.85]} />
            <meshStandardMaterial {...mat} />
          </mesh>
        </group>
      );

    case 'desk-lamp':
      return (
        <group>
          <mesh position={[0, 0.02, 0]} castShadow>
            <cylinderGeometry args={[0.11, 0.13, 0.04, 16]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          <mesh position={[0, 0.22, -0.02]} rotation={[0.18, 0, 0]} castShadow>
            <cylinderGeometry args={[0.015, 0.015, 0.42, 8]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          <mesh position={[0, 0.42, 0.06]} rotation={[0.45, 0, 0]} castShadow>
            <coneGeometry args={[0.11, 0.14, 16, 1, true]} />
            <meshStandardMaterial {...mat} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.39, 0.07]}>
            <sphereGeometry args={[0.035, 10, 10]} />
            <meshStandardMaterial color="#ffdf9e" emissive="#ffb84d" emissiveIntensity={2.5} />
          </mesh>
        </group>
      );

    case 'car':
      return (
        <group>
          {/* Lower chassis */}
          <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.85, 0.52, 4.2]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          {/* Cabin */}
          <mesh position={[0, 1.0, -0.15]} castShadow receiveShadow>
            <boxGeometry args={[1.55, 0.5, 2.05]} />
            <meshStandardMaterial color="#111827" roughness={0.15} metalness={0.85} />
          </mesh>
          {/* Wheels */}
          {[
            [-0.92, 0.32, 1.3],
            [0.92, 0.32, 1.3],
            [-0.92, 0.32, -1.3],
            [0.92, 0.32, -1.3],
          ].map((p, i) => (
            <mesh
              key={i}
              position={p as [number, number, number]}
              rotation={[0, 0, Math.PI / 2]}
              castShadow
            >
              <cylinderGeometry args={[0.32, 0.32, 0.22, 18]} />
              <meshStandardMaterial color="#14161a" roughness={0.85} />
            </mesh>
          ))}
          {/* Headlights */}
          <mesh position={[-0.62, 0.54, 2.11]}>
            <boxGeometry args={[0.36, 0.14, 0.04]} />
            <meshStandardMaterial color="#fff7d6" emissive="#ffe9a3" emissiveIntensity={2} />
          </mesh>
          <mesh position={[0.62, 0.54, 2.11]}>
            <boxGeometry args={[0.36, 0.14, 0.04]} />
            <meshStandardMaterial color="#fff7d6" emissive="#ffe9a3" emissiveIntensity={2} />
          </mesh>
          {/* Taillights */}
          <mesh position={[-0.62, 0.54, -2.11]}>
            <boxGeometry args={[0.42, 0.12, 0.04]} />
            <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={1.6} />
          </mesh>
          <mesh position={[0.62, 0.54, -2.11]}>
            <boxGeometry args={[0.42, 0.12, 0.04]} />
            <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={1.6} />
          </mesh>
        </group>
      );

    case 'streetlight':
      return (
        <group>
          <mesh position={[0, 2.3, 0]} castShadow>
            <cylinderGeometry args={[0.055, 0.085, 4.6, 12]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          <mesh position={[0, 4.5, 0.55]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.04, 1.1, 8]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          <mesh position={[0, 4.42, 1.05]}>
            <boxGeometry args={[0.26, 0.1, 0.42]} />
            <meshStandardMaterial color="#272b33" roughness={0.4} metalness={0.7} />
          </mesh>
          <mesh position={[0, 4.35, 1.05]}>
            <boxGeometry args={[0.2, 0.04, 0.34]} />
            <meshStandardMaterial color="#ffcf75" emissive="#ffae33" emissiveIntensity={3} />
          </mesh>
        </group>
      );

    case 'tree':
      return (
        <group>
          <mesh position={[0, 1.1, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.14, 0.22, 2.2, 10]} />
            <meshStandardMaterial color="#4a3525" roughness={0.95} />
          </mesh>
          <mesh position={[0, 2.5, 0]} castShadow receiveShadow>
            <coneGeometry args={[1.15, 1.8, 12]} />
            <meshStandardMaterial {...mat} />
          </mesh>
          <mesh position={[0, 3.4, 0]} castShadow receiveShadow>
            <coneGeometry args={[0.85, 1.5, 12]} />
            <meshStandardMaterial {...mat} />
          </mesh>
        </group>
      );
  }
};

const ActorMesh: React.FC<{ obj: ActorSceneObject }> = ({ obj }) => {
  const heightScale = (obj.height || 1.75) / 1.75;
  const pose = obj.pose;

  // Pose joint angles
  const isSitting = pose === 'sitting';
  const isWalking = pose === 'walking';
  const isAction = pose === 'action';

  const hipY = isSitting ? 0.56 : 0.92;
  const torsoTilt = isAction ? 0.25 : isWalking ? 0.08 : 0;

  return (
    <group scale={[heightScale, heightScale, heightScale]}>
      {/* Pelvis */}
      <mesh position={[0, hipY, 0]} castShadow receiveShadow>
        <capsuleGeometry args={[0.13, 0.14, 6, 12]} />
        <meshStandardMaterial color={obj.pantsColor} roughness={0.78} />
      </mesh>

      {/* Upper body */}
      <group position={[0, hipY + 0.08, 0]} rotation={[torsoTilt, 0, 0]}>
        {/* Sculpted Torso */}
        <mesh position={[0, 0.27, 0]} castShadow receiveShadow>
          <capsuleGeometry args={[0.16, 0.28, 8, 14]} />
          <meshStandardMaterial color={obj.shirtColor} roughness={0.72} />
        </mesh>
        {/* Rounded Shoulder Cap */}
        <mesh position={[0, 0.44, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <capsuleGeometry args={[0.085, 0.34, 6, 12]} />
          <meshStandardMaterial color={obj.shirtColor} roughness={0.72} />
        </mesh>
        {/* Neck */}
        <mesh position={[0, 0.56, 0]} castShadow>
          <cylinderGeometry args={[0.052, 0.06, 0.1, 12]} />
          <meshStandardMaterial color="#d8b498" roughness={0.65} />
        </mesh>
        {/* Head */}
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
          <sphereGeometry args={[0.125, 20, 20]} />
          <meshStandardMaterial color="#e0be9f" roughness={0.62} />
        </mesh>
        {/* Sculpted Hair Cap */}
        <mesh position={[0, 0.76, -0.02]} castShadow>
          <sphereGeometry args={[0.126, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshStandardMaterial color="#231c18" roughness={0.85} />
        </mesh>
        {/* Subtle Eyeline Glasses/Brow */}
        <mesh position={[0, 0.73, 0.115]}>
          <boxGeometry args={[0.11, 0.022, 0.03]} />
          <meshStandardMaterial color="#1f232b" roughness={0.3} metalness={0.5} />
        </mesh>

        {/* Left Arm */}
        <group
          position={[-0.26, 0.46, 0]}
          rotation={[
            isAction ? -1.15 : isWalking ? -0.45 : isSitting ? -0.55 : 0.05,
            0,
            isAction ? -0.25 : -0.1,
          ]}
        >
          <mesh position={[0, -0.28, 0]} castShadow>
            <capsuleGeometry args={[0.055, 0.46, 6, 10]} />
            <meshStandardMaterial color={obj.shirtColor} roughness={0.72} />
          </mesh>
        </group>

        {/* Right Arm */}
        <group
          position={[0.26, 0.46, 0]}
          rotation={[
            isAction ? -1.35 : isWalking ? 0.45 : isSitting ? -0.55 : 0.05,
            0,
            isAction ? 0.15 : 0.1,
          ]}
        >
          <mesh position={[0, -0.28, 0]} castShadow>
            <capsuleGeometry args={[0.055, 0.46, 6, 10]} />
            <meshStandardMaterial color={obj.shirtColor} roughness={0.72} />
          </mesh>
        </group>
      </group>

      {/* Left Leg */}
      <group
        position={[-0.1, hipY - 0.06, 0]}
        rotation={[isSitting ? -1.45 : isWalking ? 0.4 : isAction ? -0.35 : 0, 0, 0]}
      >
        <mesh position={[0, -0.22, 0]} castShadow>
          <capsuleGeometry args={[0.072, 0.36, 6, 10]} />
          <meshStandardMaterial color={obj.pantsColor} roughness={0.8} />
        </mesh>
        <group position={[0, -0.44, 0]} rotation={[isSitting ? 1.45 : isAction ? 0.4 : 0, 0, 0]}>
          <mesh position={[0, -0.2, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.34, 6, 10]} />
            <meshStandardMaterial color={obj.pantsColor} roughness={0.8} />
          </mesh>
        </group>
      </group>

      {/* Right Leg */}
      <group
        position={[0.1, hipY - 0.06, 0]}
        rotation={[isSitting ? -1.45 : isWalking ? -0.4 : isAction ? 0.4 : 0, 0, 0]}
      >
        <mesh position={[0, -0.22, 0]} castShadow>
          <capsuleGeometry args={[0.072, 0.36, 6, 10]} />
          <meshStandardMaterial color={obj.pantsColor} roughness={0.8} />
        </mesh>
        <group position={[0, -0.44, 0]} rotation={[isSitting ? 1.45 : 0, 0, 0]}>
          <mesh position={[0, -0.2, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.34, 6, 10]} />
            <meshStandardMaterial color={obj.pantsColor} roughness={0.8} />
          </mesh>
        </group>
      </group>
    </group>
  );
};

const CameraRigMesh: React.FC<{ obj: CameraSceneObject; isActive?: boolean }> = ({
  obj,
  isActive,
}) => {
  return (
    <group>
      {/* Camera Body (faces -Z) */}
      <mesh position={[0, 0, 0.1]} castShadow>
        <boxGeometry args={[0.24, 0.22, 0.38]} />
        <meshStandardMaterial color="#181a20" roughness={0.45} metalness={0.65} />
      </mesh>
      {/* Top Handle */}
      <mesh position={[0, 0.16, 0.08]}>
        <boxGeometry args={[0.06, 0.05, 0.24]} />
        <meshStandardMaterial color="#2c303a" roughness={0.5} metalness={0.6} />
      </mesh>
      {/* Active Tally Light */}
      <mesh position={[0, 0.14, -0.08]}>
        <sphereGeometry args={[0.025, 8, 8]} />
        <meshStandardMaterial
          color={isActive ? '#ef4444' : '#3f3f46'}
          emissive={isActive ? '#ef4444' : '#000000'}
          emissiveIntensity={isActive ? 2.5 : 0}
        />
      </mesh>
      {/* Lens Barrel */}
      <mesh position={[0, 0, -0.18]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.08, 0.22, 16]} />
        <meshStandardMaterial color="#111318" roughness={0.3} metalness={0.8} />
      </mesh>
      {/* Matte Box */}
      <mesh position={[0, 0, -0.32]} castShadow>
        <boxGeometry args={[0.26, 0.18, 0.09]} />
        <meshStandardMaterial color="#0f1115" roughness={0.6} metalness={0.4} />
      </mesh>
      {/* Rig Indicator: Dolly base or Tripod column */}
      {obj.rig === 'dolly' ? (
        <mesh position={[0, -0.22, 0.05]}>
          <boxGeometry args={[0.55, 0.08, 0.7]} />
          <meshStandardMaterial color="#b45309" roughness={0.4} metalness={0.7} />
        </mesh>
      ) : (
        <mesh position={[0, -0.45, 0.08]}>
          <cylinderGeometry args={[0.03, 0.04, 0.7, 8]} />
          <meshStandardMaterial color="#272b33" roughness={0.5} metalness={0.7} />
        </mesh>
      )}
    </group>
  );
};

const LightFixtureMesh: React.FC<{ obj: LightSceneObject; mode: 'editor' | 'viewfinder' }> = ({
  obj,
  mode,
}) => {
  const spotRef = useRef<THREE.SpotLight>(null);
  const targetRef = useRef<THREE.Object3D>(null);

  const colorHex = useMemo(
    () => (obj.useRgbOverride ? obj.rgbColor : kelvinToHex(obj.kelvin, obj.tint)),
    [obj.useRgbOverride, obj.rgbColor, obj.kelvin, obj.tint]
  );

  useEffect(() => {
    if (spotRef.current && targetRef.current) {
      spotRef.current.target = targetRef.current;
      spotRef.current.target.updateMatrixWorld();
    }
  }, [obj.subType]);

  // Scale intensity nicely for physically-based Three.js lighting
  const power = obj.intensity * 0.45;
  const angleRad = ((Math.min(89, Math.max(10, obj.beamAngle)) / 2) * Math.PI) / 180;

  return (
    <group>
      {/* Local target along -Z for spotlights */}
      <object3D ref={targetRef} position={[0, 0, -5]} />

      {obj.subType === 'fresnel' && (
        <>
          <mesh castShadow={false}>
            <cylinderGeometry args={[0.14, 0.17, 0.34, 14]} />
            <meshStandardMaterial color="#1b1e24" roughness={0.45} metalness={0.7} />
          </mesh>
          {/* Glowing lens face */}
          <mesh position={[0, 0, -0.18]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.02, 16]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={obj.intensity > 0 ? 2.5 : 0}
            />
          </mesh>
          {/* Barn doors */}
          <mesh position={[0, 0.16, -0.24]} rotation={[0.4, 0, 0]}>
            <boxGeometry args={[0.26, 0.14, 0.02]} />
            <meshStandardMaterial color="#111318" roughness={0.7} metalness={0.5} />
          </mesh>
          <mesh position={[0, -0.16, -0.24]} rotation={[-0.4, 0, 0]}>
            <boxGeometry args={[0.26, 0.14, 0.02]} />
            <meshStandardMaterial color="#111318" roughness={0.7} metalness={0.5} />
          </mesh>
          {/* Faint beam cone indicator in editor */}
          {mode === 'editor' && obj.intensity > 0 && (
            <mesh position={[0, 0, -2.2]} rotation={[-Math.PI / 2, 0, 0]}>
              <coneGeometry args={[Math.tan(angleRad) * 4.4, 4.4, 20, 1, true]} />
              <meshBasicMaterial
                color={colorHex}
                transparent
                opacity={0.05}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          )}
          <spotLight
            ref={spotRef}
            color={colorHex}
            intensity={power * 2.4}
            distance={28}
            decay={1.4}
            angle={angleRad}
            penumbra={obj.penumbra}
            castShadow={obj.castShadow}
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-bias={-0.0005}
          />
        </>
      )}

      {obj.subType === 'led-panel' && (
        <>
          <mesh>
            <boxGeometry args={[0.72, 0.44, 0.07]} />
            <meshStandardMaterial color="#1e222a" roughness={0.5} metalness={0.6} />
          </mesh>
          <mesh position={[0, 0, -0.04]}>
            <planeGeometry args={[0.64, 0.36]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={obj.intensity > 0 ? 2.2 : 0}
            />
          </mesh>
          <spotLight
            ref={spotRef}
            color={colorHex}
            intensity={power * 1.8}
            distance={20}
            decay={1.5}
            angle={Math.PI / 2.4}
            penumbra={0.9}
            castShadow={obj.castShadow}
            shadow-mapSize-width={512}
            shadow-mapSize-height={512}
          />
        </>
      )}

      {obj.subType === 'practical' && (
        <>
          <mesh>
            <sphereGeometry args={[0.12, 14, 14]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={obj.intensity > 0 ? 3 : 0}
            />
          </mesh>
          <pointLight
            color={colorHex}
            intensity={power * 1.4}
            distance={14}
            decay={1.6}
            castShadow={obj.castShadow}
          />
        </>
      )}

      {obj.subType === 'rgb-tube' && (
        <>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.032, 0.032, 1.25, 14]} />
            <meshStandardMaterial
              color={colorHex}
              emissive={colorHex}
              emissiveIntensity={obj.intensity > 0 ? 3.2 : 0}
            />
          </mesh>
          <pointLight
            color={colorHex}
            intensity={power * 1.2}
            distance={12}
            decay={1.6}
            castShadow={false}
          />
        </>
      )}
    </group>
  );
};

const GripMesh: React.FC<{ obj: GripSceneObject }> = ({ obj }) => {
  const surfaceColor =
    obj.subType === 'neg-fill'
      ? '#0a0a0c'
      : obj.subType === 'diffusion-silk'
      ? '#f8fafc'
      : obj.bounceSurface === 'gold'
      ? '#f5c25b'
      : obj.bounceSurface === 'silver'
      ? '#d4dce6'
      : '#f8fafc';

  const metalness =
    obj.subType === 'bounce-board' && obj.bounceSurface !== 'white' ? 0.85 : 0.05;
  const roughness =
    obj.subType === 'neg-fill'
      ? 1.0
      : obj.subType === 'bounce-board' && obj.bounceSurface !== 'white'
      ? 0.25
      : 0.7;

  return (
    <group>
      {/* C-Stand base & riser */}
      <mesh position={[0, 0.85, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.025, 1.7, 8]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.85} />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.35, 0.35, 0.04, 3]} />
        <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.8} />
      </mesh>
      {/* Flag / Bounce / Silk Frame (1.2m x 1.2m) */}
      <mesh position={[0, 1.55, 0]} castShadow={obj.subType !== 'diffusion-silk'} receiveShadow>
        <boxGeometry args={[1.25, 1.25, 0.03]} />
        <meshStandardMaterial
          color={surfaceColor}
          roughness={roughness}
          metalness={metalness}
          transparent={obj.subType === 'diffusion-silk'}
          opacity={obj.subType === 'diffusion-silk' ? obj.opacity : 1}
        />
      </mesh>
      {/* Subtle fill glow for bounce boards */}
      {obj.subType === 'bounce-board' && (
        <pointLight
          position={[0, 1.55, 0.35]}
          color={surfaceColor}
          intensity={1.2}
          distance={4.5}
          decay={2}
        />
      )}
    </group>
  );
};

const TapeMarkMesh: React.FC<{ obj: MarkSceneObject; mode: 'editor' | 'viewfinder' }> = ({
  obj,
  mode,
}) => {
  // Keep tape marks visible in editor, very subtle on floor in viewfinder
  const colorMap = {
    red: '#ef4444',
    blue: '#3b82f6',
    yellow: '#eab308',
  };
  const hex = colorMap[obj.markColor] || '#ef4444';

  return (
    <group position={[0, 0.012, 0]} visible={mode === 'editor'}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.42, 0.07]} />
        <meshBasicMaterial color={hex} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0, 0.14]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.07, 0.24]} />
        <meshBasicMaterial color={hex} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

export const ProceduralObjectMesh: React.FC<MeshProps> = ({
  obj,
  mode,
  isActiveCamera,
}) => {
  if (!obj.visible) return null;

  // Don't render the active camera's own geometry inside its own viewfinder
  if (mode === 'viewfinder' && obj.category === 'camera' && isActiveCamera) {
    return null;
  }

  switch (obj.category) {
    case 'set':
      return <SetPieceMesh obj={obj} mode={mode} />;
    case 'prop':
      return <PropMesh obj={obj} />;
    case 'actor':
      return <ActorMesh obj={obj} />;
    case 'camera':
      return <CameraRigMesh obj={obj} isActive={isActiveCamera} />;
    case 'light':
      return <LightFixtureMesh obj={obj} mode={mode} />;
    case 'grip':
      return <GripMesh obj={obj} />;
    case 'mark':
      return <TapeMarkMesh obj={obj} mode={mode} />;
  }
};
