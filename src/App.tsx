import React, { useRef, useState } from 'react';
import { useSceneStore } from './store/useSceneStore';
import { TopToolbar } from './components/ui/TopToolbar';
import { BottomHotbar } from './components/ui/BottomHotbar';
import { FloatingContextPill } from './components/ui/FloatingContextPill';
import { ElevationWidget } from './components/ui/ElevationWidget';
import { TimelinePanel } from './components/ui/TimelinePanel';
import { GearListModal } from './components/ui/GearListModal';
import { FloorPlan2D } from './components/floorplan/FloorPlan2D';
import { ViewfinderCanvas } from './components/viewfinder/ViewfinderCanvas';

export function App() {
  const showTimeline = useSceneStore((s) => s.ui.showTimeline);
  const [vfExpanded, setVfExpanded] = useState(false);
  const [gearModalOpen, setGearModalOpen] = useState(false);

  const viewfinderCanvasRef = useRef<HTMLCanvasElement | null>(null);

  return (
    <div className="w-screen h-screen bg-[#131417] text-[#F3F4F6] flex flex-col overflow-hidden">
      {/* Full-Bleed Interactive 2D Studio / Satellite Canvas */}
      <main className="relative flex-1 min-h-0 overflow-hidden">
        <FloorPlan2D />

        {/* Floating Matte Studio Hardware Top Bar */}
        <TopToolbar
          viewfinderCanvasRef={viewfinderCanvasRef}
          onOpenGearList={() => setGearModalOpen(true)}
        />

        {/* Bottom-Center Stack: Contextual Floating Pill neatly above 1–6 Hotbar */}
        {!showTimeline && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 pointer-events-none">
            <FloatingContextPill />
            <BottomHotbar />
          </div>
        )}

        {/* Bottom-Right Stack: Side-Profile Elevation Widget + SmallHD Field Monitor */}
        <div
          className={
            vfExpanded
              ? 'fixed inset-6 top-16 z-40 rounded-2xl overflow-hidden border border-[#2D3039] shadow-2xl bg-[#1B1D22]'
              : `fixed right-4 z-30 flex flex-col items-end gap-2.5 transition-all ${
                  showTimeline ? 'bottom-48' : 'bottom-4'
                }`
          }
        >
          {!vfExpanded && <ElevationWidget />}
          <div
            className={
              vfExpanded
                ? 'w-full h-full'
                : 'w-[340px] sm:w-[380px] aspect-video rounded-xl overflow-hidden border border-[#2D3039] shadow-2xl bg-[#1B1D22]'
            }
          >
            <ViewfinderCanvas
              canvasRef={viewfinderCanvasRef}
              isExpanded={vfExpanded}
              onToggleExpand={() => setVfExpanded((v) => !v)}
            />
          </div>
        </div>
      </main>

      {/* Collapsible Animation Timeline (hidden until Animate is clicked) */}
      <TimelinePanel />

      {/* Production Gear List Modal */}
      <GearListModal open={gearModalOpen} onClose={() => setGearModalOpen(false)} />
    </div>
  );
}

export default App;
