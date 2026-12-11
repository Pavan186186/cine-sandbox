import React, { useEffect, useMemo } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  Repeat,
  ChevronDown,
  ChevronUp,
  Scissors,
  X,
  KeyRound,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { CameraSceneObject, KeyframeProperty } from '../../types/scene';

const PROPERTY_LABELS: Record<KeyframeProperty, { label: string; color: string }> = {
  dollyProgress: { label: 'Dolly', color: 'bg-amber-400' },
  focusDistance: { label: 'Rack Focus', color: 'bg-emerald-400' },
  pathProgress: { label: 'Actor Path', color: 'bg-sky-400' },
  intensity: { label: 'Dimmer', color: 'bg-yellow-300' },
};

export const TimelinePanel: React.FC = () => {
  const objects = useSceneStore((s) => s.objects);
  const selectedId = useSceneStore((s) => s.selectedId);
  const activeCameraId = useSceneStore((s) => s.activeCameraId);
  const timeline = useSceneStore((s) => s.timeline);
  const showTimeline = useSceneStore((s) => s.ui.showTimeline);
  const autoKey = useSceneStore((s) => s.ui.autoKey);

  const setCurrentTime = useSceneStore((s) => s.setCurrentTime);
  const togglePlay = useSceneStore((s) => s.togglePlay);
  const toggleLoop = useSceneStore((s) => s.toggleLoop);
  const stepTimeline = useSceneStore((s) => s.stepTimeline);
  const setActiveCamera = useSceneStore((s) => s.setActiveCamera);
  const addCameraCut = useSceneStore((s) => s.addCameraCut);
  const removeCameraCut = useSceneStore((s) => s.removeCameraCut);
  const addKeyframe = useSceneStore((s) => s.addKeyframe);
  const removeKeyframe = useSceneStore((s) => s.removeKeyframe);
  const updateUI = useSceneStore((s) => s.updateUI);

  const selectedObj = objects.find((o) => o.id === selectedId) ?? null;

  const handleQuickKeyframe = () => {
    if (!selectedObj) return;
    if (selectedObj.category === 'camera') {
      addKeyframe(selectedObj.id, 'focusDistance', selectedObj.focusDistance);
      if (selectedObj.dollyPath.length >= 2) {
        addKeyframe(selectedObj.id, 'dollyProgress', selectedObj.dollyProgress);
      }
    } else if (selectedObj.category === 'actor' && selectedObj.path.length >= 2) {
      addKeyframe(selectedObj.id, 'pathProgress', selectedObj.pathProgress);
    } else if (selectedObj.category === 'light') {
      addKeyframe(selectedObj.id, 'intensity', selectedObj.intensity);
    }
  };

  // Playback loop via requestAnimationFrame
  useEffect(() => {
    if (!timeline.isPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      stepTimeline(dt);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [timeline.isPlaying, stepTimeline]);

  const cameras = useMemo(
    () => objects.filter((o): o is CameraSceneObject => o.category === 'camera'),
    [objects]
  );

  // Group keyframes by (objectId + property) into tracks
  const tracks = useMemo(() => {
    const map = new Map<
      string,
      { objectId: string; objectName: string; property: KeyframeProperty; keys: typeof timeline.keyframes }
    >();
    for (const kf of timeline.keyframes) {
      const k = `${kf.objectId}::${kf.property}`;
      if (!map.has(k)) {
        const obj = objects.find((o) => o.id === kf.objectId);
        map.set(k, {
          objectId: kf.objectId,
          objectName: obj?.name ?? 'Unknown',
          property: kf.property,
          keys: [],
        });
      }
      map.get(k)!.keys.push(kf);
    }
    return Array.from(map.values());
  }, [timeline.keyframes, objects]);

  const formatTimecode = (sec: number) => {
    const whole = Math.floor(sec);
    const frames = Math.floor((sec - whole) * timeline.fps);
    const s = whole % 60;
    const m = Math.floor(whole / 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
  };

  const handleTrackScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setCurrentTime(Number((ratio * timeline.duration).toFixed(2)));
  };

  if (!showTimeline) return null;

  return (
    <section className="h-44 bg-[#0d121d]/95 backdrop-blur-md border-t border-slate-800 flex flex-col shrink-0 z-30">
      {/* Timeline Control Bar */}
      <div className="h-9 px-3 flex items-center justify-between border-b border-zinc-800/80 gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={() => updateUI({ showTimeline: !showTimeline })}
            className="text-zinc-400 hover:text-zinc-100 flex items-center gap-1 text-xs font-mono uppercase tracking-wider"
          >
            {showTimeline ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            Timeline
          </button>

          <div className="h-4 w-px bg-zinc-800" />

          <button
            onClick={() => setCurrentTime(0)}
            title="Jump to 00:00:00"
            className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={togglePlay}
            title="Play / Pause"
            className={`p-1 rounded ${
              timeline.isPlaying
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            {timeline.isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={toggleLoop}
            title="Toggle Loop"
            className={`p-1 rounded ${
              timeline.loop
                ? 'bg-sky-500/20 text-sky-300'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <span className="font-mono text-xs text-amber-400 bg-zinc-950 px-2 py-0.5 rounded border border-zinc-800">
            {formatTimecode(timeline.currentTime)}
            <span className="text-zinc-500 ml-1.5">/ {timeline.duration}s @ {timeline.fps}fps</span>
          </span>

          <button
            onClick={() => updateUI({ autoKey: !autoKey })}
            title="Auto-Key: automatically record keyframes when you change focus, dolly, or light power"
            className={`px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors ${
              autoKey
                ? 'bg-[#EF4444] text-white'
                : 'bg-zinc-900 text-zinc-400 hover:text-zinc-100 border border-zinc-800'
            }`}
          >
            Auto-Key
          </button>

          {selectedObj &&
            (selectedObj.category === 'camera' ||
              selectedObj.category === 'light' ||
              selectedObj.category === 'actor') && (
              <button
                onClick={handleQuickKeyframe}
                title={`Drop keyframe for ${selectedObj.name} at current playhead`}
                className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FBBF24] hover:bg-amber-300 text-[#1A1305] flex items-center gap-1"
              >
                <KeyRound className="w-3 h-3" />
                + Key {selectedObj.name}
              </button>
            )}
        </div>

        {/* Live Multi-Camera Switcher */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[10px] font-mono uppercase text-zinc-500 hidden sm:inline">
            Live Switch:
          </span>
          {cameras.map((cam) => (
            <button
              key={cam.id}
              onClick={() => setActiveCamera(cam.id)}
              className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
                cam.id === activeCameraId
                  ? 'bg-red-500 text-white font-semibold'
                  : 'bg-zinc-900 text-zinc-400 hover:text-zinc-100 border border-zinc-800'
              }`}
            >
              {cam.name}
            </button>
          ))}
          {activeCameraId && (
            <button
              onClick={() => addCameraCut(activeCameraId)}
              title="Add Camera Cut Marker at Playhead"
              className="px-2 py-0.5 rounded text-[11px] bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center gap-1"
            >
              <Scissors className="w-3 h-3 text-red-400" />
              Cut Here
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Sequencer Tracks */}
      {showTimeline && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Time Ruler */}
          <div className="flex border-b border-zinc-800 bg-[#14161b] shrink-0">
            <div className="w-44 px-3 py-1 text-[10px] font-mono text-zinc-500 border-r border-zinc-800 shrink-0">
              TRACKS / CUES
            </div>
            <div
              className="relative flex-1 h-6 cursor-ew-resize"
              onClick={handleTrackScrub}
            >
              {Array.from({ length: timeline.duration + 1 }).map((_, sec) => (
                <div
                  key={sec}
                  className="absolute top-0 bottom-0 border-l border-zinc-800 text-[9px] font-mono text-zinc-500 pl-1 pt-0.5 pointer-events-none"
                  style={{ left: `${(sec / timeline.duration) * 100}%` }}
                >
                  {sec}s
                </div>
              ))}
              {/* Playhead indicator */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-amber-400 pointer-events-none z-20"
                style={{ left: `${(timeline.currentTime / timeline.duration) * 100}%` }}
              />
            </div>
          </div>

          {/* Tracks Body */}
          <div className="flex-1 overflow-y-auto">
            {/* Camera Cuts Row */}
            <div className="flex border-b border-zinc-800/60 h-7 items-center">
              <div className="w-44 px-3 text-[11px] font-mono text-red-300 border-r border-zinc-800 truncate shrink-0">
                Camera Cuts
              </div>
              <div
                className="relative flex-1 h-full cursor-pointer"
                onClick={handleTrackScrub}
              >
                {timeline.cameraCuts.map((cut) => {
                  const cam = cameras.find((c) => c.id === cut.cameraId);
                  return (
                    <div
                      key={cut.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentTime(cut.time);
                      }}
                      className="absolute top-1 bottom-1 px-1.5 rounded bg-red-500/25 border border-red-500/70 text-[10px] font-mono text-red-200 flex items-center gap-1 z-10"
                      style={{ left: `${(cut.time / timeline.duration) * 100}%` }}
                    >
                      <span>{cam?.name ?? 'Cam'}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeCameraCut(cut.id);
                        }}
                        className="hover:text-white"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  );
                })}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-400/70 pointer-events-none"
                  style={{ left: `${(timeline.currentTime / timeline.duration) * 100}%` }}
                />
              </div>
            </div>

            {/* Keyframe Tracks */}
            {tracks.length === 0 ? (
              <div className="px-4 py-4 text-center text-[11px] text-zinc-500 font-mono">
                No keyframes yet — select a Camera, Actor, or Light and click the{' '}
                <span className="text-amber-400">Keyframe</span> icon in the Inspector to animate Dolly, Rack Focus, Blocking Path, or Dimmer Cues.
              </div>
            ) : (
              tracks.map((track) => {
                const meta = PROPERTY_LABELS[track.property];
                return (
                  <div
                    key={`${track.objectId}-${track.property}`}
                    className="flex border-b border-zinc-800/50 h-7 items-center"
                  >
                    <div className="w-44 px-3 text-[11px] text-zinc-300 border-r border-zinc-800 truncate shrink-0 flex items-center justify-between gap-1">
                      <span className="truncate">{track.objectName}</span>
                      <span className="text-[9px] font-mono text-zinc-500 shrink-0">
                        {meta.label}
                      </span>
                    </div>
                    <div
                      className="relative flex-1 h-full cursor-pointer"
                      onClick={handleTrackScrub}
                    >
                      {track.keys.map((kf) => (
                        <button
                          key={kf.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (e.shiftKey) {
                              removeKeyframe(kf.id);
                            } else {
                              setCurrentTime(kf.time);
                            }
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            removeKeyframe(kf.id);
                          }}
                          title={`${track.objectName} ${meta.label} = ${kf.value.toFixed(2)} @ ${kf.time}s (Right-click or Shift+Click to delete)`}
                          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 ${meta.color} border border-zinc-950 hover:scale-125 transition-transform z-10`}
                          style={{ left: `${(kf.time / timeline.duration) * 100}%` }}
                        />
                      ))}
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-amber-400/70 pointer-events-none"
                        style={{ left: `${(timeline.currentTime / timeline.duration) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
};
