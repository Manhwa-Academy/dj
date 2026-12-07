import React, { useMemo, useRef, useState } from 'react';
import {
  Disc3,
  FolderPlus,
  ListMusic,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DeckId, Track } from '../types/dj';

interface LibraryPanelProps {
  tracks: Track[];
  queue: Track[];
  deckATrackId: string | null;
  deckBTrackId: string | null;
  isDecoding: boolean;
  onLoadToDeck: (deckId: DeckId, track: Track) => void;
  onUploadFiles: (files: FileList) => void;
  onAddToQueue: (track: Track) => void;
  onRemoveFromQueue: (index: number) => void;
}

function fmtDur(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const LibraryPanel: React.FC<LibraryPanelProps> = ({
  tracks,
  queue,
  deckATrackId,
  deckBTrackId,
  isDecoding,
  onLoadToDeck,
  onUploadFiles,
  onAddToQueue,
  onRemoveFromQueue,
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'title' | 'bpm' | 'duration'>('bpm');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tracks.filter(
      (t) =>
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        t.musicalKey.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) => {
      if (sortBy === 'bpm') return a.bpm - b.bpm;
      if (sortBy === 'duration') return a.duration - b.duration;
      return a.title.localeCompare(b.title);
    });
  }, [tracks, search, sortBy]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files?.length) {
      onUploadFiles(e.dataTransfer.files);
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
      className={`dj-chassis rounded-xl p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 transition-all ${
        isDragOver ? 'ring-2 ring-cyan-400' : ''
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Left: Track Crate */}
      <div className="lg:col-span-8 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-extrabold tracking-widest uppercase text-slate-200">
              MUSIC CRATE & LIBRARY
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono-tech">
              {tracks.length} TRACKS
            </span>
            {isDecoding && (
              <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 animate-pulse">
                Analyzing BPM & Waveforms...
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, BPM, genre..."
                className="bg-slate-950 border border-white/10 rounded-md pl-7 pr-2.5 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 w-44 sm:w-56"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'title' | 'bpm' | 'duration')}
              className="bg-slate-900 border border-white/10 rounded-md px-2 py-1 text-xs text-slate-300 cursor-pointer"
            >
              <option value="bpm">Sort: BPM</option>
              <option value="title">Sort: Title</option>
              <option value="duration">Sort: Length</option>
            </select>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-300 text-xs font-bold cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Import MP3/WAV
            </button>
          </div>
        </div>

        {/* Track Table */}
        <div className="dj-panel-inset rounded-lg overflow-hidden max-h-56 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[#0b0f18] border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="py-1.5 px-2.5">Track</th>
                <th className="py-1.5 px-2 hidden sm:table-cell">Genre</th>
                <th className="py-1.5 px-2">Key</th>
                <th className="py-1.5 px-2">BPM</th>
                <th className="py-1.5 px-2">Time</th>
                <th className="py-1.5 px-2.5 text-right">Load</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {filtered.map((track) => {
                const onA = track.id === deckATrackId;
                const onB = track.id === deckBTrackId;
                return (
                  <tr
                    key={track.id}
                    className={`hover:bg-white/[0.04] transition-colors ${
                      onA || onB ? 'bg-white/[0.03]' : ''
                    }`}
                  >
                    <td className="py-1.5 px-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: track.color }}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-100 truncate">
                            {track.title}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {track.artist}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-1.5 px-2 text-[11px] text-slate-400 hidden sm:table-cell">
                      {track.genre}
                    </td>
                    <td className="py-1.5 px-2 font-mono-tech text-[10px] text-slate-300">
                      {track.musicalKey}
                    </td>
                    <td className="py-1.5 px-2 font-mono-tech font-bold text-cyan-300 text-[11px]">
                      {track.bpm.toFixed(1)}
                    </td>
                    <td className="py-1.5 px-2 font-mono-tech text-[11px] text-slate-400">
                      {fmtDur(track.duration)}
                    </td>
                    <td className="py-1.5 px-2.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => onLoadToDeck('A', track)}
                          className={`px-2 py-0.5 rounded text-[10px] font-extrabold border cursor-pointer ${
                            onA
                              ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                              : 'bg-slate-900 hover:bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                          }`}
                        >
                          DECK A
                        </button>
                        <button
                          onClick={() => onLoadToDeck('B', track)}
                          className={`px-2 py-0.5 rounded text-[10px] font-extrabold border cursor-pointer ${
                            onB
                              ? 'bg-pink-500 border-pink-400 text-slate-950'
                              : 'bg-slate-900 hover:bg-pink-500/20 border-pink-500/40 text-pink-300'
                          }`}
                        >
                          DECK B
                        </button>
                        <button
                          onClick={() => onAddToQueue(track)}
                          className="p-1 rounded bg-slate-900 hover:bg-slate-700 border border-white/10 text-slate-300 cursor-pointer"
                          title="Add to Auto-DJ Queue"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500 text-xs">
                    No tracks match your search. Drop audio files anywhere here to import!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right: Auto-DJ Playlist Queue */}
      <div className="lg:col-span-4 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <ListMusic className="w-4 h-4 text-violet-400" />
            <span className="text-xs font-extrabold tracking-widest uppercase text-slate-200">
              AUTOMIX QUEUE
            </span>
          </div>
          <span className="text-[10px] text-slate-500">
            {queue.length} queued
          </span>
        </div>

        <div className="dj-panel-inset rounded-lg p-2 flex-1 max-h-56 overflow-y-auto flex flex-col gap-1.5">
          {queue.length === 0 ? (
            <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center text-slate-500 text-xs px-4 gap-1.5">
              <Upload className="w-5 h-5 opacity-40" />
              <span>
                Click <strong>+</strong> on any track to queue it for Auto-DJ transitions, or drop local MP3/WAV files here.
              </span>
            </div>
          ) : (
            queue.map((item, idx) => (
              <div
                key={`${item.id}-${idx}`}
                className="flex items-center justify-between gap-2 bg-slate-900/70 border border-white/5 rounded-md px-2 py-1.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[10px] font-mono-tech text-slate-500 w-4">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-200 truncate">
                      {item.title}
                    </div>
                    <div className="text-[9px] text-slate-400 font-mono-tech">
                      {item.bpm.toFixed(1)} BPM • {fmtDur(item.duration)}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => onRemoveFromQueue(idx)}
                  className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                  title="Remove from queue"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
