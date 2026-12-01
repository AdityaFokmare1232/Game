import { useCallback, useEffect, useRef, useState } from 'react';
import { CustomizationModal } from './components/CustomizationModal';
import { GameHud, type HudSnapshot } from './components/GameHud';
import { PauseModal, ScoreboardModal } from './components/GameOverlays';
import { MultiplayerModal } from './components/MultiplayerModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls, type TouchInputState } from './components/TouchControls';
import { audioEngine } from './game/audio';
import { ArenaRenderer, type CameraState } from './game/renderer';
import { buildScoreboard } from './game/rules';
import { ArenaSimulation, EMPTY_INPUT } from './game/simulation';
import type {
  Difficulty,
  GameMode,
  GameScreenState,
  GameSettings,
  MapId,
  OnlineRoomState,
  OnlineRoomSummary,
  PlayerInputState,
  ScoreboardEntry,
  SimulationSnapshot,
  SoldierCustomization,
  WeaponId,
} from './game/types';

const DEFAULT_CUSTOMIZATION: SoldierCustomization = {
  name: 'Ranger',
  outfitColor: '#3B82F6',
  accentColor: '#F59E0B',
  helmet: 'tactical',
  camo: 'stripes',
  jetpackColor: '#475569',
  skinTone: '#F1C27D',
};

const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.7,
  sfxVolume: 0.85,
  musicEnabled: true,
  screenShake: true,
  touchControlsMode: 'auto',
};

function loadSaved<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}

export default function App() {
  const [screen, setScreen] = useState<GameScreenState>('title');
  const [mode, setMode] = useState<GameMode>('single_dm');
  const [mapId, setMapId] = useState<MapId>('desert_base');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [matchDurationSec, setMatchDurationSec] = useState<number>(180);

  const [customization, setCustomization] = useState<SoldierCustomization>(() =>
    loadSaved('mba_customization', DEFAULT_CUSTOMIZATION)
  );
  const [primaryWeapon, setPrimaryWeapon] = useState<WeaponId>(() => {
    try {
      return (localStorage.getItem('mba_primary') as WeaponId) || 'assault_rifle';
    } catch {
      return 'assault_rifle';
    }
  });
  const [secondaryWeapon, setSecondaryWeapon] = useState<WeaponId>(() => {
    try {
      return (localStorage.getItem('mba_secondary') as WeaponId) || 'pistol';
    } catch {
      return 'pistol';
    }
  });
  const [settings, setSettings] = useState<GameSettings>(() =>
    loadSaved('mba_settings', DEFAULT_SETTINGS)
  );

  const [showCustomize, setShowCustomize] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [muted, setMuted] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  // Online Multiplayer state
  const [wsConnected, setWsConnected] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const [onlineRooms, setOnlineRooms] = useState<OnlineRoomSummary[]>([]);
  const [currentRoom, setCurrentRoom] = useState<OnlineRoomState | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);

  const [hud, setHud] = useState<HudSnapshot>({
    mode: 'single_dm',
    timeRemaining: 180,
    wave: 1,
    waveBannerTimer: 0,
    teamScores: [0, 0],
    killFeed: [],
    p1: null,
    p2: null,
  });
  const [scoreboardEntries, setScoreboardEntries] = useState<ScoreboardEntry[]>([]);
  const [winnerText, setWinnerText] = useState('');

  // Mutable simulation & input refs (60Hz loop decoupled from React)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<ArenaSimulation | null>(null);
  const rendererRef = useRef<ArenaRenderer>(new ArenaRenderer());
  const cam1Ref = useRef<CameraState>({ x: 0, y: 200 });
  const cam2Ref = useRef<CameraState>({ x: 1000, y: 200 });
  const screenRef = useRef<GameScreenState>(screen);
  const settingsRef = useRef<GameSettings>(settings);
  const wsRef = useRef<WebSocket | null>(null);
  const clientIdRef = useRef<string | null>(null);
  const onlineActiveRef = useRef<boolean>(false);
  const lastHudKeyRef = useRef<string>('');

  const keysHeldRef = useRef<Set<string>>(new Set());
  const keysJustPressedRef = useRef<Set<string>>(new Set());
  const mouseStateRef = useRef<{
    screenX: number;
    screenY: number;
    down: boolean;
    justPressed: boolean;
    active: boolean;
  }>({
    screenX: 720,
    screenY: 450,
    down: false,
    justPressed: false,
    active: false,
  });
  const touchInputRef = useRef<TouchInputState>({
    moveX: 0,
    crouch: false,
    jump: false,
    jetpack: false,
    aimAngle: 0,
    hasAim: false,
    shoot: false,
    grenadePressed: false,
    switchPressed: false,
  });
  const pendingSlotSelectRef = useRef<0 | 1 | undefined>(undefined);

  // Sync refs & body data-state
  useEffect(() => {
    screenRef.current = screen;
    document.body.dataset.state = screen;
    if (screen === 'playing') {
      audioEngine.startMusic();
    } else {
      audioEngine.stopMusic();
    }
  }, [screen]);

  useEffect(() => {
    settingsRef.current = settings;
    audioEngine.updateSettings(settings);
    try {
      localStorage.setItem('mba_settings', JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    setIsTouchDevice(
      'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0
    );
  }, []);

  const syncHudFromSim = useCallback((sim: ArenaSimulation) => {
    const myId = onlineActiveRef.current ? clientIdRef.current : 'p1';
    const p1 = sim.soldiers.find((s) => s.id === myId) ?? sim.soldiers[0] ?? null;
    const p2 =
      sim.config.mode === 'local_dm' || sim.config.mode === 'local_tdm'
        ? sim.soldiers.find((s) => s.id === 'p2') ?? null
        : null;

    const p1Key = p1
      ? `${Math.round(p1.hp)}|${Math.round(p1.ghostHp)}|${Math.round(p1.fuel)}|${p1.weapons[0].mag}/${p1.weapons[0].reserve}|${p1.weapons[1].mag}/${p1.weapons[1].reserve}|${p1.activeSlot}|${p1.grenades}|${p1.reloading ? p1.reloadTimer.toFixed(1) : '0'}|${p1.kills}|${p1.alive}|${p1.respawnTimer.toFixed(1)}`
      : 'none';
    const p2Key = p2
      ? `${Math.round(p2.hp)}|${Math.round(p2.fuel)}|${p2.weapons[p2.activeSlot].mag}|${p2.kills}|${p2.alive}`
      : 'none';
    const hudKey = `${sim.config.mode}|${Math.ceil(sim.timeRemaining)}|${sim.wave}|${sim.waveBannerTimer > 0}|${sim.teamScores[0]}-${sim.teamScores[1]}|${sim.killFeed[0]?.id ?? ''}|${p1Key}|${p2Key}`;

    if (hudKey === lastHudKeyRef.current) return;
    lastHudKeyRef.current = hudKey;

    setHud({
      mode: sim.config.mode,
      timeRemaining: sim.timeRemaining,
      wave: sim.wave,
      waveBannerTimer: sim.waveBannerTimer,
      teamScores: [...sim.teamScores] as [number, number],
      killFeed: [...sim.killFeed],
      p1: p1 ? { ...p1, weapons: [{ ...p1.weapons[0] }, { ...p1.weapons[1] }] } : null,
      p2: p2 ? { ...p2, weapons: [{ ...p2.weapons[0] }, { ...p2.weapons[1] }] } : null,
    });
  }, []);

  const createTitleBackdropSim = useCallback((selectedMapId: MapId) => {
    const demoSim = new ArenaSimulation({
      mode: 'single_dm',
      mapId: selectedMapId,
      difficulty: 'medium',
      matchDurationSec: 999,
      targetKills: 999,
      botCount: 4,
      primaryWeapon: 'assault_rifle',
      secondaryWeapon: 'pistol',
      p1Customization: DEFAULT_CUSTOMIZATION,
    });
    // Replace human p1 with an ambient patrolling bot for title camera tour
    demoSim.soldiers = demoSim.soldiers.map((s) =>
      s.id === 'p1' ? { ...s, isBot: true, name: 'Scout' } : s
    );
    simRef.current = demoSim;
  }, []);

  const startLocalMatch = useCallback(
    (overrideOpts?: {
      mode?: GameMode;
      mapId?: MapId;
      difficulty?: Difficulty;
      matchDurationSec?: number;
    }) => {
      const m = overrideOpts?.mode ?? mode;
      const mp = overrideOpts?.mapId ?? mapId;
      const diff = overrideOpts?.difficulty ?? difficulty;
      const dur = overrideOpts?.matchDurationSec ?? matchDurationSec;

      onlineActiveRef.current = false;
      const sim = new ArenaSimulation({
        mode: m,
        mapId: mp,
        difficulty: diff,
        matchDurationSec: dur,
        targetKills: m === 'single_tdm' || m === 'local_tdm' ? 20 : 12,
        botCount: m === 'local_dm' ? 0 : m === 'local_tdm' ? 4 : 5,
        primaryWeapon,
        secondaryWeapon,
        p1Customization: customization,
      });
      simRef.current = sim;

      keysHeldRef.current.clear();
      keysJustPressedRef.current.clear();
      mouseStateRef.current.down = false;
      mouseStateRef.current.justPressed = false;
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setShowCustomize(false);
      setShowMultiplayer(false);
      setShowSettings(false);
      setShowScoreboard(false);
      setWinnerText('');
      setScreen('playing');
      syncHudFromSim(sim);
    },
    [
      customization,
      difficulty,
      mapId,
      matchDurationSec,
      mode,
      primaryWeapon,
      secondaryWeapon,
      syncHudFromSim,
    ]
  );

  const bootedRef = useRef(false);

  // Initialize title backdrop, handle ?autostart=1, and update backdrop on map switch
  useEffect(() => {
    if (!bootedRef.current) {
      bootedRef.current = true;
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        startLocalMatch();
        return;
      }
    }
    if (screen === 'title') {
      createTitleBackdropSim(mapId);
    }
  }, [mapId, screen, createTitleBackdropSim, startLocalMatch]);

  // WebSocket Online Multiplayer connection
  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        setWsConnected(true);
        setMpError(null);
      };

      socket.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(ev.data as string) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = msg.type;
        if (type === 'connected') {
          const cid = msg.clientId as string;
          setClientId(cid);
          clientIdRef.current = cid;
          setOnlineRooms((msg.rooms as OnlineRoomSummary[]) || []);
        } else if (type === 'rooms:list') {
          setOnlineRooms((msg.rooms as OnlineRoomSummary[]) || []);
        } else if (type === 'room:joined' || type === 'room:state') {
          setCurrentRoom(msg.room as OnlineRoomState);
          setMpError(null);
        } else if (type === 'room:left') {
          setCurrentRoom(null);
          setOnlineRooms((msg.rooms as OnlineRoomSummary[]) || []);
        } else if (type === 'room:error') {
          setMpError(String(msg.message || 'Room error'));
        } else if (type === 'match:started') {
          const room = msg.room as OnlineRoomState;
          const snap = msg.snapshot as SimulationSnapshot;
          setCurrentRoom(room);
          onlineActiveRef.current = true;
          const sim = new ArenaSimulation(
            {
              mode: snap.mode,
              mapId: snap.mapId,
              difficulty: 'medium',
              matchDurationSec: room.matchDurationSec,
              targetKills: 15,
              botCount: 0,
              primaryWeapon,
              secondaryWeapon,
              p1Customization: customization,
            },
            true
          );
          sim.applySnapshot(snap);
          simRef.current = sim;
          setShowMultiplayer(false);
          setShowScoreboard(false);
          setScreen('playing');
          syncHudFromSim(sim);
        } else if (type === 'match:snapshot') {
          if (onlineActiveRef.current && simRef.current) {
            simRef.current.applySnapshot(msg.snapshot as SimulationSnapshot);
          }
        } else if (type === 'match:over') {
          if (onlineActiveRef.current && simRef.current) {
            const snap = msg.snapshot as SimulationSnapshot;
            simRef.current.applySnapshot(snap);
            setScoreboardEntries(buildScoreboard(simRef.current.soldiers));
            setWinnerText(snap.winnerText);
            setScreen('gameover');
          }
        }
      };

      socket.onclose = () => {
        setWsConnected(false);
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendWs = useCallback((payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  // Keyboard & Mouse Global Input Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ignore keyboard shortcuts when typing inside text input
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const code = e.code;

      // Title screen Enter/Space starts game unless modal is open
      if (
        screenRef.current === 'title' &&
        !showCustomize &&
        !showMultiplayer &&
        !showSettings &&
        (code === 'Enter' || code === 'Space')
      ) {
        e.preventDefault();
        startLocalMatch();
        return;
      }

      if (code === 'Escape' || code === 'KeyP') {
        if (screenRef.current === 'playing') {
          e.preventDefault();
          setScreen('paused');
          return;
        }
        if (screenRef.current === 'paused') {
          e.preventDefault();
          setScreen('playing');
          return;
        }
      }

      if (code === 'KeyM') {
        setMuted((prev) => {
          const next = !prev;
          audioEngine.setMuted(next);
          return next;
        });
      }

      if (code === 'Tab' && screenRef.current === 'playing') {
        e.preventDefault();
        if (simRef.current) {
          setScoreboardEntries(buildScoreboard(simRef.current.soldiers));
        }
        setShowScoreboard((prev) => !prev);
      }

      if (screenRef.current === 'playing') {
        if (
          code === 'Space' ||
          code === 'ArrowUp' ||
          code === 'ArrowDown' ||
          code === 'ArrowLeft' ||
          code === 'ArrowRight'
        ) {
          e.preventDefault();
        }
      }

      if (!keysHeldRef.current.has(code)) {
        keysJustPressedRef.current.add(code);
      }
      keysHeldRef.current.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const clearHeldInputs = () => {
      keysHeldRef.current.clear();
      mouseStateRef.current.down = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeldInputs);
    document.addEventListener('visibilitychange', clearHeldInputs);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeldInputs);
      document.removeEventListener('visibilitychange', clearHeldInputs);
    };
  }, [showCustomize, showMultiplayer, showSettings, startLocalMatch]);

  // Main 60Hz Canvas Simulation & Render Loop (mounted once)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(canvas);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;
    let netTimer = 0;
    let tourPhase = 0;

    const buildLocalP1Input = (
      sim: ArenaSimulation,
      cam: CameraState,
      viewW: number,
      viewH: number
    ): PlayerInputState => {
      const held = keysHeldRef.current;
      const just = keysJustPressedRef.current;
      const touch = touchInputRef.current;

      let moveX = touch.moveX;
      if (held.has('KeyA')) moveX -= 1;
      if (held.has('KeyD')) moveX += 1;
      moveX = Math.max(-1, Math.min(1, moveX));

      const myId = onlineActiveRef.current ? clientIdRef.current : 'p1';
      const p1 = sim.soldiers.find((s) => s.id === myId) ?? sim.soldiers[0];

      let aimAngle = p1?.aimAngle ?? 0;
      if (touch.hasAim) {
        aimAngle = touch.aimAngle;
      } else if (mouseStateRef.current.active && p1) {
        const rect = canvas.getBoundingClientRect();
        const camX = Math.max(0, Math.min(sim.map.width - viewW, cam.x));
        const camY = Math.max(0, Math.min(sim.map.height - viewH, cam.y));
        const worldMouseX = mouseStateRef.current.screenX - rect.left + camX;
        const worldMouseY = mouseStateRef.current.screenY - rect.top + camY;
        aimAngle = Math.atan2(
          worldMouseY - (p1.y + p1.h * 0.42),
          worldMouseX - (p1.x + p1.w * 0.5)
        );
      } else if (moveX !== 0) {
        aimAngle = moveX > 0 ? 0 : Math.PI;
      }

      const jumpJust = just.has('KeyW') || (touch.jump && !(p1?.onGround === false));
      const shootJust = mouseStateRef.current.justPressed || just.has('KeyF');
      const grenadeJust = just.has('KeyG') || touch.grenadePressed;
      const switchJust = just.has('KeyQ') || touch.switchPressed;
      let selectSlot = pendingSlotSelectRef.current;
      if (just.has('Digit1')) selectSlot = 0;
      if (just.has('Digit2')) selectSlot = 1;

      touch.grenadePressed = false;
      touch.switchPressed = false;
      pendingSlotSelectRef.current = undefined;

      return {
        moveX,
        jumpHeld: held.has('KeyW') || touch.jump,
        jumpJustPressed: jumpJust,
        jetpackHeld: held.has('Space') || touch.jetpack,
        crouchHeld: held.has('KeyS') || touch.crouch,
        aimAngle,
        shootHeld: mouseStateRef.current.down || held.has('KeyF') || touch.shoot,
        shootJustPressed: shootJust,
        reloadJustPressed: just.has('KeyR'),
        grenadeJustPressed: grenadeJust,
        switchWeaponJustPressed: switchJust,
        selectSlot,
      };
    };

    const buildLocalP2Input = (sim: ArenaSimulation): PlayerInputState => {
      const held = keysHeldRef.current;
      const just = keysJustPressedRef.current;
      const p2 = sim.soldiers.find((s) => s.id === 'p2');
      let moveX = 0;
      if (held.has('ArrowLeft')) moveX -= 1;
      if (held.has('ArrowRight')) moveX += 1;

      let aimAngle = p2?.aimAngle ?? Math.PI;
      if (moveX !== 0) aimAngle = moveX > 0 ? 0 : Math.PI;
      if (held.has('ArrowUp')) aimAngle = moveX > 0 ? -0.55 : moveX < 0 ? -Math.PI + 0.55 : -Math.PI / 2;

      return {
        moveX,
        jumpHeld: held.has('ArrowUp'),
        jumpJustPressed: just.has('ArrowUp'),
        jetpackHeld: held.has('ShiftRight'),
        crouchHeld: held.has('ArrowDown'),
        aimAngle,
        shootHeld: held.has('Enter') || held.has('Numpad0'),
        shootJustPressed: just.has('Enter') || just.has('Numpad0'),
        reloadJustPressed: just.has('Slash'),
        grenadeJustPressed: just.has('Period'),
        switchWeaponJustPressed: just.has('Comma'),
      };
    };

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      const rect = canvas.getBoundingClientRect();
      const viewW = rect.width || 1280;
      const viewH = rect.height || 720;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(viewW * dpr));
      const targetH = Math.max(1, Math.floor(viewH * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      const sim = simRef.current;
      const curScreen = screenRef.current;

      if (sim) {
        if (curScreen === 'title') {
          // Live World Camera Tour behind title screen
          tourPhase += dt * 0.22;
          sim.step(dt, {});
          sim.pendingSounds.length = 0;
          const maxCamX = Math.max(0, sim.map.width - viewW);
          cam1Ref.current.x = (0.5 + 0.5 * Math.sin(tourPhase)) * maxCamX;
          cam1Ref.current.y = Math.max(0, sim.map.height - viewH - 40);
          rendererRef.current.emitFrameParticles(sim, dt);
          rendererRef.current.renderSingleViewport(
            ctx,
            sim,
            cam1Ref.current,
            viewW,
            viewH,
            null,
            false,
            null
          );
        } else if (curScreen === 'playing') {
          const isSplit =
            sim.config.mode === 'local_dm' || sim.config.mode === 'local_tdm';
          const p1ViewW = isSplit ? Math.floor(viewW / 2) : viewW;

          const p1Input = buildLocalP1Input(sim, cam1Ref.current, p1ViewW, viewH);

          if (onlineActiveRef.current) {
            // Send local input to authoritative server
            netTimer += dt;
            if (
              netTimer >= 1 / 30 ||
              p1Input.shootJustPressed ||
              p1Input.jumpJustPressed ||
              p1Input.grenadeJustPressed
            ) {
              netTimer = 0;
              sendWs({ type: 'match:input', input: p1Input });
            }
            // Also locally step visual particles & timers
            sim.step(0.001, {});
          } else {
            const inputs: Record<string, PlayerInputState> = { p1: p1Input };
            if (isSplit) {
              inputs.p2 = buildLocalP2Input(sim);
            }
            sim.step(dt, inputs);
          }

          // Clear single-frame edge presses
          keysJustPressedRef.current.clear();
          mouseStateRef.current.justPressed = false;

          // Flush sound events
          for (const snd of sim.pendingSounds) {
            if (snd.type === 'shoot' && snd.weaponId) {
              audioEngine.playWeaponFire(snd.weaponId);
            } else if (snd.type === 'explosion') {
              audioEngine.playExplosion();
            } else if (snd.type === 'hit') {
              audioEngine.playHit();
            } else if (snd.type === 'kill') {
              audioEngine.playKill();
            } else if (snd.type === 'jump') {
              audioEngine.playJump();
            } else if (snd.type === 'pickup') {
              audioEngine.playPickup();
            } else if (snd.type === 'reload') {
              audioEngine.playReload();
            } else if (snd.type === 'grenade_throw') {
              audioEngine.playGrenadeThrow();
            }
          }
          sim.pendingSounds.length = 0;

          // Update smooth camera follow
          const myId = onlineActiveRef.current ? clientIdRef.current : 'p1';
          const p1 = sim.soldiers.find((s) => s.id === myId) ?? sim.soldiers[0];
          if (p1) {
            const targetX = p1.x + p1.w * 0.5 - p1ViewW * 0.5 + Math.cos(p1.aimAngle) * 70;
            const targetY = p1.y + p1.h * 0.5 - viewH * 0.52;
            cam1Ref.current.x += (targetX - cam1Ref.current.x) * Math.min(1, dt * 8);
            cam1Ref.current.y += (targetY - cam1Ref.current.y) * Math.min(1, dt * 8);
          }

          if (isSplit) {
            const p2 = sim.soldiers.find((s) => s.id === 'p2');
            const p2ViewW = viewW - p1ViewW;
            if (p2) {
              const t2x = p2.x + p2.w * 0.5 - p2ViewW * 0.5 + p2.facing * 60;
              const t2y = p2.y + p2.h * 0.5 - viewH * 0.52;
              cam2Ref.current.x += (t2x - cam2Ref.current.x) * Math.min(1, dt * 8);
              cam2Ref.current.y += (t2y - cam2Ref.current.y) * Math.min(1, dt * 8);
            }
            rendererRef.current.emitFrameParticles(sim, dt);
            rendererRef.current.renderSplitScreen(
              ctx,
              sim,
              cam1Ref.current,
              cam2Ref.current,
              viewW,
              viewH,
              'p1',
              'p2',
              settingsRef.current.screenShake
            );
          } else {
            const camX = Math.max(0, Math.min(sim.map.width - viewW, cam1Ref.current.x));
            const camY = Math.max(0, Math.min(sim.map.height - viewH, cam1Ref.current.y));
            const cursorWorld = mouseStateRef.current.active
              ? {
                  x: mouseStateRef.current.screenX - rect.left + camX,
                  y: mouseStateRef.current.screenY - rect.top + camY,
                }
              : null;

            rendererRef.current.emitFrameParticles(sim, dt);
            rendererRef.current.renderSingleViewport(
              ctx,
              sim,
              cam1Ref.current,
              viewW,
              viewH,
              p1?.id ?? null,
              settingsRef.current.screenShake,
              cursorWorld
            );
          }

          // Throttled HUD update (~15Hz)
          hudTimer += dt;
          if (hudTimer >= 0.065 || sim.matchOver) {
            hudTimer = 0;
            syncHudFromSim(sim);
          }

          if (!onlineActiveRef.current && sim.matchOver) {
            setScoreboardEntries(buildScoreboard(sim.soldiers));
            setWinnerText(sim.winnerText);
            setScreen('gameover');
          }
        } else {
          // Paused or GameOver: render frozen frame cleanly
          const isSplit =
            sim.config.mode === 'local_dm' || sim.config.mode === 'local_tdm';
          if (isSplit) {
            rendererRef.current.renderSplitScreen(
              ctx,
              sim,
              cam1Ref.current,
              cam2Ref.current,
              viewW,
              viewH,
              'p1',
              'p2',
              false
            );
          } else {
            const myId = onlineActiveRef.current ? clientIdRef.current : 'p1';
            rendererRef.current.renderSingleViewport(
              ctx,
              sim,
              cam1Ref.current,
              viewW,
              viewH,
              myId,
              false,
              null
            );
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [sendWs, syncHudFromSim]);

  const showTouchControls =
    screen === 'playing' &&
    mode !== 'local_dm' &&
    mode !== 'local_tdm' &&
    (settings.touchControlsMode === 'always' ||
      (settings.touchControlsMode === 'auto' && isTouchDevice));

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0e131b]">
      {/* Isolated Full-Bleed Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="arena-canvas"
        onMouseMove={(e) => {
          mouseStateRef.current.screenX = e.clientX;
          mouseStateRef.current.screenY = e.clientY;
          mouseStateRef.current.active = true;
        }}
        onMouseDown={(e) => {
          if (e.button === 0 && screenRef.current === 'playing') {
            mouseStateRef.current.screenX = e.clientX;
            mouseStateRef.current.screenY = e.clientY;
            mouseStateRef.current.active = true;
            mouseStateRef.current.down = true;
            mouseStateRef.current.justPressed = true;
          }
        }}
        onMouseUp={(e) => {
          if (e.button === 0) {
            mouseStateRef.current.down = false;
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        className={`block h-full w-full ${
          screen === 'playing' ? 'cursor-crosshair' : 'cursor-default'
        }`}
      />

      {/* Title Screen */}
      {screen === 'title' && (
        <TitleScreen
          mode={mode}
          mapId={mapId}
          difficulty={difficulty}
          matchDurationSec={matchDurationSec}
          customization={customization}
          primaryWeapon={primaryWeapon}
          secondaryWeapon={secondaryWeapon}
          onChangeMode={setMode}
          onChangeMap={setMapId}
          onChangeDifficulty={setDifficulty}
          onChangeDuration={setMatchDurationSec}
          onStartPlay={() => startLocalMatch()}
          onOpenMultiplayer={() => {
            sendWs({ type: 'rooms:fetch' });
            setShowMultiplayer(true);
          }}
          onOpenCustomize={() => setShowCustomize(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {/* Playing HUD */}
      {screen === 'playing' && (
        <>
          <GameHud
            hud={hud}
            muted={muted}
            onToggleMute={() => {
              const next = !muted;
              setMuted(next);
              audioEngine.setMuted(next);
            }}
            onToggleScoreboard={() => {
              if (simRef.current) {
                setScoreboardEntries(buildScoreboard(simRef.current.soldiers));
              }
              setShowScoreboard((prev) => !prev);
            }}
            onPause={() => setScreen('paused')}
            onSelectWeaponSlot={(slot) => {
              pendingSlotSelectRef.current = slot;
            }}
          />

          {showTouchControls && <TouchControls inputRef={touchInputRef} />}
        </>
      )}

      {/* Live Tab Scoreboard */}
      {screen === 'playing' && showScoreboard && (
        <ScoreboardModal
          title="Live Scoreboard"
          entries={scoreboardEntries}
          isMatchOver={false}
          onClose={() => setShowScoreboard(false)}
        />
      )}

      {/* Pause Modal */}
      {screen === 'paused' && (
        <PauseModal
          onResume={() => setScreen('playing')}
          onRestart={() => {
            if (onlineActiveRef.current) {
              setScreen('playing');
            } else {
              startLocalMatch();
            }
          }}
          onMainMenu={() => {
            if (onlineActiveRef.current) {
              sendWs({ type: 'room:leave' });
              onlineActiveRef.current = false;
            }
            setScreen('title');
          }}
          onOpenCustomize={() => setShowCustomize(true)}
        />
      )}

      {/* Game Over / Match Summary Modal */}
      {screen === 'gameover' && (
        <ScoreboardModal
          title="Match Complete"
          subtitle={winnerText}
          entries={scoreboardEntries}
          isMatchOver={true}
          onPlayAgain={() => {
            if (onlineActiveRef.current) {
              setScreen('title');
              setShowMultiplayer(true);
            } else {
              startLocalMatch();
            }
          }}
          onMainMenu={() => {
            if (onlineActiveRef.current) {
              sendWs({ type: 'room:leave' });
              onlineActiveRef.current = false;
            }
            setScreen('title');
          }}
        />
      )}

      {/* Soldier & Armory Modal */}
      {showCustomize && (
        <CustomizationModal
          customization={customization}
          primaryWeapon={primaryWeapon}
          secondaryWeapon={secondaryWeapon}
          onSave={(nextCustom, nextPri, nextSec) => {
            setCustomization(nextCustom);
            setPrimaryWeapon(nextPri);
            setSecondaryWeapon(nextSec);
            try {
              localStorage.setItem('mba_customization', JSON.stringify(nextCustom));
              localStorage.setItem('mba_primary', nextPri);
              localStorage.setItem('mba_secondary', nextSec);
            } catch {
              // ignore storage errors
            }
            // If paused in single player, update live player loadout immediately
            if (screenRef.current === 'paused' && simRef.current && !onlineActiveRef.current) {
              const p1 = simRef.current.soldiers.find((s) => s.id === 'p1');
              if (p1) {
                p1.customization = nextCustom;
                p1.name = nextCustom.name;
                p1.weapons[0] = { ...p1.weapons[0], weaponId: nextPri };
                p1.weapons[1] = { ...p1.weapons[1], weaponId: nextSec };
              }
            }
          }}
          onClose={() => setShowCustomize(false)}
        />
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Online Multiplayer Lobby Modal */}
      {showMultiplayer && (
        <MultiplayerModal
          connected={wsConnected}
          clientId={clientId}
          rooms={onlineRooms}
          currentRoom={currentRoom}
          errorMessage={mpError}
          customization={customization}
          primaryWeapon={primaryWeapon}
          secondaryWeapon={secondaryWeapon}
          onRefreshRooms={() => sendWs({ type: 'rooms:fetch' })}
          onCreateRoom={(opts) =>
            sendWs({
              type: 'room:create',
              roomName: opts.roomName,
              mapId: opts.mapId,
              mode: opts.mode,
              playerName: opts.playerName,
              customization,
              primaryWeapon,
              secondaryWeapon,
              matchDurationSec,
            })
          }
          onJoinRoom={(code, playerName) =>
            sendWs({
              type: 'room:join',
              code,
              playerName,
              customization,
              primaryWeapon,
              secondaryWeapon,
            })
          }
          onLeaveRoom={() => sendWs({ type: 'room:leave' })}
          onToggleReady={(ready) =>
            sendWs({ type: 'room:update_player', ready })
          }
          onSwitchTeam={(team) =>
            sendWs({ type: 'room:update_player', team })
          }
          onUpdateRoomSettings={(nextMap, nextMode) =>
            sendWs({
              type: 'room:update_settings',
              mapId: nextMap,
              mode: nextMode,
            })
          }
          onStartMatch={() => sendWs({ type: 'room:start' })}
          onClose={() => setShowMultiplayer(false)}
        />
      )}
    </main>
  );
}
