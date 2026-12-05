import React, { useEffect, useState } from 'react';
import { Delete, Dices, Eye, EyeOff, CornerDownLeft } from 'lucide-react';
import { generateRandomSecret, validateCode } from '@shared/engine';
import type { GameConfig } from '@shared/types';
import { sfx } from '../sound';
import type { Translation } from '../i18n';

interface NumericKeypadProps {
  config: GameConfig;
  value: string;
  onChange: (val: string) => void;
  onSubmit: (code: string) => void;
  submitLabel: string;
  disabled?: boolean;
  allowMaskToggle?: boolean;
  showRandomButton?: boolean;
  t: Translation;
  externalError?: string | null;
}

export const NumericKeypad: React.FC<NumericKeypadProps> = ({
  config,
  value,
  onChange,
  onSubmit,
  submitLabel,
  disabled = false,
  allowMaskToggle = false,
  showRandomButton = false,
  t,
  externalError = null,
}) => {
  const [masked, setMasked] = useState(false);
  const [shake, setShake] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const triggerShake = (msg: string) => {
    sfx.error();
    setLocalError(msg);
    setShake(true);
    setTimeout(() => setShake(false), 360);
  };

  const handleDigit = (d: number) => {
    if (disabled) return;
    setLocalError(null);
    if (d > config.digitMax) return;
    if (value.length >= config.codeLength) return;
    if (value.length === 0 && !config.allowLeadingZero && d === 0) {
      triggerShake(t.game.errors.leading_zero);
      return;
    }
    if (!config.allowRepeats && value.includes(String(d))) {
      triggerShake(t.game.errors.duplicate_digits);
      return;
    }
    sfx.tap();
    onChange(value + String(d));
  };

  const handleBackspace = () => {
    if (disabled || value.length === 0) return;
    setLocalError(null);
    sfx.erase();
    onChange(value.slice(0, -1));
  };

  const handleClear = () => {
    if (disabled || value.length === 0) return;
    setLocalError(null);
    sfx.erase();
    onChange('');
  };

  const handleTrySubmit = () => {
    if (disabled) return;
    const res = validateCode(value, config);
    if (!res.valid) {
      const key = res.reason as keyof typeof t.game.errors;
      triggerShake(t.game.errors[key] ?? t.game.errors.length);
      return;
    }
    setLocalError(null);
    onSubmit(value);
  };

  const handleRandom = () => {
    if (disabled) return;
    setLocalError(null);
    sfx.tap();
    onChange(generateRandomSecret(config));
  };

  // Physical keyboard support on PC
  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(Number(e.key));
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleTrySubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const isCompact = config.codeLength >= 7;
  const errorMessage = externalError ?? localError;
  const isReady = value.length === config.codeLength;

  return (
    <div className="space-y-3">
      {/* Digit Slots Display */}
      <div
        className={`flex items-center justify-center gap-1.5 sm:gap-2 ${
          shake ? 'animate-shake' : ''
        }`}
      >
        {Array.from({ length: config.codeLength }).map((_, i) => {
          const ch = value[i];
          const isCurrent = i === value.length;
          return (
            <div
              key={i}
              className={`font-mono-digits flex items-center justify-center rounded-xl border font-bold transition-all ${
                isCompact
                  ? 'w-7 h-10 text-base sm:w-10 sm:h-12 sm:text-xl'
                  : 'w-11 h-14 text-2xl sm:w-12 sm:h-14'
              } ${
                ch
                  ? 'bg-slate-800/90 border-emerald-400/60 text-white shadow-[0_0_15px_rgba(16,185,129,0.18)] animate-digit'
                  : isCurrent && !disabled
                  ? 'bg-slate-900/90 border-sky-400/70 text-slate-500 ring-2 ring-sky-400/20'
                  : 'bg-slate-900/60 border-slate-700/70 text-slate-600'
              }`}
            >
              {ch ? (masked ? '•' : ch) : ''}
            </div>
          );
        })}

        {allowMaskToggle && (
          <button
            type="button"
            onClick={() => setMasked((m) => !m)}
            className="ml-1 p-2 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 transition"
            title={masked ? 'Show' : 'Hide'}
          >
            {masked ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Error line */}
      <div className="min-h-5 text-center">
        {errorMessage && (
          <span className="text-xs font-medium text-rose-400">{errorMessage}</span>
        )}
      </div>

      {/* Tactile Keypad */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2 max-w-md mx-auto">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => {
          const outOfRange = d > config.digitMax;
          const used = !config.allowRepeats && value.includes(String(d));
          const blockedZero = value.length === 0 && !config.allowLeadingZero && d === 0;
          const btnDisabled = disabled || outOfRange || used || blockedZero;

          return (
            <button
              key={d}
              type="button"
              disabled={btnDisabled}
              onClick={() => handleDigit(d)}
              className={`font-mono-digits h-12 sm:h-13 rounded-xl text-lg sm:text-xl font-bold border transition active:scale-95 ${
                outOfRange
                  ? 'bg-slate-950/40 border-slate-800/40 text-slate-700 cursor-not-allowed'
                  : used || blockedZero
                  ? 'bg-slate-900/40 border-slate-800/60 text-slate-600 cursor-not-allowed opacity-50'
                  : 'bg-slate-800/80 border-slate-700/80 text-slate-100 hover:bg-slate-700/80 hover:border-emerald-500/40 shadow-sm'
              }`}
            >
              {d}
            </button>
          );
        })}
      </div>

      {/* Action Row */}
      <div className="flex items-center gap-2 max-w-md mx-auto">
        <button
          type="button"
          disabled={disabled || value.length === 0}
          onClick={handleBackspace}
          className="flex-1 h-11 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-200 hover:bg-slate-700/80 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 text-sm font-medium transition active:scale-95"
        >
          <Delete className="w-4 h-4" />
          <span className="hidden sm:inline">⌫</span>
        </button>

        {showRandomButton ? (
          <button
            type="button"
            disabled={disabled}
            onClick={handleRandom}
            className="flex-1 h-11 rounded-xl bg-slate-800/80 border border-slate-700 text-sky-300 hover:bg-slate-700/80 disabled:opacity-40 flex items-center justify-center gap-1.5 text-sm font-medium transition active:scale-95"
          >
            <Dices className="w-4 h-4" />
            <span>{t.game.random}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled || value.length === 0}
            onClick={handleClear}
            className="flex-1 h-11 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 hover:bg-slate-700/80 disabled:opacity-40 text-sm font-medium transition active:scale-95"
          >
            {t.game.clear}
          </button>
        )}

        <button
          type="button"
          disabled={disabled || !isReady}
          onClick={handleTrySubmit}
          className={`flex-[2] h-11 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition active:scale-95 ${
            isReady && !disabled
              ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 shadow-lg shadow-emerald-500/25 hover:brightness-110'
              : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
          }`}
        >
          <span>{submitLabel}</span>
          <CornerDownLeft className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
