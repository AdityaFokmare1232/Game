import { useState } from 'react';
import { X, Shield, Crosshair } from 'lucide-react';
import type {
  CamoPattern,
  HelmetStyle,
  SoldierCustomization,
  WeaponId,
} from '../game/types';
import {
  ALL_WEAPON_LIST,
  PRIMARY_WEAPON_IDS,
  SECONDARY_WEAPON_IDS,
  getWeaponSpec,
} from '../game/weapons';
import { SoldierPreviewSvg } from './SoldierPreviewSvg';

interface CustomizationModalProps {
  customization: SoldierCustomization;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId;
  onSave: (
    customization: SoldierCustomization,
    primaryWeapon: WeaponId,
    secondaryWeapon: WeaponId
  ) => void;
  onClose: () => void;
}

const OUTFIT_COLORS = [
  { label: 'Cobalt Blue', value: '#3B82F6' },
  { label: 'Crimson Red', value: '#EF4444' },
  { label: 'Forest Green', value: '#10B981' },
  { label: 'Desert Amber', value: '#F59E0B' },
  { label: 'Shadow Slate', value: '#475569' },
  { label: 'Royal Violet', value: '#8B5CF6' },
];

const HELMET_OPTIONS: Array<{ id: HelmetStyle; label: string }> = [
  { id: 'tactical', label: 'Tactical' },
  { id: 'visor', label: 'Combat Visor' },
  { id: 'bandana', label: 'Bandana' },
  { id: 'goggles', label: 'Scout Goggles' },
  { id: 'space', label: 'Astro Dome' },
];

const CAMO_OPTIONS: Array<{ id: CamoPattern; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'stripes', label: 'Stripes' },
  { id: 'woodland', label: 'Woodland' },
  { id: 'desert', label: 'Desert' },
  { id: 'digital', label: 'Digital' },
];

export function CustomizationModal({
  customization,
  primaryWeapon,
  secondaryWeapon,
  onSave,
  onClose,
}: CustomizationModalProps) {
  const [tab, setTab] = useState<'soldier' | 'armory'>('soldier');
  const [draft, setDraft] = useState<SoldierCustomization>(customization);
  const [draftPrimary, setDraftPrimary] = useState<WeaponId>(primaryWeapon);
  const [draftSecondary, setDraftSecondary] = useState<WeaponId>(secondaryWeapon);
  const [inspectedWeapon, setInspectedWeapon] = useState<WeaponId>(primaryWeapon);

  const inspectedSpec = getWeaponSpec(inspectedWeapon);

  const handleConfirm = () => {
    onSave(
      { ...draft, name: draft.name.trim() || 'Ranger' },
      draftPrimary,
      draftSecondary
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Soldier and Armory Customization"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#090d14]/80 p-4"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border-2 border-slate-700 bg-[#141a24] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-white">
              Soldier & Armory
            </h2>
            <div className="flex items-center gap-1 rounded-lg bg-[#0d1219] p-1">
              <button
                type="button"
                onClick={() => setTab('soldier')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                  tab === 'soldier'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Shield className="h-4 w-4" />
                Soldier
              </button>
              <button
                type="button"
                onClick={() => setTab('armory')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                  tab === 'armory'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Crosshair className="h-4 w-4" />
                Armory (7 Weapons)
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close customization"
            className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'soldier' ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              {/* Live Preview */}
              <div className="md:col-span-4 flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#0d1219] p-6">
                <SoldierPreviewSvg
                  customization={draft}
                  weaponId={draftPrimary}
                  size={168}
                />
                <div className="mt-3 text-center">
                  <div className="font-display text-lg font-bold text-white">
                    {draft.name || 'Ranger'}
                  </div>
                  <div className="text-xs text-slate-400">
                    {getWeaponSpec(draftPrimary).name} ·{' '}
                    {getWeaponSpec(draftSecondary).shortName}
                  </div>
                </div>
              </div>

              {/* Form Controls */}
              <div className="md:col-span-8 space-y-5">
                <div>
                  <label
                    htmlFor="callsign-input"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Callsign
                  </label>
                  <input
                    id="callsign-input"
                    type="text"
                    maxLength={16}
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="Enter callsign"
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0d1219] px-3.5 py-2.5 text-sm font-semibold text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Outfit Color
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2.5">
                    {OUTFIT_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => setDraft({ ...draft, outfitColor: c.value })}
                        aria-label={`Outfit color ${c.label}`}
                        className={`h-10 w-10 rounded-lg border-2 transition-transform ${
                          draft.outfitColor === c.value
                            ? 'scale-110 border-white ring-2 ring-amber-500'
                            : 'border-slate-700 hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.value }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Headgear
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {HELMET_OPTIONS.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, helmet: h.id })}
                        className={`rounded-lg border px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
                          draft.helmet === h.id
                            ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                            : 'border-slate-700 bg-[#0d1219] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {h.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Camo Pattern
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CAMO_OPTIONS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, camo: c.id })}
                        className={`rounded-lg border px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
                          draft.camo === c.id
                            ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                            : 'border-slate-700 bg-[#0d1219] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              {/* Weapon List */}
              <div className="md:col-span-7 space-y-2">
                {ALL_WEAPON_LIST.map((w) => {
                  const isPrimary = draftPrimary === w.id;
                  const isSecondary = draftSecondary === w.id;
                  const selected = inspectedWeapon === w.id;
                  return (
                    <div
                      key={w.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors ${
                        selected
                          ? 'border-amber-500 bg-amber-500/10'
                          : 'border-slate-800 bg-[#0d1219]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setInspectedWeapon(w.id)}
                        className="flex-1 text-left"
                      >
                        <div className="font-display text-base font-bold text-white">
                          {w.name}
                        </div>
                        <div className="text-xs text-slate-400">
                          {w.role} · Dmg {w.damage * w.pellets} · Mag {w.magSize}
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        {PRIMARY_WEAPON_IDS.includes(w.id) && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftPrimary(w.id);
                              setInspectedWeapon(w.id);
                            }}
                            className={`rounded-md px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                              isPrimary
                                ? 'bg-amber-500 text-slate-950'
                                : 'border border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                            }`}
                          >
                            {isPrimary ? 'Primary Equipped' : 'Equip Primary'}
                          </button>
                        )}
                        {SECONDARY_WEAPON_IDS.includes(w.id) && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftSecondary(w.id);
                              setInspectedWeapon(w.id);
                            }}
                            className={`rounded-md px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                              isSecondary
                                ? 'bg-sky-500 text-slate-950'
                                : 'border border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                            }`}
                          >
                            {isSecondary ? 'Sidearm Equipped' : 'Equip Sidearm'}
                          </button>
                        )}
                        {w.slot === 'throwable' && (
                          <span className="text-xs font-semibold text-lime-400">
                            Key [G]
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Weapon Spec Inspector */}
              <div className="md:col-span-5 rounded-xl border border-slate-800 bg-[#0d1219] p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xl font-bold text-white">
                      {inspectedSpec.name}
                    </h3>
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: inspectedSpec.color }}
                    />
                  </div>
                  <p className="mt-1 text-sm text-slate-400">
                    {inspectedSpec.role}
                  </p>

                  <div className="mt-5 space-y-3 text-sm">
                    <StatBar
                      label="Damage"
                      valueText={`${inspectedSpec.damage}${inspectedSpec.pellets > 1 ? ` x${inspectedSpec.pellets}` : ''}`}
                      pct={Math.min(100, (inspectedSpec.damage * inspectedSpec.pellets) / 1.0)}
                      color="bg-rose-500"
                    />
                    <StatBar
                      label="Fire Rate"
                      valueText={`${inspectedSpec.fireRate.toFixed(1)}/s`}
                      pct={Math.min(100, (inspectedSpec.fireRate / 14) * 100)}
                      color="bg-amber-500"
                    />
                    <StatBar
                      label="Reload Speed"
                      valueText={
                        inspectedSpec.reloadTime > 0
                          ? `${inspectedSpec.reloadTime.toFixed(1)}s`
                          : 'Instant'
                      }
                      pct={Math.max(15, 100 - inspectedSpec.reloadTime * 30)}
                      color="bg-sky-500"
                    />
                    <StatBar
                      label="Magazine / Reserve"
                      valueText={`${inspectedSpec.magSize} / ${inspectedSpec.reserveMax}`}
                      pct={Math.min(100, (inspectedSpec.magSize / 60) * 100)}
                      color="bg-emerald-500"
                    />
                  </div>
                </div>

                <div className="mt-6 rounded-lg border border-slate-800 bg-[#141a24] p-3 text-xs text-slate-300">
                  <div>
                    Active Loadout:{' '}
                    <strong className="text-amber-400">
                      {getWeaponSpec(draftPrimary).name}
                    </strong>{' '}
                    +{' '}
                    <strong className="text-sky-400">
                      {getWeaponSpec(draftSecondary).shortName}
                    </strong>{' '}
                    + Frag Grenades
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-800 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="rounded-lg bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            Save Loadout
          </button>
        </div>
      </div>
    </div>
  );
}

function StatBar({
  label,
  valueText,
  pct,
  color,
}: {
  label: string;
  valueText: string;
  pct: number;
  color: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono-num font-bold text-white">{valueText}</span>
      </div>
      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${Math.max(8, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  );
}
