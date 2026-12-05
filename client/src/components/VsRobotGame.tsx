import React, { useState } from 'react';
import { Bot, ShieldCheck, Trophy, RotateCcw, Eye, EyeOff } from 'lucide-react';
import { computeAiGuess, type AiHistoryEntry } from '@shared/ai';
import { evaluateGuess, generateRandomSecret } from '@shared/engine';
import { DEFAULT_CONFIG } from '@shared/presets';
import type { AiDifficulty, GameConfig } from '@shared/types';
import type { Translation } from '../i18n';
import { sfx } from '../sound';
import { GuessBoard, type SimpleGuessRow } from './GuessBoard';
import { NumericKeypad } from './NumericKeypad';
import { RuleConfigurator } from './RuleConfigurator';
import { Scratchpad } from './Scratchpad';

interface VsRobotGameProps {
  t: Translation;
}

type Stage = 'config' | 'secret' | 'playing' | 'finished';

const DIFFICULTIES: { id: AiDifficulty; color: string; badge: string }[] = [
  { id: 'easy', color: 'border-sky-500/40 bg-sky-500/10 text-sky-300', badge: '🌱' },
  { id: 'medium', color: 'border-amber-500/40 bg-amber-500/10 text-amber-300', badge: '⚡' },
  { id: 'hard', color: 'border-orange-500/40 bg-orange-500/10 text-orange-300', badge: '🔥' },
  { id: 'elite', color: 'border-rose-500/60 bg-rose-500/15 text-rose-300', badge: '👑' },
];

export const VsRobotGame: React.FC<VsRobotGameProps> = ({ t }) => {
  const [stage, setStage] = useState<Stage>('config');
  const [config, setConfig] = useState<GameConfig>({ ...DEFAULT_CONFIG });
  const [difficulty, setDifficulty] = useState<AiDifficulty>('hard');

  const [playerSecret, setPlayerSecret] = useState('');
  const [robotSecret, setRobotSecret] = useState('');
  const [showMySecret, setShowMySecret] = useState(false);

  const [inputCode, setInputCode] = useState('');
  const [playerGuesses, setPlayerGuesses] = useState<SimpleGuessRow[]>([]);
  const [robotGuesses, setRobotGuesses] = useState<SimpleGuessRow[]>([]);
  const [robotThinking, setRobotThinking] = useState(false);
  const [winner, setWinner] = useState<'player' | 'robot' | 'draw' | null>(null);
  const [mobileTab, setMobileTab] = useState<'you' | 'robot'>('you');

  const goToSecretSetup = () => {
    setInputCode('');
    setStage('secret');
  };

  const startMatch = (chosenSecret: string) => {
    setPlayerSecret(chosenSecret);
    setRobotSecret(generateRandomSecret(config));
    setPlayerGuesses([]);
    setRobotGuesses([]);
    setInputCode('');
    setWinner(null);
    setRobotThinking(false);
    setMobileTab('you');
    setStage('playing');
  };

  const handlePlayerGuess = (guess: string) => {
    if (stage !== 'playing' || robotThinking) return;

    const res = evaluateGuess(robotSecret, guess);
    const turnNum = playerGuesses.length + 1;
    const newRow: SimpleGuessRow = {
      id: `p_${turnNum}_${Date.now()}`,
      guess,
      toros: res.toros,
      vaches: res.vaches,
      isWin: res.isWin,
      turnNumber: turnNum,
    };

    const nextPlayerGuesses = [...playerGuesses, newRow];
    setPlayerGuesses(nextPlayerGuesses);
    setInputCode('');
    sfx.guessResult(res.toros, res.vaches, res.isWin);

    if (res.isWin) {
      setWinner('player');
      setStage('finished');
      return;
    }

    // Robot takes its turn (100% blind to playerSecret — only receives its own clue history!)
    setRobotThinking(true);
    setTimeout(() => {
      const historyForAi: AiHistoryEntry[] = robotGuesses.map((g) => ({
        guess: g.guess,
        toros: g.toros,
        vaches: g.vaches,
      }));
      const aiGuess = computeAiGuess(historyForAi, config, difficulty);
      const aiRes = evaluateGuess(playerSecret, aiGuess);
      const aiTurn = robotGuesses.length + 1;
      const aiRow: SimpleGuessRow = {
        id: `r_${aiTurn}_${Date.now()}`,
        guess: aiGuess,
        toros: aiRes.toros,
        vaches: aiRes.vaches,
        isWin: aiRes.isWin,
        turnNumber: aiTurn,
      };
      const nextRobotGuesses = [...robotGuesses, aiRow];
      setRobotGuesses(nextRobotGuesses);
      setRobotThinking(false);

      if (aiRes.isWin) {
        sfx.error();
        setWinner('robot');
        setStage('finished');
      } else if (
        config.maxAttempts !== null &&
        nextPlayerGuesses.length >= config.maxAttempts &&
        nextRobotGuesses.length >= config.maxAttempts
      ) {
        setWinner('draw');
        setStage('finished');
      }
    }, 340);
  };

  if (stage === 'config') {
    return (
      <div className="max-w-2xl mx-auto space-y-6 animate-pop-in">
        <div className="rounded-3xl bg-slate-900/75 border border-slate-800 p-5 sm:p-6 space-y-6 shadow-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
                <Bot className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">{t.modes.robotTitle}</h2>
                <p className="text-xs text-slate-400">{t.ai.honestBadge}</p>
              </div>
            </div>
          </div>

          {/* Difficulty Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {DIFFICULTIES.map((d) => {
              const selected = difficulty === d.id;
              const name = t.ai[d.id];
              const desc = t.ai[`${d.id}Desc` as keyof typeof t.ai];
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className={`text-left p-3.5 rounded-2xl border transition ${
                    selected
                      ? `${d.color} ring-2 ring-current/30`
                      : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="font-bold text-sm flex items-center gap-2">
                    <span>{d.badge}</span>
                    <span>{name}</span>
                  </div>
                  <div className="text-xs opacity-80 mt-1">{desc}</div>
                </button>
              );
            })}
          </div>

          <RuleConfigurator config={config} onChange={setConfig} t={t} />

          <button
            type="button"
            onClick={goToSecretSetup}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-bold text-base shadow-lg shadow-emerald-500/25 hover:brightness-110 transition active:scale-[0.99]"
          >
            {t.game.enterSecret}
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'secret') {
    return (
      <div className="max-w-lg mx-auto animate-pop-in">
        <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-5 sm:p-6 space-y-5 shadow-xl">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold text-white">{t.game.enterSecret}</h2>
            <p className="text-xs sm:text-sm text-slate-400">{t.game.secretHint}</p>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs mt-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t.ai.honestBadge}</span>
            </div>
          </div>

          <NumericKeypad
            config={config}
            value={inputCode}
            onChange={setInputCode}
            onSubmit={startMatch}
            submitLabel={t.game.confirmSecret}
            showRandomButton
            allowMaskToggle
            t={t}
          />

          <button
            type="button"
            onClick={() => setStage('config')}
            className="w-full py-2 text-xs text-slate-400 hover:text-slate-200 transition"
          >
            ← {t.rules.title}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-4 animate-pop-in">
      {/* Top Status Bar */}
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-emerald-300">
            vs {t.ai[difficulty]}
          </span>
          <span className="text-xs text-slate-400 font-mono-digits">
            {config.codeLength} {t.rules.digits} •{' '}
            {config.allowRepeats ? 'Repeats' : 'Unique'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">{t.game.yourSecret}:</span>
          <span className="font-mono-digits text-sm font-bold px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-sky-300">
            {showMySecret ? playerSecret : '•'.repeat(playerSecret.length)}
          </span>
          <button
            type="button"
            onClick={() => setShowMySecret((s) => !s)}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
          >
            {showMySecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Finished Banner */}
      {stage === 'finished' && (
        <div
          className={`rounded-2xl p-4 sm:p-5 border flex flex-col sm:flex-row items-center justify-between gap-4 animate-pop-in ${
            winner === 'player'
              ? 'bg-emerald-500/15 border-emerald-400/60'
              : winner === 'robot'
              ? 'bg-rose-500/15 border-rose-400/50'
              : 'bg-amber-500/15 border-amber-400/50'
          }`}
        >
          <div className="flex items-center gap-3 text-center sm:text-left">
            <Trophy
              className={`w-8 h-8 shrink-0 ${
                winner === 'player'
                  ? 'text-emerald-400'
                  : winner === 'robot'
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            />
            <div>
              <div className="text-lg font-bold text-white">
                {winner === 'player'
                  ? t.game.youWin
                  : winner === 'robot'
                  ? t.game.robotWins
                  : t.game.draw}
              </div>
              <div className="text-xs sm:text-sm text-slate-300 mt-0.5">
                Robot {t.game.secretWas}:{' '}
                <span className="font-mono-digits font-bold text-emerald-300">
                  {robotSecret}
                </span>{' '}
                • {t.game.attempts}: {playerGuesses.length}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setStage('config')}
            className="px-5 py-2.5 rounded-xl bg-white text-slate-950 font-bold text-sm flex items-center gap-2 hover:bg-slate-200 transition shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            {t.game.playAgain}
          </button>
        </div>
      )}

      {/* Mobile Board Toggle */}
      <div className="grid grid-cols-2 gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab('you')}
          className={`py-2 rounded-xl text-xs font-bold border transition ${
            mobileTab === 'you'
              ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
              : 'bg-slate-900/70 border-slate-800 text-slate-400'
          }`}
        >
          {t.game.yourGuesses} ({playerGuesses.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('robot')}
          className={`py-2 rounded-xl text-xs font-bold border transition ${
            mobileTab === 'robot'
              ? 'bg-sky-500/15 border-sky-400/60 text-sky-300'
              : 'bg-slate-900/70 border-slate-800 text-slate-400'
          }`}
        >
          {t.game.robotGuesses} ({robotGuesses.length})
        </button>
      </div>

      {/* Main Arena */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Player Guesses */}
        <div
          className={`lg:col-span-4 space-y-2 ${
            mobileTab === 'you' ? 'block' : 'hidden lg:block'
          }`}
        >
          <h3 className="text-xs uppercase tracking-wider font-bold text-emerald-400 px-1">
            {t.game.yourGuesses}
          </h3>
          <GuessBoard guesses={playerGuesses} emptyText={t.game.noGuessesYet} t={t} />
        </div>

        {/* Center: Keypad & Scratchpad */}
        <div className="lg:col-span-4 space-y-3 rounded-3xl bg-slate-900/75 border border-slate-800 p-4">
          {robotThinking && (
            <div className="text-center text-xs font-medium text-amber-300 animate-pulse">
              {t.ai.thinking}
            </div>
          )}
          <NumericKeypad
            config={config}
            value={inputCode}
            onChange={setInputCode}
            onSubmit={handlePlayerGuess}
            submitLabel={t.game.submit}
            disabled={stage !== 'playing' || robotThinking}
            t={t}
          />
          <Scratchpad digitMax={config.digitMax} t={t} />
        </div>

        {/* Right: Robot Guesses */}
        <div
          className={`lg:col-span-4 space-y-2 ${
            mobileTab === 'robot' ? 'block' : 'hidden lg:block'
          }`}
        >
          <h3 className="text-xs uppercase tracking-wider font-bold text-sky-400 px-1">
            {t.game.robotGuesses}
          </h3>
          <GuessBoard guesses={robotGuesses} emptyText="—" t={t} />
        </div>
      </div>
    </div>
  );
};
