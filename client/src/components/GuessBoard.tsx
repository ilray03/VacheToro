import React from 'react';
import { ToroIcon, VacheIcon } from './Icons';
import type { Translation } from '../i18n';

export interface SimpleGuessRow {
  id: string;
  guess: string;
  toros: number;
  vaches: number;
  isWin: boolean;
  turnNumber: number;
  actorName?: string;
  targetName?: string;
}

interface GuessBoardProps {
  guesses: SimpleGuessRow[];
  emptyText: string;
  t: Translation;
  showActors?: boolean;
  maxHeightClass?: string;
}

export const GuessBoard: React.FC<GuessBoardProps> = ({
  guesses,
  emptyText,
  t,
  showActors = false,
  maxHeightClass = 'max-h-72 sm:max-h-88',
}) => {
  if (guesses.length === 0) {
    return (
      <div className="rounded-2xl bg-slate-900/50 border border-slate-800/80 p-6 text-center text-sm text-slate-400">
        {emptyText}
      </div>
    );
  }

  // Show newest first so player immediately sees latest feedback on mobile without scrolling
  const reversed = [...guesses].reverse();

  return (
    <div className={`space-y-2 overflow-y-auto pr-1 ${maxHeightClass}`}>
      {reversed.map((g) => (
        <div
          key={g.id}
          className={`animate-pop-in flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition ${
            g.isWin
              ? 'bg-emerald-500/15 border-emerald-400/60 shadow-[0_0_20px_rgba(16,185,129,0.18)]'
              : 'bg-slate-900/80 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono-digits text-xs text-slate-500 w-5 text-right shrink-0">
              #{g.turnNumber}
            </span>
            <div className="flex items-center gap-1 flex-wrap">
              {g.guess.split('').map((ch, idx) => (
                <span
                  key={idx}
                  className={`font-mono-digits inline-flex items-center justify-center rounded-lg font-bold border ${
                    g.guess.length >= 8
                      ? 'w-6 h-7 text-xs'
                      : 'w-7 h-8 text-sm sm:w-8 sm:h-9 sm:text-base'
                  } ${
                    g.isWin
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-slate-800 border-slate-700 text-slate-100'
                  }`}
                >
                  {ch}
                </span>
              ))}
            </div>
            {showActors && g.actorName && (
              <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
                {g.actorName}
                {g.targetName ? ` → ${g.targetName}` : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold font-mono-digits border ${
                g.toros > 0
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                  : 'bg-slate-800/70 border-slate-700/60 text-slate-500'
              }`}
              title={t.toroExplain}
            >
              <ToroIcon className="w-3.5 h-3.5" />
              {g.toros}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold font-mono-digits border ${
                g.vaches > 0
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                  : 'bg-slate-800/70 border-slate-700/60 text-slate-500'
              }`}
              title={t.vacheExplain}
            >
              <VacheIcon className="w-3.5 h-3.5" />
              {g.vaches}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
};
