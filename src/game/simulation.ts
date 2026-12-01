import { createBotBrain, computeBotInput, type BotBrainMemory } from './botAI';
import { getMap } from './maps';
import {
  CROUCH_HEIGHT,
  SOLDIER_WIDTH,
  STAND_HEIGHT,
  computeExplosionFalloff,
  rectsOverlap,
  resolveSoldierMovement,
  segmentIntersectsRect,
  stepGrenadePhysics,
} from './physics';
import { checkMatchWinner, getSurvivalWaveBudget, isTeamMode } from './rules';
import type {
  BotArchetype,
  ExplosionEvent,
  FloatingTextEvent,
  GameMode,
  GrenadeEntity,
  KillFeedItem,
  MapDefinition,
  MuzzleFlashEvent,
  PickupEntity,
  PlayerInputState,
  ProjectileState,
  Rect,
  SimulationConfig,
  SimulationSnapshot,
  SoldierCustomization,
  SoldierState,
  WeaponId,
} from './types';
import { getWeaponSpec } from './weapons';

export interface SimSoundEvent {
  type:
    | 'shoot'
    | 'explosion'
    | 'hit'
    | 'kill'
    | 'jump'
    | 'pickup'
    | 'reload'
    | 'grenade_throw';
  weaponId?: WeaponId;
  x: number;
  y: number;
}

const BOT_NAMES = [
  'Viper',
  'Maverick',
  'Ghost',
  'Tank',
  'Blaze',
  'Hawk',
  'Raptor',
  'Cobalt',
  'Striker',
  'Nomad',
];

const BOT_COLORS = [
  { outfit: '#EF4444', accent: '#FCA5A5', helmet: 'tactical' as const },
  { outfit: '#10B981', accent: '#6EE7B7', helmet: 'visor' as const },
  { outfit: '#8B5CF6', accent: '#C4B5FD', helmet: 'goggles' as const },
  { outfit: '#F97316', accent: '#FED7AA', helmet: 'bandana' as const },
  { outfit: '#06B6D4', accent: '#A5F3FC', helmet: 'space' as const },
];

export const EMPTY_INPUT: PlayerInputState = {
  moveX: 0,
  jumpHeld: false,
  jumpJustPressed: false,
  jetpackHeld: false,
  crouchHeld: false,
  aimAngle: 0,
  shootHeld: false,
  shootJustPressed: false,
  reloadJustPressed: false,
  grenadeJustPressed: false,
  switchWeaponJustPressed: false,
};

export class ArenaSimulation {
  config: SimulationConfig;
  map: MapDefinition;
  tick = 0;
  timeRemaining: number;
  matchOver = false;
  winnerText = '';
  wave = 1;
  waveBannerTimer = 0;
  survivalWaveClearedTimer = 0;
  teamScores: [number, number] = [0, 0];
  hitstopTimer = 0;
  cameraTrauma = 0;

  soldiers: SoldierState[] = [];
  projectiles: ProjectileState[] = [];
  grenades: GrenadeEntity[] = [];
  pickups: PickupEntity[] = [];
  explosions: ExplosionEvent[] = [];
  muzzleFlashes: MuzzleFlashEvent[] = [];
  floatingTexts: FloatingTextEvent[] = [];
  killFeed: KillFeedItem[] = [];
  pendingSounds: SimSoundEvent[] = [];

  private botBrains = new Map<string, BotBrainMemory>();
  private nextId = 1;

  constructor(config: SimulationConfig, skipInitialSpawn = false) {
    this.config = config;
    this.map = getMap(config.mapId);
    this.timeRemaining = config.matchDurationSec;
    if (!skipInitialSpawn) {
      this.setupMatch();
    }
  }

  private uid(prefix: string): string {
    return `${prefix}_${this.nextId++}`;
  }

  private setupMatch(): void {
    // Create pickups
    this.pickups = this.map.pickupSpots.map((spot, idx) => ({
      id: `pk_${idx}`,
      x: spot.x,
      y: spot.y,
      kind: spot.kind,
      weaponId: spot.weaponId,
      active: true,
      respawnTimer: 0,
      bobPhase: idx * 0.9,
    }));

    const mode = this.config.mode;
    const isLocal2P = mode === 'local_dm' || mode === 'local_tdm';

    if (mode === 'online_dm' || mode === 'online_tdm') {
      // Online players are added explicitly by room server
      return;
    }

    // Spawn Player 1
    this.addSoldier({
      id: 'p1',
      name: this.config.p1Customization.name || 'Ranger',
      isBot: false,
      localSlot: 1,
      team: 0,
      customization: this.config.p1Customization,
      primaryWeapon: this.config.primaryWeapon,
      secondaryWeapon: this.config.secondaryWeapon,
    });

    // Spawn Player 2 if local multiplayer
    if (isLocal2P) {
      const p2Custom: SoldierCustomization = this.config.p2Customization ?? {
        name: 'Player 2',
        outfitColor: '#EF4444',
        accentColor: '#FDE047',
        helmet: 'visor',
        camo: 'stripes',
        jetpackColor: '#FB7185',
        skinTone: '#E8B88A',
      };
      this.addSoldier({
        id: 'p2',
        name: p2Custom.name || 'Player 2',
        isBot: false,
        localSlot: 2,
        team: mode === 'local_tdm' ? 1 : 1,
        customization: p2Custom,
        primaryWeapon: this.config.primaryWeapon,
        secondaryWeapon: this.config.secondaryWeapon,
      });
    }

    // Spawn AI bots
    if (mode === 'survival') {
      this.wave = 1;
      this.waveBannerTimer = 2.5;
      this.spawnSurvivalWave(1);
    } else {
      const botTotal = this.config.botCount;
      const archetypes: BotArchetype[] = ['skirmisher', 'rusher', 'sniper', 'heavy'];
      for (let i = 0; i < botTotal; i++) {
        const team: 0 | 1 =
          mode === 'single_tdm' || mode === 'local_tdm'
            ? i % 2 === 0
              ? 1
              : 0
            : 1;
        const palette = BOT_COLORS[i % BOT_COLORS.length];
        const archetype = archetypes[i % archetypes.length];
        const botWeapon: WeaponId =
          archetype === 'sniper'
            ? 'sniper_rifle'
            : archetype === 'heavy'
              ? 'machine_gun'
              : archetype === 'rusher'
                ? 'shotgun'
                : 'assault_rifle';

        this.addSoldier({
          id: `bot_${i + 1}`,
          name: BOT_NAMES[i % BOT_NAMES.length],
          isBot: true,
          botArchetype: archetype,
          team,
          customization: {
            name: BOT_NAMES[i % BOT_NAMES.length],
            outfitColor:
              mode === 'single_tdm' || mode === 'local_tdm'
                ? team === 0
                  ? '#3B82F6'
                  : '#EF4444'
                : palette.outfit,
            accentColor: palette.accent,
            helmet: palette.helmet,
            camo: i % 2 === 0 ? 'woodland' : 'digital',
            jetpackColor: '#64748B',
            skinTone: '#F1C27D',
          },
          primaryWeapon: botWeapon,
          secondaryWeapon: 'pistol',
        });
      }
    }
  }

  private spawnSurvivalWave(wave: number): void {
    // Remove old wave bots
    this.soldiers = this.soldiers.filter((s) => !s.isBot);
    const budget = getSurvivalWaveBudget(wave);
    const archetypes: BotArchetype[] = ['rusher', 'skirmisher', 'sniper', 'heavy'];
    for (let i = 0; i < budget.botCount; i++) {
      const archetype = archetypes[(i + wave) % archetypes.length];
      const palette = BOT_COLORS[(i + wave) % BOT_COLORS.length];
      const botWeapon: WeaponId =
        archetype === 'heavy'
          ? 'machine_gun'
          : archetype === 'sniper'
            ? 'sniper_rifle'
            : archetype === 'rusher'
              ? 'shotgun'
              : 'assault_rifle';

      const bot = this.addSoldier({
        id: `wave${wave}_bot_${i + 1}`,
        name: `${BOT_NAMES[(i + wave) % BOT_NAMES.length]}`,
        isBot: true,
        botArchetype: archetype,
        team: 1,
        customization: {
          name: BOT_NAMES[(i + wave) % BOT_NAMES.length],
          outfitColor: archetype === 'heavy' ? '#DC2626' : palette.outfit,
          accentColor: palette.accent,
          helmet: archetype === 'heavy' ? 'space' : palette.helmet,
          camo: 'desert',
          jetpackColor: '#475569',
          skinTone: '#E0AC69',
        },
        primaryWeapon: botWeapon,
        secondaryWeapon: 'pistol',
      });
      bot.maxHp = Math.round(100 * budget.hpMultiplier);
      bot.hp = bot.maxHp;
      bot.ghostHp = bot.maxHp;
    }
  }

  addSoldier(opts: {
    id: string;
    name: string;
    isBot: boolean;
    botArchetype?: BotArchetype;
    localSlot?: 1 | 2;
    team: 0 | 1;
    customization: SoldierCustomization;
    primaryWeapon: WeaponId;
    secondaryWeapon: WeaponId;
  }): SoldierState {
    const sp = this.pickSpawnPoint(opts.team);
    const pSpec = getWeaponSpec(opts.primaryWeapon);
    const sSpec = getWeaponSpec(opts.secondaryWeapon);

    const soldier: SoldierState = {
      id: opts.id,
      name: opts.name,
      isBot: opts.isBot,
      botArchetype: opts.botArchetype,
      localSlot: opts.localSlot,
      team: opts.team,
      x: sp.x - SOLDIER_WIDTH / 2,
      y: sp.y - STAND_HEIGHT,
      vx: 0,
      vy: 0,
      w: SOLDIER_WIDTH,
      h: STAND_HEIGHT,
      facing: sp.x < this.map.width / 2 ? 1 : -1,
      aimAngle: sp.x < this.map.width / 2 ? 0 : Math.PI,
      onGround: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      crouching: false,
      jetpacking: false,
      hp: 100,
      maxHp: 100,
      ghostHp: 100,
      fuel: 100,
      maxFuel: 100,
      alive: true,
      respawnTimer: 0,
      spawnShieldTimer: 1.5,
      hitFlashTimer: 0,
      recoilOffset: 0,
      walkCycle: 0,
      scaleX: 1,
      scaleY: 1,
      hiddenInZone: false,
      weapons: [
        { weaponId: pSpec.id, mag: pSpec.magSize, reserve: pSpec.reserveMax },
        { weaponId: sSpec.id, mag: sSpec.magSize, reserve: sSpec.reserveMax },
      ],
      activeSlot: 0,
      grenades: 3,
      fireCooldown: 0,
      reloadTimer: 0,
      reloading: false,
      kills: 0,
      deaths: 0,
      score: 0,
      damageDealt: 0,
      customization: opts.customization,
      koTimer: 0,
      koVelAngle: 0,
    };
    this.soldiers.push(soldier);
    if (opts.isBot) {
      this.botBrains.set(soldier.id, createBotBrain());
    }
    return soldier;
  }

  removeSoldier(id: string): void {
    this.soldiers = this.soldiers.filter((s) => s.id !== id);
    this.botBrains.delete(id);
  }

  private pickSpawnPoint(team: 0 | 1): { x: number; y: number } {
    const teamBased = isTeamMode(this.config.mode);
    let candidates = this.map.spawnPoints.filter((p) =>
      teamBased ? p.team === team || p.team === 'any' : true
    );
    if (candidates.length === 0) candidates = this.map.spawnPoints;

    // Pick candidate farthest from living enemies
    let best = candidates[Math.floor(Math.random() * candidates.length)];
    let bestMinDist = -1;
    for (const c of candidates) {
      let minDist = Infinity;
      for (const s of this.soldiers) {
        if (!s.alive) continue;
        const d = Math.hypot(s.x - c.x, s.y - c.y);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        best = c;
      }
    }
    return { x: best.x, y: best.y };
  }

  step(rawDt: number, playerInputs: Record<string, PlayerInputState>): void {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.tick++;

    // Tick visual-only timers even during hitstop
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.8);
    this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);
    this.stepVisualEffects(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.matchOver) return;

    // Match timer (not countdown in survival)
    if (this.config.mode !== 'survival') {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    }

    // Step soldiers
    for (const s of this.soldiers) {
      s.ghostHp += (s.hp - s.ghostHp) * Math.min(1, dt * 4.5);
      s.hitFlashTimer = Math.max(0, s.hitFlashTimer - dt);
      s.recoilOffset = Math.max(0, s.recoilOffset - dt * 45);
      s.spawnShieldTimer = Math.max(0, s.spawnShieldTimer - dt);

      if (!s.alive) {
        s.koTimer = Math.max(0, s.koTimer - dt);
        if (s.respawnTimer > 0) {
          s.respawnTimer -= dt;
          if (s.respawnTimer <= 0) {
            this.respawnSoldier(s);
          }
        }
        continue;
      }

      const input = s.isBot
        ? computeBotInput(
            s,
            this.botBrains.get(s.id) ?? createBotBrain(),
            this.soldiers,
            this.pickups,
            this.map,
            this.config.mode,
            this.config.difficulty,
            dt
          )
        : (playerInputs[s.id] ?? EMPTY_INPUT);

      const wasOnGround = s.onGround;
      resolveSoldierMovement(s, input, this.map, dt);
      if (wasOnGround && !s.onGround && s.vy < -300) {
        this.pendingSounds.push({ type: 'jump', x: s.x, y: s.y });
      }

      this.handleSoldierCombat(s, input, dt);
    }

    // Step pickups
    this.stepPickups(dt);

    // Step projectiles
    this.stepProjectiles(dt);

    // Step grenades
    this.stepGrenades(dt);

    // Survival wave check
    if (this.config.mode === 'survival') {
      const botsRemaining = this.soldiers.some((s) => s.isBot && (s.alive || s.respawnTimer > 0));
      if (!botsRemaining) {
        this.survivalWaveClearedTimer += dt;
        if (this.survivalWaveClearedTimer >= 2.0) {
          this.survivalWaveClearedTimer = 0;
          this.wave += 1;
          this.waveBannerTimer = 2.6;
          // Heal players slightly between waves
          for (const s of this.soldiers) {
            if (!s.isBot) {
              if (!s.alive) this.respawnSoldier(s);
              s.hp = Math.min(s.maxHp, s.hp + 45);
              s.grenades = Math.min(4, s.grenades + 1);
            }
          }
          this.spawnSurvivalWave(this.wave);
        }
      }
    }

    // Check win/loss
    const result = checkMatchWinner({
      mode: this.config.mode,
      timeRemaining: this.timeRemaining,
      targetKills: this.config.targetKills,
      teamScores: this.teamScores,
      soldiers: this.soldiers,
      wave: this.wave,
    });
    if (result.matchOver) {
      this.matchOver = true;
      this.winnerText = result.winnerText;
    }
  }

  private respawnSoldier(s: SoldierState): void {
    // In survival mode, bots don't respawn individually
    if (this.config.mode === 'survival' && s.isBot) {
      return;
    }
    const sp = this.pickSpawnPoint(s.team);
    s.x = sp.x - s.w / 2;
    s.y = sp.y - STAND_HEIGHT;
    s.h = STAND_HEIGHT;
    s.crouching = false;
    s.vx = 0;
    s.vy = 0;
    s.hp = s.maxHp;
    s.ghostHp = s.maxHp;
    s.fuel = s.maxFuel;
    s.alive = true;
    s.spawnShieldTimer = 1.5;
    s.reloading = false;
    s.reloadTimer = 0;
    s.grenades = Math.max(2, s.grenades);
    for (const slot of s.weapons) {
      const spec = getWeaponSpec(slot.weaponId);
      slot.mag = spec.magSize;
      slot.reserve = spec.reserveMax;
    }
  }

  private handleSoldierCombat(
    s: SoldierState,
    input: PlayerInputState,
    dt: number
  ): void {
    // Switch weapon
    if (input.selectSlot !== undefined && input.selectSlot !== s.activeSlot) {
      s.activeSlot = input.selectSlot;
      s.reloading = false;
      s.reloadTimer = 0;
    } else if (input.switchWeaponJustPressed) {
      s.activeSlot = s.activeSlot === 0 ? 1 : 0;
      s.reloading = false;
      s.reloadTimer = 0;
    }

    const activeSlot = s.weapons[s.activeSlot];
    const spec = getWeaponSpec(activeSlot.weaponId);

    s.fireCooldown = Math.max(0, s.fireCooldown - dt);

    // Reload timer
    if (s.reloading) {
      s.reloadTimer -= dt;
      if (s.reloadTimer <= 0) {
        const needed = spec.magSize - activeSlot.mag;
        const load = Math.min(needed, activeSlot.reserve);
        activeSlot.mag += load;
        activeSlot.reserve -= load;
        s.reloading = false;
      }
    } else if (
      (input.reloadJustPressed || (activeSlot.mag === 0 && input.shootHeld)) &&
      activeSlot.mag < spec.magSize &&
      activeSlot.reserve > 0
    ) {
      s.reloading = true;
      s.reloadTimer = spec.reloadTime;
      this.pendingSounds.push({ type: 'reload', x: s.x, y: s.y });
    }

    // Fire weapon
    const wantsFire =
      spec.id === 'pistol' || spec.id === 'shotgun' || spec.id === 'sniper_rifle' || spec.id === 'rocket_launcher'
        ? input.shootJustPressed || (s.isBot && input.shootHeld)
        : input.shootHeld;

    if (wantsFire && !s.reloading && s.fireCooldown <= 0 && activeSlot.mag > 0) {
      activeSlot.mag -= 1;
      s.fireCooldown = 1 / spec.fireRate;
      s.recoilOffset = spec.recoil;

      const cx = s.x + s.w * 0.5;
      const cy = s.y + s.h * 0.42;
      const muzzleDist = 26;
      const mx = cx + Math.cos(s.aimAngle) * muzzleDist;
      const my = cy + Math.sin(s.aimAngle) * muzzleDist;

      this.muzzleFlashes.push({
        x: mx,
        y: my,
        angle: s.aimAngle,
        color: spec.color,
        size: spec.explosiveRadius > 0 ? 22 : spec.pellets > 1 ? 18 : 13,
        age: 0,
        maxAge: 0.075,
      });

      this.pendingSounds.push({ type: 'shoot', weaponId: spec.id, x: mx, y: my });

      for (let i = 0; i < spec.pellets; i++) {
        const spreadAngle = s.aimAngle + (Math.random() - 0.5) * spec.spread;
        this.projectiles.push({
          id: this.uid('proj'),
          ownerId: s.id,
          team: s.team,
          weaponId: spec.id,
          x: mx,
          y: my,
          prevX: cx,
          prevY: cy,
          vx: Math.cos(spreadAngle) * spec.projectileSpeed,
          vy: Math.sin(spreadAngle) * spec.projectileSpeed,
          damage: spec.damage,
          explosiveRadius: spec.explosiveRadius,
          distanceTraveled: 0,
          maxRange: spec.range,
          color: spec.color,
          alive: true,
        });
      }

      if (activeSlot.mag === 0 && activeSlot.reserve > 0) {
        s.reloading = true;
        s.reloadTimer = spec.reloadTime;
        this.pendingSounds.push({ type: 'reload', x: s.x, y: s.y });
      }
    }

    // Throw grenade
    if (input.grenadeJustPressed && s.grenades > 0) {
      s.grenades -= 1;
      const cx = s.x + s.w * 0.5;
      const cy = s.y + s.h * 0.35;
      const gSpec = getWeaponSpec('grenade');
      this.grenades.push({
        id: this.uid('gren'),
        ownerId: s.id,
        team: s.team,
        x: cx + Math.cos(s.aimAngle) * 18,
        y: cy + Math.sin(s.aimAngle) * 18,
        vx: Math.cos(s.aimAngle) * gSpec.projectileSpeed + s.vx * 0.35,
        vy: Math.sin(s.aimAngle) * gSpec.projectileSpeed - 120,
        fuse: gSpec.fuseTime ?? 1.55,
        maxFuse: gSpec.fuseTime ?? 1.55,
        damage: gSpec.damage,
        radius: gSpec.explosiveRadius,
        alive: true,
      });
      this.pendingSounds.push({ type: 'grenade_throw', x: cx, y: cy });
    }
  }

  private stepPickups(dt: number): void {
    for (const p of this.pickups) {
      p.bobPhase += dt * 3;
      if (!p.active) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) p.active = true;
        continue;
      }
      const pRect: Rect = { x: p.x - 16, y: p.y - 16, w: 32, h: 32 };
      for (const s of this.soldiers) {
        if (!s.alive) continue;
        if (rectsOverlap(pRect, s)) {
          let consumed = false;
          if (p.kind === 'health' && s.hp < s.maxHp) {
            s.hp = Math.min(s.maxHp, s.hp + 45);
            this.spawnFloatingText(s.x + s.w / 2, s.y - 10, '+45 HP', '#10B981');
            consumed = true;
          } else if (p.kind === 'fuel' && s.fuel < s.maxFuel) {
            s.fuel = s.maxFuel;
            this.spawnFloatingText(s.x + s.w / 2, s.y - 10, 'FUEL FULL', '#38BDF8');
            consumed = true;
          } else if (p.kind === 'ammo') {
            for (const slot of s.weapons) {
              const spec = getWeaponSpec(slot.weaponId);
              slot.reserve = spec.reserveMax;
            }
            s.grenades = Math.min(4, s.grenades + 1);
            this.spawnFloatingText(s.x + s.w / 2, s.y - 10, '+AMMO', '#F59E0B');
            consumed = true;
          } else if (p.kind === 'weapon' && p.weaponId) {
            const spec = getWeaponSpec(p.weaponId);
            s.weapons[0] = {
              weaponId: spec.id,
              mag: spec.magSize,
              reserve: spec.reserveMax,
            };
            s.activeSlot = 0;
            s.reloading = false;
            this.spawnFloatingText(s.x + s.w / 2, s.y - 10, spec.shortName, '#F59E0B');
            consumed = true;
          }
          if (consumed) {
            p.active = false;
            p.respawnTimer = 14;
            this.pendingSounds.push({ type: 'pickup', x: p.x, y: p.y });
            break;
          }
        }
      }
    }
  }

  private stepProjectiles(dt: number): void {
    const teamBased = isTeamMode(this.config.mode);

    for (const proj of this.projectiles) {
      if (!proj.alive) continue;
      proj.prevX = proj.x;
      proj.prevY = proj.y;
      const stepX = proj.vx * dt;
      const stepY = proj.vy * dt;
      proj.x += stepX;
      proj.y += stepY;
      proj.distanceTraveled += Math.hypot(stepX, stepY);

      if (proj.distanceTraveled >= proj.maxRange) {
        proj.alive = false;
        continue;
      }

      // Check solid walls
      let hitWall: { t: number; hitX: number; hitY: number } | null = null;
      for (const solid of this.map.solids) {
        const hit = segmentIntersectsRect(proj.prevX, proj.prevY, proj.x, proj.y, solid);
        if (hit && (!hitWall || hit.t < hitWall.t)) {
          hitWall = hit;
        }
      }

      // Check soldiers
      let hitSoldier: { soldier: SoldierState; t: number; hitX: number; hitY: number } | null =
        null;
      for (const s of this.soldiers) {
        if (!s.alive || s.id === proj.ownerId) continue;
        if (teamBased && s.team === proj.team) continue;
        const hit = segmentIntersectsRect(proj.prevX, proj.prevY, proj.x, proj.y, s);
        if (hit && (!hitSoldier || hit.t < hitSoldier.t)) {
          hitSoldier = { soldier: s, ...hit };
        }
      }

      if (hitSoldier && (!hitWall || hitSoldier.t <= hitWall.t)) {
        proj.alive = false;
        if (proj.explosiveRadius > 0) {
          this.triggerExplosion(
            hitSoldier.hitX,
            hitSoldier.hitY,
            proj.explosiveRadius,
            proj.damage,
            proj.ownerId,
            proj.team,
            proj.weaponId
          );
        } else {
          const isHeadshot = hitSoldier.hitY <= hitSoldier.soldier.y + hitSoldier.soldier.h * 0.28;
          const dmg = Math.round(proj.damage * (isHeadshot ? 1.35 : 1));
          this.applyDamage(
            hitSoldier.soldier,
            dmg,
            proj.ownerId,
            proj.weaponId,
            proj.vx >= 0 ? 180 : -180,
            -90,
            isHeadshot
          );
        }
      } else if (hitWall) {
        proj.alive = false;
        if (proj.explosiveRadius > 0) {
          this.triggerExplosion(
            hitWall.hitX,
            hitWall.hitY,
            proj.explosiveRadius,
            proj.damage,
            proj.ownerId,
            proj.team,
            proj.weaponId
          );
        }
      }
    }

    this.projectiles = this.projectiles.filter((p) => p.alive);
  }

  private stepGrenades(dt: number): void {
    for (const g of this.grenades) {
      if (!g.alive) continue;
      const exploded = stepGrenadePhysics(g, this.map, dt);
      if (exploded) {
        this.triggerExplosion(
          g.x,
          g.y,
          g.radius,
          g.damage,
          g.ownerId,
          g.team,
          'grenade'
        );
      }
    }
    this.grenades = this.grenades.filter((g) => g.alive);
  }

  private triggerExplosion(
    x: number,
    y: number,
    radius: number,
    maxDamage: number,
    ownerId: string,
    ownerTeam: 0 | 1,
    weaponId: WeaponId
  ): void {
    this.explosions.push({
      id: this.uid('exp'),
      x,
      y,
      radius,
      age: 0,
      maxAge: 0.48,
    });
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.65);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.035);
    this.pendingSounds.push({ type: 'explosion', x, y });

    const teamBased = isTeamMode(this.config.mode);

    for (const s of this.soldiers) {
      if (!s.alive) continue;
      // Allow self-damage from own explosion at 60%, skip teammate friendly fire in team modes
      if (teamBased && s.id !== ownerId && s.team === ownerTeam) continue;

      const cx = s.x + s.w * 0.5;
      const cy = s.y + s.h * 0.5;
      const dist = Math.hypot(cx - x, cy - y);
      if (dist < radius) {
        let dmg = computeExplosionFalloff(dist, radius, maxDamage);
        if (s.id === ownerId) dmg = Math.round(dmg * 0.55);
        const angle = Math.atan2(cy - y, cx - x);
        const knock = 420 * (1 - dist / radius);
        this.applyDamage(
          s,
          dmg,
          ownerId,
          weaponId,
          Math.cos(angle) * knock,
          Math.sin(angle) * knock - 180,
          false
        );
      }
    }
  }

  private applyDamage(
    victim: SoldierState,
    amount: number,
    attackerId: string,
    weaponId: WeaponId,
    knockX: number,
    knockY: number,
    headshot: boolean
  ): void {
    if (!victim.alive || victim.spawnShieldTimer > 0) return;

    victim.hp = Math.max(0, victim.hp - amount);
    victim.hitFlashTimer = 0.09;
    victim.vx += knockX;
    victim.vy += knockY;

    const attacker = this.soldiers.find((s) => s.id === attackerId);
    if (attacker && attacker.id !== victim.id) {
      attacker.damageDealt += amount;
      attacker.score += amount;
    }

    this.spawnFloatingText(
      victim.x + victim.w / 2,
      victim.y - 6,
      headshot ? `${amount}!` : `${amount}`,
      headshot ? '#FACC15' : '#F87171'
    );
    this.pendingSounds.push({ type: 'hit', x: victim.x, y: victim.y });

    if (victim.hp <= 0) {
      victim.alive = false;
      victim.deaths += 1;
      victim.koTimer = 0.45;
      victim.koVelAngle = knockX >= 0 ? 1 : -1;
      victim.respawnTimer =
        this.config.mode === 'survival' && victim.isBot ? 0 : 2.6;

      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
      this.pendingSounds.push({ type: 'kill', x: victim.x, y: victim.y });

      if (attacker && attacker.id !== victim.id) {
        attacker.kills += 1;
        attacker.score += headshot ? 150 : 100;
        if (isTeamMode(this.config.mode)) {
          this.teamScores[attacker.team] += 1;
        }
      }

      this.killFeed.unshift({
        id: this.uid('kf'),
        killerName: attacker ? attacker.name : 'Arena',
        victimName: victim.name,
        weaponId,
        headshot,
        timestamp: Date.now(),
      });
      if (this.killFeed.length > 5) this.killFeed.length = 5;
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -52,
      text,
      color,
      age: 0,
      maxAge: 0.72,
    });
  }

  private stepVisualEffects(dt: number): void {
    for (const e of this.explosions) e.age += dt;
    this.explosions = this.explosions.filter((e) => e.age < e.maxAge);

    for (const m of this.muzzleFlashes) m.age += dt;
    this.muzzleFlashes = this.muzzleFlashes.filter((m) => m.age < m.maxAge);

    for (const f of this.floatingTexts) {
      f.age += dt;
      f.y += f.vy * dt;
    }
    this.floatingTexts = this.floatingTexts.filter((f) => f.age < f.maxAge);
  }

  getSnapshot(): SimulationSnapshot {
    return {
      tick: this.tick,
      mode: this.config.mode,
      mapId: this.config.mapId,
      timeRemaining: this.timeRemaining,
      matchOver: this.matchOver,
      winnerText: this.winnerText,
      wave: this.wave,
      waveBannerTimer: this.waveBannerTimer,
      teamScores: [...this.teamScores] as [number, number],
      soldiers: this.soldiers,
      projectiles: this.projectiles,
      grenades: this.grenades,
      pickups: this.pickups,
      killFeed: this.killFeed,
    };
  }

  applySnapshot(snap: SimulationSnapshot): void {
    // Detect newly spawned explosions / muzzle flashes / sounds for client FX
    const oldProjIds = new Set(this.projectiles.map((p) => p.id));
    for (const p of snap.projectiles) {
      if (!oldProjIds.has(p.id)) {
        this.muzzleFlashes.push({
          x: p.x,
          y: p.y,
          angle: Math.atan2(p.vy, p.vx),
          color: p.color,
          size: 14,
          age: 0,
          maxAge: 0.075,
        });
        this.pendingSounds.push({ type: 'shoot', weaponId: p.weaponId, x: p.x, y: p.y });
      }
    }

    // Detect newly killed soldiers for explosion/kill audio
    const prevAlive = new Map(this.soldiers.map((s) => [s.id, s.alive]));
    for (const s of snap.soldiers) {
      if (prevAlive.get(s.id) === true && !s.alive) {
        this.pendingSounds.push({ type: 'kill', x: s.x, y: s.y });
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.25);
      }
    }

    // Detect disappeared explosive projectiles/grenades to render explosion burst
    for (const oldG of this.grenades) {
      if (!snap.grenades.some((g) => g.id === oldG.id)) {
        this.explosions.push({
          id: this.uid('exp'),
          x: oldG.x,
          y: oldG.y,
          radius: oldG.radius,
          age: 0,
          maxAge: 0.48,
        });
        this.pendingSounds.push({ type: 'explosion', x: oldG.x, y: oldG.y });
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55);
      }
    }
    for (const oldP of this.projectiles) {
      if (oldP.explosiveRadius > 0 && !snap.projectiles.some((p) => p.id === oldP.id)) {
        this.explosions.push({
          id: this.uid('exp'),
          x: oldP.x,
          y: oldP.y,
          radius: oldP.explosiveRadius,
          age: 0,
          maxAge: 0.48,
        });
        this.pendingSounds.push({ type: 'explosion', x: oldP.x, y: oldP.y });
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55);
      }
    }

    this.tick = snap.tick;
    this.timeRemaining = snap.timeRemaining;
    this.matchOver = snap.matchOver;
    this.winnerText = snap.winnerText;
    this.wave = snap.wave;
    this.waveBannerTimer = snap.waveBannerTimer;
    this.teamScores = snap.teamScores;
    this.soldiers = snap.soldiers;
    this.projectiles = snap.projectiles;
    this.grenades = snap.grenades;
    this.pickups = snap.pickups;
    this.killFeed = snap.killFeed;
  }
}
