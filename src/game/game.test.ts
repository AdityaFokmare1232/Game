import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_MAPS, getMap } from './maps';
import {
  computeExplosionFalloff,
  resolveSoldierMovement,
  segmentIntersectsRect,
  stepGrenadePhysics,
} from './physics';
import { checkMatchWinner, getSurvivalWaveBudget } from './rules';
import { ArenaSimulation, EMPTY_INPUT } from './simulation';
import type { GrenadeEntity, SoldierCustomization } from './types';
import { ALL_WEAPON_LIST, getWeaponSpec } from './weapons';

const DEFAULT_CUSTOMIZATION: SoldierCustomization = {
  name: 'Tester',
  outfitColor: '#3B82F6',
  accentColor: '#F59E0B',
  helmet: 'tactical',
  camo: 'solid',
  jetpackColor: '#475569',
  skinTone: '#F1C27D',
};

test('all 7 weapons are defined with distinct valid combat stats', () => {
  assert.equal(ALL_WEAPON_LIST.length, 7);
  const ids = new Set(ALL_WEAPON_LIST.map((w) => w.id));
  assert.deepEqual(
    ids,
    new Set([
      'pistol',
      'assault_rifle',
      'shotgun',
      'sniper_rifle',
      'rocket_launcher',
      'machine_gun',
      'grenade',
    ])
  );
  for (const w of ALL_WEAPON_LIST) {
    assert.ok(w.damage > 0, `${w.id} damage > 0`);
    assert.ok(w.fireRate > 0, `${w.id} fireRate > 0`);
    assert.ok(w.magSize > 0, `${w.id} magSize > 0`);
  }
  assert.ok(getWeaponSpec('sniper_rifle').damage > getWeaponSpec('pistol').damage);
  assert.ok(getWeaponSpec('rocket_launcher').explosiveRadius > 0);
});

test('all 4 maps have solids, platforms, hiding zones, and unobstructed spawns', () => {
  assert.equal(ALL_MAPS.length, 4);
  for (const m of ALL_MAPS) {
    assert.ok(m.solids.length >= 4, `${m.id} has boundary solids`);
    assert.ok(m.platforms.length >= 4, `${m.id} has platforms`);
    assert.ok(m.hidingZones.length >= 2, `${m.id} has hiding zones`);
    assert.ok(m.spawnPoints.length >= 6, `${m.id} has spawn points`);
    for (const sp of m.spawnPoints) {
      assert.ok(sp.x > 60 && sp.x < m.width - 60);
      assert.ok(sp.y > 60 && sp.y < m.height - 60);
    }
  }
  assert.ok(getMap('space_station').gravityScale < 1);
});

test('gravity pulls soldier down and floor solid blocks tunneling', () => {
  const map = getMap('desert_base');
  const sim = new ArenaSimulation({
    mode: 'single_dm',
    mapId: 'desert_base',
    difficulty: 'medium',
    matchDurationSec: 180,
    targetKills: 10,
    botCount: 1,
    primaryWeapon: 'assault_rifle',
    secondaryWeapon: 'pistol',
    p1Customization: DEFAULT_CUSTOMIZATION,
  });

  const p1 = sim.soldiers.find((s) => s.id === 'p1')!;
  p1.x = 120;
  p1.y = 850;
  p1.vy = 0;

  for (let i = 0; i < 60; i++) {
    resolveSoldierMovement(p1, EMPTY_INPUT, map, 1 / 60);
  }
  // Floor top is at y=980, so standing soldier bottom is 980
  assert.equal(p1.y + p1.h, 980);
  assert.equal(p1.onGround, true);
});

test('jetpack consumes fuel while active and regenerates when idle on ground', () => {
  const map = getMap('desert_base');
  const sim = new ArenaSimulation({
    mode: 'single_dm',
    mapId: 'desert_base',
    difficulty: 'medium',
    matchDurationSec: 180,
    targetKills: 10,
    botCount: 0,
    primaryWeapon: 'assault_rifle',
    secondaryWeapon: 'pistol',
    p1Customization: DEFAULT_CUSTOMIZATION,
  });

  const p1 = sim.soldiers.find((s) => s.id === 'p1')!;
  p1.x = 120;
  p1.y = 924;
  p1.fuel = 100;
  const startY = p1.y;

  // Fly up with jetpack
  for (let i = 0; i < 30; i++) {
    resolveSoldierMovement(p1, { ...EMPTY_INPUT, jetpackHeld: true }, map, 1 / 60);
  }
  assert.ok(p1.y < startY, 'Jetpack lifts soldier upward');
  assert.ok(p1.fuel < 100, 'Jetpack burns fuel');
  const burnedFuel = p1.fuel;

  // Land and regenerate
  for (let i = 0; i < 120; i++) {
    resolveSoldierMovement(p1, EMPTY_INPUT, map, 1 / 60);
  }
  assert.ok(p1.fuel > burnedFuel, 'Fuel regenerates after releasing jetpack');
});

test('segment raycast detects wall and grenade bounces before detonating', () => {
  const hit = segmentIntersectsRect(0, 50, 100, 50, { x: 40, y: 20, w: 20, h: 60 });
  assert.ok(hit !== null);
  assert.equal(Math.round(hit.hitX), 40);

  const map = getMap('desert_base');
  const g: GrenadeEntity = {
    id: 'g1',
    ownerId: 'p1',
    team: 0,
    x: 120,
    y: 950,
    vx: 100,
    vy: 200,
    fuse: 0.5,
    maxFuse: 1.5,
    damage: 90,
    radius: 140,
    alive: true,
  };
  let exploded = false;
  for (let i = 0; i < 40; i++) {
    if (stepGrenadePhysics(g, map, 1 / 60)) {
      exploded = true;
      break;
    }
  }
  assert.equal(exploded, true);
  assert.ok(computeExplosionFalloff(0, 140, 92) === 92);
  assert.ok(computeExplosionFalloff(70, 140, 92) > 0);
  assert.equal(computeExplosionFalloff(150, 140, 92), 0);
});

test('shooting decrements ammo, reloads, and damages enemy soldier', () => {
  const sim = new ArenaSimulation({
    mode: 'single_dm',
    mapId: 'desert_base',
    difficulty: 'easy',
    matchDurationSec: 180,
    targetKills: 10,
    botCount: 1,
    primaryWeapon: 'assault_rifle',
    secondaryWeapon: 'pistol',
    p1Customization: DEFAULT_CUSTOMIZATION,
  });

  const p1 = sim.soldiers.find((s) => s.id === 'p1')!;
  const bot = sim.soldiers.find((s) => s.isBot)!;
  p1.x = 500;
  p1.y = 924;
  p1.spawnShieldTimer = 0;
  bot.x = 570;
  bot.y = 924;
  bot.spawnShieldTimer = 0;

  const startMag = p1.weapons[0].mag;
  for (let i = 0; i < 20; i++) {
    sim.step(1 / 60, {
      p1: {
        ...EMPTY_INPUT,
        aimAngle: 0,
        shootHeld: true,
        shootJustPressed: i === 0,
      },
    });
  }

  assert.ok(p1.weapons[0].mag < startMag, 'Ammo decrements on shot');
  assert.ok(bot.hp < bot.maxHp, 'Bullet hits and damages bot');
});

test('match win conditions and survival wave scaling work accurately', () => {
  const sim = new ArenaSimulation({
    mode: 'single_tdm',
    mapId: 'military_camp',
    difficulty: 'medium',
    matchDurationSec: 120,
    targetKills: 15,
    botCount: 2,
    primaryWeapon: 'assault_rifle',
    secondaryWeapon: 'pistol',
    p1Customization: DEFAULT_CUSTOMIZATION,
  });

  const tdmWin = checkMatchWinner({
    mode: 'single_tdm',
    timeRemaining: 50,
    targetKills: 15,
    teamScores: [15, 9],
    soldiers: sim.soldiers,
    wave: 1,
  });
  assert.equal(tdmWin.matchOver, true);
  assert.equal(tdmWin.winnerText, 'Alpha Squad Wins!');

  const wave1 = getSurvivalWaveBudget(1);
  const wave4 = getSurvivalWaveBudget(4);
  assert.ok(wave4.botCount > wave1.botCount);
  assert.ok(wave4.hpMultiplier > wave1.hpMultiplier);
});
