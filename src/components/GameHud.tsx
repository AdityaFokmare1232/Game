import { Volume2, VolumeX, Pause, Trophy } from 'lucide-react';
import type {
  GameMode,
  KillFeedItem,
  SoldierState,
} from '../game/types';
import { getWeaponSpec } from '../game/weapons';
import { isTeamMode } from '../game/rules';

export interface HudSnapshot {
  mode: GameMode;
  timeRemaining: number;
  wave: number;
  waveBannerTimer: number;
  teamScores: [number, number];
  killFeed: KillFeedItem[];
  p1: SoldierState | null;
  p2: SoldierState | null;
}

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onToggleScoreboard: () => void;
  onPause: () => void;
  onSelectWeaponSlot: (slot: 0 | 1) => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function GameHud({
  hud,
  muted,
  onToggleMute,
  onToggleScoreboard,
  onPause,
  onSelectWeaponSlot,
}: GameHudProps) {
  const teamBased = isTeamMode(hud.mode);
  const isSplit = hud.p2 !== null;
  const p1 = hud.p1;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: P1 Vitality & Fuel */}
        {p1 ? (
          <SoldierStatusCluster soldier={p1} label={isSplit ? 'P1' : undefined} />
        ) : (
          <div />
        )}

        {/* Top-Center: Match Timer & Score */}
        <div className="flex flex-col items-center">
          <div className="rounded-xl border-2 border-slate-700 bg-[#0d1219]/90 px-4 py-1.5 text-center shadow-lg">
            {hud.mode === 'survival' ? (
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  Wave
                </span>
                <span className="font-mono-num text-xl font-extrabold text-white">
                  {hud.wave}
                </span>
              </div>
            ) : (
              <div className="font-mono-num text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                {formatTime(hud.timeRemaining)}
              </div>
            )}

            {teamBased && hud.mode !== 'survival' && (
              <div className="mt-0.5 flex items-center justify-center gap-3 font-mono-num text-xs font-extrabold">
                <span className="text-sky-400">ALPHA {hud.teamScores[0]}</span>
                <span className="text-slate-500">·</span>
                <span className="text-rose-400">BRAVO {hud.teamScores[1]}</span>
              </div>
            )}
          </div>
        </div>

        {/* Top-Right: Utility Buttons + P2 Status (if split) + Kill Feed */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            {hud.p2 && (
              <SoldierStatusCluster soldier={hud.p2} label="P2" compact />
            )}

            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleScoreboard();
                }}
                aria-label="Toggle Scoreboard"
                title="Scoreboard (Tab)"
                className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-700 bg-[#0d1219]/90 text-slate-200 hover:border-amber-500 hover:text-amber-400"
              >
                <Trophy className="h-4 w-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                title="Mute (M)"
                className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-700 bg-[#0d1219]/90 text-slate-200 hover:border-amber-500 hover:text-amber-400"
              >
                {muted ? (
                  <VolumeX className="h-4 w-4 text-rose-400" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                aria-label="Pause Game"
                title="Pause (Esc / P)"
                className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-700 bg-[#0d1219]/90 text-slate-200 hover:border-amber-500 hover:text-amber-400"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Kill Feed */}
          {hud.killFeed.length > 0 && (
            <div className="flex flex-col items-end gap-1">
              {hud.killFeed.slice(0, 4).map((kf) => (
                <div
                  key={kf.id}
                  className="text-xs font-bold text-slate-100 hud-text-stroke-sm"
                >
                  <span className="text-amber-300">{kf.killerName}</span>
                  <span className="mx-1.5 text-slate-400">
                    [{getWeaponSpec(kf.weaponId).shortName}]
                  </span>
                  <span className="text-rose-300">{kf.victimName}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Center Wave / Respawn Banner (only when active) */}
      <div className="flex flex-col items-center justify-center gap-2">
        {hud.waveBannerTimer > 0 && (
          <div className="rounded-xl border-2 border-amber-400 bg-[#0d1219]/90 px-6 py-2 font-display text-2xl font-extrabold text-amber-400 shadow-xl">
            WAVE {hud.wave} INCOMING
          </div>
        )}
        {p1 && !p1.alive && (
          <div className="rounded-xl border-2 border-rose-500 bg-[#0d1219]/90 px-5 py-2 text-center shadow-xl">
            <div className="text-xs font-bold uppercase tracking-wider text-rose-400">
              Eliminated
            </div>
            <div className="font-mono-num text-lg font-extrabold text-white">
              Respawning in {Math.max(0, p1.respawnTimer).toFixed(1)}s
            </div>
          </div>
        )}
      </div>

      {/* Bottom Perimeter Row: Weapon & Ammo Cluster */}
      <div className="flex items-end justify-between gap-3">
        {p1 && (
          <WeaponAmmoCluster
            soldier={p1}
            onSelectSlot={onSelectWeaponSlot}
          />
        )}
        {hud.p2 && <WeaponAmmoCluster soldier={hud.p2} />}
      </div>
    </div>
  );
}

function SoldierStatusCluster({
  soldier,
  label,
  compact = false,
}: {
  soldier: SoldierState;
  label?: string;
  compact?: boolean;
}) {
  const hpPct = Math.max(0, Math.min(100, (soldier.hp / soldier.maxHp) * 100));
  const ghostPct = Math.max(
    hpPct,
    Math.min(100, (soldier.ghostHp / soldier.maxHp) * 100)
  );
  const fuelPct = Math.max(
    0,
    Math.min(100, (soldier.fuel / soldier.maxFuel) * 100)
  );

  return (
    <div
      className={`rounded-xl border-2 border-slate-700 bg-[#0d1219]/90 shadow-lg ${
        compact ? 'w-44 p-2.5' : 'w-56 sm:w-64 p-3'
      }`}
    >
      <div className="flex items-center justify-between text-xs font-bold">
        <span className="truncate text-white">
          {label ? `${label} · ` : ''}
          {soldier.name}
        </span>
        <span className="font-mono-num text-amber-400">
          {soldier.kills} KILLS
        </span>
      </div>

      {/* Health Bar with trailing ghost damage bar */}
      <div className="mt-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className="text-slate-400">HP</span>
          <span
            className={`font-mono-num ${
              soldier.hp <= 30 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {Math.round(soldier.hp)}/{soldier.maxHp}
          </span>
        </div>
        <div className="relative mt-0.5 h-3 w-full overflow-hidden rounded-md border border-slate-700 bg-slate-900">
          <div
            className="absolute inset-y-0 left-0 bg-amber-300/60"
            style={{ width: `${ghostPct}%` }}
          />
          <div
            className={`relative h-full ${
              soldier.hp <= 30 ? 'bg-rose-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${hpPct}%` }}
          />
        </div>
      </div>

      {/* Jetpack Fuel Bar */}
      <div className="mt-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className="text-slate-400">JETPACK</span>
          <span className="font-mono-num text-sky-400">
            {Math.round(fuelPct)}%
          </span>
        </div>
        <div className="mt-0.5 h-2 w-full overflow-hidden rounded-md border border-slate-700 bg-slate-900">
          <div
            className="h-full bg-sky-400"
            style={{ width: `${fuelPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function WeaponAmmoCluster({
  soldier,
  onSelectSlot,
}: {
  soldier: SoldierState;
  onSelectSlot?: (slot: 0 | 1) => void;
}) {
  const active = soldier.weapons[soldier.activeSlot];
  const spec = getWeaponSpec(active.weaponId);

  return (
    <div className="pointer-events-auto flex items-end gap-2">
      <div className="rounded-xl border-2 border-slate-700 bg-[#0d1219]/90 px-3.5 py-2.5 shadow-lg">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-xs font-extrabold uppercase tracking-wide text-amber-400">
            {spec.shortName}
          </span>
          <span className="font-mono-num text-xl font-extrabold text-white">
            {soldier.reloading ? (
              <span className="text-sm text-amber-300">
                RELOAD {soldier.reloadTimer.toFixed(1)}s
              </span>
            ) : (
              <>
                {active.mag}
                <span className="text-xs font-semibold text-slate-400">
                  /{active.reserve}
                </span>
              </>
            )}
          </span>
        </div>

        <div className="mt-1.5 flex items-center gap-1.5">
          {([0, 1] as const).map((slotIdx) => {
            const slotSpec = getWeaponSpec(soldier.weapons[slotIdx].weaponId);
            const isSelected = soldier.activeSlot === slotIdx;
            return (
              <button
                key={slotIdx}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectSlot?.(slotIdx);
                }}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                  isSelected
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                [{slotIdx + 1}] {slotSpec.shortName}
              </button>
            );
          })}
          <span className="ml-1 font-mono-num text-[11px] font-bold text-lime-400">
            [G] Frag x{soldier.grenades}
          </span>
        </div>
      </div>
    </div>
  );
}
