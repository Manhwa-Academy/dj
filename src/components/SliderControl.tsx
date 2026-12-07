import React, { useRef } from 'react';

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  defaultValue?: number;
  color?: string;
  bipolar?: boolean;
  compact?: boolean;
  formatValue?: (val: number) => string;
  onChange: (val: number) => void;
}

export const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  defaultValue = 0,
  color = '#38bdf8',
  bipolar = false,
  compact = false,
  formatValue,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const clampAndSnap = (clientX: number) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    let next = min + ratio * (max - min);
    // Soft center snap for bipolar controls
    if (bipolar && Math.abs(next - defaultValue) < (max - min) * 0.03) {
      next = defaultValue;
    }
    onChange(next);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    clampAndSnap(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    clampAndSnap(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = (max - min) * 0.04 * (e.deltaY < 0 ? 1 : -1);
    onChange(Math.max(min, Math.min(max, value + step)));
  };

  const norm = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const zeroNorm = Math.max(0, Math.min(1, (defaultValue - min) / (max - min)));

  const fillLeft = bipolar ? Math.min(norm, zeroNorm) * 100 : 0;
  const fillWidth = bipolar ? Math.abs(norm - zeroNorm) * 100 : norm * 100;

  const displayVal = formatValue
    ? formatValue(value)
    : bipolar
      ? `${value > 0 ? '+' : ''}${Math.round(value * 10) / 10}`
      : `${Math.round(norm * 100)}%`;

  return (
    <div className="flex flex-col gap-1 w-full group select-none">
      <div className="flex items-center justify-between gap-1 px-0.5 leading-none">
        <span
          className={`${
            compact ? 'text-[8px]' : 'text-[9px]'
          } font-bold tracking-wider uppercase text-slate-400 group-hover:text-slate-200`}
        >
          {label}
        </span>
        <span
          className={`${
            compact ? 'text-[8px]' : 'text-[9px]'
          } font-mono-tech font-semibold text-slate-300`}
        >
          {displayVal}
        </span>
      </div>

      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => onChange(defaultValue)}
        onWheel={handleWheel}
        className={`relative w-full ${
          compact ? 'h-4' : 'h-5'
        } flex items-center cursor-ew-resize touch-none`}
        title={`${label}: ${displayVal} (Kéo ngang hoặc Double-click để reset)`}
      >
        {/* Recessed Track */}
        <div className="w-full h-2 rounded-full bg-[#05070c] border border-white/10 relative overflow-hidden shadow-inner">
          {/* Center tick mark for bipolar */}
          {bipolar && (
            <div
              className="absolute top-0 bottom-0 w-[1.5px] bg-white/35 z-10"
              style={{ left: `${zeroNorm * 100}%` }}
            />
          )}
          {/* Active LED Bar */}
          <div
            className="absolute top-0 bottom-0 rounded-full transition-[left,width] duration-75"
            style={{
              left: `${fillLeft}%`,
              width: `${fillWidth}%`,
              backgroundColor: color,
              boxShadow: `0 0 8px ${color}99`,
            }}
          />
        </div>

        {/* Tactile Slider Thumb */}
        <div
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3.5 rounded-[3px] bg-slate-200 border border-slate-900 shadow-md pointer-events-none transition-[left] duration-75"
          style={{
            left: `${norm * 100}%`,
            boxShadow: `0 1px 4px rgba(0,0,0,0.85), 0 0 6px ${color}80`,
          }}
        />
      </div>
    </div>
  );
};
