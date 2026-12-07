import React, { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import type { DeckId, DeckState } from '../types/dj';

interface DualWaveformProps {
  deckA: DeckState;
  deckB: DeckState;
  onSeek: (deckId: DeckId, time: number) => void;
}

export const DualWaveform: React.FC<DualWaveformProps> = ({
  deckA,
  deckB,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoomSeconds, setZoomSeconds] = useState(10); // visible window width
  const dragRef = useRef<{ deckId: DeckId; startX: number; startTime: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width));
    const height = Math.max(88, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Clear dark OLED background
    ctx.fillStyle = '#06080e';
    ctx.fillRect(0, 0, width, height);

    const halfH = height / 2;
    const centerX = width * 0.5;

    // Divider line
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, halfH - 0.5, width, 1);

    const drawDeckLane = (deck: DeckState, topY: number, laneH: number, baseColor: string, accent: string) => {
      const midY = topY + laneH / 2;

      if (!deck.track || !deck.track.peaks) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.font = '600 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`DECK ${deck.id} — DROP OR LOAD A TRACK`, centerX, midY + 4);
        return;
      }

      const peaks = deck.track.peaks;
      const lowPeaks = deck.track.lowPeaks;
      const highPeaks = deck.track.highPeaks;
      const duration = deck.duration;
      const pxPerSec = width / zoomSeconds;
      const windowStart = deck.currentTime - zoomSeconds * 0.5;
      const windowEnd = deck.currentTime + zoomSeconds * 0.5;

      // Active loop highlight region
      if (deck.loop.active && deck.loop.end > deck.loop.start) {
        const lx1 = centerX + (deck.loop.start - deck.currentTime) * pxPerSec;
        const lx2 = centerX + (deck.loop.end - deck.currentTime) * pxPerSec;
        ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
        ctx.fillRect(lx1, topY, lx2 - lx1, laneH);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(lx1, topY, 1.5, laneH);
        ctx.fillRect(lx2 - 1.5, topY, 1.5, laneH);
      }

      // Beat grid lines
      const beatDur = 60 / deck.baseBpm;
      const firstBeat = Math.max(0, Math.floor(windowStart / beatDur));
      const lastBeat = Math.min(Math.ceil(duration / beatDur), Math.ceil(windowEnd / beatDur));
      for (let b = firstBeat; b <= lastBeat; b++) {
        const beatTime = b * beatDur;
        const bx = centerX + (beatTime - deck.currentTime) * pxPerSec;
        const isBar = b % 4 === 0;
        ctx.strokeStyle = isBar ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.06)';
        ctx.lineWidth = isBar ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(bx, topY);
        ctx.lineTo(bx, topY + laneH);
        ctx.stroke();
      }

      // Draw waveform bars (2px step for crispness + speed)
      const maxBarH = laneH * 0.44;
      for (let x = 0; x < width; x += 2) {
        const t = deck.currentTime + (x - centerX) / pxPerSec;
        if (t < 0 || t > duration) continue;
        const idx = Math.min(peaks.length - 1, Math.max(0, Math.floor((t / duration) * peaks.length)));
        const amp = peaks[idx];
        const barH = Math.max(1.5, amp * maxBarH);

        const low = lowPeaks ? lowPeaks[idx] : 0.4;
        const high = highPeaks ? highPeaks[idx] : 0.4;

        // 3-band spectral coloring: bass-heavy warm/core vs hi-hat bright highlights
        if (low > 0.65 && high < 0.45) {
          ctx.fillStyle = deck.id === 'A' ? '#0ea5e9' : '#f43f5e';
        } else if (high > 0.6) {
          ctx.fillStyle = deck.id === 'A' ? '#a5f3fc' : '#fbcfe8';
        } else {
          ctx.fillStyle = baseColor;
        }

        ctx.fillRect(x, midY - barH, 1.6, barH * 2);
      }

      // Hot Cue markers
      deck.hotCues.forEach((hc) => {
        if (hc.time === null) return;
        const hx = centerX + (hc.time - deck.currentTime) * pxPerSec;
        if (hx < -10 || hx > width + 10) return;
        ctx.fillStyle = hc.color;
        ctx.fillRect(hx - 1, topY, 2, laneH);
        ctx.beginPath();
        ctx.moveTo(hx - 6, topY);
        ctx.lineTo(hx + 6, topY);
        ctx.lineTo(hx, topY + 8);
        ctx.closePath();
        ctx.fill();
      });

      // Slip mode ghost playhead
      if (deck.slipMode && Math.abs(deck.slipTime - deck.currentTime) > 0.02) {
        const sx = centerX + (deck.slipTime - deck.currentTime) * pxPerSec;
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(sx, topY);
        ctx.lineTo(sx, topY + laneH);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Deck label pill
      ctx.fillStyle = 'rgba(7, 10, 16, 0.78)';
      ctx.fillRect(8, topY + 5, 190, 16);
      ctx.fillStyle = accent;
      ctx.font = '700 10px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `${deck.id} • ${deck.track.title.slice(0, 18)}`,
        14,
        topY + 16
      );
    };

    drawDeckLane(deckA, 0, halfH, '#06b6d4', '#22d3ee');
    drawDeckLane(deckB, halfH, halfH, '#ec4899', '#f472b6');

    // Center Playhead needle across both lanes
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(centerX - 1, 0, 2, height);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(centerX - 6, 0, 12, 3);
    ctx.fillRect(centerX - 6, height - 3, 12, 3);

    ctx.restore();
  }, [deckA, deckB, zoomSeconds]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const deckId: DeckId = y < rect.height / 2 ? 'A' : 'B';
    const deck = deckId === 'A' ? deckA : deckB;
    if (!deck.track) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      deckId,
      startX: e.clientX,
      startTime: deck.currentTime,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pxPerSec = rect.width / zoomSeconds;
    const dx = e.clientX - dragRef.current.startX;
    // Dragging left moves track forward in time (like pushing tape)
    const nextTime = dragRef.current.startTime - dx / pxPerSec;
    onSeek(dragRef.current.deckId, nextTime);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      dragRef.current = null;
    }
  };

  return (
    <div className="relative w-full h-28 sm:h-32 dj-panel-inset rounded-lg overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full h-full block cursor-ew-resize touch-none"
        title="Drag left/right on Deck A (top) or Deck B (bottom) waveform to scrub"
      />
      <div className="absolute top-1.5 right-2 flex items-center gap-1 bg-slate-950/80 border border-white/10 rounded px-1.5 py-0.5">
        <button
          onClick={() => setZoomSeconds((z) => Math.max(4, z - 2))}
          className="p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
          title="Zoom In Waveform"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <span className="text-[10px] font-mono-tech text-slate-400 px-1">
          {zoomSeconds}s
        </span>
        <button
          onClick={() => setZoomSeconds((z) => Math.min(24, z + 2))}
          className="p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
          title="Zoom Out Waveform"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
