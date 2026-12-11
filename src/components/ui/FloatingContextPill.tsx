import React from 'react';
import {
  Trash2,
  RotateCw,
  Video,
  Route,
  EyeOff,
  Eye,
  SlidersVertical,
  Copy,
  SunMedium,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { SENSOR_PRESETS } from '../../utils/optics';
import { playSfx } from '../../utils/sfx';
import {
  ActorPose,
  ActorSceneObject,
  AnamorphicSqueeze,
  BounceSurface,
  CameraSceneObject,
  GripSceneObject,
  LightSceneObject,
  MarkSceneObject,
  PropSceneObject,
  SensorPresetId,
  SetSceneObject,
  ShotSizeId,
  TapeMarkColor,
} from '../../types/scene';

const SWATCHES = ['#38BDF8', '#F43F5E', '#10B981', '#F59E0B', '#A855F7', '#F8FAFC'];

export const FloatingContextPill: React.FC = () => {
  const objects = useSceneStore((s) => s.objects);
  const selectedId = useSceneStore((s) => s.selectedId);
  const activeCameraId = useSceneStore((s) => s.activeCameraId);
  const showElevation = useSceneStore((s) => s.ui.showElevationWidget);
  const proMode = useSceneStore((s) => s.ui.proMode);
  const soundEnabled = useSceneStore((s) => s.ui.soundEnabled);
  const pathEditObjectId = useSceneStore((s) => s.ui.pathEditObjectId);

  const updateObject = useSceneStore((s) => s.updateObject);
  const removeObject = useSceneStore((s) => s.removeObject);
  const duplicateObject = useSceneStore((s) => s.duplicateObject);
  const clearWaypoints = useSceneStore((s) => s.clearWaypoints);
  const setActiveCamera = useSceneStore((s) => s.setActiveCamera);
  const frameCameraShot = useSceneStore((s) => s.frameCameraShot);
  const updateUI = useSceneStore((s) => s.updateUI);

  const obj = objects.find((o) => o.id === selectedId);
  if (!obj) return null;

  const setHeight = (y: number) => {
    playSfx('tick', soundEnabled);
    updateObject(obj.id, { position: [obj.position[0], y, obj.position[2]] });
  };

  const rotateBy = (deg: number) => {
    playSfx('tick', soundEnabled);
    const rad = (deg * Math.PI) / 180;
    updateObject(obj.id, {
      rotation: [obj.rotation[0], Number((obj.rotation[1] + rad).toFixed(3)), obj.rotation[2]],
    });
  };

  const badgeColors: Record<string, string> = {
    camera: '#38BDF8',
    light: '#F97316',
    actor: '#10B981',
    set: '#F43F5E',
    grip: '#A855F7',
    prop: '#14B8A6',
    mark: '#FBBF24',
  };

  return (
    <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-1.5 rounded-2xl bg-[#1C1E26]/95 backdrop-blur-md border border-[#323646] border-b-2 border-b-[#0E1015] shadow-2xl text-xs max-w-[94vw] overflow-x-auto">
      {/* Colored Department Name Pill */}
      <span
        className="px-2 py-0.5 rounded-md font-bold text-[11px] text-[#0B0D12] whitespace-nowrap"
        style={{ backgroundColor: badgeColors[obj.category] || '#FBBF24' }}
      >
        {obj.name}
      </span>

      {/* CAMERA CONTROLS */}
      {obj.category === 'camera' && (
        <>
          {/* Cinema Camera Body Selector — available in BOTH Simple & Pro modes! */}
          <select
            value={obj.sensor}
            onChange={(e) => {
              playSfx('tick', soundEnabled);
              updateObject<CameraSceneObject>(obj.id, {
                sensor: e.target.value as SensorPresetId,
              });
            }}
            title="Cinema Camera Body / Sensor"
            className="bg-[#13151B] border border-[#2F3342] rounded-lg px-2 py-1 text-[11px] font-semibold text-[#FBBF24] focus:outline-none focus:border-[#38BDF8]"
          >
            {Object.values(SENSOR_PRESETS).map((s) => (
              <option key={s.id} value={s.id}>
                {s.cameraBody}
              </option>
            ))}
          </select>

          {/* 1-Click Shot Size Auto-Framing */}
          <div className="flex items-center bg-[#13151B] p-0.5 rounded-lg border border-[#2F3342] shrink-0">
            {(
              [
                { id: 'CU', label: 'Close' },
                { id: 'MS', label: 'Medium' },
                { id: 'WS', label: 'Wide' },
                { id: 'OTS', label: 'OTS' },
              ] as { id: ShotSizeId; label: string }[]
            ).map((s) => (
              <button
                key={s.id}
                onClick={() => frameCameraShot(obj.id, s.id)}
                title={`Auto-frame ${s.label} shot on nearest actor`}
                className="px-2 py-0.5 rounded-md text-[11px] font-semibold text-[#D1D5DB] hover:bg-[#10B981] hover:text-[#052e16] transition-colors"
              >
                {s.label}
              </button>
            ))}
          </div>

          {proMode ? (
            <>
              <div className="flex items-center bg-[#13151B] p-0.5 rounded-lg border border-[#2F3342] shrink-0">
                {[24, 35, 50, 85].map((mm) => (
                  <button
                    key={mm}
                    onClick={() => {
                      playSfx('tick', soundEnabled);
                      updateObject<CameraSceneObject>(obj.id, { focalLength: mm });
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono tabular-nums font-bold transition-colors ${
                      obj.focalLength === mm
                        ? 'bg-[#38BDF8] text-[#082F49]'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {mm}mm
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] font-mono font-bold text-[#34D399] tabular-nums">
                  T/{obj.tStop}
                </span>
                <input
                  type="range"
                  min={1.4}
                  max={16}
                  step={0.2}
                  value={obj.tStop}
                  onChange={(e) =>
                    updateObject<CameraSceneObject>(obj.id, {
                      tStop: Number(parseFloat(e.target.value).toFixed(1)),
                    })
                  }
                  className="w-14"
                />
              </div>

              <div className="flex items-center bg-[#13151B] p-0.5 rounded-lg border border-[#2F3342] shrink-0">
                {([1, 1.33, 2] as AnamorphicSqueeze[]).map((sq) => (
                  <button
                    key={sq}
                    onClick={() => {
                      playSfx('tick', soundEnabled);
                      updateObject<CameraSceneObject>(obj.id, { anamorphic: sq });
                    }}
                    title="Anamorphic Squeeze"
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                      obj.anamorphic === sq
                        ? 'bg-[#A855F7] text-white'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {sq}x
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="flex items-center bg-[#13151B] p-0.5 rounded-lg border border-[#2F3342] shrink-0">
              {[
                { label: 'Sharp', t: 8 },
                { label: 'Soft', t: 2.8 },
                { label: 'Dreamy', t: 1.4 },
              ].map((b) => (
                <button
                  key={b.label}
                  onClick={() => {
                    playSfx('tick', soundEnabled);
                    updateObject<CameraSceneObject>(obj.id, { tStop: b.t });
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                    obj.tStop === b.t
                      ? 'bg-[#38BDF8] text-[#082F49]'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          )}

          {/* Height Presets */}
          <div className="flex items-center bg-[#13151B] p-0.5 rounded-lg border border-[#2F3342] shrink-0">
            {[
              { label: 'Ground', y: 0.35 },
              { label: 'Low', y: 0.85 },
              { label: 'Eye', y: 1.6 },
              { label: 'High', y: 2.5 },
              { label: 'Crane', y: 4.0 },
            ].map((h) => {
              const active = Math.abs(obj.position[1] - h.y) < 0.3;
              return (
                <button
                  key={h.label}
                  onClick={() => setHeight(h.y)}
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#FBBF24] text-[#1A1305]'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {h.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => {
              playSfx('tick', soundEnabled);
              updateUI({ showElevationWidget: !showElevation });
            }}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
              showElevation
                ? 'bg-[#F97316] text-[#1A0D04]'
                : 'bg-[#232630] text-[#D1D5DB] hover:bg-[#2D3140]'
            }`}
          >
            <SlidersVertical className="w-3 h-3" />
            Tilt
          </button>

          <button
            onClick={() =>
              updateUI({ pathEditObjectId: pathEditObjectId === obj.id ? null : obj.id })
            }
            title="Draw Dolly Track on Map"
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
              pathEditObjectId === obj.id
                ? 'bg-[#FBBF24] text-[#1A1305]'
                : 'bg-[#232630] text-[#FBBF24] hover:bg-[#2D3140]'
            }`}
          >
            <Route className="w-3 h-3" />
            Track
          </button>

          {/* Dolly Track Progress Scrubber (restores dolly animation!) */}
          {obj.dollyPath.length >= 2 && (
            <div className="flex items-center gap-1.5 bg-[#13151B] px-2 py-0.5 rounded-lg border border-[#FBBF24]/50 shrink-0">
              <span className="text-[10px] font-mono text-[#FBBF24]">
                Dolly {Math.round(obj.dollyProgress * 100)}%
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={obj.dollyProgress}
                onChange={(e) =>
                  updateObject<CameraSceneObject>(obj.id, {
                    dollyProgress: parseFloat(e.target.value),
                  })
                }
                className="w-16"
              />
              <button
                onClick={() => clearWaypoints(obj.id)}
                title="Clear Dolly Track"
                className="text-[10px] text-[#9CA3AF] hover:text-[#F43F5E]"
              >
                ×
              </button>
            </div>
          )}

          {obj.id !== activeCameraId && (
            <button
              onClick={() => {
                playSfx('shutter', soundEnabled);
                setActiveCamera(obj.id);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#EF4444] hover:bg-red-500 text-white text-[11px] font-bold flex items-center gap-1 shrink-0"
            >
              <Video className="w-3 h-3" />
              Live
            </button>
          )}
        </>
      )}

      {/* LIGHT CONTROLS */}
      {obj.category === 'light' && (
        <>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] text-[#9CA3AF] font-medium">Power</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={obj.intensity}
              onChange={(e) =>
                updateObject<LightSceneObject>(obj.id, { intensity: parseFloat(e.target.value) })
              }
              className="w-16"
            />
            <span className="text-[11px] font-mono tabular-nums text-[#FBBF24] font-bold w-8">
              {Math.round(obj.intensity)}%
            </span>
          </div>

          <div className="flex items-center bg-[#13151B] p-0.5 rounded-lg border border-[#2F3342] shrink-0">
            {[
              { label: 'Candle', k: 2200, col: '#F97316' },
              { label: 'Warm', k: 3200, col: '#FBBF24' },
              { label: 'Daylight', k: 5600, col: '#F8FAFC' },
              { label: 'Blue', k: 8500, col: '#38BDF8' },
            ].map((w) => {
              const active = !obj.useRgbOverride && Math.abs(obj.kelvin - w.k) < 600;
              return (
                <button
                  key={w.label}
                  onClick={() => {
                    playSfx('tick', soundEnabled);
                    updateObject<LightSceneObject>(obj.id, {
                      useRgbOverride: false,
                      kelvin: w.k,
                    });
                  }}
                  style={active ? { backgroundColor: w.col } : undefined}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                    active ? 'text-[#0B0D12]' : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
            <input
              type="color"
              value={obj.rgbColor}
              title="Custom Color Gel"
              onChange={(e) =>
                updateObject<LightSceneObject>(obj.id, {
                  useRgbOverride: true,
                  rgbColor: e.target.value,
                })
              }
              className="w-5 h-5 rounded-full bg-transparent cursor-pointer ml-1"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] text-[#9CA3AF] font-medium">Beam</span>
            <input
              type="range"
              min={15}
              max={90}
              step={1}
              value={obj.beamAngle}
              onChange={(e) =>
                updateObject<LightSceneObject>(obj.id, { beamAngle: parseInt(e.target.value, 10) })
              }
              className="w-16"
            />
            <span className="text-[11px] font-mono tabular-nums text-[#F8FAFC]">
              {obj.beamAngle}°
            </span>
          </div>

          <button
            onClick={() => {
              playSfx('tick', soundEnabled);
              updateObject<LightSceneObject>(obj.id, { castShadow: !obj.castShadow });
            }}
            title="Toggle Shadow Casting"
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
              obj.castShadow
                ? 'bg-[#F97316] text-[#1A0D04]'
                : 'bg-[#232630] text-[#9CA3AF] hover:text-white'
            }`}
          >
            <SunMedium className="w-3 h-3" />
            Shadows
          </button>
        </>
      )}

      {/* ACTOR CONTROLS */}
      {obj.category === 'actor' && (
        <>
          <div className="flex items-center bg-[#13151B] p-0.5 rounded-lg border border-[#2F3342] shrink-0">
            {(
              [
                { id: 'standing', label: 'Stand' },
                { id: 'sitting', label: 'Sit' },
                { id: 'walking', label: 'Walk' },
                { id: 'action', label: 'Action' },
              ] as { id: ActorPose; label: string }[]
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  playSfx('tick', soundEnabled);
                  updateObject<ActorSceneObject>(obj.id, { pose: p.id });
                }}
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                  obj.pose === p.id
                    ? 'bg-[#10B981] text-[#052e16]'
                    : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {SWATCHES.map((col) => (
              <button
                key={col}
                onClick={() => updateObject<ActorSceneObject>(obj.id, { shirtColor: col })}
                className={`w-4 h-4 rounded-full border-2 transition-transform ${
                  obj.shirtColor === col ? 'border-white scale-115' : 'border-[#2F3342]'
                }`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>

          <button
            onClick={() =>
              updateUI({ pathEditObjectId: pathEditObjectId === obj.id ? null : obj.id })
            }
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
              pathEditObjectId === obj.id
                ? 'bg-[#10B981] text-[#052e16]'
                : 'bg-[#232630] text-[#34D399] hover:bg-[#2D3140]'
            }`}
          >
            <Route className="w-3 h-3" />
            Walk Path
          </button>

          {obj.path.length >= 2 && (
            <div className="flex items-center gap-1.5 bg-[#13151B] px-2 py-0.5 rounded-lg border border-[#10B981]/50 shrink-0">
              <span className="text-[10px] font-mono text-[#34D399]">
                Walk {Math.round(obj.pathProgress * 100)}%
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={obj.pathProgress}
                onChange={(e) =>
                  updateObject<ActorSceneObject>(obj.id, {
                    pathProgress: parseFloat(e.target.value),
                  })
                }
                className="w-16"
              />
              <button
                onClick={() => clearWaypoints(obj.id)}
                title="Clear Walk Path"
                className="text-[10px] text-[#9CA3AF] hover:text-[#F43F5E]"
              >
                ×
              </button>
            </div>
          )}
        </>
      )}

      {/* SET / WALL */}
      {obj.category === 'set' && (
        <>
          {(obj.subType === 'wall' ||
            obj.subType === 'window-wall' ||
            obj.subType === 'door-wall') && (
            <button
              onClick={() => {
                playSfx('tick', soundEnabled);
                updateObject<SetSceneObject>(obj.id, { wildWall: !obj.wildWall });
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
                obj.wildWall
                  ? 'bg-[#FBBF24] text-[#1A1305]'
                  : 'bg-[#232630] text-[#D1D5DB] hover:bg-[#2D3140]'
              }`}
            >
              {obj.wildWall ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              {obj.wildWall ? 'Hidden in Cam' : 'Wild Wall'}
            </button>
          )}
          <button
            onClick={() => rotateBy(90)}
            className="px-2 py-1 rounded-lg bg-[#232630] hover:bg-[#2D3140] text-[#F8FAFC] font-semibold flex items-center gap-1 shrink-0"
          >
            <RotateCw className="w-3 h-3" />
            90°
          </button>
        </>
      )}

      {/* PROP */}
      {obj.category === 'prop' && (
        <>
          <button
            onClick={() => rotateBy(45)}
            className="px-2 py-1 rounded-lg bg-[#232630] hover:bg-[#2D3140] text-[#F8FAFC] font-semibold flex items-center gap-1 shrink-0"
          >
            <RotateCw className="w-3 h-3" />
            45°
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            {SWATCHES.map((col) => (
              <button
                key={col}
                onClick={() => updateObject<PropSceneObject>(obj.id, { color: col })}
                className={`w-4 h-4 rounded-full border-2 ${
                  obj.color === col ? 'border-white scale-115' : 'border-[#2F3342]'
                }`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>
        </>
      )}

      {/* GRIP */}
      {obj.category === 'grip' && (
        <>
          <button
            onClick={() => rotateBy(45)}
            className="px-2 py-1 rounded-lg bg-[#232630] hover:bg-[#2D3140] text-[#F8FAFC] font-semibold flex items-center gap-1 shrink-0"
          >
            <RotateCw className="w-3 h-3" />
            45°
          </button>
          {obj.subType === 'bounce-board' && (
            <div className="flex items-center bg-[#13151B] p-0.5 rounded-lg border border-[#2F3342] shrink-0">
              {(['white', 'silver', 'gold'] as BounceSurface[]).map((surf) => (
                <button
                  key={surf}
                  onClick={() =>
                    updateObject<GripSceneObject>(obj.id, { bounceSurface: surf })
                  }
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize ${
                    obj.bounceSurface === surf
                      ? 'bg-[#A855F7] text-white'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {surf}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {/* MARK */}
      {obj.category === 'mark' && (
        <div className="flex items-center bg-[#13151B] p-0.5 rounded-lg border border-[#2F3342] shrink-0">
          {(['red', 'blue', 'yellow'] as TapeMarkColor[]).map((col) => (
            <button
              key={col}
              onClick={() => updateObject<MarkSceneObject>(obj.id, { markColor: col })}
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize ${
                obj.markColor === col
                  ? 'bg-[#FBBF24] text-[#1A1305]'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              {col}
            </button>
          ))}
        </div>
      )}

      <div className="w-px h-4 bg-[#323646] shrink-0" />

      <button
        onClick={() => duplicateObject(obj.id)}
        title="Duplicate (Ctrl+D)"
        className="p-1 rounded-lg text-[#9CA3AF] hover:text-[#38BDF8] hover:bg-[#38BDF8]/15 shrink-0"
      >
        <Copy className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={() => removeObject(obj.id)}
        title="Delete (Del)"
        className="p-1 rounded-lg text-[#9CA3AF] hover:text-[#F43F5E] hover:bg-[#F43F5E]/15 shrink-0"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
