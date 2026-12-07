import React from 'react';
import { Headphones, Sparkles, ArrowLeftRight } from 'lucide-react';
import type {
  ChannelMixerState,
  CrossfaderCurve,
  DeckId,
  MixerState,
} from '../types/dj';
import { SliderControl } from './SliderControl';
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
  const getCrossfadeReadout = () => {
    const pos = mixer.crossfaderReverse ? -mixer.crossfader : mixer.crossfader;
    const norm = (pos + 1) / 2;
    let a = 1;
    let b = 1;
    if (mixer.crossfaderCurve === 'CUT') {
      a = norm < 0.92 ? 1 : Math.max(0, (1 - norm) / 0.08);
      b = norm > 0.08 ? 1 : Math.max(0, norm / 0.08);
    } else if (mixer.crossfaderCurve === 'LINEAR') {
      a = 1 - norm;
      b = norm;
    } else {
      a = Math.cos(norm * Math.PI * 0.5);
      b = Math.sin(norm * Math.PI * 0.5);
    }
    return {
      aPct: Math.round(a * 100),
      bPct: Math.round(b * 100),
    };
  };

  const xfReadout = getCrossfadeReadout();

  const renderChannelStrip = (deckId: DeckId) => {
    const ch = mixer[deckId];
    const isA = deckId === 'A';
    const color = isA ? '#06b6d4' : '#ec4899';
    const xfPct = isA ? xfReadout.aPct : xfReadout.bPct;
    const isMutedByXf = xfPct === 0;
    const isMutedByFader = ch.fader <= 0.01;

    return (
      <div className="flex flex-col items-center gap-2 dj-panel-inset rounded-lg p-2 flex-1 min-w-0">
        <div className="flex items-center justify-between w-full gap-1">
          <div
            className="text-[10px] font-extrabold tracking-widest px-2 py-0.5 rounded bg-white/5"
            style={{ color }}
          >
            CH {deckId}
          </div>
          {(isMutedByXf || isMutedByFader) && (
            <button
              onClick={() =>
                isMutedByXf
                  ? onUpdateMixer({ crossfader: 0 })
                  : onUpdateChannel(deckId, { fader: 1 })
              }
              className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/60 text-amber-300 hover:bg-amber-500/30 cursor-pointer"
              title={
                isMutedByXf
                  ? 'Kênh đang bị Crossfader tắt tiếng (bấm để đưa Crossfader về giữa 50/50)'
                  : 'Thanh Volume kênh đang ở 0% (bấm để đẩy lên 100%)'
              }
            >
              {isMutedByXf ? 'XF 0%' : 'VOL 0%'}
            </button>
          )}
        </div>

        {/* TRIM / GAIN */}
        <SliderControl
          label="TRIM"
          value={ch.gain}
          min={0}
          max={2}
          defaultValue={1}
          color={color}
          formatValue={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => onUpdateChannel(deckId, { gain: v })}
        />

        {/* 3-BAND EQ + KILL BUTTONS */}
        <div className="flex flex-col gap-2 w-full border-y border-white/5 py-2">
          {[
            { label: 'HI', val: ch.eqHigh, kill: ch.killHigh, key: 'eqHigh' as const, killKey: 'killHigh' as const },
            { label: 'MID', val: ch.eqMid, kill: ch.killMid, key: 'eqMid' as const, killKey: 'killMid' as const },
            { label: 'LOW', val: ch.eqLow, kill: ch.killLow, key: 'eqLow' as const, killKey: 'killLow' as const },
          ].map((band) => (
            <div key={band.label} className="flex items-end gap-1.5 w-full">
              <div className="flex-1 min-w-0">
                <SliderControl
                  label={band.label}
                  value={band.val}
                  min={-24}
                  max={12}
                  defaultValue={0}
                  bipolar
                  color={band.kill ? '#f43f5e' : color}
                  formatValue={(v) =>
                    band.kill ? 'KILL' : `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`
                  }
                  onChange={(v) => onUpdateChannel(deckId, { [band.key]: v })}
                />
              </div>
              <button
                onClick={() => onUpdateChannel(deckId, { [band.killKey]: !band.kill })}
                className={`w-5 h-5 rounded text-[8px] font-bold border transition-all cursor-pointer shrink-0 ${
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
        <SliderControl
          label="FILTER"
          value={ch.filter}
          min={-1}
          max={1}
          defaultValue={0}
          bipolar
          color={ch.filter < -0.04 ? '#f59e0b' : ch.filter > 0.04 ? '#38bdf8' : '#94a3b8'}
          formatValue={(v) =>
            Math.abs(v) < 0.04
              ? 'OFF'
              : v < 0
                ? `LPF ${Math.round(-v * 100)}%`
                : `HPF ${Math.round(v * 100)}%`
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
        <div className="flex flex-col items-center justify-between gap-2 px-1 py-1 w-28 shrink-0">
          <div className="dj-panel-inset rounded-lg p-2 w-full">
            <SliderControl
              label="MASTER"
              value={mixer.masterVolume}
              min={0}
              max={1.4}
              defaultValue={0.9}
              compact
              color="#10b981"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => onUpdateMixer({ masterVolume: v })}
            />
          </div>

          {/* Triple Stereo VU Meters: CH A | MASTER | CH B */}
          <div className="flex flex-col items-center gap-1 dj-panel-inset rounded-lg px-2 py-2 w-full">
            <div className="flex items-end justify-center gap-2.5">
              <div className="flex flex-col items-center gap-0.5">
                <VuMeter left={mixer.A.vuLeft} right={mixer.A.vuRight} height={100} segments={12} />
                <span className="text-[8px] font-bold text-cyan-400">A</span>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <VuMeter
                  left={mixer.masterVuLeft}
                  right={mixer.masterVuRight}
                  height={114}
                  segments={14}
                />
                <span className="text-[8px] font-bold text-emerald-400">M</span>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <VuMeter left={mixer.B.vuLeft} right={mixer.B.vuRight} height={100} segments={12} />
                <span className="text-[8px] font-bold text-pink-400">B</span>
              </div>
            </div>
          </div>

          {/* Headphone Cue Mix & Monitor */}
          <div className="flex flex-col items-center gap-2 dj-panel-inset rounded-lg p-2 w-full">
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
            <SliderControl
              label="MIX"
              value={mixer.cueMix}
              min={0}
              max={1}
              defaultValue={0.5}
              compact
              color="#f59e0b"
              onChange={(v) => onUpdateMixer({ cueMix: v })}
            />
            <SliderControl
              label="LVL"
              value={mixer.cueVolume}
              min={0}
              max={1}
              defaultValue={0.85}
              compact
              color="#f59e0b"
              onChange={(v) => onUpdateMixer({ cueVolume: v })}
            />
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
          <div className="flex items-center gap-1.5">
            <span className="text-cyan-400">DECK A</span>
            <span className="font-mono-tech text-[9px] text-cyan-300/90">
              {xfReadout.aPct}%
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => onUpdateMixer({ crossfader: 0 })}
              className={`px-1.5 py-0.5 rounded text-[8px] font-extrabold border cursor-pointer ${
                Math.abs(mixer.crossfader) < 0.05
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-slate-900 border-amber-400/50 text-amber-300 hover:bg-amber-500/20'
              }`}
              title="Đưa Crossfader về giữa để nghe cả Deck A và Deck B cùng lúc"
            >
              50/50
            </button>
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
          <div className="flex items-center gap-1.5">
            <span className="font-mono-tech text-[9px] text-pink-300/90">
              {xfReadout.bPct}%
            </span>
            <span className="text-pink-400">DECK B</span>
          </div>
        </div>

        {/* Crossfader Slider */}
        <div
          className="relative h-8 flex items-center px-2"
          onDoubleClick={() => onUpdateMixer({ crossfader: 0 })}
          title="Crossfader (Double-click hoặc bấm 50/50 để về giữa)"
        >
          <div className="w-full h-2 bg-slate-950 rounded-full border border-white/10 relative overflow-hidden">
            {/* Cyan A / Pink B visual bar */}
            <div
              className="absolute left-0 top-0 bottom-0 bg-cyan-500/35"
              style={{ width: `${xfReadout.aPct / 2}%` }}
            />
            <div
              className="absolute right-0 top-0 bottom-0 bg-pink-500/35"
              style={{ width: `${xfReadout.bPct / 2}%` }}
            />
            {/* Center detent tick */}
            <div className="absolute left-1/2 top-0 bottom-0 w-[2px] -translate-x-1/2 bg-white/45" />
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
