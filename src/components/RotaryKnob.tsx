import React, { useRef } from 'react';

interface RotaryKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  defaultValue?: number;
  size?: number;
  color?: string;
  bipolar?: boolean;
  unit?: string;
  formatValue?: (val: number) => string;
  onChange: (val: number) => void;
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  min,
  max,
  defaultValue = 0,
  size = 44,
  color = '#38bdf8',
  bipolar = false,
  formatValue,
  onChange,
}) => {
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);

  const norm = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const startAngle = -135;
  const endAngle = 135;
  const currentAngle = startAngle + norm * (endAngle - startAngle);

  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.39;

  const polarToCartesian = (angleDeg: number, r: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const describeArc = (a1: number, a2: number, r: number) => {
    const start = polarToCartesian(a2, r);
    const end = polarToCartesian(a1, r);
    const largeArc = Math.abs(a2 - a1) <= 180 ? '0' : '1';
    const sweep = a2 >= a1 ? '0' : '1';
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} ${sweep} ${end.x} ${end.y}`;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startVal: value };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    const sensitivity = e.shiftKey ? 340 : 140;
    const delta = (dy / sensitivity) * (max - min);
    let next = Math.max(min, Math.min(max, dragRef.current.startVal + delta));
    // Soft center detent for bipolar knobs
    if (bipolar && Math.abs(next - defaultValue) < (max - min) * 0.025) {
      next = defaultValue;
    }
    onChange(next);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (dragRef.current) {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      dragRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const step = (max - min) * 0.04 * (e.deltaY < 0 ? 1 : -1);
    onChange(Math.max(min, Math.min(max, value + step)));
  };

  const activeStart = bipolar ? 0 : startAngle;
  const activeArc =
    Math.abs(currentAngle - activeStart) > 1
      ? describeArc(
          Math.min(activeStart, currentAngle),
          Math.max(activeStart, currentAngle),
          radius + 3
        )
      : '';

  const pointerPos = polarToCartesian(currentAngle, radius * 0.68);
  const displayVal = formatValue
    ? formatValue(value)
    : bipolar
      ? `${value > 0 ? '+' : ''}${Math.round(value * 10) / 10}`
      : `${Math.round(norm * 100)}%`;

  return (
    <div className="flex flex-col items-center gap-0.5 group">
      <div
        className="relative cursor-ns-resize touch-none flex items-center justify-center"
        style={{ width: size, height: size }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => onChange(defaultValue)}
        onWheel={handleWheel}
        title={`${label}: ${displayVal} (Double-click to reset)`}
      >
        <svg width={size} height={size} className="overflow-visible">
          {/* Background track arc */}
          <path
            d={describeArc(startAngle, endAngle, radius + 3)}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {/* Active LED arc */}
          {activeArc && (
            <path
              d={activeArc}
              fill="none"
              stroke={color}
              strokeWidth="2.5"
              strokeLinecap="round"
              style={{ filter: `drop-shadow(0 0 4px ${color})` }}
            />
          )}
          {/* Center tick dot for bipolar */}
          {bipolar && (
            <circle cx={cx} cy={cy - radius - 5.5} r="1.3" fill="rgba(255,255,255,0.5)" />
          )}
          {/* Metallic knob cap */}
          <circle
            cx={cx}
            cy={cy}
            r={radius - 1}
            fill="url(#knobGrad)"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
          />
          <defs>
            <radialGradient id="knobGrad" cx="35%" cy="30%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="65%" stopColor="#171d29" />
              <stop offset="100%" stopColor="#090c12" />
            </radialGradient>
          </defs>
          {/* Indicator line */}
          <line
            x1={cx}
            y1={cy}
            x2={pointerPos.x}
            y2={pointerPos.y}
            stroke={Math.abs(value - defaultValue) < 0.01 ? '#94a3b8' : color}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <span className="text-[9px] font-bold tracking-wider uppercase text-slate-400 group-hover:text-slate-200">
        {label}
      </span>
    </div>
  );
};
