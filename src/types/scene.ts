export type Vec3 = [number, number, number];

export type ObjectCategory = 'set' | 'prop' | 'actor' | 'camera' | 'light' | 'grip' | 'mark';

export type SetSubType = 'wall' | 'window-wall' | 'door-wall' | 'floor' | 'ceiling' | 'stairs';
export type PropSubType = 'table' | 'chair' | 'sofa' | 'desk-lamp' | 'car' | 'streetlight' | 'tree';
export type ActorSubType = 'mannequin';
export type CameraSubType = 'cinema-camera';
export type LightSubType = 'fresnel' | 'led-panel' | 'practical' | 'rgb-tube';
export type GripSubType = 'neg-fill' | 'bounce-board' | 'diffusion-silk';
export type MarkSubType = 'tape-mark';

export type ObjectSubType =
  | SetSubType
  | PropSubType
  | ActorSubType
  | CameraSubType
  | LightSubType
  | GripSubType
  | MarkSubType;

export type SensorPresetId =
  | 'imax-70'
  | 'arri-65'
  | 'red-vraptor'
  | 'full-frame'
  | 'super-35'
  | '16mm'
  | 'smartphone';

export type ActorPose = 'standing' | 'sitting' | 'walking' | 'action';

export type CameraRigType = 'tripod' | 'handheld' | 'dolly';

export type AnamorphicSqueeze = 1 | 1.33 | 2;

export type AspectRatioId =
  | '1.43:1'
  | '1.90:1'
  | '2.39:1'
  | '1.85:1'
  | '16:9'
  | '4:3'
  | '9:16';

export type MoodPresetId = 'golden-hour' | 'film-noir' | 'cyber-neon' | 'warm-indie' | 'daylight-doc';

export type ShotSizeId = 'CU' | 'MS' | 'WS' | 'OTS';

export type FilmLutId = 'rec709' | 'noir' | 'teal-orange' | 'warm-film';

export type BounceSurface = 'white' | 'silver' | 'gold';

export type TapeMarkColor = 'red' | 'blue' | 'yellow';

export interface BaseSceneObject {
  id: string;
  name: string;
  category: ObjectCategory;
  subType: ObjectSubType;
  position: Vec3;
  rotation: Vec3; // Euler radians [x, y, z]
  scale: Vec3;
  visible: boolean;
}

export interface SetSceneObject extends BaseSceneObject {
  category: 'set';
  subType: SetSubType;
  color: string;
  roughness: number;
  metalness: number;
  wildWall: boolean; // When true: semi-transparent in 3D editor, hidden in Director's Viewfinder, outline kept in 2D
}

export interface PropSceneObject extends BaseSceneObject {
  category: 'prop';
  subType: PropSubType;
  color: string;
  roughness: number;
  metalness: number;
}

export interface ActorSceneObject extends BaseSceneObject {
  category: 'actor';
  subType: ActorSubType;
  height: number; // 1.5 - 2.0m
  shirtColor: string;
  pantsColor: string;
  pose: ActorPose;
  path: Vec3[]; // Catmull-Rom blocking waypoints
  pathProgress: number; // 0..1
}

export interface CameraSceneObject extends BaseSceneObject {
  category: 'camera';
  subType: CameraSubType;
  sensor: SensorPresetId;
  focalLength: number; // 14 - 200mm
  tStop: number; // 1.4 - 22
  focusDistance: number; // 0.3 - 50m
  anamorphic: AnamorphicSqueeze;
  rig: CameraRigType;
  handheldIntensity: number; // 0 - 1
  dollyPath: Vec3[]; // Catmull-Rom dolly track waypoints
  dollyProgress: number; // 0..1
}

export interface LightSceneObject extends BaseSceneObject {
  category: 'light';
  subType: LightSubType;
  intensity: number; // 0 - 100 (scaled per fixture type)
  kelvin: number; // 2000 - 10000K
  tint: number; // -1 (green) to +1 (magenta)
  useRgbOverride: boolean;
  rgbColor: string;
  castShadow: boolean;
  beamAngle: number; // degrees (10 - 90)
  penumbra: number; // 0 - 1
}

export interface GripSceneObject extends BaseSceneObject {
  category: 'grip';
  subType: GripSubType;
  bounceSurface: BounceSurface;
  opacity: number;
}

export interface MarkSceneObject extends BaseSceneObject {
  category: 'mark';
  subType: MarkSubType;
  markColor: TapeMarkColor;
  label: string;
}

export type SceneObject =
  | SetSceneObject
  | PropSceneObject
  | ActorSceneObject
  | CameraSceneObject
  | LightSceneObject
  | GripSceneObject
  | MarkSceneObject;

export interface EnvironmentState {
  timeOfDay: number; // 0 - 24
  fogDensity: number; // 0 - 0.12
  ambientIntensity: number; // 0 - 1.5
  skyEnabled: boolean;
}

export interface ViewfinderSettings {
  aspectRatio: AspectRatioId;
  showMattes: boolean;
  showThirds: boolean;
  showCrosshair: boolean;
  showTelemetry: boolean;
  lut: FilmLutId;
  filmGrain: boolean;
  falseColor: boolean;
  dofEnabled: boolean;
}

export type KeyframeProperty =
  | 'dollyProgress'
  | 'focusDistance'
  | 'pathProgress'
  | 'intensity';

export interface Keyframe {
  id: string;
  objectId: string;
  property: KeyframeProperty;
  time: number; // seconds (0..15)
  value: number;
}

export interface CameraCut {
  id: string;
  time: number; // seconds (0..15)
  cameraId: string;
}

export interface TimelineState {
  duration: number; // 15s
  fps: number; // 24
  currentTime: number;
  isPlaying: boolean;
  loop: boolean;
  keyframes: Keyframe[];
  cameraCuts: CameraCut[];
}

export type TransformMode = 'translate' | 'rotate' | 'scale';

export type MapMode = 'studio' | 'satellite';

export interface LocationState {
  lat: number;
  lng: number;
  zoom: number;
  label: string;
}

export interface PlacementTool {
  slot: number;
  category: ObjectCategory;
  subType: ObjectSubType;
  label: string;
}

export interface WorkspaceUIState {
  gridSnap: boolean;
  gridSize: number;
  transformMode: TransformMode;
  show2DView: boolean;
  showViewfinder: boolean;
  showTimeline: boolean;
  show180Rule: boolean;
  showDofOverlay: boolean;
  showElevationWidget: boolean;
  autoTargetLock: boolean;
  proMode: boolean;
  soundEnabled: boolean;
  measureMode: boolean;
  autoKey: boolean;
  mapMode: MapMode;
  location: LocationState;
  buildingSyncNonce: number;
  placementTool: PlacementTool | null;
  pathEditObjectId: string | null;
  shotName: string;
}

export type LocationPresetId = 'default' | 'soundstage' | 'interrogation' | 'night-alley';

export interface SavedShot {
  id: string;
  name: string;
  objects: SceneObject[];
  activeCameraId: string | null;
  environment: EnvironmentState;
  viewfinder: ViewfinderSettings;
  thumbnail?: string;
}

export interface SerializedScene {
  version: number;
  shotName: string;
  objects: SceneObject[];
  activeCameraId: string | null;
  environment: EnvironmentState;
  viewfinder: ViewfinderSettings;
  shots?: SavedShot[];
  timeline: {
    duration: number;
    fps: number;
    keyframes: Keyframe[];
    cameraCuts: CameraCut[];
  };
}
