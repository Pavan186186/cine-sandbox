import { AnamorphicSqueeze, SensorPresetId } from '../types/scene';

export interface SensorSpec {
  id: SensorPresetId;
  name: string;
  shortName: string;
  widthMm: number;
  heightMm: number;
  cocMm: number; // Circle of Confusion (diagonal / 1500)
}

export const SENSOR_PRESETS: Record<SensorPresetId, SensorSpec> = {
  'full-frame': {
    id: 'full-frame',
    name: 'Full Frame (36×24mm)',
    shortName: 'FF 36×24',
    widthMm: 36,
    heightMm: 24,
    cocMm: Math.hypot(36, 24) / 1500, // ~0.0288mm
  },
  'super-35': {
    id: 'super-35',
    name: 'Super 35 (24.89×18.66mm)',
    shortName: 'S35',
    widthMm: 24.89,
    heightMm: 18.66,
    cocMm: Math.hypot(24.89, 18.66) / 1500, // ~0.0207mm
  },
  'arri-65': {
    id: 'arri-65',
    name: 'ARRI 65 / IMAX (54.12×25.58mm)',
    shortName: 'ARRI 65',
    widthMm: 54.12,
    heightMm: 25.58,
    cocMm: Math.hypot(54.12, 25.58) / 1500, // ~0.0399mm
  },
  '16mm': {
    id: '16mm',
    name: '16mm Film (10.26×7.49mm)',
    shortName: '16mm',
    widthMm: 10.26,
    heightMm: 7.49,
    cocMm: Math.hypot(10.26, 7.49) / 1500, // ~0.0085mm
  },
  smartphone: {
    id: 'smartphone',
    name: 'Smartphone (6.17×4.55mm)',
    shortName: 'Phone 1/2.3"',
    widthMm: 6.17,
    heightMm: 4.55,
    cocMm: Math.hypot(6.17, 4.55) / 1500, // ~0.0051mm
  },
};

export const T_STOP_VALUES = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];

export interface OpticsResult {
  hFovDeg: number;
  vFovDeg: number;
  hyperfocalM: number;
  nearLimitM: number;
  farLimitM: number; // Infinity when focusDistance >= hyperfocal
  totalDofM: number; // Infinity when farLimitM === Infinity
  bokehScale: number; // Calibrated for @react-three/postprocessing DepthOfField
  effectiveFocalMm: number;
}

/**
 * Calculates real-world cinema camera optics:
 * - Vertical & Horizontal FOV (incorporating anamorphic desqueeze)
 * - Hyperfocal distance H = f^2 / (N * c) + f
 * - Near focus limit Dn = (H * s) / (H + (s - f))
 * - Far focus limit Df = (H * s) / (H - (s - f)) (Infinity if s >= H)
 */
export function calculateOptics(
  sensorId: SensorPresetId,
  focalLengthMm: number,
  tStop: number,
  focusDistanceM: number,
  anamorphic: AnamorphicSqueeze = 1
): OpticsResult {
  const sensor = SENSOR_PRESETS[sensorId] || SENSOR_PRESETS['super-35'];
  const f = Math.max(8, focalLengthMm); // mm
  const N = Math.max(1.0, tStop);
  const c = sensor.cocMm; // mm
  const sMm = Math.max(300, focusDistanceM * 1000); // mm

  // Vertical FOV in degrees
  const vFovRad = 2 * Math.atan(sensor.heightMm / (2 * f));
  // Horizontal FOV accounts for anamorphic squeeze factor (wider horizontal capture)
  const hFovRad = 2 * Math.atan((sensor.widthMm * anamorphic) / (2 * f));

  const vFovDeg = (vFovRad * 180) / Math.PI;
  const hFovDeg = (hFovRad * 180) / Math.PI;

  // Hyperfocal distance in mm
  const hMm = (f * f) / (N * c) + f;
  const hyperfocalM = hMm / 1000;

  // Near focus limit in mm
  const nearMm = (hMm * sMm) / (hMm + (sMm - f));
  const nearLimitM = Math.max(0.05, nearMm / 1000);

  // Far focus limit in mm
  let farLimitM = Infinity;
  if (sMm < hMm) {
    const farMm = (hMm * sMm) / (hMm - (sMm - f));
    farLimitM = farMm / 1000;
  }

  const totalDofM = Number.isFinite(farLimitM) ? Math.max(0, farLimitM - nearLimitM) : Infinity;

  // Calibrated bokeh scale for real-time DepthOfField post-processing
  // Wider aperture (lower T-stop) + longer focal length + larger sensor => stronger bokeh
  const sensorFactor = sensor.widthMm / 36;
  const rawBokeh = ((f / 50) * (2.8 / N) * sensorFactor * 3.8) / Math.max(0.6, Math.sqrt(focusDistanceM / 3));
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
