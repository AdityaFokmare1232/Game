import { useState } from 'react';
import { X, Users, Plus, LogIn, Play, RefreshCw } from 'lucide-react';
import { ALL_MAPS, getMap } from '../game/maps';
import type {
  MapId,
  OnlineRoomState,
  OnlineRoomSummary,
  SoldierCustomization,
  WeaponId,
} from '../game/types';

interface MultiplayerModalProps {
  connected: boolean;
  clientId: string | null;
  rooms: OnlineRoomSummary[];
  currentRoom: OnlineRoomState | null;
  errorMessage: string | null;
  customization: SoldierCustomization;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId;
  onRefreshRooms: () => void;
  onCreateRoom: (opts: {
    roomName: string;
    mapId: MapId;
    mode: 'online_dm' | 'online_tdm';
    playerName: string;
  }) => void;
  onJoinRoom: (code: string, playerName: string) => void;
  onLeaveRoom: () => void;
  onToggleReady: (ready: boolean) => void;
  onSwitchTeam: (team: 0 | 1) => void;
  onUpdateRoomSettings: (mapId: MapId, mode: 'online_dm' | 'online_tdm') => void;
  onStartMatch: () => void;
  onClose: () => void;
}

export function MultiplayerModal({
  connected,
  clientId,
  rooms,
  currentRoom,
  errorMessage,
  customization,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleReady,
  onSwitchTeam,
  onUpdateRoomSettings,
  onStartMatch,
  onClose,
}: MultiplayerModalProps) {
  const [roomName, setRoomName] = useState(`${customization.name || 'Ranger'}'s Room`);
  const [joinCode, setJoinCode] = useState('');
  const [createMap, setCreateMap] = useState<MapId>('desert_base');
  const [createMode, setCreateMode] = useState<'online_dm' | 'online_tdm'>('online_dm');

  const me = currentRoom?.players.find((p) => p.id === clientId);
  const isHost = currentRoom?.hostId === clientId;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Online Multiplayer Lobby"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#090d14]/80 p-4"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border-2 border-slate-700 bg-[#141a24] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <Users className="h-6 w-6 text-amber-400" />
            <div>
              <h2 className="font-display text-2xl font-extrabold text-white">
                Online Multiplayer
              </h2>
              <div className="text-xs text-slate-400">
                {connected
                  ? 'Connected to Real-Time Arena Server'
                  : 'Connecting to server...'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close multiplayer lobby"
            className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {errorMessage && (
            <div className="mb-4 rounded-lg border border-rose-500/50 bg-rose-500/15 px-4 py-2.5 text-sm font-medium text-rose-200">
              {errorMessage}
            </div>
          )}

          {!currentRoom ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              {/* Create Room */}
              <div className="md:col-span-5 space-y-4 rounded-xl border border-slate-800 bg-[#0d1219] p-5">
                <h3 className="font-display text-lg font-bold text-white">
                  Create Battle Room
                </h3>

                <div>
                  <label
                    htmlFor="room-name-input"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Room Name
                  </label>
                  <input
                    id="room-name-input"
                    type="text"
                    maxLength={24}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#141a24] px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="room-mode-select"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Mode
                  </label>
                  <select
                    id="room-mode-select"
                    value={createMode}
                    onChange={(e) =>
                      setCreateMode(e.target.value as 'online_dm' | 'online_tdm')
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#141a24] px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  >
                    <option value="online_dm">Deathmatch (Free-for-All)</option>
                    <option value="online_tdm">Team Deathmatch</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="room-map-select"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Arena Map
                  </label>
                  <select
                    id="room-map-select"
                    value={createMap}
                    onChange={(e) => setCreateMap(e.target.value as MapId)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#141a24] px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  >
                    {ALL_MAPS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={!connected}
                  onClick={() =>
                    onCreateRoom({
                      roomName: roomName.trim() || 'Battle Room',
                      mapId: createMap,
                      mode: createMode,
                      playerName: customization.name || 'Ranger',
                    })
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  Create Room
                </button>
              </div>

              {/* Join Room & Active List */}
              <div className="md:col-span-7 space-y-4">
                <div className="rounded-xl border border-slate-800 bg-[#0d1219] p-4">
                  <label
                    htmlFor="join-code-input"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Join by Room Code
                  </label>
                  <div className="mt-2 flex gap-2">
                    <input
                      id="join-code-input"
                      type="text"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="e.g. A7K2"
                      className="flex-1 rounded-lg border border-slate-700 bg-[#141a24] px-3.5 py-2 font-mono-num text-sm font-bold uppercase text-white focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!connected || joinCode.trim().length < 2}
                      onClick={() =>
                        onJoinRoom(joinCode.trim(), customization.name || 'Ranger')
                      }
                      className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                    >
                      <LogIn className="h-4 w-4" />
                      Join
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0d1219] p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-display text-base font-bold text-white">
                      Active Rooms ({rooms.length})
                    </h3>
                    <button
                      type="button"
                      onClick={onRefreshRooms}
                      className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:text-white"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Refresh
                    </button>
                  </div>

                  {rooms.length === 0 ? (
                    <div className="py-8 text-center text-sm text-slate-400">
                      No active rooms right now. Create one to invite friends or share the 4-letter code.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {rooms.map((r) => (
                        <div
                          key={r.code}
                          className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#141a24] px-4 py-3"
                        >
                          <div>
                            <div className="font-semibold text-white">
                              {r.name}{' '}
                              <span className="font-mono-num text-xs text-amber-400">
                                [{r.code}]
                              </span>
                            </div>
                            <div className="text-xs text-slate-400">
                              {getMap(r.mapId).name} ·{' '}
                              {r.mode === 'online_tdm' ? 'Team DM' : 'Deathmatch'} ·{' '}
                              {r.playerCount}/{r.maxPlayers} Players
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onJoinRoom(r.code, customization.name || 'Ranger')
                            }
                            className="rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
                          >
                            {r.status === 'playing' ? 'Join Live' : 'Join'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Inside Room Lobby */
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0d1219] p-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Room Code
                  </div>
                  <div className="font-mono-num text-3xl font-extrabold tracking-widest text-amber-400">
                    {currentRoom.code}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {isHost ? (
                    <>
                      <select
                        aria-label="Room Map"
                        value={currentRoom.mapId}
                        onChange={(e) =>
                          onUpdateRoomSettings(
                            e.target.value as MapId,
                            currentRoom.mode
                          )
                        }
                        className="rounded-lg border border-slate-700 bg-[#141a24] px-3 py-2 text-sm text-white"
                      >
                        {ALL_MAPS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Room Mode"
                        value={currentRoom.mode}
                        onChange={(e) =>
                          onUpdateRoomSettings(
                            currentRoom.mapId,
                            e.target.value as 'online_dm' | 'online_tdm'
                          )
                        }
                        className="rounded-lg border border-slate-700 bg-[#141a24] px-3 py-2 text-sm text-white"
                      >
                        <option value="online_dm">Deathmatch</option>
                        <option value="online_tdm">Team Deathmatch</option>
                      </select>
                    </>
                  ) : (
                    <div className="text-sm text-slate-300">
                      {getMap(currentRoom.mapId).name} ·{' '}
                      {currentRoom.mode === 'online_tdm'
                        ? 'Team Deathmatch'
                        : 'Deathmatch'}
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0d1219] p-4">
                <h3 className="mb-3 font-display text-base font-bold text-white">
                  Players in Room ({currentRoom.players.length}/8)
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {currentRoom.players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#141a24] px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/40"
                          style={{ backgroundColor: p.customization.outfitColor }}
                        />
                        <div>
                          <div className="text-sm font-bold text-white">
                            {p.name}
                            {p.isHost ? ' (Host)' : ''}
                          </div>
                          <div className="text-xs text-slate-400">
                            {currentRoom.mode === 'online_tdm'
                              ? p.team === 0
                                ? 'Alpha Squad'
                                : 'Bravo Squad'
                              : 'Solo Fighter'}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-bold ${
                          p.ready ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {p.ready ? 'Ready' : 'Waiting'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-700"
                >
                  Leave Room
                </button>

                <div className="flex items-center gap-2.5">
                  {currentRoom.mode === 'online_tdm' && me && (
                    <button
                      type="button"
                      onClick={() => onSwitchTeam(me.team === 0 ? 1 : 0)}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700"
                    >
                      Switch Team
                    </button>
                  )}
                  {me && !isHost && (
                    <button
                      type="button"
                      onClick={() => onToggleReady(!me.ready)}
                      className={`rounded-lg px-4 py-2 text-sm font-bold ${
                        me.ready
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-sky-500 text-slate-950'
                      }`}
                    >
                      {me.ready ? 'Ready' : 'Mark Ready'}
                    </button>
                  )}
                  {isHost && (
                    <button
                      type="button"
                      onClick={onStartMatch}
                      className="flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Launch Match
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
