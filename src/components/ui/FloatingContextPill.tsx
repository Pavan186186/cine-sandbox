import React from 'react';
import {
  Trash2,
  RotateCw,
  Video,
  Route,
  EyeOff,
  Eye,
  SlidersVertical,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import {
  ActorPose,
  ActorSceneObject,
  BounceSurface,
  CameraSceneObject,
  GripSceneObject,
  LightSceneObject,
  MarkSceneObject,
  PropSceneObject,
  SetSceneObject,
  TapeMarkColor,
} from '../../types/scene';

const SWATCHES = ['#38BDF8', '#E5484D', '#34D399', '#F5B82E', '#F3F4F6', '#4B5563'];

export const FloatingContextPill: React.FC = () => {
  const objects = useSceneStore((s) => s.objects);
  const selectedId = useSceneStore((s) => s.selectedId);
  const activeCameraId = useSceneStore((s) => s.activeCameraId);
  const showElevation = useSceneStore((s) => s.ui.showElevationWidget);
  const pathEditObjectId = useSceneStore((s) => s.ui.pathEditObjectId);

  const updateObject = useSceneStore((s) => s.updateObject);
  const removeObject = useSceneStore((s) => s.removeObject);
  const setActiveCamera = useSceneStore((s) => s.setActiveCamera);
  const updateUI = useSceneStore((s) => s.updateUI);

  const obj = objects.find((o) => o.id === selectedId);
  if (!obj) return null;

  const setHeight = (y: number) => {
    updateObject(obj.id, { position: [obj.position[0], y, obj.position[2]] });
  };

  const rotateBy = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    updateObject(obj.id, {
      rotation: [obj.rotation[0], Number((obj.rotation[1] + rad).toFixed(3)), obj.rotation[2]],
    });
  };

  return (
    <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#1B1D22]/95 backdrop-blur-md border border-[#2D3039] shadow-2xl text-[11px] max-w-[92vw] overflow-x-auto">
      {/* Object Name */}
      <span className="font-mono font-semibold text-[#F5B82E] uppercase tracking-wider whitespace-nowrap">
        {obj.name}
      </span>

      <div className="w-px h-4 bg-[#2D3039] shrink-0" />

      {/* CAMERA: [24|35|50|85mm], T-Stop slider, [Ground|Low|Eye|High|Crane], Tilt/Height toggle */}
      {obj.category === 'camera' && (
        <>
          <div className="flex items-center bg-[#131417] p-0.5 rounded-md border border-[#2D3039] shrink-0">
            {[24, 35, 50, 85].map((mm) => (
              <button
                key={mm}
                onClick={() => updateObject<CameraSceneObject>(obj.id, { focalLength: mm })}
                className={`px-2 py-0.5 rounded text-[10px] font-mono tabular-nums transition-colors ${
                  obj.focalLength === mm
                    ? 'bg-[#38BDF8] text-[#131417] font-bold'
                    : 'text-[#8B919E] hover:text-[#F3F4F6]'
                }`}
              >
                {mm}mm
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] font-mono text-[#8B919E] tabular-nums">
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
              className="w-16"
            />
          </div>

          <div className="flex items-center bg-[#131417] p-0.5 rounded-md border border-[#2D3039] shrink-0">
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
                  className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                    active
                      ? 'bg-[#F5B82E] text-[#131417] font-semibold'
                      : 'text-[#8B919E] hover:text-[#F3F4F6]'
                  }`}
                >
                  {h.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => updateUI({ showElevationWidget: !showElevation })}
            className={`px-2 py-1 rounded-md border text-[10px] font-medium uppercase tracking-wider flex items-center gap-1 shrink-0 ${
              showElevation
                ? 'bg-[#F5B82E]/15 border-[#F5B82E] text-[#F5B82E]'
                : 'bg-[#131417] border-[#2D3039] text-[#8B919E] hover:text-[#F3F4F6]'
            }`}
          >
            <SlidersVertical className="w-3 h-3" />
            Tilt / Height
          </button>

          <button
            onClick={() =>
              updateUI({ pathEditObjectId: pathEditObjectId === obj.id ? null : obj.id })
            }
            title="Draw Dolly Track on Map"
            className={`px-2 py-1 rounded-md border text-[10px] uppercase tracking-wider flex items-center gap-1 shrink-0 ${
              pathEditObjectId === obj.id
                ? 'bg-[#F5B82E] border-[#F5B82E] text-[#131417] font-bold'
                : 'bg-[#131417] border-[#2D3039] text-[#8B919E] hover:text-[#F3F4F6]'
            }`}
          >
            <Route className="w-3 h-3" />
            Track
          </button>

          {obj.id !== activeCameraId && (
            <button
              onClick={() => setActiveCamera(obj.id)}
              className="px-2 py-1 rounded-md bg-[#E5484D] hover:bg-red-500 text-white text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1 shrink-0"
            >
              <Video className="w-3 h-3" />
              Live
            </button>
          )}
        </>
      )}

      {/* LIGHT: Brightness slider, Warmth [Candle|Tungsten|Daylight|Blue], Beam Width */}
      {obj.category === 'light' && (
        <>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] uppercase tracking-wider text-[#8B919E]">Power</span>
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
            <span className="text-[10px] font-mono tabular-nums text-[#F3F4F6] w-7">
              {Math.round(obj.intensity)}%
            </span>
          </div>

          <div className="flex items-center bg-[#131417] p-0.5 rounded-md border border-[#2D3039] shrink-0">
            {[
              { label: 'Candle', k: 2200 },
              { label: 'Tungsten', k: 3200 },
              { label: 'Daylight', k: 5600 },
              { label: 'Blue', k: 8500 },
            ].map((w) => {
              const active = !obj.useRgbOverride && Math.abs(obj.kelvin - w.k) < 600;
              return (
                <button
                  key={w.label}
                  onClick={() =>
                    updateObject<LightSceneObject>(obj.id, {
                      useRgbOverride: false,
                      kelvin: w.k,
                    })
                  }
                  className={`px-2 py-0.5 rounded text-[10px] transition-colors ${
                    active
                      ? 'bg-[#F5B82E] text-[#131417] font-semibold'
                      : 'text-[#8B919E] hover:text-[#F3F4F6]'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] uppercase tracking-wider text-[#8B919E]">Beam</span>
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
            <span className="text-[10px] font-mono tabular-nums text-[#F3F4F6]">
              {obj.beamAngle}°
            </span>
          </div>
        </>
      )}

      {/* ACTOR: Pose [Stand|Sit|Walk] + color swatches */}
      {obj.category === 'actor' && (
        <>
          <div className="flex items-center bg-[#131417] p-0.5 rounded-md border border-[#2D3039] shrink-0">
            {(
              [
                { id: 'standing', label: 'Stand' },
                { id: 'sitting', label: 'Sit' },
                { id: 'walking', label: 'Walk' },
              ] as { id: ActorPose; label: string }[]
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => updateObject<ActorSceneObject>(obj.id, { pose: p.id })}
                className={`px-2.5 py-0.5 rounded text-[10px] transition-colors ${
                  obj.pose === p.id
                    ? 'bg-[#34D399] text-[#131417] font-bold'
                    : 'text-[#8B919E] hover:text-[#F3F4F6]'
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
                className={`w-4 h-4 rounded-full border transition-transform ${
                  obj.shirtColor === col ? 'border-white scale-110' : 'border-[#2D3039]'
                }`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>

          <button
            onClick={() =>
              updateUI({ pathEditObjectId: pathEditObjectId === obj.id ? null : obj.id })
            }
            className={`px-2 py-1 rounded-md border text-[10px] uppercase tracking-wider flex items-center gap-1 shrink-0 ${
              pathEditObjectId === obj.id
                ? 'bg-[#34D399] border-[#34D399] text-[#131417] font-bold'
                : 'bg-[#131417] border-[#2D3039] text-[#8B919E] hover:text-[#F3F4F6]'
            }`}
          >
            <Route className="w-3 h-3" />
            Path
          </button>
        </>
      )}

      {/* SET / WALL */}
      {obj.category === 'set' && (
        <>
          {(obj.subType === 'wall' ||
            obj.subType === 'window-wall' ||
            obj.subType === 'door-wall') && (
            <button
              onClick={() =>
                updateObject<SetSceneObject>(obj.id, { wildWall: !obj.wildWall })
              }
              className={`px-2 py-1 rounded-md border text-[10px] uppercase tracking-wider flex items-center gap-1 shrink-0 ${
                obj.wildWall
                  ? 'bg-[#F5B82E] border-[#F5B82E] text-[#131417] font-bold'
                  : 'bg-[#131417] border-[#2D3039] text-[#8B919E] hover:text-[#F3F4F6]'
              }`}
            >
              {obj.wildWall ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              Wild Wall
            </button>
          )}
          <button
            onClick={() => rotateBy(90)}
            className="px-2 py-1 rounded-md bg-[#131417] border border-[#2D3039] text-[#F3F4F6] hover:bg-[#2D3039] flex items-center gap-1 shrink-0"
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
            className="px-2 py-1 rounded-md bg-[#131417] border border-[#2D3039] text-[#F3F4F6] hover:bg-[#2D3039] flex items-center gap-1 shrink-0"
          >
            <RotateCw className="w-3 h-3" />
            45°
          </button>
          <div className="flex items-center gap-1 shrink-0">
            {SWATCHES.map((col) => (
              <button
                key={col}
                onClick={() => updateObject<PropSceneObject>(obj.id, { color: col })}
                className={`w-4 h-4 rounded-full border ${
                  obj.color === col ? 'border-white scale-110' : 'border-[#2D3039]'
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
            className="px-2 py-1 rounded-md bg-[#131417] border border-[#2D3039] text-[#F3F4F6] hover:bg-[#2D3039] flex items-center gap-1 shrink-0"
          >
            <RotateCw className="w-3 h-3" />
            45°
          </button>
          {obj.subType === 'bounce-board' && (
            <div className="flex items-center bg-[#131417] p-0.5 rounded-md border border-[#2D3039] shrink-0">
              {(['white', 'silver', 'gold'] as BounceSurface[]).map((surf) => (
                <button
                  key={surf}
                  onClick={() =>
                    updateObject<GripSceneObject>(obj.id, { bounceSurface: surf })
                  }
                  className={`px-2 py-0.5 rounded text-[10px] capitalize ${
                    obj.bounceSurface === surf
                      ? 'bg-[#F5B82E] text-[#131417] font-bold'
                      : 'text-[#8B919E] hover:text-[#F3F4F6]'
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
        <div className="flex items-center bg-[#131417] p-0.5 rounded-md border border-[#2D3039] shrink-0">
          {(['red', 'blue', 'yellow'] as TapeMarkColor[]).map((col) => (
            <button
              key={col}
              onClick={() => updateObject<MarkSceneObject>(obj.id, { markColor: col })}
              className={`px-2 py-0.5 rounded text-[10px] capitalize ${
                obj.markColor === col
                  ? 'bg-[#F5B82E] text-[#131417] font-bold'
                  : 'text-[#8B919E] hover:text-[#F3F4F6]'
              }`}
            >
              {col}
            </button>
          ))}
        </div>
      )}

      <div className="w-px h-4 bg-[#2D3039] shrink-0" />

      <button
        onClick={() => removeObject(obj.id)}
        title="Delete (Del)"
        className="p-1 rounded text-[#8B919E] hover:text-[#E5484D] hover:bg-[#E5484D]/15 shrink-0"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
