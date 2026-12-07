import React from 'react';

interface VuMeterProps {
  left: number;
  right: number;
  height?: number;
  segments?: number;
}

export const VuMeter: React.FC<VuMeterProps> = ({
  left,
  right,
  height = 110,
  segments = 14,
}) => {
  const renderBar = (level: number) => {
    const activeCount = Math.round(Math.max(0, Math.min(1, level)) * segments);
    return (
      <div
        className="flex flex-col-reverse justify-between w-1.5 bg-[#05070b] rounded-sm p-[1px] border border-white/5"
        style={{ height }}
      >
        {Array.from({ length: segments }).map((_, idx) => {
          const isLit = idx < activeCount;
          const ratio = idx / segments;
          let activeColor = 'bg-emerald-400 shadow-[0_0_5px_#34d399]';
          let dimColor = 'bg-emerald-950/50';
          if (ratio >= 0.85) {
            activeColor = 'bg-rose-500 shadow-[0_0_6px_#f43f5e]';
            dimColor = 'bg-rose-950/40';
          } else if (ratio >= 0.65) {
            activeColor = 'bg-amber-400 shadow-[0_0_5px_#fbbf24]';
            dimColor = 'bg-amber-950/40';
          }
          return (
            <div
              key={idx}
              className={`w-full rounded-[1px] transition-colors duration-75 ${
                isLit ? activeColor : dimColor
              }`}
              style={{ height: Math.max(2, Math.floor((height - segments * 2) / segments)) }}
            />
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex items-center gap-0.5">
      {renderBar(left)}
      {renderBar(right)}
    </div>
  );
};
