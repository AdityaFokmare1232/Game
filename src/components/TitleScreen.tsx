import { Play, Users, Shield, Settings, Swords } from 'lucide-react';
import { ALL_MAPS } from '../game/maps';
import type {
  Difficulty,
  GameMode,
  MapId,
  SoldierCustomization,
  WeaponId,
} from '../game/types';
import { getWeaponSpec } from '../game/weapons';
import { SoldierPreviewSvg } from './SoldierPreviewSvg';

interface TitleScreenProps {
  mode: GameMode;
  mapId: MapId;
  difficulty: Difficulty;
  matchDurationSec: number;
  customization: SoldierCustomization;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId;
  onChangeMode: (m: GameMode) => void;
  onChangeMap: (id: MapId) => void;
  onChangeDifficulty: (d: Difficulty) => void;
  onChangeDuration: (sec: number) => void;
  onStartPlay: () => void;
  onOpenMultiplayer: () => void;
  onOpenCustomize: () => void;
  onOpenSettings: () => void;
}

const OFFLINE_MODES: Array<{ id: GameMode; label: string; desc: string }> = [
  { id: 'single_dm', label: 'Deathmatch', desc: 'Free-for-all' },
  { id: 'single_tdm', label: 'Team DM', desc: 'Squad battle' },
  { id: 'survival', label: 'Survival', desc: 'Endless waves' },
  { id: 'local_dm', label: 'Local 2P', desc: '1v1 split' },
  { id: 'local_tdm', label: 'Local Co-Op', desc: '2P vs bots' },
];

export function TitleScreen({
  mode,
  mapId,
  difficulty,
  matchDurationSec,
  customization,
  primaryWeapon,
  secondaryWeapon,
  onChangeMode,
  onChangeMap,
  onChangeDifficulty,
  onChangeDuration,
  onStartPlay,
  onOpenMultiplayer,
  onOpenCustomize,
  onOpenSettings,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between gap-3 overflow-y-auto p-3 sm:p-8 pointer-events-none">
      {/* Top Row: Emblem & Utility */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-4">
          {/* Bespoke Inline SVG Tactical Crest */}
          <svg
            width="64"
            height="64"
            viewBox="0 0 64 64"
            aria-hidden="true"
            className="shrink-0 drop-shadow-[0_4px_0_rgba(12,16,23,0.9)]"
          >
            <polygon
              points="32,4 58,16 54,46 32,60 10,46 6,16"
              fill="#F59E0B"
              stroke="#0F172A"
              strokeWidth="4"
            />
            <polygon
              points="32,10 51,19 48,43 32,53 16,43 13,19"
              fill="#1E293B"
              stroke="#0F172A"
              strokeWidth="2.5"
            />
            <circle cx="32" cy="31" r="10" fill="none" stroke="#FACC15" strokeWidth="3" />
            <line x1="32" y1="16" x2="32" y2="25" stroke="#FACC15" strokeWidth="3" />
            <line x1="32" y1="37" x2="32" y2="46" stroke="#FACC15" strokeWidth="3" />
            <line x1="17" y1="31" x2="26" y2="31" stroke="#FACC15" strokeWidth="3" />
            <line x1="38" y1="31" x2="47" y2="31" stroke="#FACC15" strokeWidth="3" />
          </svg>

          <div>
            <h1
              className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white hud-text-stroke"
              style={{ textWrap: 'balance' }}
            >
              MINI BATTLE ARENA
            </h1>
            <p className="mt-0.5 text-sm font-semibold text-amber-300 hud-text-stroke-sm">
              Jetpack Combat · 7 Weapons · 4 Arenas
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open Settings"
          className="pointer-events-auto flex items-center gap-2 rounded-xl border-2 border-slate-700 bg-[#141a24]/95 px-3.5 py-2.5 text-sm font-bold text-slate-100 shadow-lg hover:border-amber-500 hover:text-amber-300"
        >
          <Settings className="h-4 w-4" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </div>

      {/* Center Stage: Match Setup & Primary Actions */}
      <div className="my-auto mx-auto w-full max-w-4xl grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        {/* Left: Soldier Card & Quick Loadout */}
        <div className="pointer-events-auto lg:col-span-4 flex flex-col justify-between rounded-2xl border-2 border-slate-700 bg-[#141a24]/92 p-5 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            <SoldierPreviewSvg
              customization={customization}
              weaponId={primaryWeapon}
              size={126}
            />
            <div className="mt-2 font-display text-xl font-extrabold text-white">
              {customization.name || 'Ranger'}
            </div>
            <div className="mt-0.5 text-xs font-medium text-slate-300">
              {getWeaponSpec(primaryWeapon).name} · {getWeaponSpec(secondaryWeapon).shortName}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenCustomize}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-bold text-white hover:border-amber-400 hover:bg-slate-700"
          >
            <Shield className="h-4 w-4 text-amber-400" />
            Customize & Armory
          </button>
        </div>

        {/* Right: Arena Setup + Play & Multiplayer CTAs */}
        <div className="pointer-events-auto lg:col-span-8 flex flex-col justify-between rounded-2xl border-2 border-slate-700 bg-[#141a24]/92 p-5 shadow-2xl">
          <div className="space-y-4">
            {/* Game Mode */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                <Swords className="h-3.5 w-3.5 text-amber-400" />
                Battle Mode
              </div>
              <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-2">
                {OFFLINE_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeMode(m.id)}
                    title={m.desc}
                    className={`rounded-xl border-2 px-2.5 py-2 text-left transition-colors ${
                      mode === m.id
                        ? 'border-amber-500 bg-amber-500/20 text-white'
                        : 'border-slate-700 bg-[#0d1219] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-xs font-extrabold whitespace-nowrap">
                      {m.label}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-400">
                      {m.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Map Selection */}
            <div>
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                Battle Map
              </span>
              <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ALL_MAPS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeMap(m.id)}
                    className={`rounded-xl border-2 p-2.5 text-left transition-colors ${
                      mapId === m.id
                        ? 'border-amber-500 bg-amber-500/20 text-white'
                        : 'border-slate-700 bg-[#0d1219] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div
                      className="mb-1.5 h-2 w-full rounded-full"
                      style={{
                        background: `linear-gradient(90deg, ${m.palette.skyTop}, ${m.palette.accent})`,
                      }}
                    />
                    <div className="text-xs font-extrabold whitespace-nowrap truncate">
                      {m.name}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Bot Difficulty & Match Timer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                  AI Bot Difficulty
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {(['easy', 'medium', 'hard'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onChangeDifficulty(d)}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-bold capitalize ${
                        difficulty === d
                          ? 'border-amber-500 bg-amber-500 text-slate-950'
                          : 'border-slate-700 bg-[#0d1219] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                  Match Time
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {[120, 180, 300].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={mode === 'survival'}
                      onClick={() => onChangeDuration(sec)}
                      className={`rounded-lg border px-2 py-1.5 font-mono-num text-xs font-bold disabled:opacity-40 ${
                        matchDurationSec === sec
                          ? 'border-amber-500 bg-amber-500 text-slate-950'
                          : 'border-slate-700 bg-[#0d1219] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {sec / 60} min
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Primary Launch CTAs */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStartPlay}
              className="flex items-center justify-center gap-2.5 rounded-xl border-2 border-amber-300 bg-amber-500 px-6 py-3.5 font-display text-lg font-extrabold text-slate-950 shadow-lg hover:bg-amber-400 active:translate-y-0.5"
            >
              <Play className="h-5 w-5 fill-current" />
              Play Battle
            </button>

            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="flex items-center justify-center gap-2.5 rounded-xl border-2 border-sky-500/70 bg-sky-500/15 px-6 py-3.5 font-display text-lg font-extrabold text-sky-300 hover:bg-sky-500/25 active:translate-y-0.5"
            >
              <Users className="h-5 w-5" />
              Online Multiplayer
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Flat Control Hint */}
      <div className="text-center text-xs font-semibold text-slate-200 hud-text-stroke-sm">
        {mode === 'local_dm' || mode === 'local_tdm'
          ? 'P1: WASD + Space Jetpack + F/Mouse Shoot + G Grenade   ·   P2: Arrows + Shift Jetpack + Enter Shoot + / Grenade'
          : 'A/D Move · W Jump · Space Jetpack · S Crouch · Mouse Aim & Click Shoot · G Grenade · 1/2 Switch · R Reload · Esc Pause'}
      </div>
    </div>
  );
}
