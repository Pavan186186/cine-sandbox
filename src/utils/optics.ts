import { AnamorphicSqueeze, AspectRatioId, SensorPresetId } from '../types/scene';

export interface SensorSpec {
  id: SensorPresetId;
  name: string;
  cameraBody: string;
  shortName: string;
  widthMm: number;
  heightMm: number;
  cocMm: number; // Circle of Confusion (diagonal / 1500)
  badgeColor: string;
}

export const SENSOR_PRESETS: Record<SensorPresetId, SensorSpec> = {
  'imax-70': {
    id: 'imax-70',
    name: 'IMAX 70mm (70.4×52.6mm)',
    cameraBody: 'IMAX 70mm 15-Perf',
    shortName: 'IMAX 70',
    widthMm: 70.41,
    heightMm: 52.63,
    cocMm: Math.hypot(70.41, 52.63) / 1500,
    badgeColor: '#f59e0b',
  },
  'arri-65': {
    id: 'arri-65',
    name: 'ARRI Alexa 65 (54.1×25.6mm)',
    cameraBody: 'ARRI Alexa 65',
    shortName: 'ALEXA 65',
    widthMm: 54.12,
    heightMm: 25.58,
    cocMm: Math.hypot(54.12, 25.58) / 1500,
    badgeColor: '#38bdf8',
  },
  'red-vraptor': {
    id: 'red-vraptor',
    name: 'RED V-Raptor 8K VV (41.0×21.6mm)',
    cameraBody: 'RED V-Raptor 8K',
    shortName: 'RED 8K VV',
    widthMm: 40.96,
    heightMm: 21.6,
    cocMm: Math.hypot(40.96, 21.6) / 1500,
    badgeColor: '#ef4444',
  },
  'full-frame': {
    id: 'full-frame',
    name: 'Sony FX6 / Full Frame (35.6×23.8mm)',
    cameraBody: 'Sony FX6 FF',
    shortName: 'SONY FF',
    widthMm: 35.6,
    heightMm: 23.8,
    cocMm: Math.hypot(35.6, 23.8) / 1500,
    badgeColor: '#f97316',
  },
  'super-35': {
    id: 'super-35',
    name: 'ARRI Alexa 35 (28.0×19.2mm)',
    cameraBody: 'ARRI Alexa 35',
    shortName: 'ALEXA 35',
    widthMm: 27.99,
    heightMm: 19.22,
    cocMm: Math.hypot(27.99, 19.22) / 1500,
    badgeColor: '#10b981',
  },
  '16mm': {
    id: '16mm',
    name: 'Bolex 16mm Film (10.3×7.5mm)',
    cameraBody: 'Bolex 16mm',
    shortName: '16mm',
    widthMm: 10.26,
    heightMm: 7.49,
    cocMm: Math.hypot(10.26, 7.49) / 1500,
    badgeColor: '#a855f7',
  },
  smartphone: {
    id: 'smartphone',
    name: 'iPhone 16 Pro (9.8×7.3mm)',
    cameraBody: 'iPhone 16 Pro',
    shortName: 'iPhone',
    widthMm: 9.8,
    heightMm: 7.3,
    cocMm: Math.hypot(9.8, 7.3) / 1500,
    badgeColor: '#ec4899',
  },
};

export interface AspectFormatSpec {
  id: AspectRatioId;
  label: string;
  shortLabel: string;
  ratio: number;
  resolution: string;
}

export const ASPECT_FORMATS: Record<AspectRatioId, AspectFormatSpec> = {
  '1.43:1': {
    id: '1.43:1',
    label: 'IMAX 70mm (1.43:1)',
    shortLabel: 'IMAX 1.43',
    ratio: 1.43,
    resolution: '4096×2864',
  },
  '1.90:1': {
    id: '1.90:1',
    label: 'Digital IMAX (1.90:1)',
    shortLabel: 'IMAX 1.90',
    ratio: 1.9,
    resolution: '4096×2160',
  },
  '2.39:1': {
    id: '2.39:1',
    label: 'CinemaScope (2.39:1)',
    shortLabel: '2.39 Scope',
    ratio: 2.39,
    resolution: '4096×1716',
  },
  '1.85:1': {
    id: '1.85:1',
    label: 'Theatrical Flat (1.85:1)',
    shortLabel: '1.85 Flat',
    ratio: 1.85,
    resolution: '3996×2160',
  },
  '16:9': {
    id: '16:9',
    label: '4K UHD (16:9)',
    shortLabel: '16:9 4K',
    ratio: 16 / 9,
    resolution: '3840×2160',
  },
  '4:3': {
    id: '4:3',
    label: 'Classic Academy (4:3)',
    shortLabel: '4:3 A24',
    ratio: 4 / 3,
    resolution: '2880×2160',
  },
  '9:16': {
    id: '9:16',
    label: 'Reels / TikTok (9:16)',
    shortLabel: '9:16 Social',
    ratio: 9 / 16,
    resolution: '1080×1920',
  },
};

export const T_STOP_VALUES = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];

export interface OpticsResult {
  hFovDeg: number;
  vFovDeg: number;
  hyperfocalM: number;
  nearLimitM: number;
  farLimitM: number;
  totalDofM: number;
  bokehScale: number;
  effectiveFocalMm: number;
}

export function calculateOptics(
  sensorId: SensorPresetId,
  focalLengthMm: number,
  tStop: number,
  focusDistanceM: number,
  anamorphic: AnamorphicSqueeze = 1
): OpticsResult {
  const sensor = SENSOR_PRESETS[sensorId] || SENSOR_PRESETS['super-35'];
  const f = Math.max(8, focalLengthMm);
  const N = Math.max(1.0, tStop);
  const c = sensor.cocMm;
  const sMm = Math.max(300, focusDistanceM * 1000);

  const vFovRad = 2 * Math.atan(sensor.heightMm / (2 * f));
  const hFovRad = 2 * Math.atan((sensor.widthMm * anamorphic) / (2 * f));

  const vFovDeg = (vFovRad * 180) / Math.PI;
  const hFovDeg = (hFovRad * 180) / Math.PI;

  const hMm = (f * f) / (N * c) + f;
  const hyperfocalM = hMm / 1000;

  const nearMm = (hMm * sMm) / (hMm + (sMm - f));
  const nearLimitM = Math.max(0.05, nearMm / 1000);

  let farLimitM = Infinity;
  if (sMm < hMm) {
    const farMm = (hMm * sMm) / (hMm - (sMm - f));
    farLimitM = farMm / 1000;
  }

  const totalDofM = Number.isFinite(farLimitM) ? Math.max(0, farLimitM - nearLimitM) : Infinity;

  const sensorFactor = sensor.widthMm / 36;
  const rawBokeh =
    ((f / 50) * (2.8 / N) * sensorFactor * 3.8) / Math.max(0.6, Math.sqrt(focusDistanceM / 3));
  const bokehScale = Math.min(9.5, Math.max(0, rawBokeh));

  return {
    hFovDeg,
    vFovDeg,
    hyperfocalM,
    nearLimitM,
    farLimitM,
    totalDofM,
    bokehScale,
    effectiveFocalMm: f / anamorphic,
  };
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters > 999) return '∞';
  if (meters < 10) return `${meters.toFixed(2)}m`;
  return `${meters.toFixed(1)}m`;
}

export function metersToFeetInches(meters: number): string {
  const totalInches = Math.round(meters * 39.3701);
  const ft = Math.floor(totalInches / 12);
  const inch = totalInches % 12;
  return `${ft}'${inch}"`;
}
