import React, { useRef } from 'react';
import type { DeckState } from '../types/dj';

interface JogWheelProps {
  deck: DeckState;
  accentColor: string;
  onScratchStart: () => void;
  onScratchMove: (deltaSeconds: number) => void;
  onScratchEnd: () => void;
  onPitchBend: (offset: number) => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const tenths = Math.floor((s % 1) * 10);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export const JogWheel: React.FC<JogWheelProps> = ({
  deck,
  accentColor,
  onScratchStart,
  onScratchMove,
  onScratchEnd,
  onPitchBend,
}) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const dragModeRef = useRef<{
    mode: 'scratch' | 'bend';
    lastAngle: number;
  } | null>(null);

  const getPointerAngle = (clientX: number, clientY: number) => {
    if (!wheelRef.current) return 0;
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx);
  };

  const getPointerDistanceRatio = (clientX: number, clientY: number) => {
    if (!wheelRef.current) return 0;
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dist = Math.hypot(clientX - cx, clientY - cy);
    return dist / (rect.width / 2);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!deck.track) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const distRatio = getPointerDistanceRatio(e.clientX, e.clientY);
    const angle = getPointerAngle(e.clientX, e.clientY);

    // Outer rim (>0.78 radius) or vinylMode OFF = Pitch Bend; inner platter = Scratch
    const mode = deck.vinylMode && distRatio < 0.78 ? 'scratch' : 'bend';
    dragModeRef.current = { mode, lastAngle: angle };

    if (mode === 'scratch') {
      onScratchStart();
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragModeRef.current) return;
    const angle = getPointerAngle(e.clientX, e.clientY);
    let deltaAngle = angle - dragModeRef.current.lastAngle;
    if (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
    if (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
    dragModeRef.current.lastAngle = angle;

    if (dragModeRef.current.mode === 'scratch') {
      // 1 full revolution = 1.8 seconds of audio (33.3 RPM)
      const deltaSeconds = (deltaAngle / (Math.PI * 2)) * 1.8;
      onScratchMove(deltaSeconds);
    } else {
      const bend = Math.max(-0.12, Math.min(0.12, deltaAngle * 0.8));
      onPitchBend(bend);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragModeRef.current) return;
    (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    if (dragModeRef.current.mode === 'scratch') {
      onScratchEnd();
    } else {
      onPitchBend(0);
    }
    dragModeRef.current = null;
  };

  const remaining = Math.max(0, deck.duration - deck.currentTime);
  const progress = deck.duration > 0 ? deck.currentTime / deck.duration : 0;
  const circumference = 2 * Math.PI * 84;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative w-48 h-48 sm:w-52 sm:h-52 rounded-full cursor-grab active:cursor-grabbing touch-none flex items-center justify-center"
        style={{
          background:
            'radial-gradient(circle at 30% 30%, #2b3446 0%, #121722 55%, #070a10 100%)',
          boxShadow: `0 10px 28px rgba(0,0,0,0.85), inset 0 1px 1px rgba(255,255,255,0.18), 0 0 0 2px rgba(255,255,255,0.06)`,
        }}
      >
        {/* Outer Knurled Pitch-Bend Rim Dots */}
        <div
          className="absolute inset-1 rounded-full border border-dashed border-white/15 pointer-events-none"
          style={{ transform: `rotate(${deck.platterAngle}deg)` }}
        />

        {/* Rotating Vinyl Platter */}
        <div
          className="relative w-[84%] h-[84%] rounded-full flex items-center justify-center shadow-inner pointer-events-none"
          style={{
            transform: `rotate(${deck.platterAngle}deg)`,
            background:
              'repeating-radial-gradient(circle at center, #0a0d13 0px, #0a0d13 2px, #141923 3px, #0b0e15 4px)',
            boxShadow: 'inset 0 0 18px rgba(0,0,0,0.95)',
          }}
        >
          {/* Vinyl Light Reflection Sheen */}
          <div
            className="absolute inset-0 rounded-full opacity-25"
            style={{
              background:
                'conic-gradient(from 0deg, transparent 0deg, rgba(255,255,255,0.22) 35deg, transparent 75deg, transparent 180deg, rgba(255,255,255,0.18) 215deg, transparent 255deg)',
            }}
          />
          {/* Cue Needle Position Marker */}
          <div
            className="absolute top-2 w-1.5 h-5 rounded-full"
            style={{
              backgroundColor: accentColor,
              boxShadow: `0 0 8px ${accentColor}`,
            }}
          />
        </div>

        {/* Progress LED Ring */}
        <svg
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
          viewBox="0 0 192 192"
        >
          <circle
            cx="96"
            cy="96"
            r="84"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="3"
          />
          <circle
            cx="96"
            cy="96"
            r="84"
            fill="none"
            stroke={accentColor}
            strokeWidth="3"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 4px ${accentColor})` }}
          />
        </svg>

        {/* Center On-Jog LCD Display */}
        <div
          className="absolute w-[44%] h-[44%] rounded-full bg-[#070a10] border border-white/15 flex flex-col items-center justify-center text-center pointer-events-none px-1"
          style={{
            boxShadow: `0 0 16px rgba(0,0,0,0.9), inset 0 0 10px ${accentColor}22`,
          }}
        >
          {deck.track ? (
            <>
              <span
                className="text-[11px] font-bold font-mono-tech leading-tight"
                style={{ color: accentColor }}
              >
                {deck.effectiveBpm.toFixed(1)}
              </span>
              <span className="text-[8px] text-slate-400 uppercase tracking-wider">BPM</span>
              <span className="text-[10px] font-mono-tech text-slate-100 mt-0.5">
                -{formatTime(remaining)}
              </span>
              <span className="text-[8px] font-mono-tech text-slate-400">
                {deck.pitchPercent >= 0 ? '+' : ''}
                {deck.pitchPercent.toFixed(1)}%
              </span>
            </>
          ) : (
            <span className="text-[10px] text-slate-500 font-semibold tracking-wider">
              NO TRACK
            </span>
          )}
        </div>
      </div>

      {/* Mode Badge */}
      <div className="mt-1.5 flex items-center gap-2 text-[9px] font-semibold tracking-wider text-slate-400">
        <span className={deck.vinylMode ? 'text-cyan-300' : 'text-slate-500'}>
          {deck.vinylMode ? 'VINYL SCRATCH' : 'CDJ BEND'}
        </span>
        <span className="text-slate-600">•</span>
        <span>RIM = NUDGE</span>
      </div>
    </div>
  );
};
