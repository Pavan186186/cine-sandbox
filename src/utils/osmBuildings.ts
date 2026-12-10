export interface OsmBuildingFootprint {
  id: number;
  points: [number, number][]; // Local world (x, z) meters relative to map center
  height: number; // Extrusion height in meters
  styleIndex: number; // 0..3 deterministic architectural facade style
  tintColor?: string;
}

export interface OsmPointFeature {
  id: number;
  x: number;
  z: number;
}

export interface OsmStreetScene {
  buildings: OsmBuildingFootprint[];
  trees: OsmPointFeature[];
  streetLamps: OsmPointFeature[];
  trafficSignals: OsmPointFeature[];
  error?: string;
}

interface OverpassNode {
  type: 'node';
  id: number;
  lat: number;
  lon: number;
  tags?: Record<string, string>;
}

interface OverpassWay {
  type: 'way';
  id: number;
  nodes: number[];
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements: (OverpassNode | OverpassWay)[];
}

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const sceneCache = new Map<string, OsmStreetScene>();

function parseBuildingHeight(tags?: Record<string, string>): number {
  if (!tags) return 9.5;

  if (tags.height) {
    const raw = tags.height.trim().toLowerCase();
    const num = parseFloat(raw.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(num) && num > 0) {
      const meters = raw.includes('ft') || raw.includes("'") ? num * 0.3048 : num;
      return Math.max(3.5, Math.min(120, meters));
    }
  }

  if (tags['building:levels']) {
    const levels = parseFloat(tags['building:levels']);
    if (Number.isFinite(levels) && levels > 0) {
      return Math.max(3.5, Math.min(120, levels * 3.6));
    }
  }

  return 9.5;
}

function pickFacadeStyle(id: number, tags?: Record<string, string>): number {
  const mat = (tags?.['building:material'] || tags?.['building'] || '').toLowerCase();
  if (mat.includes('brick')) return 0;
  if (mat.includes('glass') || mat.includes('office')) return 1;
  if (mat.includes('concrete') || mat.includes('industrial') || mat.includes('warehouse')) return 2;
  if (mat.includes('plaster') || mat.includes('stucco') || mat.includes('commercial') || mat.includes('retail')) return 3;
  return Math.abs(id) % 4;
}

async function fetchFromMirrors(query: string): Promise<OverpassResponse | null> {
  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 11000);
      const resp = await fetch(`${endpoint}?data=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      if (resp.ok) {
        return (await resp.json()) as OverpassResponse;
      }
    } catch {
      // try next mirror
    }
  }
  return null;
}

/**
 * Queries free OpenStreetMap Overpass mirrors for buildings, street trees,
 * street lamps, and traffic signals within 150m of (lat, lng).
 */
export async function fetchOsmStreetScene(
  lat: number,
  lng: number,
  forceRefresh = false
): Promise<OsmStreetScene> {
  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (!forceRefresh && sceneCache.has(cacheKey)) {
    return sceneCache.get(cacheKey)!;
  }

  const query = `[out:json][timeout:14];(way["building"](around:150,${lat},${lng});node["natural"="tree"](around:120,${lat},${lng});node["highway"="street_lamp"](around:120,${lat},${lng});node["highway"="traffic_signals"](around:120,${lat},${lng}););out body;>;out skel qt;`;

  const data = await fetchFromMirrors(query);
  if (!data) {
    return (
      sceneCache.get(cacheKey) ?? {
        buildings: [],
        trees: [],
        streetLamps: [],
        trafficSignals: [],
        error: 'Overpass busy — click Sync 3D Buildings to retry',
      }
    );
  }

  const nodeMap = new Map<number, OverpassNode>();
  const metersPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);
  const metersPerDegLat = 110574;

  const trees: OsmPointFeature[] = [];
  const streetLamps: OsmPointFeature[] = [];
  const trafficSignals: OsmPointFeature[] = [];

  for (const el of data.elements || []) {
    if (el.type === 'node') {
      nodeMap.set(el.id, el);
      if (el.tags) {
        const x = (el.lon - lng) * metersPerDegLng;
        const z = -(el.lat - lat) * metersPerDegLat;
        if (el.tags.natural === 'tree') {
          trees.push({ id: el.id, x, z });
        } else if (el.tags.highway === 'street_lamp') {
          streetLamps.push({ id: el.id, x, z });
        } else if (el.tags.highway === 'traffic_signals') {
          trafficSignals.push({ id: el.id, x, z });
        }
      }
    }
  }

  const buildings: OsmBuildingFootprint[] = [];
  for (const el of data.elements || []) {
    if (el.type !== 'way' || !el.nodes || el.nodes.length < 3) continue;
    const pts: [number, number][] = [];
    for (const nid of el.nodes) {
      const node = nodeMap.get(nid);
      if (!node) continue;
      const x = (node.lon - lng) * metersPerDegLng;
      const z = -(node.lat - lat) * metersPerDegLat;
      pts.push([x, z]);
    }
    if (pts.length >= 3) {
      buildings.push({
        id: el.id,
        points: pts,
        height: parseBuildingHeight(el.tags),
        styleIndex: pickFacadeStyle(el.id, el.tags),
        tintColor: el.tags?.['building:colour'],
      });
    }
  }

  const result: OsmStreetScene = {
    buildings,
    trees: trees.slice(0, 80),
    streetLamps: streetLamps.slice(0, 40),
    trafficSignals: trafficSignals.slice(0, 20),
  };

  sceneCache.set(cacheKey, result);
  return result;
}
