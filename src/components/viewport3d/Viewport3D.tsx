import React, { useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import { Move, RotateCw, Maximize2, Magnet } from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { SceneContent } from './SceneContent';

export const Viewport3D: React.FC = () => {
  const [isDraggingGizmo, setIsDraggingGizmo] = useState(false);
  const selectedId = useSceneStore((s) => s.selectedId);
  const ui = useSceneStore((s) => s.ui);
  const selectObject = useSceneStore((s) => s.selectObject);
  const setTransformMode = useSceneStore((s) => s.setTransformMode);
  const toggleGridSnap = useSceneStore((s) => s.toggleGridSnap);
  const removeObject = useSceneStore((s) => s.removeObject);
  const updateUI = useSceneStore((s) => s.updateUI);

  // Keyboard shortcuts: W (Translate), E (Rotate), R (Scale), G (Grid Snap), Delete/Backspace (Remove), Esc (Exit path edit)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'w') {
        setTransformMode('translate');
      } else if (key === 'e') {
        setTransformMode('rotate');
      } else if (key === 'r') {
        setTransformMode('scale');
      } else if (key === 'g') {
        toggleGridSnap();
      } else if (key === 'escape') {
        if (ui.pathEditObjectId) {
          updateUI({ pathEditObjectId: null });
        } else {
          selectObject(null);
        }
      } else if (key === 'delete' || key === 'backspace') {
        if (selectedId) {
          e.preventDefault();
          removeObject(selectedId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, ui.pathEditObjectId, setTransformMode, toggleGridSnap, removeObject, selectObject, updateUI]);

  return (
    <div className="relative w-full h-full bg-[#0c0d10] overflow-hidden">
      {/* Viewport Header Overlay */}
      <div className="absolute top-2.5 left-3 z-10 flex items-center gap-2 pointer-events-none">
        <span className="px-2 py-0.5 text-[11px] font-mono uppercase tracking-wider bg-zinc-900/85 border border-zinc-700/70 rounded text-zinc-300">
          3D Free-Roam Viewport
        </span>
        {ui.pathEditObjectId && (
          <span className="px-2 py-0.5 text-[11px] font-mono bg-amber-500/20 border border-amber-500/60 rounded text-amber-300 pointer-events-auto flex items-center gap-2">
            Click floor to add spline waypoints
            <button
              onClick={() => updateUI({ pathEditObjectId: null })}
              className="underline hover:text-amber-100"
            >
              Done
            </button>
          </span>
        )}
      </div>

      {/* Gizmo Mode Pill */}
      <div className="absolute top-2.5 right-3 z-10 flex items-center gap-1 bg-zinc-900/90 border border-zinc-700/80 rounded-md p-1">
        <button
          onClick={() => setTransformMode('translate')}
          title="Translate (W)"
          className={`p-1.5 rounded text-xs flex items-center gap-1 ${
            ui.transformMode === 'translate'
              ? 'bg-amber-500 text-zinc-950 font-semibold'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
          }`}
        >
          <Move className="w-3.5 h-3.5" />
          <span className="hidden sm:inline font-mono text-[10px]">W</span>
        </button>
        <button
          onClick={() => setTransformMode('rotate')}
          title="Rotate (E)"
          className={`p-1.5 rounded text-xs flex items-center gap-1 ${
            ui.transformMode === 'rotate'
              ? 'bg-amber-500 text-zinc-950 font-semibold'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
          }`}
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline font-mono text-[10px]">E</span>
        </button>
        <button
          onClick={() => setTransformMode('scale')}
          title="Scale (R)"
          className={`p-1.5 rounded text-xs flex items-center gap-1 ${
            ui.transformMode === 'scale'
              ? 'bg-amber-500 text-zinc-950 font-semibold'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
          }`}
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline font-mono text-[10px]">R</span>
        </button>
        <div className="w-px h-4 bg-zinc-700 mx-0.5" />
        <button
          onClick={toggleGridSnap}
          title="Toggle 0.5m Grid Snap (G)"
          className={`p-1.5 rounded text-xs flex items-center gap-1 ${
            ui.gridSnap
              ? 'bg-sky-500/25 text-sky-300 border border-sky-500/50'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
          }`}
        >
          <Magnet className="w-3.5 h-3.5" />
          <span className="hidden sm:inline font-mono text-[10px]">G</span>
        </button>
      </div>

      {/* Shortcuts Hint */}
      <div className="absolute bottom-2 left-3 z-10 text-[10px] font-mono text-zinc-500 pointer-events-none">
        Orbit: LMB • Pan: RMB • Zoom: Scroll • W/E/R: Gizmo • G: Snap • Del: Remove
      </div>

      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [7, 6.5, 9], fov: 48, near: 0.1, far: 200 }}
        onPointerMissed={() => {
          if (!ui.pathEditObjectId) selectObject(null);
        }}
      >
        <OrbitControls
          makeDefault
          enabled={!isDraggingGizmo}
          maxPolarAngle={Math.PI / 2 - 0.02}
          minDistance={1.5}
          maxDistance={60}
        />

        {/* Infinite Studio Grid */}
        <Grid
          position={[0, 0.002, 0]}
          args={[60, 60]}
          cellSize={0.5}
          cellThickness={0.5}
          cellColor="#232734"
          sectionSize={2}
          sectionThickness={1}
          sectionColor="#363d52"
          fadeDistance={42}
          fadeStrength={1.2}
          infiniteGrid
        />

        <SceneContent
          mode="editor"
          onGizmoDraggingChange={setIsDraggingGizmo}
        />
      </Canvas>
    </div>
  );
};
