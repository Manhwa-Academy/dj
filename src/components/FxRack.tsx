import React from 'react';
import { Sparkles } from 'lucide-react';
import type { FxTarget, FxType, FxUnitState } from '../types/dj';
import { BEAT_LABELS } from '../audio/fxEngine';
import { RotaryKnob } from './RotaryKnob';

interface FxRackProps {
  fx1: FxUnitState;
  fx2: FxUnitState;
  onUpdateFx: (id: 1 | 2, patch: Partial<FxUnitState>) => void;
}

const FX_TYPES: { id: FxType; label: string }[] = [
  { id: 'ECHO', label: 'ECHO DELAY' },
  { id: 'REVERB', label: 'HALL REVERB' },
  { id: 'FLANGER', label: 'JET FLANGER' },
  { id: 'BITCRUSHER', label: 'BITCRUSHER' },
  { id: 'SLICER', label: 'BEAT SLICER' },
  { id: 'FILTER', label: 'RESO FILTER' },
];

const FX_TARGETS: FxTarget[] = ['A', 'MASTER', 'B'];

export const FxRack: React.FC<FxRackProps> = ({ fx1, fx2, onUpdateFx }) => {
  const renderUnit = (fx: FxUnitState) => {
    const color =
      fx.target === 'A' ? '#06b6d4' : fx.target === 'B' ? '#ec4899' : '#8b5cf6';

    return (
      <div
        key={fx.id}
        className="dj-panel-inset rounded-lg p-2.5 flex flex-col gap-2 flex-1"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" style={{ color }} />
            <span className="text-[11px] font-extrabold tracking-wider text-slate-200">
              FX UNIT {fx.id}
            </span>
          </div>

          {/* Target Routing A / MASTER / B */}
          <div className="flex items-center bg-slate-950 rounded p-0.5 border border-white/10">
            {FX_TARGETS.map((t) => (
              <button
                key={t}
                onClick={() => onUpdateFx(fx.id, { target: t })}
                className={`px-1.5 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
                  fx.target === t
                    ? t === 'A'
                      ? 'bg-cyan-500 text-slate-950'
                      : t === 'B'
                        ? 'bg-pink-500 text-slate-950'
                        : 'bg-violet-500 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Effect Selector */}
          <select
            value={fx.type}
            onChange={(e) => onUpdateFx(fx.id, { type: e.target.value as FxType })}
            className="flex-1 bg-slate-900 border border-white/10 rounded px-2 py-1 text-[11px] font-semibold text-slate-200 focus:outline-none focus:border-cyan-400 cursor-pointer"
          >
            {FX_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          {/* Beat Division */}
          <div className="flex items-center gap-0.5 bg-slate-900 rounded p-0.5 border border-white/10">
            {BEAT_LABELS.map((lbl, idx) => (
              <button
                key={lbl}
                onClick={() => onUpdateFx(fx.id, { beatDivIndex: idx })}
                className={`px-1.5 py-0.5 rounded text-[9px] font-mono-tech font-bold cursor-pointer ${
                  fx.beatDivIndex === idx
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-3">
            <RotaryKnob
              label="DEPTH"
              value={fx.param}
              min={0}
              max={1}
              defaultValue={0.5}
              size={38}
              color={color}
              onChange={(v) => onUpdateFx(fx.id, { param: v })}
            />
            <RotaryKnob
              label="WET/DRY"
              value={fx.mix}
              min={0}
              max={1}
              defaultValue={0.5}
              size={38}
              color={color}
              onChange={(v) => onUpdateFx(fx.id, { mix: v })}
            />
          </div>

          <button
            onClick={() => onUpdateFx(fx.id, { enabled: !fx.enabled })}
            className={`px-4 py-2 rounded-lg font-extrabold text-xs tracking-wider border transition-all cursor-pointer ${
              fx.enabled
                ? 'text-white shadow-[0_0_15px_rgba(139,92,246,0.5)]'
                : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
            }`}
            style={
              fx.enabled
                ? {
                    backgroundColor: `${color}33`,
                    borderColor: color,
                    boxShadow: `0 0 14px ${color}55`,
                  }
                : undefined
            }
          >
            {fx.enabled ? 'FX ON' : 'FX OFF'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="dj-chassis rounded-xl p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-extrabold tracking-widest uppercase text-slate-400">
          PRO DSP MULTI-FX RACK
        </span>
        <span className="text-[10px] text-slate-500">Tempo-Synced Effects</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {renderUnit(fx1)}
        {renderUnit(fx2)}
      </div>
    </div>
  );
};
