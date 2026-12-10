export interface FreeStreetPhoto {
  url: string;
  headingDeg: number;
  distanceM: number;
  lat: number;
  lng: number;
}

interface KartaViewPhotoItem {
  id: string;
  lat: string;
  lng: string;
  heading?: string;
  lth_name?: string;
  fileurlLTh?: string;
  fileurlProc?: string;
}

/**
 * Queries the 100% free, zero-API-key KartaView (OpenStreetCam) public API
 * for the nearest real street-level photo matching (lat, lng) and camera compass heading.
 */
export async function fetchFreeStreetPhoto(
  lat: number,
  lng: number,
  cameraHeadingDeg: number
): Promise<FreeStreetPhoto | null> {
  try {
    const url = `https://api.openstreetcam.org/2.0/photo/?lat=${lat.toFixed(6)}&lng=${lng.toFixed(
      6
    )}&radius=120&ipp=12`;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timeout);
    if (!resp.ok) return null;

    const json = await resp.json();
    const items: KartaViewPhotoItem[] = json?.result?.data ?? [];
    if (!Array.isArray(items) || items.length === 0) return null;

    // Score by proximity + heading alignment with our cinema camera
    let best: FreeStreetPhoto | null = null;
    let bestScore = Infinity;

    for (const item of items) {
      const imgUrl = item.fileurlProc || item.fileurlLTh;
      if (!imgUrl) continue;
      const pLat = parseFloat(item.lat);
      const pLng = parseFloat(item.lng);
      const pHead = parseFloat(item.heading || '0') || 0;
      const dLat = (pLat - lat) * 110574;
      const dLng = (pLng - lng) * 111320 * Math.cos((lat * Math.PI) / 180);
      const distM = Math.hypot(dLat, dLng);

      let headDiff = Math.abs(((pHead - cameraHeadingDeg + 540) % 360) - 180);
      if (Number.isNaN(headDiff)) headDiff = 90;

      const score = distM + headDiff * 0.6;
      if (score < bestScore) {
        bestScore = score;
        best = {
          url: imgUrl,
          headingDeg: pHead,
          distanceM: distM,
          lat: pLat,
          lng: pLng,
        };
      }
    }

    return best;
  } catch {
    return null;
  }
}
