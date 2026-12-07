import React, { useRef } from 'react';
import { Repeat, Upload, Volume2 } from 'lucide-react';
import type { SamplerPad } from '../types/dj';

interface SamplerPanelProps {
  pads: SamplerPad[];
  masterVolume: number;
  onTriggerPad: (padId: number) => void;
  onToggleLoop: (padId: number) => void;
  onUploadSample: (padId: number, file: File) => void;
  onMasterVolumeChange: (vol: number) => void;
}

export const SamplerPanel: React.FC<SamplerPanelProps> = ({
  pads,
  masterVolume,
  onTriggerPad,
  onToggleLoop,
  onUploadSample,
  onMasterVolumeChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<number>(0);

  return (
    <div className="dj-chassis rounded-xl p-3 flex flex-col gap-2.5">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            onUploadSample(uploadTargetRef.current, f);
          }
          e.target.value = '';
        }}
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-extrabold tracking-widest uppercase text-slate-400">
            8-PAD SAMPLER LAUNCHPAD
          </span>
          <span className="text-[10px] text-slate-500 hidden sm:inline">
            Keys F1–F8 • Click upload icon for custom samples
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Volume2 className="w-3.5 h-3.5 text-slate-400" />
          <input
            type="range"
            min={0}
            max={1.2}
            step={0.02}
            value={masterVolume}
            onChange={(e) => onMasterVolumeChange(parseFloat(e.target.value))}
            className="w-24 h-1.5 accent-amber-400 cursor-pointer"
            title={`Sampler Volume: ${Math.round(masterVolume * 100)}%`}
          />
        </div>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
        {pads.map((pad, idx) => (
          <div
            key={pad.id}
            className="relative group dj-panel-inset rounded-lg p-1.5 flex flex-col gap-1"
          >
            <button
              onClick={() => onTriggerPad(pad.id)}
              className="w-full h-12 rounded-md border flex flex-col items-center justify-center transition-all cursor-pointer active:scale-95"
              style={{
                borderColor: pad.isPlaying ? pad.color : `${pad.color}66`,
                backgroundColor: pad.isPlaying ? `${pad.color}44` : `${pad.color}18`,
                boxShadow: pad.isPlaying ? `0 0 14px ${pad.color}77` : 'none',
              }}
              title={`${pad.name} (Shortcut: F${idx + 1})`}
            >
              <span className="text-[10px] font-extrabold tracking-wider text-white">
                {pad.shortLabel}
              </span>
              <span className="text-[8px] font-mono-tech text-slate-400">
                F{idx + 1}
              </span>
            </button>

            <div className="flex items-center justify-between px-0.5">
              <button
                onClick={() => onToggleLoop(pad.id)}
                className={`p-0.5 rounded text-[9px] flex items-center gap-0.5 cursor-pointer ${
                  pad.loop ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'
                }`}
                title="Toggle Loop Mode"
              >
                <Repeat className="w-2.5 h-2.5" />
              </button>
              <button
                onClick={() => {
                  uploadTargetRef.current = pad.id;
                  fileInputRef.current?.click();
                }}
                className="p-0.5 rounded text-slate-500 hover:text-cyan-300 cursor-pointer"
                title="Load Custom Audio Sample"
              >
                <Upload className="w-2.5 h-2.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
