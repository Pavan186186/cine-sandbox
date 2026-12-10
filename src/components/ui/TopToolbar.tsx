import React, { useRef, useState } from 'react';
import {
  Clapperboard,
  Play,
  Pause,
  Magnet,
  Columns2,
  Video,
  Download,
  Upload,
  Camera,
  Map,
  ClipboardList,
  Compass,
  FolderOpen,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { LocationPresetId } from '../../types/scene';
import { exportLightingPlotPng, exportStoryboardPng } from '../../utils/exports';

interface TopToolbarProps {
  viewfinderCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  onOpenGearList: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  viewfinderCanvasRef,
  onOpenGearList,
}) => {
  const objects = useSceneStore((s) => s.objects);
  const activeCameraId = useSceneStore((s) => s.activeCameraId);
  const ui = useSceneStore((s) => s.ui);
  const isPlaying = useSceneStore((s) => s.timeline.isPlaying);

  const togglePlay = useSceneStore((s) => s.togglePlay);
  const toggleGridSnap = useSceneStore((s) => s.toggleGridSnap);
  const updateUI = useSceneStore((s) => s.updateUI);
  const loadPreset = useSceneStore((s) => s.loadPreset);
  const exportSceneJson = useSceneStore((s) => s.exportSceneJson);
  const importSceneJson = useSceneStore((s) => s.importSceneJson);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2200);
  };

  const handleSaveJson = () => {
    const json = exportSceneJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (ui.shotName || 'cinesandbox-scene').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `${safeName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Scene JSON saved');
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importSceneJson(String(reader.result || ''));
      showToast(ok ? 'Scene loaded successfully' : 'Invalid scene JSON file');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportStoryboard = () => {
    const activeCam =
      objects.find((o) => o.category === 'camera' && o.id === activeCameraId) ??
      objects.find((o) => o.category === 'camera') ??
      null;
    const ok = exportStoryboardPng(
      viewfinderCanvasRef.current,
      activeCam?.category === 'camera' ? activeCam : null,
      ui.shotName
    );
    showToast(ok ? 'Storyboard PNG exported' : 'Open Viewfinder to capture storyboard');
  };

  const handleExportPlot = () => {
    exportLightingPlotPng(objects, ui.shotName);
    showToast('Overhead Lighting Plot PNG exported');
  };

  return (
    <header className="h-12 bg-[#111318] border-b border-zinc-800 px-3 flex items-center justify-between gap-2 shrink-0 z-30">
      {/* Left: Branding + Shot Name + Preset Loader */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-md bg-amber-500/15 border border-amber-500/50 flex items-center justify-center">
            <Clapperboard className="w-4 h-4 text-amber-400" />
          </div>
          <span className="font-bold tracking-tight text-sm text-zinc-100">
            Cine<span className="text-amber-400">Sandbox</span>
          </span>
        </div>

        <div className="h-5 w-px bg-zinc-800 hidden md:block" />

        <input
          type="text"
          value={ui.shotName}
          onChange={(e) => updateUI({ shotName: e.target.value })}
          title="Shot Name (stamped on exports)"
          className="hidden lg:block w-36 bg-zinc-900/90 border border-zinc-800 rounded px-2 py-1 text-xs font-mono text-zinc-200 focus:outline-none focus:border-amber-500"
        />

        <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded px-1.5 py-0.5">
          <FolderOpen className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <select
            defaultValue=""
            onChange={(e) => {
              if (!e.target.value) return;
              loadPreset(e.target.value as LocationPresetId);
              showToast(`Loaded preset: ${e.target.options[e.target.selectedIndex].text}`);
              e.target.value = '';
            }}
            className="bg-transparent text-xs text-zinc-200 focus:outline-none cursor-pointer pr-1"
          >
            <option value="" disabled className="bg-zinc-900">
              Load Set Preset...
            </option>
            <option value="soundstage" className="bg-zinc-900">
              Empty Soundstage
            </option>
            <option value="interrogation" className="bg-zinc-900">
              Interrogation Room
            </option>
            <option value="night-alley" className="bg-zinc-900">
              Night Alley
            </option>
          </select>
        </div>
      </div>

      {/* Center: Playback & Workspace Toggles */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={togglePlay}
          title={isPlaying ? 'Pause Timeline' : 'Play Timeline'}
          className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
            isPlaying
              ? 'bg-amber-500 text-zinc-950 font-semibold'
              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
          }`}
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isPlaying ? 'Pause' : 'Play'}</span>
        </button>

        <button
          onClick={toggleGridSnap}
          title="Toggle 0.5m Grid Snap (G)"
          className={`px-2 py-1 rounded text-xs flex items-center gap-1 border transition-colors ${
            ui.gridSnap
              ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Magnet className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Snap</span>
        </button>

        <button
          onClick={() => updateUI({ show2DView: !ui.show2DView })}
          title="Toggle 2D/3D Split View"
          className={`px-2 py-1 rounded text-xs flex items-center gap-1 border transition-colors ${
            ui.show2DView
              ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Columns2 className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">2D/3D</span>
        </button>

        <button
          onClick={() => updateUI({ showViewfinder: !ui.showViewfinder })}
          title="Toggle Director's Viewfinder"
          className={`px-2 py-1 rounded text-xs flex items-center gap-1 border transition-colors ${
            ui.showViewfinder
              ? 'bg-red-500/15 border-red-500/50 text-red-300'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Video className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Viewfinder</span>
        </button>

        <button
          onClick={() => updateUI({ show180Rule: !ui.show180Rule })}
          title="Toggle 180° Rule Line of Action"
          className={`px-2 py-1 rounded text-xs flex items-center gap-1 border transition-colors ${
            ui.show180Rule
              ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">180°</span>
        </button>
      </div>

      {/* Right: Save, Load & Techvis Exports */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleExportStoryboard}
          title="Export Storyboard Frame PNG"
          className="px-2 py-1 rounded text-xs bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 flex items-center gap-1"
        >
          <Camera className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden 2xl:inline">Storyboard</span>
        </button>

        <button
          onClick={handleExportPlot}
          title="Export Overhead Lighting Plot PNG"
          className="px-2 py-1 rounded text-xs bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 flex items-center gap-1"
        >
          <Map className="w-3.5 h-3.5 text-sky-400" />
          <span className="hidden 2xl:inline">Plot</span>
        </button>

        <button
          onClick={onOpenGearList}
          title="Production Gear List"
          className="px-2 py-1 rounded text-xs bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 flex items-center gap-1"
        >
          <ClipboardList className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden 2xl:inline">Gear</span>
        </button>

        <div className="h-5 w-px bg-zinc-800" />

        <button
          onClick={handleSaveJson}
          title="Save Scene (.json)"
          className="px-2 py-1 rounded text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center gap-1"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Save</span>
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          title="Load Scene (.json)"
          className="px-2 py-1 rounded text-xs bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 flex items-center gap-1"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Load</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleLoadJson}
        />
      </div>

      {/* Transient Toast */}
      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-3 py-1.5 rounded-md bg-zinc-900 border border-amber-500/60 text-amber-300 text-xs font-mono shadow-xl">
          {toast}
        </div>
      )}
    </header>
  );
};
