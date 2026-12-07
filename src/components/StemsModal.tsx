import React, { useState } from 'react';
import {
  Cpu,
  Download,
  Drum,
  Guitar,
  Loader2,
  Mic2,
  Music2,
  RefreshCw,
  Server,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import type {
  DeckId,
  DeckState,
  StemChannelControl,
  StemEngineMode,
  StemId,
} from '../types/dj';
import { checkDemucsServer, encodeAudioBufferToWav } from '../audio/stemSeparator';

interface StemsModalProps {
  open: boolean;
  deckA: DeckState;
  deckB: DeckState;
  engineMode: StemEngineMode;
  demucsUrl: string;
  demucsModel: string;
  onClose: () => void;
  onChangeEngineMode: (mode: StemEngineMode) => void;
  onChangeDemucsUrl: (url: string) => void;
  onChangeDemucsModel: (model: string) => void;
  onSeparateDeck: (deckId: DeckId) => void;
  onSetStemControl: (deckId: DeckId, stemId: StemId, patch: Partial<StemChannelControl>) => void;
  onApplyPreset: (
    deckId: DeckId,
    preset: 'FULL' | 'ACAPELLA' | 'INSTRUMENTAL' | 'DRUMS_BASS'
  ) => void;
}

const STEM_META: {
  id: StemId;
  label: string;
  color: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'vocals', label: 'VOCALS', color: '#ec4899', icon: Mic2 },
  { id: 'drums', label: 'DRUMS', color: '#f59e0b', icon: Drum },
  { id: 'bass', label: 'BASS', color: '#06b6d4', icon: Music2 },
  { id: 'other', label: 'MELODY / OTHER', color: '#8b5cf6', icon: Guitar },
];

export const StemsModal: React.FC<StemsModalProps> = ({
  open,
  deckA,
  deckB,
  engineMode,
  demucsUrl,
  demucsModel,
  onClose,
  onChangeEngineMode,
  onChangeDemucsUrl,
  onChangeDemucsModel,
  onSeparateDeck,
  onSetStemControl,
  onApplyPreset,
}) => {
  const [serverStatus, setServerStatus] = useState<{
    checked: boolean;
    ok: boolean;
    info: string;
  }>({ checked: false, ok: false, info: '' });
  const [checkingServer, setCheckingServer] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  if (!open) return null;

  const handleTestServer = async () => {
    setCheckingServer(true);
    const res = await checkDemucsServer(demucsUrl);
    setCheckingServer(false);
    setServerStatus({
      checked: true,
      ok: res.ok,
      info: res.ok
        ? `Online (${res.model ?? demucsModel} • ${res.device ?? 'cpu'})`
        : `Offline (${res.error ?? 'Not running'})`,
    });
  };

  const handleDownloadStem = (deck: DeckState, stemId: StemId) => {
    const buf = deck.stems.buffers?.[stemId];
    if (!buf || !deck.track) return;
    const blob = encodeAudioBufferToWav(buf);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deck.track.title.replace(/[^a-z0-9-_ ]/gi, '_')}_${stemId}.wav`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const renderDeckColumn = (deck: DeckState) => {
    const isA = deck.id === 'A';
    const accent = isA ? '#06b6d4' : '#ec4899';
    const stems = deck.stems;

    return (
      <div className="dj-panel-inset rounded-xl p-3.5 flex flex-col gap-3">
        {/* Deck Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="px-2 py-0.5 rounded text-[10px] font-extrabold text-slate-950"
                style={{ backgroundColor: accent }}
              >
                DECK {deck.id}
              </span>
              <span className="text-xs font-bold text-slate-100 truncate">
                {deck.track ? deck.track.title : 'No Track Loaded'}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              {stems.isSeparating
                ? `Separating 4 Stems... ${stems.progress}%`
                : stems.ready
                  ? `Ready (${stems.engineUsed === 'DEMUCS_SERVER' ? 'Demucs AI' : 'Spectral HPSS'})`
                  : 'Chưa tách Stem — Nhấn Analyze để tách 4 kênh'}
            </div>
          </div>

          <button
            onClick={() => onSeparateDeck(deck.id)}
            disabled={!deck.track || stems.isSeparating}
            className="px-3 py-1.5 rounded-lg text-xs font-extrabold border flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 shrink-0"
            style={{
              borderColor: accent,
              backgroundColor: `${accent}26`,
              color: '#ffffff',
            }}
          >
            {stems.isSeparating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" style={{ color: accent }} />
            )}
            <span>{stems.ready ? 'Re-Analyze' : 'Tách Stems'}</span>
          </button>
        </div>

        {/* Progress Bar */}
        {stems.isSeparating && (
          <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-white/10">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${stems.progress}%`,
                backgroundColor: accent,
                boxShadow: `0 0 10px ${accent}`,
              }}
            />
          </div>
        )}

        {/* Error banner */}
        {stems.error && (
          <div className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-[11px] text-rose-300">
            {stems.error}
          </div>
        )}

        {/* Quick DJ Presets */}
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              { id: 'FULL', label: 'FULL MIX' },
              { id: 'ACAPELLA', label: 'ACAPELLA' },
              { id: 'INSTRUMENTAL', label: 'NO VOCAL' },
              { id: 'DRUMS_BASS', label: 'DRUM+BASS' },
            ] as const
          ).map((preset) => (
            <button
              key={preset.id}
              disabled={!stems.ready}
              onClick={() => onApplyPreset(deck.id, preset.id)}
              className="py-1 rounded bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-white/10 text-[9px] font-bold text-slate-200 cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* 4 Stem Strips */}
        <div className="flex flex-col gap-2">
          {STEM_META.map((meta) => {
            const Icon = meta.icon;
            const ch = stems.channels[meta.id];
            return (
              <div
                key={meta.id}
                className={`rounded-lg border px-2.5 py-2 flex items-center gap-2.5 transition-all ${
                  stems.ready
                    ? 'bg-slate-900/70 border-white/10'
                    : 'bg-slate-950/60 border-white/5 opacity-55'
                }`}
              >
                <div
                  className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `${meta.color}22`,
                    border: `1px solid ${meta.color}55`,
                    color: meta.color,
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>

                <div className="w-28 shrink-0">
                  <div className="text-[11px] font-bold text-slate-100">{meta.label}</div>
                  <div className="text-[9px] font-mono-tech text-slate-400">
                    {Math.round(ch.volume * 100)}%
                  </div>
                </div>

                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.01}
                  disabled={!stems.ready}
                  value={ch.volume}
                  onChange={(e) =>
                    onSetStemControl(deck.id, meta.id, {
                      volume: parseFloat(e.target.value),
                    })
                  }
                  className="flex-1 h-1.5 cursor-pointer accent-cyan-400 disabled:cursor-not-allowed"
                />

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    disabled={!stems.ready}
                    onClick={() =>
                      onSetStemControl(deck.id, meta.id, { muted: !ch.muted })
                    }
                    className={`w-6 h-6 rounded text-[10px] font-extrabold border cursor-pointer disabled:opacity-40 ${
                      ch.muted
                        ? 'bg-rose-500 border-rose-400 text-white'
                        : 'bg-slate-950 border-white/10 text-slate-400 hover:text-white'
                    }`}
                    title={`Mute ${meta.label}`}
                  >
                    M
                  </button>
                  <button
                    disabled={!stems.ready}
                    onClick={() =>
                      onSetStemControl(deck.id, meta.id, { solo: !ch.solo })
                    }
                    className={`w-6 h-6 rounded text-[10px] font-extrabold border cursor-pointer disabled:opacity-40 ${
                      ch.solo
                        ? 'bg-amber-400 border-amber-300 text-slate-950'
                        : 'bg-slate-950 border-white/10 text-slate-400 hover:text-white'
                    }`}
                    title={`Solo ${meta.label}`}
                  >
                    S
                  </button>
                  <button
                    disabled={!stems.ready}
                    onClick={() => handleDownloadStem(deck, meta.id)}
                    className="w-6 h-6 rounded bg-slate-950 hover:bg-slate-800 border border-white/10 text-slate-400 hover:text-cyan-300 flex items-center justify-center cursor-pointer disabled:opacity-40"
                    title={`Download ${meta.label} (.wav)`}
                  >
                    <Download className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="dj-chassis rounded-2xl max-w-5xl w-full p-4 sm:p-5 flex flex-col gap-4 border border-white/15 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-violet-500 flex items-center justify-center text-slate-950">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold tracking-wide text-white leading-none">
                STEMS AI — TÁCH GIỌNG HÁT & NHẠC NỀN (4 STEMS)
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Tách Vocals, Drums, Bass, Melody đồng bộ pha thời gian thực cho Deck A & Deck B
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Engine / AI Model Selection Bar */}
        <div className="dj-panel-inset rounded-xl p-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
              CHỌN ENGINE TÁCH STEMS
            </span>
            <button
              onClick={() => setShowGuide((g) => !g)}
              className="text-[11px] text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              {showGuide ? 'Ẩn hướng dẫn Demucs Server' : 'Cách bật Demucs AI Model thật'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              onClick={() => onChangeEngineMode('SPECTRAL_HPSS')}
              className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                engineMode === 'SPECTRAL_HPSS'
                  ? 'bg-cyan-500/15 border-cyan-400 text-white'
                  : 'bg-slate-900/60 border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Cpu className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-bold">
                  Spectral HPSS + Mid/Side (Offline Browser)
                </div>
                <div className="text-[10px] opacity-80 mt-0.5">
                  Chạy ngay trên trình duyệt, không cần cài Python/GPU. Tách 4 kênh đồng bộ hoàn toàn miễn phí.
                </div>
              </div>
            </button>

            <button
              onClick={() => onChangeEngineMode('DEMUCS_SERVER')}
              className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                engineMode === 'DEMUCS_SERVER'
                  ? 'bg-violet-500/15 border-violet-400 text-white'
                  : 'bg-slate-900/60 border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Server className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-bold">
                  Demucs v4 Neural AI (Local Python Server)
                </div>
                <div className="text-[10px] opacity-80 mt-0.5">
                  Chất lượng studio tách vocal/nhạc bằng Meta Demucs AI (<code className="text-violet-300">htdemucs</code>) qua local API.
                </div>
              </div>
            </button>
          </div>

          {/* Demucs Server Config */}
          {engineMode === 'DEMUCS_SERVER' && (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/5">
              <input
                type="text"
                value={demucsUrl}
                onChange={(e) => onChangeDemucsUrl(e.target.value)}
                placeholder="http://localhost:8000"
                className="bg-slate-950 border border-white/10 rounded px-2.5 py-1 text-xs font-mono-tech text-slate-200 w-48"
              />
              <select
                value={demucsModel}
                onChange={(e) => onChangeDemucsModel(e.target.value)}
                className="bg-slate-900 border border-white/10 rounded px-2 py-1 text-xs text-slate-200 cursor-pointer"
              >
                <option value="htdemucs">htdemucs (Balanced Fast)</option>
                <option value="htdemucs_ft">htdemucs_ft (Fine-tuned HQ)</option>
                <option value="mdx_extra">mdx_extra (Vocal Clarity)</option>
              </select>
              <button
                onClick={() => void handleTestServer()}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${checkingServer ? 'animate-spin' : ''}`} />
                Test Server
              </button>
              {serverStatus.checked && (
                <span
                  className={`text-[11px] font-mono-tech ${
                    serverStatus.ok ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {serverStatus.info}
                </span>
              )}
            </div>
          )}

          {showGuide && (
            <div className="bg-slate-950 border border-white/10 rounded-lg p-2.5 text-[11px] text-slate-300 font-mono-tech space-y-1">
              <div className="text-cyan-300 font-bold">
                # Chạy Meta Demucs AI Server (tùy chọn trong thư mục server/):
              </div>
              <div>pip install -r server/requirements.txt</div>
              <div>python server/demucs_server.py</div>
              <div className="text-slate-500">
                Server chạy tại http://localhost:8000 — sau đó bấm Test Server và Tách Stems!
              </div>
            </div>
          )}
        </div>

        {/* Dual Deck Stem Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {renderDeckColumn(deckA)}
          {renderDeckColumn(deckB)}
        </div>
      </div>
    </div>
  );
};
