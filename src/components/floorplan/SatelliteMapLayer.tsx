import React, { useEffect, useImperativeHandle, useRef } from 'react';
import L from 'leaflet';

export interface SatelliteViewSync {
  pixelsPerMeter: number;
  panX: number;
  panY: number;
  centerLat: number;
  centerLng: number;
  zoom: number;
}

export interface SatelliteMapHandle {
  panBy: (dx: number, dy: number) => void;
  zoomBy: (delta: number) => void;
  resetToOrigin: () => void;
}

interface SatelliteMapLayerProps {
  lat: number;
  lng: number;
  zoom: number;
  onViewSync: (sync: SatelliteViewSync) => void;
}

export const SatelliteMapLayer = React.forwardRef<SatelliteMapHandle, SatelliteMapLayerProps>(
  ({ lat, lng, zoom, onViewSync }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<L.Map | null>(null);
    const originRef = useRef<L.LatLng>(L.latLng(lat, lng));
    const onViewSyncRef = useRef(onViewSync);
    onViewSyncRef.current = onViewSync;

    const emitSync = () => {
      const map = mapRef.current;
      if (!map) return;
      const center = map.getCenter();
      const z = map.getZoom();
      const metersPerPixel =
        (156543.03392 * Math.cos((center.lat * Math.PI) / 180)) / Math.pow(2, z);
      const pixelsPerMeter = 1 / Math.max(0.0001, metersPerPixel);
      const originPt = map.latLngToContainerPoint(originRef.current);
      const size = map.getSize();
      onViewSyncRef.current({
        pixelsPerMeter,
        panX: originPt.x - size.x / 2,
        panY: originPt.y - size.y / 2,
        centerLat: center.lat,
        centerLng: center.lng,
        zoom: z,
      });
    };

    useImperativeHandle(ref, () => ({
      panBy: (dx, dy) => {
        mapRef.current?.panBy([-dx, -dy], { animate: false });
      },
      zoomBy: (delta) => {
        const map = mapRef.current;
        if (!map) return;
        const next = Math.max(15, Math.min(20, map.getZoom() + delta));
        map.setZoom(next, { animate: false });
      },
      resetToOrigin: () => {
        mapRef.current?.setView(originRef.current, 19, { animate: true });
      },
    }));

    // Initialize Leaflet map at street-level zoom 19
    useEffect(() => {
      if (!containerRef.current || mapRef.current) return;

      const initialZoom = 19;
      const map = L.map(containerRef.current, {
        center: [lat, lng],
        zoom: initialZoom,
        minZoom: 15,
        maxZoom: 20,
        zoomSnap: 0.25,
        zoomControl: false,
        attributionControl: true,
        dragging: false, // Driven directly by SVG overlay pan handlers for seamless drag-and-drop
        scrollWheelZoom: false,
        doubleClickZoom: false,
      });

      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 20,
          maxNativeZoom: 19,
          attribution: 'Esri World Imagery',
        }
      ).addTo(map);

      map.on('move moveend zoom zoomend resize viewreset', emitSync);
      mapRef.current = map;

      // Initial sync after layout settles
      window.setTimeout(() => {
        map.invalidateSize();
        map.setView([lat, lng], initialZoom, { animate: false });
        emitSync();
      }, 60);

      return () => {
        map.off('move moveend zoom zoomend resize viewreset', emitSync);
        map.remove();
        mapRef.current = null;
      };
    }, []);

    // Fly to new coordinates at street-level zoom 19 when location search changes lat/lng
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      const target = L.latLng(lat, lng);
      if (originRef.current.distanceTo(target) > 1) {
        originRef.current = target;
        map.flyTo(target, 19, { duration: 1.1 });
      }
    }, [lat, lng, zoom]);

    return (
      <div
        ref={containerRef}
        className="satellite-map-container absolute inset-0 z-0 pointer-events-none"
      />
    );
  }
);

SatelliteMapLayer.displayName = 'SatelliteMapLayer';
