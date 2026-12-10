import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Image as ImageIcon,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { calculateOptics, formatDistance, SENSOR_PRESETS } from '../../utils/optics';
import { detectGearInFrame } from '../../utils/smartChecks';
import { fetchFreeStreetPhoto, FreeStreetPhoto } from '../../utils/streetViewFree';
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
  const mapMode = useSceneStore((s) => s.ui.mapMode);
  const location = useSceneStore((s) => s.ui.location);
  const isPlaying = useSceneStore((s) => s.timeline.isPlaying);
  const setActiveCamera = useSceneStore((s) => s.setActiveCamera);
  const updateObject = useSceneStore((s) => s.updateObject);
  const updateViewfinder = useSceneStore((s) => s.updateViewfinder);

  const [focusFlash, setFocusFlash] = useState<string | null>(null);
  const [streetPhotoEnabled, setStreetPhotoEnabled] = useState(false);
  const [streetPhoto, setStreetPhoto] = useState<FreeStreetPhoto | null>(null);
  const [streetPhotoStatus, setStreetPhotoStatus] = useState<string | null>(null);

  const cameras = useMemo(
    () => objects.filter((o): o is CameraSceneObject => o.category === 'camera'),
    [objects]
  );

  const activeCamera = useMemo(
    () => cameras.find((c) => c.id === activeCameraId) ?? cameras[0] ?? null,
    [cameras, activeCameraId]
  );

  // Fetch free KartaView street-level photo when toggled on in Real Location mode
  useEffect(() => {
    if (!streetPhotoEnabled || mapMode !== 'satellite' || !activeCamera) {
      setStreetPhoto(null);
      setStreetPhotoStatus(null);
      return;
    }

    let cancelled = false;
    setStreetPhotoStatus('Searching street photo...');

    const metersPerDegLng = 111320 * Math.cos((location.lat * Math.PI) / 180);
    const camLat = location.lat - activeCamera.position[2] / 110574;
    const camLng = location.lng + activeCamera.position[0] / metersPerDegLng;
    // Camera faces -Z (North = 0°) when rotation[1] = 0; positive rotation[1] turns left (CCW)
    const headingDeg = (((-activeCamera.rotation[1] * 180) / Math.PI) % 360 + 360) % 360;

    const timer = window.setTimeout(() => {
      fetchFreeStreetPhoto(camLat, camLng, headingDeg).then((photo) => {
        if (cancelled) return;
        if (photo) {
          setStreetPhoto(photo);
          setStreetPhotoStatus(null);
        } else {
          setStreetPhoto(null);
          setStreetPhotoStatus('No street photo here — using 3D Street');
        }
      });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    streetPhotoEnabled,
    mapMode,
    location.lat,
    location.lng,
    activeCamera?.position[0],
    activeCamera?.position[2],
    activeCamera?.rotation[1],
  ]);

  const hasStreetPhotoBackdrop = streetPhotoEnabled && mapMode === 'satellite' && !!streetPhoto;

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
    <div className="relative w-full h-full bg-[#1B1D22] flex flex-col overflow-hidden p-1.5 rounded-xl">
      {/* SmallHD Hardware Top Bezel */}
      <div className="flex items-center justify-between px-2 py-1 bg-[#131417] border border-[#2D3039] border-b-0 rounded-t-lg text-[10px] shrink-0 gap-2 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <span className="flex items-center gap-1.5 font-mono font-bold text-[#E5484D] tracking-wider">
            <span className="w-2 h-2 rounded-full bg-[#E5484D] animate-pulse" />
            REC
          </span>
          <select
            value={activeCamera.id}
            onChange={(e) => setActiveCamera(e.target.value)}
            className="bg-[#1B1D22] border border-[#2D3039] rounded px-1.5 py-0.5 text-[10px] text-[#F3F4F6] font-mono uppercase focus:outline-none focus:border-[#F5B82E]"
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
            className="bg-[#1B1D22] border border-[#2D3039] rounded px-1.5 py-0.5 text-[10px] text-[#F3F4F6] font-mono tabular-nums"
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
            className="bg-[#1B1D22] border border-[#2D3039] rounded px-1.5 py-0.5 text-[10px] text-[#8B919E] font-mono"
          >
            <option value="rec709">Rec.709</option>
            <option value="noir">Noir B&amp;W</option>
            <option value="teal-orange">Teal &amp; Orange</option>
            <option value="warm-film">Warm Film</option>
          </select>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {mapMode === 'satellite' && (
            <button
              onClick={() => setStreetPhotoEnabled((v) => !v)}
              title="Toggle Free Street-Level Photo Backdrop (KartaView)"
              className={`px-1.5 py-0.5 rounded font-mono text-[9px] flex items-center gap-1 ${
                streetPhotoEnabled
                  ? 'bg-[#38BDF8]/20 text-[#38BDF8] border border-[#38BDF8]/60'
                  : 'text-[#8B919E] hover:bg-[#2D3039]'
              }`}
            >
              <ImageIcon className="w-2.5 h-2.5" />
              STREET
            </button>
          )}
          <button
            onClick={() => updateViewfinder({ dofEnabled: !viewfinder.dofEnabled })}
            title="Toggle Optical Depth of Field"
            className={`px-1.5 py-0.5 rounded font-mono text-[9px] flex items-center gap-1 ${
              viewfinder.dofEnabled
                ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/50'
                : 'text-[#8B919E] hover:bg-[#2D3039]'
            }`}
          >
            <Focus className="w-2.5 h-2.5" />
            DOF
          </button>
          <button
            onClick={() => updateViewfinder({ showThirds: !viewfinder.showThirds })}
            title="Rule of Thirds"
            className={`p-1 rounded ${
              viewfinder.showThirds ? 'bg-[#F5B82E]/20 text-[#F5B82E]' : 'text-[#8B919E] hover:bg-[#2D3039]'
            }`}
          >
            <Grid3x3 className="w-3 h-3" />
          </button>
          <button
            onClick={() => updateViewfinder({ showCrosshair: !viewfinder.showCrosshair })}
            title="Center Crosshair"
            className={`p-1 rounded ${
              viewfinder.showCrosshair ? 'bg-[#F5B82E]/20 text-[#F5B82E]' : 'text-[#8B919E] hover:bg-[#2D3039]'
            }`}
          >
            <Crosshair className="w-3 h-3" />
          </button>
          <button
            onClick={() => updateViewfinder({ filmGrain: !viewfinder.filmGrain })}
            title="Film Grain"
            className={`p-1 rounded ${
              viewfinder.filmGrain ? 'bg-[#F5B82E]/20 text-[#F5B82E]' : 'text-[#8B919E] hover:bg-[#2D3039]'
            }`}
          >
            <Sparkles className="w-3 h-3" />
          </button>
          <button
            onClick={() => updateViewfinder({ falseColor: !viewfinder.falseColor })}
            title="Simulated False Color Exposure"
            className={`px-1.5 py-0.5 rounded font-mono text-[9px] flex items-center gap-1 ${
              viewfinder.falseColor
                ? 'bg-fuchsia-500/25 text-fuchsia-300 border border-fuchsia-500/50'
                : 'text-[#8B919E] hover:bg-[#2D3039]'
            }`}
          >
            <Eye className="w-2.5 h-2.5" />
            FC
          </button>
          <button
            onClick={() => updateViewfinder({ showTelemetry: !viewfinder.showTelemetry })}
            title="Toggle Telemetry HUD"
            className={`p-1 rounded ${
              viewfinder.showTelemetry ? 'bg-[#F5B82E]/20 text-[#F5B82E]' : 'text-[#8B919E] hover:bg-[#2D3039]'
            }`}
          >
            <Film className="w-3 h-3" />
          </button>
          {onToggleExpand && (
            <button
              onClick={onToggleExpand}
              title={isExpanded ? 'Dock Monitor' : 'Expand Monitor'}
              className="p-1 rounded text-[#8B919E] hover:text-[#F3F4F6] hover:bg-[#2D3039]"
            >
              {isExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            </button>
          )}
        </div>
      </div>

      {/* Live Optical Canvas Screen */}
      <div className="relative flex-1 w-full h-full bg-black border-x border-[#2D3039] overflow-hidden cursor-crosshair">
        {/* Optional Free KartaView Real Street-Level Photo Backdrop */}
        {hasStreetPhotoBackdrop && streetPhoto && (
          <img
            src={streetPhoto.url}
            alt="Street level backdrop"
            className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${lutClass}`}
          />
        )}

        <div className={`relative w-full h-full ${lutClass}`}>
          <Canvas
            shadows
            dpr={[1, 1.5]}
            gl={{ alpha: true, preserveDrawingBuffer: true, antialias: true }}
            onCreated={({ gl }) => {
              if (canvasRef) canvasRef.current = gl.domElement;
            }}
            camera={{ fov: optics.vFovDeg, near: 0.1, far: 300 }}
          >
            <ViewfinderCameraSync
              activeCamera={activeCamera}
              vFovDeg={optics.vFovDeg}
              anamorphic={activeCamera.anamorphic}
              isPlaying={isPlaying}
            />
            <SceneContent
              mode="viewfinder"
              onFocusClick={handleFocusClick}
              hasStreetPhotoBackdrop={hasStreetPhotoBackdrop}
            />

            {!hasStreetPhotoBackdrop && viewfinder.dofEnabled && optics.bokehScale > 0.15 && (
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

        {/* Street Photo Status Pill */}
        {streetPhotoStatus && (
          <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#1B1D22]/90 border border-[#2D3039] text-[9px] font-mono text-[#8B919E] pointer-events-none">
            {streetPhotoStatus}
          </div>
        )}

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

        {/* Live Telemetry Readout (SmallHD Bottom Status Bar) */}
      </div>
      {viewfinder.showTelemetry && (
        <div className="flex items-center justify-between px-2.5 py-1 bg-[#131417] border border-[#2D3039] border-t-0 rounded-b-lg text-[10px] font-mono tabular-nums text-[#F3F4F6] shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-[#F5B82E] font-semibold">
              {activeCamera.focalLength}mm
              {activeCamera.anamorphic > 1 ? ` ${activeCamera.anamorphic}x` : ''}
            </span>
            <span className="text-[#8B919E]">·</span>
            <span>T/{activeCamera.tStop}</span>
            <span className="text-[#8B919E]">·</span>
            <span className="text-[#8B919E]">{sensorSpec.shortName}</span>
          </div>
          <div className="flex items-center gap-2">
            <span>
              FOCUS{' '}
              <strong className="text-[#34D399]">{formatDistance(activeCamera.focusDistance)}</strong>
            </span>
            <span className="hidden sm:inline text-[#8B919E]">
              ({formatDistance(optics.nearLimitM)}–{formatDistance(optics.farLimitM)})
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
