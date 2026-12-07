import React from 'react';
import { Headphones, Sparkles, ArrowLeftRight } from 'lucide-react';
import type {
  ChannelMixerState,
  CrossfaderCurve,
  DeckId,
  MixerState,
} from '../types/dj';
import { RotaryKnob } from './RotaryKnob';
import { VuMeter } from './VuMeter';

interface MixerPanelProps {
  mixer: MixerState;
  cueMonitorActive: boolean;
  onUpdateChannel: (deckId: DeckId, patch: Partial<ChannelMixerState>) => void;
  onUpdateMixer: (patch: Partial<MixerState>) => void;
  onToggleCueMonitor: () => void;
  onAutoTransition: () => void;
}

export const MixerPanel: React.FC<MixerPanelProps> = ({
  mixer,
  cueMonitorActive,
  onUpdateChannel,
  onUpdateMixer,
  onToggleCueMonitor,
  onAutoTransition,
}) => {
  const renderChannelStrip = (deckId: DeckId) => {
    const ch = mixer[deckId];
    const isA = deckId === 'A';
    const color = isA ? '#06b6d4' : '#ec4899';

    return (
      <div className="flex flex-col items-center gap-2 dj-panel-inset rounded-lg p-2 flex-1">
        <div
          className="text-[10px] font-extrabold tracking-widest px-2 py-0.5 rounded bg-white/5"
          style={{ color }}
        >
          CH {deckId}
        </div>

        {/* TRIM / GAIN */}
        <RotaryKnob
          label="TRIM"
          value={ch.gain}
          min={0}
          max={2}
          defaultValue={1}
          size={38}
          color={color}
          formatValue={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => onUpdateChannel(deckId, { gain: v })}
        />

        {/* 3-BAND EQ + KILL BUTTONS */}
        <div className="flex flex-col gap-1.5 w-full items-center border-y border-white/5 py-2">
          {[
            { label: 'HI', val: ch.eqHigh, kill: ch.killHigh, key: 'eqHigh' as const, killKey: 'killHigh' as const },
            { label: 'MID', val: ch.eqMid, kill: ch.killMid, key: 'eqMid' as const, killKey: 'killMid' as const },
            { label: 'LOW', val: ch.eqLow, kill: ch.killLow, key: 'eqLow' as const, killKey: 'killLow' as const },
          ].map((band) => (
            <div key={band.label} className="flex items-center gap-1">
              <RotaryKnob
                label={band.label}
                value={band.val}
                min={-24}
                max={12}
                defaultValue={0}
                bipolar
                size={38}
                color={color}
                formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`}
                onChange={(v) => onUpdateChannel(deckId, { [band.key]: v })}
              />
              <button
                onClick={() => onUpdateChannel(deckId, { [band.killKey]: !band.kill })}
                className={`w-4 h-5 rounded text-[8px] font-bold border transition-all cursor-pointer ${
                  band.kill
                    ? 'bg-rose-500 border-rose-400 text-white shadow-[0_0_8px_#f43f5e]'
                    : 'bg-slate-900 border-white/10 text-slate-500 hover:text-slate-300'
                }`}
                title={`Kill ${band.label} Band`}
              >
                K
              </button>
            </div>
          ))}
        </div>

        {/* COLOR FILTER (LPF / HPF) */}
        <RotaryKnob
          label="FILTER"
          value={ch.filter}
          min={-1}
          max={1}
          defaultValue={0}
          bipolar
          size={42}
          color={ch.filter < -0.04 ? '#f59e0b' : ch.filter > 0.04 ? '#38bdf8' : '#94a3b8'}
          formatValue={(v) =>
            Math.abs(v) < 0.04 ? 'OFF' : v < 0 ? `LPF ${Math.round(-v * 100)}%` : `HPF ${Math.round(v * 100)}%`
          }
          onChange={(v) => onUpdateChannel(deckId, { filter: v })}
        />

        {/* PFL CUE BUTTON */}
        <button
          onClick={() => onUpdateChannel(deckId, { cuePfl: !ch.cuePfl })}
          className={`w-full py-1 rounded text-[10px] font-bold flex items-center justify-center gap-1 border transition-all cursor-pointer ${
            ch.cuePfl
              ? 'bg-amber-500/25 border-amber-400 text-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.4)]'
              : 'bg-slate-900 border-white/10 text-slate-400 hover:text-slate-200'
          }`}
          title="Send channel to Headphone Cue bus"
        >
          <Headphones className="w-3 h-3" />
          CUE
        </button>

        {/* CHANNEL VOLUME FADER */}
        <div className="relative h-28 w-full flex items-center justify-center my-1">
          <div className="w-1.5 h-24 rounded-full fader-track-v border border-white/10" />
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={ch.fader}
            onChange={(e) => onUpdateChannel(deckId, { fader: parseFloat(e.target.value) })}
            className="absolute w-24 h-7 -rotate-90 appearance-none bg-transparent cursor-ns-resize accent-slate-200"
            title={`Channel ${deckId} Volume: ${Math.round(ch.fader * 100)}%`}
          />
        </div>
      </div>
    );
  };

  const curves: CrossfaderCurve[] = ['SMOOTH', 'LINEAR', 'CUT'];

  return (
    <div className="dj-chassis rounded-xl p-3 flex flex-col justify-between gap-2.5 h-full">
      {/* Top 2 Channels + Center Master/VU Column */}
      <div className="flex items-stretch gap-2 flex-1">
        {renderChannelStrip('A')}

        {/* Center Meter & Master Column */}
        <div className="flex flex-col items-center justify-between gap-2 px-1 py-1 w-24 shrink-0">
          <RotaryKnob
            label="MASTER"
            value={mixer.masterVolume}
            min={0}
            max={1.4}
            defaultValue={0.9}
            size={44}
            color="#10b981"
            formatValue={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => onUpdateMixer({ masterVolume: v })}
          />

          {/* Triple Stereo VU Meters: CH A | MASTER | CH B */}
          <div className="flex flex-col items-center gap-1 dj-panel-inset rounded-lg px-2 py-2 w-full">
            <div className="flex items-end justify-center gap-2">
              <div className="flex flex-col items-center gap-0.5">
                <VuMeter left={mixer.A.vuLeft} right={mixer.A.vuRight} height={96} segments={12} />
                <span className="text-[8px] font-bold text-cyan-400">A</span>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <VuMeter
                  left={mixer.masterVuLeft}
                  right={mixer.masterVuRight}
                  height={110}
                  segments={14}
                />
                <span className="text-[8px] font-bold text-emerald-400">M</span>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <VuMeter left={mixer.B.vuLeft} right={mixer.B.vuRight} height={96} segments={12} />
                <span className="text-[8px] font-bold text-pink-400">B</span>
              </div>
            </div>
          </div>

          {/* Headphone Cue Mix & Monitor */}
          <div className="flex flex-col items-center gap-1.5 dj-panel-inset rounded-lg p-1.5 w-full">
            <button
              onClick={onToggleCueMonitor}
              className={`w-full py-1 rounded text-[9px] font-bold border transition-all cursor-pointer ${
                cueMonitorActive
                  ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                  : 'bg-slate-900 border-white/10 text-slate-400 hover:text-slate-200'
              }`}
              title="Toggle Auditioning Headphone Cue Mix on Main Output"
            >
              CUE MON
            </button>
            <div className="flex items-center justify-around w-full">
              <RotaryKnob
                label="MIX"
                value={mixer.cueMix}
                min={0}
                max={1}
                defaultValue={0.5}
                size={32}
                color="#f59e0b"
                onChange={(v) => onUpdateMixer({ cueMix: v })}
              />
              <RotaryKnob
                label="LVL"
                value={mixer.cueVolume}
                min={0}
                max={1}
                defaultValue={0.85}
                size={32}
                color="#f59e0b"
                onChange={(v) => onUpdateMixer({ cueVolume: v })}
              />
            </div>
          </div>

          {/* One-Click Auto Mix Transition */}
          <button
            onClick={onAutoTransition}
            className="w-full py-1.5 rounded-lg bg-gradient-to-r from-cyan-500/20 via-violet-500/20 to-pink-500/20 hover:from-cyan-500/35 hover:to-pink-500/35 border border-violet-400/40 text-[9px] font-bold text-violet-200 flex items-center justify-center gap-1 cursor-pointer transition-all"
            title="Auto Beat-Sync & Crossfade to the other Deck"
          >
            <Sparkles className="w-3 h-3 text-violet-300" />
            AUTO MIX
          </button>
        </div>

        {renderChannelStrip('B')}
      </div>

      {/* Crossfader Section */}
      <div className="dj-panel-inset rounded-lg p-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between text-[9px] font-bold text-slate-400">
          <span className="text-cyan-400">DECK A</span>
          <div className="flex items-center gap-1">
            {curves.map((c) => (
              <button
                key={c}
                onClick={() => onUpdateMixer({ crossfaderCurve: c })}
                className={`px-1.5 py-0.5 rounded text-[8px] border cursor-pointer ${
                  mixer.crossfaderCurve === c
                    ? 'bg-slate-700 border-slate-400 text-white'
                    : 'bg-slate-900 border-white/5 text-slate-500 hover:text-slate-300'
                }`}
              >
                {c}
              </button>
            ))}
            <button
              onClick={() => onUpdateMixer({ crossfaderReverse: !mixer.crossfaderReverse })}
              className={`px-1.5 py-0.5 rounded text-[8px] border flex items-center gap-0.5 cursor-pointer ${
                mixer.crossfaderReverse
                  ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                  : 'bg-slate-900 border-white/5 text-slate-500'
              }`}
              title="Reverse / Hamster Crossfader"
            >
              <ArrowLeftRight className="w-2.5 h-2.5" />
              REV
            </button>
          </div>
          <span className="text-pink-400">DECK B</span>
        </div>

        {/* Crossfader Slider */}
        <div
          className="relative h-8 flex items-center px-2"
          onDoubleClick={() => onUpdateMixer({ crossfader: 0 })}
          title="Crossfader (Double-click to center)"
        >
          <div className="w-full h-1.5 bg-slate-950 rounded-full border border-white/10 relative">
            {/* Center detent tick */}
            <div className="absolute left-1/2 -top-1.5 -bottom-1.5 w-[2px] -translate-x-1/2 bg-white/30" />
          </div>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.01}
            value={mixer.crossfader}
            onChange={(e) => onUpdateMixer({ crossfader: parseFloat(e.target.value) })}
            className="absolute inset-x-1 w-[calc(100%-8px)] h-7 appearance-none bg-transparent cursor-ew-resize accent-slate-100"
          />
        </div>
      </div>
    </div>
  );
};
