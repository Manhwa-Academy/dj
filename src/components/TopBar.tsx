import React, { useEffect, useRef } from 'react';
import { Circle, Disc, Keyboard, Radio, Download, Sparkles } from 'lucide-react';
import { djEngine } from '../audio/djAudioEngine';

interface TopBarProps {
  isRecording: boolean;
  recordingDuration: number;
  lastRecordingUrl: string | null;
  lastRecordingName: string;
  autoDj: boolean;
  stemsActiveCount: number;
  onToggleRecord: () => void;
  onToggleAutoDj: () => void;
  onOpenStems: () => void;
  onOpenShortcuts: () => void;
}

function fmtRec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const TopBar: React.FC<TopBarProps> = ({
  isRecording,
  recordingDuration,
  lastRecordingUrl,
  lastRecordingName,
  autoDj,
  stemsActiveCount,
  onToggleRecord,
  onToggleAutoDj,
  onOpenStems,
  onOpenShortcuts,
}) => {
  const specCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = specCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bins = new Uint8Array(128);
    let raf = 0;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const hasAudio = djEngine.getMasterSpectrum(bins);
      const barCount = 36;
      const gap = 2;
      const barW = (w - gap * (barCount - 1)) / barCount;

      for (let i = 0; i < barCount; i++) {
        const val = hasAudio ? bins[i * 2] / 255 : 0.05;
        const barH = Math.max(2, val * (h - 2));
        const x = i * (barW + gap);
        const grad = ctx.createLinearGradient(0, h, 0, h - barH);
        grad.addColorStop(0, '#06b6d4');
        grad.addColorStop(0.6, '#8b5cf6');
        grad.addColorStop(1, '#ec4899');
        ctx.fillStyle = grad;
        ctx.fillRect(x, h - barH, barW, barH);
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <header className="dj-chassis rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-3">
      {/* Brand */}
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-400 via-violet-500 to-pink-500 p-[1.5px] shadow-[0_0_16px_rgba(6,182,212,0.35)]">
          <div className="w-full h-full bg-[#090d16] rounded-[7px] flex items-center justify-center">
            <Disc className="w-5 h-5 text-cyan-300 animate-spin" style={{ animationDuration: '6s' }} />
          </div>
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-sm font-extrabold tracking-wider text-white leading-none">
              DDJ PRO STUDIO
            </h1>
            <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-[9px] font-bold text-cyan-300">
              WEB 2.0
            </span>
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">
            Dual-Deck Controller • DSP Multi-FX • Live WAV Recorder
          </p>
        </div>
      </div>

      {/* Center Live Master Spectrum */}
      <div className="hidden md:flex items-center gap-2 dj-panel-inset rounded-lg px-3 py-1.5">
        <span className="text-[9px] font-mono-tech font-bold text-slate-500 uppercase">
          MASTER FFT
        </span>
        <canvas ref={specCanvasRef} width={220} height={26} className="block" />
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2">
        <button
          onClick={onOpenStems}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
            stemsActiveCount > 0
              ? 'bg-gradient-to-r from-cyan-500/25 to-violet-500/25 border-cyan-400 text-cyan-200 shadow-[0_0_12px_rgba(6,182,212,0.35)]'
              : 'bg-slate-900 hover:bg-slate-800 border-violet-400/40 text-violet-300'
          }`}
          title="Mở bảng tách Vocals / Drums / Bass / Melody (Stems AI)"
        >
          <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
          <span>STEMS AI</span>
          {stemsActiveCount > 0 && (
            <span className="px-1 rounded bg-cyan-400 text-slate-950 text-[9px] font-extrabold">
              {stemsActiveCount}
            </span>
          )}
        </button>

        <button
          onClick={onToggleAutoDj}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
            autoDj
              ? 'bg-violet-500/25 border-violet-400 text-violet-200 shadow-[0_0_12px_rgba(139,92,246,0.45)]'
              : 'bg-slate-900 hover:bg-slate-800 border-white/10 text-slate-300'
          }`}
          title="Auto-DJ continuously mixes tracks in your Automix Queue"
        >
          <Radio className={`w-3.5 h-3.5 ${autoDj ? 'animate-pulse text-violet-300' : ''}`} />
          <span>AUTO-DJ</span>
        </button>

        <button
          onClick={onToggleRecord}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
            isRecording
              ? 'bg-rose-500/25 border-rose-400 text-rose-200 shadow-[0_0_14px_rgba(244,63,94,0.5)]'
              : 'bg-slate-900 hover:bg-slate-800 border-white/10 text-slate-300'
          }`}
          title="Record Master Mix to lossless WAV"
        >
          <Circle
            className={`w-3 h-3 fill-current ${
              isRecording ? 'text-rose-500 animate-pulse' : 'text-rose-400'
            }`}
          />
          <span className="font-mono-tech">
            {isRecording ? `REC ${fmtRec(recordingDuration)}` : 'REC MIX'}
          </span>
        </button>

        {lastRecordingUrl && !isRecording && (
          <a
            href={lastRecordingUrl}
            download={lastRecordingName}
            className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-300 flex items-center gap-1"
            title="Download your last recorded DJ set (.wav)"
          >
            <Download className="w-3.5 h-3.5" />
            <span>SAVE WAV</span>
          </a>
        )}

        <button
          onClick={onOpenShortcuts}
          className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 flex items-center gap-1.5 cursor-pointer"
          title="Keyboard Shortcuts & Guide"
        >
          <Keyboard className="w-3.5 h-3.5 text-cyan-400" />
          <span className="hidden sm:inline">KEYS</span>
        </button>
      </div>
    </header>
  );
};
