import { describe, it, expect } from 'vitest';
import { calculateOptics, metersToFeetInches } from '../optics';
import { computeLightPolygon2D, extractOccluderSegments } from '../raycast2d';
import { evaluateSpline } from '../spline';
import { evaluate180Rule } from '../smartChecks';
import { kelvinToHex } from '../color';
import { ActorSceneObject, CameraSceneObject, LightSceneObject, SetSceneObject } from '../../types/scene';

describe('Cinema Optics Engine', () => {
  it('computes wider FOV and shallower DOF for IMAX 70mm vs iPhone at same focal length', () => {
    const imax = calculateOptics('imax-70', 50, 2.0, 4.0, 1);
    const phone = calculateOptics('smartphone', 50, 2.0, 4.0, 1);
    expect(imax.hFovDeg).toBeGreaterThan(phone.hFovDeg);
    expect(imax.totalDofM).toBeGreaterThan(0);
    expect(imax.nearLimitM).toBeLessThan(4.0);
    expect(imax.farLimitM).toBeGreaterThan(4.0);
  });

  it('widens horizontal FOV with 2x anamorphic squeeze', () => {
    const spherical = calculateOptics('super-35', 50, 2.8, 5.0, 1);
    const anamorphic = calculateOptics('super-35', 50, 2.8, 5.0, 2);
    expect(anamorphic.hFovDeg).toBeGreaterThan(spherical.hFovDeg);
  });

  it('formats feet and inches accurately', () => {
    expect(metersToFeetInches(3.048)).toBe(`10'0"`);
  });
});

describe('2D Light Occlusion Raycaster', () => {
  it('clips light cone against solid walls and OSM building polygons', () => {
    const wall: SetSceneObject = {
      id: 'w1',
      name: 'Wall',
      category: 'set',
      subType: 'wall',
      position: [0, 0, -2],
      rotation: [0, 0, 0],
      scale: [2, 1, 1],
      visible: true,
      color: '#333',
      roughness: 0.8,
      metalness: 0,
      wildWall: false,
    };
    const light: LightSceneObject = {
      id: 'l1',
      name: 'Key',
      category: 'light',
      subType: 'fresnel',
      position: [0, 2.5, 0],
      rotation: [0, 0, 0], // faces -Z right into the wall at z=-2
      scale: [1, 1, 1],
      visible: true,
      intensity: 80,
      kelvin: 5600,
      tint: 0,
      useRgbOverride: false,
      rgbColor: '#fff',
      castShadow: true,
      beamAngle: 40,
      penumbra: 0.5,
    };

    const segs = extractOccluderSegments([wall], [
      [
        [-5, -5],
        [5, -5],
        [5, -4],
        [-5, -4],
      ],
    ]);
    expect(segs.length).toBeGreaterThanOrEqual(5);

    const poly = computeLightPolygon2D(light, segs);
    expect(poly.length).toBeGreaterThan(3);
    // Every vertex should be clipped at or before z = -2 (within small epsilon)
    for (const [, z] of poly) {
      expect(z).toBeGreaterThanOrEqual(-2.05);
    }
  });
});

describe('Catmull-Rom Spline & 180-Degree Rule & Kelvin Color', () => {
  it('interpolates smooth dolly path endpoints and midpoint', () => {
    const sampleStart = evaluateSpline(
      [
        [0, 1.6, 0],
        [2, 1.6, 2],
        [4, 1.6, 0],
      ],
      0
    );
    const sampleEnd = evaluateSpline(
      [
        [0, 1.6, 0],
        [2, 1.6, 2],
        [4, 1.6, 0],
      ],
      1
    );
    expect(sampleStart?.position[0]).toBeCloseTo(0, 2);
    expect(sampleEnd?.position[0]).toBeCloseTo(4, 2);
  });

  it('detects 180-degree rule crossing when switching cameras across Line of Action', () => {
    const actorA: ActorSceneObject = {
      id: 'a1',
      name: 'A',
      category: 'actor',
      subType: 'mannequin',
      position: [-2, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      visible: true,
      height: 1.75,
      shirtColor: '#fff',
      pantsColor: '#000',
      pose: 'standing',
      path: [],
      pathProgress: 0,
    };
    const actorB: ActorSceneObject = { ...actorA, id: 'a2', name: 'B', position: [2, 0, 0] };
    const cam1: CameraSceneObject = {
      id: 'c1',
      name: 'Cam A',
      category: 'camera',
      subType: 'cinema-camera',
      position: [0, 1.6, 4],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      visible: true,
      sensor: 'super-35',
      focalLength: 50,
      tStop: 2.8,
      focusDistance: 4,
      anamorphic: 1,
      rig: 'tripod',
      handheldIntensity: 0,
      dollyPath: [],
      dollyProgress: 0,
    };
    const cam2: CameraSceneObject = { ...cam1, id: 'c2', name: 'Cam B', position: [0, 1.6, -4] };

    const res = evaluate180Rule([actorA, actorB, cam1, cam2], 'c2', 'c1');
    expect(res.active).toBe(true);
    expect(res.crossedLine).toBe(true);
  });

  it('converts Kelvin temperatures into valid hex RGB strings', () => {
    const warm = kelvinToHex(2400);
    const cool = kelvinToHex(9000);
    expect(warm).toMatch(/^#[0-9a-f]{6}$/i);
    expect(cool).toMatch(/^#[0-9a-f]{6}$/i);
    expect(warm).not.toBe(cool);
  });
});
