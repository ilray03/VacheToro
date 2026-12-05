import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Globe,
  HelpCircle,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getT, type Lang } from './i18n';
import { sfx } from './sound';
import { ToroIcon, VacheIcon, VacheToroLogo } from './components/Icons';
import { LocalMultiplayerGame } from './components/LocalMultiplayerGame';
import { OnlineMultiplayerGame } from './components/OnlineMultiplayerGame';
import { SoloGame } from './components/SoloGame';
import { VsRobotGame } from './components/VsRobotGame';

type Screen = 'home' | 'robot' | 'online' | 'local' | 'solo';

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('vachetoro_lang');
      return saved === 'fr' ? 'fr' : 'en';
    } catch {
      return 'en';
    }
  });
  const [muted, setMuted] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const [initialRoomCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('room') ?? '';
  });

  const [screen, setScreen] = useState<Screen>(() =>
    initialRoomCode ? 'online' : 'home'
  );

  const t = getT(lang);

  useEffect(() => {
    sfx.enabled = !muted;
  }, [muted]);

  const toggleLang = () => {
    const next: Lang = lang === 'en' ? 'fr' : 'en';
    setLang(next);
    try {
      localStorage.setItem('vachetoro_lang', next);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#080c14]/80 border-b border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 h-15 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            {screen !== 'home' && (
              <button
                type="button"
                onClick={() => setScreen('home')}
                className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600 transition"
                title={t.backHome}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setScreen('home')}
              className="text-left focus:outline-none"
            >
              <VacheToroLogo />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white hover:border-slate-600 flex items-center gap-1.5 transition"
            >
              <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">{t.howToPlay}</span>
            </button>

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition"
              title={muted ? t.soundOff : t.soundOn}
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold uppercase text-slate-200 hover:border-emerald-400/50 transition"
            >
              {lang}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 py-6 sm:py-8">
        {screen === 'home' ? (
          <div className="max-w-4xl mx-auto space-y-8 animate-pop-in">
            {/* Hero */}
            <div className="text-center space-y-4 pt-2 sm:pt-4">
              <div className="inline-flex items-center gap-3 px-4 py-1.5 rounded-full bg-slate-900/90 border border-slate-800 text-xs font-medium text-slate-300">
                <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                  <ToroIcon className="w-3.5 h-3.5" /> {t.toro}
                </span>
                <span className="text-slate-600">•</span>
                <span className="inline-flex items-center gap-1 text-sky-300 font-bold">
                  <VacheIcon className="w-3.5 h-3.5" /> {t.vache}
                </span>
                <span className="text-slate-600">•</span>
                <span>4 → 10 {t.rules.digits}</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                <span className="text-sky-300">Vache</span>
                <span className="text-emerald-400">Toro</span>
              </h1>
              <p className="text-sm sm:text-base text-slate-400 max-w-xl mx-auto">
                {t.tagline}
              </p>
            </div>

            {/* 4 Mode Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setScreen('robot')}
                className="group text-left p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-900/95 to-slate-950 border border-slate-800 hover:border-emerald-400/60 transition shadow-lg hover:shadow-emerald-500/10 active:scale-[0.99]"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition">
                    <Bot className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/15 border border-rose-400/40 text-rose-300">
                    Elite AI
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-white">{t.modes.robotTitle}</h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1.5 leading-relaxed">
                  {t.modes.robotDesc}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setScreen('online')}
                className="group text-left p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-900/95 to-slate-950 border border-slate-800 hover:border-sky-400/60 transition shadow-lg hover:shadow-sky-500/10 active:scale-[0.99]"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-400 group-hover:scale-105 transition">
                    <Globe className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/15 border border-sky-400/40 text-sky-300">
                    1–8 Players
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-white">{t.modes.onlineTitle}</h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1.5 leading-relaxed">
                  {t.modes.onlineDesc}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setScreen('local')}
                className="group text-left p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-900/95 to-slate-950 border border-slate-800 hover:border-amber-400/60 transition shadow-lg hover:shadow-amber-500/10 active:scale-[0.99]"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-400 group-hover:scale-105 transition">
                    <Users className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 border border-amber-400/40 text-amber-300">
                    Pass &amp; Play
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-white">{t.modes.localTitle}</h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1.5 leading-relaxed">
                  {t.modes.localDesc}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setScreen('solo')}
                className="group text-left p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-900/95 to-slate-950 border border-slate-800 hover:border-purple-400/60 transition shadow-lg hover:shadow-purple-500/10 active:scale-[0.99]"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/15 border border-purple-400/40 flex items-center justify-center text-purple-400 group-hover:scale-105 transition">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-500/15 border border-purple-400/40 text-purple-300">
                    2–10 Digits
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-white">{t.modes.soloTitle}</h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1.5 leading-relaxed">
                  {t.modes.soloDesc}
                </p>
              </button>
            </div>

            {/* Mini Legend Strip */}
            <div className="rounded-2xl bg-slate-900/50 border border-slate-800/80 p-4 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8 text-xs sm:text-sm">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold">
                  <ToroIcon className="w-4 h-4" /> {t.toro}
                </span>
                <span className="text-slate-300">{t.toroExplain}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/50 text-sky-300 font-bold">
                  <VacheIcon className="w-4 h-4" /> {t.vache}
                </span>
                <span className="text-slate-300">{t.vacheExplain}</span>
              </div>
            </div>
          </div>
        ) : screen === 'robot' ? (
          <VsRobotGame t={t} />
        ) : screen === 'online' ? (
          <OnlineMultiplayerGame t={t} initialRoomCode={initialRoomCode} />
        ) : screen === 'local' ? (
          <LocalMultiplayerGame t={t} />
        ) : (
          <SoloGame t={t} />
        )}
      </main>

      {/* Rules Modal */}
      {showRules && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowRules(false)}
        >
          <div
            className="max-w-md w-full rounded-3xl bg-slate-900 border border-slate-700 p-6 space-y-4 shadow-2xl animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">{t.howToPlay} — VacheToro</h3>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-slate-300">
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 flex items-center gap-3">
                <ToroIcon className="w-6 h-6 text-emerald-400 shrink-0" />
                <div>
                  <div className="font-bold text-emerald-300">{t.toro}</div>
                  <div className="text-xs">{t.toroExplain}</div>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-400/30 flex items-center gap-3">
                <VacheIcon className="w-6 h-6 text-sky-400 shrink-0" />
                <div>
                  <div className="font-bold text-sky-300">{t.vache}</div>
                  <div className="text-xs">{t.vacheExplain}</div>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1 text-xs">
                <div className="text-slate-400 font-semibold">Example:</div>
                <div>
                  Secret: <span className="font-mono-digits font-bold text-white">4 2 7 1</span>
                </div>
                <div>
                  Guess: <span className="font-mono-digits font-bold text-white">4 7 9 0</span> →{' '}
                  <span className="text-emerald-300 font-bold">1 Toro</span> (4),{' '}
                  <span className="text-sky-300 font-bold">1 Vache</span> (7)
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
