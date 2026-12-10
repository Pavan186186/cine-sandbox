import React, { useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, AlertTriangle } from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { calculateOptics } from '../../utils/optics';
import { kelvinToHex } from '../../utils/color';
import { sampleSplinePoints } from '../../utils/spline';
import { evaluate180Rule } from '../../utils/smartChecks';
import { CameraSceneObject, SceneObject, Vec3 } from '../../types/scene';

export const FloorPlan2D: React.FC = () => {
  const objects = useSceneStore((s) => s.objects);
  const selectedId = useSceneStore((s) => s.selectedId);
  const activeCameraId = useSceneStore((s) => s.activeCameraId);
  const previousCameraId = useSceneStore((s) => s.previousCameraId);
  const ui = useSceneStore((s) => s.ui);

  const selectObject = useSceneStore((s) => s.selectObject);
  const updateObject = useSceneStore((s) => s.updateObject);
  const addWaypoint = useSceneStore((s) => s.addWaypoint);
  const updateWaypoint = useSceneStore((s) => s.updateWaypoint);
  const updateUI = useSceneStore((s) => s.updateUI);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState(32); // pixels per meter
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragState, setDragState] = useState<
    | null
    | { type: 'object'; id: string; offsetX: number; offsetZ: number }
    | { type: 'waypoint'; objectId: string; index: number }
    | { type: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
  >(null);

  const rule180 = useMemo(
    () => evaluate180Rule(objects, activeCameraId, previousCameraId),
    [objects, activeCameraId, previousCameraId]
  );

  const clientToWorld = (clientX: number, clientY: number): { x: number; z: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, z: 0 };
    const rect = svg.getBoundingClientRect();
    const cx = rect.width / 2 + pan.x;
    const cy = rect.height / 2 + pan.y;
    const x = (clientX - rect.left - cx) / zoom;
    const z = (clientY - rect.top - cy) / zoom;
    return { x, z };
  };

  const snapVal = (v: number) =>
    ui.gridSnap ? Math.round(v / ui.gridSize) * ui.gridSize : Number(v.toFixed(2));

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragState({
        type: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      });
      return;
    }

    if (ui.pathEditObjectId && e.button === 0) {
      const world = clientToWorld(e.clientX, e.clientY);
      addWaypoint(ui.pathEditObjectId, [snapVal(world.x), 0, snapVal(world.z)]);
      return;
    }

    // Background drag pans the 2D floor plan
    if (e.target === e.currentTarget && e.button === 0) {
      selectObject(null);
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragState({
        type: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      });
    }
  };

  const handleObjectPointerDown = (e: React.PointerEvent, obj: SceneObject) => {
    e.stopPropagation();
    if (ui.pathEditObjectId) {
      const world = clientToWorld(e.clientX, e.clientY);
      addWaypoint(ui.pathEditObjectId, [snapVal(world.x), 0, snapVal(world.z)]);
      return;
    }
    selectObject(obj.id);
    const world = clientToWorld(e.clientX, e.clientY);
    svgRef.current?.setPointerCapture(e.pointerId);
    setDragState({
      type: 'object',
      id: obj.id,
      offsetX: obj.position[0] - world.x,
      offsetZ: obj.position[2] - world.z,
    });
  };

  const handleWaypointPointerDown = (e: React.PointerEvent, objectId: string, index: number) => {
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    setDragState({ type: 'waypoint', objectId, index });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    if (dragState.type === 'pan') {
      setPan({
        x: dragState.origPanX + (e.clientX - dragState.startX),
        y: dragState.origPanY + (e.clientY - dragState.startY),
      });
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);
    if (dragState.type === 'object') {
      const obj = objects.find((o) => o.id === dragState.id);
      if (!obj) return;
      const nx = snapVal(world.x + dragState.offsetX);
      const nz = snapVal(world.z + dragState.offsetZ);
      updateObject(obj.id, { position: [nx, obj.position[1], nz] });
    } else if (dragState.type === 'waypoint') {
      const obj = objects.find((o) => o.id === dragState.objectId);
      if (!obj) return;
      const y = obj.category === 'camera' ? obj.position[1] || 1.6 : 0;
      updateWaypoint(dragState.objectId, dragState.index, [snapVal(world.x), y, snapVal(world.z)]);
    }
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(12, Math.min(110, z * factor)));
  };

  // Sort render layers: floors/ceilings -> walls -> props/grip/marks -> cameras -> lights -> actors
  const sortedObjects = useMemo(() => {
    const order = (o: SceneObject) => {
      if (o.category === 'set' && (o.subType === 'floor' || o.subType === 'ceiling')) return 0;
      if (o.category === 'set') return 1;
      if (o.category === 'prop' || o.category === 'grip' || o.category === 'mark') return 2;
      if (o.category === 'camera') return 3;
      if (o.category === 'light') return 4;
      return 5;
    };
    return [...objects].filter((o) => o.visible).sort((a, b) => order(a) - order(b));
  }, [objects]);

  // Helper to render camera FOV cone + green DOF band in 2D
  const renderCameraOptics = (cam: CameraSceneObject) => {
    const optics = calculateOptics(
      cam.sensor,
      cam.focalLength,
      cam.tStop,
      cam.focusDistance,
      cam.anamorphic
    );
    const halfRad = ((optics.hFovDeg / 2) * Math.PI) / 180;
    const maxR = Math.min(16, Math.max(8, cam.focusDistance + 3)) * zoom;
    const nearR = Math.min(maxR, Math.max(0.25 * zoom, optics.nearLimitM * zoom));
    const farR = Math.min(maxR, Number.isFinite(optics.farLimitM) ? optics.farLimitM * zoom : maxR);
    const focusR = Math.min(maxR, cam.focusDistance * zoom);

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

    const isActive = cam.id === activeCameraId;

    return (
      <g>
        {/* FOV Cone */}
        <polygon
          points={`0,0 ${lx},${ly} ${rx},${ry}`}
          fill={isActive ? 'rgba(56, 189, 248, 0.12)' : 'rgba(148, 163, 184, 0.06)'}
          stroke={isActive ? 'rgba(56, 189, 248, 0.55)' : 'rgba(148, 163, 184, 0.3)'}
          strokeWidth={1}
          pointerEvents="none"
        />
        {/* Translucent Green DOF Zone */}
        {ui.showDofOverlay && (
          <polygon
            points={`${nlx},${nly} ${flx},${fly} ${frx},${fry} ${nrx},${nry}`}
            fill={isActive ? 'rgba(34, 197, 94, 0.28)' : 'rgba(34, 197, 94, 0.12)'}
            stroke="rgba(34, 197, 94, 0.7)"
            strokeWidth={1}
            pointerEvents="none"
          />
        )}
        {/* Exact Focus Plane dashed line */}
        {ui.showDofOverlay && (
          <line
            x1={-Math.sin(halfRad) * focusR}
            y1={-Math.cos(halfRad) * focusR}
            x2={Math.sin(halfRad) * focusR}
            y2={-Math.cos(halfRad) * focusR}
            stroke="#4ade80"
            strokeWidth={1.2}
            strokeDasharray="4 3"
            pointerEvents="none"
          />
        )}
      </g>
    );
  };

  return (
    <div className="relative w-full h-full bg-[#0f1117] overflow-hidden select-none">
      {/* Header Label */}
      <div className="absolute top-2.5 left-3 z-10 flex items-center gap-2 pointer-events-none">
        <span className="px-2 py-0.5 text-[11px] font-mono uppercase tracking-wider bg-zinc-900/85 border border-zinc-700/70 rounded text-zinc-300">
          2D Top-Down Floor Plan
        </span>
        {ui.pathEditObjectId && (
          <span className="px-2 py-0.5 text-[11px] font-mono bg-amber-500/20 border border-amber-500/60 rounded text-amber-300 pointer-events-auto flex items-center gap-2">
            Click map to add waypoint
            <button
              onClick={() => updateUI({ pathEditObjectId: null })}
              className="underline hover:text-amber-100"
            >
              Done
            </button>
          </span>
        )}
      </div>

      {/* 180-Degree Rule Warning Banner */}
      {ui.show180Rule && rule180.active && rule180.warningMessage && (
        <div
          className={`absolute bottom-2.5 left-3 right-3 z-10 px-2.5 py-1.5 rounded border text-[11px] flex items-center gap-2 ${
            rule180.crossedLine
              ? 'bg-red-950/90 border-red-500/70 text-red-200'
              : 'bg-amber-950/85 border-amber-500/60 text-amber-200'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
          <span className="truncate">{rule180.warningMessage}</span>
        </div>
      )}

      {/* Zoom Controls */}
      <div className="absolute top-2.5 right-3 z-10 flex items-center gap-1 bg-zinc-900/90 border border-zinc-700/80 rounded-md p-1">
        <button
          onClick={() => setZoom((z) => Math.min(110, z * 1.2))}
          title="Zoom In"
          className="p-1 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setZoom((z) => Math.max(12, z / 1.2))}
          title="Zoom Out"
          className="p-1 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => {
            setZoom(32);
            setPan({ x: 0, y: 0 });
          }}
          title="Reset View"
          className="p-1 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <svg
        ref={svgRef}
        className={`w-full h-full ${ui.pathEditObjectId ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
      >
        <defs>
          <pattern
            id="floor-grid-minor"
            width={zoom * 0.5}
            height={zoom * 0.5}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${pan.x} ${pan.y})`}
          >
            <path
              d={`M ${zoom * 0.5} 0 L 0 0 0 ${zoom * 0.5}`}
              fill="none"
              stroke="#1b1f2a"
              strokeWidth="0.7"
            />
          </pattern>
          <pattern
            id="floor-grid-major"
            width={zoom * 2}
            height={zoom * 2}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${pan.x} ${pan.y})`}
          >
            <rect width={zoom * 2} height={zoom * 2} fill="url(#floor-grid-minor)" />
            <path
              d={`M ${zoom * 2} 0 L 0 0 0 ${zoom * 2}`}
              fill="none"
              stroke="#262c3d"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        {/* Infinite Grid Background */}
        <rect width="100%" height="100%" fill="url(#floor-grid-major)" pointerEvents="none" />

        {/* Centered World Group */}
        <g transform={`translate(${pan.x}, ${pan.y})`}>
          <g style={{ transform: 'translate(50%, 50%)' }}>
            {/* Origin Axes */}
            <line x1={-600} y1={0} x2={600} y2={0} stroke="#2e3548" strokeWidth={1} pointerEvents="none" />
            <line x1={0} y1={-600} x2={0} y2={600} stroke="#2e3548" strokeWidth={1} pointerEvents="none" />

            {/* 180-Degree Line of Action */}
            {ui.show180Rule && rule180.active && rule180.actorA && rule180.actorB && (() => {
              const ax = rule180.actorA.position[0] * zoom;
              const az = rule180.actorA.position[2] * zoom;
              const bx = rule180.actorB.position[0] * zoom;
              const bz = rule180.actorB.position[2] * zoom;
              const dx = bx - ax;
              const dz = bz - az;
              const len = Math.hypot(dx, dz) || 1;
              const ux = (dx / len) * 600;
              const uz = (dz / len) * 600;
              return (
                <g pointerEvents="none">
                  <line
                    x1={ax - ux}
                    y1={az - uz}
                    x2={bx + ux}
                    y2={bz + uz}
                    stroke="#ef4444"
                    strokeWidth={1.75}
                    strokeDasharray="8 5"
                    opacity={0.85}
                  />
                  <text
                    x={(ax + bx) / 2}
                    y={(az + bz) / 2 - 10}
                    fill="#f87171"
                    fontSize={10}
                    fontFamily="monospace"
                    textAnchor="middle"
                  >
                    180° LINE OF ACTION
                  </text>
                </g>
              );
            })()}

            {/* Spline Paths (Dolly Tracks & Actor Blocking Paths) */}
            {objects.map((obj) => {
              const pts: Vec3[] =
                obj.category === 'camera'
                  ? obj.dollyPath
                  : obj.category === 'actor'
                  ? obj.path
                  : [];
              if (pts.length === 0) return null;
              const sampled = pts.length >= 2 ? sampleSplinePoints(pts, 40) : pts;
              const polylinePts = sampled.map((p) => `${p[0] * zoom},${p[2] * zoom}`).join(' ');
              const color = obj.category === 'camera' ? '#f59e0b' : '#10b981';

              return (
                <g key={`path-${obj.id}`}>
                  {sampled.length >= 2 && (
                    <polyline
                      points={polylinePts}
                      fill="none"
                      stroke={color}
                      strokeWidth={2}
                      strokeDasharray={obj.category === 'camera' ? '6 3' : undefined}
                      opacity={0.9}
                    />
                  )}
                  {pts.map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt[0] * zoom}
                      cy={pt[2] * zoom}
                      r={5}
                      fill="#0f1117"
                      stroke={color}
                      strokeWidth={2}
                      className="cursor-move"
                      onPointerDown={(e) => handleWaypointPointerDown(e, obj.id, idx)}
                    />
                  ))}
                </g>
              );
            })}

            {/* Scene Objects */}
            {sortedObjects.map((obj) => {
              const px = obj.position[0] * zoom;
              const py = obj.position[2] * zoom;
              const rotDeg = (-obj.rotation[1] * 180) / Math.PI;
              const isSelected = obj.id === selectedId;
              const isActiveCam = obj.category === 'camera' && obj.id === activeCameraId;

              return (
                <g
                  key={obj.id}
                  transform={`translate(${px}, ${py}) rotate(${rotDeg})`}
                  onPointerDown={(e) => handleObjectPointerDown(e, obj)}
                  className="cursor-move"
                >
                  {/* SET PIECES */}
                  {obj.category === 'set' && (obj.subType === 'floor' || obj.subType === 'ceiling') && (
                    <rect
                      x={(-2 * obj.scale[0]) * zoom}
                      y={(-2 * obj.scale[2]) * zoom}
                      width={4 * obj.scale[0] * zoom}
                      height={4 * obj.scale[2] * zoom}
                      fill={obj.subType === 'floor' ? 'rgba(63, 72, 92, 0.22)' : 'rgba(100, 116, 139, 0.08)'}
                      stroke={isSelected ? '#f59e0b' : '#334155'}
                      strokeWidth={isSelected ? 2 : 1}
                      strokeDasharray={obj.subType === 'ceiling' ? '4 4' : undefined}
                    />
                  )}

                  {obj.category === 'set' && obj.subType === 'stairs' && (
                    <rect
                      x={(-0.8 * obj.scale[0]) * zoom}
                      y={(-1.4 * obj.scale[2]) * zoom}
                      width={1.6 * obj.scale[0] * zoom}
                      height={2.8 * obj.scale[2] * zoom}
                      fill="rgba(100, 116, 139, 0.45)"
                      stroke={isSelected ? '#f59e0b' : '#94a3b8'}
                      strokeWidth={isSelected ? 2 : 1}
                    />
                  )}

                  {obj.category === 'set' &&
                    (obj.subType === 'wall' ||
                      obj.subType === 'window-wall' ||
                      obj.subType === 'door-wall') && (
                      <g>
                        <rect
                          x={(-2 * obj.scale[0]) * zoom}
                          y={-0.12 * zoom}
                          width={4 * obj.scale[0] * zoom}
                          height={0.24 * zoom}
                          fill={obj.wildWall ? 'rgba(245, 158, 11, 0.25)' : '#475569'}
                          stroke={isSelected ? '#f59e0b' : obj.wildWall ? '#f59e0b' : '#94a3b8'}
                          strokeWidth={isSelected ? 2 : 1.2}
                          strokeDasharray={obj.wildWall ? '5 3' : undefined}
                        />
                        {obj.subType === 'window-wall' && (
                          <rect
                            x={(-0.8 * obj.scale[0]) * zoom}
                            y={-0.14 * zoom}
                            width={1.6 * obj.scale[0] * zoom}
                            height={0.28 * zoom}
                            fill="#38bdf8"
                            opacity={0.65}
                          />
                        )}
                        {obj.subType === 'door-wall' && (
                          <rect
                            x={(-0.55 * obj.scale[0]) * zoom}
                            y={-0.14 * zoom}
                            width={1.1 * obj.scale[0] * zoom}
                            height={0.28 * zoom}
                            fill="#0f1117"
                            stroke="#a16207"
                            strokeWidth={1}
                          />
                        )}
                      </g>
                    )}

                  {/* PROPS */}
                  {obj.category === 'prop' && (() => {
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
                        fillOpacity={0.65}
                        stroke={isSelected ? '#f59e0b' : '#cbd5e1'}
                        strokeWidth={isSelected ? 2 : 1}
                      />
                    );
                  })()}

                  {/* GRIP */}
                  {obj.category === 'grip' && (
                    <g>
                      <line
                        x1={-0.65 * zoom}
                        y1={0}
                        x2={0.65 * zoom}
                        y2={0}
                        stroke={
                          obj.subType === 'neg-fill'
                            ? '#09090b'
                            : obj.subType === 'diffusion-silk'
                            ? '#e2e8f0'
                            : '#fbbf24'
                        }
                        strokeWidth={5}
                      />
                      <line
                        x1={-0.65 * zoom}
                        y1={0}
                        x2={0.65 * zoom}
                        y2={0}
                        stroke={isSelected ? '#f59e0b' : '#94a3b8'}
                        strokeWidth={1.5}
                      />
                    </g>
                  )}

                  {/* FLOOR TAPE MARKS */}
                  {obj.category === 'mark' && (
                    <g>
                      <line
                        x1={-7}
                        y1={0}
                        x2={7}
                        y2={0}
                        stroke={
                          obj.markColor === 'red'
                            ? '#ef4444'
                            : obj.markColor === 'blue'
                            ? '#3b82f6'
                            : '#eab308'
                        }
                        strokeWidth={3}
                      />
                      <line
                        x1={0}
                        y1={0}
                        x2={0}
                        y2={8}
                        stroke={
                          obj.markColor === 'red'
                            ? '#ef4444'
                            : obj.markColor === 'blue'
                            ? '#3b82f6'
                            : '#eab308'
                        }
                        strokeWidth={3}
                      />
                    </g>
                  )}

                  {/* CAMERAS */}
                  {obj.category === 'camera' && (
                    <g>
                      {renderCameraOptics(obj)}
                      <rect
                        x={-8}
                        y={-6}
                        width={16}
                        height={12}
                        rx={2}
                        fill={isActiveCam ? '#0284c7' : '#334155'}
                        stroke={isSelected ? '#f59e0b' : isActiveCam ? '#7dd3fc' : '#94a3b8'}
                        strokeWidth={isSelected ? 2 : 1.5}
                      />
                      {/* Lens triangle */}
                      <polygon points="-5,-6 5,-6 7,-12 -7,-12" fill="#0ea5e9" />
                      {/* 180-rule side badge */}
                      {ui.show180Rule && rule180.cameraSides[obj.id] ? (
                        <circle
                          cx={11}
                          cy={-8}
                          r={4}
                          fill={rule180.cameraSides[obj.id] > 0 ? '#22c55e' : '#ef4444'}
                        />
                      ) : null}
                    </g>
                  )}

                  {/* LIGHTS */}
                  {obj.category === 'light' && (() => {
                    const hex = obj.useRgbOverride
                      ? obj.rgbColor
                      : kelvinToHex(obj.kelvin, obj.tint);
                    return (
                      <g>
                        {/* Direction rays */}
                        <line x1={0} y1={-9} x2={-7} y2={-18} stroke={hex} strokeWidth={1.2} opacity={0.7} />
                        <line x1={0} y1={-9} x2={0} y2={-20} stroke={hex} strokeWidth={1.2} opacity={0.7} />
                        <line x1={0} y1={-9} x2={7} y2={-18} stroke={hex} strokeWidth={1.2} opacity={0.7} />
                        <circle
                          cx={0}
                          cy={0}
                          r={8}
                          fill={hex}
                          stroke={isSelected ? '#f59e0b' : '#1e293b'}
                          strokeWidth={isSelected ? 2.5 : 1.5}
                        />
                      </g>
                    );
                  })()}

                  {/* ACTORS */}
                  {obj.category === 'actor' && (
                    <g>
                      {/* Shoulders oval */}
                      <ellipse
                        cx={0}
                        cy={0}
                        rx={11}
                        ry={7}
                        fill={obj.shirtColor}
                        stroke={isSelected ? '#f59e0b' : '#e2e8f0'}
                        strokeWidth={isSelected ? 2.2 : 1.2}
                      />
                      {/* Head + facing indicator (+Z) */}
                      <circle cx={0} cy={0} r={5} fill="#e0be9f" />
                      <polygon points="-3,7 3,7 0,12" fill="#f8fafc" />
                    </g>
                  )}

                  {/* Object Label (unrotated for readability) */}
                  {(obj.category === 'actor' ||
                    obj.category === 'camera' ||
                    obj.category === 'light' ||
                    isSelected) && (
                    <text
                      x={13}
                      y={4}
                      transform={`rotate(${-rotDeg})`}
                      fill={isSelected ? '#fbbf24' : '#cbd5e1'}
                      fontSize={10}
                      fontFamily="monospace"
                      pointerEvents="none"
                    >
                      {obj.name}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </g>
      </svg>
    </div>
  );
};
