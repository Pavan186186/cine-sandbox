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
  Gamepad2,
  Circle,
  Square,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import {
  ASPECT_FORMATS,
  calculateOptics,
  formatDistance,
  SENSOR_PRESETS,
} from '../../utils/optics';
import { detectGearInFrame } from '../../utils/smartChecks';
import { fetchFreeStreetPhoto, FreeStreetPhoto } from '../../utils/streetViewFree';
import { playSfx } from '../../utils/sfx';
import { drawAspectMattes, getLutCanvasFilter } from '../../utils/exports';
import { SceneContent } from '../viewport3d/SceneContent';
import { FalseColorEffect } from './FalseColorEffect';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';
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

    const targetFov = Math.min(
      120,
      Math.max(8, vFovDeg / (anamorphic > 1 ? 1 + (anamorphic - 1) * 0.15 : 1))
    );
    if (Math.abs(persp.fov - targetFov) > 0.05) {
      persp.fov = targetFov;
      persp.updateProjectionMatrix();
    }
  });

  return null;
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
  const proMode = useSceneStore((s) => s.ui.proMode);
  const soundEnabled = useSceneStore((s) => s.ui.soundEnabled);
  const location = useSceneStore((s) => s.ui.location);
  const shotName = useSceneStore((s) => s.ui.shotName);
  const isPlaying = useSceneStore((s) => s.timeline.isPlaying);
  const setActiveCamera = useSceneStore((s) => s.setActiveCamera);
  const updateObject = useSceneStore((s) => s.updateObject);
  const updateViewfinder = useSceneStore((s) => s.updateViewfinder);

  const [focusFlash, setFocusFlash] = useState<string | null>(null);
  const [streetPhotoEnabled, setStreetPhotoEnabled] = useState(false);
  const [streetPhoto, setStreetPhoto] = useState<FreeStreetPhoto | null>(null);
  const [streetPhotoStatus, setStreetPhotoStatus] = useState<string | null>(null);

  // Game-like WASD Walk Camera Mode
  const [walkMode, setWalkMode] = useState(false);
  const keysHeldRef = useRef<Set<string>>(new Set());
  const lookDragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  // 24fps WebM Animatic Recorder
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordRafRef = useRef<number>(0);
  const chunksRef = useRef<Blob[]>([]);
  const localCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const cameras = useMemo(
    () => objects.filter((o): o is CameraSceneObject => o.category === 'camera'),
    [objects]
  );

  const activeCamera = useMemo(
    () => cameras.find((c) => c.id === activeCameraId) ?? cameras[0] ?? null,
    [cameras, activeCameraId]
  );

  // WASD + Q/E + Arrow keys game-style camera piloting loop
  useEffect(() => {
    if (!walkMode || !activeCamera) return;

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
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keysHeldRef.current.add(k);
      } else if (k === 'escape') {
        setWalkMode(false);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const keys = keysHeldRef.current;

      if (keys.size > 0) {
        const state = useSceneStore.getState();
        const cam = state.objects.find(
          (o): o is CameraSceneObject => o.id === state.activeCameraId && o.category === 'camera'
        );
        if (cam) {
          const speed = 3.2 * dt;
          const turnSpeed = 1.4 * dt;
          let [x, y, z] = cam.position;
          let [rx, ry, rz] = cam.rotation;

          if (keys.has('arrowleft')) ry += turnSpeed;
          if (keys.has('arrowright')) ry -= turnSpeed;
          if (keys.has('arrowup')) rx = Math.min(0.75, rx + turnSpeed * 0.7);
          if (keys.has('arrowdown')) rx = Math.max(-0.75, rx - turnSpeed * 0.7);

          const fwdX = -Math.sin(ry);
          const fwdZ = -Math.cos(ry);
          const rightX = Math.cos(ry);
          const rightZ = -Math.sin(ry);

          if (keys.has('w')) {
            x += fwdX * speed;
            z += fwdZ * speed;
          }
          if (keys.has('s')) {
            x -= fwdX * speed;
            z -= fwdZ * speed;
          }
          if (keys.has('d')) {
            x += rightX * speed;
            z += rightZ * speed;
          }
          if (keys.has('a')) {
            x -= rightX * speed;
            z -= rightZ * speed;
          }
          if (keys.has('e')) y = Math.min(4.5, y + speed * 0.7);
          if (keys.has('q')) y = Math.max(0.3, y - speed * 0.7);

          state.updateObject<CameraSceneObject>(cam.id, {
            position: [Number(x.toFixed(3)), Number(y.toFixed(3)), Number(z.toFixed(3))],
            rotation: [Number(rx.toFixed(3)), Number(ry.toFixed(3)), rz],
          });
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      keysHeldRef.current.clear();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [walkMode, activeCamera?.id]);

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

  const toggleRecording = () => {
    const srcCanvas = localCanvasRef.current;
    if (!srcCanvas) return;

    if (isRecording && recorderRef.current) {
      cancelAnimationFrame(recordRafRef.current);
      recorderRef.current.stop();
      setIsRecording(false);
      playSfx('tick', soundEnabled);
      return;
    }

    try {
      // Composite live frames onto an offscreen 2D canvas so LUTs & Aspect Mattes are baked into the .webm!
      const comp = document.createElement('canvas');
      comp.width = Math.max(960, srcCanvas.width || 960);
      comp.height = Math.round((comp.width * (srcCanvas.height || 540)) / (srcCanvas.width || 960));
      const ctx = comp.getContext('2d');
      if (!ctx) return;

      const drawFrame = () => {
        const vf = useSceneStore.getState().viewfinder;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, comp.width, comp.height);
        ctx.filter = vf.falseColor ? 'none' : getLutCanvasFilter(vf.lut);
        ctx.drawImage(srcCanvas, 0, 0, comp.width, comp.height);
        ctx.filter = 'none';
        if (vf.showMattes) {
          drawAspectMattes(ctx, comp.width, comp.height, vf.aspectRatio);
        }
        recordRafRef.current = requestAnimationFrame(drawFrame);
      };
      drawFrame();

      const stream = comp.captureStream(24);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        cancelAnimationFrame(recordRafRef.current);
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const safe = (shotName || 'animatic').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        a.href = url;
        a.download = `${safe}-24fps.webm`;
        a.click();
        URL.revokeObjectURL(url);
      };
      rec.start();
      recorderRef.current = rec;
      setIsRecording(true);
      playSfx('shutter', soundEnabled);
    } catch {
      cancelAnimationFrame(recordRafRef.current);
      setIsRecording(false);
    }
  };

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

  const formatSpec = ASPECT_FORMATS[viewfinder.aspectRatio] || ASPECT_FORMATS['16:9'];

  const gearInFrame = useMemo(
    () => detectGearInFrame(objects, activeCamera, formatSpec.ratio),
    [objects, activeCamera, formatSpec.ratio]
  );

  const handleFocusClick = (worldPoint: THREE.Vector3) => {
    if (!activeCamera || walkMode) return;
    const camPos = new THREE.Vector3(...activeCamera.position);
    const dist = Math.max(0.3, Math.min(50, Number(camPos.distanceTo(worldPoint).toFixed(2))));
    updateObject<CameraSceneObject>(activeCamera.id, { focusDistance: dist });
    playSfx('shutter', soundEnabled);
    setFocusFlash(`${dist.toFixed(2)}m`);
    window.setTimeout(() => setFocusFlash(null), 900);
  };

  // False Color is now a real GLSL IRE shader inside EffectComposer, so CSS only handles LUTs!
  const lutClass = viewfinder.falseColor ? 'lut-rec709' : `lut-${viewfinder.lut}`;

  const containerAspect = 16 / 9;
  const letterboxPct =
    viewfinder.showMattes && formatSpec.ratio > containerAspect
      ? Math.max(0, ((1 - containerAspect / formatSpec.ratio) / 2) * 100)
      : 0;
  const pillarboxPct =
    viewfinder.showMattes && formatSpec.ratio < containerAspect
      ? Math.max(0, ((1 - formatSpec.ratio / containerAspect) / 2) * 100)
      : 0;

  if (!activeCamera || !optics) {
    return (
      <div className="w-full h-full bg-[#181A20] flex items-center justify-center text-xs text-[#9CA3AF]">
        Drop a Camera (key 2) to start the live Viewfinder
      </div>
    );
  }

  const sensorSpec = SENSOR_PRESETS[activeCamera.sensor] || SENSOR_PRESETS['super-35'];
  const worldFocusRange = Number.isFinite(optics.totalDofM)
    ? Math.max(0.25, Math.min(25, optics.totalDofM))
    : 20;

  return (
    <div className="relative w-full h-full bg-[#1E2028] flex flex-col overflow-hidden p-1.5 rounded-2xl">
      {/* Tactile Field Monitor Top Bezel */}
      <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#15171D] border border-[#313543] border-b-0 rounded-t-xl text-[11px] shrink-0 gap-2 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={toggleRecording}
            title={isRecording ? 'Stop & Download 24fps WebM Clip' : 'Record 24fps Animatic Video (.webm)'}
            className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold flex items-center gap-1 transition-all ${
              isRecording
                ? 'bg-[#EF4444] text-white shadow-sm shadow-red-500/40'
                : 'bg-[#EF4444]/15 text-[#F87171] hover:bg-[#EF4444]/25 border border-[#EF4444]/40'
            }`}
          >
            {isRecording ? (
              <Square className="w-2.5 h-2.5 fill-current" />
            ) : (
              <Circle className="w-2 h-2 fill-current animate-pulse" />
            )}
            {isRecording ? 'STOP' : 'REC'}
          </button>

          <select
            value={activeCamera.id}
            onChange={(e) => setActiveCamera(e.target.value)}
            className="bg-[#232630] border border-[#363B4B] rounded-md px-1.5 py-0.5 text-[11px] text-[#F3F4F6] font-semibold focus:outline-none focus:border-[#38BDF8]"
          >
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={viewfinder.aspectRatio}
            onChange={(e) => {
              playSfx('tick', soundEnabled);
              updateViewfinder({ aspectRatio: e.target.value as AspectRatioId });
            }}
            title="Delivery Format / Resolution Gate"
            className="bg-[#232630] border border-[#363B4B] rounded-md px-1.5 py-0.5 text-[11px] text-[#38BDF8] font-mono font-semibold"
          >
            {Object.values(ASPECT_FORMATS).map((fmt) => (
              <option key={fmt.id} value={fmt.id}>
                {fmt.shortLabel}
              </option>
            ))}
          </select>

          {proMode && (
            <select
              value={viewfinder.lut}
              onChange={(e) => updateViewfinder({ lut: e.target.value as FilmLutId })}
              title="Monitoring LUT"
              className="bg-[#232630] border border-[#363B4B] rounded-md px-1.5 py-0.5 text-[10px] text-[#FBBF24] font-medium"
            >
              <option value="rec709">Rec.709</option>
              <option value="noir">Noir B&amp;W</option>
              <option value="teal-orange">Teal &amp; Orange</option>
              <option value="warm-film">Warm Film</option>
            </select>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Game-Style WASD Walk Camera Button */}
          <button
            onClick={() => {
              playSfx('tick', soundEnabled);
              setWalkMode((w) => !w);
            }}
            title="Walk Camera like a game (WASD move, Q/E height, Drag to look)"
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold flex items-center gap-1 transition-all ${
              walkMode
                ? 'bg-[#10B981] text-[#0B120F] shadow-sm shadow-emerald-500/40'
                : 'bg-[#232630] text-[#34D399] hover:bg-[#2C303D] border border-[#363B4B]'
            }`}
          >
            <Gamepad2 className="w-3 h-3" />
            Walk
          </button>

          {mapMode === 'satellite' && (
            <button
              onClick={() => setStreetPhotoEnabled((v) => !v)}
              title="Toggle Free Street-Level Photo Backdrop (KartaView)"
              className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] flex items-center gap-1 ${
                streetPhotoEnabled
                  ? 'bg-[#38BDF8] text-[#0F172A] font-bold'
                  : 'bg-[#232630] text-[#9CA3AF] hover:text-white border border-[#363B4B]'
              }`}
            >
              <ImageIcon className="w-3 h-3" />
              Street
            </button>
          )}

          {proMode && (
            <>
              <button
                onClick={() => updateViewfinder({ dofEnabled: !viewfinder.dofEnabled })}
                title="Toggle Optical Depth of Field"
                className={`px-1.5 py-0.5 rounded-md font-mono text-[9px] flex items-center gap-1 ${
                  viewfinder.dofEnabled
                    ? 'bg-[#10B981]/20 text-[#34D399] border border-[#10B981]/50'
                    : 'text-[#9CA3AF] hover:bg-[#232630]'
                }`}
              >
                <Focus className="w-2.5 h-2.5" />
                DOF
              </button>
              <button
                onClick={() => updateViewfinder({ showThirds: !viewfinder.showThirds })}
                title="Rule of Thirds"
                className={`p-1 rounded-md ${
                  viewfinder.showThirds ? 'bg-[#F59E0B]/20 text-[#FBBF24]' : 'text-[#9CA3AF] hover:bg-[#232630]'
                }`}
              >
                <Grid3x3 className="w-3 h-3" />
              </button>
              <button
                onClick={() => updateViewfinder({ showCrosshair: !viewfinder.showCrosshair })}
                title="Center Crosshair"
                className={`p-1 rounded-md ${
                  viewfinder.showCrosshair ? 'bg-[#F59E0B]/20 text-[#FBBF24]' : 'text-[#9CA3AF] hover:bg-[#232630]'
                }`}
              >
                <Crosshair className="w-3 h-3" />
              </button>
              <button
                onClick={() => updateViewfinder({ filmGrain: !viewfinder.filmGrain })}
                title="Film Grain"
                className={`p-1 rounded-md ${
                  viewfinder.filmGrain ? 'bg-[#F59E0B]/20 text-[#FBBF24]' : 'text-[#9CA3AF] hover:bg-[#232630]'
                }`}
              >
                <Sparkles className="w-3 h-3" />
              </button>
              <button
                onClick={() => updateViewfinder({ falseColor: !viewfinder.falseColor })}
                title="Simulated False Color Exposure"
                className={`px-1.5 py-0.5 rounded-md font-mono text-[9px] flex items-center gap-1 ${
                  viewfinder.falseColor
                    ? 'bg-fuchsia-500/25 text-fuchsia-300 border border-fuchsia-500/50'
                    : 'text-[#9CA3AF] hover:bg-[#232630]'
                }`}
              >
                <Eye className="w-2.5 h-2.5" />
                FC
              </button>
              <button
                onClick={() => updateViewfinder({ showTelemetry: !viewfinder.showTelemetry })}
                title="Toggle Telemetry Bar"
                className={`p-1 rounded-md ${
                  viewfinder.showTelemetry ? 'bg-[#F59E0B]/20 text-[#FBBF24]' : 'text-[#9CA3AF] hover:bg-[#232630]'
                }`}
              >
                <Film className="w-3 h-3" />
              </button>
            </>
          )}

          {onToggleExpand && (
            <button
              onClick={() => {
                playSfx('tick', soundEnabled);
                onToggleExpand();
              }}
              title={isExpanded ? 'Dock Monitor' : 'Expand Monitor'}
              className="p-1 rounded-md bg-[#232630] text-[#F3F4F6] hover:bg-[#2F3342]"
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Live Optical Canvas Screen */}
      <div
        className={`relative flex-1 w-full h-full bg-black border-x border-[#313543] overflow-hidden ${
          walkMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
        }`}
        onPointerDown={(e) => {
          if (!walkMode) return;
          lookDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!walkMode || !lookDragRef.current.active || !activeCamera) return;
          const dx = e.clientX - lookDragRef.current.lastX;
          const dy = e.clientY - lookDragRef.current.lastY;
          lookDragRef.current.lastX = e.clientX;
          lookDragRef.current.lastY = e.clientY;
          const nextYaw = activeCamera.rotation[1] - dx * 0.005;
          const nextPitch = Math.max(-0.85, Math.min(0.85, activeCamera.rotation[0] - dy * 0.004));
          updateObject<CameraSceneObject>(activeCamera.id, {
            rotation: [Number(nextPitch.toFixed(3)), Number(nextYaw.toFixed(3)), activeCamera.rotation[2]],
          });
        }}
        onPointerUp={() => {
          lookDragRef.current.active = false;
        }}
        onWheel={(e) => {
          if (!walkMode || !activeCamera) return;
          e.stopPropagation();
          const delta = e.deltaY < 0 ? 4 : -4;
          updateObject<CameraSceneObject>(activeCamera.id, {
            focalLength: Math.max(14, Math.min(200, activeCamera.focalLength + delta)),
          });
        }}
      >
        {/* Optional Free KartaView Real Street-Level Photo Backdrop */}
        {hasStreetPhotoBackdrop && streetPhoto && (
          <img
            src={streetPhoto.url}
            alt="Street level backdrop"
            className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${lutClass}`}
          />
        )}

        <div className={`relative w-full h-full ${lutClass}`}>
          <WebGLErrorBoundary>
            <Canvas
              shadows
              dpr={[1, 1.5]}
              gl={{ alpha: true, preserveDrawingBuffer: true, antialias: true }}
              onCreated={({ gl }) => {
                localCanvasRef.current = gl.domElement;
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

              {!hasStreetPhotoBackdrop &&
                ((viewfinder.dofEnabled && optics.bokehScale > 0.15) || viewfinder.falseColor) && (
                  <EffectComposer multisampling={0}>
                    {viewfinder.dofEnabled && optics.bokehScale > 0.15 ? (
                      <DepthOfField
                        worldFocusDistance={activeCamera.focusDistance}
                        worldFocusRange={worldFocusRange}
                        bokehScale={optics.bokehScale}
                      />
                    ) : (
                      <></>
                    )}
                    {viewfinder.falseColor ? <FalseColorEffect /> : <></>}
                  </EffectComposer>
                )}
            </Canvas>
          </WebGLErrorBoundary>
        </div>

        {/* Walk Camera HUD Hint */}
        {walkMode && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#10B981]/95 text-[#081510] text-[10px] font-bold shadow-lg pointer-events-none whitespace-nowrap">
            WASD Move · Q/E Height · Drag Look · Scroll Zoom · Esc Exit
          </div>
        )}

        {/* Street Photo Status Pill */}
        {streetPhotoStatus && (
          <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#1E2028]/90 border border-[#313543] text-[10px] text-[#9CA3AF] pointer-events-none">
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

        {/* 9:16 Social Safe-Zone Guide (TikTok / Reels UI clearance) */}
        {viewfinder.aspectRatio === '9:16' && (
          <div
            className="absolute top-0 bottom-0 pointer-events-none border-x border-pink-400/30"
            style={{ left: `${pillarboxPct}%`, right: `${pillarboxPct}%` }}
          >
            <div className="absolute bottom-0 left-0 right-0 h-[22%] bg-pink-500/10 border-t border-dashed border-pink-400/50 flex items-center justify-center">
              <span className="text-[8px] font-mono text-pink-300/80">CAPTION SAFE ZONE</span>
            </div>
            <div className="absolute right-0 top-[42%] bottom-[22%] w-[18%] bg-pink-500/10 border-l border-dashed border-pink-400/40" />
          </div>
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
              <div className="absolute top-1/2 left-0 right-0 h-px bg-[#FBBF24]/80" />
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[#FBBF24]/80" />
            </div>
          </div>
        )}

        {/* Click-to-Focus Flash */}
        {focusFlash && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-[#10B981] text-[#052e16] font-mono text-xs font-bold shadow-lg pointer-events-none">
            Focused · {focusFlash}
          </div>
        )}

        {/* Gear-in-Frame Warning Badge */}
        {gearInFrame.length > 0 && (
          <div
            title={gearInFrame.map((g) => `${g.name} (${g.distance.toFixed(1)}m)`).join(', ')}
            className="absolute top-2.5 right-2.5 px-2 py-1 rounded-lg bg-[#F97316]/25 border border-[#F97316]/80 backdrop-blur-sm text-orange-100 font-mono text-[10px] flex items-center gap-1.5 pointer-events-none"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24]" />
            <span>
              Gear in frame: {gearInFrame[0].name}
              {gearInFrame.length > 1 ? ` +${gearInFrame.length - 1}` : ''}
            </span>
          </div>
        )}
      </div>

      {/* Tactile Bottom Telemetry Strip */}
      {viewfinder.showTelemetry && (
        <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#15171D] border border-[#313543] border-t-0 rounded-b-xl text-[10px] font-mono tabular-nums text-[#F3F4F6] shrink-0">
          <div className="flex items-center gap-2">
            <span
              className="px-1.5 py-0.5 rounded font-bold text-[#0F1117]"
              style={{ backgroundColor: sensorSpec.badgeColor }}
            >
              {sensorSpec.shortName}
            </span>
            <span className="text-[#FBBF24] font-bold">
              {activeCamera.focalLength}mm
              {activeCamera.anamorphic > 1 ? ` ${activeCamera.anamorphic}x` : ''}
            </span>
            <span>T/{activeCamera.tStop}</span>
            <span className="hidden sm:inline text-[#9CA3AF]">{formatSpec.resolution}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[#9CA3AF]">Focus</span>
            <strong className="text-[#34D399]">{formatDistance(activeCamera.focusDistance)}</strong>
          </div>
        </div>
      )}
    </div>
  );
};
