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

function latLngToTileFraction(lat: number, lng: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const latRad = (lat * Math.PI) / 180;
  const xFrac = ((lng + 180) / 360) * n;
  const yFrac =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { xFrac, yFrac };
}

function loadTileImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Fetches the 3x3 grid of Esri World Imagery tiles surrounding (lat, lng) at zoom 19,
 * stitches them onto a 768x768 offscreen canvas, and returns a THREE.CanvasTexture
 * with exact real-world meter dimensions and center offset so (lat, lng) sits at (0, 0).
 */
export async function fetchStitchedSatelliteGround(
  lat: number,
  lng: number,
  zoom = 19
): Promise<StitchedSatelliteGround> {
  const { xFrac, yFrac } = latLngToTileFraction(lat, lng, zoom);
  const centerTx = Math.floor(xFrac);
  const centerTy = Math.floor(yFrac);
  const subX = xFrac - centerTx; // 0..1 within center tile
  const subY = yFrac - centerTy; // 0..1 within center tile

  const latRad = (lat * Math.PI) / 180;
  const tileMeters = (EARTH_CIRCUMFERENCE_M * Math.cos(latRad)) / Math.pow(2, zoom);

  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE * 3;
  canvas.height = TILE_SIZE * 3;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#1f2228';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const tasks: Promise<void>[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = centerTx + dx;
        const ty = centerTy + dy;
        const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
        tasks.push(
          loadTileImage(url).then((img) => {
            if (img) {
              ctx.drawImage(img, (dx + 1) * TILE_SIZE, (dy + 1) * TILE_SIZE, TILE_SIZE, TILE_SIZE);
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
    widthMeters: tileMeters * 3,
    depthMeters: tileMeters * 3,
    // Align exact (lat, lng) to world (0, 0) where +X is East and +Z is South
    offsetX: (0.5 - subX) * tileMeters,
    offsetZ: (0.5 - subY) * tileMeters,
  };
}
