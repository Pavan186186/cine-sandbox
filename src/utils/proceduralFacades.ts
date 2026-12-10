import * as THREE from 'three';

export interface FacadeTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roofColor: string;
}

interface FacadeStyleSpec {
  baseColor: string;
  trimColor: string;
  roofColor: string;
  cols: number;
  rows: number;
  winW: number;
  winH: number;
  brickLines?: boolean;
  glassCurtain?: boolean;
}

const STYLES: FacadeStyleSpec[] = [
  // 0: Arts District Brick Loft
  {
    baseColor: '#5c3d35',
    trimColor: '#3a2722',
    roofColor: '#2c2928',
    cols: 4,
    rows: 4,
    winW: 0.56,
    winH: 0.62,
    brickLines: true,
  },
  // 1: Modern Glass Office
  {
    baseColor: '#2c3845',
    trimColor: '#1a222b',
    roofColor: '#252a30',
    cols: 6,
    rows: 4,
    winW: 0.78,
    winH: 0.72,
    glassCurtain: true,
  },
  // 2: Concrete Industrial Warehouse
  {
    baseColor: '#565a62',
    trimColor: '#3b3f47',
    roofColor: '#32353b',
    cols: 4,
    rows: 3,
    winW: 0.64,
    winH: 0.44,
  },
  // 3: Warm Stucco / Commercial Storefront
  {
    baseColor: '#6f6559',
    trimColor: '#4a433a',
    roofColor: '#36322d',
    cols: 5,
    rows: 4,
    winW: 0.52,
    winH: 0.54,
  },
];

let cachedFacades: FacadeTextureSet[] | null = null;

function createStyleTexture(spec: FacadeStyleSpec, seed: number): FacadeTextureSet {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const ectx = emCanvas.getContext('2d')!;

  // Fill base wall & black emissive background
  ctx.fillStyle = spec.baseColor;
  ctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  // Subtle horizontal architectural floor ledges / brick courses
  if (spec.brickLines) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let y = 0; y < size; y += 8) {
      ctx.fillRect(0, y, size, 1);
    }
  }

  const cellW = size / spec.cols;
  const cellH = size / spec.rows;

  // Floor slab trim bands
  ctx.fillStyle = spec.trimColor;
  for (let r = 0; r < spec.rows; r++) {
    ctx.fillRect(0, r * cellH, size, 6);
  }

  // Deterministic pseudo-random for lit vs unlit windows
  let rng = (seed + 1) * 9301 + 49297;
  const rand = () => {
    rng = (rng * 9301 + 49297) % 233280;
    return rng / 233280;
  };

  for (let r = 0; r < spec.rows; r++) {
    for (let c = 0; c < spec.cols; c++) {
      const w = cellW * spec.winW;
      const h = cellH * spec.winH;
      const x = c * cellW + (cellW - w) / 2;
      const y = r * cellH + (cellH - h) / 2 + 4;

      // Window frame recess
      ctx.fillStyle = '#15181e';
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);

      // Dark reflective glass gradient
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, spec.glassCurtain ? '#25374a' : '#1b2633');
      grad.addColorStop(1, '#0e141c');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Mullion crosshair
      ctx.fillStyle = 'rgba(25, 29, 36, 0.8)';
      ctx.fillRect(x + w / 2 - 1, y, 2, h);
      ctx.fillRect(x, y + h * 0.45, w, 2);

      // Warm interior lit window (~42% lit) for dusk & night realism
      if (rand() < 0.42) {
        const warmColors = ['#ffcf7d', '#ffdca3', '#f5b856', '#cde3ff'];
        const col = warmColors[Math.floor(rand() * warmColors.length)];
        ectx.fillStyle = col;
        ectx.fillRect(x + 2, y + 2, w - 4, h - 4);
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.repeat.set(1 / 12, 1 / 12); // 1 tile = 12m x 12m in world space

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.repeat.set(1 / 12, 1 / 12);

  return { map, emissiveMap, roofColor: spec.roofColor };
}

/**
 * Returns 4 cached procedural architectural facade texture sets (Brick, Glass, Concrete, Stucco).
 */
export function getProceduralFacades(): FacadeTextureSet[] {
  if (cachedFacades) return cachedFacades;
  cachedFacades = STYLES.map((spec, idx) => createStyleTexture(spec, idx));
  return cachedFacades;
}
