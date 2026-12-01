export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode =
  | 'single_dm'
  | 'single_tdm'
  | 'survival'
  | 'local_dm'
  | 'local_tdm'
  | 'online_dm'
  | 'online_tdm';

export type MapId =
  | 'desert_base'
  | 'military_camp'
  | 'jungle_battlefield'
  | 'space_station';

export type WeaponId =
  | 'pistol'
  | 'assault_rifle'
  | 'shotgun'
  | 'sniper_rifle'
  | 'rocket_launcher'
  | 'machine_gun'
  | 'grenade';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type HelmetStyle = 'tactical' | 'visor' | 'bandana' | 'space' | 'goggles';

export type CamoPattern = 'solid' | 'woodland' | 'desert' | 'digital' | 'stripes';

export type BotArchetype = 'rusher' | 'skirmisher' | 'sniper' | 'heavy';

export interface SoldierCustomization {
  name: string;
  outfitColor: string;
  accentColor: string;
  helmet: HelmetStyle;
  camo: CamoPattern;
  jetpackColor: string;
  skinTone: string;
}

export interface GameSettings {
  masterVolume: number;
  sfxVolume: number;
  musicEnabled: boolean;
  screenShake: boolean;
  touchControlsMode: 'auto' | 'always' | 'off';
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  role: string;
  damage: number;
  pellets: number;
  fireRate: number; // shots per second
  reloadTime: number; // seconds
  magSize: number;
  reserveMax: number;
  projectileSpeed: number;
  spread: number; // radians
  recoil: number;
  range: number;
  explosiveRadius: number;
  isGrenade?: boolean;
  fuseTime?: number;
  slot: 'primary' | 'secondary' | 'throwable';
  color: string;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SolidBlock extends Rect {
  kind: 'ground' | 'wall' | 'crate' | 'sandbag' | 'bunker' | 'metal' | 'rock';
}

export interface PlatformBlock extends Rect {
  kind: 'wood' | 'steel' | 'stone' | 'bridge';
}

export interface HidingZone extends Rect {
  kind: 'bush' | 'tent' | 'vent' | 'tarp';
}

export interface SpawnPoint {
  x: number;
  y: number;
  team: 0 | 1 | 'any';
}

export interface PickupSpot {
  x: number;
  y: number;
  kind: 'health' | 'fuel' | 'ammo' | 'weapon';
  weaponId?: WeaponId;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  gravityScale: number;
  palette: {
    skyTop: string;
    skyBottom: string;
    horizon: string;
    groundFill: string;
    groundTop: string;
    groundStroke: string;
    platformFill: string;
    platformStroke: string;
    accent: string;
    hidingFill: string;
    hidingStroke: string;
  };
  solids: SolidBlock[];
  platforms: PlatformBlock[];
  hidingZones: HidingZone[];
  spawnPoints: SpawnPoint[];
  pickupSpots: PickupSpot[];
}

export interface PlayerInputState {
  moveX: number; // -1..1
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jetpackHeld: boolean;
  crouchHeld: boolean;
  aimAngle: number;
  shootHeld: boolean;
  shootJustPressed: boolean;
  reloadJustPressed: boolean;
  grenadeJustPressed: boolean;
  switchWeaponJustPressed: boolean;
  selectSlot?: 0 | 1;
}

export interface WeaponSlotState {
  weaponId: WeaponId;
  mag: number;
  reserve: number;
}

export interface SoldierState {
  id: string;
  name: string;
  isBot: boolean;
  botArchetype?: BotArchetype;
  localSlot?: 1 | 2;
  team: 0 | 1; // 0 = Blue/Alpha, 1 = Red/Bravo (in DM each player acts solo visually using outfitColor)
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  aimAngle: number;
  onGround: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  crouching: boolean;
  jetpacking: boolean;
  hp: number;
  maxHp: number;
  ghostHp: number;
  fuel: number;
  maxFuel: number;
  alive: boolean;
  respawnTimer: number;
  spawnShieldTimer: number;
  hitFlashTimer: number;
  recoilOffset: number;
  walkCycle: number;
  scaleX: number;
  scaleY: number;
  hiddenInZone: boolean;
  weapons: [WeaponSlotState, WeaponSlotState];
  activeSlot: 0 | 1;
  grenades: number;
  fireCooldown: number;
  reloadTimer: number;
  reloading: boolean;
  kills: number;
  deaths: number;
  score: number;
  damageDealt: number;
  customization: SoldierCustomization;
  koTimer: number;
  koVelAngle: number;
}

export interface ProjectileState {
  id: string;
  ownerId: string;
  team: 0 | 1;
  weaponId: WeaponId;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  damage: number;
  explosiveRadius: number;
  distanceTraveled: number;
  maxRange: number;
  color: string;
  alive: boolean;
}

export interface GrenadeEntity {
  id: string;
  ownerId: string;
  team: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuse: number;
  maxFuse: number;
  damage: number;
  radius: number;
  alive: boolean;
}

export interface PickupEntity {
  id: string;
  x: number;
  y: number;
  kind: 'health' | 'fuel' | 'ammo' | 'weapon';
  weaponId?: WeaponId;
  active: boolean;
  respawnTimer: number;
  bobPhase: number;
}

export interface ExplosionEvent {
  id: string;
  x: number;
  y: number;
  radius: number;
  age: number;
  maxAge: number;
}

export interface MuzzleFlashEvent {
  x: number;
  y: number;
  angle: number;
  color: string;
  size: number;
  age: number;
  maxAge: number;
}

export interface FloatingTextEvent {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  age: number;
  maxAge: number;
}

export interface KillFeedItem {
  id: string;
  killerName: string;
  victimName: string;
  weaponId: WeaponId;
  headshot: boolean;
  timestamp: number;
}

export interface ScoreboardEntry {
  id: string;
  name: string;
  isBot: boolean;
  team: 0 | 1;
  kills: number;
  deaths: number;
  score: number;
  outfitColor: string;
}

export interface SimulationConfig {
  mode: GameMode;
  mapId: MapId;
  difficulty: Difficulty;
  matchDurationSec: number;
  targetKills: number;
  botCount: number;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId;
  p1Customization: SoldierCustomization;
  p2Customization?: SoldierCustomization;
}

export interface SimulationSnapshot {
  tick: number;
  mode: GameMode;
  mapId: MapId;
  timeRemaining: number;
  matchOver: boolean;
  winnerText: string;
  wave: number;
  waveBannerTimer: number;
  teamScores: [number, number];
  soldiers: SoldierState[];
  projectiles: ProjectileState[];
  grenades: GrenadeEntity[];
  pickups: PickupEntity[];
  killFeed: KillFeedItem[];
}

export interface OnlinePlayerSummary {
  id: string;
  name: string;
  team: 0 | 1;
  ready: boolean;
  isHost: boolean;
  customization: SoldierCustomization;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId;
}

export interface OnlineRoomSummary {
  code: string;
  name: string;
  mapId: MapId;
  mode: 'online_dm' | 'online_tdm';
  playerCount: number;
  maxPlayers: number;
  status: 'lobby' | 'playing';
}

export interface OnlineRoomState extends OnlineRoomSummary {
  hostId: string;
  matchDurationSec: number;
  players: OnlinePlayerSummary[];
}
