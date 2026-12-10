import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, DepthOfField } from '@react-three/postprocessing';
import {
  AlertTriangle,
  Crosshair,
  Film,
  Grid3x3,
  Eye,
  Sparkles,
  Focus,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { calculateOptics, formatDistance, SENSOR_PRESETS } from '../../utils/optics';
import { detectGearInFrame } from '../../utils/smartChecks';
import { SceneContent } from '../viewport3d/SceneContent';
import { AspectRatioId, CameraSceneObject, FilmLutId } from '../../types/scene';

interface CameraSyncProps {
  activeCamera: CameraSceneObject;
  vFovDeg: number;
  anamorphic: number;
  isPlaying: boolean;
}

const ViewfinderCameraSync: React.FC<CameraSyncProps> = ({
  activeCamera,
  vFovDeg,
  anamorphic,
  isPlaying,
}) => {
  const { camera } = useThree();
  const clockRef = useRef(0);

  useFrame((_, delta) => {
    clockRef.current += delta;
    const persp = camera as THREE.PerspectiveCamera;

    // Position + optional handheld subtle procedural shake
    let sx = 0;
    let sy = 0;
    let sRotX = 0;
    let sRotY = 0;
    let sRotZ = 0;

    if (activeCamera.rig === 'handheld' && activeCamera.handheldIntensity > 0) {
      const t = clockRef.current * (isPlaying ? 1.8 : 0.9);
      const amp = activeCamera.handheldIntensity * 0.04;
      sx = Math.sin(t * 2.1) * amp + Math.cos(t * 4.7) * amp * 0.4;
      sy = Math.cos(t * 1.7) * amp + Math.sin(t * 3.9) * amp * 0.4;
      sRotX = Math.sin(t * 2.6) * amp * 0.35;
      sRotY = Math.cos(t * 1.9) * amp * 0.35;
      sRotZ = Math.sin(t * 1.4) * amp * 0.4;
    }

    persp.position.set(
      activeCamera.position[0] + sx,
      activeCamera.position[1] + sy,
      activeCamera.position[2]
    );
    persp.rotation.set(
      activeCamera.rotation[0] + sRotX,
      activeCamera.rotation[1] + sRotY,
      activeCamera.rotation[2] + sRotZ,
      'YXZ'
    );

    // Adjust vertical FOV slightly for anamorphic horizontal stretch feel
    const targetFov = Math.min(120, Math.max(8, vFovDeg / (anamorphic > 1 ? 1 + (anamorphic - 1) * 0.15 : 1)));
    if (Math.abs(persp.fov - targetFov) > 0.05) {
      persp.fov = targetFov;
      persp.updateProjectionMatrix();
    }
  });

  return null;
};

const ASPECT_NUMBERS: Record<AspectRatioId, number> = {
  '2.39:1': 2.39,
  '1.85:1': 1.85,
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '9:16': 9 / 16,
};

interface ViewfinderCanvasProps {
  canvasRef?: React.MutableRefObject<HTMLCanvasElement | null>;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

export const ViewfinderCanvas: React.FC<ViewfinderCanvasProps> = ({
  canvasRef,
  isExpanded,
  onToggleExpand,
}) => {
  const objects = useSceneStore((s) => s.objects);
  const activeCameraId = useSceneStore((s) => s.activeCameraId);
  const viewfinder = useSceneStore((s) => s.viewfinder);
  const isPlaying = useSceneStore((s) => s.timeline.isPlaying);
  const setActiveCamera = useSceneStore((s) => s.setActiveCamera);
  const updateObject = useSceneStore((s) => s.updateObject);
  const updateViewfinder = useSceneStore((s) => s.updateViewfinder);

  const [focusFlash, setFocusFlash] = useState<string | null>(null);

  const cameras = useMemo(
    () => objects.filter((o): o is CameraSceneObject => o.category === 'camera'),
    [objects]
  );

  const activeCamera = useMemo(
    () => cameras.find((c) => c.id === activeCameraId) ?? cameras[0] ?? null,
    [cameras, activeCameraId]
  );

  const optics = useMemo(() => {
    if (!activeCamera) return null;
    return calculateOptics(
      activeCamera.sensor,
      activeCamera.focalLength,
      activeCamera.tStop,
      activeCamera.focusDistance,
      activeCamera.anamorphic
    );
  }, [activeCamera]);

  const gearInFrame = useMemo(
    () => detectGearInFrame(objects, activeCamera, ASPECT_NUMBERS[viewfinder.aspectRatio] || 16 / 9),
    [objects, activeCamera, viewfinder.aspectRatio]
  );

  const handleFocusClick = (worldPoint: THREE.Vector3) => {
    if (!activeCamera) return;
    const camPos = new THREE.Vector3(...activeCamera.position);
    const dist = Math.max(0.3, Math.min(50, Number(camPos.distanceTo(worldPoint).toFixed(2))));
    updateObject<CameraSceneObject>(activeCamera.id, { focusDistance: dist });
    setFocusFlash(`${dist.toFixed(2)}m`);
    window.setTimeout(() => setFocusFlash(null), 900);
  };

  const lutClass = viewfinder.falseColor
    ? 'lut-false-color'
    : `lut-${viewfinder.lut}`;

  // Calculate letterbox / pillarbox matte percentages relative to 16:9 container
  const targetAspect = ASPECT_NUMBERS[viewfinder.aspectRatio];
  const containerAspect = 16 / 9;
  const letterboxPct =
    viewfinder.showMattes && targetAspect > containerAspect
      ? Math.max(0, ((1 - containerAspect / targetAspect) / 2) * 100)
      : 0;
  const pillarboxPct =
    viewfinder.showMattes && targetAspect < containerAspect
      ? Math.max(0, ((1 - targetAspect / containerAspect) / 2) * 100)
      : 0;

  if (!activeCamera || !optics) {
    return (
      <div className="w-full h-full bg-zinc-950 flex items-center justify-center text-xs text-zinc-500 font-mono">
        No Camera in Scene — Spawn a Cinema Camera from Inventory
      </div>
    );
  }

  const sensorSpec = SENSOR_PRESETS[activeCamera.sensor];
  const worldFocusRange = Number.isFinite(optics.totalDofM)
    ? Math.max(0.25, Math.min(25, optics.totalDofM))
    : 20;

  return (
    <div className="relative w-full h-full bg-black flex flex-col overflow-hidden">
      {/* Top Viewfinder Monitoring Bar */}
      <div className="flex items-center justify-between px-2.5 py-1 bg-zinc-950/95 border-b border-zinc-800 text-[11px] shrink-0 gap-2 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <span className="flex items-center gap-1.5 font-mono font-semibold text-red-400">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            VF
          </span>
          <select
            value={activeCamera.id}
            onChange={(e) => setActiveCamera(e.target.value)}
            className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-0.5 text-[11px] text-zinc-200 font-mono focus:outline-none focus:border-amber-500"
          >
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={viewfinder.aspectRatio}
            onChange={(e) =>
              updateViewfinder({ aspectRatio: e.target.value as AspectRatioId })
            }
            title="Aspect Ratio Matte"
            className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-0.5 text-[11px] text-zinc-200 font-mono"
          >
            <option value="2.39:1">2.39:1</option>
            <option value="1.85:1">1.85:1</option>
            <option value="16:9">16:9</option>
            <option value="4:3">4:3</option>
            <option value="9:16">9:16</option>
          </select>

          <select
            value={viewfinder.lut}
            onChange={(e) => updateViewfinder({ lut: e.target.value as FilmLutId })}
            title="Monitoring LUT"
            className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-0.5 text-[11px] text-zinc-200 font-mono"
          >
            <option value="rec709">Rec.709</option>
            <option value="noir">Noir B&amp;W</option>
            <option value="teal-orange">Teal &amp; Orange</option>
            <option value="warm-film">Warm Film</option>
          </select>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => updateViewfinder({ dofEnabled: !viewfinder.dofEnabled })}
            title="Toggle Optical Depth of Field"
            className={`px-1.5 py-0.5 rounded font-mono text-[10px] flex items-center gap-1 ${
              viewfinder.dofEnabled
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                : 'text-zinc-400 hover:bg-zinc-800'
            }`}
          >
            <Focus className="w-3 h-3" />
            DOF
          </button>
          <button
            onClick={() => updateViewfinder({ showThirds: !viewfinder.showThirds })}
            title="Rule of Thirds"
            className={`p-1 rounded ${
              viewfinder.showThirds ? 'bg-amber-500/20 text-amber-300' : 'text-zinc-400 hover:bg-zinc-800'
            }`}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => updateViewfinder({ showCrosshair: !viewfinder.showCrosshair })}
            title="Center Crosshair"
            className={`p-1 rounded ${
              viewfinder.showCrosshair ? 'bg-amber-500/20 text-amber-300' : 'text-zinc-400 hover:bg-zinc-800'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => updateViewfinder({ filmGrain: !viewfinder.filmGrain })}
            title="Film Grain"
            className={`p-1 rounded ${
              viewfinder.filmGrain ? 'bg-amber-500/20 text-amber-300' : 'text-zinc-400 hover:bg-zinc-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => updateViewfinder({ falseColor: !viewfinder.falseColor })}
            title="Simulated False Color Exposure"
            className={`px-1.5 py-0.5 rounded font-mono text-[10px] flex items-center gap-1 ${
              viewfinder.falseColor
                ? 'bg-fuchsia-500/25 text-fuchsia-300 border border-fuchsia-500/50'
                : 'text-zinc-400 hover:bg-zinc-800'
            }`}
          >
            <Eye className="w-3 h-3" />
            FC
          </button>
          <button
            onClick={() => updateViewfinder({ showTelemetry: !viewfinder.showTelemetry })}
            title="Toggle Telemetry HUD"
            className={`p-1 rounded ${
              viewfinder.showTelemetry ? 'bg-amber-500/20 text-amber-300' : 'text-zinc-400 hover:bg-zinc-800'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
          </button>
          {onToggleExpand && (
            <button
              onClick={onToggleExpand}
              title={isExpanded ? 'Dock Viewfinder' : 'Expand Viewfinder'}
              className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Live Optical Canvas Container */}
      <div className="relative flex-1 w-full h-full bg-black overflow-hidden cursor-crosshair">
        <div className={`w-full h-full ${lutClass}`}>
          <Canvas
            shadows
            dpr={[1, 1.5]}
            gl={{ preserveDrawingBuffer: true, antialias: true }}
            onCreated={({ gl }) => {
              if (canvasRef) canvasRef.current = gl.domElement;
            }}
            camera={{ fov: optics.vFovDeg, near: 0.1, far: 150 }}
          >
            <ViewfinderCameraSync
              activeCamera={activeCamera}
              vFovDeg={optics.vFovDeg}
              anamorphic={activeCamera.anamorphic}
              isPlaying={isPlaying}
            />
            <SceneContent mode="viewfinder" onFocusClick={handleFocusClick} />

            {viewfinder.dofEnabled && optics.bokehScale > 0.15 && (
              <EffectComposer multisampling={0}>
                <DepthOfField
                  worldFocusDistance={activeCamera.focusDistance}
                  worldFocusRange={worldFocusRange}
                  bokehScale={optics.bokehScale}
                />
              </EffectComposer>
            )}
          </Canvas>
        </div>

        {/* Film Grain Overlay */}
        {viewfinder.filmGrain && (
          <div className="absolute inset-0 pointer-events-none film-grain-overlay opacity-70" />
        )}

        {/* Aspect Ratio Mattes */}
        {letterboxPct > 0 && (
          <>
            <div
              className="absolute top-0 left-0 right-0 bg-black/95 pointer-events-none transition-all"
              style={{ height: `${letterboxPct}%` }}
            />
            <div
              className="absolute bottom-0 left-0 right-0 bg-black/95 pointer-events-none transition-all"
              style={{ height: `${letterboxPct}%` }}
            />
          </>
        )}
        {pillarboxPct > 0 && (
          <>
            <div
              className="absolute top-0 bottom-0 left-0 bg-black/95 pointer-events-none transition-all"
              style={{ width: `${pillarboxPct}%` }}
            />
            <div
              className="absolute top-0 bottom-0 right-0 bg-black/95 pointer-events-none transition-all"
              style={{ width: `${pillarboxPct}%` }}
            />
          </>
        )}

        {/* Rule of Thirds Grid */}
        {viewfinder.showThirds && (
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-1/3 left-0 right-0 h-px bg-white/20" />
            <div className="absolute top-2/3 left-0 right-0 h-px bg-white/20" />
            <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/20" />
            <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/20" />
          </div>
        )}

        {/* Center Crosshair */}
        {viewfinder.showCrosshair && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="relative w-8 h-8">
              <div className="absolute top-1/2 left-0 right-0 h-px bg-amber-400/75" />
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-amber-400/75" />
            </div>
          </div>
        )}

        {/* Click-to-Focus Flash Feedback */}
        {focusFlash && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded bg-emerald-500/90 text-zinc-950 font-mono text-xs font-bold shadow-lg pointer-events-none">
            AF LOCKED • {focusFlash}
          </div>
        )}

        {/* Gear-in-Frame Warning Badge */}
        {gearInFrame.length > 0 && (
          <div
            title={gearInFrame.map((g) => `${g.name} (${g.distance.toFixed(1)}m)`).join(', ')}
            className="absolute top-2.5 right-2.5 px-2 py-1 rounded bg-amber-500/20 border border-amber-500/70 backdrop-blur-sm text-amber-200 font-mono text-[10px] flex items-center gap-1.5 pointer-events-none"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span>
              GEAR IN FRAME ({gearInFrame.length}): {gearInFrame[0].name}
              {gearInFrame.length > 1 ? ` +${gearInFrame.length - 1}` : ''}
            </span>
          </div>
        )}

        {/* Live Telemetry Readout */}
        {viewfinder.showTelemetry && (
          <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between px-2 py-1 rounded bg-black/65 backdrop-blur-sm text-[10px] font-mono text-zinc-200 pointer-events-none">
            <div className="flex items-center gap-3">
              <span className="text-amber-400 font-semibold">
                {activeCamera.focalLength}mm
                {activeCamera.anamorphic > 1 ? ` ${activeCamera.anamorphic}x` : ''}
              </span>
              <span>T/{activeCamera.tStop}</span>
              <span className="text-zinc-400">{sensorSpec.shortName}</span>
            </div>
            <div className="flex items-center gap-3">
              <span>
                FOCUS: <strong className="text-emerald-400">{formatDistance(activeCamera.focusDistance)}</strong>
              </span>
              <span className="text-zinc-300">
                DOF: {formatDistance(optics.nearLimitM)}–{formatDistance(optics.farLimitM)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
