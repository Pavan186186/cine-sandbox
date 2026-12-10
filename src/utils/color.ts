import * as SunCalc from 'suncalc';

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
  azimuthRad: number; // Compass azimuth in radians (0 = North, PI/2 = East, PI = South, 3PI/2 = West)
  altitudeRad: number; // Elevation angle in radians
}

/**
 * Computes real sun azimuth, altitude, color, and sky atmosphere using SunCalc for a given lat/lng
 * (or falls back to studio solar arc if no location is provided).
 */
export function getSunEnvironment(
  timeOfDay: number,
  lat?: number,
  lng?: number
): SunEnvironment {
  const t = ((timeOfDay % 24) + 24) % 24;
  const dist = 38;

  let altitudeRad: number;
  let compassAzimuthRad: number; // 0 = North (-Z), PI/2 = East (+X), PI = South (+Z)

  if (typeof lat === 'number' && typeof lng === 'number') {
    const now = new Date();
    const hours = Math.floor(t);
    const mins = Math.floor((t - hours) * 60);
    // Construct local solar date at target longitude so 12:00 is solar noon at the target city
    const utcOffsetHours = Math.round(lng / 15);
    const utcDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hours - utcOffsetHours, mins, 0)
    );
    const pos = SunCalc.getPosition(utcDate, lat, lng);
    altitudeRad = pos.altitude;
    // SunCalc azimuth: 0 = South, positive = West, negative = East -> convert to compass (0 = North, +CW)
    compassAzimuthRad = pos.azimuth + Math.PI;
  } else {
    const sunAngle = ((t - 6) / 12) * Math.PI;
    altitudeRad = Math.asin(Math.max(-1, Math.min(1, Math.sin(sunAngle))));
    compassAzimuthRad = Math.PI / 2 + ((t - 6) / 12) * Math.PI;
  }

  // Convert compass azimuth & altitude to Three.js world coordinates (+X East, -Z North, +Z South, +Y Up)
  const horiz = Math.cos(Math.max(0.03, altitudeRad)) * dist;
  const sunX = Math.sin(compassAzimuthRad) * horiz;
  const sunZ = -Math.cos(compassAzimuthRad) * horiz;
  const sunY = Math.max(2, Math.sin(altitudeRad) * dist);

  const elevation = Math.sin(altitudeRad);
  const isDay = elevation > 0.08;
  const isGolden = elevation > -0.06 && elevation <= 0.24;
  const isBlueHour = elevation > -0.2 && elevation <= -0.06;

  let sunColor = '#ffffff';
  let sunIntensity = 0;
  let skyColor = '#0c0f17';
  let fogColor = '#0d1018';
  let hemisphereSky = '#1e293b';
  let hemisphereGround = '#111317';
  let label = 'Night';

  if (isGolden) {
    sunColor = '#ff9848';
    sunIntensity = Math.max(0.35, (elevation + 0.06) / 0.3) * 2.4;
    skyColor = '#322230';
    fogColor = '#271c26';
    hemisphereSky = '#f59e66';
    hemisphereGround = '#1b1820';
    label = t < 12 ? 'Dawn' : 'Dusk';
  } else if (isDay) {
    const noonFactor = Math.min(1, elevation);
    sunColor = noonFactor > 0.55 ? '#fff6e8' : '#ffd8a8';
    sunIntensity = 1.5 + noonFactor * 1.5;
    skyColor = noonFactor > 0.45 ? '#355075' : '#2f3e56';
    fogColor = noonFactor > 0.45 ? '#263852' : '#232e40';
    hemisphereSky = '#93c5fd';
    hemisphereGround = '#2a2a2e';
    label = noonFactor > 0.65 ? 'Midday' : t < 12 ? 'Morning' : 'Afternoon';
  } else if (isBlueHour) {
    sunColor = '#6485c7';
    sunIntensity = 0.28;
    skyColor = '#121a2d';
    fogColor = '#111827';
    hemisphereSky = '#334e80';
    hemisphereGround = '#101218';
    label = t < 12 ? 'Dawn' : 'Dusk';
  } else {
    sunColor = '#6b8cc7';
    sunIntensity = 0.16;
    skyColor = '#090b10';
    fogColor = '#0a0c12';
    hemisphereSky = '#1a243b';
    hemisphereGround = '#0b0d10';
    label = 'Night';
  }

  return {
    sunPosition: [sunX, sunY, sunZ],
    sunColor,
    sunIntensity,
    skyColor,
    fogColor,
    hemisphereSky,
    hemisphereGround,
    label,
    azimuthRad: compassAzimuthRad,
    altitudeRad,
  };
}

export function formatTimeOfDay(hours: number): string {
  const normalized = ((hours % 24) + 24) % 24;
  const h = Math.floor(normalized);
  const m = Math.floor((normalized - h) * 60);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}
