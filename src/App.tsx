import React, { useCallback, useRef, useState } from 'react';
import { useSceneStore } from './store/useSceneStore';
import { TopToolbar } from './components/ui/TopToolbar';
import { LeftInventory } from './components/ui/LeftInventory';
import { RightInspector } from './components/ui/RightInspector';
import { TimelinePanel } from './components/ui/TimelinePanel';
import { GearListModal } from './components/ui/GearListModal';
import { Viewport3D } from './components/viewport3d/Viewport3D';
import { FloorPlan2D } from './components/floorplan/FloorPlan2D';
import { ViewfinderCanvas } from './components/viewfinder/ViewfinderCanvas';

export function App() {
  const show2DView = useSceneStore((s) => s.ui.show2DView);
  const showViewfinder = useSceneStore((s) => s.ui.showViewfinder);

  const [splitRatio, setSplitRatio] = useState(58); // % width for 3D viewport when 2D is open
  const [vfHeightRatio, setVfHeightRatio] = useState(44); // % height for docked viewfinder in right column
  const [vfExpanded, setVfExpanded] = useState(false);
  const [gearModalOpen, setGearModalOpen] = useState(false);

  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const rightStackRef = useRef<HTMLDivElement | null>(null);
  const viewfinderCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const startHorizontalResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      const el = workspaceRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setSplitRatio(Math.max(25, Math.min(78, pct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  const startVerticalResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      const el = rightStackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const topPct = ((ev.clientY - rect.top) / rect.height) * 100;
      setVfHeightRatio(Math.max(25, Math.min(75, 100 - topPct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  return (
    <div className="w-screen h-screen bg-[#0c0d10] text-zinc-100 flex flex-col overflow-hidden">
      {/* Top Studio Toolbar */}
      <TopToolbar
        viewfinderCanvasRef={viewfinderCanvasRef}
        onOpenGearList={() => setGearModalOpen(true)}
      />

      {/* Main Studio Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Sidebar: Inventory & Outliner */}
        <LeftInventory />

        {/* Center Multi-Viewport Workspace + Collapsible Timeline */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <div ref={workspaceRef} className="flex-1 flex min-h-0 relative overflow-hidden">
            {vfExpanded && showViewfinder ? (
              <div className="w-full h-full">
                <ViewfinderCanvas
                  canvasRef={viewfinderCanvasRef}
                  isExpanded
                  onToggleExpand={() => setVfExpanded(false)}
                />
              </div>
            ) : (
              <>
                {/* 3D Free-Roam Viewport */}
                <div
                  className="h-full min-w-0 relative"
                  style={{ width: show2DView || showViewfinder ? `${splitRatio}%` : '100%' }}
                >
                  <Viewport3D />
                </div>

                {/* Resizable Vertical Splitter */}
                {(show2DView || showViewfinder) && (
                  <div
                    onMouseDown={startHorizontalResize}
                    title="Drag to resize viewports"
                    className="w-1.5 bg-zinc-900 hover:bg-amber-500/70 border-x border-zinc-800 cursor-col-resize shrink-0 transition-colors"
                  />
                )}

                {/* Right Center Column: 2D Floor Plan + Docked Director's Viewfinder */}
                {(show2DView || showViewfinder) && (
                  <div
                    ref={rightStackRef}
                    className="flex-1 h-full flex flex-col min-w-0 overflow-hidden"
                  >
                    {show2DView && (
                      <div
                        className="w-full min-h-0 relative"
                        style={{ height: showViewfinder ? `${100 - vfHeightRatio}%` : '100%' }}
                      >
                        <FloorPlan2D />
                      </div>
                    )}

                    {show2DView && showViewfinder && (
                      <div
                        onMouseDown={startVerticalResize}
                        title="Drag to resize Floor Plan / Viewfinder"
                        className="h-1.5 bg-zinc-900 hover:bg-amber-500/70 border-y border-zinc-800 cursor-row-resize shrink-0 transition-colors"
                      />
                    )}

                    {showViewfinder && (
                      <div
                        className="w-full min-h-0 relative"
                        style={{ height: show2DView ? `${vfHeightRatio}%` : '100%' }}
                      >
                        <ViewfinderCanvas
                          canvasRef={viewfinderCanvasRef}
                          isExpanded={false}
                          onToggleExpand={() => setVfExpanded(true)}
                        />
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Bottom Collapsible Timeline Sequencer */}
          <TimelinePanel />
        </div>

        {/* Right Sidebar: Inspector & Environment */}
        <RightInspector />
      </div>

      {/* Production Gear List Modal */}
      <GearListModal open={gearModalOpen} onClose={() => setGearModalOpen(false)} />
    </div>
  );
}

export default App;
