import type {
  MapDefinition,
  PickupEntity,
  SoldierState,
  WeaponId,
} from './types';
import type { ArenaSimulation } from './simulation';
import { getWeaponSpec } from './weapons';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  maxAge: number;
  gravity: number;
}

const PARTICLE_POOL_SIZE = 280;

export interface CameraState {
  x: number;
  y: number;
}

export class ArenaRenderer {
  private particles: Particle[] = [];
  private particleCursor = 0;
  private stars: Array<{ x: number; y: number; r: number; alpha: number }> = [];

  constructor() {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        color: '#F59E0B',
        age: 0,
        maxAge: 0.4,
        gravity: 0,
      });
    }
    for (let i = 0; i < 90; i++) {
      this.stars.push({
        x: Math.random() * 2400,
        y: Math.random() * 900,
        r: 1 + Math.random() * 2,
        alpha: 0.35 + Math.random() * 0.65,
      });
    }
  }

  spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    maxAge: number,
    gravity = 0
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.color = color;
    p.age = 0;
    p.maxAge = maxAge;
    p.gravity = gravity;
  }

  emitFrameParticles(sim: ArenaSimulation, dt: number): void {
    // Update existing particles in place
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // Jetpack exhaust puffs
    for (const s of sim.soldiers) {
      if (s.alive && s.jetpacking && Math.random() < 0.75) {
        const backX = s.x + s.w * 0.5 - s.facing * 14;
        const backY = s.y + s.h * 0.65;
        this.spawnParticle(
          backX + (Math.random() - 0.5) * 6,
          backY,
          -s.facing * (35 + Math.random() * 45),
          90 + Math.random() * 90,
          4 + Math.random() * 4,
          Math.random() < 0.45 ? '#FB923C' : '#E2E8F0',
          0.28 + Math.random() * 0.15,
          -40
        );
      }
    }

    // Rocket trails
    for (const proj of sim.projectiles) {
      if (proj.explosiveRadius > 0 && Math.random() < 0.85) {
        this.spawnParticle(
          proj.x,
          proj.y,
          (Math.random() - 0.5) * 30,
          (Math.random() - 0.5) * 30,
          5 + Math.random() * 4,
          '#CBD5E1',
          0.35,
          -20
        );
      }
    }

    // Explosion debris burst (when age is very fresh)
    for (const exp of sim.explosions) {
      if (exp.age < 0.03) {
        for (let i = 0; i < 16; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 90 + Math.random() * 340;
          this.spawnParticle(
            exp.x,
            exp.y,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd - 60,
            4 + Math.random() * 6,
            i % 3 === 0 ? '#FEF08A' : i % 3 === 1 ? '#F97316' : '#EF4444',
            0.35 + Math.random() * 0.25,
            420
          );
        }
      }
    }
  }

  renderSingleViewport(
    ctx: CanvasRenderingContext2D,
    sim: ArenaSimulation,
    camera: CameraState,
    viewW: number,
    viewH: number,
    focusSoldierId: string | null,
    shakeEnabled: boolean,
    cursorWorld?: { x: number; y: number } | null
  ): void {
    this.renderViewportRect(
      ctx,
      sim,
      camera,
      0,
      0,
      viewW,
      viewH,
      focusSoldierId,
      shakeEnabled,
      cursorWorld
    );
  }

  renderSplitScreen(
    ctx: CanvasRenderingContext2D,
    sim: ArenaSimulation,
    cam1: CameraState,
    cam2: CameraState,
    viewW: number,
    viewH: number,
    p1Id: string,
    p2Id: string,
    shakeEnabled: boolean
  ): void {
    const halfW = Math.floor(viewW / 2);
    this.renderViewportRect(ctx, sim, cam1, 0, 0, halfW, viewH, p1Id, shakeEnabled, null);
    this.renderViewportRect(
      ctx,
      sim,
      cam2,
      halfW,
      0,
      viewW - halfW,
      viewH,
      p2Id,
      shakeEnabled,
      null
    );

    // Split screen divider
    ctx.save();
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(halfW - 3, 0, 6, viewH);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(halfW - 1, 0, 2, viewH);
    ctx.restore();
  }

  private renderViewportRect(
    ctx: CanvasRenderingContext2D,
    sim: ArenaSimulation,
    camera: CameraState,
    vx: number,
    vy: number,
    vw: number,
    vh: number,
    focusSoldierId: string | null,
    shakeEnabled: boolean,
    cursorWorld?: { x: number; y: number } | null
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, vy, vw, vh);
    ctx.clip();

    // Camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (shakeEnabled && sim.cameraTrauma > 0.01) {
      const mag = sim.cameraTrauma * sim.cameraTrauma * 16;
      shakeX = (Math.random() - 0.5) * 2 * mag;
      shakeY = (Math.random() - 0.5) * 2 * mag;
    }

    const camX = Math.max(0, Math.min(sim.map.width - vw, camera.x)) + shakeX;
    const camY = Math.max(0, Math.min(sim.map.height - vh, camera.y)) + shakeY;

    // 1. Background sky & parallax props
    this.drawBackdrop(ctx, sim.map, vx, vy, vw, vh, camX, camY);

    ctx.save();
    ctx.translate(vx - camX, vy - camY);

    // 2. One-way platforms
    for (const plat of sim.map.platforms) {
      this.drawPlatform(ctx, plat, sim.map);
    }

    // 3. Solid blocks (ground, bunkers, crates, sandbags)
    for (const solid of sim.map.solids) {
      this.drawSolid(ctx, solid, sim.map);
    }

    // 4. Pickups
    for (const pk of sim.pickups) {
      if (pk.active) this.drawPickup(ctx, pk);
    }

    // 5. Soldiers
    const focusSoldier = focusSoldierId
      ? sim.soldiers.find((s) => s.id === focusSoldierId) ?? null
      : null;

    for (const s of sim.soldiers) {
      if (!s.alive && s.koTimer <= 0) continue;
      // If enemy is crouched inside a hiding zone, dim visibility unless close to local player
      let stealthAlpha = 1;
      if (s.hiddenInZone && focusSoldier && s.id !== focusSoldier.id) {
        const sameTeam =
          (sim.config.mode === 'single_tdm' ||
            sim.config.mode === 'local_tdm' ||
            sim.config.mode === 'online_tdm' ||
            sim.config.mode === 'survival') &&
          s.team === focusSoldier.team;
        if (!sameTeam) {
          const d = Math.hypot(s.x - focusSoldier.x, s.y - focusSoldier.y);
          stealthAlpha = d < 200 ? 0.55 : 0.14;
        } else {
          stealthAlpha = 0.65;
        }
      } else if (s.hiddenInZone) {
        stealthAlpha = 0.65;
      }
      this.drawSoldier(ctx, s, stealthAlpha, s.id === focusSoldierId);
    }

    // 6. Hiding Zones (drawn partially over soldiers so bushes/tents conceal them!)
    for (const hz of sim.map.hidingZones) {
      this.drawHidingZone(ctx, hz, sim.map);
    }

    // 7. Projectiles & Trails
    for (const p of sim.projectiles) {
      this.drawProjectile(ctx, p.x, p.y, p.prevX, p.prevY, p.vx, p.vy, p.weaponId, p.color);
    }

    // 8. Grenades
    for (const g of sim.grenades) {
      this.drawGrenade(ctx, g.x, g.y, g.fuse);
    }

    // 9. Muzzle Flashes
    for (const m of sim.muzzleFlashes) {
      const alpha = 1 - m.age / m.maxAge;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(0, -m.size * 0.45);
      ctx.lineTo(m.size * 1.4, 0);
      ctx.lineTo(0, m.size * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(0, 0, m.size * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 10. Pooled Particles
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const t = 1 - p.age / p.maxAge;
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * t), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 11. Explosions
    for (const exp of sim.explosions) {
      const t = exp.age / exp.maxAge;
      const r = exp.radius * (0.35 + 0.75 * Math.sin(t * Math.PI * 0.6));
      ctx.save();
      // Shockwave ring
      ctx.globalAlpha = (1 - t) * 0.85;
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 6 * (1 - t);
      ctx.beginPath();
      ctx.arc(exp.x, exp.y, r, 0, Math.PI * 2);
      ctx.stroke();

      // Inner cartoon blast
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.fillStyle = t < 0.35 ? '#FEF08A' : '#F97316';
      ctx.beginPath();
      ctx.arc(exp.x, exp.y, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // 12. Floating Damage / Pickup Texts
    ctx.font = '700 15px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    for (const ft of sim.floatingTexts) {
      const alpha = 1 - ft.age / ft.maxAge;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#0F172A';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 13. Custom Aim Reticle in world space (for desktop mouse)
    if (cursorWorld && focusSoldier && focusSoldier.alive) {
      ctx.save();
      ctx.translate(cursorWorld.x, cursorWorld.y);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(-7, 0);
      ctx.moveTo(7, 0);
      ctx.lineTo(16, 0);
      ctx.moveTo(0, -16);
      ctx.lineTo(0, -7);
      ctx.moveTo(0, 7);
      ctx.lineTo(0, 16);
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore(); // end world transform

    // 14. Peripheral Low-HP Vignette
    if (focusSoldier && focusSoldier.alive && focusSoldier.hp <= 30) {
      const pulse = 0.25 + 0.15 * Math.sin(Date.now() * 0.01);
      const grad = ctx.createRadialGradient(
        vx + vw / 2,
        vy + vh / 2,
        vw * 0.28,
        vx + vw / 2,
        vy + vh / 2,
        vw * 0.65
      );
      grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
      grad.addColorStop(1, `rgba(220, 38, 38, ${pulse})`);
      ctx.fillStyle = grad;
      ctx.fillRect(vx, vy, vw, vh);
    }

    ctx.restore(); // end viewport clip
  }

  private drawBackdrop(
    ctx: CanvasRenderingContext2D,
    map: MapDefinition,
    vx: number,
    vy: number,
    vw: number,
    vh: number,
    camX: number,
    camY: number
  ): void {
    const grad = ctx.createLinearGradient(vx, vy, vx, vy + vh);
    grad.addColorStop(0, map.palette.skyTop);
    grad.addColorStop(1, map.palette.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(vx, vy, vw, vh);

    if (map.id === 'space_station') {
      // Starfield & distant ringed planet
      ctx.save();
      for (const st of this.stars) {
        const sx = vx + ((st.x - camX * 0.12) % vw + vw) % vw;
        const sy = vy + ((st.y - camY * 0.12) % vh + vh) % vh;
        ctx.globalAlpha = st.alpha;
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.85;
      const px = vx + vw * 0.72 - camX * 0.08;
      const py = vy + vh * 0.28;
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.arc(px, py, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(px, py, 125, 22, -0.22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (map.id === 'desert_base') {
      // Sun + distant mesas
      ctx.save();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(vx + vw * 0.78 - camX * 0.05, vy + vh * 0.22, 54, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#D97706';
      ctx.globalAlpha = 0.35;
      const offset = -camX * 0.2;
      ctx.beginPath();
      ctx.moveTo(vx, vy + vh);
      for (let x = -200; x <= vw + 400; x += 260) {
        ctx.lineTo(vx + x + (offset % 260), vy + vh * 0.68);
        ctx.lineTo(vx + x + 90 + (offset % 260), vy + vh * 0.56);
        ctx.lineTo(vx + x + 190 + (offset % 260), vy + vh * 0.68);
      }
      ctx.lineTo(vx + vw, vy + vh);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (map.id === 'jungle_battlefield') {
      // Lush canopy silhouettes
      ctx.save();
      ctx.fillStyle = '#065F46';
      ctx.globalAlpha = 0.38;
      const offset = -camX * 0.22;
      for (let x = -120; x <= vw + 240; x += 180) {
        const cx = vx + x + (offset % 180);
        ctx.beginPath();
        ctx.arc(cx, vy + vh * 0.74, 95, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (map.id === 'military_camp') {
      // Distant radio towers & hills
      ctx.save();
      ctx.fillStyle = '#334155';
      ctx.globalAlpha = 0.4;
      const offset = -camX * 0.18;
      for (let x = -100; x <= vw + 300; x += 320) {
        const bx = vx + x + (offset % 320);
        ctx.fillRect(bx, vy + vh * 0.58, 70, vh * 0.42);
        ctx.fillRect(bx + 30, vy + vh * 0.42, 8, vh * 0.18);
      }
      ctx.restore();
    }
  }

  private drawSolid(
    ctx: CanvasRenderingContext2D,
    s: MapDefinition['solids'][number],
    map: MapDefinition
  ): void {
    ctx.save();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = map.palette.groundStroke;

    if (s.kind === 'crate') {
      ctx.fillStyle = '#B45309';
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2;
      ctx.strokeRect(s.x + 6, s.y + 6, s.w - 12, s.h - 12);
      ctx.beginPath();
      ctx.moveTo(s.x + 6, s.y + 6);
      ctx.lineTo(s.x + s.w - 6, s.y + s.h - 6);
      ctx.stroke();
    } else if (s.kind === 'sandbag') {
      ctx.fillStyle = '#D6B17E';
      ctx.beginPath();
      ctx.roundRect(s.x, s.y, s.w, s.h, 10);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.x + 4, s.y + s.h * 0.5);
      ctx.lineTo(s.x + s.w - 4, s.y + s.h * 0.5);
      ctx.stroke();
    } else {
      ctx.fillStyle = map.palette.groundFill;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      // Top surface trim
      if (s.kind === 'ground' || s.kind === 'bunker' || s.kind === 'rock' || s.kind === 'metal') {
        ctx.fillStyle = map.palette.groundTop;
        ctx.fillRect(s.x, s.y, s.w, Math.min(14, s.h));
      }
      ctx.strokeRect(s.x, s.y, s.w, s.h);
    }
    ctx.restore();
  }

  private drawPlatform(
    ctx: CanvasRenderingContext2D,
    p: MapDefinition['platforms'][number],
    map: MapDefinition
  ): void {
    ctx.save();
    ctx.fillStyle = map.palette.platformFill;
    ctx.strokeStyle = map.palette.platformStroke;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, 6);
    ctx.fill();
    ctx.stroke();
    // Highlight lip
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(p.x + 6, p.y + 3, p.w - 12, 4);
    ctx.restore();
  }

  private drawHidingZone(
    ctx: CanvasRenderingContext2D,
    hz: MapDefinition['hidingZones'][number],
    map: MapDefinition
  ): void {
    ctx.save();
    ctx.fillStyle = map.palette.hidingFill;
    ctx.strokeStyle = map.palette.hidingStroke;
    ctx.lineWidth = 2.5;

    if (hz.kind === 'bush') {
      const cx = hz.x + hz.w / 2;
      const by = hz.y + hz.h;
      ctx.beginPath();
      ctx.arc(hz.x + hz.w * 0.25, by - 32, 34, 0, Math.PI * 2);
      ctx.arc(cx, by - 48, 42, 0, Math.PI * 2);
      ctx.arc(hz.x + hz.w * 0.75, by - 32, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hz.kind === 'vent') {
      ctx.beginPath();
      ctx.roundRect(hz.x, hz.y, hz.w, hz.h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
      for (let y = hz.y + 18; y < hz.y + hz.h - 10; y += 18) {
        ctx.beginPath();
        ctx.moveTo(hz.x + 14, y);
        ctx.lineTo(hz.x + hz.w - 14, y);
        ctx.stroke();
      }
    } else {
      // Camo tarp / tent
      ctx.beginPath();
      ctx.moveTo(hz.x, hz.y + hz.h);
      ctx.lineTo(hz.x + 18, hz.y + 8);
      ctx.lineTo(hz.x + hz.w - 18, hz.y + 8);
      ctx.lineTo(hz.x + hz.w, hz.y + hz.h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pk: PickupEntity): void {
    const bob = Math.sin(pk.bobPhase) * 4;
    const py = pk.y + bob;
    ctx.save();
    ctx.translate(pk.x, py);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0F172A';

    if (pk.kind === 'health') {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(-14, -14, 28, 28, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-3, -9, 6, 18);
      ctx.fillRect(-9, -3, 18, 6);
    } else if (pk.kind === 'fuel') {
      ctx.fillStyle = '#0EA5E9';
      ctx.beginPath();
      ctx.roundRect(-12, -14, 24, 28, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#BAE6FD';
      ctx.fillRect(-6, -6, 12, 12);
    } else if (pk.kind === 'ammo') {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.roundRect(-14, -12, 28, 24, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-8, -4, 4, 8);
      ctx.fillRect(-2, -4, 4, 8);
      ctx.fillRect(4, -4, 4, 8);
    } else {
      // Weapon crate
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.roundRect(-18, -12, 36, 24, 6);
      ctx.fill();
      ctx.strokeStyle = '#F59E0B';
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        pk.weaponId ? getWeaponSpec(pk.weaponId).shortName : 'GUN',
        0,
        4
      );
    }
    ctx.restore();
  }

  private drawSoldier(
    ctx: CanvasRenderingContext2D,
    s: SoldierState,
    alpha: number,
    isFocusedLocal: boolean
  ): void {
    ctx.save();
    ctx.globalAlpha = s.alive ? alpha : Math.max(0, s.koTimer / 0.45);

    const cx = s.x + s.w * 0.5;
    const bottomY = s.y + s.h;

    ctx.translate(cx, bottomY);
    if (!s.alive) {
      const t = 1 - s.koTimer / 0.45;
      ctx.rotate(s.koVelAngle * t * 1.45);
    }
    ctx.scale(s.scaleX, s.scaleY);

    const bodyH = s.crouching ? 24 : 34;
    const bodyW = 24;
    const isHit = s.hitFlashTimer > 0;
    const outfit = isHit ? '#FFFFFF' : s.customization.outfitColor;
    const accent = isHit ? '#FFFFFF' : s.customization.accentColor;

    // Spawn shield aura
    if (s.spawnShieldTimer > 0 && s.alive) {
      ctx.save();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.globalAlpha *= 0.65;
      ctx.beginPath();
      ctx.ellipse(0, -s.h / 2, 24, s.h * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Jetpack behind back
    ctx.save();
    ctx.fillStyle = isHit ? '#FFFFFF' : s.customization.jetpackColor;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    const jpX = -s.facing * 13;
    ctx.beginPath();
    ctx.roundRect(jpX - 5, -bodyH - 4, 10, 22, 4);
    ctx.fill();
    ctx.stroke();

    if (s.jetpacking && s.alive) {
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(jpX - 4, -bodyH + 18);
      ctx.lineTo(jpX + 4, -bodyH + 18);
      ctx.lineTo(jpX, -bodyH + 30 + Math.random() * 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Animated boots / legs
    const legSwing = s.onGround ? Math.sin(s.walkCycle) * 7 : 4 * s.facing;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0F172A';
    ctx.fillStyle = '#1E293B';
    // Back leg
    ctx.beginPath();
    ctx.roundRect(-8 - legSwing * 0.6, -11, 10, 11, 4);
    ctx.fill();
    ctx.stroke();
    // Front leg
    ctx.beginPath();
    ctx.roundRect(-2 + legSwing * 0.6, -11, 10, 11, 4);
    ctx.fill();
    ctx.stroke();

    // Torso
    ctx.fillStyle = outfit;
    ctx.beginPath();
    ctx.roundRect(-bodyW / 2, -bodyH - 8, bodyW, bodyH, 8);
    ctx.fill();
    ctx.stroke();

    // Camo detail on torso
    if (!isHit && s.customization.camo !== 'solid') {
      ctx.fillStyle = accent;
      ctx.globalAlpha *= 0.45;
      if (s.customization.camo === 'stripes') {
        ctx.fillRect(-bodyW / 2 + 3, -bodyH, bodyW - 6, 4);
        ctx.fillRect(-bodyW / 2 + 3, -bodyH + 10, bodyW - 6, 4);
      } else {
        ctx.beginPath();
        ctx.arc(-4, -bodyH + 6, 4, 0, Math.PI * 2);
        ctx.arc(5, -bodyH + 15, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = s.alive ? alpha : Math.max(0, s.koTimer / 0.45);
    }

    // Head
    const headY = -bodyH - 19;
    ctx.fillStyle = isHit ? '#FFFFFF' : s.customization.skinTone;
    ctx.beginPath();
    ctx.arc(0, headY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes (facing direction)
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(s.facing * 5, headY - 1, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Helmet / Headgear
    if (!isHit) {
      const helmet = s.customization.helmet;
      ctx.fillStyle = outfit;
      if (helmet === 'tactical') {
        ctx.beginPath();
        ctx.arc(0, headY - 3, 14, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (helmet === 'visor') {
        ctx.beginPath();
        ctx.arc(0, headY - 2, 14, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(s.facing > 0 ? 1 : -12, headY - 5, 11, 6);
        ctx.strokeRect(s.facing > 0 ? 1 : -12, headY - 5, 11, 6);
      } else if (helmet === 'bandana') {
        ctx.fillStyle = accent;
        ctx.fillRect(-13, headY - 10, 26, 6);
        ctx.strokeRect(-13, headY - 10, 26, 6);
      } else if (helmet === 'space') {
        ctx.strokeStyle = '#E2E8F0';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.beginPath();
        ctx.arc(0, headY, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (helmet === 'goggles') {
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(-13, headY - 11, 26, 6);
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(s.facing * 5, headY - 8, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Articulated Weapon Arm
    if (s.alive) {
      const weaponId = s.weapons[s.activeSlot].weaponId;
      ctx.save();
      ctx.translate(0, -bodyH + 6);
      ctx.rotate(s.aimAngle);
      if (Math.cos(s.aimAngle) < 0) {
        ctx.scale(1, -1);
      }
      ctx.translate(-s.recoilOffset, 0);
      this.drawWeaponSprite(ctx, weaponId);
      ctx.restore();
    }

    ctx.restore();

    // Overhead Nameplate & Health Bar
    if (s.alive) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const barW = 42;
      const barH = 5;
      const bx = s.x + s.w / 2 - barW / 2;
      const by = s.y - 22;

      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#0F172A';
      ctx.strokeText(s.name, s.x + s.w / 2, by - 4);
      ctx.fillStyle = isFocusedLocal
        ? '#FACC15'
        : s.team === 0
          ? '#60A5FA'
          : '#F87171';
      ctx.fillText(s.name, s.x + s.w / 2, by - 4);

      ctx.fillStyle = '#0F172A';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      const hpRatio = Math.max(0, s.hp / s.maxHp);
      ctx.fillStyle = hpRatio > 0.45 ? '#10B981' : hpRatio > 0.2 ? '#F59E0B' : '#EF4444';
      ctx.fillRect(bx, by, barW * hpRatio, barH);
      ctx.restore();
    }
  }

  private drawWeaponSprite(ctx: CanvasRenderingContext2D, id: WeaponId): void {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    if (id === 'pistol') {
      ctx.fillStyle = '#64748B';
      ctx.fillRect(6, -4, 15, 6);
      ctx.strokeRect(6, -4, 15, 6);
    } else if (id === 'shotgun') {
      ctx.fillStyle = '#92400E';
      ctx.fillRect(2, -3, 12, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(10, -5, 18, 6);
      ctx.strokeRect(10, -5, 18, 6);
    } else if (id === 'sniper_rifle') {
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(2, -3, 34, 5);
      ctx.strokeRect(2, -3, 34, 5);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(12, -8, 10, 4);
    } else if (id === 'rocket_launcher') {
      ctx.fillStyle = '#3F6212';
      ctx.fillRect(-4, -6, 32, 11);
      ctx.strokeRect(-4, -6, 32, 11);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(24, -5, 6, 9);
    } else if (id === 'machine_gun') {
      ctx.fillStyle = '#065F46';
      ctx.fillRect(2, -5, 28, 9);
      ctx.strokeRect(2, -5, 28, 9);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(10, 4, 8, 7);
    } else {
      // Assault rifle
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, -4, 24, 6);
      ctx.strokeRect(2, -4, 24, 6);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(12, 2, 5, 7);
    }
  }

  private drawProjectile(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    prevX: number,
    prevY: number,
    vx: number,
    vy: number,
    weaponId: WeaponId,
    color: string
  ): void {
    ctx.save();
    if (weaponId === 'rocket_launcher') {
      const ang = Math.atan2(vy, vx);
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = '#EF4444';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-10, -4, 20, 8, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(-11, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Glowing bullet trail
      ctx.strokeStyle = color;
      ctx.lineWidth = weaponId === 'sniper_rifle' ? 4 : 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(prevX, prevY);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(x, y, weaponId === 'sniper_rifle' ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawGrenade(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    fuse: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#3F6212';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Blinking fuse LED
    const blink = Math.sin(fuse * 24) > 0;
    ctx.fillStyle = blink ? '#EF4444' : '#FEF08A';
    ctx.beginPath();
    ctx.arc(0, -5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
