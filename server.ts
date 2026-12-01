import http from 'http';
import path from 'path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { ArenaSimulation, EMPTY_INPUT } from './src/game/simulation';
import type {
  GameMode,
  MapId,
  OnlinePlayerSummary,
  OnlineRoomState,
  OnlineRoomSummary,
  PlayerInputState,
  SoldierCustomization,
  WeaponId,
} from './src/game/types';

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
}

interface RoomInstance {
  code: string;
  name: string;
  hostId: string;
  mapId: MapId;
  mode: 'online_dm' | 'online_tdm';
  matchDurationSec: number;
  status: 'lobby' | 'playing';
  players: Map<string, OnlinePlayerSummary>;
  inputs: Map<string, PlayerInputState>;
  sim: ArenaSimulation | null;
  intervalId: ReturnType<typeof setInterval> | null;
}

const DEFAULT_CUSTOMIZATION: SoldierCustomization = {
  name: 'Soldier',
  outfitColor: '#3B82F6',
  accentColor: '#F59E0B',
  helmet: 'tactical',
  camo: 'solid',
  jetpackColor: '#475569',
  skinTone: '#F1C27D',
};

const rooms = new Map<string, RoomInstance>();
const clients = new Map<string, ConnectedClient>();
let clientSeq = 1;

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  } while (rooms.has(code));
  return code;
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Soldier';
  const cleaned = raw.trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'Soldier';
}

function getRoomStatePayload(room: RoomInstance): OnlineRoomState {
  return {
    code: room.code,
    name: room.name,
    hostId: room.hostId,
    mapId: room.mapId,
    mode: room.mode,
    matchDurationSec: room.matchDurationSec,
    status: room.status,
    playerCount: room.players.size,
    maxPlayers: 8,
    players: Array.from(room.players.values()),
  };
}

function getRoomListPayload(): OnlineRoomSummary[] {
  return Array.from(rooms.values()).map((r) => ({
    code: r.code,
    name: r.name,
    mapId: r.mapId,
    mode: r.mode,
    playerCount: r.players.size,
    maxPlayers: 8,
    status: r.status,
  }));
}

function broadcastRoomList(): void {
  const list = getRoomListPayload();
  for (const client of clients.values()) {
    if (!client.roomCode) {
      sendJson(client.ws, { type: 'rooms:list', rooms: list });
    }
  }
}

function broadcastToRoom(room: RoomInstance, payload: unknown): void {
  const msg = JSON.stringify(payload);
  for (const playerId of room.players.keys()) {
    const client = clients.get(playerId);
    if (client && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(msg);
    }
  }
}

function stopRoomLoop(room: RoomInstance): void {
  if (room.intervalId) {
    clearInterval(room.intervalId);
    room.intervalId = null;
  }
  room.sim = null;
  room.status = 'lobby';
}

function startRoomMatch(room: RoomInstance): void {
  stopRoomLoop(room);
  room.status = 'playing';

  const sim = new ArenaSimulation(
    {
      mode: room.mode as GameMode,
      mapId: room.mapId,
      difficulty: 'medium',
      matchDurationSec: room.matchDurationSec,
      targetKills: 15,
      botCount: 0,
      primaryWeapon: 'assault_rifle',
      secondaryWeapon: 'pistol',
      p1Customization: DEFAULT_CUSTOMIZATION,
    },
    true
  );

  // Initialize pickups
  sim.pickups = sim.map.pickupSpots.map((spot, idx) => ({
    id: `pk_${idx}`,
    x: spot.x,
    y: spot.y,
    kind: spot.kind,
    weaponId: spot.weaponId,
    active: true,
    respawnTimer: 0,
    bobPhase: idx * 0.9,
  }));

  // Add connected players
  let idx = 0;
  for (const p of room.players.values()) {
    const team: 0 | 1 = room.mode === 'online_tdm' ? p.team : (idx % 2 === 0 ? 0 : 1);
    sim.addSoldier({
      id: p.id,
      name: p.name,
      isBot: false,
      team,
      customization: p.customization,
      primaryWeapon: p.primaryWeapon,
      secondaryWeapon: p.secondaryWeapon,
    });
    room.inputs.set(p.id, { ...EMPTY_INPUT });
    idx++;
  }

  // If solo in room, add 2 practice bots so online room is immediately lively
  if (room.players.size === 1) {
    sim.addSoldier({
      id: 'online_bot_1',
      name: 'Sentinel',
      isBot: true,
      botArchetype: 'skirmisher',
      team: 1,
      customization: {
        ...DEFAULT_CUSTOMIZATION,
        name: 'Sentinel',
        outfitColor: '#EF4444',
        helmet: 'visor',
      },
      primaryWeapon: 'assault_rifle',
      secondaryWeapon: 'pistol',
    });
  }

  room.sim = sim;
  broadcastToRoom(room, {
    type: 'match:started',
    room: getRoomStatePayload(room),
    snapshot: sim.getSnapshot(),
  });
  broadcastRoomList();

  let lastTime = Date.now();
  let tickCounter = 0;
  room.intervalId = setInterval(() => {
    if (!room.sim) return;
    const now = Date.now();
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    const inputMap: Record<string, PlayerInputState> = {};
    for (const [pid, inp] of room.inputs.entries()) {
      inputMap[pid] = { ...inp };
      // Clear edge-triggered flags after consumption
      inp.jumpJustPressed = false;
      inp.shootJustPressed = false;
      inp.reloadJustPressed = false;
      inp.grenadeJustPressed = false;
      inp.switchWeaponJustPressed = false;
      inp.selectSlot = undefined;
    }

    room.sim.step(dt, inputMap);
    tickCounter++;
    if (tickCounter % 2 === 0 || room.sim.matchOver) {
      broadcastToRoom(room, {
        type: 'match:snapshot',
        snapshot: room.sim.getSnapshot(),
      });
    }

    if (room.sim.matchOver) {
      const finalSnap = room.sim.getSnapshot();
      broadcastToRoom(room, { type: 'match:over', snapshot: finalSnap });
      stopRoomLoop(room);
      broadcastToRoom(room, { type: 'room:state', room: getRoomStatePayload(room) });
      broadcastRoomList();
    }
  }, 1000 / 60);
}

function removeClientFromRoom(client: ConnectedClient): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players.delete(client.id);
  room.inputs.delete(client.id);
  if (room.sim) {
    room.sim.removeSoldier(client.id);
  }

  if (room.players.size === 0) {
    stopRoomLoop(room);
    rooms.delete(room.code);
  } else {
    if (room.hostId === client.id) {
      const nextHost = room.players.values().next().value;
      if (nextHost) {
        nextHost.isHost = true;
        room.hostId = nextHost.id;
      }
    }
    broadcastToRoom(room, { type: 'room:state', room: getRoomStatePayload(room) });
  }
  broadcastRoomList();
}

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, players: clients.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomListPayload() });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = `p_${clientSeq++}_${Math.random().toString(36).slice(2, 6)}`;
    const client: ConnectedClient = { id: clientId, ws, roomCode: null };
    clients.set(clientId, client);

    sendJson(ws, {
      type: 'connected',
      clientId,
      rooms: getRoomListPayload(),
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (type === 'rooms:fetch') {
        sendJson(ws, { type: 'rooms:list', rooms: getRoomListPayload() });
        return;
      }

      if (type === 'room:create') {
        removeClientFromRoom(client);
        const code = generateRoomCode();
        const mapId = (msg.mapId as MapId) || 'desert_base';
        const mode: 'online_dm' | 'online_tdm' =
          msg.mode === 'online_tdm' ? 'online_tdm' : 'online_dm';
        const playerName = sanitizeName(msg.playerName);
        const roomName = sanitizeName(msg.roomName || `${playerName}'s Arena`);
        const customization = (msg.customization as SoldierCustomization) || {
          ...DEFAULT_CUSTOMIZATION,
          name: playerName,
        };
        const primaryWeapon = (msg.primaryWeapon as WeaponId) || 'assault_rifle';
        const secondaryWeapon = (msg.secondaryWeapon as WeaponId) || 'pistol';
        const matchDurationSec =
          typeof msg.matchDurationSec === 'number' &&
          msg.matchDurationSec >= 60 &&
          msg.matchDurationSec <= 600
            ? msg.matchDurationSec
            : 180;

        const room: RoomInstance = {
          code,
          name: roomName,
          hostId: clientId,
          mapId,
          mode,
          matchDurationSec,
          status: 'lobby',
          players: new Map(),
          inputs: new Map(),
          sim: null,
          intervalId: null,
        };

        room.players.set(clientId, {
          id: clientId,
          name: playerName,
          team: 0,
          ready: true,
          isHost: true,
          customization: { ...customization, name: playerName },
          primaryWeapon,
          secondaryWeapon,
        });

        rooms.set(code, room);
        client.roomCode = code;
        sendJson(ws, { type: 'room:joined', room: getRoomStatePayload(room) });
        broadcastRoomList();
        return;
      }

      if (type === 'room:join') {
        const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: `Room "${code}" not found.` });
          return;
        }
        if (room.players.size >= 8) {
          sendJson(ws, { type: 'room:error', message: 'Room is full (8/8).' });
          return;
        }
        removeClientFromRoom(client);
        const playerName = sanitizeName(msg.playerName);
        const customization = (msg.customization as SoldierCustomization) || {
          ...DEFAULT_CUSTOMIZATION,
          name: playerName,
        };
        const primaryWeapon = (msg.primaryWeapon as WeaponId) || 'assault_rifle';
        const secondaryWeapon = (msg.secondaryWeapon as WeaponId) || 'pistol';

        const team0Count = Array.from(room.players.values()).filter((p) => p.team === 0).length;
        const team1Count = room.players.size - team0Count;
        const team: 0 | 1 = team0Count <= team1Count ? 0 : 1;

        const playerSummary: OnlinePlayerSummary = {
          id: clientId,
          name: playerName,
          team,
          ready: false,
          isHost: false,
          customization: { ...customization, name: playerName },
          primaryWeapon,
          secondaryWeapon,
        };
        room.players.set(clientId, playerSummary);
        client.roomCode = code;

        if (room.status === 'playing' && room.sim) {
          room.sim.addSoldier({
            id: clientId,
            name: playerName,
            isBot: false,
            team,
            customization: playerSummary.customization,
            primaryWeapon,
            secondaryWeapon,
          });
          room.inputs.set(clientId, { ...EMPTY_INPUT });
          sendJson(ws, {
            type: 'match:started',
            room: getRoomStatePayload(room),
            snapshot: room.sim.getSnapshot(),
          });
        } else {
          sendJson(ws, { type: 'room:joined', room: getRoomStatePayload(room) });
        }
        broadcastToRoom(room, { type: 'room:state', room: getRoomStatePayload(room) });
        broadcastRoomList();
        return;
      }

      if (type === 'room:leave') {
        removeClientFromRoom(client);
        sendJson(ws, { type: 'room:left', rooms: getRoomListPayload() });
        return;
      }

      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;

      if (type === 'room:update_player') {
        const player = room.players.get(clientId);
        if (!player) return;
        if (typeof msg.ready === 'boolean') player.ready = msg.ready;
        if (msg.team === 0 || msg.team === 1) player.team = msg.team;
        if (msg.primaryWeapon) player.primaryWeapon = msg.primaryWeapon as WeaponId;
        if (msg.secondaryWeapon) player.secondaryWeapon = msg.secondaryWeapon as WeaponId;
        if (msg.customization) {
          player.customization = msg.customization as SoldierCustomization;
        }
        broadcastToRoom(room, { type: 'room:state', room: getRoomStatePayload(room) });
        return;
      }

      if (type === 'room:update_settings' && room.hostId === clientId) {
        if (msg.mapId) room.mapId = msg.mapId as MapId;
        if (msg.mode === 'online_dm' || msg.mode === 'online_tdm') room.mode = msg.mode;
        broadcastToRoom(room, { type: 'room:state', room: getRoomStatePayload(room) });
        broadcastRoomList();
        return;
      }

      if (type === 'room:start' && room.hostId === clientId) {
        startRoomMatch(room);
        return;
      }

      if (type === 'match:input' && room.status === 'playing' && msg.input) {
        const prev = room.inputs.get(clientId) ?? { ...EMPTY_INPUT };
        const incoming = msg.input as PlayerInputState;
        room.inputs.set(clientId, {
          ...incoming,
          jumpJustPressed: prev.jumpJustPressed || incoming.jumpJustPressed,
          shootJustPressed: prev.shootJustPressed || incoming.shootJustPressed,
          reloadJustPressed: prev.reloadJustPressed || incoming.reloadJustPressed,
          grenadeJustPressed: prev.grenadeJustPressed || incoming.grenadeJustPressed,
          switchWeaponJustPressed:
            prev.switchWeaponJustPressed || incoming.switchWeaponJustPressed,
        });
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(client);
      clients.delete(clientId);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Mini Battle Arena server listening on http://localhost:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
