import { segmentIntersectsRect } from './physics';
import type {
  Difficulty,
  GameMode,
  MapDefinition,
  PickupEntity,
  PlayerInputState,
  SoldierState,
} from './types';
import { isTeamMode } from './rules';
import { getWeaponSpec } from './weapons';

export interface BotBrainMemory {
  decisionTimer: number;
  strafeDir: -1 | 0 | 1;
  jetpackBurstTimer: number;
  aimErrorOffset: number;
  grenadeCooldown: number;
  stuckTimer: number;
  lastX: number;
}

const DIFFICULTY_TUNING: Record<
  Difficulty,
  { reactionMs: number; aimJitter: number; fireProb: number; grenadeProb: number }
> = {
  easy: { reactionMs: 0.35, aimJitter: 0.22, fireProb: 0.52, grenadeProb: 0.08 },
  medium: { reactionMs: 0.2, aimJitter: 0.1, fireProb: 0.78, grenadeProb: 0.22 },
  hard: { reactionMs: 0.1, aimJitter: 0.035, fireProb: 0.96, grenadeProb: 0.38 },
};

export function createBotBrain(): BotBrainMemory {
  return {
    decisionTimer: 0,
    strafeDir: Math.random() < 0.5 ? -1 : 1,
    jetpackBurstTimer: 0,
    aimErrorOffset: 0,
    grenadeCooldown: 3 + Math.random() * 4,
    stuckTimer: 0,
    lastX: 0,
  };
}

function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  map: MapDefinition
): boolean {
  for (const s of map.solids) {
    if (segmentIntersectsRect(x1, y1, x2, y2, s)) {
      return false;
    }
  }
  return true;
}

export function computeBotInput(
  bot: SoldierState,
  brain: BotBrainMemory,
  allSoldiers: SoldierState[],
  pickups: PickupEntity[],
  map: MapDefinition,
  mode: GameMode,
  difficulty: Difficulty,
  dt: number
): PlayerInputState {
  const tuning = DIFFICULTY_TUNING[difficulty];
  const teamBased = isTeamMode(mode);

  brain.decisionTimer -= dt;
  brain.jetpackBurstTimer = Math.max(0, brain.jetpackBurstTimer - dt);
  brain.grenadeCooldown = Math.max(0, brain.grenadeCooldown - dt);

  const bx = bot.x + bot.w * 0.5;
  const by = bot.y + bot.h * 0.45;

  // Stuck detection
  if (Math.abs(bot.x - brain.lastX) < 12 * dt) {
    brain.stuckTimer += dt;
  } else {
    brain.stuckTimer = 0;
  }
  brain.lastX = bot.x;

  if (brain.decisionTimer <= 0) {
    brain.decisionTimer = tuning.reactionMs + Math.random() * 0.15;
    brain.aimErrorOffset = (Math.random() - 0.5) * 2 * tuning.aimJitter;
    if (Math.random() < 0.25) {
      brain.strafeDir = Math.random() < 0.5 ? -1 : 1;
    }
  }

  // Find best enemy target
  let target: SoldierState | null = null;
  let bestScore = Infinity;
  for (const other of allSoldiers) {
    if (!other.alive || other.id === bot.id) continue;
    if (teamBased && other.team === bot.team) continue;
    const ox = other.x + other.w * 0.5;
    const oy = other.y + other.h * 0.5;
    const dist = Math.hypot(ox - bx, oy - by);
    // Hiding enemies are harder to detect unless close
    if (other.hiddenInZone && dist > 260) continue;
    const visible = hasLineOfSight(bx, by, ox, oy, map);
    const score = dist + (visible ? 0 : 450);
    if (score < bestScore) {
      bestScore = score;
      target = other;
    }
  }

  // Check if low HP -> seek health pickup
  let seekPickup: PickupEntity | null = null;
  if (bot.hp < bot.maxHp * 0.45) {
    let minPDist = 650;
    for (const p of pickups) {
      if (!p.active || p.kind !== 'health') continue;
      const d = Math.hypot(p.x - bx, p.y - by);
      if (d < minPDist) {
        minPDist = d;
        seekPickup = p;
      }
    }
  }

  let moveX = brain.strafeDir;
  let jumpJustPressed = false;
  let jetpackHeld = false;
  let crouchHeld = false;
  let aimAngle = bot.aimAngle;
  let shootHeld = false;
  let shootJustPressed = false;
  let grenadeJustPressed = false;
  let reloadJustPressed = false;
  let switchWeaponJustPressed = false;

  const activeSlot = bot.weapons[bot.activeSlot];
  const weaponSpec = getWeaponSpec(activeSlot.weaponId);

  if (activeSlot.mag === 0 && !bot.reloading) {
    if (activeSlot.reserve > 0) {
      reloadJustPressed = true;
    } else {
      switchWeaponJustPressed = true;
    }
  }

  if (seekPickup) {
    const dx = seekPickup.x - bx;
    const dy = seekPickup.y - by;
    moveX = dx > 12 ? 1 : dx < -12 ? -1 : 0;
    if (dy < -40 && bot.fuel > 25) {
      jetpackHeld = true;
    }
    if (dy < -25 && bot.onGround) {
      jumpJustPressed = true;
    }
  } else if (target) {
    const tx = target.x + target.w * 0.5;
    const ty = target.y + target.h * 0.4;
    const dx = tx - bx;
    const dy = ty - by;
    const dist = Math.hypot(dx, dy);
    const los = hasLineOfSight(bx, by, tx, ty, map);

    // Archetype preferred range
    const archetype = bot.botArchetype ?? 'skirmisher';
    let preferredDist = 360;
    if (archetype === 'rusher') preferredDist = 170;
    else if (archetype === 'sniper') preferredDist = 680;
    else if (archetype === 'heavy') preferredDist = 290;

    if (dist > preferredDist + 80) {
      moveX = dx > 0 ? 1 : -1;
    } else if (dist < preferredDist - 80) {
      moveX = dx > 0 ? -1 : 1;
    } else {
      moveX = brain.strafeDir * 0.7;
    }

    // Jump / Jetpack navigation
    if (brain.stuckTimer > 0.45) {
      if (bot.onGround) jumpJustPressed = true;
      if (bot.fuel > 20) brain.jetpackBurstTimer = 0.55;
      brain.strafeDir = brain.strafeDir === 1 ? -1 : 1;
      brain.stuckTimer = 0;
    }

    if (dy < -75 && bot.fuel > 22 && Math.random() < 0.08) {
      brain.jetpackBurstTimer = 0.45;
    }
    if (dy < -45 && bot.onGround && Math.random() < 0.08) {
      jumpJustPressed = true;
    }
    if (brain.jetpackBurstTimer > 0 && bot.fuel > 5) {
      jetpackHeld = true;
    }

    // Occasional tactical crouch when sniper or taking cover
    if (archetype === 'sniper' && los && dist > 380 && bot.onGround) {
      crouchHeld = true;
      moveX = 0;
    }

    // Predictive lead for projectile
    const leadT = Math.min(0.45, dist / Math.max(400, weaponSpec.projectileSpeed));
    const aimX = tx + target.vx * leadT * 0.55;
    const aimY = ty + target.vy * leadT * 0.35;
    aimAngle = Math.atan2(aimY - by, aimX - bx) + brain.aimErrorOffset;

    if (los && dist <= weaponSpec.range * 1.05) {
      if (Math.random() < tuning.fireProb) {
        shootHeld = true;
        shootJustPressed = true;
      }
    }

    // Throw grenade if clustered or behind low cover
    if (
      bot.grenades > 0 &&
      brain.grenadeCooldown <= 0 &&
      dist > 180 &&
      dist < 560 &&
      Math.random() < tuning.grenadeProb * dt * 2
    ) {
      grenadeJustPressed = true;
      brain.grenadeCooldown = 4.5 + Math.random() * 4;
    }
  } else {
    // Roam gently
    if (bot.onGround && Math.random() < 0.01) {
      jumpJustPressed = true;
    }
    aimAngle = brain.strafeDir >= 0 ? 0 : Math.PI;
  }

  // Keep away from world borders
  if (bx < 120) moveX = 1;
  else if (bx > map.width - 120) moveX = -1;

  return {
    moveX,
    jumpHeld: jumpJustPressed,
    jumpJustPressed,
    jetpackHeld,
    crouchHeld,
    aimAngle,
    shootHeld,
    shootJustPressed,
    reloadJustPressed,
    grenadeJustPressed,
    switchWeaponJustPressed,
  };
}
