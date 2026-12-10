import React, { useMemo, useState } from 'react';
import {
  Sliders,
  CloudSun,
  Trash2,
  Copy,
  Video,
  KeyRound,
  Route,
  X,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import {
  ActorPose,
  ActorSceneObject,
  AnamorphicSqueeze,
  BounceSurface,
  CameraRigType,
  CameraSceneObject,
  GripSceneObject,
  LightSceneObject,
  MarkSceneObject,
  PropSceneObject,
  SensorPresetId,
  SetSceneObject,
  TapeMarkColor,
  Vec3,
} from '../../types/scene';
import { calculateOptics, formatDistance, SENSOR_PRESETS, T_STOP_VALUES } from '../../utils/optics';
import { formatTimeOfDay, getSunEnvironment, kelvinToHex } from '../../utils/color';

const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

export const RightInspector: React.FC = () => {
  const [tab, setTab] = useState<'object' | 'environment'>('object');

  const objects = useSceneStore((s) => s.objects);
  const selectedId = useSceneStore((s) => s.selectedId);
  const activeCameraId = useSceneStore((s) => s.activeCameraId);
  const environment = useSceneStore((s) => s.environment);
  const ui = useSceneStore((s) => s.ui);

  const updateObject = useSceneStore((s) => s.updateObject);
  const removeObject = useSceneStore((s) => s.removeObject);
  const duplicateObject = useSceneStore((s) => s.duplicateObject);
  const setActiveCamera = useSceneStore((s) => s.setActiveCamera);
  const updateEnvironment = useSceneStore((s) => s.updateEnvironment);
  const updateUI = useSceneStore((s) => s.updateUI);
  const addKeyframe = useSceneStore((s) => s.addKeyframe);
  const clearWaypoints = useSceneStore((s) => s.clearWaypoints);
  const removeWaypoint = useSceneStore((s) => s.removeWaypoint);

  const selectedObj = useMemo(
    () => objects.find((o) => o.id === selectedId) ?? null,
    [objects, selectedId]
  );

  const sunEnv = useMemo(() => getSunEnvironment(environment.timeOfDay), [environment.timeOfDay]);

  const updateVec3 = (field: 'position' | 'rotation' | 'scale', axis: 0 | 1 | 2, val: number) => {
    if (!selectedObj || Number.isNaN(val)) return;
    const next: Vec3 = [...selectedObj[field]] as Vec3;
    next[axis] = field === 'rotation' ? val * DEG2RAD : val;
    updateObject(selectedObj.id, { [field]: next });
  };

  return (
    <aside className="w-72 bg-[#14161b] border-l border-zinc-800 flex flex-col shrink-0 overflow-hidden">
      {/* Inspector / Environment Tabs */}
      <div className="grid grid-cols-2 p-2 gap-1 border-b border-zinc-800 bg-[#111318]">
        <button
          onClick={() => setTab('object')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-medium ${
            tab === 'object'
              ? 'bg-amber-500 text-zinc-950 font-semibold'
              : 'bg-zinc-900 text-zinc-400 hover:text-zinc-100'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          Inspector
        </button>
        <button
          onClick={() => setTab('environment')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-medium ${
            tab === 'environment'
              ? 'bg-amber-500 text-zinc-950 font-semibold'
              : 'bg-zinc-900 text-zinc-400 hover:text-zinc-100'
          }`}
        >
          <CloudSun className="w-3.5 h-3.5" />
          Environment
        </button>
      </div>

      {/* ENVIRONMENT TAB */}
      {tab === 'environment' ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
          <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-200">Sky &amp; Sun</span>
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={environment.skyEnabled}
                  onChange={(e) => updateEnvironment({ skyEnabled: e.target.checked })}
                  className="accent-amber-500"
                />
                Enabled
              </label>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400">Time of Day</span>
                <span className="font-mono text-amber-400">
                  {formatTimeOfDay(environment.timeOfDay)} ({sunEnv.label})
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={0.1}
                value={environment.timeOfDay}
                onChange={(e) => updateEnvironment({ timeOfDay: parseFloat(e.target.value) })}
                className="w-full"
              />
              <div className="flex justify-between text-[10px] font-mono text-zinc-500 mt-1">
                <button onClick={() => updateEnvironment({ timeOfDay: 6.3 })} className="hover:text-amber-300">
                  Dawn
                </button>
                <button onClick={() => updateEnvironment({ timeOfDay: 12.5 })} className="hover:text-amber-300">
                  Noon
                </button>
                <button onClick={() => updateEnvironment({ timeOfDay: 17.6 })} className="hover:text-amber-300">
                  Golden
                </button>
                <button onClick={() => updateEnvironment({ timeOfDay: 22.5 })} className="hover:text-amber-300">
                  Night
                </button>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-3">
            <div className="font-semibold text-zinc-200">Atmosphere &amp; Haze</div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400">Haze / Fog Density</span>
                <span className="font-mono text-zinc-300">
                  {(environment.fogDensity * 1000).toFixed(0)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.1}
                step={0.002}
                value={environment.fogDensity}
                onChange={(e) => updateEnvironment({ fogDensity: parseFloat(e.target.value) })}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400">Ambient Fill</span>
                <span className="font-mono text-zinc-300">
                  {environment.ambientIntensity.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.2}
                step={0.02}
                value={environment.ambientIntensity}
                onChange={(e) =>
                  updateEnvironment({ ambientIntensity: parseFloat(e.target.value) })
                }
                className="w-full"
              />
            </div>
          </div>

          <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2">
            <div className="font-semibold text-zinc-200">Viewport Overlays</div>
            <label className="flex items-center justify-between text-[11px] text-zinc-300 cursor-pointer">
              <span>Show Camera DOF Bands</span>
              <input
                type="checkbox"
                checked={ui.showDofOverlay}
                onChange={(e) => updateUI({ showDofOverlay: e.target.checked })}
                className="accent-emerald-500"
              />
            </label>
            <label className="flex items-center justify-between text-[11px] text-zinc-300 cursor-pointer">
              <span>180° Line of Action</span>
              <input
                type="checkbox"
                checked={ui.show180Rule}
                onChange={(e) => updateUI({ show180Rule: e.target.checked })}
                className="accent-rose-500"
              />
            </label>
          </div>
        </div>
      ) : !selectedObj ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-zinc-500 text-xs">
          <Sliders className="w-8 h-8 mb-2 opacity-30" />
          <p className="font-medium text-zinc-400">No Object Selected</p>
          <p className="mt-1 text-[11px]">
            Click any object in the 3D Viewport, 2D Floor Plan, or Outliner to inspect and edit its properties.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-3.5 text-xs">
          {/* Header: Name & Quick Actions */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={selectedObj.name}
                onChange={(e) => updateObject(selectedObj.id, { name: e.target.value })}
                className="flex-1 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs font-semibold text-zinc-100 focus:outline-none focus:border-amber-500"
              />
              <button
                onClick={() => duplicateObject(selectedObj.id)}
                title="Duplicate"
                className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => removeObject(selectedObj.id)}
                title="Delete (Del)"
                className="p-1.5 rounded bg-zinc-900 hover:bg-red-950 border border-zinc-800 hover:border-red-500/50 text-zinc-400 hover:text-red-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              {selectedObj.category} • {selectedObj.subType}
            </div>
          </div>

          {/* Transform Section */}
          <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
              Transform
            </div>
            {(
              [
                { label: 'Pos (m)', field: 'position' as const, step: 0.1 },
                { label: 'Rot (°)', field: 'rotation' as const, step: 5 },
                { label: 'Scale', field: 'scale' as const, step: 0.1 },
              ] as const
            ).map(({ label, field, step }) => (
              <div key={field} className="grid grid-cols-[54px_1fr_1fr_1fr] items-center gap-1">
                <span className="text-[10px] text-zinc-400 font-mono">{label}</span>
                {([0, 1, 2] as const).map((axis) => {
                  const raw = selectedObj[field][axis];
                  const display =
                    field === 'rotation' ? Number((raw * RAD2DEG).toFixed(1)) : Number(raw.toFixed(2));
                  return (
                    <input
                      key={axis}
                      type="number"
                      step={step}
                      value={display}
                      onChange={(e) => updateVec3(field, axis, parseFloat(e.target.value))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded px-1.5 py-0.5 text-[11px] font-mono text-zinc-200 focus:outline-none focus:border-amber-500"
                    />
                  );
                })}
              </div>
            ))}
          </div>

          {/* SET PIECE PROPERTIES */}
          {selectedObj.category === 'set' && (
            <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Set Material &amp; Wall
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Surface Color</span>
                <input
                  type="color"
                  value={selectedObj.color}
                  onChange={(e) =>
                    updateObject<SetSceneObject>(selectedObj.id, { color: e.target.value })
                  }
                  className="w-8 h-6 rounded bg-transparent cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-zinc-400">Roughness</span>
                  <span className="font-mono">{selectedObj.roughness.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selectedObj.roughness}
                  onChange={(e) =>
                    updateObject<SetSceneObject>(selectedObj.id, {
                      roughness: parseFloat(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-zinc-400">Metalness</span>
                  <span className="font-mono">{selectedObj.metalness.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selectedObj.metalness}
                  onChange={(e) =>
                    updateObject<SetSceneObject>(selectedObj.id, {
                      metalness: parseFloat(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>
              {(selectedObj.subType === 'wall' ||
                selectedObj.subType === 'window-wall' ||
                selectedObj.subType === 'door-wall') && (
                <label className="flex items-center justify-between pt-1 border-t border-zinc-800 cursor-pointer">
                  <div>
                    <div className="text-amber-300 font-medium">Wild Wall</div>
                    <div className="text-[10px] text-zinc-500">
                      Hidden in Viewfinder, kept on 2D plot
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={selectedObj.wildWall}
                    onChange={(e) =>
                      updateObject<SetSceneObject>(selectedObj.id, {
                        wildWall: e.target.checked,
                      })
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>
              )}
            </div>
          )}

          {/* PROP PROPERTIES */}
          {selectedObj.category === 'prop' && (
            <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Prop Material
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Material Color</span>
                <input
                  type="color"
                  value={selectedObj.color}
                  onChange={(e) =>
                    updateObject<PropSceneObject>(selectedObj.id, { color: e.target.value })
                  }
                  className="w-8 h-6 rounded bg-transparent cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-zinc-400">Roughness</span>
                  <span className="font-mono">{selectedObj.roughness.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selectedObj.roughness}
                  onChange={(e) =>
                    updateObject<PropSceneObject>(selectedObj.id, {
                      roughness: parseFloat(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-zinc-400">Metalness</span>
                  <span className="font-mono">{selectedObj.metalness.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selectedObj.metalness}
                  onChange={(e) =>
                    updateObject<PropSceneObject>(selectedObj.id, {
                      metalness: parseFloat(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>
            </div>
          )}

          {/* ACTOR PROPERTIES */}
          {selectedObj.category === 'actor' && (
            <>
              <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Talent Appearance &amp; Pose
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-400">Height</span>
                    <span className="font-mono text-zinc-200">{selectedObj.height.toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={2.0}
                    step={0.01}
                    value={selectedObj.height}
                    onChange={(e) =>
                      updateObject<ActorSceneObject>(selectedObj.id, {
                        height: parseFloat(e.target.value),
                      })
                    }
                    className="w-full"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-between bg-zinc-950 px-2 py-1 rounded border border-zinc-800">
                    <span className="text-[11px] text-zinc-400">Shirt</span>
                    <input
                      type="color"
                      value={selectedObj.shirtColor}
                      onChange={(e) =>
                        updateObject<ActorSceneObject>(selectedObj.id, {
                          shirtColor: e.target.value,
                        })
                      }
                      className="w-6 h-5 bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between bg-zinc-950 px-2 py-1 rounded border border-zinc-800">
                    <span className="text-[11px] text-zinc-400">Pants</span>
                    <input
                      type="color"
                      value={selectedObj.pantsColor}
                      onChange={(e) =>
                        updateObject<ActorSceneObject>(selectedObj.id, {
                          pantsColor: e.target.value,
                        })
                      }
                      className="w-6 h-5 bg-transparent cursor-pointer"
                    />
                  </label>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-400 mb-1">Pose Preset</div>
                  <div className="grid grid-cols-2 gap-1">
                    {(['standing', 'sitting', 'walking', 'action'] as ActorPose[]).map((pose) => (
                      <button
                        key={pose}
                        onClick={() => updateObject<ActorSceneObject>(selectedObj.id, { pose })}
                        className={`py-1 rounded text-[11px] capitalize ${
                          selectedObj.pose === pose
                            ? 'bg-emerald-500 text-zinc-950 font-semibold'
                            : 'bg-zinc-950 text-zinc-400 hover:bg-zinc-800 border border-zinc-800'
                        }`}
                      >
                        {pose}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Actor Blocking Path */}
              <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                    Blocking Path ({selectedObj.path.length} pts)
                  </span>
                  {selectedObj.path.length > 0 && (
                    <button
                      onClick={() => clearWaypoints(selectedObj.id)}
                      className="text-[10px] text-zinc-500 hover:text-red-400"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <button
                  onClick={() =>
                    updateUI({
                      pathEditObjectId:
                        ui.pathEditObjectId === selectedObj.id ? null : selectedObj.id,
                    })
                  }
                  className={`w-full py-1.5 rounded text-xs flex items-center justify-center gap-1.5 ${
                    ui.pathEditObjectId === selectedObj.id
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                  }`}
                >
                  <Route className="w-3.5 h-3.5" />
                  {ui.pathEditObjectId === selectedObj.id
                    ? 'Stop Adding Waypoints'
                    : 'Add Waypoints on Map / 3D'}
                </button>
                {selectedObj.path.length >= 2 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-zinc-400">Path Progress</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono">
                          {Math.round(selectedObj.pathProgress * 100)}%
                        </span>
                        <button
                          onClick={() =>
                            addKeyframe(selectedObj.id, 'pathProgress', selectedObj.pathProgress)
                          }
                          title="Keyframe Actor Path Progress at Playhead"
                          className="p-1 rounded bg-amber-500/20 text-amber-300 hover:bg-amber-500/35"
                        >
                          <KeyRound className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={selectedObj.pathProgress}
                      onChange={(e) =>
                        updateObject<ActorSceneObject>(selectedObj.id, {
                          pathProgress: parseFloat(e.target.value),
                        })
                      }
                      className="w-full"
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {/* CAMERA PROPERTIES */}
          {selectedObj.category === 'camera' && (() => {
            const optics = calculateOptics(
              selectedObj.sensor,
              selectedObj.focalLength,
              selectedObj.tStop,
              selectedObj.focusDistance,
              selectedObj.anamorphic
            );
            const isActive = selectedObj.id === activeCameraId;

            return (
              <>
                <button
                  onClick={() => setActiveCamera(selectedObj.id)}
                  disabled={isActive}
                  className={`w-full py-1.5 rounded text-xs font-semibold flex items-center justify-center gap-1.5 ${
                    isActive
                      ? 'bg-red-500/20 border border-red-500/50 text-red-300 cursor-default'
                      : 'bg-sky-500 hover:bg-sky-400 text-zinc-950'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  {isActive ? 'Active Viewfinder Camera' : 'Send to Director’s Viewfinder'}
                </button>

                <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-sky-400">
                    Cinema Optics
                  </div>

                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Sensor Gate</label>
                    <select
                      value={selectedObj.sensor}
                      onChange={(e) =>
                        updateObject<CameraSceneObject>(selectedObj.id, {
                          sensor: e.target.value as SensorPresetId,
                        })
                      }
                      className="w-full bg-zinc-950 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-200"
                    >
                      {Object.values(SENSOR_PRESETS).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-zinc-400">Focal Length</span>
                      <span className="font-mono text-amber-400">{selectedObj.focalLength}mm</span>
                    </div>
                    <input
                      type="range"
                      min={14}
                      max={200}
                      step={1}
                      value={selectedObj.focalLength}
                      onChange={(e) =>
                        updateObject<CameraSceneObject>(selectedObj.id, {
                          focalLength: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-zinc-400">Aperture (T-Stop)</span>
                      <span className="font-mono text-amber-400">T/{selectedObj.tStop}</span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {T_STOP_VALUES.map((t) => (
                        <button
                          key={t}
                          onClick={() =>
                            updateObject<CameraSceneObject>(selectedObj.id, { tStop: t })
                          }
                          className={`py-0.5 rounded text-[10px] font-mono ${
                            selectedObj.tStop === t
                              ? 'bg-amber-500 text-zinc-950 font-bold'
                              : 'bg-zinc-950 text-zinc-400 hover:bg-zinc-800 border border-zinc-800'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-zinc-400">Focus Distance</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-emerald-400">
                          {selectedObj.focusDistance.toFixed(2)}m
                        </span>
                        <button
                          onClick={() =>
                            addKeyframe(selectedObj.id, 'focusDistance', selectedObj.focusDistance)
                          }
                          title="Keyframe Rack Focus at Playhead"
                          className="p-1 rounded bg-amber-500/20 text-amber-300 hover:bg-amber-500/35"
                        >
                          <KeyRound className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={30}
                      step={0.05}
                      value={Math.min(30, selectedObj.focusDistance)}
                      onChange={(e) =>
                        updateObject<CameraSceneObject>(selectedObj.id, {
                          focusDistance: parseFloat(e.target.value),
                        })
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="text-[11px] text-zinc-400 mb-1">Anamorphic Squeeze</div>
                    <div className="grid grid-cols-3 gap-1">
                      {([1, 1.33, 2] as AnamorphicSqueeze[]).map((sq) => (
                        <button
                          key={sq}
                          onClick={() =>
                            updateObject<CameraSceneObject>(selectedObj.id, { anamorphic: sq })
                          }
                          className={`py-1 rounded text-[11px] font-mono ${
                            selectedObj.anamorphic === sq
                              ? 'bg-sky-500 text-zinc-950 font-bold'
                              : 'bg-zinc-950 text-zinc-400 hover:bg-zinc-800 border border-zinc-800'
                          }`}
                        >
                          {sq}x
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live Optical Telemetry Box */}
                  <div className="grid grid-cols-2 gap-1.5 p-2 rounded bg-zinc-950 border border-zinc-800 font-mono text-[10px]">
                    <div>
                      <span className="text-zinc-500">HFOV:</span>{' '}
                      <span className="text-zinc-200">{optics.hFovDeg.toFixed(1)}°</span>
                    </div>
                    <div>
                      <span className="text-zinc-500">VFOV:</span>{' '}
                      <span className="text-zinc-200">{optics.vFovDeg.toFixed(1)}°</span>
                    </div>
                    <div>
                      <span className="text-zinc-500">Near:</span>{' '}
                      <span className="text-emerald-400">{formatDistance(optics.nearLimitM)}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500">Far:</span>{' '}
                      <span className="text-emerald-400">{formatDistance(optics.farLimitM)}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500">Total DOF:</span>{' '}
                      <span className="text-zinc-200">{formatDistance(optics.totalDofM)}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500">Hyperfocal:</span>{' '}
                      <span className="text-zinc-200">{formatDistance(optics.hyperfocalM)}</span>
                    </div>
                  </div>
                </div>

                {/* Camera Rig & Dolly Track */}
                <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                    Camera Support &amp; Dolly
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['tripod', 'handheld', 'dolly'] as CameraRigType[]).map((rig) => (
                      <button
                        key={rig}
                        onClick={() => updateObject<CameraSceneObject>(selectedObj.id, { rig })}
                        className={`py-1 rounded text-[11px] capitalize ${
                          selectedObj.rig === rig
                            ? 'bg-amber-500 text-zinc-950 font-semibold'
                            : 'bg-zinc-950 text-zinc-400 hover:bg-zinc-800 border border-zinc-800'
                        }`}
                      >
                        {rig}
                      </button>
                    ))}
                  </div>

                  {selectedObj.rig === 'handheld' && (
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-zinc-400">Shake Intensity</span>
                        <span className="font-mono">
                          {Math.round(selectedObj.handheldIntensity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={selectedObj.handheldIntensity}
                        onChange={(e) =>
                          updateObject<CameraSceneObject>(selectedObj.id, {
                            handheldIntensity: parseFloat(e.target.value),
                          })
                        }
                        className="w-full"
                      />
                    </div>
                  )}

                  {selectedObj.rig === 'dolly' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-zinc-400">
                          Track Waypoints ({selectedObj.dollyPath.length})
                        </span>
                        {selectedObj.dollyPath.length > 0 && (
                          <button
                            onClick={() => clearWaypoints(selectedObj.id)}
                            className="text-[10px] text-zinc-500 hover:text-red-400"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <button
                        onClick={() =>
                          updateUI({
                            pathEditObjectId:
                              ui.pathEditObjectId === selectedObj.id ? null : selectedObj.id,
                          })
                        }
                        className={`w-full py-1.5 rounded text-xs flex items-center justify-center gap-1.5 ${
                          ui.pathEditObjectId === selectedObj.id
                            ? 'bg-amber-500 text-zinc-950 font-semibold'
                            : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                        }`}
                      >
                        <Route className="w-3.5 h-3.5" />
                        {ui.pathEditObjectId === selectedObj.id
                          ? 'Stop Placing Track Points'
                          : 'Click Map/3D to Draw Track'}
                      </button>

                      {selectedObj.dollyPath.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {selectedObj.dollyPath.map((_, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-800 font-mono text-[10px]"
                            >
                              P{idx + 1}
                              <button
                                onClick={() => removeWaypoint(selectedObj.id, idx)}
                                className="text-zinc-500 hover:text-red-400"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      {selectedObj.dollyPath.length >= 2 && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-zinc-400">Dolly Position</span>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono">
                                {Math.round(selectedObj.dollyProgress * 100)}%
                              </span>
                              <button
                                onClick={() =>
                                  addKeyframe(
                                    selectedObj.id,
                                    'dollyProgress',
                                    selectedObj.dollyProgress
                                  )
                                }
                                title="Keyframe Dolly Position at Playhead"
                                className="p-1 rounded bg-amber-500/20 text-amber-300 hover:bg-amber-500/35"
                              >
                                <KeyRound className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={selectedObj.dollyProgress}
                            onChange={(e) =>
                              updateObject<CameraSceneObject>(selectedObj.id, {
                                dollyProgress: parseFloat(e.target.value),
                              })
                            }
                            className="w-full"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            );
          })()}

          {/* LIGHT PROPERTIES */}
          {selectedObj.category === 'light' && (
            <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                Lighting Fixture Controls
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-zinc-400">Intensity (Dimmer)</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-amber-300">{Math.round(selectedObj.intensity)}%</span>
                    <button
                      onClick={() =>
                        addKeyframe(selectedObj.id, 'intensity', selectedObj.intensity)
                      }
                      title="Keyframe Light Intensity at Playhead"
                      className="p-1 rounded bg-amber-500/20 text-amber-300 hover:bg-amber-500/35"
                    >
                      <KeyRound className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={selectedObj.intensity}
                  onChange={(e) =>
                    updateObject<LightSceneObject>(selectedObj.id, {
                      intensity: parseFloat(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>

              <label className="flex items-center justify-between text-[11px] text-zinc-300 cursor-pointer">
                <span>RGB Color Override</span>
                <input
                  type="checkbox"
                  checked={selectedObj.useRgbOverride}
                  onChange={(e) =>
                    updateObject<LightSceneObject>(selectedObj.id, {
                      useRgbOverride: e.target.checked,
                    })
                  }
                  className="accent-amber-500"
                />
              </label>

              {selectedObj.useRgbOverride ? (
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">RGB Color</span>
                  <input
                    type="color"
                    value={selectedObj.rgbColor}
                    onChange={(e) =>
                      updateObject<LightSceneObject>(selectedObj.id, {
                        rgbColor: e.target.value,
                      })
                    }
                    className="w-10 h-6 bg-transparent cursor-pointer"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-zinc-400">Color Temp (Kelvin)</span>
                      <span className="flex items-center gap-1.5 font-mono">
                        <span
                          className="w-3 h-3 rounded-full border border-zinc-600"
                          style={{
                            backgroundColor: kelvinToHex(selectedObj.kelvin, selectedObj.tint),
                          }}
                        />
                        {selectedObj.kelvin}K
                      </span>
                    </div>
                    <input
                      type="range"
                      min={2000}
                      max={10000}
                      step={100}
                      value={selectedObj.kelvin}
                      onChange={(e) =>
                        updateObject<LightSceneObject>(selectedObj.id, {
                          kelvin: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full"
                    />
                    <div className="flex justify-between text-[10px] font-mono text-zinc-500 mt-0.5">
                      <span>2000K</span>
                      <span>3200K</span>
                      <span>5600K</span>
                      <span>10000K</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-zinc-400">Green / Magenta Tint</span>
                      <span className="font-mono">{selectedObj.tint.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={selectedObj.tint}
                      onChange={(e) =>
                        updateObject<LightSceneObject>(selectedObj.id, {
                          tint: parseFloat(e.target.value),
                        })
                      }
                      className="w-full"
                    />
                  </div>
                </>
              )}

              {selectedObj.subType === 'fresnel' && (
                <>
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-zinc-400">Beam Angle</span>
                      <span className="font-mono">{selectedObj.beamAngle}°</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={90}
                      step={1}
                      value={selectedObj.beamAngle}
                      onChange={(e) =>
                        updateObject<LightSceneObject>(selectedObj.id, {
                          beamAngle: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-zinc-400">Penumbra (Softness)</span>
                      <span className="font-mono">{selectedObj.penumbra.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedObj.penumbra}
                      onChange={(e) =>
                        updateObject<LightSceneObject>(selectedObj.id, {
                          penumbra: parseFloat(e.target.value),
                        })
                      }
                      className="w-full"
                    />
                  </div>
                </>
              )}

              <label className="flex items-center justify-between pt-1 border-t border-zinc-800 text-[11px] text-zinc-300 cursor-pointer">
                <span>Cast Shadows</span>
                <input
                  type="checkbox"
                  checked={selectedObj.castShadow}
                  onChange={(e) =>
                    updateObject<LightSceneObject>(selectedObj.id, {
                      castShadow: e.target.checked,
                    })
                  }
                  className="accent-amber-500"
                />
              </label>
            </div>
          )}

          {/* GRIP PROPERTIES */}
          {selectedObj.category === 'grip' && (
            <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-purple-400">
                Grip &amp; Electric Modifier
              </div>
              {selectedObj.subType === 'bounce-board' && (
                <div>
                  <div className="text-[11px] text-zinc-400 mb-1">Reflective Surface</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['white', 'silver', 'gold'] as BounceSurface[]).map((surf) => (
                      <button
                        key={surf}
                        onClick={() =>
                          updateObject<GripSceneObject>(selectedObj.id, { bounceSurface: surf })
                        }
                        className={`py-1 rounded text-[11px] capitalize ${
                          selectedObj.bounceSurface === surf
                            ? 'bg-amber-500 text-zinc-950 font-semibold'
                            : 'bg-zinc-950 text-zinc-400 hover:bg-zinc-800 border border-zinc-800'
                        }`}
                      >
                        {surf}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {selectedObj.subType === 'diffusion-silk' && (
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-400">Silk Density</span>
                    <span className="font-mono">{Math.round(selectedObj.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={0.9}
                    step={0.05}
                    value={selectedObj.opacity}
                    onChange={(e) =>
                      updateObject<GripSceneObject>(selectedObj.id, {
                        opacity: parseFloat(e.target.value),
                      })
                    }
                    className="w-full"
                  />
                </div>
              )}
            </div>
          )}

          {/* MARK PROPERTIES */}
          {selectedObj.category === 'mark' && (
            <div className="p-2.5 rounded-md bg-zinc-900/90 border border-zinc-800 space-y-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Floor Tape Mark
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['red', 'blue', 'yellow'] as TapeMarkColor[]).map((col) => (
                  <button
                    key={col}
                    onClick={() =>
                      updateObject<MarkSceneObject>(selectedObj.id, { markColor: col })
                    }
                    className={`py-1 rounded text-[11px] capitalize ${
                      selectedObj.markColor === col
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-950 text-zinc-400 hover:bg-zinc-800 border border-zinc-800'
                    }`}
                  >
                    {col}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
