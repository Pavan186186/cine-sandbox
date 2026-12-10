import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import {
  fetchStitchedSatelliteGround,
  StitchedSatelliteGround,
} from '../../utils/mapTiles3D';
import { fetchOsmBuildings, OsmBuildingFootprint } from '../../utils/osmBuildings';

interface RealLocationWorldProps {
  lat: number;
  lng: number;
  syncNonce: number;
}

const ExtrudedBuilding: React.FC<{ building: OsmBuildingFootprint }> = ({ building }) => {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    building.points.forEach(([wx, wz], idx) => {
      // rotateX(-PI/2) maps local (sx, sy, sz) -> world (sx, sz, -sy)
      // so sx = wx, sy = -wz aligns 1:1 with satellite ground & 2D Leaflet map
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

  return (
    <mesh
      geometry={geometry}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0, 0]}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial color="#3a3e47" roughness={0.88} metalness={0.05} />
    </mesh>
  );
};

export const RealLocationWorld: React.FC<RealLocationWorldProps> = ({
  lat,
  lng,
  syncNonce,
}) => {
  const [ground, setGround] = useState<StitchedSatelliteGround | null>(null);
  const [buildings, setBuildings] = useState<OsmBuildingFootprint[]>([]);

  // Fetch 3x3 Esri World Imagery stitched ground texture at zoom 19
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

  // Fetch real 3D OSM buildings within 150m (debounced on location change, or immediate on manual sync)
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetchOsmBuildings(lat, lng, syncNonce > 0).then((res) => {
        if (!cancelled && res.buildings) {
          setBuildings(res.buildings);
        }
      });
    }, syncNonce > 0 ? 50 : 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lat, lng, syncNonce]);

  return (
    <group>
      {/* Distant fallback ground plane so horizon never shows void */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <meshStandardMaterial color="#1f2228" roughness={0.92} metalness={0.04} />
      </mesh>

      {/* 1:1 Scale Stitched 3x3 Satellite Imagery Ground Plane */}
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

      {/* Real Extruded 3D OpenStreetMap Buildings */}
      {buildings.map((b) => (
        <ExtrudedBuilding key={b.id} building={b} />
      ))}
    </group>
  );
};
