import React, { useState } from 'react';
import {
  Box,
  Armchair,
  User,
  Video,
  Sun,
  Layers,
  Plus,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { ObjectCategory, ObjectSubType } from '../../types/scene';

type InventoryTab = 'set' | 'prop' | 'actor' | 'camera' | 'light' | 'grip';

interface SpawnItem {
  label: string;
  desc: string;
  category: ObjectCategory;
  subType: ObjectSubType;
}

const INVENTORY_ITEMS: Record<InventoryTab, SpawnItem[]> = {
  set: [
    { label: 'Standard Wall', desc: '4m × 3.2m solid wall', category: 'set', subType: 'wall' },
    { label: 'Window Wall', desc: 'Wall with real window cutout', category: 'set', subType: 'window-wall' },
    { label: 'Doorway Wall', desc: 'Wall with framed doorway', category: 'set', subType: 'door-wall' },
    { label: 'Floor Tile', desc: '4m × 4m stage floor', category: 'set', subType: 'floor' },
    { label: 'Ceiling Panel', desc: '4m × 4m overhead panel', category: 'set', subType: 'ceiling' },
    { label: 'Stairs', desc: '8-step modular staircase', category: 'set', subType: 'stairs' },
  ],
  prop: [
    { label: 'Table', desc: '1.5m studio / dining table', category: 'prop', subType: 'table' },
    { label: 'Chair', desc: 'Standard seating prop', category: 'prop', subType: 'chair' },
    { label: 'Sofa', desc: '3-seat modern sofa', category: 'prop', subType: 'sofa' },
    { label: 'Desk Lamp', desc: 'Practical table lamp prop', category: 'prop', subType: 'desk-lamp' },
    { label: 'Car', desc: 'Full-scale sedan vehicle', category: 'prop', subType: 'car' },
    { label: 'Streetlight', desc: '4.6m streetlamp pole', category: 'prop', subType: 'streetlight' },
    { label: 'Tree', desc: 'Exterior pine / foliage', category: 'prop', subType: 'tree' },
  ],
  actor: [
    { label: 'Actor Mannequin', desc: 'Poseable 1.5–2.0m talent', category: 'actor', subType: 'mannequin' },
    { label: 'Floor Tape Mark', desc: 'Colored T-mark for blocking', category: 'mark', subType: 'tape-mark' },
  ],
  camera: [
    { label: 'Cinema Camera', desc: 'Optical sensor + DOF rig', category: 'camera', subType: 'cinema-camera' },
    { label: 'Camera Tape Mark', desc: 'Floor mark for camera pos', category: 'mark', subType: 'tape-mark' },
  ],
  light: [
    { label: 'Fresnel Spotlight', desc: 'Hard beam w/ barn doors', category: 'light', subType: 'fresnel' },
    { label: 'Soft LED Panel', desc: 'Broad soft fill fixture', category: 'light', subType: 'led-panel' },
    { label: 'Practical Lamp', desc: 'Omnidirectional point bulb', category: 'light', subType: 'practical' },
    { label: 'RGB Tube', desc: '4ft neon / Astera tube', category: 'light', subType: 'rgb-tube' },
  ],
  grip: [
    { label: 'Neg Fill Flag', desc: '4×4 matte black cutter', category: 'grip', subType: 'neg-fill' },
    { label: 'Bounce Board', desc: 'White / Silver / Gold fill', category: 'grip', subType: 'bounce-board' },
    { label: 'Diffusion Silk', desc: 'Translucent softening frame', category: 'grip', subType: 'diffusion-silk' },
    { label: 'Floor Tape Mark', desc: 'Red / Blue / Yellow T-mark', category: 'mark', subType: 'tape-mark' },
  ],
};

const TABS: { id: InventoryTab; label: string; icon: React.ReactNode }[] = [
  { id: 'set', label: 'Sets', icon: <Box className="w-3.5 h-3.5" /> },
  { id: 'prop', label: 'Props', icon: <Armchair className="w-3.5 h-3.5" /> },
  { id: 'actor', label: 'Actors', icon: <User className="w-3.5 h-3.5" /> },
  { id: 'camera', label: 'Cams', icon: <Video className="w-3.5 h-3.5" /> },
  { id: 'light', label: 'Lights', icon: <Sun className="w-3.5 h-3.5" /> },
  { id: 'grip', label: 'Grip', icon: <Layers className="w-3.5 h-3.5" /> },
];

export const LeftInventory: React.FC = () => {
  const [activeTab, setActiveTab] = useState<InventoryTab>('set');
  const objects = useSceneStore((s) => s.objects);
  const selectedId = useSceneStore((s) => s.selectedId);
  const activeCameraId = useSceneStore((s) => s.activeCameraId);
  const spawnObject = useSceneStore((s) => s.spawnObject);
  const selectObject = useSceneStore((s) => s.selectObject);
  const updateObject = useSceneStore((s) => s.updateObject);
  const removeObject = useSceneStore((s) => s.removeObject);

  return (
    <aside className="w-60 bg-[#14161b] border-r border-zinc-800 flex flex-col shrink-0 overflow-hidden">
      {/* Category Tabs */}
      <div className="grid grid-cols-3 gap-1 p-2 border-b border-zinc-800 bg-[#111318]">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded text-[11px] font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-amber-500 text-zinc-950 font-semibold'
                : 'bg-zinc-900 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Spawnable Items List */}
      <div className="p-2.5 space-y-1.5 overflow-y-auto border-b border-zinc-800 max-h-[52%]">
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 px-1 mb-1">
          Spawn {TABS.find((t) => t.id === activeTab)?.label}
        </div>
        {INVENTORY_ITEMS[activeTab].map((item) => (
          <button
            key={`${item.category}-${item.subType}-${item.label}`}
            onClick={() => spawnObject(item.category, item.subType)}
            className="w-full text-left p-2 rounded-md bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-800 hover:border-amber-500/50 transition-all group flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-200 group-hover:text-amber-300 truncate">
                {item.label}
              </div>
              <div className="text-[10px] text-zinc-500 truncate">{item.desc}</div>
            </div>
            <Plus className="w-3.5 h-3.5 text-zinc-500 group-hover:text-amber-400 shrink-0" />
          </button>
        ))}
      </div>

      {/* Scene Outliner */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="px-3 py-2 text-[10px] font-mono uppercase tracking-wider text-zinc-500 flex items-center justify-between border-b border-zinc-800/70 bg-[#111318]">
          <span>Scene Outliner</span>
          <span className="text-zinc-400">{objects.length}</span>
        </div>
        <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
          {objects.map((obj) => {
            const isSelected = obj.id === selectedId;
            const isActiveCam = obj.category === 'camera' && obj.id === activeCameraId;
            return (
              <div
                key={obj.id}
                onClick={() => selectObject(obj.id)}
                className={`flex items-center justify-between px-2 py-1.5 rounded text-xs cursor-pointer group ${
                  isSelected
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                    : 'text-zinc-300 hover:bg-zinc-800/80 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      obj.category === 'camera'
                        ? isActiveCam
                          ? 'bg-red-500'
                          : 'bg-sky-400'
                        : obj.category === 'light'
                        ? 'bg-amber-400'
                        : obj.category === 'actor'
                        ? 'bg-emerald-400'
                        : obj.category === 'grip'
                        ? 'bg-purple-400'
                        : 'bg-zinc-500'
                    }`}
                  />
                  <span className="truncate">{obj.name}</span>
                </div>
                <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      updateObject(obj.id, { visible: !obj.visible });
                    }}
                    title={obj.visible ? 'Hide' : 'Show'}
                    className="p-0.5 hover:text-zinc-100"
                  >
                    {obj.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-zinc-500" />}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeObject(obj.id);
                    }}
                    title="Delete"
                    className="p-0.5 hover:text-red-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
