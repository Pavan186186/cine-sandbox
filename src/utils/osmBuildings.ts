export interface OsmBuildingFootprint {
  id: number;
  points: [number, number][]; // Local world (x, z) meters relative to map center
  height: number; // Extrusion height in meters
}

interface OverpassNode {
  type: 'node';
  id: number;
  lat: number;
  lon: number;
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

const buildingCache = new Map<string, OsmBuildingFootprint[]>();

function parseBuildingHeight(tags?: Record<string, string>): number {
  if (!tags) return 9;

  if (tags.height) {
    const raw = tags.height.trim().toLowerCase();
    const num = parseFloat(raw.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(num) && num > 0) {
      const meters = raw.includes('ft') || raw.includes("'") ? num * 0.3048 : num;
      return Math.max(3, Math.min(120, meters));
    }
  }

  if (tags['building:levels']) {
    const levels = parseFloat(tags['building:levels']);
    if (Number.isFinite(levels) && levels > 0) {
      return Math.max(3, Math.min(120, levels * 3.5));
    }
  }

  return 9;
}

/**
 * Queries the free OpenStreetMap Overpass API for buildings within 150m of (lat, lng)
 * and converts each polygon into local (x, z) meters relative to the map center.
 */
export async function fetchOsmBuildings(
  lat: number,
  lng: number,
  forceRefresh = false
): Promise<{ buildings: OsmBuildingFootprint[]; error?: string }> {
  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (!forceRefresh && buildingCache.has(cacheKey)) {
    return { buildings: buildingCache.get(cacheKey)! };
  }

  const query = `[out:json][timeout:15];(way["building"](around:150,${lat},${lng}););out body;>;out skel qt;`;
  const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;

  try {
    const resp = await fetch(url);
    if (!resp.ok) {
      return {
        buildings: buildingCache.get(cacheKey) ?? [],
        error: resp.status === 429 ? 'Overpass rate-limited — try again shortly' : `HTTP ${resp.status}`,
      };
    }

    const data = (await resp.json()) as OverpassResponse;
    const nodeMap = new Map<number, { lat: number; lon: number }>();

    for (const el of data.elements || []) {
      if (el.type === 'node') {
        nodeMap.set(el.id, { lat: el.lat, lon: el.lon });
      }
    }

    const metersPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);
    const metersPerDegLat = 110574;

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
        });
      }
    }

    buildingCache.set(cacheKey, buildings);
    return { buildings };
  } catch {
    return {
      buildings: buildingCache.get(cacheKey) ?? [],
      error: 'Overpass unavailable',
    };
  }
}
