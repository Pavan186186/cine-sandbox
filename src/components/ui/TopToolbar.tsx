import React, { useMemo, useRef, useState } from 'react';
import {
  Clapperboard,
  Film,
  Download,
  Upload,
  Camera,
  Map,
  ClipboardList,
  Share,
  ChevronDown,
  MapPin,
  Sun,
  Compass,
  Grid,
  Globe,
  Loader2,
  SlidersHorizontal,
  Building2,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { LocationPresetId } from '../../types/scene';
import { exportLightingPlotPng, exportStoryboardPng } from '../../utils/exports';
import { formatTimeOfDay, getSunEnvironment } from '../../utils/color';

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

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
  const environment = useSceneStore((s) => s.environment);
  const ui = useSceneStore((s) => s.ui);

  const updateUI = useSceneStore((s) => s.updateUI);
  const updateEnvironment = useSceneStore((s) => s.updateEnvironment);
  const loadPreset = useSceneStore((s) => s.loadPreset);
  const exportSceneJson = useSceneStore((s) => s.exportSceneJson);
  const importSceneJson = useSceneStore((s) => s.importSceneJson);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Nominatim search state
  const [searchQuery, setSearchQuery] = useState(ui.location.label);
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [searching, setSearching] = useState(false);

  const sunEnv = useMemo(
    () =>
      ui.mapMode === 'satellite'
        ? getSunEnvironment(environment.timeOfDay, ui.location.lat, ui.location.lng)
        : getSunEnvironment(environment.timeOfDay),
    [ui.mapMode, environment.timeOfDay, ui.location.lat, ui.location.lng]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2200);
  };

  const handleLocationSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`
      );
      const data = (await resp.json()) as NominatimResult[];
      setSearchResults(Array.isArray(data) ? data : []);
      if (!data.length) showToast('No locations found');
    } catch {
      showToast('Location search unavailable');
    } finally {
      setSearching(false);
    }
  };

  const selectSearchResult = (res: NominatimResult) => {
    const shortName = res.display_name.split(',').slice(0, 2).join(', ');
    setSearchQuery(shortName);
    setSearchResults([]);
    updateUI({
      location: {
        lat: parseFloat(res.lat),
        lng: parseFloat(res.lon),
        zoom: 19,
        label: shortName,
      },
    });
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
    showToast('Scene saved (.json)');
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importSceneJson(String(reader.result || ''));
      showToast(ok ? 'Scene loaded' : 'Invalid scene JSON');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportStoryboard = () => {
    setExportOpen(false);
    const activeCam =
      objects.find((o) => o.category === 'camera' && o.id === activeCameraId) ??
      objects.find((o) => o.category === 'camera') ??
      null;
    const ok = exportStoryboardPng(
      viewfinderCanvasRef.current,
      activeCam?.category === 'camera' ? activeCam : null,
      ui.shotName
    );
    showToast(ok ? 'Storyboard PNG exported' : 'Viewfinder not ready');
  };

  const handleExportPlot = () => {
    setExportOpen(false);
    exportLightingPlotPng(objects, ui.shotName);
    showToast('Overhead Lighting Plot PNG exported');
  };

  return (
    <header className="fixed top-2.5 left-3 right-3 z-40 h-11 px-3 rounded-lg bg-[#1B1D22]/95 backdrop-blur-md border border-[#2D3039] shadow-2xl flex items-center justify-between gap-2">
      {/* Left: Brand + Mode Switcher + Nominatim Location Search */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-1.5 shrink-0 pr-1">
          <Clapperboard className="w-4 h-4 text-[#F5B82E]" />
          <span className="font-bold tracking-tight text-xs text-[#F3F4F6]">
            Cine<span className="text-[#F5B82E]">Sandbox</span>
          </span>
        </div>

        {/* Studio Blueprint / Real Location Mode Switcher */}
        <div className="flex items-center bg-[#131417] p-0.5 rounded-md border border-[#2D3039] shrink-0">
          <button
            onClick={() => updateUI({ mapMode: 'studio' })}
            className={`px-2 py-1 rounded text-[10px] font-medium uppercase tracking-wider flex items-center gap-1 transition-colors ${
              ui.mapMode === 'studio'
                ? 'bg-[#2D3039] text-[#F3F4F6]'
                : 'text-[#8B919E] hover:text-[#F3F4F6]'
            }`}
          >
            <Grid className="w-3 h-3" />
            <span className="hidden sm:inline">Studio Blueprint</span>
          </button>
          <button
            onClick={() => updateUI({ mapMode: 'satellite' })}
            className={`px-2 py-1 rounded text-[10px] font-medium uppercase tracking-wider flex items-center gap-1 transition-colors ${
              ui.mapMode === 'satellite'
                ? 'bg-[#F5B82E] text-[#131417] font-bold'
                : 'text-[#8B919E] hover:text-[#F3F4F6]'
            }`}
          >
            <Globe className="w-3 h-3" />
            <span className="hidden sm:inline">Real Location</span>
          </button>
        </div>

        {/* Nominatim Location Search Bar + Sync 3D Buildings (Real Location Mode) */}
        {ui.mapMode === 'satellite' && (
          <div className="flex items-center gap-1.5">
            <div className="relative hidden md:block">
              <form
                onSubmit={handleLocationSearch}
                className="flex items-center gap-1.5 bg-[#131417] border border-[#2D3039] focus-within:border-[#F5B82E] rounded-md px-2 py-1"
              >
                {searching ? (
                  <Loader2 className="w-3 h-3 text-[#F5B82E] animate-spin shrink-0" />
                ) : (
                  <MapPin className="w-3 h-3 text-[#8B919E] shrink-0" />
                )}
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search street or city..."
                  className="w-36 lg:w-48 bg-transparent text-[11px] text-[#F3F4F6] placeholder-[#8B919E] focus:outline-none"
                />
                <span className="hidden xl:inline text-[9px] font-mono tabular-nums text-[#8B919E] pl-1 border-l border-[#2D3039]">
                  {ui.location.lat.toFixed(4)}°, {ui.location.lng.toFixed(4)}°
                </span>
              </form>

              {searchResults.length > 0 && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setSearchResults([])} />
                  <div className="absolute left-0 mt-1.5 w-80 rounded-lg bg-[#1B1D22] border border-[#2D3039] shadow-2xl py-1 z-50">
                    {searchResults.map((res) => (
                      <button
                        key={res.place_id}
                        onClick={() => selectSearchResult(res)}
                        className="w-full px-3 py-1.5 text-left text-[11px] text-[#F3F4F6] hover:bg-[#2D3039] truncate flex items-center gap-2"
                      >
                        <MapPin className="w-3 h-3 text-[#F5B82E] shrink-0" />
                        <span className="truncate">{res.display_name}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              onClick={() => {
                updateUI({ buildingSyncNonce: ui.buildingSyncNonce + 1 });
                showToast('Syncing 3D OSM Buildings (150m radius)...');
              }}
              title="Sync 3D Buildings from OpenStreetMap"
              className="px-2 py-1 rounded-md bg-[#131417] hover:bg-[#2D3039] border border-[#2D3039] text-[10px] font-medium uppercase tracking-wider text-[#F3F4F6] flex items-center gap-1 shrink-0"
            >
              <Building2 className="w-3 h-3 text-[#38BDF8]" />
              <span className="hidden xl:inline">Sync 3D Buildings</span>
            </button>
          </div>
        )}
      </div>

      {/* Right: Set Presets, 180° Rule, Animate, Export, Save/Load, Time-of-Day */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Set Presets */}
        <div className="flex items-center gap-1 bg-[#131417] border border-[#2D3039] rounded-md px-2 py-1">
          <SlidersHorizontal className="w-3 h-3 text-[#8B919E] shrink-0" />
          <select
            defaultValue=""
            onChange={(e) => {
              if (!e.target.value) return;
              loadPreset(e.target.value as LocationPresetId);
              showToast(`Loaded: ${e.target.options[e.target.selectedIndex].text}`);
              e.target.value = '';
            }}
            className="bg-transparent text-[10px] uppercase tracking-wider text-[#F3F4F6] focus:outline-none cursor-pointer"
          >
            <option value="" disabled className="bg-[#1B1D22]">
              Set Presets
            </option>
            <option value="soundstage" className="bg-[#1B1D22]">
              Empty Soundstage
            </option>
            <option value="interrogation" className="bg-[#1B1D22]">
              Interrogation Room
            </option>
            <option value="night-alley" className="bg-[#1B1D22]">
              Night Alley
            </option>
          </select>
        </div>

        {/* 180° Rule Toggle */}
        <button
          onClick={() => updateUI({ show180Rule: !ui.show180Rule })}
          className={`px-2 py-1 rounded-md text-[10px] font-medium uppercase tracking-wider flex items-center gap-1 border transition-colors ${
            ui.show180Rule
              ? 'bg-[#E5484D]/15 border-[#E5484D] text-[#F3F4F6]'
              : 'bg-[#131417] border-[#2D3039] text-[#8B919E] hover:text-[#F3F4F6]'
          }`}
        >
          <Compass className="w-3 h-3" />
          <span className="hidden lg:inline">180° Rule: {ui.show180Rule ? 'ON' : 'OFF'}</span>
        </button>

        {/* Animate Toggle */}
        <button
          onClick={() => updateUI({ showTimeline: !ui.showTimeline })}
          className={`px-2 py-1 rounded-md text-[10px] font-medium uppercase tracking-wider flex items-center gap-1 border transition-colors ${
            ui.showTimeline
              ? 'bg-[#F5B82E] border-[#F5B82E] text-[#131417] font-bold'
              : 'bg-[#131417] border-[#2D3039] text-[#F3F4F6] hover:bg-[#2D3039]'
          }`}
        >
          <Film className="w-3 h-3" />
          <span className="hidden sm:inline">Animate</span>
        </button>

        {/* Export Dropdown */}
        <div className="relative">
          <button
            onClick={() => setExportOpen((o) => !o)}
            className="px-2 py-1 rounded-md text-[10px] font-medium uppercase tracking-wider bg-[#131417] hover:bg-[#2D3039] border border-[#2D3039] text-[#F3F4F6] flex items-center gap-1"
          >
            <Share className="w-3 h-3 text-[#F5B82E]" />
            <span className="hidden sm:inline">Export</span>
            <ChevronDown className="w-3 h-3 text-[#8B919E]" />
          </button>

          {exportOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setExportOpen(false)} />
              <div className="absolute right-0 mt-1.5 w-52 rounded-lg bg-[#1B1D22] border border-[#2D3039] shadow-2xl py-1 z-50 text-xs">
                <button
                  onClick={handleExportStoryboard}
                  className="w-full px-3 py-2 text-left text-[#F3F4F6] hover:bg-[#2D3039] flex items-center gap-2"
                >
                  <Camera className="w-3.5 h-3.5 text-[#F5B82E]" />
                  Storyboard Frame (.png)
                </button>
                <button
                  onClick={handleExportPlot}
                  className="w-full px-3 py-2 text-left text-[#F3F4F6] hover:bg-[#2D3039] flex items-center gap-2"
                >
                  <Map className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Overhead Lighting Plot (.png)
                </button>
                <button
                  onClick={() => {
                    setExportOpen(false);
                    onOpenGearList();
                  }}
                  className="w-full px-3 py-2 text-left text-[#F3F4F6] hover:bg-[#2D3039] flex items-center gap-2"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-[#34D399]" />
                  Production Gear List
                </button>
              </div>
            </>
          )}
        </div>

        {/* Save / Load */}
        <button
          onClick={handleSaveJson}
          title="Save Scene (.json)"
          className="p-1.5 rounded-md bg-[#131417] hover:bg-[#2D3039] border border-[#2D3039] text-[#F3F4F6]"
        >
          <Download className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => fileInputRef.current?.click()}
          title="Load Scene (.json)"
          className="p-1.5 rounded-md bg-[#131417] hover:bg-[#2D3039] border border-[#2D3039] text-[#F3F4F6]"
        >
          <Upload className="w-3.5 h-3.5" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleLoadJson}
        />

        {/* Compact Time-of-Day Sun Slider (05:00 – 22:00) */}
        <div className="hidden lg:flex items-center gap-2 pl-2 ml-1 border-l border-[#2D3039]">
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-mono tabular-nums text-[#F3F4F6] leading-none">
              {sunEnv.label} {formatTimeOfDay(environment.timeOfDay)}
            </span>
            <input
              type="range"
              min={5}
              max={22}
              step={0.15}
              value={Math.max(5, Math.min(22, environment.timeOfDay))}
              onChange={(e) => updateEnvironment({ timeOfDay: parseFloat(e.target.value) })}
              className="w-24 mt-1"
            />
          </div>
          <Sun className="w-4 h-4 text-[#F5B82E] shrink-0" />
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-3 py-1.5 rounded-md bg-[#1B1D22] border border-[#F5B82E] text-[#F5B82E] text-xs font-mono shadow-2xl">
          {toast}
        </div>
      )}
    </header>
  );
};
