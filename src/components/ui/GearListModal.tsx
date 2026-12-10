import React, { useMemo, useState } from 'react';
import { X, Copy, Check, ClipboardList } from 'lucide-react';
import { useSceneStore } from '../../store/useSceneStore';
import { SENSOR_PRESETS } from '../../utils/optics';
import {
  CameraSceneObject,
  GripSceneObject,
  LightSceneObject,
} from '../../types/scene';

interface GearListModalProps {
  open: boolean;
  onClose: () => void;
}

export const GearListModal: React.FC<GearListModalProps> = ({ open, onClose }) => {
  const objects = useSceneStore((s) => s.objects);
  const shotName = useSceneStore((s) => s.ui.shotName);
  const [copied, setCopied] = useState(false);

  const { cameras, lights, grip, setAndProps } = useMemo(() => {
    return {
      cameras: objects.filter((o): o is CameraSceneObject => o.category === 'camera'),
      lights: objects.filter((o): o is LightSceneObject => o.category === 'light'),
      grip: objects.filter((o): o is GripSceneObject => o.category === 'grip'),
      setAndProps: objects.filter((o) => o.category === 'set' || o.category === 'prop'),
    };
  }, [objects]);

  const plainTextChecklist = useMemo(() => {
    const lines: string[] = [
      `CINESANDBOX PRODUCTION GEAR LIST — ${shotName || 'UNTITLED'}`,
      '====================================================',
      '',
      `CAMERAS & LENSES (${cameras.length}):`,
      ...(cameras.length
        ? cameras.map(
            (c) =>
              `[ ] ${c.name} — ${SENSOR_PRESETS[c.sensor].name}, ${c.focalLength}mm${
                c.anamorphic > 1 ? ` (${c.anamorphic}x Anamorphic)` : ''
              } T/${c.tStop}, Support: ${c.rig.toUpperCase()}`
          )
        : ['  None']),
      '',
      `LIGHTING FIXTURES (${lights.length}):`,
      ...(lights.length
        ? lights.map(
            (l) =>
              `[ ] ${l.name} (${l.subType}) — ${Math.round(l.intensity)}%, ${
                l.useRgbOverride ? `RGB ${l.rgbColor}` : `${l.kelvin}K`
              }${l.subType === 'fresnel' ? `, Beam ${l.beamAngle}°` : ''}`
          )
        : ['  None']),
      '',
      `GRIP & ELECTRIC (${grip.length}):`,
      ...(grip.length
        ? grip.map(
            (g) =>
              `[ ] ${g.name} (${g.subType}${
                g.subType === 'bounce-board' ? ` - ${g.bounceSurface}` : ''
              }) + C-Stand`
          )
        : ['  None']),
      '',
      `SET PIECES & PROPS (${setAndProps.length}):`,
      ...(setAndProps.length
        ? setAndProps.map((p) => `[ ] ${p.name} (${p.subType})`)
        : ['  None']),
    ];
    return lines.join('\n');
  }, [cameras, lights, grip, setAndProps, shotName]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plainTextChecklist);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#14161b] border border-zinc-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#111318] border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Production Gear List — <span className="font-mono text-amber-400">{shotName}</span>
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="px-2.5 py-1 rounded text-xs bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold flex items-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied!' : 'Copy Checklist'}
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {/* Cameras */}
          <div>
            <h3 className="text-[11px] font-mono uppercase tracking-wider text-sky-400 mb-1.5">
              Cameras &amp; Lenses ({cameras.length})
            </h3>
            {cameras.length === 0 ? (
              <p className="text-zinc-500">No cameras placed on set.</p>
            ) : (
              <ul className="space-y-1">
                {cameras.map((c) => (
                  <li
                    key={c.id}
                    className="px-2.5 py-1.5 rounded bg-zinc-900 border border-zinc-800 flex justify-between font-mono text-[11px]"
                  >
                    <span className="text-zinc-200 font-semibold">{c.name}</span>
                    <span className="text-zinc-400">
                      {SENSOR_PRESETS[c.sensor].shortName} • {c.focalLength}mm
                      {c.anamorphic > 1 ? ` ${c.anamorphic}x` : ''} T/{c.tStop} • {c.rig}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Lights */}
          <div>
            <h3 className="text-[11px] font-mono uppercase tracking-wider text-amber-400 mb-1.5">
              Lighting Fixtures ({lights.length})
            </h3>
            {lights.length === 0 ? (
              <p className="text-zinc-500">No lighting fixtures placed on set.</p>
            ) : (
              <ul className="space-y-1">
                {lights.map((l) => (
                  <li
                    key={l.id}
                    className="px-2.5 py-1.5 rounded bg-zinc-900 border border-zinc-800 flex justify-between font-mono text-[11px]"
                  >
                    <span className="text-zinc-200 font-semibold">{l.name}</span>
                    <span className="text-zinc-400">
                      {l.subType} • {Math.round(l.intensity)}% •{' '}
                      {l.useRgbOverride ? l.rgbColor : `${l.kelvin}K`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Grip */}
          <div>
            <h3 className="text-[11px] font-mono uppercase tracking-wider text-purple-400 mb-1.5">
              Grip &amp; Electric ({grip.length})
            </h3>
            {grip.length === 0 ? (
              <p className="text-zinc-500">No grip modifiers placed on set.</p>
            ) : (
              <ul className="space-y-1">
                {grip.map((g) => (
                  <li
                    key={g.id}
                    className="px-2.5 py-1.5 rounded bg-zinc-900 border border-zinc-800 flex justify-between font-mono text-[11px]"
                  >
                    <span className="text-zinc-200 font-semibold">{g.name}</span>
                    <span className="text-zinc-400">
                      {g.subType}
                      {g.subType === 'bounce-board' ? ` (${g.bounceSurface})` : ''} + C-Stand
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
