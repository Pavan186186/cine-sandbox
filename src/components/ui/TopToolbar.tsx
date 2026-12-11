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
  Building2,
  Undo2,
  Redo2,
  Volume2,
  VolumeX,
  Palette,
  Sparkles,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { LocationPresetId, MoodPresetId } from '../../types/scene';
import { exportLightingPlotPng, exportStoryboardPng } from '../../utils/exports';
import { formatTimeOfDay, getSunEnvironment } from '../../utils/color';
import { playSfx } from '../../utils/sfx';

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const MOOD_ITEMS: { id: MoodPresetId; label: string; dot: string }[] = [
  { id: 'golden-hour', label: 'Golden Hour', dot: '#F97316' },
  { id: 'film-noir', label: 'Film Noir', dot: '#E5E7EB' },
  { id: 'cyber-neon', label: 'Cyber Neon', dot: '#06B6D4' },
  { id: 'warm-indie', label: 'Warm Indie', dot: '#FBBF24' },
  { id: 'daylight-doc', label: 'Daylight Doc', dot: '#38BDF8' },
];

const SET_ITEMS: { id: LocationPresetId; label: string }[] = [
  { id: 'soundstage', label: 'Empty Soundstage' },
  { id: 'interrogation', label: 'Interrogation Room' },
  { id: 'night-alley', label: 'Night Alley' },
];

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
  const viewfinder = useSceneStore((s) => s.viewfinder);
  const shots = useSceneStore((s) => s.shots);
  const ui = useSceneStore((s) => s.ui);
  const canUndo = useSceneStore((s) => s.past.length > 0);
  const canRedo = useSceneStore((s) => s.future.length > 0);

  const updateUI = useSceneStore((s) => s.updateUI);
  const updateEnvironment = useSceneStore((s) => s.updateEnvironment);
  const loadPreset = useSceneStore((s) => s.loadPreset);
  const applyMoodPreset = useSceneStore((s) => s.applyMoodPreset);
  const saveShot = useSceneStore((s) => s.saveShot);
  const loadShot = useSceneStore((s) => s.loadShot);
  const deleteShot = useSceneStore((s) => s.deleteShot);
  const undo = useSceneStore((s) => s.undo);
  const redo = useSceneStore((s) => s.redo);
  const exportSceneJson = useSceneStore((s) => s.exportSceneJson);
  const importSceneJson = useSceneStore((s) => s.importSceneJson);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [openMenu, setOpenMenu] = useState<'scene' | 'shots' | 'export' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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

  const handleSaveShot = () => {
    let thumb: string | undefined;
    try {
      if (viewfinderCanvasRef.current) {
        const tmp = document.createElement('canvas');
        tmp.width = 160;
        tmp.height = 90;
        const ctx = tmp.getContext('2d');
        if (ctx) {
          ctx.drawImage(viewfinderCanvasRef.current, 0, 0, 160, 90);
          thumb = tmp.toDataURL('image/jpeg', 0.65);
        }
      }
    } catch {
      // ignore thumbnail errors
    }
    saveShot(undefined, thumb);
    showToast('Shot added to Shot List');
  };

  const handleSaveJson = () => {
    setOpenMenu(null);
    const json = exportSceneJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (ui.shotName || 'cinesandbox-scene').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `${safeName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    playSfx('tick', ui.soundEnabled);
    showToast('Project saved (.json)');
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importSceneJson(String(reader.result || ''));
      showToast(ok ? 'Project loaded' : 'Invalid scene JSON');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportStoryboard = () => {
    setOpenMenu(null);
    const activeCam =
      objects.find((o) => o.category === 'camera' && o.id === activeCameraId) ??
      objects.find((o) => o.category === 'camera') ??
      null;
    const ok = exportStoryboardPng(
      viewfinderCanvasRef.current,
      activeCam?.category === 'camera' ? activeCam : null,
      ui.shotName,
      viewfinder
    );
    playSfx('shutter', ui.soundEnabled);
    showToast(ok ? 'Storyboard PNG exported (LUT + Mattes baked)' : 'Viewfinder not ready');
  };

  const handleExportPlot = () => {
    setOpenMenu(null);
    exportLightingPlotPng(objects, ui.shotName);
    playSfx('shutter', ui.soundEnabled);
    showToast('Overhead Lighting Plot PNG exported');
  };

  return (
    <header className="fixed top-2.5 left-3 right-3 z-40 h-12 px-3 rounded-xl bg-[#1C1E26]/95 backdrop-blur-md border border-[#323646] border-b-2 border-b-[#111218] shadow-2xl flex items-center justify-between gap-2">
      {/* Left: Brand + Studio/Real Location + Search */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 shrink-0 pr-1">
          <div className="w-7 h-7 rounded-lg bg-[#F97316] border-b-2 border-[#C2410C] flex items-center justify-center shadow-sm">
            <Clapperboard className="w-4 h-4 text-[#140E08]" />
          </div>
          <span className="font-extrabold tracking-tight text-sm text-[#F8FAFC] hidden sm:inline">
            Cine<span className="text-[#FBBF24]">Sandbox</span>
          </span>
        </div>

        <div className="flex items-center bg-[#13151B] p-0.5 rounded-lg border border-[#2F3342] shrink-0">
          <button
            onClick={() => {
              playSfx('tick', ui.soundEnabled);
              updateUI({ mapMode: 'studio' });
            }}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-all ${
              ui.mapMode === 'studio'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Studio</span>
          </button>
          <button
            onClick={() => {
              playSfx('tick', ui.soundEnabled);
              updateUI({ mapMode: 'satellite' });
            }}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-all ${
              ui.mapMode === 'satellite'
                ? 'bg-[#10B981] text-[#052e16] shadow-sm'
                : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Real Location</span>
          </button>
        </div>

        {ui.mapMode === 'satellite' && (
          <div className="flex items-center gap-1.5">
            <div className="relative hidden md:block">
              <form
                onSubmit={handleLocationSearch}
                className="flex items-center gap-1.5 bg-[#13151B] border border-[#2F3342] focus-within:border-[#10B981] rounded-lg px-2 py-1"
              >
                {searching ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#10B981] animate-spin shrink-0" />
                ) : (
                  <MapPin className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                )}
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search street..."
                  className="w-28 lg:w-40 bg-transparent text-xs text-[#F8FAFC] placeholder-[#6B7280] focus:outline-none"
                />
              </form>

              {searchResults.length > 0 && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setSearchResults([])} />
                  <div className="absolute left-0 mt-1.5 w-80 rounded-xl bg-[#1C1E26] border border-[#323646] shadow-2xl py-1 z-50">
                    {searchResults.map((res) => (
                      <button
                        key={res.place_id}
                        onClick={() => selectSearchResult(res)}
                        className="w-full px-3 py-2 text-left text-xs text-[#F8FAFC] hover:bg-[#2A2E3B] truncate flex items-center gap-2"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                        <span className="truncate">{res.display_name}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              onClick={() => {
                playSfx('tick', ui.soundEnabled);
                updateUI({ buildingSyncNonce: ui.buildingSyncNonce + 1 });
                showToast('Syncing 3D OSM Buildings...');
              }}
              title="Sync 3D Buildings from OpenStreetMap"
              className="p-1.5 rounded-lg bg-[#232630] hover:bg-[#2D3140] border border-[#363B4B] text-[#38BDF8] shrink-0"
            >
              <Building2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Right: Clean, Breathable Studio Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Undo / Redo */}
        <div className="hidden sm:flex items-center gap-0.5 bg-[#13151B] p-0.5 rounded-lg border border-[#2F3342]">
          <button
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1 rounded text-[#D1D5DB] hover:bg-[#2A2E3B] disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="p-1 rounded text-[#D1D5DB] hover:bg-[#2A2E3B] disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Unified Sets & Moods Popover */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'scene' ? null : 'scene')}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#232630] hover:bg-[#2D3140] border border-[#363B4B] border-b-2 border-b-[#13151B] text-[#F8FAFC] flex items-center gap-1.5"
          >
            <Palette className="w-3.5 h-3.5 text-[#F472B6]" />
            <span>Scene</span>
            <ChevronDown className="w-3 h-3 text-[#9CA3AF]" />
          </button>
          {openMenu === 'scene' && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setOpenMenu(null)} />
              <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-[#1C1E26] border border-[#323646] shadow-2xl p-2 z-50 space-y-2">
                <div>
                  <div className="text-[10px] font-bold text-[#9CA3AF] px-2 mb-1">1-Click Moods</div>
                  {MOOD_ITEMS.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        applyMoodPreset(m.id);
                        setOpenMenu(null);
                        showToast(`Mood: ${m.label}`);
                      }}
                      className="w-full px-2 py-1.5 rounded-lg text-left text-xs font-medium text-[#F8FAFC] hover:bg-[#2A2E3B] flex items-center gap-2"
                    >
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.dot }} />
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="border-t border-[#2F3342] pt-2">
                  <div className="text-[10px] font-bold text-[#9CA3AF] px-2 mb-1">Set Presets</div>
                  {SET_ITEMS.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        playSfx('pop', ui.soundEnabled);
                        loadPreset(s.id);
                        setOpenMenu(null);
                        showToast(`Loaded: ${s.label}`);
                      }}
                      className="w-full px-2 py-1.5 rounded-lg text-left text-xs font-medium text-[#F8FAFC] hover:bg-[#2A2E3B]"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Multi-Shot List Popover */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'shots' ? null : 'shots')}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#232630] hover:bg-[#2D3140] border border-[#363B4B] border-b-2 border-b-[#13151B] text-[#F8FAFC] flex items-center gap-1.5"
          >
            <Layers className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Shots</span>
            {shots.length > 0 && (
              <span className="px-1.5 rounded-full bg-[#38BDF8] text-[#082F49] text-[10px] font-bold">
                {shots.length}
              </span>
            )}
          </button>
          {openMenu === 'shots' && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setOpenMenu(null)} />
              <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-[#1C1E26] border border-[#323646] shadow-2xl p-2 z-50 space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-[#F8FAFC]">Shot List</span>
                  <button
                    onClick={handleSaveShot}
                    className="px-2 py-1 rounded-lg bg-[#10B981] hover:bg-emerald-400 text-[#052e16] text-[11px] font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    Save Shot
                  </button>
                </div>
                {shots.length === 0 ? (
                  <p className="text-[11px] text-[#9CA3AF] px-1 py-2">
                    Save multiple setups (Master, OTS, Close-Up) in one project and jump between them.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto">
                    {shots.map((sh) => (
                      <div
                        key={sh.id}
                        onClick={() => {
                          loadShot(sh.id);
                          setOpenMenu(null);
                          showToast(`Switched to ${sh.name}`);
                        }}
                        className="flex items-center gap-2 p-1.5 rounded-lg bg-[#13151B] hover:bg-[#2A2E3B] border border-[#2F3342] cursor-pointer group"
                      >
                        {sh.thumbnail ? (
                          <img
                            src={sh.thumbnail}
                            alt={sh.name}
                            className="w-12 h-7 object-cover rounded border border-[#323646] shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-7 rounded bg-[#232630] shrink-0" />
                        )}
                        <span className="flex-1 text-xs font-mono font-semibold text-[#F8FAFC] truncate">
                          {sh.name}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteShot(sh.id);
                          }}
                          className="p-1 text-[#9CA3AF] hover:text-[#F43F5E] opacity-60 group-hover:opacity-100"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Simple / Pro */}
        <button
          onClick={() => {
            playSfx('tick', ui.soundEnabled);
            updateUI({ proMode: !ui.proMode });
          }}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border-b-2 active:translate-y-[1px] transition-all ${
            ui.proMode
              ? 'bg-[#A855F7] border-[#7E22CE] text-white'
              : 'bg-[#232630] border-[#13151B] text-[#C084FC] hover:bg-[#2D3140]'
          }`}
        >
          <Sparkles className="w-3 h-3" />
          {ui.proMode ? 'Pro' : 'Simple'}
        </button>

        {/* 180° Rule */}
        <button
          onClick={() => {
            playSfx('tick', ui.soundEnabled);
            updateUI({ show180Rule: !ui.show180Rule });
          }}
          title="Toggle 180° Line of Action"
          className={`p-1.5 rounded-lg border-b-2 active:translate-y-[1px] transition-all ${
            ui.show180Rule
              ? 'bg-[#F43F5E] border-[#BE123C] text-white'
              : 'bg-[#232630] border-[#13151B] text-[#9CA3AF] hover:text-white'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
        </button>

        {/* Animate */}
        <button
          onClick={() => {
            playSfx('tick', ui.soundEnabled);
            updateUI({ showTimeline: !ui.showTimeline });
          }}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border-b-2 active:translate-y-[1px] transition-all ${
            ui.showTimeline
              ? 'bg-[#FBBF24] border-[#D97706] text-[#1A1305]'
              : 'bg-[#232630] border-[#13151B] text-[#F8FAFC] hover:bg-[#2D3140]'
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Animate</span>
        </button>

        {/* Unified Export & File Menu */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'export' ? null : 'export')}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#232630] hover:bg-[#2D3140] border border-[#363B4B] border-b-2 border-b-[#13151B] text-[#F8FAFC] flex items-center gap-1"
          >
            <Share className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span className="hidden sm:inline">Export</span>
            <ChevronDown className="w-3 h-3 text-[#9CA3AF]" />
          </button>

          {openMenu === 'export' && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setOpenMenu(null)} />
              <div className="absolute right-0 mt-1.5 w-56 rounded-xl bg-[#1C1E26] border border-[#323646] shadow-2xl p-1.5 z-50 text-xs space-y-0.5">
                <button
                  onClick={handleExportStoryboard}
                  className="w-full px-3 py-2 rounded-lg text-left text-[#F8FAFC] hover:bg-[#2A2E3B] flex items-center gap-2"
                >
                  <Camera className="w-3.5 h-3.5 text-[#F97316]" />
                  Storyboard Frame (.png)
                </button>
                <button
                  onClick={handleExportPlot}
                  className="w-full px-3 py-2 rounded-lg text-left text-[#F8FAFC] hover:bg-[#2A2E3B] flex items-center gap-2"
                >
                  <Map className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Lighting Plot (.png)
                </button>
                <button
                  onClick={() => {
                    setOpenMenu(null);
                    onOpenGearList();
                  }}
                  className="w-full px-3 py-2 rounded-lg text-left text-[#F8FAFC] hover:bg-[#2A2E3B] flex items-center gap-2"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-[#10B981]" />
                  Production Gear List
                </button>
                <div className="border-t border-[#2F3342] my-1" />
                <button
                  onClick={handleSaveJson}
                  className="w-full px-3 py-2 rounded-lg text-left text-[#F8FAFC] hover:bg-[#2A2E3B] flex items-center gap-2"
                >
                  <Download className="w-3.5 h-3.5 text-[#FBBF24]" />
                  Save Project (.json)
                </button>
                <button
                  onClick={() => {
                    setOpenMenu(null);
                    fileInputRef.current?.click();
                  }}
                  className="w-full px-3 py-2 rounded-lg text-left text-[#F8FAFC] hover:bg-[#2A2E3B] flex items-center gap-2"
                >
                  <Upload className="w-3.5 h-3.5 text-[#C084FC]" />
                  Load Project (.json)
                </button>
              </div>
            </>
          )}
        </div>

        <button
          onClick={() => updateUI({ soundEnabled: !ui.soundEnabled })}
          title={ui.soundEnabled ? 'Mute SFX' : 'Enable SFX'}
          className="p-1.5 rounded-lg bg-[#232630] hover:bg-[#2D3140] border border-[#363B4B] text-[#9CA3AF] hover:text-white"
        >
          {ui.soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#34D399]" /> : <VolumeX className="w-3.5 h-3.5" />}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleLoadJson}
        />

        {/* Compact Time-of-Day Sun Slider */}
        <div className="hidden lg:flex items-center gap-1.5 pl-2 ml-0.5 border-l border-[#323646]">
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-mono tabular-nums text-[#FBBF24] font-semibold leading-none">
              {sunEnv.label} {formatTimeOfDay(environment.timeOfDay)}
            </span>
            <input
              type="range"
              min={5}
              max={22}
              step={0.15}
              value={Math.max(5, Math.min(22, environment.timeOfDay))}
              onChange={(e) => updateEnvironment({ timeOfDay: parseFloat(e.target.value) })}
              className="w-20 mt-1"
            />
          </div>
          <Sun className="w-4 h-4 text-[#F97316] shrink-0" />
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-[#1C1E26] border border-[#FBBF24] text-[#FBBF24] text-xs font-semibold shadow-2xl">
          {toast}
        </div>
      )}
    </header>
  );
};
