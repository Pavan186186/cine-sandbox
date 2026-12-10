import * as THREE from 'three';

export interface StitchedSatelliteGround {
  texture: THREE.CanvasTexture;
  widthMeters: number;
  depthMeters: number;
  offsetX: number;
  offsetZ: number;
}

const EARTH_CIRCUMFERENCE_M = 40075016.68557849;
const TILE_SIZE = 256;
const GRID_RADIUS = 2; // 5x5 grid (~315m x 315m at zoom 19)
const GRID_SPAN = GRID_RADIUS * 2 + 1;

const tileImageCache = new Map<string, HTMLImageElement>();

function latLngToTileFraction(lat: number, lng: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const latRad = (lat * Math.PI) / 180;
  const xFrac = ((lng + 180) / 360) * n;
  const yFrac =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { xFrac, yFrac };
}

function loadTileImage(url: string): Promise<HTMLImageElement | null> {
  const cached = tileImageCache.get(url);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      tileImageCache.set(url, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Fetches the 5x5 grid of Esri World Imagery tiles surrounding (lat, lng) at zoom 19,
 * caches individual tiles in memory, stitches them onto a 1280x1280 offscreen canvas,
 * and returns a THREE.CanvasTexture aligned 1:1 to world (0, 0).
 */
export async function fetchStitchedSatelliteGround(
  lat: number,
  lng: number,
  zoom = 19
): Promise<StitchedSatelliteGround> {
  const { xFrac, yFrac } = latLngToTileFraction(lat, lng, zoom);
  const centerTx = Math.floor(xFrac);
  const centerTy = Math.floor(yFrac);
  const subX = xFrac - centerTx;
  const subY = yFrac - centerTy;

  const latRad = (lat * Math.PI) / 180;
  const tileMeters = (EARTH_CIRCUMFERENCE_M * Math.cos(latRad)) / Math.pow(2, zoom);

  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE * GRID_SPAN;
  canvas.height = TILE_SIZE * GRID_SPAN;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#1f2228';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const tasks: Promise<void>[] = [];
    for (let dy = -GRID_RADIUS; dy <= GRID_RADIUS; dy++) {
      for (let dx = -GRID_RADIUS; dx <= GRID_RADIUS; dx++) {
        const tx = centerTx + dx;
        const ty = centerTy + dy;
        const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
        tasks.push(
          loadTileImage(url).then((img) => {
            if (img) {
              ctx.drawImage(
                img,
                (dx + GRID_RADIUS) * TILE_SIZE,
                (dy + GRID_RADIUS) * TILE_SIZE,
                TILE_SIZE,
                TILE_SIZE
              );
            }
          })
        );
      }
    }
    await Promise.all(tasks);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  return {
    texture,
    widthMeters: tileMeters * GRID_SPAN,
    depthMeters: tileMeters * GRID_SPAN,
    offsetX: (0.5 - subX) * tileMeters,
    offsetZ: (0.5 - subY) * tileMeters,
  };
}
