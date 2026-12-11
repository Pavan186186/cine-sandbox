import React, { useEffect } from 'react';
import {
  User,
  Video,
  Sun,
  Square,
  Flag,
  Armchair,
} from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { playSfx } from '../../utils/sfx';
import { ObjectCategory, ObjectSubType } from '../../types/scene';

interface SlotDef {
  slot: number;
  label: string;
  category: ObjectCategory;
  defaultSubType: ObjectSubType;
  accent: string;
  icon: React.ReactNode;
  variants?: { label: string; category: ObjectCategory; subType: ObjectSubType }[];
}

const SLOTS: SlotDef[] = [
  {
    slot: 1,
    label: 'Actor',
    category: 'actor',
    defaultSubType: 'mannequin',
    accent: '#10B981',
    icon: <User className="w-4 h-4" />,
  },
  {
    slot: 2,
    label: 'Camera',
    category: 'camera',
    defaultSubType: 'cinema-camera',
    accent: '#38BDF8',
    icon: <Video className="w-4 h-4" />,
  },
  {
    slot: 3,
    label: 'Light',
    category: 'light',
    defaultSubType: 'fresnel',
    accent: '#F97316',
    icon: <Sun className="w-4 h-4" />,
    variants: [
      { label: 'Spotlight', category: 'light', subType: 'fresnel' },
      { label: 'LED Panel', category: 'light', subType: 'led-panel' },
      { label: 'Lamp Bulb', category: 'light', subType: 'practical' },
      { label: 'Neon Tube', category: 'light', subType: 'rgb-tube' },
    ],
  },
  {
    slot: 4,
    label: 'Wall',
    category: 'set',
    defaultSubType: 'wall',
    accent: '#F43F5E',
    icon: <Square className="w-4 h-4" />,
    variants: [
      { label: 'Solid Wall', category: 'set', subType: 'wall' },
      { label: 'Window', category: 'set', subType: 'window-wall' },
      { label: 'Doorway', category: 'set', subType: 'door-wall' },
      { label: 'Floor', category: 'set', subType: 'floor' },
      { label: 'Stairs', category: 'set', subType: 'stairs' },
    ],
  },
  {
    slot: 5,
    label: 'Grip',
    category: 'grip',
    defaultSubType: 'neg-fill',
    accent: '#A855F7',
    icon: <Flag className="w-4 h-4" />,
    variants: [
      { label: 'Black Flag', category: 'grip', subType: 'neg-fill' },
      { label: 'Bounce', category: 'grip', subType: 'bounce-board' },
      { label: 'Silk', category: 'grip', subType: 'diffusion-silk' },
      { label: 'Tape Mark', category: 'mark', subType: 'tape-mark' },
    ],
  },
  {
    slot: 6,
    label: 'Prop',
    category: 'prop',
    defaultSubType: 'table',
    accent: '#14B8A6',
    icon: <Armchair className="w-4 h-4" />,
    variants: [
      { label: 'Table', category: 'prop', subType: 'table' },
      { label: 'Chair', category: 'prop', subType: 'chair' },
      { label: 'Sofa', category: 'prop', subType: 'sofa' },
      { label: 'Car', category: 'prop', subType: 'car' },
      { label: 'Streetlight', category: 'prop', subType: 'streetlight' },
      { label: 'Tree', category: 'prop', subType: 'tree' },
    ],
  },
];

export const BottomHotbar: React.FC = () => {
  const placementTool = useSceneStore((s) => s.ui.placementTool);
  const soundEnabled = useSceneStore((s) => s.ui.soundEnabled);
  const updateUI = useSceneStore((s) => s.updateUI);

  const activateSlot = (def: SlotDef) => {
    playSfx('tick', soundEnabled);
    if (placementTool && placementTool.slot === def.slot) {
      updateUI({ placementTool: null });
      return;
    }
    updateUI({
      measureMode: false,
      placementTool: {
        slot: def.slot,
        category: def.category,
        subType: def.defaultSubType,
        label: def.variants ? def.variants[0].label : def.label,
      },
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= 6) {
        const def = SLOTS[num - 1];
        if (def) activateSlot(def);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [placementTool, soundEnabled]);

  const activeSlotDef = placementTool
    ? SLOTS.find((s) => s.slot === placementTool.slot)
    : null;

  return (
    <div className="flex flex-col items-center gap-2 pointer-events-none">
      {/* Colorful Sub-Variant Quick Tray */}
      {activeSlotDef?.variants && placementTool && (
        <div className="pointer-events-auto flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[#1C1E26]/95 backdrop-blur-md border border-[#323646] shadow-2xl">
          {activeSlotDef.variants.map((v) => {
            const isCurrent =
              placementTool.category === v.category && placementTool.subType === v.subType;
            return (
              <button
                key={`${v.category}-${v.subType}`}
                onClick={() => {
                  playSfx('tick', soundEnabled);
                  updateUI({
                    placementTool: {
                      slot: activeSlotDef.slot,
                      category: v.category,
                      subType: v.subType,
                      label: v.label,
                    },
                  });
                }}
                style={isCurrent ? { backgroundColor: activeSlotDef.accent } : undefined}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                  isCurrent
                    ? 'text-[#0B0D12] shadow-sm'
                    : 'text-[#D1D5DB] hover:bg-[#2A2E3B]'
                }`}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Tactile Color-Coded 1–6 Hotbar */}
      <div className="pointer-events-auto flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#1C1E26]/95 backdrop-blur-md border border-[#323646] border-b-2 border-b-[#0E1015] shadow-2xl">
        {SLOTS.map((def) => {
          const isArmed = placementTool?.slot === def.slot;
          return (
            <button
              key={def.slot}
              onClick={() => activateSlot(def)}
              title={`Press ${def.slot} to place ${def.label}`}
              style={{
                borderColor: isArmed ? def.accent : undefined,
                boxShadow: isArmed ? `0 0 14px ${def.accent}44` : undefined,
              }}
              className={`relative flex flex-col items-center justify-center w-14 h-12 rounded-xl border border-b-2 active:translate-y-[1px] transition-all overflow-hidden ${
                isArmed
                  ? 'bg-[#262936] text-white'
                  : 'bg-[#15171E] border-[#2E3240] border-b-[#0D0F14] text-[#D1D5DB] hover:bg-[#222531] hover:text-white'
              }`}
            >
              <span className="absolute top-1 left-1.5 text-[9px] font-mono font-bold opacity-60">
                {def.slot}
              </span>
              <span style={{ color: def.accent }}>{def.icon}</span>
              <span className="text-[10px] font-semibold mt-0.5">{def.label}</span>
              {/* Color-coded department stripe along bottom edge */}
              <span
                className="absolute bottom-0 left-2 right-2 h-[3px] rounded-t-full transition-opacity"
                style={{
                  backgroundColor: def.accent,
                  opacity: isArmed ? 1 : 0.45,
                }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
};
