import {
  AspectRatioId,
  CameraSceneObject,
  FilmLutId,
  LightSceneObject,
  SceneObject,
  ViewfinderSettings,
} from '../types/scene';
import { ASPECT_FORMATS, calculateOptics, formatDistance, SENSOR_PRESETS } from './optics';
import { kelvinToHex } from './color';

export function getLutCanvasFilter(lut: FilmLutId): string {
  switch (lut) {
    case 'noir':
      return 'grayscale(100%) contrast(1.38) brightness(0.95)';
    case 'teal-orange':
      return 'contrast(1.18) saturate(1.28) hue-rotate(-8deg) sepia(0.14)';
    case 'warm-film':
      return 'sepia(0.28) contrast(1.08) saturate(1.15) brightness(1.02)';
    default:
      return 'none';
  }
}

export function drawAspectMattes(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  aspectRatio: AspectRatioId
) {
  const fmt = ASPECT_FORMATS[aspectRatio] || ASPECT_FORMATS['16:9'];
  const currentRatio = width / height;
  ctx.fillStyle = '#000000';

  if (fmt.ratio > currentRatio) {
    const barH = Math.round(((1 - currentRatio / fmt.ratio) / 2) * height);
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  } else if (fmt.ratio < currentRatio) {
    const barW = Math.round(((1 - fmt.ratio / currentRatio) / 2) * width);
    ctx.fillRect(0, 0, barW, height);
    ctx.fillRect(width - barW, 0, barW, height);
  }
}

function triggerDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Exports a high-res Storyboard PNG snapshot of the Director's Viewfinder canvas,
 * stamped with a clean bottom slate bar (Shot Name, Lens, T-Stop, Sensor, Focus Distance).
 */
export function exportStoryboardPng(
  viewfinderCanvas: HTMLCanvasElement | null,
  camera: CameraSceneObject | null,
  shotName: string,
  viewfinder?: ViewfinderSettings
): boolean {
  if (!viewfinderCanvas) return false;

  const width = Math.max(1280, viewfinderCanvas.width || 1280);
  const frameHeight = Math.round((width * (viewfinderCanvas.height || 720)) / (viewfinderCanvas.width || 1280));
  const barHeight = 76;

  const out = document.createElement('canvas');
  out.width = width;
  out.height = frameHeight + barHeight;
  const ctx = out.getContext('2d');
  if (!ctx) return false;

  // Draw viewfinder image with active LUT baked in
  ctx.fillStyle = '#090a0d';
  ctx.fillRect(0, 0, out.width, out.height);
  if (viewfinder && !viewfinder.falseColor) {
    ctx.filter = getLutCanvasFilter(viewfinder.lut);
  }
  ctx.drawImage(viewfinderCanvas, 0, 0, width, frameHeight);
  ctx.filter = 'none';

  // Bake Aspect Ratio Mattes directly onto the exported storyboard frame
  if (viewfinder?.showMattes) {
    drawAspectMattes(ctx, width, frameHeight, viewfinder.aspectRatio);
  }

  // Draw bottom slate bar
  ctx.fillStyle = '#111318';
  ctx.fillRect(0, frameHeight, width, barHeight);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, frameHeight);
  ctx.lineTo(width, frameHeight);
  ctx.stroke();

  const sensor = camera ? SENSOR_PRESETS[camera.sensor] : null;
  const optics = camera
    ? calculateOptics(camera.sensor, camera.focalLength, camera.tStop, camera.focusDistance, camera.anamorphic)
    : null;

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`CINESANDBOX  |  ${shotName || 'UNTITLED SHOT'}`, 24, frameHeight + 30);

  ctx.fillStyle = '#e4e4e7';
  ctx.font = '15px ui-monospace, SFMono-Regular, Menlo, monospace';
  const metaLine = camera && sensor && optics
    ? `CAM: ${camera.name} (${sensor.cameraBody})   •   LENS: ${camera.focalLength}mm${camera.anamorphic > 1 ? ` ${camera.anamorphic}x` : ''}   •   T/${camera.tStop}   •   FOCUS: ${formatDistance(camera.focusDistance)} (DOF ${formatDistance(optics.nearLimitM)}–${formatDistance(optics.farLimitM)})`
    : 'NO ACTIVE CAMERA';
  ctx.fillText(metaLine, 24, frameHeight + 58);

  const safeName = (shotName || 'storyboard').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(out.toDataURL('image/png'), `${safeName}-storyboard.png`);
  return true;
}

/**
 * Renders a crisp printable Overhead Lighting Plot PNG from the current scene state
 * with a clean title block and legend of all cameras, lights, and actors.
 */
export function exportLightingPlotPng(
  objects: SceneObject[],
  shotName: string
): void {
  const width = 1600;
  const height = 1100;
  const legendWidth = 340;
  const mapWidth = width - legendWidth;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Light printable drafting background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // Map area
  const centerX = mapWidth / 2;
  const centerY = height / 2;
  const ppm = 42; // pixels per meter

  const toCanvas = (x: number, z: number): [number, number] => [
    centerX + x * ppm,
    centerY + z * ppm,
  ];

  // Grid
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  for (let m = -16; m <= 16; m++) {
    const [gx] = toCanvas(m, 0);
    const [, gy] = toCanvas(0, m);
    if (gx >= 0 && gx <= mapWidth) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
      ctx.stroke();
    }
    if (gy >= 0 && gy <= height) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(mapWidth, gy);
      ctx.stroke();
    }
  }

  // Origin crosshair
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(centerX, 0);
  ctx.lineTo(centerX, height);
  ctx.moveTo(0, centerY);
  ctx.lineTo(mapWidth, centerY);
  ctx.stroke();

  // Draw Set pieces first
  for (const obj of objects) {
    if (!obj.visible || obj.category !== 'set') continue;
    const [cx, cy] = toCanvas(obj.position[0], obj.position[2]);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-obj.rotation[1]);

    if (obj.subType === 'floor' || obj.subType === 'ceiling') {
      const w = 4 * obj.scale[0] * ppm;
      const d = 4 * obj.scale[2] * ppm;
      ctx.fillStyle = obj.subType === 'floor' ? 'rgba(203, 213, 225, 0.35)' : 'rgba(148, 163, 184, 0.12)';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.strokeRect(-w / 2, -d / 2, w, d);
    } else if (obj.subType === 'stairs') {
      const w = 1.6 * obj.scale[0] * ppm;
      const d = 2.8 * obj.scale[2] * ppm;
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#475569';
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.strokeRect(-w / 2, -d / 2, w, d);
    } else {
      // Wall types
      const w = 4 * obj.scale[0] * ppm;
      const thickness = 0.24 * ppm;
      ctx.fillStyle = obj.wildWall ? 'rgba(245, 158, 11, 0.25)' : '#334155';
      ctx.strokeStyle = obj.wildWall ? '#d97706' : '#0f172a';
      ctx.lineWidth = 2;
      if (obj.wildWall) ctx.setLineDash([6, 4]);
      ctx.fillRect(-w / 2, -thickness / 2, w, thickness);
      ctx.strokeRect(-w / 2, -thickness / 2, w, thickness);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // Draw Props & Grip & Marks
  for (const obj of objects) {
    if (!obj.visible) continue;
    const [cx, cy] = toCanvas(obj.position[0], obj.position[2]);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-obj.rotation[1]);

    if (obj.category === 'prop') {
      ctx.fillStyle = '#94a3b8';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      const w = (obj.subType === 'car' ? 1.9 : obj.subType === 'sofa' ? 2.1 : 1.2) * obj.scale[0] * ppm;
      const d = (obj.subType === 'car' ? 4.2 : 1.0) * obj.scale[2] * ppm;
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.strokeRect(-w / 2, -d / 2, w, d);
    } else if (obj.category === 'grip') {
      ctx.strokeStyle = obj.subType === 'neg-fill' ? '#0f172a' : '#0284c7';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-0.7 * ppm, 0);
      ctx.lineTo(0.7 * ppm, 0);
      ctx.stroke();
    } else if (obj.category === 'mark') {
      const col = obj.markColor === 'red' ? '#ef4444' : obj.markColor === 'blue' ? '#3b82f6' : '#eab308';
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(8, 0);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw Cameras with FOV + DOF band
  const cameras = objects.filter((o): o is CameraSceneObject => o.category === 'camera' && o.visible);
  for (const cam of cameras) {
    const [cx, cy] = toCanvas(cam.position[0], cam.position[2]);
    const optics = calculateOptics(cam.sensor, cam.focalLength, cam.tStop, cam.focusDistance, cam.anamorphic);
    const halfRad = ((optics.hFovDeg / 2) * Math.PI) / 180;
    const maxRange = 10 * ppm;
    const nearR = Math.min(maxRange, optics.nearLimitM * ppm);
    const farR = Math.min(maxRange, Number.isFinite(optics.farLimitM) ? optics.farLimitM * ppm : maxRange);

    ctx.save();
    ctx.translate(cx, cy);
    // Camera faces -Z in Three.js when rotation.y = 0
    ctx.rotate(-cam.rotation[1]);

    // FOV cone
    ctx.fillStyle = 'rgba(59, 130, 246, 0.12)';
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-Math.sin(halfRad) * maxRange, -Math.cos(halfRad) * maxRange);
    ctx.lineTo(Math.sin(halfRad) * maxRange, -Math.cos(halfRad) * maxRange);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // DOF band (green)
    ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
    ctx.beginPath();
    ctx.moveTo(-Math.sin(halfRad) * nearR, -Math.cos(halfRad) * nearR);
    ctx.lineTo(-Math.sin(halfRad) * farR, -Math.cos(halfRad) * farR);
    ctx.lineTo(Math.sin(halfRad) * farR, -Math.cos(halfRad) * farR);
    ctx.lineTo(Math.sin(halfRad) * nearR, -Math.cos(halfRad) * nearR);
    ctx.closePath();
    ctx.fill();

    // Camera icon
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(-10, -8, 20, 16);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(cam.name, 14, 4);
    ctx.restore();
  }

  // Draw Lights
  const lights = objects.filter((o): o is LightSceneObject => o.category === 'light' && o.visible);
  for (const light of lights) {
    const [cx, cy] = toCanvas(light.position[0], light.position[2]);
    const color = light.useRgbOverride ? light.rgbColor : kelvinToHex(light.kelvin, light.tint);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = '12px sans-serif';
    ctx.fillText(`${light.name} (${light.kelvin}K)`, 14, 4);
    ctx.restore();
  }

  // Draw Actors
  const actors = objects.filter((o) => o.category === 'actor' && o.visible);
  for (const actor of actors) {
    const [cx, cy] = toCanvas(actor.position[0], actor.position[2]);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#10b981';
    ctx.strokeStyle = '#065f46';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(actor.name, 14, 4);
    ctx.restore();
  }

  // Right Legend Panel
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mapWidth, 0, legendWidth, height);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mapWidth, 0);
  ctx.lineTo(mapWidth, height);
  ctx.stroke();

  let ly = 44;
  const lx = mapWidth + 24;

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('OVERHEAD LIGHTING PLOT', lx, ly);
  ly += 28;
  ctx.fillStyle = '#64748b';
  ctx.font = '14px monospace';
  ctx.fillText(`SHOT: ${shotName || 'Untitled'}`, lx, ly);
  ly += 18;
  ctx.fillText(`SCALE: 1 Grid Square = 1.0m`, lx, ly);
  ly += 34;

  const drawSection = (title: string, items: string[], badgeColor: string) => {
    ctx.fillStyle = badgeColor;
    ctx.fillRect(lx, ly - 12, 10, 10);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(title, lx + 18, ly - 2);
    ly += 20;
    ctx.font = '12px monospace';
    ctx.fillStyle = '#334155';
    if (items.length === 0) {
      ctx.fillText('None', lx + 18, ly);
      ly += 18;
    } else {
      for (const item of items) {
        ctx.fillText(item, lx + 18, ly);
        ly += 18;
      }
    }
    ly += 14;
  };

  drawSection(
    `CAMERAS (${cameras.length})`,
    cameras.map((c) => `${c.name}: ${c.focalLength}mm T/${c.tStop} (${SENSOR_PRESETS[c.sensor].shortName})`),
    '#1d4ed8'
  );
  drawSection(
    `LIGHTING (${lights.length})`,
    lights.map((l) => `${l.name}: ${l.subType} ${l.intensity}% ${l.useRgbOverride ? l.rgbColor : `${l.kelvin}K`}`),
    '#f59e0b'
  );
  drawSection(
    `ACTORS (${actors.length})`,
    actors.map((a) => `${a.name}: (${a.position[0].toFixed(1)}, ${a.position[2].toFixed(1)})`),
    '#10b981'
  );

  const safeName = (shotName || 'lighting-plot').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(canvas.toDataURL('image/png'), `${safeName}-lighting-plot.png`);
}
