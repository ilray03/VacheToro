import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { Translation } from '../i18n';

type MarkState = 0 | 1 | 2 | 3; // 0=neutral, 1=eliminated, 2=vache(maybe), 3=toro(confirmed)

interface ScratchpadProps {
  digitMax: number;
  t: Translation;
}

export const Scratchpad: React.FC<ScratchpadProps> = ({ digitMax, t }) => {
  const [marks, setMarks] = useState<Record<number, MarkState>>({});

  const cycle = (d: number) => {
    setMarks((prev) => {
      const cur = prev[d] ?? 0;
      const next = ((cur + 1) % 4) as MarkState;
      return { ...prev, [d]: next };
    });
  };

  const reset = () => setMarks({});

  const styleFor = (state: MarkState) => {
    switch (state) {
      case 1:
        return 'bg-rose-950/60 border-rose-500/40 text-rose-400/60 line-through';
      case 2:
        return 'bg-sky-500/20 border-sky-400/70 text-sky-300 shadow-[0_0_10px_rgba(56,189,248,0.2)]';
      case 3:
        return 'bg-emerald-500/25 border-emerald-400 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.25)]';
      default:
        return 'bg-slate-900/70 border-slate-700/70 text-slate-300 hover:border-slate-500';
    }
  };

  const badgeFor = (state: MarkState) => {
    if (state === 1) return '×';
    if (state === 2) return 'V';
    if (state === 3) return 'T';
    return '';
  };

  return (
    <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-2.5">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
          {t.game.scratchpad}
        </span>
        <button
          type="button"
          onClick={reset}
          className="text-slate-400 hover:text-slate-200 p-1 rounded transition"
          title="Reset notes"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: digitMax + 1 }).map((_, d) => {
          const st = marks[d] ?? 0;
          return (
            <button
              key={d}
              type="button"
              onClick={() => cycle(d)}
              className={`relative h-9 rounded-lg border font-mono-digits text-sm font-bold transition active:scale-95 ${styleFor(
                st
              )}`}
            >
              {d}
              {st !== 0 && (
                <span className="absolute -top-1 -right-1 text-[9px] leading-none px-1 py-0.5 rounded bg-slate-950 border border-current font-sans">
                  {badgeFor(st)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
