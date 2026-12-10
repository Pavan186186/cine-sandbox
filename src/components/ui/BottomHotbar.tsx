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
import { ObjectCategory, ObjectSubType } from '../../types/scene';

interface SlotDef {
  slot: number;
  label: string;
  category: ObjectCategory;
  defaultSubType: ObjectSubType;
  icon: React.ReactNode;
  variants?: { label: string; category: ObjectCategory; subType: ObjectSubType }[];
}

const SLOTS: SlotDef[] = [
  {
    slot: 1,
    label: 'ACTOR',
    category: 'actor',
    defaultSubType: 'mannequin',
    icon: <User className="w-4 h-4" />,
  },
  {
    slot: 2,
    label: 'CAM',
    category: 'camera',
    defaultSubType: 'cinema-camera',
    icon: <Video className="w-4 h-4" />,
  },
  {
    slot: 3,
    label: 'LIGHT',
    category: 'light',
    defaultSubType: 'fresnel',
    icon: <Sun className="w-4 h-4" />,
    variants: [
      { label: 'Fresnel', category: 'light', subType: 'fresnel' },
      { label: 'LED Panel', category: 'light', subType: 'led-panel' },
      { label: 'Practical', category: 'light', subType: 'practical' },
      { label: 'RGB Tube', category: 'light', subType: 'rgb-tube' },
    ],
  },
  {
    slot: 4,
    label: 'WALL',
    category: 'set',
    defaultSubType: 'wall',
    icon: <Square className="w-4 h-4" />,
    variants: [
      { label: 'Wall', category: 'set', subType: 'wall' },
      { label: 'Window', category: 'set', subType: 'window-wall' },
      { label: 'Door', category: 'set', subType: 'door-wall' },
      { label: 'Floor', category: 'set', subType: 'floor' },
      { label: 'Stairs', category: 'set', subType: 'stairs' },
    ],
  },
  {
    slot: 5,
    label: 'GRIP',
    category: 'grip',
    defaultSubType: 'neg-fill',
    icon: <Flag className="w-4 h-4" />,
    variants: [
      { label: 'Neg Fill', category: 'grip', subType: 'neg-fill' },
      { label: 'Bounce', category: 'grip', subType: 'bounce-board' },
      { label: 'Silk', category: 'grip', subType: 'diffusion-silk' },
      { label: 'Tape Mark', category: 'mark', subType: 'tape-mark' },
    ],
  },
  {
    slot: 6,
    label: 'PROP',
    category: 'prop',
    defaultSubType: 'table',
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
  const updateUI = useSceneStore((s) => s.updateUI);

  const activateSlot = (def: SlotDef) => {
    if (placementTool && placementTool.slot === def.slot) {
      updateUI({ placementTool: null });
      return;
    }
    updateUI({
      placementTool: {
        slot: def.slot,
        category: def.category,
        subType: def.defaultSubType,
        label: def.variants ? def.variants[0].label : def.label,
      },
    });
  };

  // Keyboard shortcuts 1–6 to enter placement mode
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
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= 6) {
        const def = SLOTS[num - 1];
        if (def) activateSlot(def);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [placementTool]);

  const activeSlotDef = placementTool
    ? SLOTS.find((s) => s.slot === placementTool.slot)
    : null;

  return (
    <div className="flex flex-col items-center gap-2 pointer-events-none">
      {/* Sub-variant quick selector when a multi-variant slot is armed */}
      {activeSlotDef?.variants && placementTool && (
        <div className="pointer-events-auto flex items-center gap-1 px-1.5 py-1 rounded-lg bg-[#1B1D22]/95 backdrop-blur-md border border-[#2D3039] shadow-2xl">
          {activeSlotDef.variants.map((v) => {
            const isCurrent =
              placementTool.category === v.category && placementTool.subType === v.subType;
            return (
              <button
                key={`${v.category}-${v.subType}`}
                onClick={() =>
                  updateUI({
                    placementTool: {
                      slot: activeSlotDef.slot,
                      category: v.category,
                      subType: v.subType,
                      label: v.label,
                    },
                  })
                }
                className={`px-2.5 py-1 rounded text-[10px] font-medium uppercase tracking-wider transition-colors ${
                  isCurrent
                    ? 'bg-[#F5B82E] text-[#131417] font-bold'
                    : 'text-[#8B919E] hover:text-[#F3F4F6] hover:bg-[#2D3039]'
                }`}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Numbered 1–6 Matte Studio Hardware Hotbar */}
      <div className="pointer-events-auto flex items-center gap-1 p-1.5 rounded-xl bg-[#1B1D22]/95 backdrop-blur-md border border-[#2D3039] shadow-2xl">
        {SLOTS.map((def) => {
          const isArmed = placementTool?.slot === def.slot;
          return (
            <button
              key={def.slot}
              onClick={() => activateSlot(def)}
              title={`Press ${def.slot} to place ${def.label}`}
              className={`relative flex flex-col items-center justify-center w-14 h-12 rounded-lg border transition-all ${
                isArmed
                  ? 'bg-[#F5B82E]/15 border-[#F5B82E] text-[#F5B82E]'
                  : 'bg-[#131417]/80 border-[#2D3039] text-[#8B919E] hover:text-[#F3F4F6] hover:border-[#4B5060]'
              }`}
            >
              <span className="absolute top-1 left-1.5 text-[9px] font-mono tabular-nums opacity-70">
                {def.slot}
              </span>
              {def.icon}
              <span className="text-[9px] font-semibold tracking-wider mt-0.5">
                {def.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
