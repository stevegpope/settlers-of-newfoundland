import { generateNewfoundlandBoard } from './newfoundlandMap.ts';
import type {
  DevCardType,
  GameAction,
  GameState,
  HarborType,
  LogEntry,
  MapVariant,
  PlayerColor,
  PlayerState,
  ResourceHand,
  ResourceType,
  TerrainType,
} from './types.ts';

export const RESOURCE_TYPES: ResourceType[] = ['lumber', 'brick', 'wool', 'grain', 'ore'];

export const MAP_VARIANT_LABELS: Record<MapVariant, string> = {
  stock: 'Classic Newfoundland',
  shuffled: 'Shuffled Newfoundland',
  original: 'Original Catan',
};

export const MAP_VARIANT_BUTTON_LABELS: Record<MapVariant, string> = {
  stock: 'Classic',
  shuffled: 'Shuffled',
  original: 'Original Catan',
};

export const TERRAIN_TO_RESOURCE: Record<TerrainType, ResourceType | null> = {
  forest: 'lumber',
  hills: 'brick',
  pasture: 'wool',
  fields: 'grain',
  mountains: 'ore',
  water: null,
  desert: null,
};

export const BUILDING_COSTS: Record<'road' | 'settlement' | 'city' | 'devCard', ResourceHand> = {
  road: { lumber: 1, brick: 1, wool: 0, grain: 0, ore: 0 },
  settlement: { lumber: 1, brick: 1, wool: 1, grain: 1, ore: 0 },
  city: { lumber: 0, brick: 0, wool: 0, grain: 2, ore: 3 },
  devCard: { lumber: 0, brick: 0, wool: 1, grain: 1, ore: 1 },
};

export const PIECE_LIMITS = {
  road: 15,
  settlement: 5,
  city: 4,
};

export const RESOURCE_LABELS: Record<ResourceType, string> = {
  lumber: 'Lumber',
  brick: 'Brick',
  wool: 'Wool',
  grain: 'Grain',
  ore: 'Ore',
};

export const HARBOR_LABELS: Record<HarborType, string> = {
  generic: '3:1 Port',
  lumber: '2:1 Lumber',
  brick: '2:1 Brick',
  wool: '2:1 Wool',
  grain: '2:1 Grain',
  ore: '2:1 Ore',
};

export const DEV_CARD_LABELS: Record<DevCardType, string> = {
  knight: 'Knight',
  victory_point: 'Victory Point',
  road_building: 'Road Building',
  year_of_plenty: 'Year of Plenty',
  monopoly: 'Monopoly',
};

export const PLAYER_COLOR_META: Record<
  PlayerColor,
  { label: string; hex: string; lightBg: string; border: string; text: string }
> = {
  crimson: {
    label: 'Outport Crimson',
    hex: '#C83E37',
    lightBg: '#FDF2F1',
    border: '#C83E37',
    text: '#9B2822',
  },
  cobalt: {
    label: 'Atlantic Cobalt',
    hex: '#2463A6',
    lightBg: '#EFF5FC',
    border: '#2463A6',
    text: '#1A4B82',
  },
  gold: {
    label: 'Lichen Gold',
    hex: '#C98512',
    lightBg: '#FEF8EC',
    border: '#C98512',
    text: '#8D5B07',
  },
  emerald: {
    label: 'Spruce Emerald',
    hex: '#1F7A52',
    lightBg: '#EEF8F3',
    border: '#1F7A52',
    text: '#14583A',
  },
};

export function emptyHand(): ResourceHand {
  return { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
}

export function fullBank(): ResourceHand {
  return { lumber: 19, brick: 19, wool: 19, grain: 19, ore: 19 };
}

export function totalResources(hand: ResourceHand): number {
  return hand.lumber + hand.brick + hand.wool + hand.grain + hand.ore;
}

export function hasResources(hand: ResourceHand, cost: ResourceHand): boolean {
  return RESOURCE_TYPES.every((r) => hand[r] >= cost[r]);
}

function createDevCardDeck(): DevCardType[] {
  const deck: DevCardType[] = [
    ...Array<DevCardType>(14).fill('knight'),
    ...Array<DevCardType>(5).fill('victory_point'),
    ...Array<DevCardType>(2).fill('road_building'),
    ...Array<DevCardType>(2).fill('year_of_plenty'),
    ...Array<DevCardType>(2).fill('monopoly'),
  ];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

function buildSnakeSetupOrder(playerCount: number): number[] {
  const forward = Array.from({ length: playerCount }, (_, i) => i);
  const reverse = [...forward].reverse();
  return [...forward, ...reverse];
}

export function createInitialGameState(
  playersInput: Array<{ id: string; name: string; color: PlayerColor }>,
  mapVariant: MapVariant = 'shuffled'
): GameState {
  const board = generateNewfoundlandBoard(mapVariant);
  const setupOrder = buildSnakeSetupOrder(playersInput.length);

  const players: PlayerState[] = playersInput.map((p) => ({
    id: p.id,
    name: p.name.trim() || 'Settler',
    color: p.color,
    resources: emptyHand(),
    devCards: [],
    knightsPlayed: 0,
    longestRoadLength: 0,
    settlementsBuilt: 0,
    citiesBuilt: 0,
    roadsBuilt: 0,
    connected: true,
  }));

  const gameId = `nfld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  return {
    id: gameId,
    mapVariant,
    turnNumber: 1,
    phase: 'SETUP',
    subPhase: 'SETUP_SETTLEMENT',
    players,
    currentPlayerIndex: setupOrder[0],
    setupOrder,
    setupStepIndex: 0,
    lastSetupVertexId: null,
    hexes: board.hexes,
    vertices: board.vertices,
    edges: board.edges,
    harbors: board.harbors,
    bank: fullBank(),
    devCardDeck: createDevCardDeck(),
    dice: null,
    pendingDiscards: {},
    stealCandidates: [],
    roadBuildingRemaining: 0,
    playedDevCardThisTurn: false,
    longestRoadPlayerId: null,
    largestArmyPlayerId: null,
    activeTradeOffer: null,
    winnerId: null,
    logs: [
      {
        id: `log_${Date.now()}`,
        turn: 1,
        message: `Expedition launched on the Island of Newfoundland. ${players[setupOrder[0]].name} places the first settlement.`,
        playerId: players[setupOrder[0]].id,
      },
    ],
    updatedAt: Date.now(),
  };
}

function addLog(state: GameState, message: string, playerId?: string): void {
  const entry: LogEntry = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    turn: state.turnNumber,
    message,
    playerId,
  };
  state.logs = [entry, ...state.logs].slice(0, 60);
}

export function getPublicVictoryPoints(state: GameState, playerId: string): number {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return 0;
  let vp = player.settlementsBuilt + player.citiesBuilt * 2;
  if (state.longestRoadPlayerId === playerId) vp += 2;
  if (state.largestArmyPlayerId === playerId) vp += 2;
  return vp;
}

export function getTotalVictoryPoints(state: GameState, playerId: string): number {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return 0;
  const vpCards = player.devCards.filter((c) => c.type === 'victory_point').length;
  return getPublicVictoryPoints(state, playerId) + vpCards;
}

export function getBestTradeRate(
  state: GameState,
  playerId: string,
  resource: ResourceType
): number {
  let rate = 4;
  for (const v of Object.values(state.vertices)) {
    if (v.building?.playerId === playerId && v.harbor) {
      if (v.harbor === resource) return 2;
      if (v.harbor === 'generic') rate = Math.min(rate, 3);
    }
  }
  return rate;
}

export function canPlaceSettlement(
  state: GameState,
  playerId: string,
  vertexId: string,
  isSetup: boolean
): boolean {
  const player = state.players.find((p) => p.id === playerId);
  const vertex = state.vertices[vertexId];
  if (!player || !vertex) return false;
  if (vertex.building !== null) return false;
  if (player.settlementsBuilt >= PIECE_LIMITS.settlement) return false;

  // Distance rule: no adjacent vertex may have a settlement or city
  for (const adjId of vertex.adjacentVertexIds) {
    if (state.vertices[adjId]?.building !== null) return false;
  }

  if (isSetup) return true;

  // Must connect to player's road
  const connectsToOwnRoad = vertex.adjacentEdgeIds.some(
    (eid) => state.edges[eid]?.roadPlayerId === playerId
  );
  if (!connectsToOwnRoad) return false;

  return hasResources(player.resources, BUILDING_COSTS.settlement);
}

export function canPlaceRoad(
  state: GameState,
  playerId: string,
  edgeId: string,
  isSetup: boolean,
  setupVertexId: string | null,
  freeRoad: boolean = false
): boolean {
  const player = state.players.find((p) => p.id === playerId);
  const edge = state.edges[edgeId];
  if (!player || !edge) return false;
  if (edge.roadPlayerId !== null) return false;
  if (player.roadsBuilt >= PIECE_LIMITS.road) return false;

  if (isSetup) {
    return setupVertexId !== null && edge.vertexIds.includes(setupVertexId);
  }

  if (!freeRoad && !hasResources(player.resources, BUILDING_COSTS.road)) {
    return false;
  }

  // Must connect to own settlement/city OR own road through an unblocked vertex
  return edge.vertexIds.some((vid) => {
    const v = state.vertices[vid];
    if (!v) return false;
    if (v.building?.playerId === playerId) return true;
    // Blocked by opponent settlement/city
    if (v.building !== null && v.building.playerId !== playerId) return false;
    return v.adjacentEdgeIds.some(
      (otherEid) => otherEid !== edgeId && state.edges[otherEid]?.roadPlayerId === playerId
    );
  });
}

export function canUpgradeCity(state: GameState, playerId: string, vertexId: string): boolean {
  const player = state.players.find((p) => p.id === playerId);
  const vertex = state.vertices[vertexId];
  if (!player || !vertex) return false;
  if (!vertex.building || vertex.building.playerId !== playerId) return false;
  if (vertex.building.type !== 'settlement') return false;
  if (player.citiesBuilt >= PIECE_LIMITS.city) return false;
  return hasResources(player.resources, BUILDING_COSTS.city);
}

export function computeLongestRoadForPlayer(state: GameState, playerId: string): number {
  const playerEdges = Object.values(state.edges).filter((e) => e.roadPlayerId === playerId);
  if (playerEdges.length === 0) return 0;

  const adjByVertex = new Map<string, Array<{ edgeId: string; toVertexId: string }>>();
  for (const edge of playerEdges) {
    const [v1, v2] = edge.vertexIds;
    if (!adjByVertex.has(v1)) adjByVertex.set(v1, []);
    if (!adjByVertex.has(v2)) adjByVertex.set(v2, []);
    adjByVertex.get(v1)!.push({ edgeId: edge.id, toVertexId: v2 });
    adjByVertex.get(v2)!.push({ edgeId: edge.id, toVertexId: v1 });
  }

  let best = 0;

  function dfs(vertexId: string, usedEdges: Set<string>, length: number, isStart: boolean): void {
    if (length > best) best = length;

    const v = state.vertices[vertexId];
    // Opponent settlement/city blocks passing through (can terminate there, cannot continue from there unless starting)
    if (!isStart && v?.building && v.building.playerId !== playerId) {
      return;
    }

    const neighbors = adjByVertex.get(vertexId) || [];
    for (const next of neighbors) {
      if (usedEdges.has(next.edgeId)) continue;
      usedEdges.add(next.edgeId);
      dfs(next.toVertexId, usedEdges, length + 1, false);
      usedEdges.delete(next.edgeId);
    }
  }

  for (const startVertex of adjByVertex.keys()) {
    dfs(startVertex, new Set<string>(), 0, true);
  }

  return best;
}

function updateLongestRoadHolder(state: GameState): void {
  for (const p of state.players) {
    p.longestRoadLength = computeLongestRoadForPlayer(state, p.id);
  }

  const currentHolder = state.longestRoadPlayerId
    ? state.players.find((p) => p.id === state.longestRoadPlayerId) || null
    : null;

  // If current holder dropped below 5 (unlikely unless future variant), clear
  let leader = currentHolder && currentHolder.longestRoadLength >= 5 ? currentHolder : null;

  let maxLen = leader ? leader.longestRoadLength : 4;
  let tiedPlayers: PlayerState[] = [];

  for (const p of state.players) {
    if (p.longestRoadLength >= 5) {
      if (p.longestRoadLength > maxLen) {
        maxLen = p.longestRoadLength;
        tiedPlayers = [p];
      } else if (p.longestRoadLength === maxLen) {
        tiedPlayers.push(p);
      }
    }
  }

  if (tiedPlayers.length === 1 && tiedPlayers[0].id !== state.longestRoadPlayerId) {
    state.longestRoadPlayerId = tiedPlayers[0].id;
    addLog(
      state,
      `${tiedPlayers[0].name} claimed Longest Road (${tiedPlayers[0].longestRoadLength} roads).`,
      tiedPlayers[0].id
    );
  } else if (leader && tiedPlayers.some((p) => p.id === leader!.id)) {
    // Current holder retains on tie
    state.longestRoadPlayerId = leader.id;
  } else if (!leader && tiedPlayers.length > 1) {
    // No one had it and multiple tied at same >= 5 simultaneously (impossible on single road placement, keep null)
    state.longestRoadPlayerId = null;
  }
}

function updateLargestArmyHolder(state: GameState): void {
  const currentHolder = state.largestArmyPlayerId
    ? state.players.find((p) => p.id === state.largestArmyPlayerId) || null
    : null;
  const currentCount = currentHolder ? currentHolder.knightsPlayed : 2;

  for (const p of state.players) {
    if (p.knightsPlayed >= 3 && p.knightsPlayed > currentCount) {
      if (state.largestArmyPlayerId !== p.id) {
        state.largestArmyPlayerId = p.id;
        addLog(state, `${p.name} claimed Largest Army (${p.knightsPlayed} knights).`, p.id);
      }
      return;
    }
  }
}

function checkWinner(state: GameState): void {
  if (state.phase !== 'PLAYING') return;
  const activePlayer = state.players[state.currentPlayerIndex];
  if (!activePlayer) return;
  const totalVp = getTotalVictoryPoints(state, activePlayer.id);
  if (totalVp >= 10) {
    state.phase = 'GAME_OVER';
    state.winnerId = activePlayer.id;
    state.activeTradeOffer = null;
    addLog(
      state,
      `${activePlayer.name} reached ${totalVp} Victory Points and won Settlers of Newfoundland!`,
      activePlayer.id
    );
  }
}

function deductResources(
  hand: ResourceHand,
  bank: ResourceHand,
  cost: ResourceHand
): void {
  for (const r of RESOURCE_TYPES) {
    hand[r] -= cost[r];
    bank[r] += cost[r];
  }
}

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

export function applyGameAction(
  prevState: GameState,
  playerId: string,
  action: GameAction
): { ok: true; state: GameState } | { ok: false; error: string } {
  const state = cloneState(prevState);

  if (state.phase === 'GAME_OVER') {
    return { ok: false, error: 'The game has already ended.' };
  }

  const activePlayer = state.players[state.currentPlayerIndex];
  const actor = state.players.find((p) => p.id === playerId);
  if (!actor || !activePlayer) {
    return { ok: false, error: 'Player not found in game.' };
  }

  // Actions allowed by non-active players: DISCARD_RESOURCES during DISCARD, RESPOND_TRADE during MAIN_ACTION
  if (action.type === 'DISCARD_RESOURCES') {
    if (state.subPhase !== 'DISCARD') {
      return { ok: false, error: 'No discard is currently pending.' };
    }
    const needed = state.pendingDiscards[playerId] || 0;
    if (needed <= 0) {
      return { ok: false, error: 'You do not need to discard cards.' };
    }
    const givenTotal = totalResources(action.resources);
    if (givenTotal !== needed) {
      return { ok: false, error: `Please select exactly ${needed} cards to discard.` };
    }
    if (!hasResources(actor.resources, action.resources)) {
      return { ok: false, error: 'You do not own all selected cards.' };
    }
    deductResources(actor.resources, state.bank, action.resources);
    delete state.pendingDiscards[playerId];
    addLog(state, `${actor.name} discarded ${needed} cards.`, playerId);

    if (Object.keys(state.pendingDiscards).length === 0) {
      state.subPhase = 'MOVE_ROBBER';
      addLog(
        state,
        `All discards complete. ${activePlayer.name} must move the Robber.`,
        activePlayer.id
      );
    }
    state.updatedAt = Date.now();
    return { ok: true, state };
  }

  if (action.type === 'RESPOND_TRADE') {
    const offer = state.activeTradeOffer;
    if (!offer || state.subPhase !== 'MAIN_ACTION') {
      return { ok: false, error: 'No active trade offer.' };
    }
    if (offer.fromPlayerId === playerId) {
      return { ok: false, error: 'You cannot respond to your own trade offer.' };
    }
    if (offer.declinedBy.includes(playerId)) {
      return { ok: false, error: 'You already declined this offer.' };
    }
    if (!action.accept) {
      offer.declinedBy.push(playerId);
      addLog(state, `${actor.name} declined ${activePlayer.name}'s trade offer.`, playerId);
      const otherPlayers = state.players.filter((p) => p.id !== offer.fromPlayerId);
      if (otherPlayers.every((p) => offer.declinedBy.includes(p.id))) {
        state.activeTradeOffer = null;
      }
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    // Accept trade
    const proposer = state.players.find((p) => p.id === offer.fromPlayerId);
    if (!proposer) return { ok: false, error: 'Offering player missing.' };
    if (!hasResources(proposer.resources, offer.give)) {
      state.activeTradeOffer = null;
      return { ok: false, error: `${proposer.name} no longer has the offered resources.` };
    }
    if (!hasResources(actor.resources, offer.want)) {
      return { ok: false, error: 'You do not have the requested resources.' };
    }

    for (const r of RESOURCE_TYPES) {
      proposer.resources[r] -= offer.give[r];
      actor.resources[r] += offer.give[r];
      actor.resources[r] -= offer.want[r];
      proposer.resources[r] += offer.want[r];
    }

    state.activeTradeOffer = null;
    addLog(state, `${actor.name} accepted ${proposer.name}'s trade.`, actor.id);
    state.updatedAt = Date.now();
    return { ok: true, state };
  }

  // All remaining actions require being the active turn player
  if (activePlayer.id !== playerId) {
    return { ok: false, error: `It is ${activePlayer.name}'s turn.` };
  }

  switch (action.type) {
    case 'PLACE_SETTLEMENT': {
      const isSetup = state.phase === 'SETUP';
      if (isSetup && state.subPhase !== 'SETUP_SETTLEMENT') {
        return { ok: false, error: 'Place a road before continuing setup.' };
      }
      if (!isSetup && state.subPhase !== 'MAIN_ACTION') {
        return { ok: false, error: 'You can only build during your main turn phase.' };
      }
      if (!canPlaceSettlement(state, playerId, action.vertexId, isSetup)) {
        const targetVertex = state.vertices[action.vertexId];
        const adjacentToBuilding =
          targetVertex?.building === null &&
          targetVertex.adjacentVertexIds.some(
            (adjId) => state.vertices[adjId]?.building !== null
          );
        return {
          ok: false,
          error: adjacentToBuilding
            ? 'A settlement cannot be placed adjacent to an existing settlement or city.'
            : 'Invalid settlement location or insufficient resources.',
        };
      }

      const vertex = state.vertices[action.vertexId];
      vertex.building = { playerId, type: 'settlement' };
      actor.settlementsBuilt += 1;

      if (!isSetup) {
        deductResources(actor.resources, state.bank, BUILDING_COSTS.settlement);
        updateLongestRoadHolder(state); // Settlement can split an opponent's road
        addLog(state, `${actor.name} built a settlement.`, playerId);
        checkWinner(state);
      } else {
        state.lastSetupVertexId = action.vertexId;
        state.subPhase = 'SETUP_ROAD';

        // 2nd settlement grants starting resources from adjacent non-desert hexes
        if (state.setupStepIndex >= state.players.length) {
          const gained: string[] = [];
          for (const hexId of vertex.adjacentHexIds) {
            const hex = state.hexes.find((h) => h.id === hexId);
            if (!hex) continue;
            const res = TERRAIN_TO_RESOURCE[hex.terrain];
            if (res && state.bank[res] > 0) {
              actor.resources[res] += 1;
              state.bank[res] -= 1;
              gained.push(RESOURCE_LABELS[res]);
            }
          }
          addLog(
            state,
            `${actor.name} placed their 2nd settlement${gained.length ? ` and collected ${gained.join(', ')}` : ''}.`,
            playerId
          );
        } else {
          addLog(state, `${actor.name} placed their 1st settlement.`, playerId);
        }
      }

      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'PLACE_ROAD': {
      if (state.phase === 'SETUP') {
        if (state.subPhase !== 'SETUP_ROAD') {
          return { ok: false, error: 'Place a settlement first.' };
        }
        if (!canPlaceRoad(state, playerId, action.edgeId, true, state.lastSetupVertexId, true)) {
          return { ok: false, error: 'Setup road must connect to your just-placed settlement.' };
        }
        state.edges[action.edgeId].roadPlayerId = playerId;
        actor.roadsBuilt += 1;
        state.lastSetupVertexId = null;
        state.setupStepIndex += 1;

        if (state.setupStepIndex >= state.setupOrder.length) {
          state.phase = 'PLAYING';
          state.subPhase = 'ROLL_DICE';
          state.currentPlayerIndex = 0;
          addLog(
            state,
            `Initial settlements complete! ${state.players[0].name} rolls to begin Turn 1.`,
            state.players[0].id
          );
        } else {
          state.currentPlayerIndex = state.setupOrder[state.setupStepIndex];
          state.subPhase = 'SETUP_SETTLEMENT';
          const nextP = state.players[state.currentPlayerIndex];
          addLog(state, `${actor.name} placed a road. ${nextP.name} places next.`, playerId);
        }
        state.updatedAt = Date.now();
        return { ok: true, state };
      }

      if (state.subPhase === 'ROAD_BUILDING') {
        if (!canPlaceRoad(state, playerId, action.edgeId, false, null, true)) {
          return { ok: false, error: 'Invalid road placement.' };
        }
        state.edges[action.edgeId].roadPlayerId = playerId;
        actor.roadsBuilt += 1;
        state.roadBuildingRemaining -= 1;
        updateLongestRoadHolder(state);
        addLog(state, `${actor.name} placed a free road.`, playerId);

        if (state.roadBuildingRemaining <= 0 || actor.roadsBuilt >= PIECE_LIMITS.road) {
          state.roadBuildingRemaining = 0;
          state.subPhase = state.dice ? 'MAIN_ACTION' : 'ROLL_DICE';
        }
        checkWinner(state);
        state.updatedAt = Date.now();
        return { ok: true, state };
      }

      if (state.subPhase !== 'MAIN_ACTION') {
        return { ok: false, error: 'You can only build roads during your main turn phase.' };
      }
      if (!canPlaceRoad(state, playerId, action.edgeId, false, null, false)) {
        return { ok: false, error: 'Invalid road location or insufficient resources.' };
      }
      state.edges[action.edgeId].roadPlayerId = playerId;
      actor.roadsBuilt += 1;
      deductResources(actor.resources, state.bank, BUILDING_COSTS.road);
      updateLongestRoadHolder(state);
      addLog(state, `${actor.name} built a road.`, playerId);
      checkWinner(state);
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'UPGRADE_CITY': {
      if (state.phase !== 'PLAYING' || state.subPhase !== 'MAIN_ACTION') {
        return { ok: false, error: 'Cities can only be upgraded during your main action phase.' };
      }
      if (!canUpgradeCity(state, playerId, action.vertexId)) {
        return { ok: false, error: 'Select one of your settlements and ensure you have 2 Grain + 3 Ore.' };
      }
      state.vertices[action.vertexId].building = { playerId, type: 'city' };
      actor.settlementsBuilt -= 1;
      actor.citiesBuilt += 1;
      deductResources(actor.resources, state.bank, BUILDING_COSTS.city);
      addLog(state, `${actor.name} upgraded a settlement to a city.`, playerId);
      checkWinner(state);
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'ROLL_DICE': {
      if (state.phase !== 'PLAYING' || state.subPhase !== 'ROLL_DICE') {
        return { ok: false, error: 'Dice can only be rolled at the start of your turn.' };
      }
      const d1 = Math.floor(Math.random() * 6) + 1;
      const d2 = Math.floor(Math.random() * 6) + 1;
      const sum = d1 + d2;
      state.dice = [d1, d2];

      if (sum === 7) {
        const discards: Record<string, number> = {};
        for (const p of state.players) {
          const count = totalResources(p.resources);
          if (count > 7) {
            discards[p.id] = Math.floor(count / 2);
          }
        }
        if (Object.keys(discards).length > 0) {
          state.pendingDiscards = discards;
          state.subPhase = 'DISCARD';
          const names = state.players
            .filter((p) => discards[p.id])
            .map((p) => `${p.name} (${discards[p.id]})`)
            .join(', ');
          addLog(state, `${actor.name} rolled a 7! Discard required: ${names}.`, playerId);
        } else {
          state.subPhase = 'MOVE_ROBBER';
          addLog(state, `${actor.name} rolled a 7! Move the Robber.`, playerId);
        }
        state.updatedAt = Date.now();
        return { ok: true, state };
      }

      // Distribute resources for matching hexes without the Robber
      const demandByResource: Record<ResourceType, Record<string, number>> = {
        lumber: {},
        brick: {},
        wool: {},
        grain: {},
        ore: {},
      };

      for (const hex of state.hexes) {
        if (hex.numberToken !== sum || hex.hasRobber) continue;
        const res = TERRAIN_TO_RESOURCE[hex.terrain];
        if (!res) continue;

        for (const v of Object.values(state.vertices)) {
          if (!v.building || !v.adjacentHexIds.includes(hex.id)) continue;
          const amount = v.building.type === 'city' ? 2 : 1;
          demandByResource[res][v.building.playerId] =
            (demandByResource[res][v.building.playerId] || 0) + amount;
        }
      }

      const payouts: string[] = [];
      for (const res of RESOURCE_TYPES) {
        const playerDemands = demandByResource[res];
        if (Object.keys(playerDemands).length === 0) continue;

        // Pay every settlement/city on the producing tiles, not just the first
        // claimant. When the bank cannot cover the full demand, hand out one
        // card per claimant at a time (in turn order) until the bank runs dry
        // so multiple settlements on the same tile are all paid as far as the
        // bank allows instead of nobody being paid.
        const remaining: Record<string, number> = { ...playerDemands };
        const claimantIds = state.players
          .map((pl) => pl.id)
          .filter((pid) => (remaining[pid] ?? 0) > 0);
        const given: Record<string, number> = {};

        let distributedAny = true;
        while (distributedAny && state.bank[res] > 0) {
          distributedAny = false;
          for (const pid of claimantIds) {
            if ((remaining[pid] ?? 0) <= 0) continue;
            if (state.bank[res] <= 0) break;
            remaining[pid] -= 1;
            given[pid] = (given[pid] ?? 0) + 1;
            state.bank[res] -= 1;
            distributedAny = true;
          }
        }

        for (const pid of claimantIds) {
          const p = state.players.find((pl) => pl.id === pid);
          if (!p) continue;
          const amount = given[pid] ?? 0;
          if (amount > 0) {
            p.resources[res] += amount;
            payouts.push(`${p.name} +${amount} ${RESOURCE_LABELS[res]}`);
          }
        }

        const unpaid = claimantIds.filter((pid) => (remaining[pid] ?? 0) > 0);
        if (unpaid.length > 0) {
          const names = unpaid
            .map((pid) => state.players.find((pl) => pl.id === pid)?.name)
            .filter((name): name is string => Boolean(name))
            .join(', ');
          addLog(state, `Bank short on ${RESOURCE_LABELS[res]} — ${names} did not receive full production.`);
        }
      }

      state.subPhase = 'MAIN_ACTION';
      addLog(
        state,
        `${actor.name} rolled ${sum} (${d1}+${d2})${payouts.length ? `: ${payouts.join(', ')}.` : ' — no resources produced.'}`,
        playerId
      );
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'MOVE_ROBBER': {
      if (state.subPhase !== 'MOVE_ROBBER') {
        return { ok: false, error: 'You cannot move the Robber right now.' };
      }
      const targetHex = state.hexes.find((h) => h.id === action.hexId);
      if (!targetHex) {
        return { ok: false, error: 'Invalid hex selected.' };
      }
      if (targetHex.hasRobber) {
        return { ok: false, error: 'You must move the Robber to a different hex.' };
      }
      if (targetHex.terrain === 'water' || targetHex.terrain === 'desert') {
        return { ok: false, error: 'The Robber can only block a land hex.' };
      }

      for (const h of state.hexes) {
        h.hasRobber = h.id === targetHex.id;
      }

      const candidateSet = new Set<string>();
      for (const v of Object.values(state.vertices)) {
        if (
          v.building &&
          v.building.playerId !== playerId &&
          v.adjacentHexIds.includes(targetHex.id)
        ) {
          const opp = state.players.find((p) => p.id === v.building!.playerId);
          if (opp && totalResources(opp.resources) > 0) {
            candidateSet.add(opp.id);
          }
        }
      }

      const candidates = Array.from(candidateSet);
      if (candidates.length === 1) {
        // Steal automatically from the single eligible player
        const victim = state.players.find((p) => p.id === candidates[0])!;
        const pool: ResourceType[] = [];
        for (const r of RESOURCE_TYPES) {
          for (let i = 0; i < victim.resources[r]; i++) pool.push(r);
        }
        const stolen = pool[Math.floor(Math.random() * pool.length)];
        victim.resources[stolen] -= 1;
        actor.resources[stolen] += 1;
        state.stealCandidates = [];
        state.subPhase = state.dice ? 'MAIN_ACTION' : 'ROLL_DICE';
        addLog(
          state,
          `${actor.name} moved the Robber to ${targetHex.regionName} and stole 1 card from ${victim.name}.`,
          playerId
        );
      } else if (candidates.length > 1) {
        state.stealCandidates = candidates;
        state.subPhase = 'STEAL';
        addLog(
          state,
          `${actor.name} moved the Robber to ${targetHex.regionName}. Choose a player to steal from.`,
          playerId
        );
      } else {
        state.stealCandidates = [];
        state.subPhase = state.dice ? 'MAIN_ACTION' : 'ROLL_DICE';
        addLog(state, `${actor.name} moved the Robber to ${targetHex.regionName}.`, playerId);
      }

      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'STEAL_RESOURCE': {
      if (state.subPhase !== 'STEAL') {
        return { ok: false, error: 'No steal action is pending.' };
      }
      if (!state.stealCandidates.includes(action.targetPlayerId)) {
        return { ok: false, error: 'Invalid player selected to steal from.' };
      }
      const victim = state.players.find((p) => p.id === action.targetPlayerId)!;
      const pool: ResourceType[] = [];
      for (const r of RESOURCE_TYPES) {
        for (let i = 0; i < victim.resources[r]; i++) pool.push(r);
      }
      if (pool.length > 0) {
        const stolen = pool[Math.floor(Math.random() * pool.length)];
        victim.resources[stolen] -= 1;
        actor.resources[stolen] += 1;
      }
      state.stealCandidates = [];
      state.subPhase = state.dice ? 'MAIN_ACTION' : 'ROLL_DICE';
      addLog(state, `${actor.name} stole 1 resource card from ${victim.name}.`, playerId);
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'BUY_DEV_CARD': {
      if (state.phase !== 'PLAYING' || state.subPhase !== 'MAIN_ACTION') {
        return { ok: false, error: 'You can only buy Development Cards during your main phase.' };
      }
      if (state.devCardDeck.length === 0) {
        return { ok: false, error: 'No Development Cards remain in the deck.' };
      }
      if (!hasResources(actor.resources, BUILDING_COSTS.devCard)) {
        return { ok: false, error: 'Requires 1 Wool, 1 Grain, and 1 Ore.' };
      }

      deductResources(actor.resources, state.bank, BUILDING_COSTS.devCard);
      const cardType = state.devCardDeck.pop()!;
      actor.devCards.push({
        id: `dev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: cardType,
        boughtOnTurn: state.turnNumber,
        played: false,
      });

      addLog(state, `${actor.name} bought a Development Card.`, playerId);
      checkWinner(state);
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'PLAY_KNIGHT': {
      if (state.phase !== 'PLAYING') {
        return { ok: false, error: 'Game is not in active play.' };
      }
      if (state.subPhase !== 'ROLL_DICE' && state.subPhase !== 'MAIN_ACTION') {
        return { ok: false, error: 'Finish the current step before playing a Knight.' };
      }
      if (state.playedDevCardThisTurn) {
        return { ok: false, error: 'You can only play one Development Card per turn.' };
      }
      const card = actor.devCards.find(
        (c) => c.type === 'knight' && !c.played && c.boughtOnTurn < state.turnNumber
      );
      if (!card) {
        return { ok: false, error: 'No playable Knight card (cards bought this turn must wait).' };
      }

      card.played = true;
      actor.knightsPlayed += 1;
      state.playedDevCardThisTurn = true;
      state.subPhase = 'MOVE_ROBBER';
      addLog(state, `${actor.name} played a Knight and must move the Robber.`, playerId);
      updateLargestArmyHolder(state);
      checkWinner(state);
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'PLAY_ROAD_BUILDING': {
      if (state.phase !== 'PLAYING' || state.subPhase !== 'MAIN_ACTION') {
        return { ok: false, error: 'Roll the dice first or finish pending steps.' };
      }
      if (state.playedDevCardThisTurn) {
        return { ok: false, error: 'You can only play one Development Card per turn.' };
      }
      const card = actor.devCards.find(
        (c) => c.type === 'road_building' && !c.played && c.boughtOnTurn < state.turnNumber
      );
      if (!card) {
        return { ok: false, error: 'No playable Road Building card available.' };
      }
      const remainingPieces = PIECE_LIMITS.road - actor.roadsBuilt;
      if (remainingPieces <= 0) {
        return { ok: false, error: 'You have already built all 15 roads.' };
      }

      card.played = true;
      state.playedDevCardThisTurn = true;
      state.roadBuildingRemaining = Math.min(2, remainingPieces);
      state.subPhase = 'ROAD_BUILDING';
      addLog(state, `${actor.name} played Road Building (place up to 2 roads).`, playerId);
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'PLAY_YEAR_OF_PLENTY': {
      if (state.phase !== 'PLAYING' || state.subPhase !== 'MAIN_ACTION') {
        return { ok: false, error: 'Roll the dice first before playing Year of Plenty.' };
      }
      if (state.playedDevCardThisTurn) {
        return { ok: false, error: 'You can only play one Development Card per turn.' };
      }
      const card = actor.devCards.find(
        (c) => c.type === 'year_of_plenty' && !c.played && c.boughtOnTurn < state.turnNumber
      );
      if (!card) {
        return { ok: false, error: 'No playable Year of Plenty card available.' };
      }
      if (action.resourceA === action.resourceB) {
        if (state.bank[action.resourceA] < 2) {
          return { ok: false, error: `Bank only has ${state.bank[action.resourceA]} ${RESOURCE_LABELS[action.resourceA]}.` };
        }
      } else {
        if (state.bank[action.resourceA] < 1 || state.bank[action.resourceB] < 1) {
          return { ok: false, error: 'Selected resource is out of stock in the bank.' };
        }
      }

      card.played = true;
      state.playedDevCardThisTurn = true;
      state.bank[action.resourceA] -= 1;
      actor.resources[action.resourceA] += 1;
      state.bank[action.resourceB] -= 1;
      actor.resources[action.resourceB] += 1;

      addLog(
        state,
        `${actor.name} played Year of Plenty for ${RESOURCE_LABELS[action.resourceA]} & ${RESOURCE_LABELS[action.resourceB]}.`,
        playerId
      );
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'PLAY_MONOPOLY': {
      if (state.phase !== 'PLAYING' || state.subPhase !== 'MAIN_ACTION') {
        return { ok: false, error: 'Roll the dice first before playing Monopoly.' };
      }
      if (state.playedDevCardThisTurn) {
        return { ok: false, error: 'You can only play one Development Card per turn.' };
      }
      const card = actor.devCards.find(
        (c) => c.type === 'monopoly' && !c.played && c.boughtOnTurn < state.turnNumber
      );
      if (!card) {
        return { ok: false, error: 'No playable Monopoly card available.' };
      }

      card.played = true;
      state.playedDevCardThisTurn = true;
      let totalTaken = 0;
      for (const opp of state.players) {
        if (opp.id === playerId) continue;
        const amt = opp.resources[action.resource];
        if (amt > 0) {
          opp.resources[action.resource] = 0;
          actor.resources[action.resource] += amt;
          totalTaken += amt;
        }
      }

      addLog(
        state,
        `${actor.name} played Monopoly on ${RESOURCE_LABELS[action.resource]} and collected ${totalTaken} cards.`,
        playerId
      );
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'BANK_TRADE': {
      if (state.phase !== 'PLAYING' || state.subPhase !== 'MAIN_ACTION') {
        return { ok: false, error: 'Trades are only allowed during your main action phase.' };
      }
      if (action.give === action.want) {
        return { ok: false, error: 'Choose two different resources to trade.' };
      }
      const rate = getBestTradeRate(state, playerId, action.give);
      const count = Math.max(1, Math.floor(action.amount));
      const cost = rate * count;

      if (actor.resources[action.give] < cost) {
        return { ok: false, error: `Requires ${cost} ${RESOURCE_LABELS[action.give]}.` };
      }
      if (state.bank[action.want] < count) {
        return { ok: false, error: `Bank does not have enough ${RESOURCE_LABELS[action.want]}.` };
      }

      actor.resources[action.give] -= cost;
      state.bank[action.give] += cost;
      state.bank[action.want] -= count;
      actor.resources[action.want] += count;

      addLog(
        state,
        `${actor.name} traded ${cost} ${RESOURCE_LABELS[action.give]} for ${count} ${RESOURCE_LABELS[action.want]} (${rate}:1).`,
        playerId
      );
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'PROPOSE_TRADE': {
      if (state.phase !== 'PLAYING' || state.subPhase !== 'MAIN_ACTION') {
        return { ok: false, error: 'Player trades are only allowed during your main phase.' };
      }
      if (totalResources(action.give) === 0 || totalResources(action.want) === 0) {
        return { ok: false, error: 'Select at least 1 resource to give and 1 resource to request.' };
      }
      if (!hasResources(actor.resources, action.give)) {
        return { ok: false, error: 'You do not have the resources you are offering.' };
      }
      state.activeTradeOffer = {
        id: `trade_${Date.now()}`,
        fromPlayerId: playerId,
        give: { ...action.give },
        want: { ...action.want },
        declinedBy: [],
      };
      addLog(state, `${actor.name} proposed a trade.`, playerId);
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    case 'CANCEL_TRADE': {
      if (state.activeTradeOffer && state.activeTradeOffer.fromPlayerId === playerId) {
        state.activeTradeOffer = null;
        state.updatedAt = Date.now();
      }
      return { ok: true, state };
    }

    case 'END_TURN': {
      if (state.phase !== 'PLAYING' || state.subPhase !== 'MAIN_ACTION') {
        return { ok: false, error: 'Finish rolling or resolving current actions before ending your turn.' };
      }
      state.activeTradeOffer = null;
      state.playedDevCardThisTurn = false;
      state.dice = null;
      state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
      if (state.currentPlayerIndex === 0) {
        state.turnNumber += 1;
      }
      state.subPhase = 'ROLL_DICE';
      const nextP = state.players[state.currentPlayerIndex];
      addLog(state, `Turn ${state.turnNumber}: ${nextP.name}'s turn.`, nextP.id);
      state.updatedAt = Date.now();
      return { ok: true, state };
    }

    default:
      return { ok: false, error: 'Unknown action.' };
  }
}

export function sanitizeStateForPlayer(state: GameState, viewerId: string | null): GameState {
  if (state.phase === 'GAME_OVER') {
    return state;
  }
  const cloned = cloneState(state);
  cloned.devCardDeckCount = cloned.devCardDeck.length;
  cloned.devCardDeck = [];

  cloned.players = cloned.players.map((p) => {
    if (p.id === viewerId) {
      return p;
    }
    const cardTotal = totalResources(p.resources);
    const hiddenUnplayedDev = p.devCards.filter((c) => !c.played).length;
    return {
      ...p,
      resources: emptyHand(),
      hiddenResourceCount: cardTotal,
      devCards: p.devCards.filter((c) => c.played),
      hiddenDevCardCount: hiddenUnplayedDev,
    };
  });

  return cloned;
}
