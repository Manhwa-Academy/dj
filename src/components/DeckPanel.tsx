import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Sparkles, Upload, X } from 'lucide-react';
import type { DeckState, PadMode, StemId } from '../types/dj';
import { JogWheel } from './JogWheel';

interface DeckPanelProps {
  deck: DeckState;
  onTogglePlay: () => void;
  onPressCue: () => void;
  onReleaseCue: () => void;
  onSync: () => void;
  onSeek: (time: number) => void;
  onPitchChange: (pitch: number) => void;
  onPitchRangeCycle: () => void;
  onNudge: (offset: number) => void;
  onScratchStart: () => void;
  onScratchMove: (deltaSeconds: number) => void;
  onScratchEnd: () => void;
  onTriggerHotCue: (index: number) => void;
  onDeleteHotCue: (index: number) => void;
  onAutoLoop: (beats: number) => void;
  onLoopIn: () => void;
  onLoopOut: () => void;
  onLoopExit: () => void;
  onLoopScale: (factor: 0.5 | 2) => void;
  onBeatJump: (beats: number) => void;
  onTriggerPadFx: (index: number) => void;
  onReleasePadFx: () => void;
  onSetPadMode: (mode: PadMode) => void;
  onToggleOption: (key: 'vinylMode' | 'slipMode' | 'quantize' | 'keyLock') => void;
  onDropFile: (file: File) => void;
  onToggleStemMute: (stemId: StemId) => void;
  onOpenStemsModal: () => void;
}

const AUTO_LOOP_BEATS = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16];
const AUTO_LOOP_LABELS = ['1/8', '1/4', '1/2', '1', '2', '4', '8', '16'];
const BEAT_JUMP_VALS = [-8, -4, -2, -1, 1, 2, 4, 8];
const PAD_FX_LABELS = [
  'ROLL 1/8',
  'ROLL 1/4',
  'ROLL 1/2',
  'ROLL 1',
  'LPF SWEEP',
  'HPF SWEEP',
  'HALF SPD',
  '1.5X BURST',
];

function fmtTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export const DeckPanel: React.FC<DeckPanelProps> = ({
  deck,
  onTogglePlay,
  onPressCue,
  onReleaseCue,
  onSync,
  onSeek,
  onPitchChange,
  onPitchRangeCycle,
  onNudge,
  onScratchStart,
  onScratchMove,
  onScratchEnd,
  onTriggerHotCue,
  onDeleteHotCue,
  onAutoLoop,
  onLoopIn,
  onLoopOut,
  onLoopExit,
  onLoopScale,
  onBeatJump,
  onTriggerPadFx,
  onReleasePadFx,
  onSetPadMode,
  onToggleOption,
  onDropFile,
  onToggleStemMute,
  onOpenStemsModal,
}) => {
  const isA = deck.id === 'A';
  const accent = isA ? '#06b6d4' : '#ec4899';
  const accentText = isA ? 'text-cyan-400' : 'text-pink-400';
  const accentBorder = isA ? 'border-cyan-500/40' : 'border-pink-500/40';
  const accentBg = isA ? 'bg-cyan-500' : 'bg-pink-500';

  const overviewRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Render full-track overview waveform
  useEffect(() => {
    const canvas = overviewRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(120, Math.floor(rect.width));
    const h = Math.max(28, Math.floor(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#06080f';
    ctx.fillRect(0, 0, w, h);

    if (!deck.track?.peaks) {
      ctx.fillStyle = 'rgba(148,163,184,0.25)';
      ctx.font = '500 10px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Drop MP3/WAV here or load from Crate', w / 2, h / 2 + 3);
      ctx.restore();
      return;
    }

    const peaks = deck.track.peaks;
    const progress = deck.duration > 0 ? deck.currentTime / deck.duration : 0;
    const playedX = progress * w;

    // Loop highlight
    if (deck.loop.active && deck.duration > 0) {
      const lx1 = (deck.loop.start / deck.duration) * w;
      const lx2 = (deck.loop.end / deck.duration) * w;
      ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
      ctx.fillRect(lx1, 0, lx2 - lx1, h);
    }

    const step = Math.max(1, Math.floor(peaks.length / w));
    for (let x = 0; x < w; x++) {
      const idx = Math.min(peaks.length - 1, Math.floor((x / w) * peaks.length));
      let val = peaks[idx];
      if (step > 1) {
        for (let k = 1; k < step && idx + k < peaks.length; k++) {
          if (peaks[idx + k] > val) val = peaks[idx + k];
        }
      }
      const barH = Math.max(2, val * (h * 0.85));
      ctx.fillStyle = x <= playedX ? accent : 'rgba(148, 163, 184, 0.35)';
      ctx.fillRect(x, h - barH, 1, barH);
    }

    // Hot Cue ticks
    deck.hotCues.forEach((hc) => {
      if (hc.time === null || deck.duration <= 0) return;
      const hx = (hc.time / deck.duration) * w;
      ctx.fillStyle = hc.color;
      ctx.fillRect(hx - 1, 0, 2, 6);
    });

    // Playhead
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(playedX - 1, 0, 2, h);
    ctx.restore();
  }, [deck.track, deck.currentTime, deck.duration, deck.loop, deck.hotCues, accent]);

  const handleOverviewSeek = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!deck.track) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * deck.duration);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('audio/')) {
      onDropFile(file);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`dj-chassis rounded-xl p-3 flex flex-col gap-2.5 relative transition-all ${
        isDragOver ? `ring-2 ${isA ? 'ring-cyan-400' : 'ring-pink-400'}` : ''
      }`}
    >
      {/* Hidden local file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onDropFile(f);
          e.target.value = '';
        }}
      />

      {/* Deck Top Info Header */}
      <div className="flex items-center justify-between gap-2 dj-panel-inset rounded-lg px-2.5 py-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center font-extrabold text-sm text-slate-950 shrink-0 ${accentBg}`}
            style={{ boxShadow: `0 0 12px ${accent}66` }}
          >
            {deck.id}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-100 truncate">
              {deck.track ? deck.track.title : 'Empty Deck'}
            </div>
            <div className="text-[10px] text-slate-400 truncate flex items-center gap-1.5">
              <span>{deck.track ? deck.track.artist : 'Load track from library'}</span>
              {deck.track && (
                <span className="px-1 py-0.2 rounded bg-white/5 text-slate-300 font-mono-tech text-[9px]">
                  {deck.track.musicalKey}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <div className={`text-xs font-bold font-mono-tech ${accentText}`}>
              {deck.effectiveBpm.toFixed(1)} BPM
            </div>
            <div className="text-[10px] font-mono-tech text-slate-400">
              {fmtTime(deck.currentTime)} / {fmtTime(deck.duration)}
            </div>
          </div>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-1.5 rounded-md bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            title={`Load local audio file to Deck ${deck.id}`}
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Overview Waveform + Deck Option Pills */}
      <div className="flex flex-col gap-1.5">
        <canvas
          ref={overviewRef}
          onClick={handleOverviewSeek}
          className="w-full h-8 rounded-md border border-white/10 cursor-pointer block"
          title="Click anywhere to jump in track"
        />
        <div className="grid grid-cols-4 gap-1">
          {[
            { key: 'vinylMode' as const, label: 'VINYL', active: deck.vinylMode },
            { key: 'slipMode' as const, label: 'SLIP', active: deck.slipMode },
            { key: 'quantize' as const, label: 'QUANT', active: deck.quantize },
            { key: 'keyLock' as const, label: 'KEY LOCK', active: deck.keyLock },
          ].map((opt) => (
            <button
              key={opt.key}
              onClick={() => onToggleOption(opt.key)}
              className={`py-1 rounded text-[9px] font-bold tracking-wider border transition-all cursor-pointer ${
                opt.active
                  ? `${accentBorder} bg-white/10 ${accentText}`
                  : 'border-white/5 bg-slate-900/70 text-slate-500 hover:text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Live 4-Stem Quick Bar */}
        <div className="grid grid-cols-5 gap-1">
          <button
            onClick={onOpenStemsModal}
            className={`py-1 rounded text-[9px] font-extrabold tracking-wider border flex items-center justify-center gap-0.5 cursor-pointer ${
              deck.stems.ready
                ? 'bg-violet-500/20 border-violet-400/70 text-violet-200'
                : deck.stems.isSeparating
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-300 animate-pulse'
                  : 'bg-slate-900/80 hover:bg-slate-800 border-white/10 text-slate-300'
            }`}
            title="Open AI Stems Modal"
          >
            <Sparkles className="w-2.5 h-2.5" />
            {deck.stems.isSeparating ? `${deck.stems.progress}%` : 'STEMS'}
          </button>
          {(
            [
              { id: 'vocals', label: 'VOCAL', color: '#ec4899' },
              { id: 'drums', label: 'DRUM', color: '#f59e0b' },
              { id: 'bass', label: 'BASS', color: '#06b6d4' },
              { id: 'other', label: 'INST', color: '#8b5cf6' },
            ] as const
          ).map((s) => {
            const ch = deck.stems.channels[s.id];
            const active = deck.stems.ready && !ch.muted;
            const muted = deck.stems.ready && ch.muted;
            return (
              <button
                key={s.id}
                onClick={() => (deck.stems.ready ? onToggleStemMute(s.id) : onOpenStemsModal())}
                className="py-1 rounded text-[9px] font-bold border transition-all cursor-pointer"
                style={{
                  borderColor: active ? s.color : muted ? '#f43f5e' : 'rgba(255,255,255,0.06)',
                  backgroundColor: active
                    ? `${s.color}25`
                    : muted
                      ? 'rgba(244,63,94,0.12)'
                      : 'rgba(15,23,42,0.55)',
                  color: active ? '#ffffff' : muted ? '#fda4af' : '#64748b',
                }}
                title={
                  deck.stems.ready
                    ? `Click to Mute/Unmute ${s.label}`
                    : `Open Stems AI to separate ${s.label}`
                }
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Jog Wheel + Tempo Pitch Fader Row */}
      <div className={`flex items-center justify-between gap-2 px-1 ${isA ? 'flex-row' : 'flex-row-reverse'}`}>
        {/* Jog Wheel */}
        <div className="flex-1 flex flex-col items-center">
          <JogWheel
            deck={deck}
            accentColor={accent}
            onScratchStart={onScratchStart}
            onScratchMove={onScratchMove}
            onScratchEnd={onScratchEnd}
            onPitchBend={onNudge}
          />
        </div>

        {/* Pitch / Tempo Fader Column */}
        <div className="flex flex-col items-center gap-1.5 dj-panel-inset rounded-lg px-2 py-2 w-16 shrink-0">
          <button
            onClick={onPitchRangeCycle}
            className="w-full py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[9px] font-mono-tech font-bold text-slate-300 border border-white/10 cursor-pointer"
            title="Cycle Tempo Range (±8%, ±16%, ±50%)"
          >
            ±{deck.pitchRange}%
          </button>

          {/* Vertical Range Input */}
          <div className="relative h-32 w-full flex items-center justify-center">
            <div className="w-1 h-28 bg-slate-950 rounded-full border border-white/10 relative">
              {/* Center 0% notch */}
              <div className="absolute top-1/2 -left-1.5 -right-1.5 h-[1px] bg-slate-400/60" />
            </div>
            <input
              type="range"
              min={-deck.pitchRange}
              max={deck.pitchRange}
              step={0.05}
              value={deck.pitchPercent}
              onChange={(e) => onPitchChange(parseFloat(e.target.value))}
              onDoubleClick={() => onPitchChange(0)}
              className="absolute w-28 h-6 -rotate-90 appearance-none bg-transparent cursor-ns-resize accent-cyan-400"
              title={`Tempo Pitch: ${deck.pitchPercent.toFixed(2)}% (Double-click to reset)`}
            />
          </div>

          <button
            onClick={() => onPitchChange(0)}
            className="flex items-center justify-center gap-0.5 w-full py-0.5 rounded bg-slate-800/80 hover:bg-slate-700 text-[9px] font-mono-tech text-slate-300 border border-white/5 cursor-pointer"
            title="Reset Tempo to 0%"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            0%
          </button>

          {/* Nudge - / + */}
          <div className="grid grid-cols-2 gap-1 w-full">
            <button
              onPointerDown={() => onNudge(-0.04)}
              onPointerUp={() => onNudge(0)}
              onPointerLeave={() => onNudge(0)}
              className="py-1 rounded bg-slate-800 active:bg-slate-600 text-[10px] font-bold text-slate-300 border border-white/10 cursor-pointer"
              title="Hold to nudge slower"
            >
              -
            </button>
            <button
              onPointerDown={() => onNudge(0.04)}
              onPointerUp={() => onNudge(0)}
              onPointerLeave={() => onNudge(0)}
              className="py-1 rounded bg-slate-800 active:bg-slate-600 text-[10px] font-bold text-slate-300 border border-white/10 cursor-pointer"
              title="Hold to nudge faster"
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Loop Bar + Transport Controls */}
      <div className="flex flex-col gap-2">
        {/* Manual Loop Controls */}
        <div className="grid grid-cols-5 gap-1">
          <button
            onClick={onLoopIn}
            className="py-1 rounded bg-slate-900 hover:bg-slate-800 border border-white/10 text-[9px] font-bold text-slate-300 cursor-pointer"
          >
            IN
          </button>
          <button
            onClick={onLoopOut}
            className="py-1 rounded bg-slate-900 hover:bg-slate-800 border border-white/10 text-[9px] font-bold text-slate-300 cursor-pointer"
          >
            OUT
          </button>
          <button
            onClick={() => onLoopScale(0.5)}
            disabled={!deck.loop.active}
            className="py-1 rounded bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-white/10 text-[9px] font-bold text-slate-300 cursor-pointer"
          >
            1/2X
          </button>
          <button
            onClick={() => onLoopScale(2)}
            disabled={!deck.loop.active}
            className="py-1 rounded bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-white/10 text-[9px] font-bold text-slate-300 cursor-pointer"
          >
            2X
          </button>
          <button
            onClick={onLoopExit}
            className={`py-1 rounded border text-[9px] font-bold cursor-pointer ${
              deck.loop.active
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.35)]'
                : 'bg-slate-900 border-white/10 text-slate-500'
            }`}
          >
            {deck.loop.active ? 'EXIT' : 'RELOOP'}
          </button>
        </div>

        {/* Transport: SYNC / CUE / PLAY */}
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={onSync}
            className={`py-2 rounded-lg font-bold text-xs tracking-wider border transition-all cursor-pointer ${
              deck.syncActive
                ? `${accentBorder} bg-white/15 ${accentText} shadow-[0_0_12px_${accent}44]`
                : 'bg-slate-900 hover:bg-slate-800 border-white/10 text-slate-300'
            }`}
          >
            SYNC
          </button>

          <button
            onPointerDown={onPressCue}
            onPointerUp={onReleaseCue}
            onPointerLeave={onReleaseCue}
            className={`py-2 rounded-lg font-bold text-xs tracking-wider border transition-all cursor-pointer ${
              !deck.isPlaying && deck.track
                ? 'bg-amber-500/15 border-amber-400/60 text-amber-300 hover:bg-amber-500/25'
                : 'bg-slate-900 hover:bg-slate-800 border-white/10 text-amber-400'
            }`}
          >
            CUE
          </button>

          <button
            onClick={onTogglePlay}
            className={`py-2 rounded-lg font-bold text-xs tracking-wider border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              deck.isPlaying
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                : 'bg-slate-900 hover:bg-slate-800 border-emerald-500/40 text-emerald-400'
            }`}
          >
            {deck.isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{deck.isPlaying ? 'PAUSE' : 'PLAY'}</span>
          </button>
        </div>
      </div>

      {/* 8-Pad Performance Section */}
      <div className="dj-panel-inset rounded-lg p-2 flex flex-col gap-2">
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'HOT_CUE', label: 'HOT CUE' },
              { id: 'AUTO_LOOP', label: 'AUTO LOOP' },
              { id: 'BEAT_JUMP', label: 'BEAT JUMP' },
              { id: 'PAD_FX', label: 'PAD FX' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              onClick={() => onSetPadMode(mode.id)}
              className={`py-1 rounded text-[9px] font-bold tracking-wider transition-all cursor-pointer ${
                deck.padMode === mode.id
                  ? `${accentBg} text-slate-950 shadow-sm`
                  : 'bg-slate-900/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {deck.padMode === 'HOT_CUE' &&
            deck.hotCues.map((hc, idx) => {
              const isSet = hc.time !== null;
              return (
                <div key={idx} className="relative group">
                  <button
                    onClick={() => onTriggerHotCue(idx)}
                    className="w-full h-10 rounded-md border text-[10px] font-bold font-mono-tech flex flex-col items-center justify-center transition-all cursor-pointer active:scale-95"
                    style={{
                      borderColor: isSet ? hc.color : 'rgba(255,255,255,0.08)',
                      backgroundColor: isSet ? `${hc.color}30` : '#0f141f',
                      color: isSet ? '#ffffff' : '#64748b',
                      boxShadow: isSet ? `0 0 10px ${hc.color}40` : 'none',
                    }}
                  >
                    <span>CUE {idx + 1}</span>
                    {isSet && (
                      <span className="text-[8px] opacity-80">{fmtTime(hc.time!)}</span>
                    )}
                  </button>
                  {isSet && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteHotCue(idx);
                      }}
                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-slate-900 border border-white/20 text-slate-300 hover:text-rose-400 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Delete Hot Cue"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              );
            })}

          {deck.padMode === 'AUTO_LOOP' &&
            AUTO_LOOP_BEATS.map((beats, idx) => {
              const isActive = deck.loop.active && deck.loop.beats === beats;
              return (
                <button
                  key={beats}
                  onClick={() => onAutoLoop(beats)}
                  className={`h-10 rounded-md border text-[10px] font-bold font-mono-tech transition-all cursor-pointer active:scale-95 ${
                    isActive
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-[0_0_10px_rgba(16,185,129,0.4)]'
                      : 'bg-[#0f141f] hover:bg-slate-800 border-white/10 text-slate-300'
                  }`}
                >
                  {AUTO_LOOP_LABELS[idx]} BEAT
                </button>
              );
            })}

          {deck.padMode === 'BEAT_JUMP' &&
            BEAT_JUMP_VALS.map((beats) => (
              <button
                key={beats}
                onClick={() => onBeatJump(beats)}
                className="h-10 rounded-md border border-white/10 bg-[#0f141f] hover:bg-slate-800 active:bg-cyan-500/20 text-[10px] font-bold font-mono-tech text-slate-200 transition-all cursor-pointer active:scale-95"
              >
                {beats > 0 ? `+${beats}` : beats} B
              </button>
            ))}

          {deck.padMode === 'PAD_FX' &&
            PAD_FX_LABELS.map((label, idx) => {
              const active = deck.activePadFx === idx;
              return (
                <button
                  key={label}
                  onPointerDown={() => onTriggerPadFx(idx)}
                  onPointerUp={onReleasePadFx}
                  onPointerLeave={onReleasePadFx}
                  className={`h-10 rounded-md border text-[9px] font-bold tracking-tight transition-all cursor-pointer active:scale-95 touch-none ${
                    active
                      ? 'bg-violet-500/35 border-violet-400 text-white shadow-[0_0_12px_rgba(139,92,246,0.5)]'
                      : 'bg-[#0f141f] hover:bg-slate-800 border-white/10 text-violet-300'
                  }`}
                >
                  {label}
                </button>
              );
            })}
        </div>
      </div>
    </div>
  );
};
