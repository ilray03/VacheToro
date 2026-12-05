import React from 'react';

/** Sleek stylized Bull (Toro) emblem */
export const ToroIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 5c0 3 2.5 5 5 5h6c2.5 0 5-2 5-5 0 4-1.8 6.8-4 8.2V17a4 4 0 0 1-4 4 4 4 0 0 1-4-4v-3.8C5.8 11.8 4 9 4 5Z"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M9.5 14h.01M14.5 14h.01M10.5 18h3"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
  </svg>
);

/** Sleek stylized Cow (Vache) emblem */
export const VacheIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M5 9.5C3.2 9.5 2 8 2 6.5c2 0 3.5.8 4.2 2M19 9.5c1.8 0 3-1.5 3-3-2 0-3.5.8-4.2 2"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect
      x="6"
      y="7"
      width="12"
      height="13"
      rx="5"
      stroke="currentColor"
      strokeWidth="1.9"
    />
    <path
      d="M9.5 12h.01M14.5 12h.01M9 16.5h6"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export const VacheToroLogo: React.FC = () => (
  <div className="flex items-center gap-2.5 select-none">
    <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/20 via-slate-900 to-sky-500/20 border border-emerald-400/30 shadow-lg shadow-emerald-500/10">
      <ToroIcon className="w-6 h-6 text-emerald-400" />
      <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-sky-500/20 border border-sky-400/50 flex items-center justify-center">
        <VacheIcon className="w-2.5 h-2.5 text-sky-300" />
      </span>
    </div>
    <div>
      <div className="text-lg font-bold tracking-tight leading-none">
        <span className="text-sky-300">Vache</span>
        <span className="text-emerald-400">Toro</span>
      </div>
      <div className="text-[10px] uppercase tracking-widest text-slate-400 font-medium">
        Arcade
      </div>
    </div>
  </div>
);
