import type {
  GrenadeEntity,
  MapDefinition,
  PlayerInputState,
  Rect,
  SoldierState,
} from './types';

export const BASE_GRAVITY = 1520;
export const MOVE_ACCEL = 2800;
export const AIR_ACCEL = 1900;
export const MAX_RUN_SPEED = 360;
export const CROUCH_SPEED_MULT = 0.52;
export const JUMP_VELOCITY = -620;
export const JETPACK_THRUST = 2350;
export const MAX_JETPACK_UP_SPEED = -420;
export const JETPACK_BURN_RATE = 38; // fuel/sec
export const JETPACK_REGEN_GROUND = 42;
export const JETPACK_REGEN_AIR = 14;
export const STAND_HEIGHT = 56;
export const CROUCH_HEIGHT = 38;
export const SOLDIER_WIDTH = 34;

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function pointInRect(px: number, py: number, r: Rect): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

/**
 * Ray/segment vs AABB intersection. Returns t in [0, 1] or null.
 */
export function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r: Rect
): { t: number; hitX: number; hitY: number } | null {
  const dx = x2 - x1;
  const dy = y2 - y1;

  let tmin = 0;
  let tmax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (x1 < r.x || x1 > r.x + r.w) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (r.x - x1) * invD;
    let t2 = (r.x + r.w - x1) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (y1 < r.y || y1 > r.y + r.h) return null;
  } else {
    const invD = 1 / dy;
    let t1 = (r.y - y1) * invD;
    let t2 = (r.y + r.h - y1) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return {
    t: tmin,
    hitX: x1 + dx * tmin,
    hitY: y1 + dy * tmin,
  };
}

export function isSoldierInHidingZone(soldier: SoldierState, map: MapDefinition): boolean {
  if (!soldier.alive || !soldier.crouching) return false;
  const cx = soldier.x + soldier.w * 0.5;
  const cy = soldier.y + soldier.h * 0.5;
  for (const zone of map.hidingZones) {
    if (pointInRect(cx, cy, zone)) {
      return true;
    }
  }
  return false;
}

export function resolveSoldierMovement(
  s: SoldierState,
  input: PlayerInputState,
  map: MapDefinition,
  dt: number
): void {
  const gravity = BASE_GRAVITY * map.gravityScale;

  // Crouch height adjustment (anchor bottom)
  const wantCrouch = input.crouchHeld;
  const prevBottom = s.y + s.h;
  if (wantCrouch && !s.crouching) {
    s.crouching = true;
    s.h = CROUCH_HEIGHT;
    s.y = prevBottom - s.h;
  } else if (!wantCrouch && s.crouching) {
    // Check headroom before standing
    const testRect: Rect = { x: s.x, y: prevBottom - STAND_HEIGHT, w: s.w, h: STAND_HEIGHT };
    let blocked = false;
    for (const solid of map.solids) {
      if (rectsOverlap(testRect, solid)) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      s.crouching = false;
      s.h = STAND_HEIGHT;
      s.y = prevBottom - s.h;
    }
  }

  // Horizontal movement
  const maxSpd = MAX_RUN_SPEED * (s.crouching ? CROUCH_SPEED_MULT : 1);
  const targetVx = Math.max(-1, Math.min(1, input.moveX)) * maxSpd;
  const accel = s.onGround ? MOVE_ACCEL : AIR_ACCEL;

  if (s.vx < targetVx) {
    s.vx = Math.min(targetVx, s.vx + accel * dt);
  } else if (s.vx > targetVx) {
    s.vx = Math.max(targetVx, s.vx - accel * dt);
  }

  // Aim facing
  const cosAim = Math.cos(input.aimAngle);
  if (Math.abs(cosAim) > 0.08) {
    s.facing = cosAim >= 0 ? 1 : -1;
  }
  s.aimAngle = input.aimAngle;

  // Coyote & jump buffer
  if (s.onGround) {
    s.coyoteTimer = 0.1;
  } else {
    s.coyoteTimer = Math.max(0, s.coyoteTimer - dt);
  }

  if (input.jumpJustPressed) {
    s.jumpBufferTimer = 0.12;
  } else {
    s.jumpBufferTimer = Math.max(0, s.jumpBufferTimer - dt);
  }

  // Jump execution (drop-through if crouching on one-way platform)
  if (s.jumpBufferTimer > 0 && s.coyoteTimer > 0) {
    if (s.crouching && s.onGround) {
      // Check if standing on a one-way platform rather than solid
      let onSolid = false;
      const footCheck: Rect = { x: s.x + 2, y: s.y + s.h, w: s.w - 4, h: 3 };
      for (const solid of map.solids) {
        if (rectsOverlap(footCheck, solid)) {
          onSolid = true;
          break;
        }
      }
      if (!onSolid) {
        s.y += 6;
        s.onGround = false;
        s.coyoteTimer = 0;
        s.jumpBufferTimer = 0;
      } else {
        s.vy = JUMP_VELOCITY;
        s.onGround = false;
        s.coyoteTimer = 0;
        s.jumpBufferTimer = 0;
        s.scaleX = 0.84;
        s.scaleY = 1.18;
      }
    } else {
      s.vy = JUMP_VELOCITY;
      s.onGround = false;
      s.coyoteTimer = 0;
      s.jumpBufferTimer = 0;
      s.scaleX = 0.84;
      s.scaleY = 1.18;
    }
  }

  // Variable jump cut
  if (!input.jumpHeld && !input.jetpackHeld && s.vy < -180) {
    s.vy *= Math.pow(0.45, dt * 12);
  }

  // Jetpack thrust & fuel
  s.jetpacking = false;
  if (input.jetpackHeld && s.fuel > 1) {
    s.jetpacking = true;
    s.vy -= JETPACK_THRUST * dt;
    if (s.vy < MAX_JETPACK_UP_SPEED) {
      s.vy = MAX_JETPACK_UP_SPEED;
    }
    s.onGround = false;
    s.fuel = Math.max(0, s.fuel - JETPACK_BURN_RATE * dt);
  } else {
    const regen = s.onGround ? JETPACK_REGEN_GROUND : JETPACK_REGEN_AIR;
    s.fuel = Math.min(s.maxFuel, s.fuel + regen * dt);
  }

  // Gravity
  s.vy = Math.min(980, s.vy + gravity * dt);

  // Move X + collide solids
  s.x += s.vx * dt;
  const rectX: Rect = { x: s.x, y: s.y, w: s.w, h: s.h };
  for (const solid of map.solids) {
    if (rectsOverlap(rectX, solid)) {
      if (s.vx > 0) {
        s.x = solid.x - s.w;
      } else if (s.vx < 0) {
        s.x = solid.x + solid.w;
      }
      s.vx = 0;
      rectX.x = s.x;
    }
  }

  // Move Y + collide solids and one-way platforms
  const oldBottom = s.y + s.h;
  const wasOnGround = s.onGround;
  s.y += s.vy * dt;
  s.onGround = false;

  const rectY: Rect = { x: s.x, y: s.y, w: s.w, h: s.h };
  for (const solid of map.solids) {
    if (rectsOverlap(rectY, solid)) {
      if (s.vy >= 0) {
        s.y = solid.y - s.h;
        if (!wasOnGround && s.vy > 240) {
          s.scaleX = 1.22;
          s.scaleY = 0.78;
        }
        s.vy = 0;
        s.onGround = true;
      } else if (s.vy < 0) {
        s.y = solid.y + solid.h;
        s.vy = 0;
      }
      rectY.y = s.y;
    }
  }

  // One-way platforms (only when falling and oldBottom <= plat.y + 6)
  if (s.vy >= 0 && !(s.crouching && input.jumpJustPressed)) {
    for (const plat of map.platforms) {
      if (
        s.x + s.w > plat.x + 2 &&
        s.x < plat.x + plat.w - 2 &&
        oldBottom <= plat.y + 8 &&
        s.y + s.h >= plat.y
      ) {
        s.y = plat.y - s.h;
        if (!wasOnGround && s.vy > 240) {
          s.scaleX = 1.18;
          s.scaleY = 0.82;
        }
        s.vy = 0;
        s.onGround = true;
        break;
      }
    }
  }

  // Walk cycle synced to distance
  if (s.onGround && Math.abs(s.vx) > 15) {
    s.walkCycle += (Math.abs(s.vx) * dt) / 22;
  }

  // Damped squash/stretch recovery
  s.scaleX += (1 - s.scaleX) * Math.min(1, dt * 14);
  s.scaleY += (1 - s.scaleY) * Math.min(1, dt * 14);

  // Hiding check
  s.hiddenInZone = isSoldierInHidingZone(s, map);
}

export function stepGrenadePhysics(
  g: GrenadeEntity,
  map: MapDefinition,
  dt: number
): boolean {
  const gravity = BASE_GRAVITY * map.gravityScale * 0.85;
  g.vy += gravity * dt;

  const r = 8;
  // Move X
  g.x += g.vx * dt;
  const gRectX: Rect = { x: g.x - r, y: g.y - r, w: r * 2, h: r * 2 };
  for (const solid of map.solids) {
    if (rectsOverlap(gRectX, solid)) {
      if (g.vx > 0) g.x = solid.x - r;
      else g.x = solid.x + solid.w + r;
      g.vx = -g.vx * 0.58;
      break;
    }
  }

  // Move Y
  const oldY = g.y;
  g.y += g.vy * dt;
  const gRectY: Rect = { x: g.x - r, y: g.y - r, w: r * 2, h: r * 2 };
  for (const solid of map.solids) {
    if (rectsOverlap(gRectY, solid)) {
      if (g.vy > 0) {
        g.y = solid.y - r;
        g.vy = -g.vy * 0.52;
        g.vx *= 0.78;
      } else {
        g.y = solid.y + solid.h + r;
        g.vy = -g.vy * 0.5;
      }
      break;
    }
  }

  // Bounce off platforms when falling
  if (g.vy > 0) {
    for (const plat of map.platforms) {
      if (
        g.x + r > plat.x &&
        g.x - r < plat.x + plat.w &&
        oldY + r <= plat.y + 6 &&
        g.y + r >= plat.y
      ) {
        g.y = plat.y - r;
        g.vy = -g.vy * 0.5;
        g.vx *= 0.82;
        break;
      }
    }
  }

  g.fuse -= dt;
  if (g.fuse <= 0) {
    g.alive = false;
    return true; // exploded
  }
  return false;
}

export function computeExplosionFalloff(
  dist: number,
  radius: number,
  maxDamage: number
): number {
  if (dist >= radius) return 0;
  const factor = 1 - dist / radius;
  return Math.round(maxDamage * (0.35 + 0.65 * factor));
}
