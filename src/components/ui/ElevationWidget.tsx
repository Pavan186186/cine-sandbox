import React, { useMemo, useRef, useState } from 'react';
import { Lock, Unlock, X } from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { ActorSceneObject, CameraSceneObject, LightSceneObject } from '../../types/scene';

const MIN_H = 0.3;
const MAX_H = 4.5;
const SVG_W = 290;
const SVG_H = 148;
const PAD_TOP = 14;
const PAD_BOTTOM = 16;
const PLOT_H = SVG_H - PAD_TOP - PAD_BOTTOM;

function heightToY(meters: number): number {
  const clamped = Math.max(MIN_H, Math.min(MAX_H, meters));
  const norm = (clamped - MIN_H) / (MAX_H - MIN_H);
  return PAD_TOP + (1 - norm) * PLOT_H;
}

function yToHeight(y: number): number {
  const norm = 1 - (y - PAD_TOP) / PLOT_H;
  const raw = MIN_H + norm * (MAX_H - MIN_H);
  return Math.max(MIN_H, Math.min(MAX_H, Number(raw.toFixed(2))));
}

export const ElevationWidget: React.FC = () => {
  const objects = useSceneStore((s) => s.objects);
  const selectedId = useSceneStore((s) => s.selectedId);
  const showElevation = useSceneStore((s) => s.ui.showElevationWidget);
  const autoTargetLock = useSceneStore((s) => s.ui.autoTargetLock);
  const updateObject = useSceneStore((s) => s.updateObject);
  const updateUI = useSceneStore((s) => s.updateUI);
  const pushHistory = useSceneStore((s) => s.pushHistory);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragMode, setDragMode] = useState<'height' | 'tilt' | null>(null);

  const selectedObj = useMemo(() => {
    const o = objects.find((item) => item.id === selectedId);
    if (!o || (o.category !== 'camera' && o.category !== 'light')) return null;
    return o as CameraSceneObject | LightSceneObject;
  }, [objects, selectedId]);

  // Find nearest Actor to show as reference silhouette & Auto-Target Lock subject
  const nearestActor = useMemo(() => {
    if (!selectedObj) return null;
    const actors = objects.filter((o): o is ActorSceneObject => o.category === 'actor' && o.visible);
    if (actors.length === 0) return null;
    let best = actors[0];
    let bestDist = Infinity;
    for (const a of actors) {
      const d = Math.hypot(
        a.position[0] - selectedObj.position[0],
        a.position[2] - selectedObj.position[2]
      );
      if (d < bestDist) {
        bestDist = d;
        best = a;
      }
    }
    return { actor: best, dist: Math.max(0.8, bestDist) };
  }, [objects, selectedObj]);

  if (!showElevation || !selectedObj) return null;

  const isCamera = selectedObj.category === 'camera';
  const objH = Math.max(MIN_H, Math.min(MAX_H, selectedObj.position[1]));
  const pitchRad = selectedObj.rotation[0]; // +X rotation tilts camera UP in Three.js (-Z forward)
  const pitchDeg = Math.round((pitchRad * 180) / Math.PI);

  const camX = 86;
  const actorX = 236;
  const camY = heightToY(objH);
  const groundY = heightToY(MIN_H);
  const actorHeight = nearestActor?.actor.height ?? 1.8;
  const actorHeadY = heightToY(actorHeight);
  const actorEyeH = actorHeight * 0.87;

  // Tilt handle sits 58px forward along the pitch vector
  const handleDist = 58;
  const handleX = camX + Math.cos(pitchRad) * handleDist;
  const handleY = camY - Math.sin(pitchRad) * handleDist;

  const clientToSvg = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * SVG_W,
      y: ((clientY - rect.top) / rect.height) * SVG_H,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragMode) return;
    const pt = clientToSvg(e.clientX, e.clientY);

    if (dragMode === 'height') {
      const newH = yToHeight(pt.y);
      let nextRotX = selectedObj.rotation[0];
      if (autoTargetLock && nearestActor) {
        // Compute exact pitch angle to keep actor's face centered
        const dy = actorEyeH - newH;
        const targetPitch = Math.atan2(dy, nearestActor.dist);
        const maxRad = (45 * Math.PI) / 180;
        nextRotX = Math.max(-maxRad, Math.min(maxRad, Number(targetPitch.toFixed(3))));
      }
      updateObject(selectedObj.id, {
        position: [selectedObj.position[0], newH, selectedObj.position[2]],
        rotation: [nextRotX, selectedObj.rotation[1], selectedObj.rotation[2]],
      });
    } else if (dragMode === 'tilt') {
      const dx = Math.max(12, pt.x - camX);
      const dy = camY - pt.y;
      const maxRad = (45 * Math.PI) / 180;
      const angle = Math.max(-maxRad, Math.min(maxRad, Math.atan2(dy, dx)));
      updateObject(selectedObj.id, {
        rotation: [Number(angle.toFixed(3)), selectedObj.rotation[1], selectedObj.rotation[2]],
      });
    }
  };

  // Beam / FOV wedge for side-profile visualization
  const wedgeSpread = isCamera ? 0.28 : 0.36;
  const wedgeLen = 152;
  const wx1 = camX + Math.cos(pitchRad + wedgeSpread) * wedgeLen;
  const wy1 = camY - Math.sin(pitchRad + wedgeSpread) * wedgeLen;
  const wx2 = camX + Math.cos(pitchRad - wedgeSpread) * wedgeLen;
  const wy2 = camY - Math.sin(pitchRad - wedgeSpread) * wedgeLen;

  return (
    <div className="w-[340px] sm:w-[380px] rounded-xl bg-[#1B1D22]/95 backdrop-blur-md border border-[#2D3039] shadow-2xl overflow-hidden select-none">
      {/* Header */}
      <div className="px-3 py-1.5 border-b border-[#2D3039] flex items-center justify-between text-[10px] uppercase tracking-wider">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[#F3F4F6]">
            {isCamera ? 'CAM' : 'LIGHT'} ELEVATION
          </span>
          <span className="font-mono tabular-nums text-[#F5B82E]">
            {objH.toFixed(2)}m · {pitchDeg > 0 ? `+${pitchDeg}°` : `${pitchDeg}°`}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => updateUI({ autoTargetLock: !autoTargetLock })}
            title="Auto-Target Lock: keeps Actor's face centered when dragging height"
            className={`px-1.5 py-0.5 rounded flex items-center gap-1 font-mono text-[9px] border transition-colors ${
              autoTargetLock
                ? 'bg-[#34D399]/15 border-[#34D399]/60 text-[#34D399]'
                : 'bg-[#131417] border-[#2D3039] text-[#8B919E]'
            }`}
          >
            {autoTargetLock ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
            LOCK
          </button>
          <button
            onClick={() => updateUI({ showElevationWidget: false })}
            className="text-[#8B919E] hover:text-[#F3F4F6]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Side-Profile Canvas */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="w-full h-[142px] bg-[#131417]"
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDragMode(null)}
        onPointerLeave={() => setDragMode(null)}
      >
        {/* Vertical Ruler Ticks */}
        {[
          { m: 4.5, label: '4.5m CRANE' },
          { m: 3.0, label: '3.0m' },
          { m: 1.6, label: '1.6m EYE' },
          { m: 0.3, label: '0.3m GND' },
        ].map((tick) => {
          const ty = heightToY(tick.m);
          return (
            <g key={tick.m}>
              <line
                x1={56}
                y1={ty}
                x2={SVG_W - 10}
                y2={ty}
                stroke="#2D3039"
                strokeWidth={tick.m === 0.3 ? 1.4 : 0.8}
                strokeDasharray={tick.m === 0.3 ? undefined : '3 3'}
              />
              <text
                x={50}
                y={ty + 3}
                textAnchor="end"
                fill="#8B919E"
                fontSize={8}
                fontFamily="ui-monospace, monospace"
              >
                {tick.label}
              </text>
            </g>
          );
        })}

        {/* Vertical Rail */}
        <line x1={camX} y1={PAD_TOP} x2={camX} y2={groundY} stroke="#2D3039" strokeWidth={1.5} />

        {/* Side-Profile FOV / Light Cone */}
        <polygon
          points={`${camX},${camY} ${wx1},${wy1} ${wx2},${wy2}`}
          fill={isCamera ? 'rgba(56, 189, 248, 0.16)' : 'rgba(245, 184, 46, 0.16)'}
          stroke={isCamera ? 'rgba(56, 189, 248, 0.45)' : 'rgba(245, 184, 46, 0.45)'}
          strokeWidth={1}
          pointerEvents="none"
        />

        {/* Nearest Actor Silhouette (1.8m reference) */}
        <g pointerEvents="none" opacity={0.85}>
          {/* Head */}
          <circle
            cx={actorX}
            cy={actorHeadY + 6}
            r={5.5}
            fill="#2D3039"
            stroke="#8B919E"
            strokeWidth={1}
          />
          {/* Body silhouette */}
          <path
            d={`M ${actorX - 7} ${actorHeadY + 13} Q ${actorX} ${actorHeadY + 11} ${
              actorX + 7
            } ${actorHeadY + 13} L ${actorX + 5} ${groundY} L ${actorX - 5} ${groundY} Z`}
            fill="#2D3039"
            stroke="#8B919E"
            strokeWidth={1}
          />
          <text
            x={actorX}
            y={actorHeadY - 4}
            textAnchor="middle"
            fill="#8B919E"
            fontSize={8}
            fontFamily="ui-monospace, monospace"
          >
            {nearestActor ? `${nearestActor.actor.name.toUpperCase()} (${actorHeight.toFixed(1)}m)` : 'ACTOR 1.8m'}
          </text>
        </g>

        {/* Center Sightline + Draggable Gaffer Yellow Tilt Handle */}
        <line
          x1={camX}
          y1={camY}
          x2={handleX}
          y2={handleY}
          stroke="#F5B82E"
          strokeWidth={1.5}
          strokeDasharray="3 2"
          pointerEvents="none"
        />
        <g
          transform={`translate(${handleX}, ${handleY})`}
          className="cursor-ns-resize"
          onPointerDown={(e) => {
            e.stopPropagation();
            pushHistory();
            svgRef.current?.setPointerCapture(e.pointerId);
            setDragMode('tilt');
          }}
        >
          <circle r={11} fill="transparent" />
          <circle r={5} fill="#F5B82E" stroke="#131417" strokeWidth={1.6} />
        </g>

        {/* Draggable Camera / Light Height Node */}
        <g
          transform={`translate(${camX}, ${camY}) rotate(${-pitchDeg})`}
          className="cursor-ns-resize"
          onPointerDown={(e) => {
            e.stopPropagation();
            pushHistory();
            svgRef.current?.setPointerCapture(e.pointerId);
            setDragMode('height');
          }}
        >
          <circle r={14} fill="transparent" />
          <rect
            x={-9}
            y={-6}
            width={18}
            height={12}
            rx={2.5}
            fill="#1B1D22"
            stroke={isCamera ? '#38BDF8' : '#F5B82E'}
            strokeWidth={1.8}
          />
          <polygon
            points="9,-4 15,-6 15,6 9,4"
            fill={isCamera ? '#38BDF8' : '#F5B82E'}
          />
        </g>
      </svg>
    </div>
  );
};
