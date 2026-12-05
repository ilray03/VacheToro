import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Globe,
  LogOut,
  RotateCcw,
  Target,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  AiDifficulty,
  GameConfig,
  MultiplayerStyle,
  RoomStatePublic,
} from '@shared/types';
import type { Translation } from '../i18n';
import { P2PRoomClient, type RoomTransport } from '../p2pRoomClient';
import { SocketRoomClient } from '../socketRoomClient';
import { sfx } from '../sound';
import { GuessBoard } from './GuessBoard';
import { NumericKeypad } from './NumericKeypad';
import { RuleConfigurator } from './RuleConfigurator';
import { Scratchpad } from './Scratchpad';

interface OnlineMultiplayerGameProps {
  t: Translation;
  initialRoomCode?: string;
}

const SESSION_KEY = 'vachetoro_online_session';

export const OnlineMultiplayerGame: React.FC<OnlineMultiplayerGameProps> = ({
  t,
  initialRoomCode = '',
}) => {
  const transportRef = useRef<RoomTransport | null>(null);
  const [transportMode, setTransportMode] = useState<'socket' | 'p2p' | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [roomState, setRoomState] = useState<RoomStatePublic | null>(null);

  const [playerName, setPlayerName] = useState(() => {
    try {
      return localStorage.getItem('vachetoro_name') || '';
    } catch {
      return '';
    }
  });
  const [joinCode, setJoinCode] = useState(initialRoomCode.toUpperCase());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [inputCode, setInputCode] = useState('');
  const [ffaTargetId, setFfaTargetId] = useState<string>('');
  const [boardFilter, setBoardFilter] = useState<'mine' | 'all'>('mine');

  useEffect(() => {
    let disposed = false;

    const handleIncomingState = (state: RoomStatePublic) => {
      setRoomState((prev) => {
        if (prev && state.guesses.length > prev.guesses.length) {
          const last = state.guesses[state.guesses.length - 1];
          if (last.playerId === state.myPlayerId) {
            sfx.guessResult(last.toros, last.vaches, last.isWin);
          } else if (last.isWin && state.phase === 'finished') {
            sfx.win();
          }
        }
        return state;
      });
    };

    async function initTransport() {
      const configuredUrl = import.meta.env.VITE_SERVER_URL as string | undefined;
      let useSocket = Boolean(configuredUrl);

      if (!useSocket) {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 1100);
          const res = await fetch('/api/health', { signal: ctrl.signal });
          clearTimeout(timer);
          if (res.ok) {
            const data = (await res.json()) as { app?: string };
            if (data?.app === 'VacheToro') useSocket = true;
          }
        } catch {
          useSocket = false;
        }
      }

      if (disposed) return;

      if (useSocket) {
        setTransportMode('socket');
        const client = new SocketRoomClient(
          configuredUrl,
          handleIncomingState,
          setConnected,
          () => {
            try {
              const raw = sessionStorage.getItem(SESSION_KEY);
              if (raw) {
                const saved = JSON.parse(raw) as {
                  code: string;
                  token: string;
                  playerName: string;
                };
                if (saved.code && saved.token) {
                  void client
                    .joinRoom(saved.code, saved.playerName, saved.token)
                    .then((res) => {
                      if (!res.ok) sessionStorage.removeItem(SESSION_KEY);
                    });
                }
              }
            } catch {
              // ignore
            }
          }
        );
        transportRef.current = client;
      } else {
        setTransportMode('p2p');
        transportRef.current = new P2PRoomClient(handleIncomingState, setConnected);
      }
    }

    void initTransport();

    return () => {
      disposed = true;
      transportRef.current?.destroy();
      transportRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!roomState || roomState.style !== 'ffa') return;
    const opps = roomState.players.filter(
      (p) => p.id !== roomState.myPlayerId && !p.eliminated
    );
    if (opps.length > 0 && !opps.some((o) => o.id === ffaTargetId)) {
      setFfaTargetId(opps[0].id);
    }
  }, [roomState, ffaTargetId]);

  const saveName = (name: string) => {
    setPlayerName(name);
    try {
      localStorage.setItem('vachetoro_name', name);
    } catch {
      // ignore
    }
  };

  const translateErr = (err?: string) => {
    if (!err) return 'Error';
    const map = t.game.errors as Record<string, string>;
    return map[err] ?? err.replace(/_/g, ' ');
  };

  const handleCreate = async () => {
    const tr = transportRef.current;
    if (!tr || busy) return;
    setErrorMsg(null);
    setBusy(true);
    const name = playerName.trim() || 'Player 1';
    const res = await tr.createRoom(name);
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(translateErr(res.error));
      return;
    }
    if (res.code && res.token) {
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ code: res.code, token: res.token, playerName: name })
      );
    }
  };

  const handleJoin = async () => {
    const tr = transportRef.current;
    if (!tr || busy) return;
    setErrorMsg(null);
    const code = joinCode.trim().toUpperCase();
    if (!code) {
      setErrorMsg(t.game.errors.room_not_found);
      return;
    }
    setBusy(true);
    const name = playerName.trim() || 'Player';
    const res = await tr.joinRoom(code, name);
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(translateErr(res.error));
      return;
    }
    if (res.code && res.token) {
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ code: res.code, token: res.token, playerName: name })
      );
    }
  };

  const handleLeave = () => {
    transportRef.current?.leaveRoom();
    sessionStorage.removeItem(SESSION_KEY);
    setRoomState(null);
    setInputCode('');
  };

  const copyInvite = async () => {
    if (!roomState) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${roomState.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (!roomState) {
    return (
      <div className="max-w-lg mx-auto animate-pop-in">
        <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-5 sm:p-6 space-y-5 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
                <Globe className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">{t.modes.onlineTitle}</h2>
                <p className="text-xs text-slate-400">{t.modes.onlineDesc}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {transportMode && (
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-semibold">
                  {transportMode === 'p2p' ? 'P2P' : 'Server'}
                </span>
              )}
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  connected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400 animate-pulse'
                }`}
                title={connected ? 'Ready' : 'Initializing...'}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {t.mp.yourName}
            </label>
            <input
              type="text"
              value={playerName}
              maxLength={20}
              placeholder="e.g. ToroMaster"
              onChange={(e) => saveName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-emerald-400"
            />
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300 text-center">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={!connected || busy}
            onClick={() => void handleCreate()}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-bold text-base hover:brightness-110 transition disabled:opacity-50"
          >
            {busy ? '...' : t.mp.createRoom}
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-800" />
            <span className="px-3 text-[11px] uppercase tracking-wider text-slate-500">OR</span>
            <div className="flex-grow border-t border-slate-800" />
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={joinCode}
              maxLength={6}
              placeholder={t.mp.roomCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              className="flex-1 h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono-digits tracking-widest uppercase text-sm focus:outline-none focus:border-sky-400"
            />
            <button
              type="button"
              disabled={!connected || busy}
              onClick={() => void handleJoin()}
              className="px-5 h-11 rounded-xl bg-sky-500 text-slate-950 font-bold text-sm hover:brightness-110 transition disabled:opacity-50"
            >
              {t.mp.joinRoom}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const me = roomState.players.find((p) => p.id === roomState.myPlayerId);
  const isHost = me?.isHost ?? false;

  if (roomState.phase === 'lobby') {
    const styles: { id: MultiplayerStyle; label: string; desc: string }[] = [
      { id: 'ring', label: t.mp.ring, desc: t.mp.ringDesc },
      { id: 'race', label: t.mp.race, desc: t.mp.raceDesc },
      { id: 'ffa', label: t.mp.ffa, desc: t.mp.ffaDesc },
    ];

    return (
      <div className="max-w-4xl mx-auto space-y-5 animate-pop-in">
        <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="px-3.5 py-2 rounded-2xl bg-emerald-500/15 border border-emerald-400/40">
              <div className="text-[10px] uppercase tracking-widest text-emerald-300/80">
                {t.mp.roomCode}
              </div>
              <div className="font-mono-digits text-xl font-extrabold tracking-widest text-emerald-300">
                {roomState.code}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 hover:border-sky-400/50 flex items-center gap-1.5 transition"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? t.mp.copied : t.mp.copyInvite}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleLeave}
            className="px-3 py-2 rounded-xl bg-slate-800/80 border border-slate-700 text-xs font-medium text-rose-300 hover:bg-rose-500/15 flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.mp.leaveRoom}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 rounded-3xl bg-slate-900/80 border border-slate-800 p-5 space-y-4">
            <h3 className="font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-400" />
              {t.mp.lobbyPlayers} ({roomState.players.length}/8)
            </h3>

            <div className="space-y-2">
              {roomState.players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {p.isHost && <Crown className="w-4 h-4 text-amber-400 shrink-0" />}
                    {p.isBot && <Bot className="w-4 h-4 text-sky-400 shrink-0" />}
                    <span className="text-sm font-medium text-white truncate">
                      {p.name}
                      {p.id === roomState.myPlayerId ? ' (You)' : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        p.connected ? 'bg-emerald-400' : 'bg-slate-600'
                      }`}
                    />
                    {isHost && p.id !== roomState.myPlayerId && (
                      <button
                        type="button"
                        onClick={() => void transportRef.current?.removePlayer(p.id)}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {isHost && roomState.players.length < 8 && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="text-xs font-semibold text-slate-400">{t.mp.addBot}</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['easy', 'medium', 'hard', 'elite'] as AiDifficulty[]).map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => void transportRef.current?.addBot(diff)}
                      className="py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 hover:border-emerald-400/60 capitalize"
                    >
                      +{diff}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-3xl bg-slate-900/80 border border-slate-800 p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {styles.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => void transportRef.current?.updateSettings({ style: s.id })}
                  className={`text-left p-2.5 rounded-xl border transition ${
                    roomState.style === s.id
                      ? 'bg-sky-500/15 border-sky-400/70 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300'
                  } ${!isHost ? 'opacity-75 cursor-not-allowed' : 'hover:border-slate-600'}`}
                >
                  <div className="text-xs font-bold">{s.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{s.desc}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!isHost}
                onClick={() => void transportRef.current?.updateSettings({ simultaneous: false })}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition ${
                  !roomState.simultaneous
                    ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-300'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400'
                }`}
              >
                {t.mp.turnBased}
              </button>
              <button
                type="button"
                disabled={!isHost}
                onClick={() => void transportRef.current?.updateSettings({ simultaneous: true })}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition ${
                  roomState.simultaneous
                    ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-300'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400'
                }`}
              >
                {t.mp.simultaneous}
              </button>
            </div>

            <RuleConfigurator
              config={roomState.config}
              disabled={!isHost}
              onChange={(next: GameConfig) =>
                void transportRef.current?.updateSettings({ config: next })
              }
              t={t}
            />

            {errorMsg && <div className="text-xs text-rose-400 text-center">{errorMsg}</div>}

            {isHost ? (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  void transportRef.current?.startGame().then((res) => {
                    if (!res.ok) {
                      setErrorMsg(
                        res.error === 'need_more_players'
                          ? t.mp.needMorePlayers
                          : translateErr(res.error)
                      );
                    }
                  });
                }}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-bold text-base hover:brightness-110 transition"
              >
                {t.mp.startMatch}
              </button>
            ) : (
              <div className="text-center text-xs text-slate-400 py-2">
                Waiting for host to start the match...
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (roomState.phase === 'setup_secrets') {
    return (
      <div className="max-w-lg mx-auto animate-pop-in space-y-4">
        <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-5 sm:p-6 space-y-5">
          {!roomState.mySecretSet ? (
            <>
              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold text-white">{t.mp.chooseSecret}</h2>
                <p className="text-xs text-slate-400">{t.game.secretHint}</p>
              </div>
              <NumericKeypad
                config={roomState.config}
                value={inputCode}
                onChange={setInputCode}
                onSubmit={(secret) => {
                  void transportRef.current?.setSecret(secret).then((res) => {
                    if (res.ok) setInputCode('');
                    else setErrorMsg(translateErr(res.error));
                  });
                }}
                submitLabel={t.game.confirmSecret}
                showRandomButton
                allowMaskToggle
                externalError={errorMsg}
                t={t}
              />
            </>
          ) : (
            <div className="text-center py-6 space-y-4">
              <div className="font-mono-digits text-2xl font-bold text-emerald-300 tracking-widest">
                {roomState.mySecretPreview}
              </div>
              <p className="text-sm text-slate-300 animate-pulse">{t.mp.waitingOthers}</p>
              <div className="flex flex-wrap justify-center gap-2">
                {roomState.players.map((p) => (
                  <span
                    key={p.id}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                      p.hasSecret
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    {p.name} {p.hasSecret ? '✓' : '...'}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const isMyTurn =
    roomState.phase === 'playing' &&
    !me?.eliminated &&
    (roomState.simultaneous || roomState.currentTurnPlayerId === roomState.myPlayerId);

  const turnPlayer = roomState.players.find((p) => p.id === roomState.currentTurnPlayerId);
  const myTargetPlayer =
    roomState.style === 'ring'
      ? roomState.players.find((p) => p.id === me?.targetId)
      : roomState.style === 'ffa'
      ? roomState.players.find((p) => p.id === ffaTargetId)
      : null;

  const displayedGuesses =
    boardFilter === 'mine'
      ? roomState.guesses.filter((g) => g.playerId === roomState.myPlayerId)
      : roomState.guesses;

  return (
    <div className="max-w-5xl mx-auto space-y-4 animate-pop-in">
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-mono-digits text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-800 text-emerald-300">
            #{roomState.code}
          </span>
          {roomState.phase === 'playing' && (
            <span
              className={`text-sm font-bold ${
                isMyTurn ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {roomState.simultaneous
                ? t.mp.simultaneous
                : isMyTurn
                ? t.mp.yourTurn
                : `${t.mp.waitingTurn} ${turnPlayer?.name ?? '...'}`}
            </span>
          )}
          {myTargetPlayer && (
            <span className="text-xs text-slate-400">
              Target: <strong className="text-sky-300">{myTargetPlayer.name}</strong>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleLeave}
          className="text-xs text-rose-300 hover:text-rose-200 flex items-center gap-1"
        >
          <LogOut className="w-3.5 h-3.5" />
          {t.mp.leaveRoom}
        </button>
      </div>

      {roomState.phase === 'finished' && (
        <div className="rounded-3xl bg-slate-900/90 border border-emerald-400/50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Trophy className="w-9 h-9 text-amber-400" />
              <div>
                <div className="text-xl font-bold text-white">{t.mp.matchOver}</div>
                <div className="text-sm text-emerald-300 font-semibold">
                  {roomState.winnerIds.length > 0
                    ? `${roomState.players
                        .filter((p) => roomState.winnerIds.includes(p.id))
                        .map((p) => p.name)
                        .join(', ')} — ${t.mp.youWon}`
                    : t.game.draw}
                </div>
              </div>
            </div>
            {isHost && (
              <button
                type="button"
                onClick={() => void transportRef.current?.rematch()}
                className="px-4 py-2.5 rounded-xl bg-white text-slate-950 font-bold text-sm flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                {t.mp.rematch}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {roomState.revealedSecrets['__shared__'] ? (
              <div className="col-span-full p-3 rounded-xl bg-slate-950 border border-slate-800 flex justify-between">
                <span className="text-sm text-slate-400">Shared Secret</span>
                <span className="font-mono-digits font-bold text-emerald-300">
                  {roomState.revealedSecrets['__shared__']}
                </span>
              </div>
            ) : (
              roomState.players.map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex justify-between items-center"
                >
                  <span className="text-xs text-slate-300 truncate">{p.name}</span>
                  <span className="font-mono-digits font-bold text-emerald-300">
                    {roomState.revealedSecrets[p.id] ?? '—'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {roomState.style === 'ffa' && roomState.phase === 'playing' && !me?.eliminated && (
        <div className="flex items-center gap-2 flex-wrap px-1">
          <Target className="w-4 h-4 text-rose-400" />
          <span className="text-xs font-semibold text-slate-400">{t.mp.selectTarget}:</span>
          {roomState.players
            .filter((p) => p.id !== roomState.myPlayerId && !p.eliminated)
            .map((opp) => (
              <button
                key={opp.id}
                type="button"
                onClick={() => setFfaTargetId(opp.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  ffaTargetId === opp.id
                    ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                {opp.name}
              </button>
            ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 space-y-3 rounded-3xl bg-slate-900/75 border border-slate-800 p-4">
          <NumericKeypad
            config={roomState.config}
            value={inputCode}
            onChange={setInputCode}
            disabled={!isMyTurn}
            onSubmit={(guess) => {
              setErrorMsg(null);
              void transportRef.current
                ?.submitGuess(guess, roomState.style === 'ffa' ? ffaTargetId : undefined)
                .then((res) => {
                  if (res.ok) setInputCode('');
                  else setErrorMsg(translateErr(res.error));
                });
            }}
            submitLabel={t.game.submit}
            externalError={errorMsg}
            t={t}
          />
          <Scratchpad digitMax={roomState.config.digitMax} t={t} />
        </div>

        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setBoardFilter('mine')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  boardFilter === 'mine'
                    ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                {t.game.yourGuesses}
              </button>
              <button
                type="button"
                onClick={() => setBoardFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  boardFilter === 'all'
                    ? 'bg-sky-500/15 border-sky-400/60 text-sky-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                All ({roomState.guesses.length})
              </button>
            </div>
          </div>

          <GuessBoard
            guesses={displayedGuesses.map((g) => ({
              id: g.id,
              guess: g.guess,
              toros: g.toros,
              vaches: g.vaches,
              isWin: g.isWin,
              turnNumber: g.turnNumber,
              actorName: g.playerName,
              targetName: g.targetName,
            }))}
            showActors={boardFilter === 'all'}
            emptyText={t.game.noGuessesYet}
            t={t}
            maxHeightClass="max-h-96"
          />

          <div className="flex flex-wrap gap-2 pt-1">
            {roomState.players.map((p) => (
              <div
                key={p.id}
                className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-1.5 ${
                  p.eliminated
                    ? 'bg-rose-950/40 border-rose-500/30 text-rose-400 line-through'
                    : p.id === roomState.currentTurnPlayerId && !roomState.simultaneous
                    ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
                    : 'bg-slate-900/70 border-slate-800 text-slate-300'
                }`}
              >
                {p.isBot && <Bot className="w-3.5 h-3.5 text-sky-400" />}
                <span className="font-semibold">{p.name}</span>
                <span className="font-mono-digits text-slate-400">({p.attemptsUsed})</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
