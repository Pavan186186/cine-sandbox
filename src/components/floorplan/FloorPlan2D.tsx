import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Minus, Crosshair, AlertTriangle, Magnet, Sun, Ruler } from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import {
  calculateOptics,
  formatDistance,
  metersToFeetInches,
  SENSOR_PRESETS,
} from '../../utils/optics';
import { getSunEnvironment, kelvinToHex } from '../../utils/color';
import { sampleSplinePoints } from '../../utils/spline';
import { evaluate180Rule } from '../../utils/smartChecks';
import { computeLightPolygon2D, extractOccluderSegments } from '../../utils/raycast2d';
import {
  SatelliteMapHandle,
  SatelliteMapLayer,
  SatelliteViewSync,
} from './SatelliteMapLayer';
import { CameraSceneObject, LightSceneObject, SceneObject, Vec3 } from '../../types/scene';

type DragState =
  | null
  | { type: 'object'; id: string; offsetX: number; offsetZ: number }
  | { type: 'aim'; id: string; forwardSign: 1 | -1 }
  | { type: 'fov'; id: string }
  | { type: 'focus'; id: string }
  | { type: 'waypoint'; objectId: string; index: number }
  | { type: 'pan'; lastX: number; lastY: number };

export const FloorPlan2D: React.FC = () => {
  const objects = useSceneStore((s) => s.objects);
  const selectedId = useSceneStore((s) => s.selectedId);
  const activeCameraId = useSceneStore((s) => s.activeCameraId);
  const previousCameraId = useSceneStore((s) => s.previousCameraId);
  const environment = useSceneStore((s) => s.environment);
  const osmBuildingPolygons = useSceneStore((s) => s.osmBuildingPolygons);
  const ui = useSceneStore((s) => s.ui);

  const selectObject = useSceneStore((s) => s.selectObject);
  const spawnObject = useSceneStore((s) => s.spawnObject);
  const updateObject = useSceneStore((s) => s.updateObject);
  const removeObject = useSceneStore((s) => s.removeObject);
  const duplicateObject = useSceneStore((s) => s.duplicateObject);
  const toggleGridSnap = useSceneStore((s) => s.toggleGridSnap);
  const addWaypoint = useSceneStore((s) => s.addWaypoint);
  const updateWaypoint = useSceneStore((s) => s.updateWaypoint);
  const updateUI = useSceneStore((s) => s.updateUI);
  const pushHistory = useSceneStore((s) => s.pushHistory);
  const undo = useSceneStore((s) => s.undo);
  const redo = useSceneStore((s) => s.redo);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const satMapRef = useRef<SatelliteMapHandle | null>(null);

  // Studio pan/zoom state
  const [studioZoom, setStudioZoom] = useState(48); // pixels per meter
  const [studioPan, setStudioPan] = useState({ x: 0, y: 0 });

  // Satellite synced pan/zoom state (1:1 real-world meters-per-pixel)
  const [satSync, setSatSync] = useState<SatelliteViewSync>({
    pixelsPerMeter: 4.2,
    panX: 0,
    panY: 0,
    centerLat: ui.location.lat,
    centerLng: ui.location.lng,
    zoom: ui.location.zoom,
  });

  const isSatellite = ui.mapMode === 'satellite';
  const zoom = isSatellite ? satSync.pixelsPerMeter : studioZoom;
  const pan = isSatellite ? { x: satSync.panX, y: satSync.panY } : studioPan;

  const [spaceHeld, setSpaceHeld] = useState(false);
  const [dragState, setDragState] = useState<DragState>(null);
  const [ghostWorld, setGhostWorld] = useState<{ x: number; z: number } | null>(null);
  const [measureLine, setMeasureLine] = useState<{
    x1: number;
    z1: number;
    x2: number;
    z2: number;
  } | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const touchRef = useRef<{ dist: number; cx: number; cy: number } | null>(null);

  const handleSatSync = useCallback((sync: SatelliteViewSync) => {
    setSatSync(sync);
  }, []);

  // Keyboard shortcuts: Space (pan), G (snap), Del/Backspace (remove), Esc (cancel placement/deselect)
  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return (
        !!el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable)
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (selectedId) {
          e.preventDefault();
          duplicateObject(selectedId);
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setSpaceHeld(true);
      } else if (e.key.toLowerCase() === 'g') {
        toggleGridSnap();
      } else if (e.key.toLowerCase() === 'm') {
        updateUI({ measureMode: !ui.measureMode, placementTool: null });
      } else if (e.key === 'Escape') {
        if (ui.measureMode) {
          updateUI({ measureMode: false });
          setMeasureLine(null);
        } else if (ui.placementTool) updateUI({ placementTool: null });
        else if (ui.pathEditObjectId) updateUI({ pathEditObjectId: null });
        else selectObject(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedId) {
          e.preventDefault();
          removeObject(selectedId);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceHeld(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    selectedId,
    ui.placementTool,
    ui.pathEditObjectId,
    ui.measureMode,
    removeObject,
    selectObject,
    toggleGridSnap,
    updateUI,
    undo,
    redo,
  ]);

  const rule180 = useMemo(
    () => evaluate180Rule(objects, activeCameraId, previousCameraId),
    [objects, activeCameraId, previousCameraId]
  );

  const sunEnv = useMemo(
    () =>
      isSatellite
        ? getSunEnvironment(environment.timeOfDay, satSync.centerLat, satSync.centerLng)
        : getSunEnvironment(environment.timeOfDay),
    [isSatellite, environment.timeOfDay, satSync.centerLat, satSync.centerLng]
  );

  const occluderSegments = useMemo(
    () => extractOccluderSegments(objects, isSatellite ? osmBuildingPolygons : undefined),
    [objects, isSatellite, osmBuildingPolygons]
  );
  const lightPolygons = useMemo(() => {
    const lights = objects.filter((o): o is LightSceneObject => o.category === 'light' && o.visible);
    return lights.map((light) => ({
      light,
      color: light.useRgbOverride ? light.rgbColor : kelvinToHex(light.kelvin, light.tint),
      points: computeLightPolygon2D(light, occluderSegments),
    }));
  }, [objects, occluderSegments]);

  const clientToWorld = (clientX: number, clientY: number): { x: number; z: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, z: 0 };
    const rect = svg.getBoundingClientRect();
    const cx = rect.width / 2 + pan.x;
    const cy = rect.height / 2 + pan.y;
    return {
      x: (clientX - rect.left - cx) / zoom,
      z: (clientY - rect.top - cy) / zoom,
    };
  };

  const snapVal = (v: number) =>
    ui.gridSnap ? Math.round(v / ui.gridSize) * ui.gridSize : Number(v.toFixed(2));

  const beginPan = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({
      type: 'pan',
      lastX: e.clientX,
      lastY: e.clientY,
    });
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    // Right-click cancels placement mode if active, otherwise pans
    if (e.button === 2) {
      e.preventDefault();
      if (ui.placementTool) {
        updateUI({ placementTool: null });
        return;
      }
      beginPan(e);
      return;
    }

    if (e.button === 1 || (e.button === 0 && spaceHeld)) {
      e.preventDefault();
      beginPan(e);
      return;
    }

    // Tape Measure Tool drag start
    if (ui.measureMode && e.button === 0) {
      const world = clientToWorld(e.clientX, e.clientY);
      e.currentTarget.setPointerCapture(e.pointerId);
      setMeasureLine({ x1: world.x, z1: world.z, x2: world.x, z2: world.z });
      setMeasuring(true);
      return;
    }

    // Placement mode drop on left-click
    if (ui.placementTool && e.button === 0) {
      const world = clientToWorld(e.clientX, e.clientY);
      spawnObject(ui.placementTool.category, ui.placementTool.subType, [
        snapVal(world.x),
        snapVal(world.z),
      ]);
      if (!e.shiftKey) {
        updateUI({ placementTool: null });
      }
      return;
    }

    // Path waypoint editing
    if (ui.pathEditObjectId && e.button === 0) {
      const world = clientToWorld(e.clientX, e.clientY);
      addWaypoint(ui.pathEditObjectId, [snapVal(world.x), 0, snapVal(world.z)]);
      return;
    }

    if (e.target === e.currentTarget && e.button === 0) {
      selectObject(null);
      beginPan(e);
    }
  };

  const handleObjectPointerDown = (e: React.PointerEvent, obj: SceneObject) => {
    if (e.button === 2 || e.button === 1 || spaceHeld) return;
    if (ui.placementTool) return; // let svg drop handler place new object
    e.stopPropagation();

    if (ui.pathEditObjectId) {
      const world = clientToWorld(e.clientX, e.clientY);
      addWaypoint(ui.pathEditObjectId, [snapVal(world.x), 0, snapVal(world.z)]);
      return;
    }

    selectObject(obj.id);
    pushHistory();
    const world = clientToWorld(e.clientX, e.clientY);
    svgRef.current?.setPointerCapture(e.pointerId);
    setDragState({
      type: 'object',
      id: obj.id,
      offsetX: obj.position[0] - world.x,
      offsetZ: obj.position[2] - world.z,
    });
  };

  const handleAimPointerDown = (e: React.PointerEvent, id: string, forwardSign: 1 | -1) => {
    e.stopPropagation();
    pushHistory();
    svgRef.current?.setPointerCapture(e.pointerId);
    setDragState({ type: 'aim', id, forwardSign });
  };

  const handleFovPointerDown = (e: React.PointerEvent, id: string) => {
    e.stopPropagation();
    pushHistory();
    svgRef.current?.setPointerCapture(e.pointerId);
    setDragState({ type: 'fov', id });
  };

  const handleFocusPointerDown = (e: React.PointerEvent, id: string) => {
    e.stopPropagation();
    pushHistory();
    svgRef.current?.setPointerCapture(e.pointerId);
    setDragState({ type: 'focus', id });
  };

  const handleWaypointPointerDown = (e: React.PointerEvent, objectId: string, index: number) => {
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    setDragState({ type: 'waypoint', objectId, index });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (measuring && measureLine) {
      const w = clientToWorld(e.clientX, e.clientY);
      setMeasureLine((prev) => (prev ? { ...prev, x2: w.x, z2: w.z } : null));
      return;
    }

    if (ui.placementTool) {
      const w = clientToWorld(e.clientX, e.clientY);
      setGhostWorld({ x: snapVal(w.x), z: snapVal(w.z) });
    } else if (ghostWorld) {
      setGhostWorld(null);
    }

    if (!dragState) return;

    if (dragState.type === 'pan') {
      const dx = e.clientX - dragState.lastX;
      const dy = e.clientY - dragState.lastY;
      setDragState({ type: 'pan', lastX: e.clientX, lastY: e.clientY });
      if (isSatellite) {
        satMapRef.current?.panBy(dx, dy);
      } else {
        setStudioPan((p) => ({ x: p.x + dx, y: p.y + dy }));
      }
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);

    if (dragState.type === 'object') {
      const obj = objects.find((o) => o.id === dragState.id);
      if (!obj) return;
      updateObject(obj.id, {
        position: [snapVal(world.x + dragState.offsetX), obj.position[1], snapVal(world.z + dragState.offsetZ)],
      });
      return;
    }

    if (dragState.type === 'aim') {
      const obj = objects.find((o) => o.id === dragState.id);
      if (!obj) return;
      const dx = world.x - obj.position[0];
      const dz = world.z - obj.position[2];
      if (Math.hypot(dx, dz) < 0.05) return;
      let rotY = dragState.forwardSign === -1 ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz);
      if (ui.gridSnap) {
        const step = Math.PI / 12;
        rotY = Math.round(rotY / step) * step;
      }
      updateObject(obj.id, {
        rotation: [obj.rotation[0], Number(rotY.toFixed(3)), obj.rotation[2]],
      });
      return;
    }

    if (dragState.type === 'fov') {
      const cam = objects.find(
        (o): o is CameraSceneObject => o.id === dragState.id && o.category === 'camera'
      );
      if (!cam) return;
      const dx = world.x - cam.position[0];
      const dz = world.z - cam.position[2];
      const dist = Math.hypot(dx, dz);
      if (dist < 0.2) return;
      const fwdX = -Math.sin(cam.rotation[1]);
      const fwdZ = -Math.cos(cam.rotation[1]);
      const cosA = Math.max(0.12, Math.min(0.998, (dx * fwdX + dz * fwdZ) / dist));
      const halfAngle = Math.acos(cosA);
      const sensor = SENSOR_PRESETS[cam.sensor] || SENSOR_PRESETS['super-35'];
      const rawFocal = (sensor.widthMm * cam.anamorphic) / (2 * Math.tan(halfAngle));
      updateObject<CameraSceneObject>(cam.id, {
        focalLength: Math.max(14, Math.min(200, Math.round(rawFocal))),
      });
      return;
    }

    if (dragState.type === 'focus') {
      const cam = objects.find(
        (o): o is CameraSceneObject => o.id === dragState.id && o.category === 'camera'
      );
      if (!cam) return;
      const dx = world.x - cam.position[0];
      const dz = world.z - cam.position[2];
      const fwdX = -Math.sin(cam.rotation[1]);
      const fwdZ = -Math.cos(cam.rotation[1]);
      const proj = dx * fwdX + dz * fwdZ;
      updateObject<CameraSceneObject>(cam.id, {
        focusDistance: Math.max(0.3, Math.min(35, Number(proj.toFixed(2)))),
      });
      return;
    }

    if (dragState.type === 'waypoint') {
      const obj = objects.find((o) => o.id === dragState.objectId);
      if (!obj) return;
      const y = obj.category === 'camera' ? obj.position[1] || 1.6 : 0;
      updateWaypoint(dragState.objectId, dragState.index, [snapVal(world.x), y, snapVal(world.z)]);
    }
  };

  const handlePointerUp = () => {
    setDragState(null);
    setMeasuring(false);
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    if (isSatellite) {
      satMapRef.current?.zoomBy(e.deltaY < 0 ? 0.5 : -0.5);
    } else {
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setStudioZoom((z) => Math.max(16, Math.min(130, z * factor)));
    }
  };

  // iPad / Touch Pinch-to-Zoom & Two-Finger Pan
  const handleTouchStart = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      touchRef.current = {
        dist: Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY),
        cx: (t0.clientX + t1.clientX) / 2,
        cy: (t0.clientY + t1.clientY) / 2,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 2 && touchRef.current) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const cx = (t0.clientX + t1.clientX) / 2;
      const cy = (t0.clientY + t1.clientY) / 2;
      const dx = cx - touchRef.current.cx;
      const dy = cy - touchRef.current.cy;
      const scale = dist / Math.max(10, touchRef.current.dist);

      if (isSatellite) {
        satMapRef.current?.panBy(dx, dy);
        if (Math.abs(scale - 1) > 0.04) {
          satMapRef.current?.zoomBy(scale > 1 ? 0.25 : -0.25);
        }
      } else {
        setStudioPan((p) => ({ x: p.x + dx, y: p.y + dy }));
        setStudioZoom((z) => Math.max(16, Math.min(130, z * scale)));
      }
      touchRef.current = { dist, cx, cy };
    }
  };

  const handleTouchEnd = () => {
    touchRef.current = null;
  };

  const sortedObjects = useMemo(() => {
    const order = (o: SceneObject) => {
      if (o.category === 'set' && (o.subType === 'floor' || o.subType === 'ceiling')) return 0;
      if (o.category === 'set') return 1;
      if (o.category === 'prop' || o.category === 'grip' || o.category === 'mark') return 2;
      if (o.category === 'light') return 3;
      if (o.category === 'actor') return 4;
      return 5;
    };
    return [...objects].filter((o) => o.visible).sort((a, b) => order(a) - order(b));
  }, [objects]);

  // Helper to render curved railway-style Dolly Track with Gaffer Yellow cross-ties
  const renderDollyTrack = (obj: SceneObject, pts: Vec3[]) => {
    if (pts.length === 0) return null;
    const sampled = pts.length >= 2 ? sampleSplinePoints(pts, 44) : pts;
    const isCamera = obj.category === 'camera';
    const color = isCamera ? '#F5B82E' : '#34D399';
    const railHalfW = isCamera ? Math.max(5, Math.min(10, 0.28 * zoom)) : 0;

    // Compute parallel rails & perpendicular ties for camera dolly tracks
    const leftRail: string[] = [];
    const rightRail: string[] = [];
    const ties: { x1: number; y1: number; x2: number; y2: number }[] = [];

    if (isCamera && sampled.length >= 2) {
      for (let i = 0; i < sampled.length; i++) {
        const curr = sampled[i];
        const prev = sampled[Math.max(0, i - 1)];
        const next = sampled[Math.min(sampled.length - 1, i + 1)];
        const tx = next[0] - prev[0];
        const tz = next[2] - prev[2];
        const len = Math.hypot(tx, tz) || 1;
        const nx = -tz / len;
        const nz = tx / len;
        const cx = curr[0] * zoom;
        const cy = curr[2] * zoom;
        leftRail.push(`${cx + nx * railHalfW},${cy + nz * railHalfW}`);
        rightRail.push(`${cx - nx * railHalfW},${cy - nz * railHalfW}`);
        if (i % 3 === 0) {
          ties.push({
            x1: cx + nx * (railHalfW + 2.5),
            y1: cy + nz * (railHalfW + 2.5),
            x2: cx - nx * (railHalfW + 2.5),
            y2: cy - nz * (railHalfW + 2.5),
          });
        }
      }
    }

    const centerPoly = sampled.map((p) => `${p[0] * zoom},${p[2] * zoom}`).join(' ');

    return (
      <g key={`path-${obj.id}`}>
        {isCamera && sampled.length >= 2 ? (
          <>
            {ties.map((t, idx) => (
              <line
                key={idx}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={color}
                strokeWidth={1.6}
                opacity={0.75}
              />
            ))}
            <polyline points={leftRail.join(' ')} fill="none" stroke={color} strokeWidth={1.8} opacity={0.9} />
            <polyline points={rightRail.join(' ')} fill="none" stroke={color} strokeWidth={1.8} opacity={0.9} />
          </>
        ) : (
          sampled.length >= 2 && (
            <polyline
              points={centerPoly}
              fill="none"
              stroke={color}
              strokeWidth={2}
              strokeDasharray="6 4"
              opacity={0.85}
            />
          )
        )}
        {pts.map((pt, idx) => (
          <circle
            key={idx}
            cx={pt[0] * zoom}
            cy={pt[2] * zoom}
            r={5}
            fill={color}
            stroke="#131417"
            strokeWidth={2}
            className="cursor-move"
            onPointerDown={(e) => handleWaypointPointerDown(e, obj.id, idx)}
          />
        ))}
      </g>
    );
  };

  const renderCameraOptics = (cam: CameraSceneObject, isSelected: boolean) => {
    const optics = calculateOptics(
      cam.sensor,
      cam.focalLength,
      cam.tStop,
      cam.focusDistance,
      cam.anamorphic
    );
    const halfRad = ((optics.hFovDeg / 2) * Math.PI) / 180;
    const maxR = Math.min(20, Math.max(8, cam.focusDistance + 4)) * zoom;
    const nearR = Math.min(maxR, Math.max(0.25 * zoom, optics.nearLimitM * zoom));
    const farR = Math.min(maxR, Number.isFinite(optics.farLimitM) ? optics.farLimitM * zoom : maxR);
    const focusR = Math.min(maxR, Math.max(0.3 * zoom, cam.focusDistance * zoom));

    const lx = -Math.sin(halfRad) * maxR;
    const ly = -Math.cos(halfRad) * maxR;
    const rx = Math.sin(halfRad) * maxR;
    const ry = -Math.cos(halfRad) * maxR;

    const nlx = -Math.sin(halfRad) * nearR;
    const nly = -Math.cos(halfRad) * nearR;
    const nrx = Math.sin(halfRad) * nearR;
    const nry = -Math.cos(halfRad) * nearR;

    const flx = -Math.sin(halfRad) * farR;
    const fly = -Math.cos(halfRad) * farR;
    const frx = Math.sin(halfRad) * farR;
    const fry = -Math.cos(halfRad) * farR;

    const flineX = Math.sin(halfRad) * focusR;
    const flineY = -Math.cos(halfRad) * focusR;

    const fovHandleR = Math.min(maxR * 0.78, Math.max(2.2 * zoom, focusR * 0.65));
    const fovLX = -Math.sin(halfRad) * fovHandleR;
    const fovLY = -Math.cos(halfRad) * fovHandleR;
    const fovRX = Math.sin(halfRad) * fovHandleR;
    const fovRY = -Math.cos(halfRad) * fovHandleR;

    const isActive = cam.id === activeCameraId;

    return (
      <g>
        {/* Lens Cyan FOV Cone */}
        <polygon
          points={`0,0 ${lx},${ly} ${rx},${ry}`}
          fill={isActive ? 'rgba(56, 189, 248, 0.16)' : 'rgba(56, 189, 248, 0.06)'}
          stroke={isSelected ? '#38BDF8' : isActive ? 'rgba(56, 189, 248, 0.65)' : 'rgba(139, 145, 158, 0.3)'}
          strokeWidth={isSelected ? 1.5 : 1}
          pointerEvents="none"
        />

        {/* Focus Mint DOF Band */}
        {ui.showDofOverlay && (
          <polygon
            points={`${nlx},${nly} ${flx},${fly} ${frx},${fry} ${nrx},${nry}`}
            fill={isActive ? 'rgba(52, 211, 153, 0.28)' : 'rgba(52, 211, 153, 0.10)'}
            stroke="#34D399"
            strokeOpacity={isActive ? 0.75 : 0.35}
            strokeWidth={1.1}
            pointerEvents="none"
          />
        )}

        {/* Focus Plane Bar (draggable when selected) */}
        <line
          x1={-flineX}
          y1={flineY}
          x2={flineX}
          y2={flineY}
          stroke="#34D399"
          strokeWidth={isSelected ? 2.6 : 1.4}
          strokeDasharray={isSelected ? undefined : '4 3'}
          className={isSelected ? 'cursor-ns-resize' : 'pointer-events-none'}
          onPointerDown={isSelected ? (e) => handleFocusPointerDown(e, cam.id) : undefined}
        />

        {/* Focus Band Badge */}
        {(isSelected || isActive) && (
          <g
            transform={`translate(0, ${flineY})`}
            className={isSelected ? 'cursor-ns-resize' : 'pointer-events-none'}
            onPointerDown={isSelected ? (e) => handleFocusPointerDown(e, cam.id) : undefined}
          >
            <rect
              x={-44}
              y={-10}
              width={88}
              height={20}
              rx={4}
              fill="rgba(16, 48, 39, 0.92)"
              stroke="#34D399"
              strokeWidth={1.2}
            />
            <text
              x={0}
              y={3.5}
              textAnchor="middle"
              fill="#D1FAE5"
              fontSize={9}
              fontFamily="ui-monospace, monospace"
              fontWeight="600"
              pointerEvents="none"
            >
              FOCUS {formatDistance(cam.focusDistance)}
            </text>
          </g>
        )}

        {/* Selected Camera Direct FOV Edge Handles */}
        {isSelected && (
          <>
            {[
              { x: fovLX, y: fovLY },
              { x: fovRX, y: fovRY },
            ].map((pt, i) => (
              <g
                key={i}
                transform={`translate(${pt.x}, ${pt.y})`}
                className="cursor-ew-resize"
                onPointerDown={(e) => handleFovPointerDown(e, cam.id)}
              >
                <circle r={12} fill="transparent" />
                <rect
                  x={-5}
                  y={-5}
                  width={10}
                  height={10}
                  rx={2}
                  transform="rotate(45)"
                  fill="#38BDF8"
                  stroke="#131417"
                  strokeWidth={1.5}
                />
              </g>
            ))}

            {dragState?.type === 'fov' && dragState.id === cam.id && (
              <g transform={`translate(${fovRX + 14}, ${fovRY})`} pointerEvents="none">
                <rect x={0} y={-10} width={46} height={20} rx={4} fill="#1B1D22" stroke="#38BDF8" />
                <text
                  x={23}
                  y={3.5}
                  textAnchor="middle"
                  fill="#38BDF8"
                  fontSize={10}
                  fontFamily="ui-monospace, monospace"
                  fontWeight="700"
                >
                  {cam.focalLength}mm
                </text>
              </g>
            )}
          </>
        )}
      </g>
    );
  };

  // Compass arrow for real SunCalc azimuth on the edge of the map in Satellite mode
  const sunDeg = (sunEnv.azimuthRad * 180) / Math.PI;

  return (
    <div
      className="relative w-full h-full bg-[#131417] overflow-hidden select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Full-Bleed Leaflet Esri Satellite Map Layer (only in Real Location mode) */}
      {isSatellite && (
        <SatelliteMapLayer
          ref={satMapRef}
          lat={ui.location.lat}
          lng={ui.location.lng}
          zoom={ui.location.zoom}
          onViewSync={handleSatSync}
        />
      )}

      {/* Placement Mode Banner */}
      {ui.placementTool && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-md bg-[#1B1D22]/95 border border-[#F5B82E] text-[11px] font-mono text-[#F3F4F6] flex items-center gap-3 shadow-2xl">
          <span className="text-[#F5B82E] font-semibold uppercase tracking-wider">
            DROP {ui.placementTool.label}
          </span>
          <span className="text-[#8B919E]">Click map to place • Right-click or Esc to cancel</span>
        </div>
      )}

      {/* Path Edit Banner */}
      {ui.pathEditObjectId && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-md bg-[#1B1D22]/95 border border-[#F5B82E] text-[11px] font-mono text-[#F3F4F6] flex items-center gap-3 shadow-2xl">
          <span>Click map to add track waypoints</span>
          <button
            onClick={() => updateUI({ pathEditObjectId: null })}
            className="px-2 py-0.5 rounded bg-[#F5B82E] text-[#131417] font-bold hover:bg-amber-300"
          >
            DONE
          </button>
        </div>
      )}

      {/* 180-Degree Rule Warning Banner (anchored right to never collide with Quick Start) */}
      {ui.show180Rule && rule180.active && rule180.warningMessage && (
        <div
          className={`absolute ${
            isSatellite ? 'top-28' : 'top-16'
          } right-4 z-20 max-w-sm px-3 py-2 rounded-lg border text-[11px] flex items-center gap-2 backdrop-blur-md shadow-xl ${
            rule180.crossedLine
              ? 'bg-[#2a1215]/95 border-[#E5484D] text-red-200'
              : 'bg-[#241e12]/95 border-[#F5B82E]/70 text-amber-200'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#F5B82E]" />
          <span>{rule180.warningMessage}</span>
        </div>
      )}

      {/* Real Sun Direction Compass Pill (Real Location Mode) */}
      {isSatellite && (
        <div
          title={`Sun Azimuth ${Math.round(((sunDeg % 360) + 360) % 360)}° • Altitude ${Math.round(
            (sunEnv.altitudeRad * 180) / Math.PI
          )}°`}
          className="absolute top-16 right-4 z-20 px-2.5 py-1.5 rounded-md bg-[#1B1D22]/90 backdrop-blur-md border border-[#2D3039] flex items-center gap-2 text-[10px] font-mono text-[#F3F4F6] shadow-xl pointer-events-none"
        >
          <Sun className="w-3.5 h-3.5 text-[#F5B82E]" />
          <div className="w-5 h-5 rounded-full border border-[#2D3039] bg-[#131417] flex items-center justify-center">
            <div
              className="w-0.5 h-3.5 bg-[#F5B82E] rounded-full origin-center relative"
              style={{ transform: `rotate(${sunDeg + 180}deg)` }}
            >
              <div className="absolute -top-0.5 -left-[2.5px] w-1.5 h-1.5 bg-[#F5B82E] rotate-45" />
            </div>
          </div>
          <span className="text-[#8B919E] uppercase">SUN</span>
          <span className="tabular-nums text-[#F5B82E]">
            {Math.round(((sunDeg % 360) + 360) % 360)}°
          </span>
        </div>
      )}

      {/* Right-Edge Compact Hardware Map Controls (+ / - / Recenter / Snap) */}
      <div className="absolute right-4 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-1 bg-[#1B1D22]/95 backdrop-blur-md border border-[#2D3039] rounded-md p-1 shadow-2xl">
        <button
          onClick={() =>
            isSatellite
              ? satMapRef.current?.zoomBy(0.5)
              : setStudioZoom((z) => Math.min(130, z * 1.2))
          }
          title="Zoom In"
          className="w-7 h-7 flex items-center justify-center text-[#F3F4F6] hover:bg-[#2D3039] rounded"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() =>
            isSatellite
              ? satMapRef.current?.zoomBy(-0.5)
              : setStudioZoom((z) => Math.max(16, z / 1.2))
          }
          title="Zoom Out"
          className="w-7 h-7 flex items-center justify-center text-[#F3F4F6] hover:bg-[#2D3039] rounded"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <div className="h-px bg-[#2D3039] my-0.5" />
        <button
          onClick={() => {
            if (isSatellite) {
              satMapRef.current?.resetToOrigin();
            } else {
              setStudioZoom(48);
              setStudioPan({ x: 0, y: 0 });
            }
          }}
          title="Recenter Origin"
          className="w-7 h-7 flex items-center justify-center text-[#8B919E] hover:text-[#F3F4F6] hover:bg-[#2D3039] rounded"
        >
          <Crosshair className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={toggleGridSnap}
          title="Toggle 0.5m Grid Snap (G)"
          className={`w-7 h-7 flex items-center justify-center rounded ${
            ui.gridSnap
              ? 'bg-[#F5B82E]/20 text-[#F5B82E]'
              : 'text-[#8B919E] hover:text-[#F3F4F6] hover:bg-[#2D3039]'
          }`}
        >
          <Magnet className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => {
            const next = !ui.measureMode;
            updateUI({ measureMode: next, placementTool: null });
            if (!next) setMeasureLine(null);
          }}
          title="Tape Measure Tool (M) — drag between any 2 points"
          className={`w-7 h-7 flex items-center justify-center rounded ${
            ui.measureMode
              ? 'bg-[#FBBF24] text-[#131417]'
              : 'text-[#8B919E] hover:text-[#F3F4F6] hover:bg-[#2D3039]'
          }`}
        >
          <Ruler className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom-Left Subtle Scale Bar */}
      <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2.5 px-2.5 py-1 rounded bg-[#1B1D22]/85 border border-[#2D3039] text-[10px] font-mono text-[#8B919E] pointer-events-none tabular-nums">
        <div className="flex items-center gap-1.5">
          <div
            className="h-1.5 border-x border-b border-[#8B919E]"
            style={{ width: `${Math.max(24, Math.min(120, Math.round(zoom * (isSatellite ? 5 : 2))))}px` }}
          />
          <span>{isSatellite ? '5m' : '2m'}</span>
        </div>
        <span className="text-[#2D3039]">|</span>
        <span>Right-Drag / Space: Pan</span>
      </div>

      {/* Full-Bleed Transparent Tactical SVG Filmmaking Overlay */}
      <svg
        ref={svgRef}
        className={`relative z-10 w-full h-full ${
          ui.placementTool || ui.pathEditObjectId
            ? 'cursor-crosshair'
            : spaceHeld || dragState?.type === 'pan'
            ? 'cursor-grabbing'
            : 'cursor-default'
        }`}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <defs>
          {/* Matte Studio Blueprint Grid */}
          <pattern
            id="matte-grid-minor"
            width={zoom * 0.5}
            height={zoom * 0.5}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${pan.x} ${pan.y})`}
          >
            <path
              d={`M ${zoom * 0.5} 0 L 0 0 0 ${zoom * 0.5}`}
              fill="none"
              stroke="rgba(255, 255, 255, 0.035)"
              strokeWidth="0.8"
            />
          </pattern>
          <pattern
            id="matte-grid-major"
            width={zoom * 2}
            height={zoom * 2}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${pan.x} ${pan.y})`}
          >
            <rect width={zoom * 2} height={zoom * 2} fill="url(#matte-grid-minor)" />
            <path
              d={`M ${zoom * 2} 0 L 0 0 0 ${zoom * 2}`}
              fill="none"
              stroke="rgba(255, 255, 255, 0.075)"
              strokeWidth="1"
            />
          </pattern>

          {/* Radial Gradients for each occluded 2D light cone */}
          {lightPolygons.map(({ light, color }) => {
            const maxR = Math.max(2.5, Math.min(14, (light.intensity / 100) * 11.5 + 2)) * zoom;
            const alpha = Math.min(0.55, Math.max(0.12, (light.intensity / 100) * 0.48));
            return (
              <radialGradient
                key={`grad-${light.id}`}
                id={`light-grad-${light.id}`}
                gradientUnits="userSpaceOnUse"
                cx={light.position[0] * zoom}
                cy={light.position[2] * zoom}
                r={maxR}
              >
                <stop offset="0%" stopColor={color} stopOpacity={alpha} />
                <stop offset="60%" stopColor={color} stopOpacity={alpha * 0.48} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </radialGradient>
            );
          })}
        </defs>

        {/* Drafting Grid only in Studio Blueprint mode */}
        {!isSatellite && (
          <rect width="100%" height="100%" fill="url(#matte-grid-major)" pointerEvents="none" />
        )}

        {/* World Space Root */}
        <g transform={`translate(${pan.x}, ${pan.y})`}>
          <g style={{ transform: 'translate(50%, 50%)' }}>
            {/* Subtle Origin Axes in Studio mode */}
            {!isSatellite && (
              <>
                <line x1={-1500} y1={0} x2={1500} y2={0} stroke="rgba(255,255,255,0.08)" strokeWidth={1} pointerEvents="none" />
                <line x1={0} y1={-1500} x2={0} y2={1500} stroke="rgba(255,255,255,0.08)" strokeWidth={1} pointerEvents="none" />
              </>
            )}

            {/* Studio Floor / Ceiling Layer (hidden in Satellite mode so real streets show cleanly) */}
            {!isSatellite &&
              sortedObjects
                .filter((o) => o.category === 'set' && (o.subType === 'floor' || o.subType === 'ceiling'))
                .map((obj) => {
                  const px = obj.position[0] * zoom;
                  const py = obj.position[2] * zoom;
                  const rotDeg = (-obj.rotation[1] * 180) / Math.PI;
                  const isSelected = obj.id === selectedId;
                  return (
                    <g
                      key={obj.id}
                      transform={`translate(${px}, ${py}) rotate(${rotDeg})`}
                      onPointerDown={(e) => handleObjectPointerDown(e, obj)}
                      className="cursor-move"
                    >
                      <rect
                        x={-2 * obj.scale[0] * zoom}
                        y={-2 * obj.scale[2] * zoom}
                        width={4 * obj.scale[0] * zoom}
                        height={4 * obj.scale[2] * zoom}
                        fill={
                          obj.subType === 'floor'
                            ? 'rgba(27, 29, 34, 0.55)'
                            : 'rgba(139, 145, 158, 0.05)'
                        }
                        stroke={isSelected ? '#F5B82E' : '#2D3039'}
                        strokeWidth={isSelected ? 2 : 1}
                        strokeDasharray={obj.subType === 'ceiling' ? '6 4' : undefined}
                      />
                    </g>
                  );
                })}

            {/* Occluded 2D Kelvin/RGB Light Cones (clipped by Walls & Neg Fill Flags) */}
            <g pointerEvents="none" style={{ mixBlendMode: 'screen' }}>
              {lightPolygons.map(({ light, points }) => {
                if (points.length < 3) return null;
                const polyStr = points.map(([x, z]) => `${x * zoom},${z * zoom}`).join(' ');
                return (
                  <polygon
                    key={`cone-${light.id}`}
                    points={polyStr}
                    fill={`url(#light-grad-${light.id})`}
                  />
                );
              })}
            </g>

            {/* 180-Degree Line of Action */}
            {ui.show180Rule &&
              rule180.active &&
              rule180.actorA &&
              rule180.actorB &&
              (() => {
                const ax = rule180.actorA.position[0] * zoom;
                const az = rule180.actorA.position[2] * zoom;
                const bx = rule180.actorB.position[0] * zoom;
                const bz = rule180.actorB.position[2] * zoom;
                const dx = bx - ax;
                const dz = bz - az;
                const len = Math.hypot(dx, dz) || 1;
                const ux = (dx / len) * 900;
                const uz = (dz / len) * 900;
                const angleDeg = (Math.atan2(dz, dx) * 180) / Math.PI;
                return (
                  <g pointerEvents="none">
                    <line
                      x1={ax - ux}
                      y1={az - uz}
                      x2={bx + ux}
                      y2={bz + uz}
                      stroke="#F3F4F6"
                      strokeOpacity={0.6}
                      strokeWidth={1.5}
                      strokeDasharray="6 5"
                    />
                    <text
                      x={(ax + bx) / 2}
                      y={(az + bz) / 2 - 8}
                      transform={`rotate(${angleDeg}, ${(ax + bx) / 2}, ${(az + bz) / 2})`}
                      fill="#F3F4F6"
                      fillOpacity={0.85}
                      fontSize={9}
                      fontFamily="ui-monospace, monospace"
                      letterSpacing="0.08em"
                      textAnchor="middle"
                    >
                      180° LINE OF ACTION
                    </text>
                  </g>
                );
              })()}

            {/* Dolly Tracks & Actor Blocking Paths */}
            {objects.map((obj) => {
              const pts: Vec3[] =
                obj.category === 'camera'
                  ? obj.dollyPath
                  : obj.category === 'actor'
                  ? obj.path
                  : [];
              return renderDollyTrack(obj, pts);
            })}

            {/* Tactical Scene Objects */}
            {sortedObjects
              .filter((o) => !(o.category === 'set' && (o.subType === 'floor' || o.subType === 'ceiling')))
              .map((obj) => {
                const px = obj.position[0] * zoom;
                const py = obj.position[2] * zoom;
                const rotDeg = (-obj.rotation[1] * 180) / Math.PI;
                const isSelected = obj.id === selectedId;
                const isActiveCam = obj.category === 'camera' && obj.id === activeCameraId;
                const aimStemLen = 44;

                return (
                  <g
                    key={obj.id}
                    transform={`translate(${px}, ${py}) rotate(${rotDeg})`}
                    onPointerDown={(e) => handleObjectPointerDown(e, obj)}
                    className="cursor-move"
                  >
                    {/* STAIRS */}
                    {obj.category === 'set' && obj.subType === 'stairs' && (
                      <rect
                        x={-0.8 * obj.scale[0] * zoom}
                        y={-1.4 * obj.scale[2] * zoom}
                        width={1.6 * obj.scale[0] * zoom}
                        height={2.8 * obj.scale[2] * zoom}
                        fill="rgba(45, 48, 57, 0.8)"
                        stroke={isSelected ? '#F5B82E' : '#8B919E'}
                        strokeWidth={isSelected ? 2 : 1.2}
                      />
                    )}

                    {/* WALLS */}
                    {obj.category === 'set' &&
                      (obj.subType === 'wall' ||
                        obj.subType === 'window-wall' ||
                        obj.subType === 'door-wall') && (
                        <g>
                          <rect
                            x={-2 * obj.scale[0] * zoom}
                            y={-0.12 * zoom}
                            width={4 * obj.scale[0] * zoom}
                            height={0.24 * zoom}
                            rx={1.5}
                            fill={obj.wildWall ? 'rgba(245, 184, 46, 0.14)' : '#2D3039'}
                            stroke={isSelected ? '#F5B82E' : obj.wildWall ? '#F5B82E' : '#F3F4F6'}
                            strokeOpacity={obj.wildWall ? 0.9 : 0.75}
                            strokeWidth={isSelected ? 2.2 : 1.4}
                            strokeDasharray={obj.wildWall ? '6 4' : undefined}
                          />
                          {obj.subType === 'window-wall' && (
                            <rect
                              x={-0.8 * obj.scale[0] * zoom}
                              y={-0.15 * zoom}
                              width={1.6 * obj.scale[0] * zoom}
                              height={0.3 * zoom}
                              fill="#38BDF8"
                              fillOpacity={0.75}
                            />
                          )}
                          {obj.subType === 'door-wall' && (
                            <rect
                              x={-0.55 * obj.scale[0] * zoom}
                              y={-0.15 * zoom}
                              width={1.1 * obj.scale[0] * zoom}
                              height={0.3 * zoom}
                              fill="#131417"
                              stroke="#F5B82E"
                              strokeWidth={1.2}
                            />
                          )}
                        </g>
                      )}

                    {/* PROPS */}
                    {obj.category === 'prop' &&
                      (() => {
                        const w =
                          (obj.subType === 'car'
                            ? 1.85
                            : obj.subType === 'sofa'
                            ? 2.1
                            : obj.subType === 'table'
                            ? 1.5
                            : obj.subType === 'chair'
                            ? 0.55
                            : 0.7) *
                          obj.scale[0] *
                          zoom;
                        const d =
                          (obj.subType === 'car'
                            ? 4.2
                            : obj.subType === 'table'
                            ? 0.9
                            : obj.subType === 'sofa'
                            ? 0.85
                            : 0.6) *
                          obj.scale[2] *
                          zoom;
                        return (
                          <rect
                            x={-w / 2}
                            y={-d / 2}
                            width={w}
                            height={d}
                            rx={3}
                            fill={obj.color}
                            fillOpacity={0.78}
                            stroke={isSelected ? '#F5B82E' : '#F3F4F6'}
                            strokeOpacity={0.6}
                            strokeWidth={isSelected ? 2 : 1.2}
                          />
                        );
                      })()}

                    {/* GRIP / FLAGS */}
                    {obj.category === 'grip' && (
                      <g>
                        <rect x={-0.7 * zoom} y={-10} width={1.4 * zoom} height={20} fill="transparent" />
                        <line
                          x1={-0.65 * zoom}
                          y1={0}
                          x2={0.65 * zoom}
                          y2={0}
                          stroke={
                            obj.subType === 'neg-fill'
                              ? '#09090b'
                              : obj.subType === 'diffusion-silk'
                              ? '#F3F4F6'
                              : obj.bounceSurface === 'gold'
                              ? '#F5B82E'
                              : '#E5E7EB'
                          }
                          strokeWidth={6}
                          strokeLinecap="round"
                        />
                        <line
                          x1={-0.65 * zoom}
                          y1={0}
                          x2={0.65 * zoom}
                          y2={0}
                          stroke={isSelected ? '#F5B82E' : '#8B919E'}
                          strokeWidth={1.6}
                          strokeLinecap="round"
                        />
                      </g>
                    )}

                    {/* GAFFER TAPE MARKS */}
                    {obj.category === 'mark' && (
                      <g>
                        <circle r={12} fill="transparent" />
                        <line
                          x1={-8}
                          y1={0}
                          x2={8}
                          y2={0}
                          stroke={
                            obj.markColor === 'red'
                              ? '#E5484D'
                              : obj.markColor === 'blue'
                              ? '#38BDF8'
                              : '#F5B82E'
                          }
                          strokeWidth={3.5}
                        />
                        <line
                          x1={0}
                          y1={0}
                          x2={0}
                          y2={9}
                          stroke={
                            obj.markColor === 'red'
                              ? '#E5484D'
                              : obj.markColor === 'blue'
                              ? '#38BDF8'
                              : '#F5B82E'
                          }
                          strokeWidth={3.5}
                        />
                      </g>
                    )}

                    {/* CAMERAS: Matte-box + Lens Icon + Cyan FOV + Mint DOF + Gaffer Yellow Aim Handle */}
                    {obj.category === 'camera' && (
                      <g>
                        {renderCameraOptics(obj, isSelected)}

                        {isSelected && (
                          <g>
                            <line
                              x1={0}
                              y1={-15}
                              x2={0}
                              y2={-aimStemLen}
                              stroke="#F5B82E"
                              strokeWidth={1.6}
                              strokeDasharray="3 2"
                              pointerEvents="none"
                            />
                            <g
                              transform={`translate(0, ${-aimStemLen})`}
                              className="cursor-grab active:cursor-grabbing"
                              onPointerDown={(e) => handleAimPointerDown(e, obj.id, -1)}
                            >
                              <circle r={12} fill="transparent" />
                              <circle r={5.5} fill="#F5B82E" stroke="#131417" strokeWidth={1.8} />
                            </g>
                          </g>
                        )}

                        {/* Cinema Camera Body + Matte Box */}
                        <rect
                          x={-9}
                          y={-6}
                          width={18}
                          height={14}
                          rx={2.5}
                          fill="#1B1D22"
                          stroke={isSelected ? '#F5B82E' : isActiveCam ? '#38BDF8' : '#8B919E'}
                          strokeWidth={isSelected ? 2 : 1.6}
                        />
                        {/* Lens + Matte Box Hood */}
                        <polygon
                          points="-5,-6 5,-6 8,-14 -8,-14"
                          fill="#1B1D22"
                          stroke={isActiveCam ? '#38BDF8' : '#8B919E'}
                          strokeWidth={1.4}
                        />
                        {/* Live Red Tally LED */}
                        {isActiveCam && <circle cx={0} cy={1} r={2.5} fill="#E5484D" />}
                        {ui.show180Rule && rule180.cameraSides[obj.id] ? (
                          <circle
                            cx={13}
                            cy={-8}
                            r={4}
                            fill={rule180.cameraSides[obj.id] > 0 ? '#34D399' : '#E5484D'}
                          />
                        ) : null}
                      </g>
                    )}

                    {/* LIGHTS: Crisp Fresnel/LED Icon + Gaffer Yellow Aim Handle */}
                    {obj.category === 'light' &&
                      (() => {
                        const hex = obj.useRgbOverride
                          ? obj.rgbColor
                          : kelvinToHex(obj.kelvin, obj.tint);
                        return (
                          <g>
                            {isSelected && (
                              <g>
                                <line
                                  x1={0}
                                  y1={-12}
                                  x2={0}
                                  y2={-aimStemLen}
                                  stroke="#F5B82E"
                                  strokeWidth={1.6}
                                  strokeDasharray="3 2"
                                  pointerEvents="none"
                                />
                                <g
                                  transform={`translate(0, ${-aimStemLen})`}
                                  className="cursor-grab active:cursor-grabbing"
                                  onPointerDown={(e) => handleAimPointerDown(e, obj.id, -1)}
                                >
                                  <circle r={12} fill="transparent" />
                                  <circle r={5.5} fill="#F5B82E" stroke="#131417" strokeWidth={1.8} />
                                </g>
                              </g>
                            )}

                            {/* Housing & Barn Doors */}
                            <rect
                              x={-8}
                              y={-6}
                              width={16}
                              height={12}
                              rx={2}
                              fill="#1B1D22"
                              stroke={isSelected ? '#F5B82E' : '#8B919E'}
                              strokeWidth={isSelected ? 2 : 1.5}
                            />
                            <polygon points="-7,-6 7,-6 11,-12 -11,-12" fill={hex} opacity={0.95} />
                            <circle cx={0} cy={0} r={3.5} fill={hex} />
                          </g>
                        );
                      })()}

                    {/* ACTORS: Rounded Shoulder Capsule + Directional Nose/Eyeline Notch */}
                    {obj.category === 'actor' && (
                      <g>
                        {isSelected && (
                          <g>
                            <line
                              x1={0}
                              y1={12}
                              x2={0}
                              y2={aimStemLen}
                              stroke="#F5B82E"
                              strokeWidth={1.6}
                              strokeDasharray="3 2"
                              pointerEvents="none"
                            />
                            <g
                              transform={`translate(0, ${aimStemLen})`}
                              className="cursor-grab active:cursor-grabbing"
                              onPointerDown={(e) => handleAimPointerDown(e, obj.id, 1)}
                            >
                              <circle r={12} fill="transparent" />
                              <circle r={5.5} fill="#F5B82E" stroke="#131417" strokeWidth={1.8} />
                            </g>
                          </g>
                        )}

                        {/* Rounded shoulder capsule */}
                        <rect
                          x={-13}
                          y={-7.5}
                          width={26}
                          height={15}
                          rx={7.5}
                          fill={obj.shirtColor}
                          fillOpacity={0.88}
                          stroke={isSelected ? '#F5B82E' : '#F3F4F6'}
                          strokeWidth={isSelected ? 2.2 : 1.4}
                        />
                        {/* Head + directional eyeline notch (+Z) */}
                        <circle cx={0} cy={0} r={5} fill="#1B1D22" stroke="#F3F4F6" strokeWidth={1.2} />
                        <polygon points="-3,7 3,7 0,13" fill="#F3F4F6" />
                      </g>
                    )}

                    {/* Crisp Hardware Tag Pill */}
                    {(obj.category === 'actor' ||
                      obj.category === 'camera' ||
                      obj.category === 'light' ||
                      isSelected) && (
                      <g transform={`rotate(${-rotDeg}) translate(0, 22)`} pointerEvents="none">
                        <rect
                          x={-Math.max(28, obj.name.length * 3.6 + 8)}
                          y={-7}
                          width={Math.max(56, obj.name.length * 7.2 + 16)}
                          height={14}
                          rx={3}
                          fill="rgba(19, 20, 23, 0.85)"
                          stroke={isSelected ? '#F5B82E' : '#2D3039'}
                          strokeWidth={1}
                        />
                        <text
                          x={0}
                          y={3}
                          textAnchor="middle"
                          fill={isSelected ? '#F5B82E' : '#F3F4F6'}
                          fontSize={8.5}
                          fontFamily="ui-monospace, monospace"
                          fontWeight="600"
                          letterSpacing="0.06em"
                        >
                          {obj.name.toUpperCase()}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

            {/* Tape Measure Dimension Line */}
            {measureLine && (() => {
              const x1 = measureLine.x1 * zoom;
              const y1 = measureLine.z1 * zoom;
              const x2 = measureLine.x2 * zoom;
              const y2 = measureLine.z2 * zoom;
              const distM = Math.hypot(
                measureLine.x2 - measureLine.x1,
                measureLine.z2 - measureLine.z1
              );
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2;
              return (
                <g pointerEvents="none">
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#FBBF24"
                    strokeWidth={2}
                    strokeDasharray="6 4"
                  />
                  <circle cx={x1} cy={y1} r={4} fill="#FBBF24" stroke="#131417" strokeWidth={1.5} />
                  <circle cx={x2} cy={y2} r={4} fill="#FBBF24" stroke="#131417" strokeWidth={1.5} />
                  {distM > 0.05 && (
                    <g transform={`translate(${mx}, ${my - 14})`}>
                      <rect
                        x={-54}
                        y={-10}
                        width={108}
                        height={20}
                        rx={5}
                        fill="#1C1E26"
                        stroke="#FBBF24"
                        strokeWidth={1.4}
                      />
                      <text
                        x={0}
                        y={3.5}
                        textAnchor="middle"
                        fill="#FBBF24"
                        fontSize={10}
                        fontFamily="ui-monospace, monospace"
                        fontWeight="700"
                      >
                        {distM.toFixed(1)}m · {metersToFeetInches(distM)}
                      </text>
                    </g>
                  )}
                </g>
              );
            })()}

            {/* Translucent Placement Ghost following cursor */}
            {ui.placementTool && ghostWorld && (
              <g
                transform={`translate(${ghostWorld.x * zoom}, ${ghostWorld.z * zoom})`}
                pointerEvents="none"
                opacity={0.75}
              >
                <circle
                  r={14}
                  fill="rgba(245, 184, 46, 0.16)"
                  stroke="#F5B82E"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                />
                <text
                  x={0}
                  y={24}
                  textAnchor="middle"
                  fill="#F5B82E"
                  fontSize={9}
                  fontFamily="ui-monospace, monospace"
                  fontWeight="700"
                >
                  + {ui.placementTool.label.toUpperCase()}
                </text>
              </g>
            )}
          </g>
        </g>
      </svg>
    </div>
  );
};
