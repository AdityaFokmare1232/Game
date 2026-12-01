import { Play, RotateCcw, Home, Trophy, Crosshair } from 'lucide-react';
import type { ScoreboardEntry } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onOpenCustomize: () => void;
}

export function PauseModal({
  onResume,
  onRestart,
  onMainMenu,
  onOpenCustomize,
}: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#090d14]/75 p-4"
    >
      <div className="w-full max-w-sm rounded-2xl border-2 border-slate-700 bg-[#141a24] p-6 text-slate-100 shadow-2xl">
        <h2 className="text-center font-display text-3xl font-extrabold text-white">
          PAUSED
        </h2>
        <p className="mt-1 text-center text-xs text-slate-400">
          Press Esc or P to resume combat
        </p>

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 font-display text-base font-extrabold text-slate-950 hover:bg-amber-400"
          >
            <Play className="h-4 w-4 fill-current" />
            Resume Battle
          </button>

          <button
            type="button"
            onClick={onOpenCustomize}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700"
          >
            <Crosshair className="h-4 w-4 text-amber-400" />
            Change Loadout
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700"
          >
            <RotateCcw className="h-4 w-4" />
            Restart Match
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#0d1219] px-4 py-2.5 text-sm font-bold text-slate-300 hover:text-white"
          >
            <Home className="h-4 w-4" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

interface ScoreboardModalProps {
  title: string;
  subtitle?: string;
  entries: ScoreboardEntry[];
  isMatchOver: boolean;
  onPlayAgain?: () => void;
  onMainMenu?: () => void;
  onClose?: () => void;
}

export function ScoreboardModal({
  title,
  subtitle,
  entries,
  isMatchOver,
  onPlayAgain,
  onMainMenu,
  onClose,
}: ScoreboardModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Match Scoreboard"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#090d14]/80 p-4"
    >
      <div className="w-full max-w-2xl rounded-2xl border-2 border-slate-700 bg-[#141a24] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Trophy className="h-7 w-7 text-amber-400" />
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                {title}
              </h2>
              {subtitle && (
                <div className="text-sm font-semibold text-amber-300">
                  {subtitle}
                </div>
              )}
            </div>
          </div>
          {!isMatchOver && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:text-white"
            >
              Close
            </button>
          )}
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-slate-800 bg-[#0d1219]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-400">
                <th className="px-4 py-2.5">#</th>
                <th className="px-4 py-2.5">Soldier</th>
                <th className="px-4 py-2.5 text-right">Kills</th>
                <th className="px-4 py-2.5 text-right">Deaths</th>
                <th className="px-4 py-2.5 text-right">Score</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, idx) => (
                <tr
                  key={entry.id}
                  className="border-b border-slate-800/70 last:border-b-0"
                >
                  <td className="px-4 py-2.5 font-mono-num font-bold text-slate-400">
                    {idx + 1}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full border border-white/40"
                        style={{ backgroundColor: entry.outfitColor }}
                      />
                      <span className="font-bold text-white">{entry.name}</span>
                      {entry.isBot && (
                        <span className="text-[11px] font-semibold text-slate-400">
                          BOT
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num font-bold text-emerald-400">
                    {entry.kills}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num font-bold text-rose-400">
                    {entry.deaths}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num font-bold text-amber-400">
                    {entry.score}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {isMatchOver && (
          <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
            {onMainMenu && (
              <button
                type="button"
                onClick={onMainMenu}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700"
              >
                <Home className="h-4 w-4" />
                Main Menu
              </button>
            )}
            {onPlayAgain && (
              <button
                type="button"
                data-start="true"
                onClick={onPlayAgain}
                className="flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 font-display text-base font-extrabold text-slate-950 hover:bg-amber-400"
              >
                <RotateCcw className="h-4 w-4" />
                Play Again
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
