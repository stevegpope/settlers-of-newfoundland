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

  const wsRef = useRef<WebSocket | null>(null);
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

  const connectSocket = useCallback((): Promise<WebSocket> => {
    return new Promise((resolve, reject) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        resolve(wsRef.current);
        return;
      }

      if (wsRef.current) {
        wsRef.current.close();
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      let settled = false;

      ws.onopen = () => {
        settled = true;
        resolve(ws);
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error('Could not connect to the multiplayer server.'));
        }
      };

      ws.onmessage = (event) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(event.data as string) as ServerMessage;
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
      };

      ws.onclose = () => {
        // Attempt silent reconnect if currently in an online room
        if (activeRoomCodeRef.current) {
          window.setTimeout(() => {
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
              .catch(() => {});
          }, 1800);
        }
      };
    });
  }, [clientToken, persistSaveSnapshot]);

  const sendSocketMessage = useCallback(
    async (msg: ClientMessage) => {
      try {
        const ws = await connectSocket();
        ws.send(JSON.stringify(msg));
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

  // Periodic keep-alive ping when socket is open
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'PING' }));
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
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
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
