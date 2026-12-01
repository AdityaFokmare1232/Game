import { X } from 'lucide-react';
import type { GameSettings } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onChange,
  onClose,
}: SettingsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game Settings"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#090d14]/80 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border-2 border-slate-700 bg-[#141a24] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 className="font-display text-2xl font-extrabold text-white">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="master-vol" className="font-semibold text-slate-200">
                Master Volume
              </label>
              <span className="font-mono-num text-amber-400">
                {Math.round(settings.masterVolume * 100)}%
              </span>
            </div>
            <input
              id="master-vol"
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.masterVolume * 100)}
              onChange={(e) =>
                onChange({ ...settings, masterVolume: Number(e.target.value) / 100 })
              }
              className="mt-2 w-full accent-amber-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="sfx-vol" className="font-semibold text-slate-200">
                Sound Effects Volume
              </label>
              <span className="font-mono-num text-amber-400">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <input
              id="sfx-vol"
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.sfxVolume * 100)}
              onChange={(e) =>
                onChange({ ...settings, sfxVolume: Number(e.target.value) / 100 })
              }
              className="mt-2 w-full accent-amber-500"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0d1219] px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-white">Background Music</div>
              <div className="text-xs text-slate-400">
                Synth combat rhythm during active matches
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onChange({ ...settings, musicEnabled: !settings.musicEnabled })
              }
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                settings.musicEnabled
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-700 text-slate-300'
              }`}
            >
              {settings.musicEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0d1219] px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-white">Screen Shake</div>
              <div className="text-xs text-slate-400">
                Impact recoil on explosions and eliminations
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onChange({ ...settings, screenShake: !settings.screenShake })
              }
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                settings.screenShake
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-700 text-slate-300'
              }`}
            >
              {settings.screenShake ? 'On' : 'Off'}
            </button>
          </div>

          <div>
            <div className="text-sm font-semibold text-slate-200">
              Mobile Touch Controls
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['auto', 'always', 'off'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChange({ ...settings, touchControlsMode: mode })}
                  className={`rounded-lg border px-3 py-2 text-xs font-bold capitalize ${
                    settings.touchControlsMode === mode
                      ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                      : 'border-slate-700 bg-[#0d1219] text-slate-300'
                  }`}
                >
                  {mode === 'always' ? 'Always On' : mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-800 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
