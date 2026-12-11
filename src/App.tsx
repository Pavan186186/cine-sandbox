import React, { useRef, useState } from 'react';
import { X, Sparkles } from 'lucide-react';
import { useSceneStore } from './store/useSceneStore';
import { TopToolbar } from './components/ui/TopToolbar';
import { BottomHotbar } from './components/ui/BottomHotbar';
import { FloatingContextPill } from './components/ui/FloatingContextPill';
import { ElevationWidget } from './components/ui/ElevationWidget';
import { TimelinePanel } from './components/ui/TimelinePanel';
import { GearListModal } from './components/ui/GearListModal';
import { FloorPlan2D } from './components/floorplan/FloorPlan2D';
import { ViewfinderCanvas } from './components/viewfinder/ViewfinderCanvas';

const TIP_KEY = 'cinesandbox-onboarding-dismissed-v1';

export function App() {
  const showTimeline = useSceneStore((s) => s.ui.showTimeline);
  const [vfExpanded, setVfExpanded] = useState(false);
  const [gearModalOpen, setGearModalOpen] = useState(false);
  const [showTip, setShowTip] = useState(() => {
    try {
      return localStorage.getItem(TIP_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const viewfinderCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const dismissTip = () => {
    setShowTip(false);
    try {
      localStorage.setItem(TIP_KEY, '1');
    } catch {
      // ignore
    }
  };

  return (
    <div className="w-screen h-screen bg-[#14161B] text-[#F8FAFC] flex flex-col overflow-hidden">
      {/* Full-Bleed Interactive 2D Studio / Satellite Canvas */}
      <main className="relative flex-1 min-h-0 overflow-hidden">
        <FloorPlan2D />

        {/* Floating Vibrant Tactile Top Bar */}
        <TopToolbar
          viewfinderCanvasRef={viewfinderCanvasRef}
          onOpenGearList={() => setGearModalOpen(true)}
        />

        {/* Friendly 3-Step Quick Start Hint (dismissible) */}
        {showTip && (
          <div className="fixed top-16 left-4 z-30 max-w-xs p-3 rounded-xl bg-[#1C1E26]/95 backdrop-blur-md border border-[#323646] border-l-4 border-l-[#F97316] shadow-2xl text-xs">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-bold text-[#FBBF24] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Quick Start
              </span>
              <button
                onClick={dismissTip}
                className="text-[#9CA3AF] hover:text-white p-0.5 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <ul className="space-y-1 text-[11px] text-[#D1D5DB]">
              <li>
                <strong className="text-[#10B981]">1.</strong> Press <kbd className="px-1 rounded bg-[#2A2E3B] font-mono text-[10px]">1–6</kbd> or click the hotbar to drop Actors, Cams &amp; Lights.
              </li>
              <li>
                <strong className="text-[#38BDF8]">2.</strong> Drag the <strong className="text-[#FBBF24]">yellow dot</strong> to aim, or drag the green focus bar.
              </li>
              <li>
                <strong className="text-[#F97316]">3.</strong> Hit <strong className="text-[#34D399]">Walk</strong> on the monitor to fly the camera with <kbd className="px-1 rounded bg-[#2A2E3B] font-mono text-[10px]">WASD</kbd>.
              </li>
            </ul>
          </div>
        )}

        {/* Bottom-Center Stack: Context Pill stays visible even when Timeline is open */}
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 pointer-events-none transition-all ${
            showTimeline ? 'bottom-48' : 'bottom-4'
          }`}
        >
          <FloatingContextPill />
          {!showTimeline && <BottomHotbar />}
        </div>

        {/* Bottom-Right Stack: Side-Profile Elevation Widget + Field Monitor */}
        <div
          className={
            vfExpanded
              ? 'fixed inset-6 top-16 z-40 rounded-2xl overflow-hidden border border-[#323646] shadow-2xl bg-[#1E2028]'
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
                : 'w-[340px] sm:w-[390px] aspect-video rounded-2xl overflow-hidden border border-[#323646] shadow-2xl bg-[#1E2028]'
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
