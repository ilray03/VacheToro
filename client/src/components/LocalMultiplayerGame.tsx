import React, { useState } from 'react';
import { Bot, Eye, Plus, RotateCcw, Shield, Target, Trash2, Trophy, Users } from 'lucide-react';
import { computeAiGuess, type AiHistoryEntry } from '@shared/ai';
import { evaluateGuess, generateRandomSecret } from '@shared/engine';
import { DEFAULT_CONFIG } from '@shared/presets';
import type { AiDifficulty, GameConfig, GuessEntry, MultiplayerStyle } from '@shared/types';
import type { Translation } from '../i18n';
import { sfx } from '../sound';
import { GuessBoard } from './GuessBoard';
import { NumericKeypad } from './NumericKeypad';
import { RuleConfigurator } from './RuleConfigurator';
import { Scratchpad } from './Scratchpad';

interface LocalPlayer {
  id: string;
  name: string;
  isBot: boolean;
  botDifficulty?: AiDifficulty;
  secret: string;
  eliminated: boolean;
  attemptsUsed: number;
  targetId: string | null;
}

interface LocalMultiplayerGameProps {
  t: Translation;
}

type Stage = 'config' | 'privacy_secret' | 'enter_secret' | 'privacy_turn' | 'turn' | 'finished';

export const LocalMultiplayerGame: React.FC<LocalMultiplayerGameProps> = ({ t }) => {
  const [stage, setStage] = useState<Stage>('config');
  const [config, setConfig] = useState<GameConfig>({ ...DEFAULT_CONFIG });
  const [style, setStyle] = useState<MultiplayerStyle>('ring');
  const [players, setPlayers] = useState<LocalPlayer[]>([
    { id: 'lp1', name: 'Player 1', isBot: false, secret: '', eliminated: false, attemptsUsed: 0, targetId: null },
    { id: 'lp2', name: 'Player 2', isBot: false, secret: '', eliminated: false, attemptsUsed: 0, targetId: null },
  ]);

  const [setupIdx, setSetupIdx] = useState(0);
  const [turnIdx, setTurnIdx] = useState(0);
  const [sharedSecret, setSharedSecret] = useState('');
  const [guesses, setGuesses] = useState<GuessEntry[]>([]);
  const [inputCode, setInputCode] = useState('');
  const [selectedFfaTarget, setSelectedFfaTarget] = useState<string>('');
  const [winnerIds, setWinnerIds] = useState<string[]>([]);

  const addHuman = () => {
    if (players.length >= 8) return;
    const n = players.length + 1;
    setPlayers([
      ...players,
      { id: `lp_${Date.now()}_${n}`, name: `Player ${n}`, isBot: false, secret: '', eliminated: false, attemptsUsed: 0, targetId: null },
    ]);
  };

  const addBot = (difficulty: AiDifficulty) => {
    if (players.length >= 8) return;
    const n = players.filter((p) => p.isBot).length + 1;
    setPlayers([
      ...players,
      {
        id: `lb_${Date.now()}_${n}`,
        name: `Bot ${difficulty.toUpperCase()} #${n}`,
        isBot: true,
        botDifficulty: difficulty,
        secret: '',
        eliminated: false,
        attemptsUsed: 0,
        targetId: null,
      },
    ]);
  };

  const removePlayer = (id: string) => {
    if (players.length <= 2) return;
    setPlayers(players.filter((p) => p.id !== id));
  };

  const updateName = (id: string, name: string) => {
    setPlayers(players.map((p) => (p.id === id ? { ...p, name } : p)));
  };

  const startMatch = () => {
    const initialized = players.map((p, idx) => ({
      ...p,
      secret: p.isBot ? generateRandomSecret(config) : '',
      eliminated: false,
      attemptsUsed: 0,
      targetId:
        style === 'race'
          ? '__shared__'
          : style === 'ring'
          ? players[(idx + 1) % players.length].id
          : null,
    }));
    setPlayers(initialized);
    setGuesses([]);
    setWinnerIds([]);
    setInputCode('');

    if (style === 'race') {
      setSharedSecret(generateRandomSecret(config));
      setTurnIdx(0);
      if (initialized[0].isBot) {
        beginPlayingAt(initialized, 0, []);
      } else {
        // If multiple humans in race mode, no secret to hide, go straight to turn!
        setStage('turn');
      }
      return;
    }

    const firstHuman = initialized.findIndex((p) => !p.isBot);
    if (firstHuman === -1) {
      beginPlayingAt(initialized, 0, []);
    } else {
      setSetupIdx(firstHuman);
      setStage('privacy_secret');
    }
  };

  const handleSecretSubmit = (code: string) => {
    const updated = players.map((p, i) => (i === setupIdx ? { ...p, secret: code } : p));
    setPlayers(updated);
    setInputCode('');

    const nextHuman = updated.findIndex((p, i) => i > setupIdx && !p.isBot);
    if (nextHuman !== -1) {
      setSetupIdx(nextHuman);
      setStage('privacy_secret');
    } else {
      beginPlayingAt(updated, 0, []);
    }
  };

  const beginPlayingAt = (
    currentPlayers: LocalPlayer[],
    idx: number,
    currentGuesses: GuessEntry[]
  ) => {
    setTurnIdx(idx);
    const p = currentPlayers[idx];
    if (style === 'ffa') {
      const opps = currentPlayers.filter((o) => o.id !== p.id && !o.eliminated);
      if (opps.length > 0) setSelectedFfaTarget(opps[0].id);
    }
    if (p.isBot) {
      setStage('turn');
      setTimeout(() => runBotTurn(currentPlayers, idx, currentGuesses), 450);
    } else {
      const humanCount = currentPlayers.filter((x) => !x.isBot && !x.eliminated).length;
      setStage(humanCount > 1 && style !== 'race' ? 'privacy_turn' : 'turn');
    }
  };

  const advanceTurn = (nextPlayers: LocalPlayer[], nextGuesses: GuessEntry[]) => {
    for (let offset = 1; offset <= nextPlayers.length; offset++) {
      const candidateIdx = (turnIdx + offset) % nextPlayers.length;
      const cand = nextPlayers[candidateIdx];
      if (
        !cand.eliminated &&
        (config.maxAttempts === null || cand.attemptsUsed < config.maxAttempts)
      ) {
        beginPlayingAt(nextPlayers, candidateIdx, nextGuesses);
        return;
      }
    }
    setWinnerIds([]);
    setStage('finished');
  };

  const applyGuess = (
    activePlayers: LocalPlayer[],
    actorIdx: number,
    guess: string,
    targetId: string,
    currentGuesses: GuessEntry[]
  ) => {
    const actor = activePlayers[actorIdx];
    let targetSecret = sharedSecret;
    let targetName = 'Shared Secret';

    if (style !== 'race') {
      const targetObj = activePlayers.find((p) => p.id === targetId);
      if (!targetObj) return;
      targetSecret = targetObj.secret;
      targetName = targetObj.name;
    }

    const res = evaluateGuess(targetSecret, guess);
    const nextPlayers = activePlayers.map((p, i) =>
      i === actorIdx ? { ...p, attemptsUsed: p.attemptsUsed + 1 } : p
    );

    const entry: GuessEntry = {
      id: `lg_${Date.now()}_${currentGuesses.length}`,
      guess,
      toros: res.toros,
      vaches: res.vaches,
      isWin: res.isWin,
      playerId: actor.id,
      playerName: actor.name,
      targetId,
      targetName,
      turnNumber: actor.attemptsUsed + 1,
      timestamp: Date.now(),
    };
    const nextGuesses = [...currentGuesses, entry];
    setGuesses(nextGuesses);
    setInputCode('');

    if (!actor.isBot) {
      sfx.guessResult(res.toros, res.vaches, res.isWin);
    }

    if (res.isWin) {
      if (style === 'ring' || style === 'race') {
        setPlayers(nextPlayers);
        setWinnerIds([actor.id]);
        setStage('finished');
        sfx.win();
        return;
      } else {
        // FFA elimination
        const afterElim = nextPlayers.map((p) =>
          p.id === targetId ? { ...p, eliminated: true } : p
        );
        const survivors = afterElim.filter((p) => !p.eliminated);
        setPlayers(afterElim);
        if (survivors.length <= 1) {
          setWinnerIds(survivors.map((s) => s.id));
          setStage('finished');
          sfx.win();
          return;
        }
        advanceTurn(afterElim, nextGuesses);
        return;
      }
    }

    setPlayers(nextPlayers);
    advanceTurn(nextPlayers, nextGuesses);
  };

  const runBotTurn = (
    activePlayers: LocalPlayer[],
    botIdx: number,
    currentGuesses: GuessEntry[]
  ) => {
    const bot = activePlayers[botIdx];
    if (!bot || !bot.isBot || bot.eliminated) return;

    let targetId = '__shared__';
    if (style === 'ring') {
      targetId = bot.targetId ?? '';
    } else if (style === 'ffa') {
      const opps = activePlayers.filter((o) => o.id !== bot.id && !o.eliminated);
      if (opps.length === 0) return;
      targetId = opps[0].id;
    }

    const history: AiHistoryEntry[] = currentGuesses
      .filter((g) => g.playerId === bot.id && g.targetId === targetId)
      .map((g) => ({ guess: g.guess, toros: g.toros, vaches: g.vaches }));

    const guess = computeAiGuess(history, config, bot.botDifficulty ?? 'medium');
    applyGuess(activePlayers, botIdx, guess, targetId, currentGuesses);
  };

  const handleHumanGuess = (guess: string) => {
    const actor = players[turnIdx];
    const targetId =
      style === 'race'
        ? '__shared__'
        : style === 'ring'
        ? actor.targetId ?? ''
        : selectedFfaTarget;
    applyGuess(players, turnIdx, guess, targetId, guesses);
  };

  if (stage === 'config') {
    const styles: { id: MultiplayerStyle; label: string; desc: string }[] = [
      { id: 'ring', label: t.mp.ring, desc: t.mp.ringDesc },
      { id: 'race', label: t.mp.race, desc: t.mp.raceDesc },
      { id: 'ffa', label: t.mp.ffa, desc: t.mp.ffaDesc },
    ];

    return (
      <div className="max-w-3xl mx-auto space-y-6 animate-pop-in">
        <div className="rounded-3xl bg-slate-900/75 border border-slate-800 p-5 sm:p-6 space-y-6 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-400">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">{t.modes.localTitle}</h2>
              <p className="text-xs text-slate-400">{t.modes.localDesc}</p>
            </div>
          </div>

          {/* Style selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {styles.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStyle(s.id)}
                className={`text-left p-3 rounded-2xl border transition ${
                  style === s.id
                    ? 'bg-sky-500/15 border-sky-400/70 text-white'
                    : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="text-xs sm:text-sm font-bold">{s.label}</div>
                <div className="text-[11px] text-slate-400 mt-1">{s.desc}</div>
              </button>
            ))}
          </div>

          {/* Player Roster */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-200">
                {t.mp.lobbyPlayers} ({players.length}/8)
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={players.length >= 8}
                  onClick={addHuman}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 hover:border-emerald-400/50 flex items-center gap-1 disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" /> Player
                </button>
                <button
                  type="button"
                  disabled={players.length >= 8}
                  onClick={() => addBot('hard')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-medium text-amber-300 hover:border-amber-400/50 flex items-center gap-1 disabled:opacity-40"
                >
                  <Bot className="w-3.5 h-3.5" /> +Hard Bot
                </button>
                <button
                  type="button"
                  disabled={players.length >= 8}
                  onClick={() => addBot('elite')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-medium text-rose-300 hover:border-rose-400/50 flex items-center gap-1 disabled:opacity-40"
                >
                  <Bot className="w-3.5 h-3.5" /> +Elite Bot
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {players.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/70 border border-slate-800"
                >
                  <span className="font-mono-digits text-xs text-slate-500 w-5 text-center">
                    {idx + 1}
                  </span>
                  {p.isBot && <Bot className="w-4 h-4 text-amber-400 shrink-0" />}
                  <input
                    type="text"
                    value={p.name}
                    maxLength={20}
                    onChange={(e) => updateName(p.id, e.target.value)}
                    className="flex-1 bg-transparent text-sm text-white focus:outline-none min-w-0"
                  />
                  {players.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removePlayer(p.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <RuleConfigurator config={config} onChange={setConfig} t={t} />

          <button
            type="button"
            onClick={startMatch}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-500 text-slate-950 font-bold text-base hover:brightness-110 transition"
          >
            {t.mp.startMatch}
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'privacy_secret' || stage === 'privacy_turn') {
    const targetPlayer = stage === 'privacy_secret' ? players[setupIdx] : players[turnIdx];
    return (
      <div className="max-w-md mx-auto animate-pop-in">
        <div className="rounded-3xl bg-slate-900/90 border border-slate-700 p-6 sm:p-8 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
            <Shield className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <div className="text-xs uppercase tracking-widest text-slate-400">
              {t.game.passDeviceTo}
            </div>
            <h2 className="text-2xl font-bold text-white">{targetPlayer?.name}</h2>
            <p className="text-xs text-amber-300/90 pt-1">{t.game.privacyNote}</p>
          </div>
          <button
            type="button"
            onClick={() => setStage(stage === 'privacy_secret' ? 'enter_secret' : 'turn')}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-bold flex items-center justify-center gap-2 hover:brightness-110 transition"
          >
            <Eye className="w-4 h-4" />
            <span>{t.game.tapToReveal}</span>
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'enter_secret') {
    const actor = players[setupIdx];
    return (
      <div className="max-w-lg mx-auto animate-pop-in">
        <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-5 sm:p-6 space-y-5">
          <div className="text-center">
            <div className="text-xs uppercase tracking-wider text-emerald-400 font-bold">
              {actor.name}
            </div>
            <h2 className="text-xl font-bold text-white mt-1">{t.game.enterSecret}</h2>
          </div>
          <NumericKeypad
            config={config}
            value={inputCode}
            onChange={setInputCode}
            onSubmit={handleSecretSubmit}
            submitLabel={t.game.confirmSecret}
            showRandomButton
            allowMaskToggle
            t={t}
          />
        </div>
      </div>
    );
  }

  const currentPlayer = players[turnIdx];
  const currentTargetId =
    style === 'race'
      ? '__shared__'
      : style === 'ring'
      ? currentPlayer.targetId ?? ''
      : selectedFfaTarget;

  const visibleGuesses =
    style === 'race'
      ? guesses
      : guesses.filter((g) => g.playerId === currentPlayer.id);

  return (
    <div className="max-w-5xl mx-auto space-y-4 animate-pop-in">
      {stage === 'finished' ? (
        <div className="rounded-3xl bg-slate-900/85 border border-emerald-400/50 p-6 space-y-5 text-center">
          <Trophy className="w-12 h-12 text-amber-400 mx-auto" />
          <div>
            <h2 className="text-2xl font-bold text-white">{t.mp.matchOver}</h2>
            <p className="text-emerald-300 font-semibold mt-1">
              {winnerIds.length > 0
                ? `${players
                    .filter((p) => winnerIds.includes(p.id))
                    .map((p) => p.name)
                    .join(', ')} — ${t.mp.youWon}`
                : t.game.draw}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left max-w-xl mx-auto">
            {style === 'race' ? (
              <div className="col-span-full p-3 rounded-xl bg-slate-950 border border-slate-800 flex justify-between">
                <span className="text-slate-400 text-sm">Shared Secret</span>
                <span className="font-mono-digits font-bold text-emerald-300">{sharedSecret}</span>
              </div>
            ) : (
              players.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex justify-between items-center"
                >
                  <span className="text-sm text-slate-200">{p.name}</span>
                  <span className="font-mono-digits font-bold text-emerald-300">{p.secret}</span>
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => setStage('config')}
            className="px-6 py-3 rounded-xl bg-white text-slate-950 font-bold text-sm inline-flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            {t.game.playAgain}
          </button>
        </div>
      ) : (
        <>
          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs text-slate-400 uppercase tracking-wider">Turn</span>
              <div className="text-lg font-bold text-emerald-300">{currentPlayer.name}</div>
            </div>
            {style === 'ring' && (
              <div className="text-xs sm:text-sm text-slate-300">
                Target:{' '}
                <strong className="text-sky-300">
                  {players.find((p) => p.id === currentPlayer.targetId)?.name}
                </strong>
              </div>
            )}
            {style === 'ffa' && !currentPlayer.isBot && (
              <div className="flex items-center gap-2 flex-wrap">
                <Target className="w-4 h-4 text-rose-400" />
                {players
                  .filter((p) => p.id !== currentPlayer.id && !p.eliminated)
                  .map((opp) => (
                    <button
                      key={opp.id}
                      type="button"
                      onClick={() => setSelectedFfaTarget(opp.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                        selectedFfaTarget === opp.id
                          ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {opp.name}
                    </button>
                  ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-6 space-y-3 rounded-3xl bg-slate-900/75 border border-slate-800 p-4">
              {currentPlayer.isBot ? (
                <div className="py-12 text-center text-amber-300 font-semibold animate-pulse">
                  {currentPlayer.name} — {t.ai.thinking}
                </div>
              ) : (
                <>
                  <NumericKeypad
                    config={config}
                    value={inputCode}
                    onChange={setInputCode}
                    onSubmit={handleHumanGuess}
                    submitLabel={t.game.submit}
                    t={t}
                  />
                  <Scratchpad digitMax={config.digitMax} t={t} />
                </>
              )}
            </div>

            <div className="md:col-span-6 space-y-2">
              <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400 px-1">
                {style === 'race' ? 'All Guesses' : `${currentPlayer.name} — ${t.game.yourGuesses}`}
                {style === 'ffa' && currentTargetId ? '' : ''}
              </h3>
              <GuessBoard
                guesses={visibleGuesses.map((g) => ({
                  id: g.id,
                  guess: g.guess,
                  toros: g.toros,
                  vaches: g.vaches,
                  isWin: g.isWin,
                  turnNumber: g.turnNumber,
                  actorName: g.playerName,
                  targetName: style === 'ffa' ? g.targetName : undefined,
                }))}
                showActors
                emptyText={t.game.noGuessesYet}
                t={t}
                maxHeightClass="max-h-96"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
};
