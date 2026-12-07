import React from 'react';
import { X, Keyboard } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS = [
  {
    title: 'Deck A (Left)',
    color: 'text-cyan-400',
    items: [
      ['Q', 'Play / Pause Deck A'],
      ['W', 'Cue Deck A'],
      ['E', 'Sync Deck A BPM'],
      ['1 – 4', 'Hot Cues 1–4 (Deck A)'],
      ['A / S', 'Beat Jump -4 / +4 Beats'],
    ],
  },
  {
    title: 'Deck B (Right)',
    color: 'text-pink-400',
    items: [
      ['P', 'Play / Pause Deck B'],
      ['O', 'Cue Deck B'],
      ['I', 'Sync Deck B BPM'],
      ['5 – 8', 'Hot Cues 1–4 (Deck B)'],
      ['K / L', 'Beat Jump -4 / +4 Beats'],
    ],
  },
  {
    title: 'Mixer & Sampler',
    color: 'text-violet-400',
    items: [
      ['← / →', 'Nudge Crossfader Left / Right'],
      ['C', 'Center Crossfader'],
      ['Space', 'Auto-Mix Crossfade Transition'],
      ['F1 – F8', 'Trigger Sampler Pads 1–8'],
      ['Double-Click', 'Reset any Knob, Fader or Pitch to 0'],
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="dj-chassis rounded-2xl max-w-2xl w-full p-5 flex flex-col gap-4 border border-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="w-5 h-5 text-cyan-400" />
            <h2 className="text-base font-extrabold tracking-wide text-white">
              DDJ PRO STUDIO — KEYBOARD SHORTCUTS & GUIDE
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {SHORTCUT_GROUPS.map((grp) => (
            <div key={grp.title} className="dj-panel-inset rounded-xl p-3 flex flex-col gap-2">
              <div className={`text-xs font-extrabold uppercase tracking-wider ${grp.color}`}>
                {grp.title}
              </div>
              <div className="flex flex-col gap-1.5">
                {grp.items.map(([key, desc]) => (
                  <div key={key} className="flex items-center justify-between gap-2 text-[11px]">
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-white/15 font-mono-tech text-[10px] text-slate-100 shrink-0">
                      {key}
                    </kbd>
                    <span className="text-slate-400 text-right">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="dj-panel-inset rounded-xl p-3 text-xs text-slate-300 leading-relaxed">
          <strong className="text-cyan-300">Pro Tips:</strong> Drag the inner vinyl platter to{' '}
          <strong>Scratch</strong> forward & backward, or drag the outer rim to{' '}
          <strong>Pitch Bend</strong>. Drag vertically on any rotary knob (hold{' '}
          <kbd className="px-1 rounded bg-slate-800 border border-white/15 text-[10px]">Shift</kbd> for fine control), or drag your own{' '}
          <strong>MP3 / WAV / OGG</strong> files directly onto Deck A, Deck B, or the Library Crate!
        </div>
      </div>
    </div>
  );
};
