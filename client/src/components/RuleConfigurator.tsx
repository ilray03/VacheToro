import React from 'react';
import { Sliders, Sparkles } from 'lucide-react';
import { PRESETS } from '@shared/presets';
import { sanitizeConfig } from '@shared/engine';
import type { GameConfig, PresetId } from '@shared/types';
import type { Translation } from '../i18n';

interface RuleConfiguratorProps {
  config: GameConfig;
  onChange: (next: GameConfig) => void;
  disabled?: boolean;
  t: Translation;
}

export const RuleConfigurator: React.FC<RuleConfiguratorProps> = ({
  config,
  onChange,
  disabled = false,
  t,
}) => {
  const selectPreset = (id: PresetId) => {
    if (disabled) return;
    if (id === 'custom') {
      onChange({ ...config, presetId: 'custom' });
    } else {
      onChange({ ...PRESETS[id].config });
    }
  };

  const updateCustom = (patch: Partial<GameConfig>) => {
    if (disabled) return;
    onChange(sanitizeConfig({ ...config, ...patch, presetId: 'custom' }));
  };

  const presetOrder: PresetId[] = ['classic', 'repeats', 'speed5', 'master10', 'custom'];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
        <Sparkles className="w-4 h-4 text-emerald-400" />
        <span>{t.rules.title}</span>
      </div>

      {/* Preset Chips */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {presetOrder.map((id) => {
          const active = config.presetId === id;
          const label = t.presets[id];
          const desc = t.presets[`${id}Desc` as keyof typeof t.presets];
          return (
            <button
              key={id}
              type="button"
              disabled={disabled}
              onClick={() => selectPreset(id)}
              className={`text-left p-2.5 rounded-xl border transition ${
                active
                  ? 'bg-emerald-500/15 border-emerald-400/70 text-white shadow-sm shadow-emerald-500/10'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600'
              } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
            >
              <div className="text-xs sm:text-sm font-bold flex items-center gap-1.5">
                {id === 'custom' && <Sliders className="w-3.5 h-3.5 text-sky-400" />}
                <span className="truncate">{label}</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{desc}</div>
            </button>
          );
        })}
      </div>

      {/* Custom / Detailed Controls */}
      {config.presetId === 'custom' && (
        <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 space-y-4 animate-pop-in">
          {/* Code Length 2..10 */}
          <div>
            <div className="flex items-center justify-between text-xs sm:text-sm mb-1.5">
              <span className="text-slate-300 font-medium">{t.rules.codeLength}</span>
              <span className="font-mono-digits font-bold text-emerald-400">
                {config.codeLength} {t.rules.digits}
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={10}
              disabled={disabled}
              value={config.codeLength}
              onChange={(e) => updateCustom({ codeLength: Number(e.target.value) })}
              className="w-full accent-emerald-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono-digits">
              <span>2</span>
              <span>4</span>
              <span>6</span>
              <span>8</span>
              <span>10</span>
            </div>
          </div>

          {/* Digit Pool 0..N */}
          <div>
            <div className="flex items-center justify-between text-xs sm:text-sm mb-1.5">
              <span className="text-slate-300 font-medium">{t.rules.digitRange}</span>
              <span className="font-mono-digits font-bold text-sky-300">
                0 – {config.digitMax}
              </span>
            </div>
            <input
              type="range"
              min={Math.max(3, config.allowRepeats ? 3 : config.codeLength - 1)}
              max={9}
              disabled={disabled}
              value={config.digitMax}
              onChange={(e) => updateCustom({ digitMax: Number(e.target.value) })}
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 cursor-pointer">
              <span className="text-xs sm:text-sm text-slate-200">{t.rules.allowRepeats}</span>
              <input
                type="checkbox"
                disabled={disabled}
                checked={config.allowRepeats}
                onChange={(e) => updateCustom({ allowRepeats: e.target.checked })}
                className="w-4 h-4 accent-emerald-400"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 cursor-pointer">
              <span className="text-xs sm:text-sm text-slate-200">{t.rules.allowLeadingZero}</span>
              <input
                type="checkbox"
                disabled={disabled}
                checked={config.allowLeadingZero}
                onChange={(e) => updateCustom({ allowLeadingZero: e.target.checked })}
                className="w-4 h-4 accent-emerald-400"
              />
            </label>
          </div>

          {/* Max Attempts */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs sm:text-sm text-slate-300 font-medium">
              {t.rules.maxAttempts}
            </span>
            <select
              disabled={disabled}
              value={config.maxAttempts ?? 'unlimited'}
              onChange={(e) =>
                updateCustom({
                  maxAttempts: e.target.value === 'unlimited' ? null : Number(e.target.value),
                })
              }
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs sm:text-sm text-slate-100"
            >
              <option value="unlimited">{t.rules.unlimited}</option>
              <option value="8">8</option>
              <option value="10">10</option>
              <option value="12">12</option>
              <option value="15">15</option>
              <option value="20">20</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
};
