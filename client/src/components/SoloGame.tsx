import React, { useEffect, useState } from 'react';
import { Play, RotateCcw, Timer, Trophy } from 'lucide-react';
import { evaluateGuess, generateRandomSecret } from '@shared/engine';
import { DEFAULT_CONFIG } from '@shared/presets';
import type { GameConfig } from '@shared/types';
import type { Translation } from '../i18n';
import { sfx } from '../sound';
import { GuessBoard, type SimpleGuessRow } from './GuessBoard';
import { NumericKeypad } from './NumericKeypad';
import { RuleConfigurator } from './RuleConfigurator';
import { Scratchpad } from './Scratchpad';

interface SoloGameProps {
  t: Translation;
}

export const SoloGame: React.FC<SoloGameProps> = ({ t }) => {
  const [stage, setStage] = useState<'config' | 'playing' | 'finished'>('config');
  const [config, setConfig] = useState<GameConfig>({ ...DEFAULT_CONFIG });
  const [secret, setSecret] = useState('');
  const [inputCode, setInputCode] = useState('');
  const [guesses, setGuesses] = useState<SimpleGuessRow[]>([]);
  const [won, setWon] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (stage !== 'playing') return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [stage]);

  const start = () => {
    setSecret(generateRandomSecret(config));
    setGuesses([]);
    setInputCode('');
    setWon(false);
    setElapsedSec(0);
    setStage('playing');
  };

  const handleGuess = (guess: string) => {
    if (stage !== 'playing') return;
    const res = evaluateGuess(secret, guess);
    const turn = guesses.length + 1;
    const row: SimpleGuessRow = {
      id: `s_${turn}_${Date.now()}`,
      guess,
      toros: res.toros,
      vaches: res.vaches,
      isWin: res.isWin,
      turnNumber: turn,
    };
    const next = [...guesses, row];
    setGuesses(next);
    setInputCode('');
    sfx.guessResult(res.toros, res.vaches, res.isWin);

    if (res.isWin) {
      setWon(true);
      setStage('finished');
    } else if (config.maxAttempts !== null && next.length >= config.maxAttempts) {
      setWon(false);
      setStage('finished');
    }
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  if (stage === 'config') {
    return (
      <div className="max-w-2xl mx-auto animate-pop-in">
        <div className="rounded-3xl bg-slate-900/75 border border-slate-800 p-5 sm:p-6 space-y-6 shadow-xl">
          <div>
            <h2 className="text-xl font-bold text-white">{t.modes.soloTitle}</h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">{t.modes.soloDesc}</p>
          </div>
          <RuleConfigurator config={config} onChange={setConfig} t={t} />
          <button
            type="button"
            onClick={start}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-sky-400 to-emerald-400 text-slate-950 font-bold text-base flex items-center justify-center gap-2 hover:brightness-110 transition"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{t.mp.startMatch}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4 animate-pop-in">
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3 text-xs sm:text-sm">
          <span className="font-mono-digits font-bold text-emerald-300">
            {config.codeLength} {t.rules.digits}
          </span>
          <span className="text-slate-400">
            {t.game.attempts}: <strong className="text-white">{guesses.length}</strong>
            {config.maxAttempts ? ` / ${config.maxAttempts}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono-digits text-sm text-sky-300">
          <Timer className="w-4 h-4" />
          <span>{formatTime(elapsedSec)}</span>
        </div>
      </div>

      {stage === 'finished' && (
        <div
          className={`rounded-2xl p-4 border flex flex-col sm:flex-row items-center justify-between gap-3 ${
            won ? 'bg-emerald-500/15 border-emerald-400/60' : 'bg-rose-500/15 border-rose-400/50'
          }`}
        >
          <div className="flex items-center gap-3">
            <Trophy className={`w-7 h-7 ${won ? 'text-emerald-400' : 'text-rose-400'}`} />
            <div>
              <div className="font-bold text-white">
                {won ? t.game.youWin : t.game.draw}
              </div>
              <div className="text-xs text-slate-300">
                {t.game.secretWas}:{' '}
                <span className="font-mono-digits font-bold text-emerald-300">{secret}</span> •{' '}
                {guesses.length} {t.game.attempts} • {formatTime(elapsedSec)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStage('config')}
            className="px-4 py-2 rounded-xl bg-white text-slate-950 font-bold text-sm flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            {t.game.playAgain}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        <div className="md:col-span-6 space-y-3 rounded-3xl bg-slate-900/75 border border-slate-800 p-4">
          <NumericKeypad
            config={config}
            value={inputCode}
            onChange={setInputCode}
            onSubmit={handleGuess}
            submitLabel={t.game.submit}
            disabled={stage !== 'playing'}
            t={t}
          />
          <Scratchpad digitMax={config.digitMax} t={t} />
        </div>
        <div className="md:col-span-6 space-y-2">
          <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400 px-1">
            {t.game.yourGuesses}
          </h3>
          <GuessBoard guesses={guesses} emptyText={t.game.noGuessesYet} t={t} maxHeightClass="max-h-96" />
        </div>
      </div>
    </div>
  );
};
