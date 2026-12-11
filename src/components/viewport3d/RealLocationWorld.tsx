import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
import { useSceneStore } from '../../store/useSceneStore';
import { AtmosphericSkyDome } from './AtmosphericSkyDome';

interface RealLocationWorldProps {
  lat: number;
  lng: number;
  syncNonce: number;
  sunEnv: SunEnvironment;
  hideEnvironmentGeometry?: boolean;
}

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

function buildMergedBuildingsByStyle(
  buildings: OsmBuildingFootprint[]
): (THREE.BufferGeometry | null)[] {
  const buckets: THREE.BufferGeometry[][] = [[], [], [], []];

  for (const b of buildings) {
    if (b.points.length < 3) continue;
    const shape = new THREE.Shape();
    b.points.forEach(([wx, wz], idx) => {
      if (idx === 0) shape.moveTo(wx, -wz);
      else shape.lineTo(wx, -wz);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: b.height,
      bevelEnabled: false,
      steps: 1,
    });
    geo.computeVertexNormals();
    buckets[b.styleIndex % 4].push(geo);
  }

  return buckets.map((geos) => {
    if (geos.length === 0) return null;
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    return merged ?? null;
  });
}

export const RealLocationWorld: React.FC<RealLocationWorldProps> = ({
  lat,
  lng,
  syncNonce,
  sunEnv,
  hideEnvironmentGeometry = false,
}) => {
  const setOsmBuildingPolygons = useSceneStore((s) => s.setOsmBuildingPolygons);
  const [ground, setGround] = useState<StitchedSatelliteGround | null>(null);
  const [osmScene, setOsmScene] = useState<OsmStreetScene>({
    buildings: [],
    trees: [],
    streetLamps: [],
    trafficSignals: [],
  });

  // Create 4 shared [roofMat, wallMat] material pairs ONCE — zero recreation on Time-of-Day scrub!
  const sharedStyleMaterials = useMemo(() => {
    const facades = getProceduralFacades();
    return facades.map((facade) => {
      const roofMat = new THREE.MeshStandardMaterial({
        color: facade.roofColor,
        roughness: 0.92,
        metalness: 0.05,
      });
      const wallMat = new THREE.MeshStandardMaterial({
        map: facade.map,
        emissive: new THREE.Color('#ffcf7d'),
        emissiveMap: facade.emissiveMap,
        emissiveIntensity: 0.15,
        roughness: 0.78,
        metalness: 0.14,
      });
      return [roofMat, wallMat] as [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
    });
  }, []);

  useEffect(() => {
    return () => {
      sharedStyleMaterials.forEach(([roof, wall]) => {
        roof.dispose();
        wall.dispose();
      });
    };
  }, [sharedStyleMaterials]);

  // Smoothly update emissiveIntensity in-place without recreating materials
  const isNight = sunEnv.altitudeRad < 0.12;
  const nightGlow =
    sunEnv.altitudeRad < 0.02
      ? 1.15
      : sunEnv.altitudeRad < 0.22
      ? (0.22 - sunEnv.altitudeRad) * 4.5
      : 0.08;

  useEffect(() => {
    for (const [, wallMat] of sharedStyleMaterials) {
      wallMat.emissiveIntensity = nightGlow;
    }
  }, [nightGlow, sharedStyleMaterials]);

  // Merge all OSM buildings into at most 4 draw calls (one per architectural style)
  const mergedBuildingGeos = useMemo(
    () => buildMergedBuildingsByStyle(osmScene.buildings),
    [osmScene.buildings]
  );

  useEffect(() => {
    return () => {
      mergedBuildingGeos.forEach((g) => g?.dispose());
    };
  }, [mergedBuildingGeos]);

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
          if (!cancelled) {
            setOsmScene(res);
            setOsmBuildingPolygons(res.buildings.map((b) => b.points));
          }
        });
      },
      syncNonce > 0 ? 40 : 400
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lat, lng, syncNonce, setOsmBuildingPolygons]);

  if (hideEnvironmentGeometry) {
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <shadowMaterial transparent opacity={0.45} />
      </mesh>
    );
  }

  return (
    <group>
      <AtmosphericSkyDome sunEnv={sunEnv} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <meshStandardMaterial color="#1f2228" roughness={0.92} metalness={0.04} />
      </mesh>

      {ground && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[ground.offsetX, -0.01, ground.offsetZ]}
          receiveShadow
        >
          <planeGeometry args={[ground.widthMeters, ground.depthMeters]} />
          <meshStandardMaterial map={ground.texture} roughness={0.9} metalness={0.04} />
        </mesh>
      )}

      {/* At most 4 merged draw calls for all surrounding 3D OSM buildings */}
      {mergedBuildingGeos.map((geo, idx) =>
        geo ? (
          <mesh
            key={`style-batch-${idx}`}
            geometry={geo}
            material={sharedStyleMaterials[idx]}
            rotation={[-Math.PI / 2, 0, 0]}
            castShadow
            receiveShadow
          />
        ) : null
      )}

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
