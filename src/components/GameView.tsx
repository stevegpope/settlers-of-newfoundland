import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  BookOpen,
  Check,
  Coins,
  Dices,
  Download,
  Hammer,
  LogOut,
  Menu as MenuIcon,
  Save,
  ScrollText,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BUILDING_COSTS,
  DEV_CARD_LABELS,
  PIECE_LIMITS,
  PLAYER_COLOR_META,
  RESOURCE_LABELS,
  RESOURCE_TYPES,
  canPlaceRoad,
  canPlaceSettlement,
  canUpgradeCity,
  emptyHand,
  getBestTradeRate,
  getPublicVictoryPoints,
  getTotalVictoryPoints,
  hasResources,
  totalResources,
} from '../shared/catanRules.ts';
import { isAiPlayerId } from '../shared/aiPlayer.ts';
import type {
  GameAction,
  GameState,
  ResourceHand,
  ResourceType,
} from '../shared/types.ts';
import { isSoundMuted, setSoundMuted, soundFx } from '../utils/sound.ts';
import { BoardBuildMode, NewfoundlandBoard } from './NewfoundlandBoard.tsx';
import { RESOURCE_THEME, ResourceIcon } from './ResourceIcon.tsx';

interface GameViewProps {
  mode: 'online' | 'local';
  roomCode: string | null;
  state: GameState;
  yourPlayerId: string | null;
  onDispatchAction: (action: GameAction) => void;
  onSaveGame: (saveName: string, downloadJson?: boolean) => void;
  onOpenRules: () => void;
  onLeaveGame: () => void;
  onPlayAgainLocal?: () => void;
  errorMessage: string | null;
  onClearError: () => void;
}

interface PlayerGainSnapshot {
  resources: ResourceHand;
  hiddenCount: number | null;
  devCardCount: number;
  hiddenDevCardCount: number | null;
}

interface GainSnapshot {
  gameId: string;
  players: Record<string, PlayerGainSnapshot>;
  longestRoadPlayerId: string | null;
  largestArmyPlayerId: string | null;
}

interface GainCalloutItem {
  playerId: string;
  playerName: string;
  colorHex: string;
  resources: Partial<ResourceHand>;
  hiddenCards: number;
  devCards: number;
  awards: string[];
}

function createGainSnapshot(state: GameState): GainSnapshot {
  const players: Record<string, PlayerGainSnapshot> = {};
  for (const p of state.players) {
    players[p.id] = {
      resources: { ...p.resources },
      hiddenCount: typeof p.hiddenResourceCount === 'number' ? p.hiddenResourceCount : null,
      devCardCount: p.devCards.length,
      hiddenDevCardCount: typeof p.hiddenDevCardCount === 'number' ? p.hiddenDevCardCount : null,
    };
  }
  return {
    gameId: state.id,
    players,
    longestRoadPlayerId: state.longestRoadPlayerId,
    largestArmyPlayerId: state.largestArmyPlayerId,
  };
}

function diffGainCallouts(
  state: GameState,
  previous: GainSnapshot,
  current: GainSnapshot
): GainCalloutItem[] {
  if (previous.gameId !== current.gameId) return [];
  const items: GainCalloutItem[] = [];

  for (const p of state.players) {
    const before = previous.players[p.id];
    const after = current.players[p.id];
    if (!before || !after) continue;

    const resources: Partial<ResourceHand> = {};
    let hiddenCards = 0;

    if (after.hiddenCount !== null) {
      const delta = after.hiddenCount - (before.hiddenCount ?? 0);
      if (delta > 0) hiddenCards = delta;
    } else {
      for (const resource of RESOURCE_TYPES) {
        const delta = after.resources[resource] - before.resources[resource];
        if (delta > 0) resources[resource] = delta;
      }
    }

    let devCards = 0;
    if (after.hiddenDevCardCount !== null) {
      const delta = after.hiddenDevCardCount - (before.hiddenDevCardCount ?? 0);
      if (delta > 0) devCards = delta;
    } else {
      const delta = after.devCardCount - before.devCardCount;
      if (delta > 0) devCards = delta;
    }

    const awards: string[] = [];
    if (
      current.longestRoadPlayerId === p.id &&
      previous.longestRoadPlayerId !== current.longestRoadPlayerId
    ) {
      awards.push('Longest Road');
    }
    if (
      current.largestArmyPlayerId === p.id &&
      previous.largestArmyPlayerId !== current.largestArmyPlayerId
    ) {
      awards.push('Largest Army');
    }

    if (Object.keys(resources).length > 0 || hiddenCards > 0 || devCards > 0 || awards.length > 0) {
      items.push({
        playerId: p.id,
        playerName: p.name,
        colorHex: PLAYER_COLOR_META[p.color].hex,
        resources,
        hiddenCards,
        devCards,
        awards,
      });
    }
  }

  return items;
}

const DiceFace: React.FC<{ value: number }> = ({ value }) => {
  const pipsMap: Record<number, Array<[number, number]>> = {
    1: [[12, 12]],
    2: [
      [7, 7],
      [17, 17],
    ],
    3: [
      [7, 7],
      [12, 12],
      [17, 17],
    ],
    4: [
      [7, 7],
      [17, 7],
      [7, 17],
      [17, 17],
    ],
    5: [
      [7, 7],
      [17, 7],
      [12, 12],
      [7, 17],
      [17, 17],
    ],
    6: [
      [7, 7],
      [17, 7],
      [7, 12],
      [17, 12],
      [7, 17],
      [17, 17],
    ],
  };

  return (
    <svg width="32" height="32" viewBox="0 0 24 24" className="rounded-lg bg-[#FFFDF8] border border-[#C9BC9E] shadow-xs">
      {(pipsMap[value] || []).map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r="2.1" fill="#1A242F" />
      ))}
    </svg>
  );
};

export const GameView: React.FC<GameViewProps> = ({
  mode,
  roomCode,
  state,
  yourPlayerId,
  onDispatchAction,
  onSaveGame,
  onOpenRules,
  onLeaveGame,
  onPlayAgainLocal,
  errorMessage,
  onClearError,
}) => {
  const [buildMode, setBuildMode] = useState<BoardBuildMode>('none');
  // A highlighted spot the player picked on the board but has not confirmed yet.
  const [pendingSpot, setPendingSpot] = useState<{
    kind: 'vertex' | 'edge';
    id: string;
  } | null>(null);
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());
  const [showTradeModal, setShowTradeModal] = useState(false);
  const [tradeTab, setTradeTab] = useState<'bank' | 'player'>('bank');
  const [bankGive, setBankGive] = useState<ResourceType>('lumber');
  const [bankWant, setBankWant] = useState<ResourceType>('ore');
  const [offerGive, setOfferGive] = useState<ResourceHand>(emptyHand());
  const [offerWant, setOfferWant] = useState<ResourceHand>(emptyHand());

  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveName, setSaveName] = useState(`Turn ${state.turnNumber} · Newfoundland`);

  const [showYearOfPlentyModal, setShowYearOfPlentyModal] = useState(false);
  const [yopA, setYopA] = useState<ResourceType>('lumber');
  const [yopB, setYopB] = useState<ResourceType>('grain');

  const [showMonopolyModal, setShowMonopolyModal] = useState(false);
  const [monopolyRes, setMonopolyRes] = useState<ResourceType>('ore');

  const [discardSelection, setDiscardSelection] = useState<ResourceHand>(emptyHand());
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<
    null | 'players' | 'hand' | 'build' | 'log' | 'menu'
  >(null);
  const [gainCallout, setGainCallout] = useState<GainCalloutItem[] | null>(null);
  const gainSnapshotRef = useRef<GainSnapshot | null>(null);
  const gainCalloutTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const nextSnapshot = createGainSnapshot(state);
    const previousSnapshot = gainSnapshotRef.current;
    gainSnapshotRef.current = nextSnapshot;
    if (!previousSnapshot || previousSnapshot.gameId !== nextSnapshot.gameId) return;

    const gained = diffGainCallouts(state, previousSnapshot, nextSnapshot);
    if (gained.length === 0) return;

    setGainCallout(gained);
    if (gainCalloutTimerRef.current !== null) {
      window.clearTimeout(gainCalloutTimerRef.current);
    }
    gainCalloutTimerRef.current = window.setTimeout(() => {
      setGainCallout(null);
      gainCalloutTimerRef.current = null;
    }, 3600);
  }, [state]);

  useEffect(() => {
    return () => {
      if (gainCalloutTimerRef.current !== null) {
        window.clearTimeout(gainCalloutTimerRef.current);
      }
    };
  }, []);

  // Pass-and-play privacy curtain tracking
  const activePlayer = state.players[state.currentPlayerIndex];
  const pendingDiscardPlayerId = useMemo(() => {
    const ids = Object.keys(state.pendingDiscards);
    return ids.length > 0 ? ids[0] : null;
  }, [state.pendingDiscards]);

  const actingLocalPlayerId =
    mode === 'local'
      ? pendingDiscardPlayerId || activePlayer?.id || null
      : yourPlayerId;

  const [revealedForPlayerId, setRevealedForPlayerId] = useState<string | null>(
    actingLocalPlayerId
  );

  useEffect(() => {
    if (mode === 'local' && actingLocalPlayerId && actingLocalPlayerId !== revealedForPlayerId) {
      // Wait for user to click "Reveal Hand"
    }
  }, [mode, actingLocalPlayerId, revealedForPlayerId]);

  const actingIsAi = isAiPlayerId(actingLocalPlayerId);
  const showPrivacyCurtain =
    mode === 'local' &&
    state.phase !== 'GAME_OVER' &&
    actingLocalPlayerId !== null &&
    !actingIsAi &&
    actingLocalPlayerId !== revealedForPlayerId;

  const myPlayer = state.players.find((p) => p.id === actingLocalPlayerId) || null;
  const isMyTurn = Boolean(
    myPlayer && activePlayer && myPlayer.id === activePlayer.id && !isAiPlayerId(myPlayer.id)
  );

  // Reset build mode and any unconfirmed spot when subphase or turn changes
  useEffect(() => {
    setBuildMode('none');
    setPendingSpot(null);
  }, [state.subPhase, state.currentPlayerIndex]);

  // Trigger gentle audio feedback when dice/phase changes
  useEffect(() => {
    if (state.phase === 'GAME_OVER') {
      soundFx.victory();
    }
  }, [state.phase]);

  // Reset discard selection whenever pending discard requirement changes
  const myDiscardNeeded = myPlayer ? state.pendingDiscards[myPlayer.id] || 0 : 0;
  useEffect(() => {
    setDiscardSelection(emptyHand());
  }, [myDiscardNeeded, myPlayer?.id]);

  // Compute valid vertex & edge highlights on the Newfoundland board
  const validVertexIds = useMemo(() => {
    const set = new Set<string>();
    if (!myPlayer || !isMyTurn) return set;

    if (state.subPhase === 'SETUP_SETTLEMENT') {
      for (const vId of Object.keys(state.vertices)) {
        if (canPlaceSettlement(state, myPlayer.id, vId, true)) set.add(vId);
      }
    } else if (state.subPhase === 'MAIN_ACTION' && buildMode === 'settlement') {
      for (const vId of Object.keys(state.vertices)) {
        if (canPlaceSettlement(state, myPlayer.id, vId, false)) set.add(vId);
      }
    } else if (state.subPhase === 'MAIN_ACTION' && buildMode === 'city') {
      for (const vId of Object.keys(state.vertices)) {
        if (canUpgradeCity(state, myPlayer.id, vId)) set.add(vId);
      }
    }
    return set;
  }, [state, myPlayer, isMyTurn, buildMode]);

  const validEdgeIds = useMemo(() => {
    const set = new Set<string>();
    if (!myPlayer || !isMyTurn) return set;

    if (state.subPhase === 'SETUP_ROAD') {
      for (const eId of Object.keys(state.edges)) {
        if (canPlaceRoad(state, myPlayer.id, eId, true, state.lastSetupVertexId, true)) {
          set.add(eId);
        }
      }
    } else if (state.subPhase === 'ROAD_BUILDING') {
      for (const eId of Object.keys(state.edges)) {
        if (canPlaceRoad(state, myPlayer.id, eId, false, null, true)) {
          set.add(eId);
        }
      }
    } else if (state.subPhase === 'MAIN_ACTION' && buildMode === 'road') {
      for (const eId of Object.keys(state.edges)) {
        if (canPlaceRoad(state, myPlayer.id, eId, false, null, false)) {
          set.add(eId);
        }
      }
    }
    return set;
  }, [state, myPlayer, isMyTurn, buildMode]);

  const canMoveRobber = Boolean(isMyTurn && state.subPhase === 'MOVE_ROBBER');

  const pendingConfirmLabel = !pendingSpot
    ? ''
    : pendingSpot.kind === 'edge'
      ? state.subPhase === 'ROAD_BUILDING'
        ? 'Place free road?'
        : state.subPhase === 'SETUP_ROAD'
          ? 'Place road here?'
          : 'Build road here?'
      : buildMode === 'city'
        ? 'Upgrade to city?'
        : state.subPhase === 'SETUP_SETTLEMENT'
          ? 'Place settlement here?'
          : 'Build settlement here?';

  const pendingConfirmPrompt = pendingSpot
    ? pendingSpot.kind === 'edge'
      ? state.subPhase === 'ROAD_BUILDING'
        ? 'Confirm to place your free road — or pick another edge'
        : state.subPhase === 'SETUP_ROAD'
          ? 'Confirm to place your starting road — or pick another edge'
          : 'Confirm to build this road — or pick another edge'
      : buildMode === 'city'
        ? 'Confirm to upgrade this settlement to a city — or pick another one'
        : state.subPhase === 'SETUP_SETTLEMENT'
          ? 'Confirm to place your starting settlement — or pick another corner'
          : 'Confirm to build this settlement — or pick another corner'
    : null;

  const dispatchWithSound = (action: GameAction) => {
    onClearError();
    if (
      action.type === 'PLACE_SETTLEMENT' ||
      action.type === 'PLACE_ROAD' ||
      action.type === 'UPGRADE_CITY'
    ) {
      soundFx.placePiece();
    } else if (action.type === 'ROLL_DICE') {
      soundFx.diceRoll();
    } else if (action.type === 'MOVE_ROBBER') {
      soundFx.robber();
    } else if (action.type === 'BANK_TRADE' || action.type === 'RESPOND_TRADE') {
      soundFx.trade();
    }
    onDispatchAction(action);
  };

  // Placement is two-step: clicking a highlighted spot selects it, then the
  // player confirms (Confirm button, or Enter; Cancel button or Esc backs out).
  const handleSelectVertex = (vertexId: string) => {
    if (!isMyTurn || !validVertexIds.has(vertexId)) return;
    const canPlace =
      state.subPhase === 'SETUP_SETTLEMENT' ||
      (state.subPhase === 'MAIN_ACTION' &&
        (buildMode === 'settlement' || buildMode === 'city'));
    if (!canPlace) return;
    onClearError();
    setPendingSpot({ kind: 'vertex', id: vertexId });
  };

  const handleSelectEdge = (edgeId: string) => {
    if (!isMyTurn || !validEdgeIds.has(edgeId)) return;
    const canPlace =
      state.subPhase === 'SETUP_ROAD' ||
      state.subPhase === 'ROAD_BUILDING' ||
      (state.subPhase === 'MAIN_ACTION' && buildMode === 'road');
    if (!canPlace) return;
    onClearError();
    setPendingSpot({ kind: 'edge', id: edgeId });
  };

  const confirmPendingSpot = () => {
    if (!pendingSpot) return;
    if (pendingSpot.kind === 'vertex') {
      const vertexId = pendingSpot.id;
      if (state.subPhase === 'SETUP_SETTLEMENT' || buildMode === 'settlement') {
        dispatchWithSound({ type: 'PLACE_SETTLEMENT', vertexId });
        setBuildMode('none');
      } else if (buildMode === 'city') {
        dispatchWithSound({ type: 'UPGRADE_CITY', vertexId });
        setBuildMode('none');
      }
    } else {
      dispatchWithSound({ type: 'PLACE_ROAD', edgeId: pendingSpot.id });
      setBuildMode('none');
    }
    setPendingSpot(null);
  };

  const cancelPendingSpot = () => {
    setPendingSpot(null);
  };

  useEffect(() => {
    if (!pendingSpot) return;
    if (showTradeModal || showSaveModal || showYearOfPlentyModal || showMonopolyModal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (event.key === 'Enter') {
        // Let a focused button handle Enter natively
        if (tag === 'BUTTON') return;
        event.preventDefault();
        confirmPendingSpot();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        cancelPendingSpot();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    pendingSpot,
    state.subPhase,
    buildMode,
    showTradeModal,
    showSaveModal,
    showYearOfPlentyModal,
    showMonopolyModal,
  ]);

  const handleSelectHex = (hexId: string) => {
    if (!canMoveRobber) return;
    dispatchWithSound({ type: 'MOVE_ROBBER', hexId });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  // Determine prompt message
  const getPromptText = (): string => {
    if (state.phase === 'GAME_OVER') {
      const winner = state.players.find((p) => p.id === state.winnerId);
      return `${winner?.name || 'Winner'} claimed Newfoundland with 10+ Victory Points!`;
    }
    if (state.subPhase === 'DISCARD') {
      const waitingNames = state.players
        .filter((p) => (state.pendingDiscards[p.id] || 0) > 0)
        .map((p) => `${p.name} (${state.pendingDiscards[p.id]})`)
        .join(', ');
      return `7 rolled — awaiting discards from ${waitingNames}`;
    }
    if (!activePlayer) return '';
    if (!isMyTurn) {
      switch (state.subPhase) {
        case 'SETUP_SETTLEMENT':
          return `Waiting for ${activePlayer.name} to place a settlement`;
        case 'SETUP_ROAD':
          return `Waiting for ${activePlayer.name} to place a road`;
        case 'ROLL_DICE':
          return `${activePlayer.name}'s turn to roll`;
        case 'MOVE_ROBBER':
          return `${activePlayer.name} is moving the Robber`;
        case 'STEAL':
          return `${activePlayer.name} is choosing a player to steal from`;
        case 'ROAD_BUILDING':
          return `${activePlayer.name} is placing Road Building roads`;
        default:
          return `${activePlayer.name} is trading & building`;
      }
    }

    if (pendingSpot) return pendingConfirmPrompt || '';

    switch (state.subPhase) {
      case 'SETUP_SETTLEMENT':
        return 'Your turn — Click a highlighted coastal or inland corner, then Confirm to place your settlement';
      case 'SETUP_ROAD':
        return 'Click a dashed edge touching your new settlement, then Confirm to place your road';
      case 'ROLL_DICE':
        return 'Your turn — Roll the dice (or play a Knight card first)';
      case 'MOVE_ROBBER':
        return 'Click any other Newfoundland region hex to move the Robber';
      case 'STEAL':
        return 'Choose an adjacent player to draw 1 random resource card from';
      case 'ROAD_BUILDING':
        return `Road Building — Pick an edge, then Confirm to place ${state.roadBuildingRemaining} more free road${
          state.roadBuildingRemaining === 1 ? '' : 's'
        }`;
      case 'MAIN_ACTION':
        if (buildMode === 'road') return 'Click a highlighted edge, then Confirm to build a road';
        if (buildMode === 'settlement') return 'Click a highlighted corner, then Confirm to build a settlement';
        if (buildMode === 'city') return 'Click one of your settlements, then Confirm to upgrade to a city';
        return 'Trade, build, play a Development Card, or End Turn';
      default:
        return '';
    }
  };

  // Check affordability for current player
  const canAffordRoad = Boolean(
    isMyTurn &&
      state.subPhase === 'MAIN_ACTION' &&
      myPlayer &&
      myPlayer.roadsBuilt < PIECE_LIMITS.road &&
      hasResources(myPlayer.resources, BUILDING_COSTS.road)
  );
  const canAffordSettlement = Boolean(
    isMyTurn &&
      state.subPhase === 'MAIN_ACTION' &&
      myPlayer &&
      myPlayer.settlementsBuilt < PIECE_LIMITS.settlement &&
      hasResources(myPlayer.resources, BUILDING_COSTS.settlement)
  );
  const canAffordCity = Boolean(
    isMyTurn &&
      state.subPhase === 'MAIN_ACTION' &&
      myPlayer &&
      myPlayer.settlementsBuilt > 0 &&
      myPlayer.citiesBuilt < PIECE_LIMITS.city &&
      hasResources(myPlayer.resources, BUILDING_COSTS.city)
  );
  const deckRemaining =
    typeof state.devCardDeckCount === 'number'
      ? state.devCardDeckCount
      : state.devCardDeck.length;
  const canBuyDevCard = Boolean(
    isMyTurn &&
      state.subPhase === 'MAIN_ACTION' &&
      myPlayer &&
      deckRemaining > 0 &&
      hasResources(myPlayer.resources, BUILDING_COSTS.devCard)
  );

  // Incoming Trade Offer check
  const activeOffer = state.activeTradeOffer;
  const offerFromPlayer = activeOffer
    ? state.players.find((p) => p.id === activeOffer.fromPlayerId) || null
    : null;
  const showIncomingTrade = Boolean(
    activeOffer &&
      myPlayer &&
      activeOffer.fromPlayerId !== myPlayer.id &&
      !activeOffer.declinedBy.includes(myPlayer.id)
  );
  const canAcceptOffer = Boolean(
    showIncomingTrade && activeOffer && myPlayer && hasResources(myPlayer.resources, activeOffer.want)
  );

  // Playable dev cards grouped by type
  const myPlayableDevCounts = useMemo(() => {
    const counts = {
      knight: 0,
      road_building: 0,
      year_of_plenty: 0,
      monopoly: 0,
      victory_point: 0,
    };
    const waitingNextTurn = {
      knight: 0,
      road_building: 0,
      year_of_plenty: 0,
      monopoly: 0,
    };
    if (!myPlayer) return { counts, waitingNextTurn };

    for (const c of myPlayer.devCards) {
      if (c.played) continue;
      if (c.type === 'victory_point') {
        counts.victory_point += 1;
      } else if (c.boughtOnTurn < state.turnNumber) {
        counts[c.type] += 1;
      } else {
        waitingNextTurn[c.type] += 1;
      }
    }
    return { counts, waitingNextTurn };
  }, [myPlayer, state.turnNumber]);

  const winner = state.winnerId
    ? state.players.find((p) => p.id === state.winnerId) || null
    : null;

  const mobileSheetTitle =
    mobileSheet === 'players'
      ? 'Players'
      : mobileSheet === 'hand'
        ? 'Your Hand'
        : mobileSheet === 'build'
          ? 'Build'
          : mobileSheet === 'log'
            ? 'Table Log'
            : 'Game Menu';

  return (
    <div className="h-dvh lg:h-auto lg:min-h-screen bg-[#0B1E30] text-[#1A242F] flex flex-col overflow-hidden lg:overflow-visible">
      {/* Top Bar */}
      <header className="w-full shrink-0 border-b border-white/10 bg-[#081726]/95 px-3 py-1.5 lg:px-6 lg:py-3 flex items-center justify-between gap-2 lg:gap-4">
        {/* Mobile Compact Bar */}
        <div className="flex lg:hidden items-center gap-2 w-full min-w-0">
          <span className="font-display text-sm font-bold text-[#F7F3EA] whitespace-nowrap shrink-0">
            Newfoundland
          </span>
          {activePlayer && (
            <span className="flex items-center gap-1.5 min-w-0 text-[11px] text-[#A8B8C8] font-mono-num">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: PLAYER_COLOR_META[activePlayer.color].hex }}
              />
              <span className="truncate">
                Turn {state.turnNumber} · {activePlayer.name}
              </span>
            </span>
          )}
          <div className="ml-auto flex items-center gap-1 shrink-0">
            <button
              type="button"
              aria-label="Save game"
              onClick={() => {
                setSaveName(`Turn ${state.turnNumber} · Newfoundland`);
                setShowSaveModal(true);
              }}
              className="p-2 rounded-lg bg-white/10 text-[#E2E8F0] hover:bg-white/15 transition-colors"
            >
              <Save className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Game menu"
              data-testid="mobile-menu-button"
              onClick={() => setMobileSheet('menu')}
              className="p-2 rounded-lg bg-white/10 text-[#E2E8F0] hover:bg-white/15 transition-colors"
            >
              <MenuIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Desktop Bar */}
        <div className="hidden lg:flex items-center justify-between gap-4 w-full">
          <div className="flex items-center gap-4 min-w-0">
            <span className="font-display text-lg font-bold text-[#F7F3EA] whitespace-nowrap shrink-0">
              Settlers of Newfoundland
            </span>
            <span className="hidden sm:inline text-xs text-[#A8B8C8] font-mono-num whitespace-nowrap truncate">
              {mode === 'online' ? `Room ${roomCode}` : 'Pass & Play'} · Turn {state.turnNumber} ·{' '}
              {state.mapVariant === 'stock' ? 'Classic Island' : 'Randomized Island'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSaveName(`Turn ${state.turnNumber} · Newfoundland`);
              setShowSaveModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17334D] text-[#F7F3EA] text-xs font-semibold hover:bg-[#1F4466] transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-[#E2E8F0] text-xs font-semibold hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Rules
          </button>
          <button
            type="button"
            onClick={toggleMute}
            className="p-2 rounded-lg bg-white/10 text-[#E2E8F0] hover:bg-white/15 transition-colors"
            title={muted ? 'Unmute sounds' : 'Mute sounds'}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onLeaveGame}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-[#E2E8F0] text-xs font-semibold hover:bg-[#8B2E28] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave
          </button>
          </div>
        </div>
      </header>

      {/* Main Tabletop Grid */}
      <main className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto p-0 max-lg:landscape:p-2 lg:p-5 flex flex-col max-lg:landscape:flex-row lg:grid lg:grid-cols-12 gap-1.5 max-lg:landscape:gap-2 lg:gap-4 items-stretch">
        {/* Left/Center Board Stage */}
        <div className="lg:col-span-8 flex flex-1 lg:flex-none flex-col gap-1.5 lg:gap-3 min-w-0 min-h-0">
          {/* Prompt & Dice Strip */}
          <div className="shrink-0 mx-1.5 max-lg:landscape:mx-0 lg:mx-0 rounded-xl bg-[#FAF6EE] border border-[#DED3BD] px-2.5 py-1.5 lg:px-4 lg:py-3 flex items-center justify-between gap-2 lg:gap-3 shadow-md">
            <div className="flex items-center gap-2 lg:gap-3 min-w-0 flex-1">
              {activePlayer && (
                <span
                  className="w-2.5 h-2.5 lg:w-3.5 lg:h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: PLAYER_COLOR_META[activePlayer.color].hex }}
                />
              )}
              <span className="text-[11px] lg:text-sm font-semibold text-[#152432] leading-tight line-clamp-2 lg:leading-snug">
                {getPromptText()}
              </span>
            </div>

            <div className="flex items-center gap-1.5 lg:gap-3 shrink-0">
              {state.dice && (
                <div className="flex items-center gap-1 lg:gap-1.5 scale-90 lg:scale-100 origin-right">
                  <DiceFace value={state.dice[0]} />
                  <DiceFace value={state.dice[1]} />
                  <span className="ml-0.5 lg:ml-1 font-mono-num text-xs lg:text-sm font-bold text-[#152432]">
                    = {state.dice[0] + state.dice[1]}
                  </span>
                </div>
              )}
              {isMyTurn && state.subPhase === 'ROLL_DICE' && (
                <button
                  type="button"
                  onClick={() => dispatchWithSound({ type: 'ROLL_DICE' })}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 lg:px-4 lg:py-2 rounded-lg bg-[#C26D2D] text-white text-xs lg:text-sm font-semibold hover:bg-[#AD5E23] transition-colors whitespace-nowrap shrink-0"
                >
                  <Dices className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                  Roll Dice
                </button>
              )}
              {isMyTurn && state.subPhase === 'MAIN_ACTION' && (
                <button
                  type="button"
                  onClick={() => dispatchWithSound({ type: 'END_TURN' })}
                  className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#17334D] text-white text-xs font-semibold hover:bg-[#20496B] transition-colors whitespace-nowrap shrink-0"
                >
                  End Turn
                </button>
              )}
            </div>
          </div>

          {errorMessage && (
            <div className="rounded-xl bg-[#FDF2F1] border border-[#E6B2AF] px-4 py-2.5 flex items-center justify-between gap-3 text-sm text-[#9B2822]">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={onClearError}
                className="text-xs font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Incoming Player Trade Banner */}
          {showIncomingTrade && activeOffer && offerFromPlayer && (
            <div className="shrink-0 rounded-xl bg-[#FFFDF8] border border-[#C26D2D] px-3 py-2 lg:px-4 lg:py-3 flex flex-wrap items-center justify-between gap-2 lg:gap-3 shadow-md">
              <div className="text-sm text-[#152432]">
                <strong>{offerFromPlayer.name}</strong> offers{' '}
                <span className="font-semibold">
                  {RESOURCE_TYPES.filter((r) => activeOffer.give[r] > 0)
                    .map((r) => `${activeOffer.give[r]} ${RESOURCE_LABELS[r]}`)
                    .join(', ')}
                </span>{' '}
                for your{' '}
                <span className="font-semibold">
                  {RESOURCE_TYPES.filter((r) => activeOffer.want[r] > 0)
                    .map((r) => `${activeOffer.want[r]} ${RESOURCE_LABELS[r]}`)
                    .join(', ')}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={!canAcceptOffer}
                  onClick={() => dispatchWithSound({ type: 'RESPOND_TRADE', accept: true })}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1F7A52] text-white text-xs font-semibold hover:bg-[#176140] disabled:opacity-40 transition-colors"
                >
                  Accept Trade
                </button>
                <button
                  type="button"
                  onClick={() => dispatchWithSound({ type: 'RESPOND_TRADE', accept: false })}
                  className="px-3.5 py-1.5 rounded-lg border border-[#D4C8B0] bg-white text-[#1A242F] text-xs font-semibold hover:bg-[#F3ECE0] transition-colors"
                >
                  Decline
                </button>
              </div>
            </div>
          )}

          {/* Outgoing Active Trade Offer Banner */}
          {activeOffer && myPlayer && activeOffer.fromPlayerId === myPlayer.id && (
            <div className="rounded-xl bg-[#FAF6EE] border border-[#D4C8B0] px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[#344250]">
              <span>
                Trade offer active — waiting for another player to respond.
              </span>
              <button
                type="button"
                onClick={() => dispatchWithSound({ type: 'CANCEL_TRADE' })}
                className="font-semibold text-[#9B2822] hover:underline whitespace-nowrap shrink-0"
              >
                Cancel Offer
              </button>
            </div>
          )}

          {/* Newfoundland SVG Board */}
          <div
            className="flex-1 min-h-0 relative overflow-hidden rounded-none max-lg:landscape:rounded-2xl lg:rounded-2xl"
            style={{
              background:
                'radial-gradient(ellipse at center, #163957 0%, #0E273F 62%, #091A2B 100%)',
            }}
          >
            <NewfoundlandBoard
              state={state}
              yourPlayerId={myPlayer?.id || null}
              buildMode={buildMode}
              validVertexIds={validVertexIds}
              validEdgeIds={validEdgeIds}
              canMoveRobber={canMoveRobber}
              selectedVertexId={pendingSpot?.kind === 'vertex' ? pendingSpot.id : null}
              selectedEdgeId={pendingSpot?.kind === 'edge' ? pendingSpot.id : null}
              onSelectVertex={handleSelectVertex}
              onSelectEdge={handleSelectEdge}
              onSelectHex={handleSelectHex}
            />
            {myPlayer && (
              <div className="pointer-events-none absolute left-1/2 top-1.5 z-10 max-w-[calc(100%-0.75rem)] -translate-x-1/2 lg:top-3">
                <div
                  data-testid="map-resource-strip"
                  role="group"
                  aria-label={`${myPlayer.name} resources`}
                  className="flex items-center gap-1 rounded-full border border-white/15 bg-[#07131E]/85 px-1.5 py-1 shadow-lg backdrop-blur-md"
                >
                  {RESOURCE_TYPES.map((res) => {
                    const count = myPlayer.resources[res];
                    const theme = RESOURCE_THEME[res];
                    return (
                      <div
                        key={res}
                        role="img"
                        aria-label={`${theme.label}: ${count}`}
                        title={`${theme.label}: ${count}`}
                        className="flex h-6 min-w-[36px] items-center justify-center gap-0.5 rounded-full px-1"
                        style={{ backgroundColor: theme.bg, border: `1px solid ${theme.border}` }}
                      >
                        <ResourceIcon resource={res} size={15} />
                        <span
                          className={`font-mono-num text-[11px] font-bold leading-none ${
                            count === 0 ? 'text-[#5E6C7A]/55' : 'text-[#152432]'
                          }`}
                        >
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {gainCallout && (
              <div className="pointer-events-none absolute inset-x-0 top-11 z-20 flex justify-center px-2 lg:top-14">
                <div
                  data-testid="gain-callout"
                  role="status"
                  aria-live="polite"
                  className="gain-callout flex max-w-full flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 rounded-2xl border-2 border-[#C26D2D] bg-[#F6D992] px-3 py-1.5 text-[#152432] shadow-[0_10px_28px_rgba(0,0,0,0.45)] ring-1 ring-white/50"
                >
                  {gainCallout.map((item) => (
                    <div key={item.playerId} className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: item.colorHex }}
                      />
                      <span className="whitespace-nowrap text-[11px] font-extrabold leading-none lg:text-xs">
                        {item.playerName}
                      </span>
                      {RESOURCE_TYPES.filter((res) => (item.resources[res] || 0) > 0).map((res) => (
                        <span
                          key={res}
                          aria-label={`+${item.resources[res]} ${RESOURCE_THEME[res].label}`}
                          title={`+${item.resources[res]} ${RESOURCE_THEME[res].label}`}
                          className="inline-flex items-center gap-0.5 rounded-full bg-white/70 px-1.5 py-0.5 leading-none"
                        >
                          <ResourceIcon resource={res} size={16} />
                          <span className="font-mono-num text-[11px] font-extrabold leading-none">
                            +{item.resources[res]}
                          </span>
                        </span>
                      ))}
                      {item.hiddenCards > 0 && (
                        <span className="rounded-full bg-white/70 px-1.5 py-0.5 font-mono-num text-[11px] font-extrabold leading-none">
                          +{item.hiddenCards} cards
                        </span>
                      )}
                      {item.devCards > 0 && (
                        <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[11px] font-bold leading-none">
                          +{item.devCards} Dev Card
                        </span>
                      )}
                      {item.awards.map((award) => (
                        <span
                          key={award}
                          className="rounded-full bg-[#17334D] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#F7F3EA]"
                        >
                          {award}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {pendingSpot && (
              <div className="pointer-events-none absolute inset-x-0 bottom-2 lg:bottom-5 z-10 flex justify-center px-2 lg:px-3">
                <div
                  data-testid="confirm-placement-bar"
                  role="dialog"
                  aria-label="Confirm placement"
                  className="pointer-events-auto flex items-center gap-1.5 sm:gap-2.5 rounded-full bg-[#081726]/90 backdrop-blur-md border border-[#DFC89A]/50 shadow-lg shadow-black/30 pl-2.5 sm:pl-5 pr-1.5 sm:pr-2 py-1 lg:py-1.5 text-[#F7F3EA]"
                >
                  <span className="text-[11px] sm:text-sm font-semibold tracking-wide whitespace-nowrap">
                    {pendingConfirmLabel}
                  </span>
                  <span className="hidden lg:inline text-[11px] text-[#B5C5D6] whitespace-nowrap">
                    Enter ↵ · Esc
                  </span>
                  <button
                    type="button"
                    data-testid="confirm-placement"
                    onClick={confirmPendingSpot}
                    className="inline-flex items-center gap-1 rounded-full bg-[#DFC89A] text-[#16222E] pl-2.5 pr-3 py-1 lg:pl-3 lg:pr-3.5 lg:py-1.5 text-[11px] lg:text-xs font-bold uppercase tracking-wide hover:bg-[#EFDDB8] active:scale-[0.98] transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Confirm
                  </button>
                  <button
                    type="button"
                    data-testid="cancel-placement"
                    onClick={cancelPendingSpot}
                    className="rounded-full px-2 lg:px-2.5 py-1 lg:py-1.5 text-[11px] lg:text-xs font-semibold text-[#C7D3E0] hover:text-white hover:bg-white/10 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Icon Rail */}
        <nav
          aria-label="Game menus"
          className="lg:hidden shrink-0 flex items-center justify-center gap-1.5 w-full rounded-t-2xl border-t border-white/10 bg-[#081726]/95 px-1.5 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] max-lg:landscape:flex-col max-lg:landscape:w-12 max-lg:landscape:rounded-none max-lg:landscape:border-t-0 max-lg:landscape:bg-transparent max-lg:landscape:p-0"
        >
          <button
            type="button"
            data-testid="mobile-nav-players"
            aria-label="Players"
            onClick={() => setMobileSheet(mobileSheet === 'players' ? null : 'players')}
            className={`relative flex flex-1 min-w-0 h-11 flex-row items-center justify-center gap-1.5 rounded-xl border px-1.5 transition-colors max-lg:landscape:flex-none max-lg:landscape:h-12 max-lg:landscape:w-11 max-lg:landscape:flex-col max-lg:landscape:gap-0.5 max-lg:landscape:px-0 ${
              mobileSheet === 'players'
                ? 'bg-[#DFC89A] text-[#16222E] border-[#DFC89A]'
                : 'bg-white/10 text-[#D5E0EA] border-white/10 hover:bg-white/15'
            }`}
          >
            <Users className="h-[18px] w-[18px] shrink-0" />
            <span className="text-[10px] font-semibold leading-none">Players</span>
          </button>
          <button
            type="button"
            data-testid="mobile-nav-hand"
            aria-label="Your hand"
            onClick={() => setMobileSheet(mobileSheet === 'hand' ? null : 'hand')}
            className={`relative flex flex-1 min-w-0 h-11 flex-row items-center justify-center gap-1.5 rounded-xl border px-1.5 transition-colors max-lg:landscape:flex-none max-lg:landscape:h-12 max-lg:landscape:w-11 max-lg:landscape:flex-col max-lg:landscape:gap-0.5 max-lg:landscape:px-0 ${
              mobileSheet === 'hand'
                ? 'bg-[#DFC89A] text-[#16222E] border-[#DFC89A]'
                : 'bg-white/10 text-[#D5E0EA] border-white/10 hover:bg-white/15'
            }`}
          >
            <Backpack className="h-[18px] w-[18px] shrink-0" />
            <span className="text-[10px] font-semibold leading-none">Hand</span>
            {myPlayer && totalResources(myPlayer.resources) > 0 && (
              <span className="absolute -top-1 -right-1 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#C26D2D] px-0.5 font-mono-num text-[9px] font-bold text-white">
                {totalResources(myPlayer.resources)}
              </span>
            )}
          </button>
          <button
            type="button"
            data-testid="mobile-nav-build"
            aria-label="Build"
            onClick={() => setMobileSheet(mobileSheet === 'build' ? null : 'build')}
            className={`relative flex flex-1 min-w-0 h-11 flex-row items-center justify-center gap-1.5 rounded-xl border px-1.5 transition-colors max-lg:landscape:flex-none max-lg:landscape:h-12 max-lg:landscape:w-11 max-lg:landscape:flex-col max-lg:landscape:gap-0.5 max-lg:landscape:px-0 ${
              mobileSheet === 'build'
                ? 'bg-[#DFC89A] text-[#16222E] border-[#DFC89A]'
                : buildMode !== 'none'
                  ? 'bg-[#17334D] text-white border-[#DFC89A]/60'
                  : 'bg-white/10 text-[#D5E0EA] border-white/10 hover:bg-white/15'
            }`}
          >
            <Hammer className="h-[18px] w-[18px] shrink-0" />
            <span className="text-[10px] font-semibold leading-none">Build</span>
          </button>
          <button
            type="button"
            data-testid="mobile-nav-trade"
            aria-label="Trade"
            disabled={!isMyTurn || state.subPhase !== 'MAIN_ACTION'}
            onClick={() => {
              if (!isMyTurn || state.subPhase !== 'MAIN_ACTION') return;
              setOfferGive(emptyHand());
              setOfferWant(emptyHand());
              setShowTradeModal(true);
            }}
            className="relative flex flex-1 min-w-0 h-11 flex-row items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/10 px-1.5 text-[#D5E0EA] hover:bg-white/15 disabled:opacity-35 transition-colors max-lg:landscape:flex-none max-lg:landscape:h-12 max-lg:landscape:w-11 max-lg:landscape:flex-col max-lg:landscape:gap-0.5 max-lg:landscape:px-0"
          >
            <Coins className="h-[18px] w-[18px] shrink-0" />
            <span className="text-[10px] font-semibold leading-none">Trade</span>
          </button>
          <button
            type="button"
            data-testid="mobile-nav-log"
            aria-label="Table log"
            onClick={() => setMobileSheet(mobileSheet === 'log' ? null : 'log')}
            className={`relative flex flex-1 min-w-0 h-11 flex-row items-center justify-center gap-1.5 rounded-xl border px-1.5 transition-colors max-lg:landscape:flex-none max-lg:landscape:h-12 max-lg:landscape:w-11 max-lg:landscape:flex-col max-lg:landscape:gap-0.5 max-lg:landscape:px-0 ${
              mobileSheet === 'log'
                ? 'bg-[#DFC89A] text-[#16222E] border-[#DFC89A]'
                : 'bg-white/10 text-[#D5E0EA] border-white/10 hover:bg-white/15'
            }`}
          >
            <ScrollText className="h-[18px] w-[18px] shrink-0" />
            <span className="text-[10px] font-semibold leading-none">Log</span>
          </button>
        </nav>

        {/* Right HUD Dock */}
        <aside className="hidden lg:flex lg:col-span-4 flex-col gap-3 min-w-0">
          {/* Players Scoreboard */}
          <section className="rounded-xl bg-[#FAF6EE] border border-[#DED3BD] p-4 shadow-md space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#152432]">Players</h2>
              <span className="text-xs text-[#647280] font-mono-num">
                Goal: 10 VP · Dev Deck: {deckRemaining}
              </span>
            </div>

            <div className="divide-y divide-[#E6DEC9]">
              {state.players.map((p) => {
                const isTurn = activePlayer?.id === p.id;
                const isViewer = myPlayer?.id === p.id;
                const publicVp = getPublicVictoryPoints(state, p.id);
                const totalVp = isViewer ? getTotalVictoryPoints(state, p.id) : publicVp;
                const cardCount =
                  typeof p.hiddenResourceCount === 'number'
                    ? p.hiddenResourceCount
                    : totalResources(p.resources);
                const hasLongest = state.longestRoadPlayerId === p.id;
                const hasArmy = state.largestArmyPlayerId === p.id;

                return (
                  <div
                    key={p.id}
                    className={`py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 ${
                      isTurn ? 'font-semibold' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: PLAYER_COLOR_META[p.color].hex }}
                        />
                        <span className="text-sm text-[#152432] truncate">
                          {p.name}
                          {isViewer ? ' (You)' : ''}
                        </span>
                        {isTurn && (
                          <span className="text-xs text-[#C26D2D] font-semibold whitespace-nowrap">
                            · Turn
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#5E6C7A] mt-0.5 font-mono-num">
                        {cardCount} cards · {p.knightsPlayed} knights · {p.longestRoadLength} road
                        {hasLongest ? ' · Longest Road (+2)' : ''}
                        {hasArmy ? ' · Largest Army (+2)' : ''}
                        {mode === 'online' && p.connected === false ? ' · Offline' : ''}
                      </div>
                    </div>

                    <div className="text-right shrink-0 font-mono-num">
                      <div className="text-base font-bold text-[#152432]">
                        {publicVp} VP
                      </div>
                      {isViewer && totalVp > publicVp && (
                        <div className="text-[11px] text-[#647280]">{totalVp} w/ secret</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Your Resource Hand & Dev Cards */}
          {myPlayer && (
            <section className="rounded-xl bg-[#FAF6EE] border border-[#DED3BD] p-4 shadow-md space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#152432]">
                  {myPlayer.name}&apos;s Hand
                </h2>
                <span className="text-xs text-[#5E6C7A] font-mono-num">
                  {totalResources(myPlayer.resources)} cards
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {RESOURCE_TYPES.map((res) => {
                  const theme = RESOURCE_THEME[res];
                  const count = myPlayer.resources[res];
                  return (
                    <div
                      key={res}
                      className="rounded-xl border p-2 text-center flex flex-col items-center justify-between gap-1"
                      style={{
                        backgroundColor: theme.bg,
                        borderColor: theme.border,
                      }}
                    >
                      <ResourceIcon resource={res} size={20} />
                      <div className="font-mono-num text-lg font-bold text-[#152432] leading-none">
                        {count}
                      </div>
                      <div className="text-[11px] font-medium text-[#344250] truncate w-full">
                        {theme.label}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Action & Build Controls */}
              <div className="pt-2 border-t border-[#E5DEC9] space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!canAffordRoad}
                    onClick={() => {
                      setBuildMode(buildMode === 'road' ? 'none' : 'road');
                      setPendingSpot(null);
                    }}
                    className={`px-3 py-2.5 rounded-lg border text-left transition-colors disabled:opacity-40 ${
                      buildMode === 'road'
                        ? 'bg-[#17334D] text-white border-[#17334D]'
                        : 'bg-white text-[#152432] border-[#D4C8B0] hover:bg-[#F3ECE0]'
                    }`}
                  >
                    <div className="text-xs font-semibold flex items-center justify-between">
                      <span>Build Road</span>
                      <span className="font-mono-num opacity-75">
                        {PIECE_LIMITS.road - myPlayer.roadsBuilt}
                      </span>
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5">1 Lumber · 1 Brick</div>
                  </button>

                  <button
                    type="button"
                    disabled={!canAffordSettlement}
                    onClick={() => {
                      setBuildMode(buildMode === 'settlement' ? 'none' : 'settlement');
                      setPendingSpot(null);
                    }}
                    className={`px-3 py-2.5 rounded-lg border text-left transition-colors disabled:opacity-40 ${
                      buildMode === 'settlement'
                        ? 'bg-[#17334D] text-white border-[#17334D]'
                        : 'bg-white text-[#152432] border-[#D4C8B0] hover:bg-[#F3ECE0]'
                    }`}
                  >
                    <div className="text-xs font-semibold flex items-center justify-between">
                      <span>Settlement</span>
                      <span className="font-mono-num opacity-75">
                        {PIECE_LIMITS.settlement - myPlayer.settlementsBuilt}
                      </span>
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      1 Lum · 1 Brk · 1 Wol · 1 Grn
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!canAffordCity}
                    onClick={() => {
                      setBuildMode(buildMode === 'city' ? 'none' : 'city');
                      setPendingSpot(null);
                    }}
                    className={`px-3 py-2.5 rounded-lg border text-left transition-colors disabled:opacity-40 ${
                      buildMode === 'city'
                        ? 'bg-[#17334D] text-white border-[#17334D]'
                        : 'bg-white text-[#152432] border-[#D4C8B0] hover:bg-[#F3ECE0]'
                    }`}
                  >
                    <div className="text-xs font-semibold flex items-center justify-between">
                      <span>Upgrade City</span>
                      <span className="font-mono-num opacity-75">
                        {PIECE_LIMITS.city - myPlayer.citiesBuilt}
                      </span>
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5">2 Grain · 3 Ore</div>
                  </button>

                  <button
                    type="button"
                    disabled={!canBuyDevCard}
                    onClick={() => dispatchWithSound({ type: 'BUY_DEV_CARD' })}
                    className="px-3 py-2.5 rounded-lg border bg-white text-[#152432] border-[#D4C8B0] hover:bg-[#F3ECE0] disabled:opacity-40 text-left transition-colors"
                  >
                    <div className="text-xs font-semibold">Buy Dev Card</div>
                    <div className="text-[11px] opacity-80 mt-0.5">1 Wool · 1 Grain · 1 Ore</div>
                  </button>
                </div>

                {/* Development Cards Play Row */}
                {(myPlayer.devCards.some((c) => !c.played) || myPlayableDevCounts.counts.victory_point > 0) && (
                  <div className="pt-2 border-t border-[#E5DEC9]">
                    <div className="text-xs font-semibold text-[#4E5C6A] mb-1.5">
                      Development Cards
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {myPlayableDevCounts.counts.knight > 0 && (
                        <button
                          type="button"
                          disabled={
                            !isMyTurn ||
                            state.playedDevCardThisTurn ||
                            (state.subPhase !== 'ROLL_DICE' && state.subPhase !== 'MAIN_ACTION')
                          }
                          onClick={() => dispatchWithSound({ type: 'PLAY_KNIGHT' })}
                          className="px-2.5 py-1.5 rounded-lg bg-[#17334D] text-white text-xs font-semibold hover:bg-[#1F4466] disabled:opacity-40 transition-colors"
                        >
                          Play Knight ({myPlayableDevCounts.counts.knight})
                        </button>
                      )}
                      {myPlayableDevCounts.counts.road_building > 0 && (
                        <button
                          type="button"
                          disabled={
                            !isMyTurn ||
                            state.playedDevCardThisTurn ||
                            state.subPhase !== 'MAIN_ACTION'
                          }
                          onClick={() => dispatchWithSound({ type: 'PLAY_ROAD_BUILDING' })}
                          className="px-2.5 py-1.5 rounded-lg bg-[#17334D] text-white text-xs font-semibold hover:bg-[#1F4466] disabled:opacity-40 transition-colors"
                        >
                          Road Building ({myPlayableDevCounts.counts.road_building})
                        </button>
                      )}
                      {myPlayableDevCounts.counts.year_of_plenty > 0 && (
                        <button
                          type="button"
                          disabled={
                            !isMyTurn ||
                            state.playedDevCardThisTurn ||
                            state.subPhase !== 'MAIN_ACTION'
                          }
                          onClick={() => setShowYearOfPlentyModal(true)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#17334D] text-white text-xs font-semibold hover:bg-[#1F4466] disabled:opacity-40 transition-colors"
                        >
                          Year of Plenty ({myPlayableDevCounts.counts.year_of_plenty})
                        </button>
                      )}
                      {myPlayableDevCounts.counts.monopoly > 0 && (
                        <button
                          type="button"
                          disabled={
                            !isMyTurn ||
                            state.playedDevCardThisTurn ||
                            state.subPhase !== 'MAIN_ACTION'
                          }
                          onClick={() => setShowMonopolyModal(true)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#17334D] text-white text-xs font-semibold hover:bg-[#1F4466] disabled:opacity-40 transition-colors"
                        >
                          Monopoly ({myPlayableDevCounts.counts.monopoly})
                        </button>
                      )}
                      {myPlayableDevCounts.counts.victory_point > 0 && (
                        <span className="text-xs text-[#4E5C6A] py-1.5 font-medium">
                          {myPlayableDevCounts.counts.victory_point} Victory Point card
                          {myPlayableDevCounts.counts.victory_point > 1 ? 's' : ''} (auto-counted)
                        </span>
                      )}
                      {(myPlayableDevCounts.waitingNextTurn.knight > 0 ||
                        myPlayableDevCounts.waitingNextTurn.road_building > 0 ||
                        myPlayableDevCounts.waitingNextTurn.year_of_plenty > 0 ||
                        myPlayableDevCounts.waitingNextTurn.monopoly > 0) && (
                        <span className="text-xs text-[#6E7B88] py-1.5">
                          Newly bought cards unlock next turn
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Trade & End Turn */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!isMyTurn || state.subPhase !== 'MAIN_ACTION'}
                    onClick={() => {
                      setOfferGive(emptyHand());
                      setOfferWant(emptyHand());
                      setShowTradeModal(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#CFC3AB] bg-white text-sm font-semibold text-[#152432] hover:bg-[#F3ECE0] disabled:opacity-40 transition-colors"
                  >
                    <Coins className="w-4 h-4" />
                    Trade
                  </button>

                  <button
                    type="button"
                    disabled={!isMyTurn || state.subPhase !== 'MAIN_ACTION'}
                    onClick={() => dispatchWithSound({ type: 'END_TURN' })}
                    className="px-4 py-2.5 rounded-xl bg-[#C26D2D] text-white text-sm font-semibold hover:bg-[#AD5E23] disabled:opacity-40 transition-colors"
                  >
                    End Turn
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Expedition Log */}
          <section className="rounded-xl bg-[#FAF6EE] border border-[#DED3BD] p-4 shadow-md">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display text-sm font-bold text-[#152432]">Table Log</h2>
              {state.logs.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllLogs((v) => !v)}
                  className="text-xs font-medium text-[#4A5A6A] hover:text-[#152432]"
                >
                  {showAllLogs ? 'Show Less' : 'Show All'}
                </button>
              )}
            </div>
            <div
              className={`space-y-1.5 text-xs text-[#3A4856] ${
                showAllLogs ? 'max-h-56 overflow-y-auto pr-1' : ''
              }`}
            >
              {(showAllLogs ? state.logs : state.logs.slice(0, 4)).map((entry) => (
                <div key={entry.id} className="leading-snug">
                  <span className="font-mono-num text-[#6E7B88] mr-1.5">T{entry.turn}</span>
                  <span>{entry.message}</span>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </main>

      {/* Mobile Bottom Sheets */}
      {mobileSheet && (
        <div
          className="lg:hidden fixed inset-0 z-40 flex flex-col justify-end bg-[#07131E]/65 backdrop-blur-xs"
          onClick={() => setMobileSheet(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={mobileSheetTitle}
            data-testid={`mobile-sheet-${mobileSheet}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[82dvh] overflow-y-auto rounded-t-2xl bg-[#FAF6EE] border-t border-[#DED3BD] px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-2xl"
          >
            <div className="sticky top-0 z-10 -mx-4 bg-[#FAF6EE]/95 px-4 pt-2.5 pb-2 backdrop-blur">
              <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-[#CFC3AB]" />
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#152432]">
                  {mobileSheetTitle}
                </h2>
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setMobileSheet(null)}
                  className="rounded-lg p-1.5 text-[#4A5563] hover:bg-[#EDE6D6] transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {mobileSheet === 'players' && (
              <div className="space-y-3 pt-1">
                <div className="divide-y divide-[#E6DEC9] rounded-xl border border-[#E5DEC9] bg-white">
                  {state.players.map((p) => {
                    const isTurn = activePlayer?.id === p.id;
                    const isViewer = myPlayer?.id === p.id;
                    const publicVp = getPublicVictoryPoints(state, p.id);
                    const totalVp = isViewer ? getTotalVictoryPoints(state, p.id) : publicVp;
                    const cardCount =
                      typeof p.hiddenResourceCount === 'number'
                        ? p.hiddenResourceCount
                        : totalResources(p.resources);
                    const hasLongest = state.longestRoadPlayerId === p.id;
                    const hasArmy = state.largestArmyPlayerId === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between gap-3 px-3 py-2.5 ${
                          isTurn ? 'font-semibold' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: PLAYER_COLOR_META[p.color].hex }}
                            />
                            <span className="truncate text-sm text-[#152432]">
                              {p.name}
                              {isViewer ? ' (You)' : ''}
                            </span>
                            {isTurn && (
                              <span className="shrink-0 text-[11px] font-semibold text-[#C26D2D]">
                                · Turn
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono-num text-[11px] text-[#5E6C7A]">
                            {cardCount} cards · {p.knightsPlayed} knights · {p.longestRoadLength}{' '}
                            road
                            {hasLongest ? ' · Longest Road (+2)' : ''}
                            {hasArmy ? ' · Largest Army (+2)' : ''}
                            {mode === 'online' && p.connected === false ? ' · Offline' : ''}
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono-num">
                          <div className="text-sm font-bold text-[#152432]">{publicVp} VP</div>
                          {isViewer && totalVp > publicVp && (
                            <div className="text-[10px] text-[#647280]">
                              {totalVp} w/ secret
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="text-center font-mono-num text-[11px] text-[#647280]">
                  Goal: 10 VP · Dev Deck: {deckRemaining}
                </div>
              </div>
            )}

            {mobileSheet === 'hand' &&
              (myPlayer ? (
                <div className="space-y-3 pt-1">
                  <div className="font-mono-num text-xs text-[#5E6C7A]">
                    {totalResources(myPlayer.resources)} cards in hand
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {RESOURCE_TYPES.map((res) => {
                      const theme = RESOURCE_THEME[res];
                      const count = myPlayer.resources[res];
                      return (
                        <div
                          key={res}
                          className="flex flex-col items-center justify-between gap-1 rounded-xl border p-2 text-center"
                          style={{
                            backgroundColor: theme.bg,
                            borderColor: theme.border,
                          }}
                        >
                          <ResourceIcon resource={res} size={20} />
                          <div className="font-mono-num text-base font-bold leading-none text-[#152432]">
                            {count}
                          </div>
                          <div className="w-full truncate text-[10px] font-medium text-[#344250]">
                            {theme.label}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-2 border-t border-[#E5DEC9] pt-2">
                    <div className="text-xs font-semibold text-[#4E5C6A]">
                      Development Cards
                    </div>
                    {myPlayer.devCards.length === 0 ? (
                      <p className="text-xs text-[#6E7B88]">No development cards yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {myPlayableDevCounts.counts.knight > 0 && (
                          <button
                            type="button"
                            disabled={
                              !isMyTurn ||
                              state.playedDevCardThisTurn ||
                              (state.subPhase !== 'ROLL_DICE' &&
                                state.subPhase !== 'MAIN_ACTION')
                            }
                            onClick={() => {
                              setMobileSheet(null);
                              dispatchWithSound({ type: 'PLAY_KNIGHT' });
                            }}
                            className="w-full rounded-lg bg-[#17334D] px-3 py-2 text-left text-xs font-semibold text-white hover:bg-[#1F4466] disabled:opacity-40 transition-colors"
                          >
                            Play Knight ({myPlayableDevCounts.counts.knight})
                          </button>
                        )}
                        {myPlayableDevCounts.counts.road_building > 0 && (
                          <button
                            type="button"
                            disabled={
                              !isMyTurn ||
                              state.playedDevCardThisTurn ||
                              state.subPhase !== 'MAIN_ACTION'
                            }
                            onClick={() => {
                              setMobileSheet(null);
                              dispatchWithSound({ type: 'PLAY_ROAD_BUILDING' });
                            }}
                            className="w-full rounded-lg bg-[#17334D] px-3 py-2 text-left text-xs font-semibold text-white hover:bg-[#1F4466] disabled:opacity-40 transition-colors"
                          >
                            Road Building ({myPlayableDevCounts.counts.road_building})
                          </button>
                        )}
                        {myPlayableDevCounts.counts.year_of_plenty > 0 && (
                          <button
                            type="button"
                            disabled={
                              !isMyTurn ||
                              state.playedDevCardThisTurn ||
                              state.subPhase !== 'MAIN_ACTION'
                            }
                            onClick={() => {
                              setMobileSheet(null);
                              setShowYearOfPlentyModal(true);
                            }}
                            className="w-full rounded-lg bg-[#17334D] px-3 py-2 text-left text-xs font-semibold text-white hover:bg-[#1F4466] disabled:opacity-40 transition-colors"
                          >
                            Year of Plenty ({myPlayableDevCounts.counts.year_of_plenty})
                          </button>
                        )}
                        {myPlayableDevCounts.counts.monopoly > 0 && (
                          <button
                            type="button"
                            disabled={
                              !isMyTurn ||
                              state.playedDevCardThisTurn ||
                              state.subPhase !== 'MAIN_ACTION'
                            }
                            onClick={() => {
                              setMobileSheet(null);
                              setShowMonopolyModal(true);
                            }}
                            className="w-full rounded-lg bg-[#17334D] px-3 py-2 text-left text-xs font-semibold text-white hover:bg-[#1F4466] disabled:opacity-40 transition-colors"
                          >
                            Monopoly ({myPlayableDevCounts.counts.monopoly})
                          </button>
                        )}
                        {myPlayableDevCounts.counts.victory_point > 0 && (
                          <span className="block py-1 text-xs font-medium text-[#4E5C6A]">
                            {myPlayableDevCounts.counts.victory_point} Victory Point card
                            {myPlayableDevCounts.counts.victory_point > 1 ? 's' : ''}
                            {' '}(auto-counted)
                          </span>
                        )}
                        {(myPlayableDevCounts.waitingNextTurn.knight > 0 ||
                          myPlayableDevCounts.waitingNextTurn.road_building > 0 ||
                          myPlayableDevCounts.waitingNextTurn.year_of_plenty > 0 ||
                          myPlayableDevCounts.waitingNextTurn.monopoly > 0) && (
                          <span className="block py-1 text-xs text-[#6E7B88]">
                            Newly bought cards unlock next turn
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="pt-1 text-sm text-[#5E6C7A]">No hand available.</p>
              ))}

            {mobileSheet === 'build' &&
              (myPlayer ? (
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    disabled={!canAffordRoad}
                    onClick={() => {
                      setBuildMode(buildMode === 'road' ? 'none' : 'road');
                      setPendingSpot(null);
                      setMobileSheet(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-40 ${
                      buildMode === 'road'
                        ? 'bg-[#17334D] text-white border-[#17334D]'
                        : 'bg-white text-[#152432] border-[#D4C8B0] hover:bg-[#F3ECE0]'
                    }`}
                  >
                    <span>
                      <span className="block text-sm font-semibold">Build Road</span>
                      <span className="block text-[11px] opacity-75">1 Lumber · 1 Brick</span>
                    </span>
                    <span className="font-mono-num text-xs opacity-75">
                      {PIECE_LIMITS.road - myPlayer.roadsBuilt} left
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!canAffordSettlement}
                    onClick={() => {
                      setBuildMode(buildMode === 'settlement' ? 'none' : 'settlement');
                      setPendingSpot(null);
                      setMobileSheet(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-40 ${
                      buildMode === 'settlement'
                        ? 'bg-[#17334D] text-white border-[#17334D]'
                        : 'bg-white text-[#152432] border-[#D4C8B0] hover:bg-[#F3ECE0]'
                    }`}
                  >
                    <span>
                      <span className="block text-sm font-semibold">Settlement</span>
                      <span className="block text-[11px] opacity-75">
                        1 Lum · 1 Brk · 1 Wol · 1 Grn
                      </span>
                    </span>
                    <span className="font-mono-num text-xs opacity-75">
                      {PIECE_LIMITS.settlement - myPlayer.settlementsBuilt} left
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!canAffordCity}
                    onClick={() => {
                      setBuildMode(buildMode === 'city' ? 'none' : 'city');
                      setPendingSpot(null);
                      setMobileSheet(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-40 ${
                      buildMode === 'city'
                        ? 'bg-[#17334D] text-white border-[#17334D]'
                        : 'bg-white text-[#152432] border-[#D4C8B0] hover:bg-[#F3ECE0]'
                    }`}
                  >
                    <span>
                      <span className="block text-sm font-semibold">Upgrade City</span>
                      <span className="block text-[11px] opacity-75">2 Grain · 3 Ore</span>
                    </span>
                    <span className="font-mono-num text-xs opacity-75">
                      {PIECE_LIMITS.city - myPlayer.citiesBuilt} left
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!canBuyDevCard}
                    onClick={() => {
                      dispatchWithSound({ type: 'BUY_DEV_CARD' });
                      setMobileSheet(null);
                    }}
                    className="flex w-full items-center justify-between rounded-xl border border-[#D4C8B0] bg-white px-3.5 py-2.5 text-left text-[#152432] hover:bg-[#F3ECE0] disabled:opacity-40 transition-colors"
                  >
                    <span>
                      <span className="block text-sm font-semibold">Buy Dev Card</span>
                      <span className="block text-[11px] opacity-75">1 Wool · 1 Grain · 1 Ore</span>
                    </span>
                    <span className="font-mono-num text-xs opacity-60">
                      {deckRemaining} left
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!isMyTurn || state.subPhase !== 'MAIN_ACTION'}
                    onClick={() => {
                      dispatchWithSound({ type: 'END_TURN' });
                      setMobileSheet(null);
                    }}
                    className="mt-2 w-full rounded-xl bg-[#C26D2D] px-4 py-3 text-sm font-semibold text-white hover:bg-[#AD5E23] disabled:opacity-40 transition-colors"
                  >
                    End Turn
                  </button>
                </div>
              ) : (
                <p className="pt-1 text-sm text-[#5E6C7A]">No player available.</p>
              ))}

            {mobileSheet === 'log' && (
              <div className="space-y-1.5 pt-1 text-xs text-[#3A4856]">
                {state.logs.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-[#EDE6D6] bg-white/70 px-2.5 py-1.5 leading-snug"
                  >
                    <span className="mr-1.5 font-mono-num text-[#6E7B88]">T{entry.turn}</span>
                    <span>{entry.message}</span>
                  </div>
                ))}
              </div>
            )}

            {mobileSheet === 'menu' && (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  data-testid="mobile-menu-save"
                  onClick={() => {
                    setMobileSheet(null);
                    setSaveName(`Turn ${state.turnNumber} · Newfoundland`);
                    setShowSaveModal(true);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl border border-[#E5DEC9] bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-[#152432] hover:bg-[#F3ECE0] transition-colors"
                >
                  <Save className="h-4 w-4 text-[#4A5A6A]" />
                  <span>Save Game</span>
                  <span className="ml-auto text-[11px] font-normal text-[#6E7B88]">Device</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-menu-rules"
                  onClick={() => {
                    setMobileSheet(null);
                    onOpenRules();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl border border-[#E5DEC9] bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-[#152432] hover:bg-[#F3ECE0] transition-colors"
                >
                  <BookOpen className="h-4 w-4 text-[#4A5A6A]" />
                  <span>Game Rules</span>
                  <span className="ml-auto text-[11px] font-normal text-[#6E7B88]">How to play</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-menu-sound"
                  onClick={toggleMute}
                  className="flex w-full items-center gap-3 rounded-xl border border-[#E5DEC9] bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-[#152432] hover:bg-[#F3ECE0] transition-colors"
                >
                  {muted ? (
                    <VolumeX className="h-4 w-4 text-[#4A5A6A]" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-[#4A5A6A]" />
                  )}
                  <span>{muted ? 'Turn Sound On' : 'Mute Sound'}</span>
                  <span className="ml-auto text-[11px] font-normal text-[#6E7B88]">
                    {muted ? 'Off' : 'On'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-menu-leave"
                  onClick={() => {
                    setMobileSheet(null);
                    onLeaveGame();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl border border-[#E6B2AF] bg-[#FDF2F1] px-3.5 py-2.5 text-left text-sm font-semibold text-[#9B2822] hover:bg-[#F7E0DE] transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Leave Game</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pass & Play Privacy Curtain */}
      {showPrivacyCurtain && myPlayer && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#071521]/95 p-6 backdrop-blur-sm">
          <div className="max-w-md w-full rounded-2xl bg-[#FAF6EE] border border-[#DED3BD] p-7 text-center space-y-5 shadow-2xl">
            <div
              className="w-10 h-10 rounded-full mx-auto"
              style={{ backgroundColor: PLAYER_COLOR_META[myPlayer.color].hex }}
            />
            <div>
              <h2 className="font-display text-2xl font-bold text-[#152432]">
                Pass Device to {myPlayer.name}
              </h2>
              <p className="text-sm text-[#586573] mt-1.5">
                {myDiscardNeeded > 0
                  ? `A 7 was rolled. You must discard ${myDiscardNeeded} cards.`
                  : 'Reveal your private resource hand when ready.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRevealedForPlayerId(myPlayer.id)}
              className="w-full py-3 px-5 rounded-xl bg-[#17334D] text-white text-sm font-semibold hover:bg-[#1F4466] transition-colors"
            >
              Reveal {myPlayer.name}&apos;s Hand
            </button>
          </div>
        </div>
      )}

      {/* Discard > 7 Cards Modal */}
      {!showPrivacyCurtain && myPlayer && myDiscardNeeded > 0 && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07131E]/75 p-4 backdrop-blur-xs">
          <div className="max-w-md w-full rounded-2xl bg-[#FAF6EE] border border-[#DED3BD] p-6 shadow-2xl space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#152432]">
                Discard {myDiscardNeeded} Resource Cards
              </h2>
              <p className="text-sm text-[#586573] mt-1">
                A 7 was rolled while you held more than 7 cards. Selected:{' '}
                <span className="font-mono-num font-bold text-[#152432]">
                  {totalResources(discardSelection)} / {myDiscardNeeded}
                </span>
              </p>
            </div>

            <div className="space-y-2">
              {RESOURCE_TYPES.map((res) => {
                const owned = myPlayer.resources[res];
                const chosen = discardSelection[res];
                return (
                  <div
                    key={res}
                    className="flex items-center justify-between rounded-xl bg-white border border-[#E5DEC9] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <ResourceIcon resource={res} size={18} />
                      <span className="text-sm font-semibold text-[#152432]">
                        {RESOURCE_LABELS[res]}
                      </span>
                      <span className="text-xs text-[#647280] font-mono-num">(have {owned})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={chosen <= 0}
                        onClick={() =>
                          setDiscardSelection({ ...discardSelection, [res]: chosen - 1 })
                        }
                        className="w-8 h-8 rounded-lg border border-[#D4C8B0] text-sm font-bold disabled:opacity-35"
                      >
                        -
                      </button>
                      <span className="w-6 text-center font-mono-num text-sm font-bold">
                        {chosen}
                      </span>
                      <button
                        type="button"
                        disabled={
                          chosen >= owned || totalResources(discardSelection) >= myDiscardNeeded
                        }
                        onClick={() =>
                          setDiscardSelection({ ...discardSelection, [res]: chosen + 1 })
                        }
                        className="w-8 h-8 rounded-lg border border-[#D4C8B0] text-sm font-bold disabled:opacity-35"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={totalResources(discardSelection) !== myDiscardNeeded}
              onClick={() =>
                dispatchWithSound({ type: 'DISCARD_RESOURCES', resources: discardSelection })
              }
              className="w-full py-3 rounded-xl bg-[#C26D2D] text-white text-sm font-semibold hover:bg-[#AD5E23] disabled:opacity-45 transition-colors"
            >
              Confirm Discard
            </button>
          </div>
        </div>
      )}

      {/* Steal Victim Modal */}
      {isMyTurn && state.subPhase === 'STEAL' && state.stealCandidates.length > 0 && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07131E]/75 p-4 backdrop-blur-xs">
          <div className="max-w-sm w-full rounded-2xl bg-[#FAF6EE] border border-[#DED3BD] p-6 shadow-2xl space-y-4">
            <h2 className="font-display text-xl font-bold text-[#152432]">
              Steal 1 Resource Card
            </h2>
            <p className="text-sm text-[#586573]">
              Choose a player with a settlement or city bordering the Robber:
            </p>
            <div className="space-y-2">
              {state.stealCandidates.map((cid) => {
                const candidate = state.players.find((p) => p.id === cid);
                if (!candidate) return null;
                const cardCount =
                  typeof candidate.hiddenResourceCount === 'number'
                    ? candidate.hiddenResourceCount
                    : totalResources(candidate.resources);
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() =>
                      dispatchWithSound({ type: 'STEAL_RESOURCE', targetPlayerId: cid })
                    }
                    className="w-full flex items-center justify-between rounded-xl bg-white border border-[#D4C8B0] px-4 py-3 hover:bg-[#F3ECE0] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 text-sm font-semibold text-[#152432]">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: PLAYER_COLOR_META[candidate.color].hex }}
                      />
                      {candidate.name}
                    </span>
                    <span className="text-xs font-mono-num text-[#5E6C7A]">{cardCount} cards</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Trade Modal (Bank / Harbors + Player Offer) */}
      {showTradeModal && myPlayer && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07131E]/75 p-4 backdrop-blur-xs">
          <div className="max-w-lg w-full rounded-2xl bg-[#FAF6EE] border border-[#DED3BD] p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#152432]">Trade Resources</h2>
              <button
                type="button"
                onClick={() => setShowTradeModal(false)}
                className="p-1.5 rounded-lg text-[#4A5563] hover:bg-[#EDE6D6]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 bg-[#EDE6D6] p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setTradeTab('bank')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  tradeTab === 'bank' ? 'bg-white text-[#152432] shadow-xs' : 'text-[#556370]'
                }`}
              >
                Bank &amp; Harbors
              </button>
              <button
                type="button"
                onClick={() => setTradeTab('player')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  tradeTab === 'player' ? 'bg-white text-[#152432] shadow-xs' : 'text-[#556370]'
                }`}
              >
                Offer to Players
              </button>
            </div>

            {tradeTab === 'bank' ? (
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-[#4E5C6A] mb-2">
                    Give to Bank (your best harbor rate shown)
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {RESOURCE_TYPES.map((res) => {
                      const rate = getBestTradeRate(state, myPlayer.id, res);
                      const canTradeThis = myPlayer.resources[res] >= rate;
                      return (
                        <button
                          key={res}
                          type="button"
                          onClick={() => setBankGive(res)}
                          className={`rounded-xl border p-2 flex flex-col items-center gap-1 transition-colors ${
                            bankGive === res
                              ? 'bg-[#17334D] text-white border-[#17334D]'
                              : 'bg-white text-[#152432] border-[#D4C8B0]'
                          } ${!canTradeThis ? 'opacity-50' : ''}`}
                        >
                          <ResourceIcon resource={res} size={18} />
                          <span className="text-[11px] font-semibold">{RESOURCE_LABELS[res]}</span>
                          <span className="font-mono-num text-xs font-bold">{rate}:1</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#4E5C6A] mb-2">Receive 1 Resource</div>
                  <div className="grid grid-cols-5 gap-2">
                    {RESOURCE_TYPES.map((res) => (
                      <button
                        key={res}
                        type="button"
                        disabled={res === bankGive || state.bank[res] < 1}
                        onClick={() => setBankWant(res)}
                        className={`rounded-xl border p-2 flex flex-col items-center gap-1 transition-colors disabled:opacity-35 ${
                          bankWant === res
                            ? 'bg-[#C26D2D] text-white border-[#C26D2D]'
                            : 'bg-white text-[#152432] border-[#D4C8B0]'
                        }`}
                      >
                        <ResourceIcon resource={res} size={18} />
                        <span className="text-[11px] font-semibold">{RESOURCE_LABELS[res]}</span>
                        <span className="font-mono-num text-[11px] opacity-80">
                          Bank {state.bank[res]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const rate = getBestTradeRate(state, myPlayer.id, bankGive);
                  const valid =
                    bankGive !== bankWant &&
                    myPlayer.resources[bankGive] >= rate &&
                    state.bank[bankWant] >= 1;
                  return (
                    <button
                      type="button"
                      disabled={!valid}
                      onClick={() => {
                        dispatchWithSound({
                          type: 'BANK_TRADE',
                          give: bankGive,
                          want: bankWant,
                          amount: 1,
                        });
                        setShowTradeModal(false);
                      }}
                      className="w-full py-3 rounded-xl bg-[#17334D] text-white text-sm font-semibold hover:bg-[#1F4466] disabled:opacity-40 transition-colors"
                    >
                      Trade {rate} {RESOURCE_LABELS[bankGive]} for 1 {RESOURCE_LABELS[bankWant]}
                    </button>
                  );
                })()}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#4E5C6A]">You Give</div>
                    {RESOURCE_TYPES.map((res) => (
                      <div
                        key={res}
                        className="flex items-center justify-between rounded-lg bg-white border border-[#E5DEC9] px-2.5 py-1.5"
                      >
                        <span className="flex items-center gap-1.5 text-xs font-semibold">
                          <ResourceIcon resource={res} size={14} />
                          {RESOURCE_LABELS[res]}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={offerGive[res] <= 0}
                            onClick={() =>
                              setOfferGive({ ...offerGive, [res]: offerGive[res] - 1 })
                            }
                            className="w-6 h-6 rounded border border-[#D4C8B0] text-xs font-bold disabled:opacity-35"
                          >
                            -
                          </button>
                          <span className="w-4 text-center font-mono-num text-xs font-bold">
                            {offerGive[res]}
                          </span>
                          <button
                            type="button"
                            disabled={offerGive[res] >= myPlayer.resources[res]}
                            onClick={() =>
                              setOfferGive({ ...offerGive, [res]: offerGive[res] + 1 })
                            }
                            className="w-6 h-6 rounded border border-[#D4C8B0] text-xs font-bold disabled:opacity-35"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#4E5C6A]">You Want</div>
                    {RESOURCE_TYPES.map((res) => (
                      <div
                        key={res}
                        className="flex items-center justify-between rounded-lg bg-white border border-[#E5DEC9] px-2.5 py-1.5"
                      >
                        <span className="flex items-center gap-1.5 text-xs font-semibold">
                          <ResourceIcon resource={res} size={14} />
                          {RESOURCE_LABELS[res]}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={offerWant[res] <= 0}
                            onClick={() =>
                              setOfferWant({ ...offerWant, [res]: offerWant[res] - 1 })
                            }
                            className="w-6 h-6 rounded border border-[#D4C8B0] text-xs font-bold disabled:opacity-35"
                          >
                            -
                          </button>
                          <span className="w-4 text-center font-mono-num text-xs font-bold">
                            {offerWant[res]}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setOfferWant({ ...offerWant, [res]: offerWant[res] + 1 })
                            }
                            className="w-6 h-6 rounded border border-[#D4C8B0] text-xs font-bold"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={totalResources(offerGive) === 0 || totalResources(offerWant) === 0}
                  onClick={() => {
                    dispatchWithSound({
                      type: 'PROPOSE_TRADE',
                      give: offerGive,
                      want: offerWant,
                    });
                    setShowTradeModal(false);
                  }}
                  className="w-full py-3 rounded-xl bg-[#C26D2D] text-white text-sm font-semibold hover:bg-[#AD5E23] disabled:opacity-40 transition-colors"
                >
                  Send Trade Offer
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Year of Plenty Modal */}
      {showYearOfPlentyModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07131E]/75 p-4 backdrop-blur-xs">
          <div className="max-w-md w-full rounded-2xl bg-[#FAF6EE] border border-[#DED3BD] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#152432]">Year of Plenty</h2>
              <button
                type="button"
                onClick={() => setShowYearOfPlentyModal(false)}
                className="p-1.5 rounded-lg text-[#4A5563] hover:bg-[#EDE6D6]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#586573]">Take any 2 resource cards from the bank.</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4E5C6A] mb-1">
                  First Resource
                </label>
                <select
                  value={yopA}
                  onChange={(e) => setYopA(e.target.value as ResourceType)}
                  className="w-full rounded-lg border border-[#D4C8B0] bg-white px-3 py-2 text-sm"
                >
                  {RESOURCE_TYPES.map((r) => (
                    <option key={r} value={r}>
                      {RESOURCE_LABELS[r]} ({state.bank[r]} left)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4E5C6A] mb-1">
                  Second Resource
                </label>
                <select
                  value={yopB}
                  onChange={(e) => setYopB(e.target.value as ResourceType)}
                  className="w-full rounded-lg border border-[#D4C8B0] bg-white px-3 py-2 text-sm"
                >
                  {RESOURCE_TYPES.map((r) => (
                    <option key={r} value={r}>
                      {RESOURCE_LABELS[r]} ({state.bank[r]} left)
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                dispatchWithSound({
                  type: 'PLAY_YEAR_OF_PLENTY',
                  resourceA: yopA,
                  resourceB: yopB,
                });
                setShowYearOfPlentyModal(false);
              }}
              className="w-full py-3 rounded-xl bg-[#17334D] text-white text-sm font-semibold hover:bg-[#1F4466] transition-colors"
            >
              Collect 2 Resources
            </button>
          </div>
        </div>
      )}

      {/* Monopoly Modal */}
      {showMonopolyModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07131E]/75 p-4 backdrop-blur-xs">
          <div className="max-w-sm w-full rounded-2xl bg-[#FAF6EE] border border-[#DED3BD] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#152432]">Monopoly</h2>
              <button
                type="button"
                onClick={() => setShowMonopolyModal(false)}
                className="p-1.5 rounded-lg text-[#4A5563] hover:bg-[#EDE6D6]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#586573]">
              Name 1 resource. All opponents must give you all of their cards of that type.
            </p>
            <div className="grid grid-cols-5 gap-2">
              {RESOURCE_TYPES.map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => setMonopolyRes(res)}
                  className={`rounded-xl border p-2 flex flex-col items-center gap-1 ${
                    monopolyRes === res
                      ? 'bg-[#17334D] text-white border-[#17334D]'
                      : 'bg-white text-[#152432] border-[#D4C8B0]'
                  }`}
                >
                  <ResourceIcon resource={res} size={18} />
                  <span className="text-[11px] font-semibold">{RESOURCE_LABELS[res]}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                dispatchWithSound({ type: 'PLAY_MONOPOLY', resource: monopolyRes });
                setShowMonopolyModal(false);
              }}
              className="w-full py-3 rounded-xl bg-[#C26D2D] text-white text-sm font-semibold hover:bg-[#AD5E23] transition-colors"
            >
              Claim All {RESOURCE_LABELS[monopolyRes]}
            </button>
          </div>
        </div>
      )}

      {/* Save Game Modal */}
      {showSaveModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07131E]/75 p-4 backdrop-blur-xs">
          <div className="max-w-md w-full rounded-2xl bg-[#FAF6EE] border border-[#DED3BD] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#152432]">Save Game Locally</h2>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="p-1.5 rounded-lg text-[#4A5563] hover:bg-[#EDE6D6]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#586573]">
              Save the full board, hands, and turn state to this browser so you can resume online or
              locally later.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#4E5C6A] mb-1">Save Name</label>
              <input
                type="text"
                maxLength={40}
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                className="w-full rounded-lg border border-[#D4C8B0] bg-white px-3.5 py-2.5 text-sm text-[#152432]"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => {
                  onSaveGame(saveName, false);
                  setShowSaveModal(false);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#17334D] text-white text-sm font-semibold hover:bg-[#1F4466] transition-colors"
              >
                Save to Browser
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveGame(saveName, true);
                  setShowSaveModal(false);
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border border-[#CFC3AB] bg-white text-sm font-semibold text-[#152432] hover:bg-[#F3ECE0] transition-colors"
              >
                <Download className="w-4 h-4" />
                Save &amp; Download
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory Modal */}
      {state.phase === 'GAME_OVER' && winner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07131E]/80 p-4 backdrop-blur-xs">
          <div className="max-w-lg w-full rounded-2xl bg-[#FAF6EE] border border-[#DED3BD] p-7 shadow-2xl space-y-5 text-center">
            <div
              className="w-12 h-12 rounded-full mx-auto"
              style={{ backgroundColor: PLAYER_COLOR_META[winner.color].hex }}
            />
            <div>
              <p className="text-xs font-semibold text-[#C26D2D]">Expedition Complete</p>
              <h2 className="font-display text-3xl font-bold text-[#152432] mt-1">
                {winner.name} Wins!
              </h2>
              <p className="text-sm text-[#586573] mt-1">
                Reached {getTotalVictoryPoints(state, winner.id)} Victory Points in{' '}
                {state.turnNumber} turns.
              </p>
            </div>

            <div className="divide-y divide-[#E6DEC9] rounded-xl border border-[#DFD4BE] bg-white text-left">
              {state.players
                .slice()
                .sort((a, b) => getTotalVictoryPoints(state, b.id) - getTotalVictoryPoints(state, a.id))
                .map((p) => {
                  const vpCards = p.devCards.filter((c) => c.type === 'victory_point').length;
                  const total = getTotalVictoryPoints(state, p.id);
                  return (
                    <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-sm text-[#152432] flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: PLAYER_COLOR_META[p.color].hex }}
                          />
                          {p.name}
                        </div>
                        <div className="text-xs text-[#5E6C7A] mt-0.5 font-mono-num">
                          {p.settlementsBuilt} settlements · {p.citiesBuilt} cities
                          {state.longestRoadPlayerId === p.id ? ' · Longest Road (+2)' : ''}
                          {state.largestArmyPlayerId === p.id ? ' · Largest Army (+2)' : ''}
                          {vpCards > 0 ? ` · ${vpCards} ${DEV_CARD_LABELS.victory_point}` : ''}
                        </div>
                      </div>
                      <div className="font-mono-num text-lg font-bold text-[#152432]">
                        {total} VP
                      </div>
                    </div>
                  );
                })}
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {mode === 'local' && onPlayAgainLocal && (
                <button
                  type="button"
                  onClick={onPlayAgainLocal}
                  className="px-5 py-2.5 rounded-xl bg-[#C26D2D] text-white text-sm font-semibold hover:bg-[#AD5E23] transition-colors whitespace-nowrap shrink-0"
                >
                  Play Again
                </button>
              )}
              <button
                type="button"
                onClick={onLeaveGame}
                className="px-5 py-2.5 rounded-xl bg-[#17334D] text-white text-sm font-semibold hover:bg-[#1F4466] transition-colors whitespace-nowrap shrink-0"
              >
                Back to Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
