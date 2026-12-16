import express from 'express';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { applyGameAction, createInitialGameState, sanitizeStateForPlayer } from './src/shared/catanRules.ts';
import { chooseAiAction, fillEmptySeatsWithAi, isAiPlayerId } from './src/shared/aiPlayer.ts';
import type {
  ClientMessage,
  GameState,
  LobbyPlayer,
  MapVariant,
  PlayerColor,
  RoomSummary,
  ServerMessage,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PLAYER_COLORS: PlayerColor[] = ['crimson', 'cobalt', 'gold', 'emerald'];

interface ClientSocket {
  readyState: number;
  send(data: string): void;
  close(): void;
  terminate(): void;
  ping(): void;
}

interface HttpSession {
  id: string;
  client: ConnectedClient;
  queue: ServerMessage[];
  waiter: { finish: () => void } | null;
}

interface ConnectedClient {
  ws: ClientSocket;
  transport: 'ws' | 'http';
  clientToken: string | null;
  roomCode: string | null;
  isAlive: boolean;
  lastSeen: number;
  httpSession?: HttpSession;
}

interface Room {
  code: string;
  status: 'WAITING' | 'IN_GAME';
  isOpen: boolean;
  mapVariant: MapVariant;
  maxPlayers: number;
  players: LobbyPlayer[];
  state: GameState | null;
  resumedFromSaveName: string | null;
  lastActivityAt: number;
  aiTimer: NodeJS.Timeout | null;
}

const rooms = new Map<string, Room>();
const clients = new Set<ConnectedClient>();
const httpSessions = new Map<string, HttpSession>();

function generateRoomCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += letters[Math.floor(Math.random() * letters.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

function sendJson(ws: ClientSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function toRoomSummary(room: Room): RoomSummary {
  return {
    code: room.code,
    status: room.status,
    isOpen: room.isOpen,
    mapVariant: room.mapVariant,
    maxPlayers: room.maxPlayers,
    players: room.players,
    resumedFromSaveName: room.resumedFromSaveName,
  };
}

function getClientPlayerInRoom(room: Room, clientToken: string | null): LobbyPlayer | null {
  if (!clientToken) return null;
  return room.players.find((p) => p.claimedByToken === clientToken) || null;
}

function broadcastRoomLobby(room: Room): void {
  const summary = toRoomSummary(room);
  for (const c of clients) {
    if (c.roomCode === room.code) {
      const seat = getClientPlayerInRoom(room, c.clientToken);
      sendJson(c.ws, {
        type: 'ROOM_UPDATED',
        room: summary,
        yourPlayerId: seat?.id || null,
        yourSeatIndex: seat ? seat.seatIndex : null,
      });
    }
  }
}

function broadcastGameState(room: Room): void {
  if (!room.state) return;
  for (const c of clients) {
    if (c.roomCode === room.code) {
      const seat = getClientPlayerInRoom(room, c.clientToken);
      const viewerId = seat?.id || null;
      sendJson(c.ws, {
        type: 'STATE_UPDATE',
        state: sanitizeStateForPlayer(room.state, viewerId),
        yourPlayerId: viewerId,
      });
    }
  }
}

function detachClientFromRoom(client: ConnectedClient): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  if (client.clientToken) {
    const seat = room.players.find((p) => p.claimedByToken === client.clientToken);
    if (seat) {
      // Only mark offline if no other socket shares this token
      const stillConnected = Array.from(clients).some(
        (other) =>
          other !== client &&
          other.roomCode === room.code &&
          other.clientToken === client.clientToken &&
          other.ws.readyState === WebSocket.OPEN
      );
      if (!stillConnected) {
        seat.connected = false;
        if (room.state) {
          const statePlayer = room.state.players.find((p) => p.id === seat.id);
          if (statePlayer) statePlayer.connected = false;
        }
        broadcastRoomLobby(room);
        if (room.state) broadcastGameState(room);
      }
    }
  }
}

function pickAvailableColor(players: LobbyPlayer[]): PlayerColor {
  const used = new Set(players.map((p) => p.color));
  return PLAYER_COLORS.find((c) => !used.has(c)) || 'crimson';
}

const AI_TURN_DELAY_MS = 650;

function clearAiTimer(room: Room): void {
  if (room.aiTimer) {
    clearTimeout(room.aiTimer);
    room.aiTimer = null;
  }
}

function scheduleAiTurn(room: Room): void {
  clearAiTimer(room);
  if (room.status !== 'IN_GAME' || !room.state) return;
  if (!chooseAiAction(room.state)) return;
  room.aiTimer = setTimeout(() => {
    room.aiTimer = null;
    if (room.status !== 'IN_GAME' || !room.state) return;
    const decision = chooseAiAction(room.state);
    if (!decision) return;
    const result = applyGameAction(room.state, decision.playerId, decision.action);
    if (!result.ok) {
      console.error(`AI action rejected (${decision.action.type}): ${result.error}`);
      return;
    }
    room.state = result.state;
    room.lastActivityAt = Date.now();
    broadcastGameState(room);
    scheduleAiTurn(room);
  }, AI_TURN_DELAY_MS);
}

function handleMessage(client: ConnectedClient, raw: string): void {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    sendJson(client.ws, { type: 'ERROR', message: 'Invalid message format.' });
    return;
  }

  if (msg.type === 'PING') {
    sendJson(client.ws, { type: 'PONG' });
    return;
  }

  if (msg.type === 'CREATE_ROOM') {
    detachClientFromRoom(client);
    const code = generateRoomCode();
    const cleanName = (msg.playerName || 'Host').trim().slice(0, 24) || 'Host';
    client.clientToken = msg.clientToken;
    client.roomCode = code;

    if (msg.savedState && msg.savedState.players?.length >= 2) {
      // Resume saved game over online multiplayer
      const saved = JSON.parse(JSON.stringify(msg.savedState)) as GameState;
      const lobbyPlayers: LobbyPlayer[] = saved.players.map((sp, idx) => ({
        seatIndex: idx,
        id: sp.id,
        name: sp.name,
        color: sp.color,
        connected: idx === 0,
        isHost: idx === 0,
        claimedByToken: idx === 0 ? msg.clientToken : null,
      }));
      saved.players.forEach((sp, idx) => {
        sp.connected = idx === 0;
      });

      const room: Room = {
        code,
        status: 'WAITING',
        isOpen: msg.isOpen ?? true,
        mapVariant: saved.mapVariant,
        maxPlayers: saved.players.length,
        players: lobbyPlayers,
        state: saved,
        resumedFromSaveName: msg.savedName || 'Saved Expedition',
        lastActivityAt: Date.now(),
        aiTimer: null,
      };
      rooms.set(code, room);

      sendJson(client.ws, {
        type: 'ROOM_JOINED',
        code,
        yourPlayerId: lobbyPlayers[0].id,
        yourSeatIndex: 0,
        room: toRoomSummary(room),
        state: null,
      });
      return;
    }

    const maxPlayers = Math.min(4, Math.max(2, msg.maxPlayers || 2));
    const hostPlayer: LobbyPlayer = {
      seatIndex: 0,
      id: `p_${Math.random().toString(36).slice(2, 8)}`,
      name: cleanName,
      color: 'crimson',
      connected: true,
      isHost: true,
      claimedByToken: msg.clientToken,
    };

    const room: Room = {
      code,
      status: 'WAITING',
      isOpen: msg.isOpen ?? true,
      mapVariant: msg.mapVariant || 'shuffled',
      maxPlayers,
      players: [hostPlayer],
      state: null,
      resumedFromSaveName: null,
      lastActivityAt: Date.now(),
      aiTimer: null,
    };
    rooms.set(code, room);

    sendJson(client.ws, {
      type: 'ROOM_JOINED',
      code,
      yourPlayerId: hostPlayer.id,
      yourSeatIndex: 0,
      room: toRoomSummary(room),
      state: null,
    });
    return;
  }

  if (msg.type === 'JOIN_ROOM') {
    const code = (msg.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      sendJson(client.ws, { type: 'ERROR', message: `Room "${code}" was not found.` });
      return;
    }

    detachClientFromRoom(client);
    client.clientToken = msg.clientToken;
    client.roomCode = code;
    room.lastActivityAt = Date.now();
    const cleanName = (msg.playerName || 'Settler').trim().slice(0, 24) || 'Settler';

    // Check if returning with matching token
    let seat = room.players.find((p) => p.claimedByToken === msg.clientToken) || null;

    if (!seat && room.resumedFromSaveName) {
      // Auto-claim first unclaimed seat if only 1 left, otherwise let them pick in waiting room
      const unclaimed = room.players.filter((p) => p.claimedByToken === null && !isAiPlayerId(p.id));
      if (unclaimed.length === 1) {
        seat = unclaimed[0];
        seat.claimedByToken = msg.clientToken;
        seat.connected = true;
        if (room.state) {
          const sp = room.state.players.find((p) => p.id === seat!.id);
          if (sp) sp.connected = true;
        }
      }
    } else if (!seat && room.status === 'WAITING') {
      if (room.players.length >= room.maxPlayers) {
        client.roomCode = null;
        sendJson(client.ws, { type: 'ERROR', message: `Room "${code}" is already full.` });
        return;
      }
      seat = {
        seatIndex: room.players.length,
        id: `p_${Math.random().toString(36).slice(2, 8)}`,
        name: cleanName,
        color: pickAvailableColor(room.players),
        connected: true,
        isHost: false,
        claimedByToken: msg.clientToken,
      };
      room.players.push(seat);
    } else if (seat) {
      seat.connected = true;
      if (room.state) {
        const sp = room.state.players.find((p) => p.id === seat!.id);
        if (sp) sp.connected = true;
      }
    } else if (room.status === 'IN_GAME') {
      // Allow joining an unclaimed seat in progress if any exist
      const unclaimed = room.players.find((p) => p.claimedByToken === null && !isAiPlayerId(p.id));
      if (unclaimed) {
        unclaimed.claimedByToken = msg.clientToken;
        unclaimed.connected = true;
        seat = unclaimed;
      }
    }

    sendJson(client.ws, {
      type: 'ROOM_JOINED',
      code,
      yourPlayerId: seat?.id || null,
      yourSeatIndex: seat ? seat.seatIndex : null,
      room: toRoomSummary(room),
      state:
        room.status === 'IN_GAME' && room.state
          ? sanitizeStateForPlayer(room.state, seat?.id || null)
          : null,
    });

    broadcastRoomLobby(room);
    if (room.status === 'IN_GAME' && room.state) {
      broadcastGameState(room);
    }
    return;
  }

  if (!client.roomCode || !client.clientToken) {
    sendJson(client.ws, { type: 'ERROR', message: 'You are not in an active room.' });
    return;
  }

  const room = rooms.get(client.roomCode);
  if (!room) {
    sendJson(client.ws, { type: 'ERROR', message: 'Room no longer exists.' });
    return;
  }
  room.lastActivityAt = Date.now();

  if (msg.type === 'CLAIM_SEAT') {
    const targetSeat = room.players.find((p) => p.seatIndex === msg.seatIndex);
    if (!targetSeat) {
      sendJson(client.ws, { type: 'ERROR', message: 'Seat does not exist.' });
      return;
    }
    if (isAiPlayerId(targetSeat.id)) {
      sendJson(client.ws, { type: 'ERROR', message: 'AI seats cannot be claimed.' });
      return;
    }
    if (targetSeat.claimedByToken && targetSeat.claimedByToken !== client.clientToken) {
      sendJson(client.ws, { type: 'ERROR', message: 'That seat is already claimed by another player.' });
      return;
    }

    // Release any previous seat held by this client token
    for (const p of room.players) {
      if (p.claimedByToken === client.clientToken && p.seatIndex !== msg.seatIndex) {
        p.claimedByToken = null;
        p.connected = false;
      }
    }

    targetSeat.claimedByToken = client.clientToken;
    targetSeat.connected = true;
    if (msg.playerName && !room.resumedFromSaveName) {
      targetSeat.name = msg.playerName.trim().slice(0, 24) || targetSeat.name;
    }
    if (room.state) {
      const sp = room.state.players.find((p) => p.id === targetSeat.id);
      if (sp) sp.connected = true;
    }

    broadcastRoomLobby(room);
    return;
  }

  const mySeat = getClientPlayerInRoom(room, client.clientToken);

  if (msg.type === 'UPDATE_LOBBY_PLAYER') {
    if (!mySeat || room.status !== 'WAITING') return;

    if (typeof msg.name === 'string' && !room.resumedFromSaveName) {
      mySeat.name = msg.name.trim().slice(0, 24) || mySeat.name;
    }
    if (msg.color && !room.resumedFromSaveName) {
      const colorTaken = room.players.some(
        (p) => p.seatIndex !== mySeat.seatIndex && p.color === msg.color
      );
      if (!colorTaken) {
        mySeat.color = msg.color;
      }
    }
    if (mySeat.isHost) {
      if (msg.mapVariant && !room.resumedFromSaveName) {
        room.mapVariant = msg.mapVariant;
      }
      if (typeof msg.maxPlayers === 'number' && !room.resumedFromSaveName) {
        const clamped = Math.min(4, Math.max(2, msg.maxPlayers));
        if (clamped >= room.players.length) {
          room.maxPlayers = clamped;
        }
      }
      if (typeof msg.isOpen === 'boolean') {
        room.isOpen = msg.isOpen;
      }
    }

    broadcastRoomLobby(room);
    return;
  }

  if (msg.type === 'START_GAME') {
    if (!mySeat?.isHost) {
      sendJson(client.ws, { type: 'ERROR', message: 'Only the room host can start the game.' });
      return;
    }
    if (room.resumedFromSaveName && room.state) {
      room.status = 'IN_GAME';
      room.state.updatedAt = Date.now();
      broadcastRoomLobby(room);
      broadcastGameState(room);
      scheduleAiTurn(room);
      return;
    }

    let setupPlayers = room.players.map((p) => ({ id: p.id, name: p.name, color: p.color }));
    if (setupPlayers.length < room.maxPlayers) {
      setupPlayers = fillEmptySeatsWithAi(setupPlayers, room.maxPlayers);
      for (const setup of setupPlayers) {
        if (!room.players.some((p) => p.id === setup.id)) {
          room.players.push({
            seatIndex: room.players.length,
            id: setup.id,
            name: setup.name,
            color: setup.color,
            connected: true,
            isHost: false,
            claimedByToken: null,
          });
        }
      }
    }
    room.status = 'IN_GAME';
    room.state = createInitialGameState(setupPlayers, room.mapVariant);
    broadcastRoomLobby(room);
    broadcastGameState(room);
    scheduleAiTurn(room);
    return;
  }

  if (msg.type === 'GAME_ACTION') {
    if (room.status !== 'IN_GAME' || !room.state || !mySeat || isAiPlayerId(mySeat.id)) {
      sendJson(client.ws, { type: 'ERROR', message: 'Game is not active.' });
      return;
    }
    clearAiTimer(room);
    const result = applyGameAction(room.state, mySeat.id, msg.action);
    if (!result.ok) {
      sendJson(client.ws, { type: 'ERROR', message: result.error });
      scheduleAiTurn(room);
      return;
    }
    room.state = result.state;
    room.lastActivityAt = Date.now();
    broadcastGameState(room);
    scheduleAiTurn(room);
    return;
  }

  if (msg.type === 'REQUEST_SAVE_SNAPSHOT') {
    if (!room.state) {
      sendJson(client.ws, { type: 'ERROR', message: 'No active game state to save.' });
      return;
    }
    sendJson(client.ws, {
      type: 'SAVE_SNAPSHOT',
      state: room.state,
    });
  }
}

function flushHttpWaiter(session: HttpSession): void {
  const waiter = session.waiter;
  if (!waiter) return;
  session.waiter = null;
  waiter.finish();
}

function removeHttpSession(session: HttpSession): void {
  if (!httpSessions.has(session.id)) return;
  httpSessions.delete(session.id);
  flushHttpWaiter(session);
  session.client.ws.close();
  detachClientFromRoom(session.client);
  clients.delete(session.client);
  if (session.client.httpSession === session) {
    session.client.httpSession = undefined;
  }
}

function createHttpSession(): HttpSession {
  const id = randomUUID();
  let session!: HttpSession;
  const socket: ClientSocket = {
    readyState: WebSocket.OPEN,
    send(data: string) {
      try {
        session.queue.push(JSON.parse(data) as ServerMessage);
      } catch {
        return;
      }
      flushHttpWaiter(session);
    },
    close() {
      socket.readyState = WebSocket.CLOSED;
    },
    terminate() {
      socket.readyState = WebSocket.CLOSED;
    },
    ping() {},
  };
  const client: ConnectedClient = {
    ws: socket,
    transport: 'http',
    clientToken: null,
    roomCode: null,
    isAlive: true,
    lastSeen: Date.now(),
  };
  session = { id, client, queue: [], waiter: null };
  client.httpSession = session;
  httpSessions.set(id, session);
  clients.add(client);
  return session;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // HTTP long-poll transport used when WebSocket upgrades are unavailable (for example behind some proxies).
  app.post('/api/transport/connect', (_req, res) => {
    const session = createHttpSession();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ id: session.id });
  });

  app.post('/api/transport/send', (req, res) => {
    const sessionId = typeof req.body?.id === 'string' ? req.body.id : '';
    const session = sessionId ? httpSessions.get(sessionId) : undefined;
    if (!session) {
      res.status(404).json({ error: 'Transport session not found.' });
      return;
    }
    const message = req.body?.message;
    if (!message || typeof message !== 'object') {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }
    session.client.lastSeen = Date.now();
    handleMessage(session.client, JSON.stringify(message));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  app.post('/api/transport/disconnect', (req, res) => {
    const sessionId = typeof req.body?.id === 'string' ? req.body.id : '';
    const session = sessionId ? httpSessions.get(sessionId) : undefined;
    if (session) removeHttpSession(session);
    res.json({ ok: true });
  });

  app.get('/api/transport/poll', async (req, res) => {
    const sessionId = typeof req.query.id === 'string' ? req.query.id : '';
    const session = sessionId ? httpSessions.get(sessionId) : undefined;
    if (!session) {
      res.status(404).json({ error: 'Transport session not found.' });
      return;
    }
    session.client.lastSeen = Date.now();

    if (session.queue.length === 0) {
      const waitMs = Math.min(20000, Math.max(0, Number(req.query.wait) || 15000));
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (session.waiter?.finish === finish) session.waiter = null;
          resolve();
        };
        const timer = setTimeout(finish, waitMs);
        session.waiter = { finish };
        req.on('close', finish);
      });
    }

    if (res.writableEnded) return;
    if (!httpSessions.has(session.id)) {
      res.status(404).json({ error: 'Transport session not found.' });
      return;
    }
    session.client.lastSeen = Date.now();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ messages: session.queue.splice(0, 100) });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const openRooms = Array.from(rooms.values())
      .filter((r) => {
        if (!r.isOpen) return false;
        if (r.status === 'WAITING') {
          if (r.resumedFromSaveName) {
            return r.players.some((p) => p.claimedByToken === null);
          }
          return r.players.length < r.maxPlayers;
        }
        return false;
      })
      .sort((a, b) => b.lastActivityAt - a.lastActivityAt)
      .map((r) => toRoomSummary(r));

    res.json({ rooms: openRooms });
  });

  app.get('/api/network-info', (req, res) => {
    const interfaces = os.networkInterfaces();
    const addresses: string[] = [];
    for (const ifaceList of Object.values(interfaces)) {
      if (!ifaceList) continue;
      for (const info of ifaceList) {
        if (info.family === 'IPv4' && !info.internal) {
          addresses.push(info.address);
        }
      }
    }
    res.json({
      port: PORT,
      lanAddresses: addresses,
      hostHeader: req.headers.host || '',
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const client: ConnectedClient = {
      ws,
      transport: 'ws',
      clientToken: null,
      roomCode: null,
      isAlive: true,
      lastSeen: Date.now(),
    };
    clients.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      handleMessage(client, data.toString());
    });

    ws.on('close', () => {
      detachClientFromRoom(client);
      clients.delete(client);
    });
  });

  // Periodic heartbeat & stale room cleanup
  setInterval(() => {
    const now = Date.now();
    for (const c of Array.from(clients)) {
      if (c.transport === 'http') {
        if (c.httpSession && now - c.lastSeen > 90000) {
          removeHttpSession(c.httpSession);
        }
        continue;
      }
      if (!c.isAlive) {
        c.ws.terminate();
        continue;
      }
      c.isAlive = false;
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.ping();
      }
    }

    for (const [code, room] of rooms.entries()) {
      const anyConnected = room.players.some((p) => p.connected);
      const maxIdle = anyConnected ? 4 * 60 * 60 * 1000 : 45 * 60 * 1000;
      if (now - room.lastActivityAt > maxIdle) {
        clearAiTimer(room);
        rooms.delete(code);
      }
    }
  }, 30000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Settlers of Newfoundland server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
