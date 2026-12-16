import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameView } from './components/GameView.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import { RulesModal } from './components/RulesModal.tsx';
import { WaitingRoom } from './components/WaitingRoom.tsx';
import { applyGameAction, createInitialGameState } from './shared/catanRules.ts';
import { chooseAiAction, fillEmptySeatsWithAi } from './shared/aiPlayer.ts';
import type {
  ClientMessage,
  GameAction,
  GameState,
  PlayerColor,
  RoomSummary,
  SavedGameRecord,
  ServerMessage,
} from './shared/types.ts';
import {
  autoSaveGame,
  buildSaveRecord,
  deleteSavedGame,
  getClientToken,
  getStoredPlayerName,
  loadSavedGames,
  parseImportedSaveFile,
  saveGameRecord,
  setStoredPlayerName,
} from './utils/storage.ts';

type AppScreen = 'LOBBY' | 'WAITING_ROOM' | 'GAME';

type OnlineTransport = {
  kind: 'ws' | 'http';
  readonly readyState: number;
  send(data: string): void;
  close(): void;
};

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('LOBBY');
  const [mode, setMode] = useState<'online' | 'local'>('online');
  const [playerName, setPlayerName] = useState<string>(() => getStoredPlayerName() || 'Settler');
  const [clientToken] = useState<string>(() => getClientToken());
  const [savedGames, setSavedGames] = useState<SavedGameRecord[]>(() => loadSavedGames());

  // Online Room State
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [yourPlayerId, setYourPlayerId] = useState<string | null>(null);
  const [yourSeatIndex, setYourSeatIndex] = useState<number | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);

  // Local Pass & Play replay config
  const [lastLocalConfig, setLastLocalConfig] = useState<{
    players: Array<{ name: string; color: PlayerColor }>;
    mapVariant: 'stock' | 'shuffled';
  } | null>(null);

  const transportRef = useRef<OnlineTransport | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pendingSaveMetaRef = useRef<{ name: string; downloadJson: boolean } | null>(null);
  const activeRoomCodeRef = useRef<string | null>(null);

  useEffect(() => {
    activeRoomCodeRef.current = room?.code || null;
  }, [room?.code]);

  const handleChangePlayerName = (name: string) => {
    setPlayerName(name);
    setStoredPlayerName(name);
  };

  const persistSaveSnapshot = useCallback(
    (stateToSave: GameState, customName: string, downloadJson: boolean) => {
      const record = buildSaveRecord(stateToSave, customName);
      const updated = saveGameRecord(record);
      setSavedGames(updated);

      if (downloadJson) {
        const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `settlers-newfoundland-turn-${record.turnNumber}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    },
    []
  );

  const handleServerPayload = useCallback(
    (raw: string) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(raw) as ServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'ERROR') {
        setErrorMessage(msg.message);
        return;
      }

      if (msg.type === 'ROOM_JOINED') {
        setErrorMessage(null);
        setMode('online');
        setRoom(msg.room);
        setYourPlayerId(msg.yourPlayerId);
        setYourSeatIndex(msg.yourSeatIndex);
        // Sync room code to URL without reloading
        const url = new URL(window.location.href);
        url.searchParams.set('room', msg.code);
        window.history.replaceState({}, '', url.toString());

        if (msg.state) {
          setGameState(msg.state);
          setScreen('GAME');
        } else {
          setGameState(null);
          setScreen('WAITING_ROOM');
        }
        return;
      }

      if (msg.type === 'ROOM_UPDATED') {
        setRoom(msg.room);
        setYourPlayerId(msg.yourPlayerId);
        setYourSeatIndex(msg.yourSeatIndex);
        return;
      }

      if (msg.type === 'STATE_UPDATE') {
        setGameState(msg.state);
        setYourPlayerId(msg.yourPlayerId);
        setScreen('GAME');
        return;
      }

      if (msg.type === 'SAVE_SNAPSHOT') {
        const meta = pendingSaveMetaRef.current || {
          name: `Turn ${msg.state.turnNumber} · Newfoundland`,
          downloadJson: false,
        };
        pendingSaveMetaRef.current = null;
        persistSaveSnapshot(msg.state, meta.name, meta.downloadJson);
        autoSaveGame(msg.state);
        setSavedGames(loadSavedGames());
      }
    },
    [persistSaveSnapshot]
  );

  const connectSocket = useCallback((): Promise<OnlineTransport> => {
    const scheduleReconnect = () => {
      if (!activeRoomCodeRef.current || reconnectTimerRef.current !== null) return;
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        const code = activeRoomCodeRef.current;
        if (!code) return;
        connectSocket()
          .then((sock) => {
            const payload: ClientMessage = {
              type: 'JOIN_ROOM',
              code,
              playerName: getStoredPlayerName() || 'Settler',
              clientToken,
            };
            sock.send(JSON.stringify(payload));
          })
          .catch(() => {
            scheduleReconnect();
          });
      }, 1800);
    };

    const connectHttp = async (): Promise<OnlineTransport> => {
      const response = await fetch('/api/transport/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!response.ok) {
        throw new Error('Could not connect to the multiplayer server.');
      }
      const payload = (await response.json()) as { id?: string };
      if (!payload.id) {
        throw new Error('Could not connect to the multiplayer server.');
      }
      const sessionId = payload.id;
      let stopped = false;
      let pollAbort: AbortController | null = null;
      let sendChain: Promise<void> = Promise.resolve();
      let transport: OnlineTransport;

      const stop = (notifyServer: boolean) => {
        if (stopped) return;
        stopped = true;
        pollAbort?.abort();
        pollAbort = null;
        if (transportRef.current === transport) transportRef.current = null;
        if (notifyServer) {
          void fetch('/api/transport/disconnect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: sessionId }),
            keepalive: true,
          }).catch(() => {});
        }
      };

      const dropAndReconnect = () => {
        if (stopped) return;
        stop(false);
        scheduleReconnect();
      };

      transport = {
        kind: 'http',
        get readyState() {
          return stopped ? WebSocket.CLOSED : WebSocket.OPEN;
        },
        send(data: string) {
          if (stopped) return;
          let message: ClientMessage;
          try {
            message = JSON.parse(data) as ClientMessage;
          } catch {
            return;
          }
          sendChain = sendChain
            .then(async () => {
              if (stopped) return;
              const res = await fetch('/api/transport/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: sessionId, message }),
              });
              if (res.status === 404) throw new Error('Transport expired.');
              if (!res.ok) throw new Error('Message send failed.');
            })
            .catch(() => {
              dropAndReconnect();
            });
        },
        close() {
          stop(true);
        },
      };

      const pollLoop = async () => {
        while (!stopped) {
          const controller = new AbortController();
          pollAbort = controller;
          let res: Response;
          try {
            res = await fetch(
              `/api/transport/poll?id=${encodeURIComponent(sessionId)}&wait=15000`,
              { method: 'GET', cache: 'no-store', signal: controller.signal }
            );
          } catch {
            if (stopped) return;
            await new Promise((resolve) => window.setTimeout(resolve, 600));
            if (stopped) return;
            dropAndReconnect();
            return;
          }
          if (stopped) return;
          if (res.status === 404) {
            dropAndReconnect();
            return;
          }
          if (!res.ok) {
            await new Promise((resolve) => window.setTimeout(resolve, 1200));
            continue;
          }
          let data: { messages?: ServerMessage[] };
          try {
            data = (await res.json()) as { messages?: ServerMessage[] };
          } catch {
            if (stopped) return;
            continue;
          }
          if (stopped) return;
          for (const msg of data.messages || []) {
            handleServerPayload(JSON.stringify(msg));
          }
        }
      };
      void pollLoop();
      return transport;
    };

    return new Promise((resolve, reject) => {
      if (transportRef.current && transportRef.current.readyState === WebSocket.OPEN) {
        resolve(transportRef.current);
        return;
      }

      if (transportRef.current) {
        transportRef.current.close();
        transportRef.current = null;
      }

      let ws: WebSocket | null = null;
      let wsTransport: OnlineTransport | null = null;
      let settled = false;
      let abandoned = false;
      let fallbackStarted = false;

      const startFallback = () => {
        if (fallbackStarted) return;
        fallbackStarted = true;
        abandoned = true;
        window.clearTimeout(fallbackTimer);
        try {
          ws?.close();
        } catch {
          // ignore
        }
        connectHttp()
          .then((transport) => {
            if (settled) return;
            settled = true;
            transportRef.current = transport;
            resolve(transport);
          })
          .catch((err) => {
            if (settled) return;
            settled = true;
            reject(
              err instanceof Error ? err : new Error('Could not connect to the multiplayer server.')
            );
          });
      };

      const fallbackTimer = window.setTimeout(() => {
        if (!settled && !fallbackStarted) startFallback();
      }, 2000);

      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      } catch {
        startFallback();
        return;
      }

      ws.onopen = () => {
        if (abandoned) {
          try {
            ws?.close();
          } catch {
            // ignore
          }
          return;
        }
        window.clearTimeout(fallbackTimer);
        settled = true;
        wsTransport = {
          kind: 'ws',
          get readyState() {
            return ws ? ws.readyState : WebSocket.CLOSED;
          },
          send(data: string) {
            if (ws && ws.readyState === WebSocket.OPEN) ws.send(data);
          },
          close() {
            try {
              ws?.close();
            } catch {
              // ignore
            }
          },
        };
        transportRef.current = wsTransport;
        resolve(wsTransport);
      };

      ws.onmessage = (event) => {
        if (abandoned) return;
        handleServerPayload(event.data as string);
      };

      ws.onerror = () => {
        if (!settled) startFallback();
      };

      ws.onclose = () => {
        if (abandoned) return;
        window.clearTimeout(fallbackTimer);
        if (!settled) {
          startFallback();
          return;
        }
        if (wsTransport && transportRef.current === wsTransport) {
          transportRef.current = null;
        }
        scheduleReconnect();
      };
    });
  }, [clientToken, handleServerPayload]);

  const sendSocketMessage = useCallback(
    async (msg: ClientMessage) => {
      try {
        const sock = await connectSocket();
        sock.send(JSON.stringify(msg));
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Connection failed.');
      }
    },
    [connectSocket]
  );

  // Check URL ?room=XXXX on initial mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code && code.trim().length >= 2) {
      sendSocketMessage({
        type: 'JOIN_ROOM',
        code: code.trim().toUpperCase(),
        playerName: playerName || 'Settler',
        clientToken,
      });
    }
    // Only run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodic keep-alive ping when the WebSocket transport is open
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (
        transportRef.current?.kind === 'ws' &&
        transportRef.current.readyState === WebSocket.OPEN
      ) {
        transportRef.current.send(JSON.stringify({ type: 'PING' }));
      }
    }, 20000);
    return () => window.clearInterval(interval);
  }, []);

  const handleCreateOnlineRoom = (opts: {
    mapVariant: 'stock' | 'shuffled';
    maxPlayers: number;
    isOpen: boolean;
  }) => {
    setErrorMessage(null);
    sendSocketMessage({
      type: 'CREATE_ROOM',
      playerName: playerName.trim() || 'Host',
      clientToken,
      mapVariant: opts.mapVariant,
      maxPlayers: opts.maxPlayers,
      isOpen: opts.isOpen,
    });
  };

  const handleJoinOnlineRoom = (code: string) => {
    setErrorMessage(null);
    sendSocketMessage({
      type: 'JOIN_ROOM',
      code,
      playerName: playerName.trim() || 'Settler',
      clientToken,
    });
  };

  const handleResumeOnline = (record: SavedGameRecord) => {
    setErrorMessage(null);
    sendSocketMessage({
      type: 'CREATE_ROOM',
      playerName: playerName.trim() || record.playerSummaries[0]?.name || 'Host',
      clientToken,
      isOpen: true,
      mapVariant: record.state.mapVariant,
      maxPlayers: record.state.players.length,
      savedState: record.state,
      savedName: record.saveName,
    });
  };

  const handleResumeLocal = (record: SavedGameRecord) => {
    setErrorMessage(null);
    setMode('local');
    setRoom(null);
    setYourPlayerId(null);
    setGameState(record.state);
    setScreen('GAME');
  };

  const handleStartPassAndPlay = (opts: {
    players: Array<{ name: string; color: PlayerColor }>;
    mapVariant: 'stock' | 'shuffled';
  }) => {
    setErrorMessage(null);
    setLastLocalConfig(opts);
    const stamp = Date.now().toString(36);
    const humanPlayers = opts.players
      .map((p, idx) => ({
        id: `local_${idx}_${stamp}`,
        name: p.name.trim(),
        color: p.color,
      }))
      .filter((p) => p.name.length > 0);
    const setupPlayers = fillEmptySeatsWithAi(humanPlayers, opts.players.length);
    const initial = createInitialGameState(setupPlayers, opts.mapVariant);
    autoSaveGame(initial);
    setSavedGames(loadSavedGames());
    setMode('local');
    setRoom(null);
    setYourPlayerId(null);
    setGameState(initial);
    setScreen('GAME');
  };

  const handleDispatchAction = (action: GameAction) => {
    if (mode === 'online') {
      sendSocketMessage({ type: 'GAME_ACTION', action });
      return;
    }
    if (!gameState) return;
    // In local Pass & Play, determine the acting player (discarder first, else active turn player)
    const discardIds = Object.keys(gameState.pendingDiscards);
    const actorId =
      action.type === 'DISCARD_RESOURCES' && discardIds.length > 0
        ? discardIds[0]
        : gameState.players[gameState.currentPlayerIndex]?.id;
    if (!actorId) return;

    const result = applyGameAction(gameState, actorId, action);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }
    setErrorMessage(null);
    setGameState(result.state);
    autoSaveGame(result.state);
    setSavedGames(loadSavedGames());
  };

  // Drive basic-strategy AI players during local Pass & Play games.
  useEffect(() => {
    if (mode !== 'local' || screen !== 'GAME' || !gameState) return;
    const decision = chooseAiAction(gameState);
    if (!decision) return;
    const timer = window.setTimeout(() => {
      const result = applyGameAction(gameState, decision.playerId, decision.action);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      setErrorMessage(null);
      setGameState(result.state);
      autoSaveGame(result.state);
      setSavedGames(loadSavedGames());
    }, 650);
    return () => window.clearTimeout(timer);
  }, [mode, screen, gameState]);

  const handleSaveGame = (customName: string, downloadJson: boolean = false) => {
    if (mode === 'online') {
      pendingSaveMetaRef.current = { name: customName, downloadJson };
      sendSocketMessage({ type: 'REQUEST_SAVE_SNAPSHOT' });
    } else if (gameState) {
      persistSaveSnapshot(gameState, customName, downloadJson);
    }
  };

  const handleLeave = () => {
    activeRoomCodeRef.current = null;
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (transportRef.current) {
      transportRef.current.close();
      transportRef.current = null;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());

    setRoom(null);
    setGameState(null);
    setYourPlayerId(null);
    setYourSeatIndex(null);
    setErrorMessage(null);
    setSavedGames(loadSavedGames());
    setScreen('LOBBY');
  };

  return (
    <>
      {screen === 'LOBBY' && (
        <LobbyView
          playerName={playerName}
          onChangePlayerName={handleChangePlayerName}
          savedGames={savedGames}
          onCreateOnlineRoom={handleCreateOnlineRoom}
          onJoinOnlineRoom={handleJoinOnlineRoom}
          onResumeOnline={handleResumeOnline}
          onResumeLocal={handleResumeLocal}
          onDeleteSave={(id) => setSavedGames(deleteSavedGame(id))}
          onImportSave={(jsonText) => {
            const parsed = parseImportedSaveFile(jsonText);
            if (!parsed) {
              setErrorMessage('Could not read that save file. Please select a valid .json save.');
              return;
            }
            setErrorMessage(null);
            setSavedGames(saveGameRecord(parsed));
          }}
          onStartPassAndPlay={handleStartPassAndPlay}
          onOpenRules={() => setShowRules(true)}
          connectionError={errorMessage}
        />
      )}

      {screen === 'WAITING_ROOM' && room && (
        <WaitingRoom
          room={room}
          yourPlayerId={yourPlayerId}
          yourSeatIndex={yourSeatIndex}
          onClaimSeat={(seatIndex) =>
            sendSocketMessage({ type: 'CLAIM_SEAT', seatIndex, playerName })
          }
          onUpdateLobby={(patch) =>
            sendSocketMessage({ type: 'UPDATE_LOBBY_PLAYER', ...patch })
          }
          onStartGame={() => sendSocketMessage({ type: 'START_GAME' })}
          onLeaveRoom={handleLeave}
          errorMessage={errorMessage}
        />
      )}

      {screen === 'GAME' && gameState && (
        <GameView
          mode={mode}
          roomCode={room?.code || null}
          state={gameState}
          yourPlayerId={yourPlayerId}
          onDispatchAction={handleDispatchAction}
          onSaveGame={handleSaveGame}
          onOpenRules={() => setShowRules(true)}
          onLeaveGame={handleLeave}
          onPlayAgainLocal={
            lastLocalConfig ? () => handleStartPassAndPlay(lastLocalConfig) : undefined
          }
          errorMessage={errorMessage}
          onClearError={() => setErrorMessage(null)}
        />
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </>
  );
}
