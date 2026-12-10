import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import {
  fetchStitchedSatelliteGround,
  StitchedSatelliteGround,
} from '../../utils/mapTiles3D';
import {
  fetchOsmStreetScene,
  OsmBuildingFootprint,
  OsmPointFeature,
  OsmStreetScene,
} from '../../utils/osmBuildings';
import { getProceduralFacades } from '../../utils/proceduralFacades';
import { SunEnvironment } from '../../utils/color';
import { AtmosphericSkyDome } from './AtmosphericSkyDome';

interface RealLocationWorldProps {
  lat: number;
  lng: number;
  syncNonce: number;
  sunEnv: SunEnvironment;
  hideEnvironmentGeometry?: boolean;
}

const TexturedBuilding: React.FC<{
  building: OsmBuildingFootprint;
  nightGlow: number;
}> = ({ building, nightGlow }) => {
  const facades = useMemo(() => getProceduralFacades(), []);
  const facade = facades[building.styleIndex % facades.length];

  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    building.points.forEach(([wx, wz], idx) => {
      if (idx === 0) shape.moveTo(wx, -wz);
      else shape.lineTo(wx, -wz);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: building.height,
      bevelEnabled: false,
      steps: 1,
    });
    geo.computeVertexNormals();
    return geo;
  }, [building]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  // ExtrudeGeometry uses material index 0 for caps (roof/floor) and index 1 for side walls
  const materials = useMemo(() => {
    const roofMat = new THREE.MeshStandardMaterial({
      color: facade.roofColor,
      roughness: 0.92,
      metalness: 0.05,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: facade.map,
      emissive: new THREE.Color('#ffcf7d'),
      emissiveMap: facade.emissiveMap,
      emissiveIntensity: nightGlow,
      roughness: 0.78,
      metalness: 0.14,
    });
    return [roofMat, wallMat];
  }, [facade, nightGlow]);

  useEffect(() => {
    return () => {
      materials.forEach((m) => m.dispose());
    };
  }, [materials]);

  return (
    <mesh
      geometry={geometry}
      material={materials}
      rotation={[-Math.PI / 2, 0, 0]}
      castShadow
      receiveShadow
    />
  );
};

const StreetTreeMesh: React.FC<{ pt: OsmPointFeature }> = ({ pt }) => (
  <group position={[pt.x, 0, pt.z]}>
    <mesh position={[0, 1.5, 0]} castShadow>
      <cylinderGeometry args={[0.14, 0.2, 3.0, 7]} />
      <meshStandardMaterial color="#463529" roughness={0.95} />
    </mesh>
    <mesh position={[0, 3.4, 0]} castShadow receiveShadow>
      <dodecahedronGeometry args={[1.65, 1]} />
      <meshStandardMaterial color="#2c4f37" roughness={0.9} />
    </mesh>
  </group>
);

const StreetLampMesh: React.FC<{ pt: OsmPointFeature; isNight: boolean }> = ({ pt, isNight }) => (
  <group position={[pt.x, 0, pt.z]}>
    <mesh position={[0, 2.8, 0]} castShadow>
      <cylinderGeometry args={[0.06, 0.09, 5.6, 8]} />
      <meshStandardMaterial color="#272b33" roughness={0.5} metalness={0.7} />
    </mesh>
    <mesh position={[0, 5.55, 0]}>
      <sphereGeometry args={[0.18, 10, 10]} />
      <meshStandardMaterial
        color="#ffd28a"
        emissive="#ffaa3b"
        emissiveIntensity={isNight ? 3.5 : 0.3}
      />
    </mesh>
  </group>
);

const TrafficSignalMesh: React.FC<{ pt: OsmPointFeature }> = ({ pt }) => (
  <group position={[pt.x, 0, pt.z]}>
    <mesh position={[0, 2.5, 0]} castShadow>
      <cylinderGeometry args={[0.08, 0.1, 5.0, 8]} />
      <meshStandardMaterial color="#22262e" roughness={0.5} metalness={0.7} />
    </mesh>
    <mesh position={[0, 4.3, 0.25]}>
      <boxGeometry args={[0.28, 0.85, 0.24]} />
      <meshStandardMaterial color="#181a20" roughness={0.6} />
    </mesh>
    <mesh position={[0, 4.54, 0.38]}>
      <sphereGeometry args={[0.07, 8, 8]} />
      <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={2.5} />
    </mesh>
    <mesh position={[0, 4.06, 0.38]}>
      <sphereGeometry args={[0.07, 8, 8]} />
      <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.2} />
    </mesh>
  </group>
);

export const RealLocationWorld: React.FC<RealLocationWorldProps> = ({
  lat,
  lng,
  syncNonce,
  sunEnv,
  hideEnvironmentGeometry = false,
}) => {
  const [ground, setGround] = useState<StitchedSatelliteGround | null>(null);
  const [osmScene, setOsmScene] = useState<OsmStreetScene>({
    buildings: [],
    trees: [],
    streetLamps: [],
    trafficSignals: [],
  });

  useEffect(() => {
    let cancelled = false;
    let activeTex: THREE.CanvasTexture | null = null;

    fetchStitchedSatelliteGround(lat, lng, 19).then((res) => {
      if (cancelled) {
        res.texture.dispose();
        return;
      }
      activeTex = res.texture;
      setGround(res);
    });

    return () => {
      cancelled = true;
      if (activeTex) activeTex.dispose();
    };
  }, [lat, lng]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(
      () => {
        fetchOsmStreetScene(lat, lng, syncNonce > 0).then((res) => {
          if (!cancelled) setOsmScene(res);
        });
      },
      syncNonce > 0 ? 40 : 400
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lat, lng, syncNonce]);

  if (hideEnvironmentGeometry) {
    // Transparent shadow-catcher ground when KartaView real street photo backdrop is active
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <shadowMaterial transparent opacity={0.45} />
      </mesh>
    );
  }

  // Smoothly ramp warm interior window glow at dusk & night
  const isNight = sunEnv.altitudeRad < 0.12;
  const nightGlow =
    sunEnv.altitudeRad < 0.02
      ? 1.15
      : sunEnv.altitudeRad < 0.22
      ? (0.22 - sunEnv.altitudeRad) * 4.5
      : 0.08;

  return (
    <group>
      {/* Realistic Atmospheric Sky Dome + SunCalc Sun Disc */}
      <AtmosphericSkyDome sunEnv={sunEnv} />

      {/* Distant fallback ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <meshStandardMaterial color="#1f2228" roughness={0.92} metalness={0.04} />
      </mesh>

      {/* 1:1 Scale Stitched 5x5 Esri Satellite Ground Plane */}
      {ground && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[ground.offsetX, -0.01, ground.offsetZ]}
          receiveShadow
        >
          <planeGeometry args={[ground.widthMeters, ground.depthMeters]} />
          <meshStandardMaterial
            map={ground.texture}
            roughness={0.9}
            metalness={0.04}
          />
        </mesh>
      )}

      {/* Textured Extruded 3D OpenStreetMap Buildings with Dusk/Night Lit Windows */}
      {osmScene.buildings.map((b) => (
        <TexturedBuilding key={b.id} building={b} nightGlow={nightGlow} />
      ))}

      {/* Real OSM Street Trees, Streetlights & Traffic Signals */}
      {osmScene.trees.map((pt) => (
        <StreetTreeMesh key={`tree-${pt.id}`} pt={pt} />
      ))}
      {osmScene.streetLamps.map((pt) => (
        <StreetLampMesh key={`lamp-${pt.id}`} pt={pt} isNight={isNight} />
      ))}
      {osmScene.trafficSignals.map((pt) => (
        <TrafficSignalMesh key={`sig-${pt.id}`} pt={pt} />
      ))}
    </group>
  );
};
