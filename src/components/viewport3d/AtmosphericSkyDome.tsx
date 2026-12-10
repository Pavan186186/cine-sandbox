import React, { useMemo } from 'react';
import * as THREE from 'three';
import { SunEnvironment } from '../../utils/color';

interface AtmosphericSkyDomeProps {
  sunEnv: SunEnvironment;
}

const VERTEX_SHADER = `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAGMENT_SHADER = `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uSunIntensity;
  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);
    // Smooth atmospheric gradient from horizon to zenith
    vec3 sky = mix(uHorizonColor, uZenithColor, pow(h, 0.55));

    // Solar glow & crisp sun disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float halo = pow(sunDot, 12.0) * 0.45 * uSunIntensity;
    float disc = smoothstep(0.9982, 0.9994, sunDot) * 1.4 * uSunIntensity;

    vec3 col = sky + uSunColor * (halo + disc);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const AtmosphericSkyDome: React.FC<AtmosphericSkyDomeProps> = ({ sunEnv }) => {
  const uniforms = useMemo(
    () => ({
      uZenithColor: { value: new THREE.Color(sunEnv.skyColor) },
      uHorizonColor: { value: new THREE.Color(sunEnv.hemisphereSky) },
      uSunColor: { value: new THREE.Color(sunEnv.sunColor) },
      uSunDir: { value: new THREE.Vector3(...sunEnv.sunPosition).normalize() },
      uSunIntensity: { value: Math.min(1.2, sunEnv.sunIntensity * 0.45) },
    }),
    []
  );

  // Update uniforms reactively as Time-of-Day slider moves
  uniforms.uZenithColor.value.set(sunEnv.skyColor);
  uniforms.uHorizonColor.value.set(sunEnv.hemisphereSky);
  uniforms.uSunColor.value.set(sunEnv.sunColor);
  uniforms.uSunDir.value.set(...sunEnv.sunPosition).normalize();
  uniforms.uSunIntensity.value = Math.min(1.2, sunEnv.sunIntensity * 0.45);

  return (
    <mesh scale={[220, 220, 220]} frustumCulled={false}>
      <sphereGeometry args={[1, 28, 18]} />
      <shaderMaterial
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  );
};
