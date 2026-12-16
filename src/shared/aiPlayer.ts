import {
  BUILDING_COSTS,
  PIECE_LIMITS,
  RESOURCE_TYPES,
  TERRAIN_TO_RESOURCE,
  canPlaceRoad,
  canPlaceSettlement,
  canUpgradeCity,
  emptyHand,
  getBestTradeRate,
  hasResources,
  totalResources,
} from './catanRules.ts';
import type {
  DevCardType,
  Edge,
  GameAction,
  GameState,
  HexTile,
  PlayerColor,
  PlayerState,
  ResourceHand,
  ResourceType,
  TradeOffer,
  Vertex,
} from './types.ts';

export const PLAYER_COLORS: PlayerColor[] = ['crimson', 'cobalt', 'gold', 'emerald'];

/** Classic Newfoundland family names (mostly Irish/English settler surnames). */
export const NEWFIE_FAMILY_NAMES = [
  'Power',
  'Penney',
  'Pynn',
  'Bishop',
  'Breen',
  'Byrne',
  'Cahill',
  'Clancy',
  'Collins',
  'Conway',
  'Cullen',
  'Dawson',
  'Dicks',
  'Doyle',
  'Drover',
  'Earle',
  'Fagan',
  'Gosse',
  'Greene',
  'Hanlon',
  'Heffernan',
  'Hickey',
  'Hussey',
  'Kavanagh',
  'Kent',
  'King',
  'LeGrow',
  'Loder',
  'Martin',
  'McCarthy',
  'Murphy',
  'Nash',
  'Newhook',
  "O'Brien",
  "O'Driscoll",
  "O'Reilly",
  'Parsons',
  'Pearce',
  'Pelley',
  'Peyton',
  'Pike',
  'Pinsent',
  'Reardon',
  'Rendell',
  'Rideout',
  'Rose',
  'Rowe',
  'Ryan',
  'Shea',
  'Snow',
  'Strowbridge',
  'Sullivan',
  'Taylor',
  'Thistle',
  'Tilley',
  'Tucker',
  'Walsh',
  'Warren',
  'Wells',
  'Whelan',
  'Whiteway',
  'Windsor',
  'Wiseman',
  'Yetman',
] as const;

/** Traditional Newfoundland given names to pair with the family names. */
export const NEWFIE_GIVEN_NAMES = [
  'Agnes',
  'Bert',
  'Bride',
  'Cecil',
  'Ches',
  'Cliff',
  'Dot',
  'Edna',
  'Effie',
  'Gerald',
  'Gus',
  'Lloyd',
  'Mabel',
  'Madge',
  'Nellie',
  'Pius',
  'Roy',
  'Sadie',
  'Vera',
  'Wilf',
] as const;

export interface PlayerSetup {
  id: string;
  name: string;
  color: PlayerColor;
}

export function isAiPlayerId(playerId: string | null | undefined): boolean {
  return typeof playerId === 'string' && playerId.startsWith('ai_');
}

/** Pick a unique AI name built from classic Newfie given names and family names. */
export function generateAiName(
  existingNames: Iterable<string>,
  random: () => number = Math.random
): string {
  const used = new Set(Array.from(existingNames, (n) => n.trim().toLowerCase()));
  const surnames = [...NEWFIE_FAMILY_NAMES].sort(() => random() - 0.5);
  for (const surname of surnames) {
    const given = NEWFIE_GIVEN_NAMES[Math.floor(random() * NEWFIE_GIVEN_NAMES.length)];
    const candidate = `${given} ${surname}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
    for (const fallbackGiven of NEWFIE_GIVEN_NAMES) {
      const fallback = `${fallbackGiven} ${surname}`;
      if (!used.has(fallback.toLowerCase())) return fallback;
    }
  }
  let index = 1;
  while (used.has(`newfie ai ${index}`)) index += 1;
  return `Newfie AI ${index}`;
}

/**
 * Fill a game's empty player positions with basic-strategy AI players.
 * Existing players keep their ids, names and colors; AI seats take the remaining colors.
 */
export function fillEmptySeatsWithAi(
  players: PlayerSetup[],
  targetCount: number,
  random: () => number = Math.random
): PlayerSetup[] {
  const filled = players.map((p) => ({ ...p }));
  const usedNames = new Set(filled.map((p) => p.name.trim().toLowerCase()));
  const usedColors = new Set(filled.map((p) => p.color));

  while (filled.length < targetCount) {
    const seatIndex = filled.length;
    const color =
      PLAYER_COLORS.find((c) => !usedColors.has(c)) ||
      PLAYER_COLORS[seatIndex % PLAYER_COLORS.length];
    const name = generateAiName(usedNames, random);
    const usedIds = new Set(filled.map((p) => p.id));
    let id = `ai_${seatIndex}_${color}`;
    let suffix = 1;
    while (usedIds.has(id)) {
      id = `ai_${seatIndex}_${color}_${suffix}`;
      suffix += 1;
    }
    filled.push({ id, name, color });
    usedNames.add(name.toLowerCase());
    usedColors.add(color);
  }
  return filled;
}

// ---------------------------------------------------------------------------
// Basic Catan strategy
// ---------------------------------------------------------------------------

const PIP_VALUE: Record<number, number> = {
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  7: 0,
  8: 5,
  9: 4,
  10: 3,
  11: 2,
  12: 1,
};

const DISCARD_ORDER: ResourceType[] = ['lumber', 'brick', 'wool', 'grain', 'ore'];
const BUILD_ORDER: Array<'settlement' | 'city' | 'road' | 'devCard'> = [
  'settlement',
  'city',
  'road',
  'devCard',
];

export interface AiDecision {
  playerId: string;
  action: GameAction;
}

function getPlayer(state: GameState, playerId: string): PlayerState | undefined {
  return state.players.find((p) => p.id === playerId);
}

function getHexResource(hex: HexTile): ResourceType | null {
  return TERRAIN_TO_RESOURCE[hex.terrain];
}

function hexPips(hex: HexTile): number {
  if (hex.numberToken === null) return 0;
  return PIP_VALUE[hex.numberToken] ?? 0;
}

function vertexHasOpenSettlementSpot(state: GameState, vertexId: string): boolean {
  const v = state.vertices[vertexId];
  if (!v || v.building !== null) return false;
  return v.adjacentVertexIds.every((id) => state.vertices[id]?.building === null);
}

function aiOwnedResources(state: GameState, playerId: string): Set<ResourceType> {
  const produced = new Set<ResourceType>();
  for (const v of Object.values(state.vertices)) {
    if (v.building?.playerId !== playerId) continue;
    for (const hid of v.adjacentHexIds) {
      const res = getHexResource(state.hexes.find((h) => h.id === hid) as HexTile);
      if (res) produced.add(res);
    }
  }
  return produced;
}

function scoreVertex(
  state: GameState,
  vertex: Vertex,
  alreadyProduced?: Set<ResourceType>
): number {
  let score = 0;
  const seen = new Set<ResourceType>();
  for (const hid of vertex.adjacentHexIds) {
    const hex = state.hexes.find((h) => h.id === hid);
    if (!hex) continue;
    const res = getHexResource(hex);
    if (!res) continue;
    const pips = hexPips(hex);
    score += pips * (hex.hasRobber ? 0.35 : 1);
    if (!seen.has(res)) {
      seen.add(res);
      score += 1.5;
      if (alreadyProduced && !alreadyProduced.has(res)) score += 1.25;
    }
  }
  if (vertex.harbor) score += vertex.harbor === 'generic' ? 2 : 2.5;
  return score;
}

function chooseBestSettlementVertex(
  state: GameState,
  playerId: string,
  isSetup: boolean
): string | null {
  const produced = aiOwnedResources(state, playerId);
  let bestId: string | null = null;
  let bestScore = -Infinity;
  for (const vertexId of Object.keys(state.vertices).sort()) {
    if (!canPlaceSettlement(state, playerId, vertexId, isSetup)) continue;
    const score = scoreVertex(state, state.vertices[vertexId], produced);
    if (score > bestScore) {
      bestScore = score;
      bestId = vertexId;
    }
  }
  return bestId;
}

function chooseBestUpgradeVertex(state: GameState, playerId: string): string | null {
  let bestId: string | null = null;
  let bestScore = -Infinity;
  for (const vertexId of Object.keys(state.vertices).sort()) {
    if (!canUpgradeCity(state, playerId, vertexId)) continue;
    const score = scoreVertex(state, state.vertices[vertexId]);
    if (score > bestScore) {
      bestScore = score;
      bestId = vertexId;
    }
  }
  return bestId;
}

function roadTargetScore(state: GameState, playerId: string, edge: Edge, fromVertexId?: string | null): number {
  let score = -Infinity;
  for (const vertexId of edge.vertexIds) {
    if (fromVertexId && vertexId === fromVertexId) continue;
    const vertex = state.vertices[vertexId];
    if (!vertex) continue;
    let candidate = vertexHasOpenSettlementSpot(state, vertexId)
      ? scoreVertex(state, vertex)
      : 0;
    // Favour roads near open settlement spots one step further out.
    for (const adjId of vertex.adjacentVertexIds) {
      if (adjId === vertexId || !vertexHasOpenSettlementSpot(state, adjId)) continue;
      candidate += scoreVertex(state, state.vertices[adjId]) * 0.35;
    }
    if (vertex.building?.playerId === playerId) candidate += 2;
    if (vertex.building && vertex.building.playerId !== playerId) candidate -= 4;
    score = Math.max(score, candidate);
  }
  return score;
}

function chooseBestRoad(
  state: GameState,
  playerId: string,
  isSetup: boolean,
  freeRoad = false
): string | null {
  const fromVertexId = isSetup ? state.lastSetupVertexId : null;
  let bestId: string | null = null;
  let bestScore = -Infinity;
  for (const edgeId of Object.keys(state.edges).sort()) {
    if (!canPlaceRoad(state, playerId, edgeId, isSetup, fromVertexId, freeRoad)) continue;
    const score = roadTargetScore(state, playerId, state.edges[edgeId], fromVertexId);
    if (score > bestScore) {
      bestScore = score;
      bestId = edgeId;
    }
  }
  return bestId;
}

function chooseRobberHex(state: GameState, playerId: string): string | null {
  let bestId: string | null = null;
  let bestScore = -Infinity;
  for (const hex of state.hexes) {
    if (hex.hasRobber || hex.terrain === 'water' || hex.terrain === 'desert') continue;
    const pips = hexPips(hex);
    let score = pips * 0.25;
    for (const vertex of Object.values(state.vertices)) {
      if (!vertex.adjacentHexIds.includes(hex.id) || !vertex.building) continue;
      const weight = vertex.building.type === 'city' ? 2 : 1;
      if (vertex.building.playerId === playerId) score -= pips * weight;
      else score += pips * weight;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = hex.id;
    }
  }
  return bestId;
}

function chooseStealTarget(state: GameState): string | null {
  let bestId: string | null = null;
  let bestScore = -Infinity;
  for (const targetId of state.stealCandidates) {
    const target = getPlayer(state, targetId);
    if (!target) continue;
    const score = totalResources(target.resources) * 10 + target.settlementsBuilt + target.citiesBuilt;
    if (score > bestScore) {
      bestScore = score;
      bestId = targetId;
    }
  }
  return bestId;
}

function chooseDiscardHand(player: PlayerState, need: number): ResourceHand {
  const discard = emptyHand();
  const pool = [...DISCARD_ORDER].sort((a, b) => player.resources[b] - player.resources[a]);
  let remaining = Math.min(need, totalResources(player.resources));
  while (remaining > 0) {
    let picked: ResourceType | null = null;
    for (const res of pool) {
      if (player.resources[res] - discard[res] > 0) {
        picked = res;
        break;
      }
    }
    if (!picked) break;
    discard[picked] += 1;
    remaining -= 1;
  }
  return discard;
}

function hasPlayableDevCard(card: DevCardType, state: GameState, player: PlayerState): boolean {
  if (state.playedDevCardThisTurn) return false;
  return player.devCards.some(
    (c) => c.type === card && !c.played && c.boughtOnTurn < state.turnNumber
  );
}

function chooseTradeGoal(player: PlayerState): ResourceHand {
  if (player.citiesBuilt < PIECE_LIMITS.city && player.settlementsBuilt > 0) {
    return BUILDING_COSTS.city;
  }
  for (const kind of BUILD_ORDER) {
    if (kind === 'settlement' && player.settlementsBuilt < PIECE_LIMITS.settlement) {
      return BUILDING_COSTS.settlement;
    }
    if (kind === 'road' && player.roadsBuilt < PIECE_LIMITS.road) {
      return BUILDING_COSTS.road;
    }
    if (kind === 'devCard') return BUILDING_COSTS.devCard;
  }
  return BUILDING_COSTS.devCard;
}

function chooseBankTrade(state: GameState, player: PlayerState): AiDecision | null {
  const goal = chooseTradeGoal(player);
  const wants = RESOURCE_TYPES.filter((r) => player.resources[r] < goal[r])
    .sort((a, b) => goal[b] - player.resources[b] - (goal[a] - player.resources[a]));
  if (wants.length === 0) return null;

  for (const want of wants) {
    const giveCandidates = RESOURCE_TYPES.filter((r) => {
      if (r === want) return false;
      const rate = getBestTradeRate(state, player.id, r);
      return player.resources[r] >= rate && player.resources[r] > goal[r];
    }).sort((a, b) => player.resources[b] - player.resources[a]);
    const give = giveCandidates[0];
    if (!give) continue;
    const rate = getBestTradeRate(state, player.id, give);
    if (state.bank[want] <= 0) continue;
    return { playerId: player.id, action: { type: 'BANK_TRADE', give, want, amount: 1 } };
  }
  return null;
}

function chooseYearOfPlentyResources(
  state: GameState,
  player: PlayerState
): { resourceA: ResourceType; resourceB: ResourceType } | null {
  const bankResources = RESOURCE_TYPES.filter((r) => state.bank[r] > 0);
  if (bankResources.length === 0) return null;
  const goal = chooseTradeGoal(player);
  const needed = RESOURCE_TYPES.filter((r) => player.resources[r] < goal[r]).sort(
    (a, b) => goal[b] - player.resources[b] - (goal[a] - player.resources[a])
  );
  const first = needed[0] || bankResources[0];
  let second = needed.find((r) => r !== first && state.bank[r] > 0) || needed[1];
  if (!second || state.bank[second] <= 0) {
    second = bankResources.find((r) => r !== first) || first;
  }
  if (first === second && state.bank[first] < 2 && bankResources.length > 1) {
    second = bankResources.find((r) => r !== first) || first;
  }
  if (state.bank[first] <= 0 || state.bank[second] <= 0) return null;
  return { resourceA: first, resourceB: second };
}

function chooseMonopolyResource(state: GameState, playerId: string): ResourceType | null {
  let best: ResourceType | null = null;
  let bestCount = 0;
  for (const res of RESOURCE_TYPES) {
    let count = 0;
    for (const p of state.players) {
      if (p.id === playerId) continue;
      count += p.resources[res] ?? 0;
    }
    if (count > bestCount) {
      bestCount = count;
      best = res;
    }
  }
  return bestCount > 0 ? best : null;
}

function shouldAcceptOffer(player: PlayerState, offer: TradeOffer): boolean {
  if (!hasResources(player.resources, offer.want)) return false;
  const giveTotal = totalResources(offer.give);
  const wantTotal = totalResources(offer.want);
  if (giveTotal <= 0 || wantTotal <= 0) return false;
  const remaining = totalResources(player.resources) - wantTotal;
  if (remaining <= 0) return false;
  // Accept a reasonable offer or one that fills a resource gap.
  if (giveTotal >= wantTotal) return true;
  return RESOURCE_TYPES.some((r) => offer.give[r] > 0 && player.resources[r] === 0);
}

function chooseMainAction(state: GameState, player: PlayerState): GameAction {
  // 1. Upgrade the most productive settlement to a city.
  const cityVertex = chooseBestUpgradeVertex(state, player.id);
  if (cityVertex) return { type: 'UPGRADE_CITY', vertexId: cityVertex };

  // 2. Build the best available settlement.
  const settlementVertex = chooseBestSettlementVertex(state, player.id, false);
  if (settlementVertex) return { type: 'PLACE_SETTLEMENT', vertexId: settlementVertex };

  // 3. Use a playable Year of Plenty or Monopoly to improve the hand.
  const hasYopCard = hasPlayableDevCard('year_of_plenty', state, player);
  if (hasYopCard) {
    const picks = chooseYearOfPlentyResources(state, player);
    if (picks) {
      return {
        type: 'PLAY_YEAR_OF_PLENTY',
        resourceA: picks.resourceA,
        resourceB: picks.resourceB,
      };
    }
  }
  const hasMonopolyCard = hasPlayableDevCard('monopoly', state, player);
  if (hasMonopolyCard) {
    const res = chooseMonopolyResource(state, player.id);
    if (res) return { type: 'PLAY_MONOPOLY', resource: res };
  }

  // 4. Extend roads toward the best open settlement spots.
  const roadEdge = chooseBestRoad(state, player.id, false, false);
  if (roadEdge) return { type: 'PLACE_ROAD', edgeId: roadEdge };

  // 5. Buy a development card when affordable.
  if (
    hasResources(player.resources, BUILDING_COSTS.devCard) &&
    (state.devCardDeckCount === undefined || state.devCardDeckCount > 0)
  ) {
    return { type: 'BUY_DEV_CARD' };
  }

  // 6. Bank trade a surplus resource toward the next building.
  const trade = chooseBankTrade(state, player);
  if (trade) return trade.action;

  return { type: 'END_TURN' };
}

/**
 * Choose one legal AI action for the current state, or null when no AI input is needed.
 * Handles AI discards, AI trade responses, and every turn sub-phase for the active AI.
 */
export function chooseAiAction(state: GameState): AiDecision | null {
  if (state.phase === 'GAME_OVER') return null;

  // AI players discard down to the required hand size when a 7 is rolled.
  if (state.subPhase === 'DISCARD') {
    for (const player of state.players) {
      if (!isAiPlayerId(player.id)) continue;
      const need = state.pendingDiscards[player.id] ?? 0;
      if (need > 0) {
        return {
          playerId: player.id,
          action: { type: 'DISCARD_RESOURCES', resources: chooseDiscardHand(player, need) },
        };
      }
    }
  }

  // Respond to an active player trade offer on behalf of AI opponents.
  if (state.activeTradeOffer && state.subPhase === 'MAIN_ACTION') {
    const offer = state.activeTradeOffer;
    for (const player of state.players) {
      if (!isAiPlayerId(player.id) || player.id === offer.fromPlayerId) continue;
      if (offer.declinedBy.includes(player.id)) continue;
      return {
        playerId: player.id,
        action: { type: 'RESPOND_TRADE', accept: shouldAcceptOffer(player, offer) },
      };
    }
  }

  const activePlayer = state.players[state.currentPlayerIndex];
  if (!activePlayer || !isAiPlayerId(activePlayer.id)) return null;

  switch (state.subPhase) {
    case 'SETUP_SETTLEMENT': {
      const vertexId = chooseBestSettlementVertex(state, activePlayer.id, true);
      if (vertexId) return { playerId: activePlayer.id, action: { type: 'PLACE_SETTLEMENT', vertexId } };
      return null;
    }
    case 'SETUP_ROAD': {
      const edgeId = chooseBestRoad(state, activePlayer.id, true, true);
      if (edgeId) return { playerId: activePlayer.id, action: { type: 'PLACE_ROAD', edgeId } };
      return null;
    }
    case 'ROLL_DICE': {
      // Play a knight before rolling when one is available.
      if (hasPlayableDevCard('knight', state, activePlayer)) {
        return { playerId: activePlayer.id, action: { type: 'PLAY_KNIGHT' } };
      }
      return { playerId: activePlayer.id, action: { type: 'ROLL_DICE' } };
    }
    case 'MOVE_ROBBER': {
      const hexId = chooseRobberHex(state, activePlayer.id);
      if (hexId) return { playerId: activePlayer.id, action: { type: 'MOVE_ROBBER', hexId } };
      return null;
    }
    case 'STEAL': {
      const targetPlayerId = chooseStealTarget(state);
      if (targetPlayerId) {
        return { playerId: activePlayer.id, action: { type: 'STEAL_RESOURCE', targetPlayerId } };
      }
      return null;
    }
    case 'ROAD_BUILDING': {
      const edgeId = chooseBestRoad(state, activePlayer.id, false, true);
      if (edgeId) return { playerId: activePlayer.id, action: { type: 'PLACE_ROAD', edgeId } };
      return null;
    }
    case 'MAIN_ACTION':
      return { playerId: activePlayer.id, action: chooseMainAction(state, activePlayer) };
    default:
      return null;
  }
}
