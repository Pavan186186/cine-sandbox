import { create } from 'zustand';
import {
  ActorSceneObject,
  CameraCut,
  CameraSceneObject,
  EnvironmentState,
  GripSceneObject,
  Keyframe,
  KeyframeProperty,
  LightSceneObject,
  LocationPresetId,
  MarkSceneObject,
  MoodPresetId,
  ObjectCategory,
  ObjectSubType,
  PropSceneObject,
  SavedShot,
  SceneObject,
  SerializedScene,
  SetSceneObject,
  ShotSizeId,
  TimelineState,
  TransformMode,
  Vec3,
  ViewfinderSettings,
  WorkspaceUIState,
} from '../types/scene';
import { getDefaultStarterPreset, getLocationPreset } from '../utils/presets';
import { evaluateSpline } from '../utils/spline';
import { calculateOptics } from '../utils/optics';
import { playSfx } from '../utils/sfx';

const STORAGE_KEY = 'cinesandbox-autosave-v1';

let idCounter = 100;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

const defaultPreset = getDefaultStarterPreset();

const DEFAULT_VIEWFINDER: ViewfinderSettings = {
  aspectRatio: '2.39:1',
  showMattes: true,
  showThirds: true,
  showCrosshair: false,
  showTelemetry: true,
  lut: 'rec709',
  filmGrain: false,
  falseColor: false,
  dofEnabled: true,
};

const DEFAULT_TIMELINE: TimelineState = {
  duration: 15,
  fps: 24,
  currentTime: 0,
  isPlaying: false,
  loop: true,
  keyframes: [],
  cameraCuts: [],
};

const DEFAULT_UI: WorkspaceUIState = {
  gridSnap: false,
  gridSize: 0.5,
  transformMode: 'translate',
  show2DView: true,
  showViewfinder: true,
  showTimeline: false,
  show180Rule: false,
  showDofOverlay: true,
  showElevationWidget: false,
  autoTargetLock: true,
  proMode: false,
  soundEnabled: true,
  measureMode: false,
  autoKey: false,
  mapMode: 'studio',
  location: {
    lat: 34.0405,
    lng: -118.2345,
    zoom: 19,
    label: 'Arts District, Los Angeles',
  },
  buildingSyncNonce: 0,
  placementTool: null,
  pathEditObjectId: null,
  shotName: 'SC01_A_MASTER',
};

function loadSavedState(): Partial<SerializedScene> | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SerializedScene;
    if (parsed && Array.isArray(parsed.objects) && parsed.objects.length > 0) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

const saved = typeof window !== 'undefined' ? loadSavedState() : null;

export interface HistorySnapshot {
  objects: SceneObject[];
  environment: EnvironmentState;
  viewfinder: ViewfinderSettings;
  keyframes: Keyframe[];
}

export interface SceneStoreState {
  objects: SceneObject[];
  selectedId: string | null;
  activeCameraId: string | null;
  previousCameraId: string | null;
  environment: EnvironmentState;
  viewfinder: ViewfinderSettings;
  timeline: TimelineState;
  ui: WorkspaceUIState;

  // Multi-Shot List & Real Location OSM occluder footprints
  shots: SavedShot[];
  osmBuildingPolygons: [number, number][][];
  setOsmBuildingPolygons: (polys: [number, number][][]) => void;
  saveShot: (name?: string, thumbnail?: string) => void;
  loadShot: (shotId: string) => void;
  deleteShot: (shotId: string) => void;

  // Full Undo / Redo History
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  // Object actions
  selectObject: (id: string | null) => void;
  setActiveCamera: (id: string) => void;
  spawnObject: (category: ObjectCategory, subType: ObjectSubType, atPos?: [number, number]) => string;
  updateObject: <T extends SceneObject>(id: string, patch: Partial<T>) => void;
  removeObject: (id: string) => void;
  duplicateObject: (id: string) => void;

  // Director quick helpers
  applyMoodPreset: (mood: MoodPresetId) => void;
  frameCameraShot: (cameraId: string, shotSize: ShotSizeId) => void;

  // Spline waypoint actions
  addWaypoint: (objectId: string, point: Vec3) => void;
  updateWaypoint: (objectId: string, index: number, point: Vec3) => void;
  removeWaypoint: (objectId: string, index: number) => void;
  clearWaypoints: (objectId: string) => void;

  // Environment & Viewfinder & UI
  updateEnvironment: (patch: Partial<EnvironmentState>) => void;
  updateViewfinder: (patch: Partial<ViewfinderSettings>) => void;
  updateUI: (patch: Partial<WorkspaceUIState>) => void;
  setTransformMode: (mode: TransformMode) => void;
  toggleGridSnap: () => void;

  // Timeline actions
  setCurrentTime: (time: number) => void;
  togglePlay: () => void;
  setIsPlaying: (playing: boolean) => void;
  toggleLoop: () => void;
  addKeyframe: (objectId: string, property: KeyframeProperty, value: number, time?: number) => void;
  removeKeyframe: (id: string) => void;
  addCameraCut: (cameraId: string, time?: number) => void;
  removeCameraCut: (id: string) => void;
  stepTimeline: (dt: number) => void;

  // Presets & Serialization
  loadPreset: (presetId: LocationPresetId) => void;
  exportSceneJson: () => string;
  importSceneJson: (jsonText: string) => boolean;
}

function interpolateKeyframes(keyframes: Keyframe[], objectId: string, property: KeyframeProperty, time: number): number | null {
  const list = keyframes
    .filter((k) => k.objectId === objectId && k.property === property)
    .sort((a, b) => a.time - b.time);
  if (list.length === 0) return null;
  if (time <= list[0].time) return list[0].value;
  if (time >= list[list.length - 1].time) return list[list.length - 1].value;

  for (let i = 0; i < list.length - 1; i++) {
    const k0 = list[i];
    const k1 = list[i + 1];
    if (time >= k0.time && time <= k1.time) {
      const span = k1.time - k0.time;
      const t = span > 0 ? (time - k0.time) / span : 0;
      // Smoothstep easing for cinematic camera & dimmer motion
      const smooth = t * t * (3 - 2 * t);
      return k0.value + (k1.value - k0.value) * smooth;
    }
  }
  return null;
}

function applyTimelineToObjects(
  objects: SceneObject[],
  keyframes: Keyframe[],
  time: number
): SceneObject[] {
  if (keyframes.length === 0) return objects;
  let changed = false;

  const updated = objects.map((obj) => {
    if (obj.category === 'camera') {
      const dollyVal = interpolateKeyframes(keyframes, obj.id, 'dollyProgress', time);
      const focusVal = interpolateKeyframes(keyframes, obj.id, 'focusDistance', time);
      if (dollyVal === null && focusVal === null) return obj;
      changed = true;
      const nextCam: CameraSceneObject = { ...obj };
      if (focusVal !== null) nextCam.focusDistance = focusVal;
      if (dollyVal !== null) {
        nextCam.dollyProgress = dollyVal;
        if (nextCam.dollyPath.length >= 2) {
          const sample = evaluateSpline(nextCam.dollyPath, dollyVal);
          if (sample) nextCam.position = sample.position;
        }
      }
      return nextCam;
    }

    if (obj.category === 'actor') {
      const pathVal = interpolateKeyframes(keyframes, obj.id, 'pathProgress', time);
      if (pathVal === null) return obj;
      changed = true;
      const nextActor: ActorSceneObject = { ...obj, pathProgress: pathVal };
      if (nextActor.path.length >= 2) {
        const sample = evaluateSpline(nextActor.path, pathVal);
        if (sample) {
          nextActor.position = sample.position;
          nextActor.rotation = [nextActor.rotation[0], sample.yaw, nextActor.rotation[2]];
        }
      }
      return nextActor;
    }

    if (obj.category === 'light') {
      const intVal = interpolateKeyframes(keyframes, obj.id, 'intensity', time);
      if (intVal === null) return obj;
      changed = true;
      return { ...obj, intensity: intVal } as LightSceneObject;
    }

    return obj;
  });

  return changed ? updated : objects;
}

let saveTimer: number | null = null;

function saveToLocalStorage(state: SceneStoreState) {
  if (typeof window === 'undefined') return;
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      const payload: SerializedScene = {
        version: 1,
        shotName: state.ui.shotName,
        objects: state.objects,
        activeCameraId: state.activeCameraId,
        environment: state.environment,
        viewfinder: state.viewfinder,
        shots: state.shots,
        timeline: {
          duration: state.timeline.duration,
          fps: state.timeline.fps,
          keyframes: state.timeline.keyframes,
          cameraCuts: state.timeline.cameraCuts,
        },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, 400);
}

export const useSceneStore = create<SceneStoreState>((set, get) => ({
  objects: saved?.objects ?? defaultPreset.objects,
  selectedId: null,
  activeCameraId: saved?.activeCameraId ?? defaultPreset.activeCameraId,
  previousCameraId: null,
  environment: saved?.environment ?? defaultPreset.environment,
  viewfinder: saved?.viewfinder ?? DEFAULT_VIEWFINDER,
  timeline: {
    ...DEFAULT_TIMELINE,
    ...(saved?.timeline ?? {}),
  },
  ui: {
    ...DEFAULT_UI,
    shotName: saved?.shotName ?? DEFAULT_UI.shotName,
  },
  shots: saved?.shots ?? [],
  osmBuildingPolygons: [],
  past: [],
  future: [],

  setOsmBuildingPolygons: (polys) => set({ osmBuildingPolygons: polys }),

  saveShot: (name, thumbnail) => {
    const s = get();
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const nextLabel = name?.trim() || `SC01_${letters[s.shots.length % letters.length]}`;
    const shot: SavedShot = {
      id: nextId('shot'),
      name: nextLabel,
      objects: JSON.parse(JSON.stringify(s.objects)),
      activeCameraId: s.activeCameraId,
      environment: { ...s.environment },
      viewfinder: { ...s.viewfinder },
      thumbnail,
    };
    playSfx('shutter', s.ui.soundEnabled);
    set((st) => ({
      shots: [...st.shots, shot],
      ui: { ...st.ui, shotName: nextLabel },
    }));
    saveToLocalStorage(get());
  },

  loadShot: (shotId) => {
    const s = get();
    const shot = s.shots.find((sh) => sh.id === shotId);
    if (!shot) return;
    s.pushHistory();
    playSfx('tick', s.ui.soundEnabled);
    set((st) => ({
      objects: JSON.parse(JSON.stringify(shot.objects)),
      activeCameraId: shot.activeCameraId,
      selectedId: null,
      environment: { ...shot.environment },
      viewfinder: { ...shot.viewfinder },
      ui: { ...st.ui, shotName: shot.name },
    }));
    saveToLocalStorage(get());
  },

  deleteShot: (shotId) => {
    playSfx('delete', get().ui.soundEnabled);
    set((st) => ({
      shots: st.shots.filter((sh) => sh.id !== shotId),
    }));
    saveToLocalStorage(get());
  },

  pushHistory: () => {
    set((state) => ({
      past: [
        ...state.past.slice(-39),
        {
          objects: JSON.parse(JSON.stringify(state.objects)),
          environment: { ...state.environment },
          viewfinder: { ...state.viewfinder },
          keyframes: JSON.parse(JSON.stringify(state.timeline.keyframes)),
        },
      ],
      future: [],
    }));
  },

  undo: () => {
    const state = get();
    if (state.past.length === 0) return;
    const prev = state.past[state.past.length - 1];
    const currentSnap: HistorySnapshot = {
      objects: JSON.parse(JSON.stringify(state.objects)),
      environment: { ...state.environment },
      viewfinder: { ...state.viewfinder },
      keyframes: JSON.parse(JSON.stringify(state.timeline.keyframes)),
    };
    playSfx('undo', state.ui.soundEnabled);
    set({
      objects: prev.objects,
      environment: prev.environment,
      viewfinder: prev.viewfinder,
      timeline: { ...state.timeline, keyframes: prev.keyframes },
      past: state.past.slice(0, -1),
      future: [currentSnap, ...state.future.slice(0, 39)],
    });
    saveToLocalStorage(get());
  },

  redo: () => {
    const state = get();
    if (state.future.length === 0) return;
    const next = state.future[0];
    const currentSnap: HistorySnapshot = {
      objects: JSON.parse(JSON.stringify(state.objects)),
      environment: { ...state.environment },
      viewfinder: { ...state.viewfinder },
      keyframes: JSON.parse(JSON.stringify(state.timeline.keyframes)),
    };
    playSfx('tick', state.ui.soundEnabled);
    set({
      objects: next.objects,
      environment: next.environment,
      viewfinder: next.viewfinder,
      timeline: { ...state.timeline, keyframes: next.keyframes },
      past: [...state.past.slice(-39), currentSnap],
      future: state.future.slice(1),
    });
    saveToLocalStorage(get());
  },

  selectObject: (id) => set({ selectedId: id }),

  setActiveCamera: (id) =>
    set((state) => ({
      previousCameraId: state.activeCameraId && state.activeCameraId !== id ? state.activeCameraId : state.previousCameraId,
      activeCameraId: id,
    })),

  spawnObject: (category, subType, atPos) => {
    const state = get();
    const countOfType = state.objects.filter((o) => o.subType === subType).length + 1;
    const offset = ((countOfType - 1) % 5) * 0.5;
    const posX = atPos ? atPos[0] : offset;
    const posZ = atPos ? atPos[1] : offset;
    let newObj: SceneObject;

    if (category === 'set') {
      const names: Record<string, string> = {
        wall: 'Standard Wall',
        'window-wall': 'Window Wall',
        'door-wall': 'Doorway Wall',
        floor: 'Floor Tile',
        ceiling: 'Ceiling Panel',
        stairs: 'Stairs',
      };
      newObj = {
        id: nextId('set'),
        name: `${names[subType] || 'Set Piece'} ${countOfType}`,
        category: 'set',
        subType: subType as SetSceneObject['subType'],
        position: [posX, subType === 'ceiling' ? 3.2 : 0, atPos ? posZ : subType === 'floor' ? 0 : -2 + offset],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        color: subType === 'floor' ? '#2c303a' : '#525866',
        roughness: 0.85,
        metalness: 0.05,
        wildWall: false,
      };
    } else if (category === 'prop') {
      const names: Record<string, string> = {
        table: 'Table',
        chair: 'Chair',
        sofa: 'Sofa',
        'desk-lamp': 'Desk Lamp',
        car: 'Car',
        streetlight: 'Streetlight',
        tree: 'Tree',
      };
      const defaultColors: Record<string, string> = {
        table: '#7c5c42',
        chair: '#525866',
        sofa: '#475569',
        'desk-lamp': '#272b36',
        car: '#3b4a6b',
        streetlight: '#333945',
        tree: '#2f6e49',
      };
      newObj = {
        id: nextId('prop'),
        name: `${names[subType] || 'Prop'} ${countOfType}`,
        category: 'prop',
        subType: subType as PropSceneObject['subType'],
        position: [posX, 0, posZ],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        color: defaultColors[subType] || '#64748b',
        roughness: subType === 'car' ? 0.25 : 0.65,
        metalness: subType === 'car' || subType === 'streetlight' ? 0.65 : 0.1,
      };
    } else if (category === 'actor') {
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const label = letters[(countOfType - 1) % letters.length];
      newObj = {
        id: nextId('actor'),
        name: `Actor ${label}`,
        category: 'actor',
        subType: 'mannequin',
        position: [posX, 0, posZ],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        height: 1.75,
        shirtColor: countOfType % 2 === 0 ? '#ef4444' : '#3b82f6',
        pantsColor: '#1e293b',
        pose: 'standing',
        path: [],
        pathProgress: 0,
      };
    } else if (category === 'camera') {
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const camCount = state.objects.filter((o) => o.category === 'camera').length;
      const label = letters[camCount % letters.length];
      newObj = {
        id: nextId('cam'),
        name: `Cam ${label}`,
        category: 'camera',
        subType: 'cinema-camera',
        position: [atPos ? posX : 1.5 + offset, 1.6, atPos ? posZ : 4.5],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        sensor: 'super-35',
        focalLength: 50,
        tStop: 2.0,
        focusDistance: 4.5,
        anamorphic: 1,
        rig: 'tripod',
        handheldIntensity: 0.25,
        dollyPath: [],
        dollyProgress: 0,
      };
    } else if (category === 'light') {
      const names: Record<string, string> = {
        fresnel: 'Key Light',
        'led-panel': 'LED Panel',
        practical: 'Practical',
        'rgb-tube': 'RGB Tube',
      };
      newObj = {
        id: nextId('light'),
        name: `${names[subType] || 'Light'} ${countOfType}`,
        category: 'light',
        subType: subType as LightSceneObject['subType'],
        position: [atPos ? posX : 2 + offset, subType === 'practical' ? 1.4 : 2.8, atPos ? posZ : 2 + offset],
        rotation: [-0.45, 0.65, 0],
        scale: [1, 1, 1],
        visible: true,
        intensity: subType === 'practical' ? 35 : 65,
        kelvin: subType === 'practical' ? 2800 : 5600,
        tint: 0,
        useRgbOverride: subType === 'rgb-tube',
        rgbColor: subType === 'rgb-tube' ? '#00e5ff' : '#ffffff',
        castShadow: subType === 'fresnel',
        beamAngle: 45,
        penumbra: 0.5,
      };
    } else if (category === 'grip') {
      const names: Record<string, string> = {
        'neg-fill': 'Neg Fill Flag',
        'bounce-board': 'Bounce Board',
        'diffusion-silk': 'Diffusion Silk',
      };
      newObj = {
        id: nextId('grip'),
        name: `${names[subType] || 'Grip'} ${countOfType}`,
        category: 'grip',
        subType: subType as GripSceneObject['subType'],
        position: [atPos ? posX : -1.8 + offset, 0, atPos ? posZ : 1.2 + offset],
        rotation: [0, 0.5, 0],
        scale: [1, 1, 1],
        visible: true,
        bounceSurface: 'white',
        opacity: subType === 'diffusion-silk' ? 0.55 : 1,
      };
    } else {
      // mark
      const colors: ('red' | 'blue' | 'yellow')[] = ['red', 'blue', 'yellow'];
      const markColor = colors[(countOfType - 1) % colors.length];
      newObj = {
        id: nextId('mark'),
        name: `Mark ${countOfType}`,
        category: 'mark',
        subType: 'tape-mark',
        position: [posX, 0.01, posZ],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        markColor,
        label: `M${countOfType}`,
      };
    }

    get().pushHistory();
    playSfx('pop', get().ui.soundEnabled);

    set((s) => ({
      objects: [...s.objects, newObj],
      selectedId: newObj.id,
      activeCameraId:
        newObj.category === 'camera' && !s.activeCameraId ? newObj.id : s.activeCameraId,
    }));
    saveToLocalStorage(get());
    return newObj.id;
  },

  updateObject: (id, patch) => {
    const currentState = get();
    set((state) => ({
      objects: state.objects.map((obj) => {
        if (obj.id !== id) return obj;
        const merged = { ...obj, ...patch } as SceneObject;
        // If dollyProgress or pathProgress is scrubbed manually, sync position along spline
        if (merged.category === 'camera' && 'dollyProgress' in patch && merged.dollyPath.length >= 2) {
          const sample = evaluateSpline(merged.dollyPath, merged.dollyProgress);
          if (sample) merged.position = sample.position;
        }
        if (merged.category === 'actor' && 'pathProgress' in patch && merged.path.length >= 2) {
          const sample = evaluateSpline(merged.path, merged.pathProgress);
          if (sample) {
            merged.position = sample.position;
            merged.rotation = [merged.rotation[0], sample.yaw, merged.rotation[2]];
          }
        }
        return merged;
      }),
    }));

    // Auto-Key support when Timeline is open and Auto-Key is active
    if (currentState.ui.showTimeline && currentState.ui.autoKey) {
      const p = patch as Record<string, unknown>;
      if (typeof p.focusDistance === 'number') {
        get().addKeyframe(id, 'focusDistance', p.focusDistance);
      }
      if (typeof p.dollyProgress === 'number') {
        get().addKeyframe(id, 'dollyProgress', p.dollyProgress);
      }
      if (typeof p.pathProgress === 'number') {
        get().addKeyframe(id, 'pathProgress', p.pathProgress);
      }
      if (typeof p.intensity === 'number') {
        get().addKeyframe(id, 'intensity', p.intensity);
      }
    }

    saveToLocalStorage(get());
  },

  removeObject: (id) => {
    get().pushHistory();
    playSfx('delete', get().ui.soundEnabled);
    set((state) => {
      const remaining = state.objects.filter((o) => o.id !== id);
      const nextActiveCam =
        state.activeCameraId === id
          ? remaining.find((o) => o.category === 'camera')?.id ?? null
          : state.activeCameraId;
      return {
        objects: remaining,
        selectedId: state.selectedId === id ? null : state.selectedId,
        activeCameraId: nextActiveCam,
        timeline: {
          ...state.timeline,
          keyframes: state.timeline.keyframes.filter((k) => k.objectId !== id),
          cameraCuts: state.timeline.cameraCuts.filter((c) => c.cameraId !== id),
        },
        ui: {
          ...state.ui,
          pathEditObjectId: state.ui.pathEditObjectId === id ? null : state.ui.pathEditObjectId,
        },
      };
    });
    saveToLocalStorage(get());
  },

  duplicateObject: (id) => {
    const state = get();
    const orig = state.objects.find((o) => o.id === id);
    if (!orig) return;
    state.pushHistory();
    playSfx('pop', state.ui.soundEnabled);
    const copy: SceneObject = {
      ...JSON.parse(JSON.stringify(orig)),
      id: nextId(orig.category),
      name: `${orig.name} Copy`,
      position: [orig.position[0] + 0.8, orig.position[1], orig.position[2] + 0.8],
    };
    set((s) => ({
      objects: [...s.objects, copy],
      selectedId: copy.id,
    }));
    saveToLocalStorage(get());
  },

  applyMoodPreset: (mood) => {
    const state = get();
    state.pushHistory();
    playSfx('tick', state.ui.soundEnabled);

    const configs: Record<
      MoodPresetId,
      {
        timeOfDay: number;
        fogDensity: number;
        ambientIntensity: number;
        lut: ViewfinderSettings['lut'];
        filmGrain: boolean;
        lightKelvin: number;
        neonRgb?: [string, string];
      }
    > = {
      'golden-hour': {
        timeOfDay: 17.6,
        fogDensity: 0.022,
        ambientIntensity: 0.34,
        lut: 'warm-film',
        filmGrain: false,
        lightKelvin: 3000,
      },
      'film-noir': {
        timeOfDay: 22.5,
        fogDensity: 0.042,
        ambientIntensity: 0.12,
        lut: 'noir',
        filmGrain: true,
        lightKelvin: 5200,
      },
      'cyber-neon': {
        timeOfDay: 23.2,
        fogDensity: 0.048,
        ambientIntensity: 0.14,
        lut: 'teal-orange',
        filmGrain: false,
        lightKelvin: 5600,
        neonRgb: ['#00e5ff', '#ff2a85'],
      },
      'warm-indie': {
        timeOfDay: 16.4,
        fogDensity: 0.018,
        ambientIntensity: 0.38,
        lut: 'warm-film',
        filmGrain: true,
        lightKelvin: 3400,
      },
      'daylight-doc': {
        timeOfDay: 11.8,
        fogDensity: 0.008,
        ambientIntensity: 0.55,
        lut: 'rec709',
        filmGrain: false,
        lightKelvin: 5600,
      },
    };

    const cfg = configs[mood];
    let lightIdx = 0;

    set((s) => ({
      environment: {
        ...s.environment,
        timeOfDay: cfg.timeOfDay,
        fogDensity: cfg.fogDensity,
        ambientIntensity: cfg.ambientIntensity,
        skyEnabled: true,
      },
      viewfinder: {
        ...s.viewfinder,
        lut: cfg.lut,
        filmGrain: cfg.filmGrain,
      },
      objects: s.objects.map((o) => {
        if (o.category !== 'light') return o;
        lightIdx += 1;
        if (cfg.neonRgb) {
          return {
            ...o,
            useRgbOverride: true,
            rgbColor: cfg.neonRgb[(lightIdx - 1) % cfg.neonRgb.length],
            intensity: Math.max(55, o.intensity),
          };
        }
        return {
          ...o,
          useRgbOverride: false,
          kelvin: cfg.lightKelvin,
        };
      }),
    }));
    saveToLocalStorage(get());
  },

  frameCameraShot: (cameraId, shotSize) => {
    const state = get();
    const cam = state.objects.find(
      (o): o is CameraSceneObject => o.id === cameraId && o.category === 'camera'
    );
    if (!cam) return;

    const actors = state.objects.filter(
      (o): o is ActorSceneObject => o.category === 'actor' && o.visible
    );
    if (actors.length === 0) return;

    state.pushHistory();
    playSfx('shutter', state.ui.soundEnabled);

    // Pick closest actor to camera
    let target = actors[0];
    let minD = Infinity;
    for (const a of actors) {
      const d = Math.hypot(a.position[0] - cam.position[0], a.position[2] - cam.position[2]);
      if (d < minD) {
        minD = d;
        target = a;
      }
    }

    const optics = calculateOptics(
      cam.sensor,
      cam.focalLength,
      cam.tStop,
      cam.focusDistance,
      cam.anamorphic
    );
    const halfVFovRad = ((optics.vFovDeg / 2) * Math.PI) / 180;
    const tanHalfV = Math.max(0.1, Math.tan(halfVFovRad));

    // Desired vertical frame height at subject plane for each classic shot size
    const frameHeightMap: Record<ShotSizeId, number> = {
      CU: 0.62,
      MS: 1.25,
      WS: 2.8,
      OTS: 1.15,
    };
    const desiredDist = Math.max(
      1.1,
      Math.min(18, frameHeightMap[shotSize] / (2 * tanHalfV))
    );

    // Direction from target actor toward current camera (or actor's front +Z if overlapping)
    let dirX = cam.position[0] - target.position[0];
    let dirZ = cam.position[2] - target.position[2];
    const currLen = Math.hypot(dirX, dirZ);
    if (currLen < 0.2) {
      dirX = Math.sin(target.rotation[1]);
      dirZ = Math.cos(target.rotation[1]);
    } else {
      dirX /= currLen;
      dirZ /= currLen;
    }

    // For OTS, offset slightly to the side (or behind 2nd actor if present)
    if (shotSize === 'OTS') {
      if (actors.length >= 2) {
        const other = actors.find((a) => a.id !== target.id) ?? actors[0];
        const vx = other.position[0] - target.position[0];
        const vz = other.position[2] - target.position[2];
        const vLen = Math.hypot(vx, vz) || 1;
        dirX = vx / vLen + (-vz / vLen) * 0.25;
        dirZ = vz / vLen + (vx / vLen) * 0.25;
        const nLen = Math.hypot(dirX, dirZ) || 1;
        dirX /= nLen;
        dirZ /= nLen;
      } else {
        const sideX = -dirZ;
        const sideZ = dirX;
        dirX = dirX * 0.88 + sideX * 0.45;
        dirZ = dirZ * 0.88 + sideZ * 0.45;
      }
    }

    const eyeY = target.height * 0.87;
    const camY = shotSize === 'CU' ? eyeY : shotSize === 'WS' ? 1.5 : eyeY - 0.05;
    const newX = Number((target.position[0] + dirX * desiredDist).toFixed(2));
    const newZ = Number((target.position[2] + dirZ * desiredDist).toFixed(2));

    // Aim camera directly at target actor's face (-Z forward in Three.js)
    const toX = target.position[0] - newX;
    const toZ = target.position[2] - newZ;
    const yaw = Math.atan2(-toX, -toZ);
    const pitch = Math.atan2(eyeY - camY, desiredDist);

    state.updateObject<CameraSceneObject>(cam.id, {
      position: [newX, Number(camY.toFixed(2)), newZ],
      rotation: [Number(pitch.toFixed(3)), Number(yaw.toFixed(3)), 0],
      focusDistance: Number(desiredDist.toFixed(2)),
    });
  },

  addWaypoint: (objectId, point) => {
    set((state) => ({
      objects: state.objects.map((obj) => {
        if (obj.id !== objectId) return obj;
        if (obj.category === 'camera') {
          const y = obj.position[1] || 1.6;
          return {
            ...obj,
            rig: 'dolly',
            dollyPath: [...obj.dollyPath, [point[0], y, point[2]]],
          };
        }
        if (obj.category === 'actor') {
          return {
            ...obj,
            path: [...obj.path, [point[0], 0, point[2]]],
          };
        }
        return obj;
      }),
    }));
    saveToLocalStorage(get());
  },

  updateWaypoint: (objectId, index, point) => {
    set((state) => ({
      objects: state.objects.map((obj) => {
        if (obj.id !== objectId) return obj;
        if (obj.category === 'camera') {
          const next = [...obj.dollyPath];
          next[index] = point;
          return { ...obj, dollyPath: next };
        }
        if (obj.category === 'actor') {
          const next = [...obj.path];
          next[index] = point;
          return { ...obj, path: next };
        }
        return obj;
      }),
    }));
    saveToLocalStorage(get());
  },

  removeWaypoint: (objectId, index) => {
    set((state) => ({
      objects: state.objects.map((obj) => {
        if (obj.id !== objectId) return obj;
        if (obj.category === 'camera') {
          return { ...obj, dollyPath: obj.dollyPath.filter((_, i) => i !== index) };
        }
        if (obj.category === 'actor') {
          return { ...obj, path: obj.path.filter((_, i) => i !== index) };
        }
        return obj;
      }),
    }));
    saveToLocalStorage(get());
  },

  clearWaypoints: (objectId) => {
    set((state) => ({
      objects: state.objects.map((obj) => {
        if (obj.id !== objectId) return obj;
        if (obj.category === 'camera') return { ...obj, dollyPath: [] };
        if (obj.category === 'actor') return { ...obj, path: [] };
        return obj;
      }),
    }));
    saveToLocalStorage(get());
  },

  updateEnvironment: (patch) => {
    set((state) => ({ environment: { ...state.environment, ...patch } }));
    saveToLocalStorage(get());
  },

  updateViewfinder: (patch) => {
    set((state) => ({ viewfinder: { ...state.viewfinder, ...patch } }));
    saveToLocalStorage(get());
  },

  updateUI: (patch) => {
    set((state) => ({ ui: { ...state.ui, ...patch } }));
    if ('shotName' in patch) saveToLocalStorage(get());
  },

  setTransformMode: (mode) => set((state) => ({ ui: { ...state.ui, transformMode: mode } })),

  toggleGridSnap: () => set((state) => ({ ui: { ...state.ui, gridSnap: !state.ui.gridSnap } })),

  setCurrentTime: (time) => {
    set((state) => {
      const clamped = Math.max(0, Math.min(state.timeline.duration, time));
      const updatedObjects = applyTimelineToObjects(state.objects, state.timeline.keyframes, clamped);
      // Apply camera cuts
      const cuts = [...state.timeline.cameraCuts].sort((a, b) => a.time - b.time);
      let nextCam = state.activeCameraId;
      for (const cut of cuts) {
        if (clamped >= cut.time) nextCam = cut.cameraId;
      }
      return {
        objects: updatedObjects,
        previousCameraId: nextCam !== state.activeCameraId ? state.activeCameraId : state.previousCameraId,
        activeCameraId: nextCam,
        timeline: { ...state.timeline, currentTime: clamped },
      };
    });
  },

  togglePlay: () =>
    set((state) => ({
      timeline: { ...state.timeline, isPlaying: !state.timeline.isPlaying },
    })),

  setIsPlaying: (playing) =>
    set((state) => ({
      timeline: { ...state.timeline, isPlaying: playing },
    })),

  toggleLoop: () =>
    set((state) => ({
      timeline: { ...state.timeline, loop: !state.timeline.loop },
    })),

  addKeyframe: (objectId, property, value, time) => {
    set((state) => {
      const t = Number((time ?? state.timeline.currentTime).toFixed(2));
      // Replace existing keyframe at nearly the same timestamp for same object & property
      const filtered = state.timeline.keyframes.filter(
        (k) => !(k.objectId === objectId && k.property === property && Math.abs(k.time - t) < 0.08)
      );
      const kf: Keyframe = {
        id: nextId('kf'),
        objectId,
        property,
        time: t,
        value,
      };
      return {
        timeline: {
          ...state.timeline,
          keyframes: [...filtered, kf],
        },
      };
    });
    saveToLocalStorage(get());
  },

  removeKeyframe: (id) => {
    set((state) => ({
      timeline: {
        ...state.timeline,
        keyframes: state.timeline.keyframes.filter((k) => k.id !== id),
      },
    }));
    saveToLocalStorage(get());
  },

  addCameraCut: (cameraId, time) => {
    set((state) => {
      const t = Number((time ?? state.timeline.currentTime).toFixed(2));
      const filtered = state.timeline.cameraCuts.filter((c) => Math.abs(c.time - t) >= 0.08);
      const cut: CameraCut = { id: nextId('cut'), time: t, cameraId };
      return {
        timeline: {
          ...state.timeline,
          cameraCuts: [...filtered, cut].sort((a, b) => a.time - b.time),
        },
      };
    });
    saveToLocalStorage(get());
  },

  removeCameraCut: (id) => {
    set((state) => ({
      timeline: {
        ...state.timeline,
        cameraCuts: state.timeline.cameraCuts.filter((c) => c.id !== id),
      },
    }));
    saveToLocalStorage(get());
  },

  stepTimeline: (dt) => {
    const state = get();
    if (!state.timeline.isPlaying) return;
    let nextTime = state.timeline.currentTime + dt;
    if (nextTime >= state.timeline.duration) {
      if (state.timeline.loop) {
        nextTime = nextTime % state.timeline.duration;
      } else {
        nextTime = state.timeline.duration;
        set((s) => ({ timeline: { ...s.timeline, isPlaying: false } }));
      }
    }
    state.setCurrentTime(nextTime);
  },

  loadPreset: (presetId) => {
    const preset = getLocationPreset(presetId);
    set((state) => ({
      objects: JSON.parse(JSON.stringify(preset.objects)),
      selectedId: null,
      activeCameraId: preset.activeCameraId,
      previousCameraId: null,
      environment: { ...preset.environment },
      timeline: {
        ...DEFAULT_TIMELINE,
      },
      ui: {
        ...state.ui,
        pathEditObjectId: null,
        shotName: preset.name.toUpperCase().replace(/\s+/g, '_'),
      },
    }));
    saveToLocalStorage(get());
  },

  exportSceneJson: () => {
    const state = get();
    const payload: SerializedScene = {
      version: 1,
      shotName: state.ui.shotName,
      objects: state.objects,
      activeCameraId: state.activeCameraId,
      environment: state.environment,
      viewfinder: state.viewfinder,
      shots: state.shots,
      timeline: {
        duration: state.timeline.duration,
        fps: state.timeline.fps,
        keyframes: state.timeline.keyframes,
        cameraCuts: state.timeline.cameraCuts,
      },
    };
    return JSON.stringify(payload, null, 2);
  },

  importSceneJson: (jsonText) => {
    try {
      const parsed = JSON.parse(jsonText) as SerializedScene;
      if (!parsed || !Array.isArray(parsed.objects)) return false;
      set((state) => ({
        objects: parsed.objects,
        selectedId: null,
        activeCameraId:
          parsed.activeCameraId ?? parsed.objects.find((o) => o.category === 'camera')?.id ?? null,
        previousCameraId: null,
        environment: parsed.environment ?? state.environment,
        viewfinder: parsed.viewfinder ?? state.viewfinder,
        shots: Array.isArray(parsed.shots) ? parsed.shots : state.shots,
        timeline: {
          ...DEFAULT_TIMELINE,
          ...(parsed.timeline ?? {}),
        },
        ui: {
          ...state.ui,
          shotName: parsed.shotName ?? state.ui.shotName,
          pathEditObjectId: null,
        },
      }));
      saveToLocalStorage(get());
      return true;
    } catch {
      return false;
    }
  },
}));
