/**
 * Converts a color temperature in Kelvin (2000K–10000K) plus a green/magenta tint (-1..+1)
 * into a hex RGB string using Tanner Helland's blackbody approximation.
 */
export function kelvinToHex(kelvin: number, tint = 0): string {
  const temp = Math.min(12000, Math.max(1500, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    if (temp <= 19) {
      b = 0;
    } else {
      b = 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
    }
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  // Apply green (-1) / magenta (+1) tint
  if (tint < 0) {
    // Shift toward green
    const amt = Math.abs(tint) * 45;
    g = Math.min(255, g + amt);
    r = Math.max(0, r - amt * 0.4);
    b = Math.max(0, b - amt * 0.4);
  } else if (tint > 0) {
    // Shift toward magenta
    const amt = tint * 45;
    g = Math.max(0, g - amt * 0.8);
    r = Math.min(255, r + amt * 0.35);
    b = Math.min(255, b + amt * 0.45);
  }

  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (v: number) => clamp(v).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export interface SunEnvironment {
  sunPosition: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  skyColor: string;
  fogColor: string;
  hemisphereSky: string;
  hemisphereGround: string;
  label: string;
}

/**
 * Computes sun direction, color, intensity, and sky atmosphere from Time-of-Day (0..24).
 */
export function getSunEnvironment(timeOfDay: number): SunEnvironment {
  const t = ((timeOfDay % 24) + 24) % 24;
  // Sun rises at 6:00, zenith at 12:00, sets at 18:00
  const sunAngle = ((t - 6) / 12) * Math.PI; // 0 at 6am, PI/2 at noon, PI at 6pm
  const elevation = Math.sin(sunAngle); // -1..+1
  const azimuth = Math.cos(sunAngle);

  const dist = 35;
  const sunX = azimuth * dist;
  const sunY = Math.max(-10, elevation * dist);
  const sunZ = -14;

  // Golden hour around 5.5-7.5 and 16.5-18.5
  const isDay = elevation > 0.05;
  const isGolden = elevation > -0.08 && elevation <= 0.28;
  const isBlueHour = elevation > -0.22 && elevation <= -0.08;

  let sunColor = '#ffffff';
  let sunIntensity = 0;
  let skyColor = '#090b12';
  let fogColor = '#0b0e17';
  let hemisphereSky = '#1a233a';
  let hemisphereGround = '#0d0f14';
  let label = 'Night';

  if (isGolden) {
    sunColor = '#ff9447';
    sunIntensity = Math.max(0.2, (elevation + 0.08) / 0.36) * 2.2;
    skyColor = '#3a2434';
    fogColor = '#2c1e2a';
    hemisphereSky = '#ff9e66';
    hemisphereGround = '#1c1720';
    label = t < 12 ? 'Golden Dawn' : 'Golden Hour';
  } else if (isDay) {
    const noonFactor = Math.min(1, elevation);
    sunColor = noonFactor > 0.6 ? '#fff6e8' : '#ffd8a8';
    sunIntensity = 1.4 + noonFactor * 1.4;
    skyColor = noonFactor > 0.5 ? '#263a59' : '#2d3748';
    fogColor = noonFactor > 0.5 ? '#1c283d' : '#1f2633';
    hemisphereSky = '#8cb4e8';
    hemisphereGround = '#2a2622';
    label = noonFactor > 0.65 ? 'Midday' : t < 12 ? 'Morning' : 'Afternoon';
  } else if (isBlueHour) {
    sunColor = '#5b7bb8';
    sunIntensity = 0.25;
    skyColor = '#10182b';
    fogColor = '#0f1626';
    hemisphereSky = '#2d4370';
    hemisphereGround = '#0e1118';
    label = t < 12 ? 'Blue Hour (Dawn)' : 'Blue Hour (Dusk)';
  } else {
    // Night — subtle moonlight
    sunColor = '#6b8cc7';
    sunIntensity = 0.14;
    skyColor = '#07090f';
    fogColor = '#080a10';
    hemisphereSky = '#162038';
    hemisphereGround = '#090a0d';
    label = 'Night';
  }

  return {
    sunPosition: [sunX, Math.max(2, sunY), sunZ],
    sunColor,
    sunIntensity,
    skyColor,
    fogColor,
    hemisphereSky,
    hemisphereGround,
    label,
  };
}

export function formatTimeOfDay(hours: number): string {
  const normalized = ((hours % 24) + 24) % 24;
  const h = Math.floor(normalized);
  const m = Math.floor((normalized - h) * 60);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}
