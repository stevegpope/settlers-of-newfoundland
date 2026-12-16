export type MapVariant = 'stock' | 'shuffled' | 'original';

export type ResourceType = 'lumber' | 'brick' | 'wool' | 'grain' | 'ore';

export type TerrainType = 'forest' | 'hills' | 'pasture' | 'fields' | 'mountains' | 'water' | 'desert';

export type DevCardType =
  | 'knight'
  | 'victory_point'
  | 'road_building'
  | 'year_of_plenty'
  | 'monopoly';

export type HarborType = 'generic' | ResourceType;

export type PlayerColor = 'crimson' | 'cobalt' | 'gold' | 'emerald';

export type ResourceHand = Record<ResourceType, number>;

export interface HexTile {
  id: string;
  q: number;
  r: number;
  x: number;
  y: number;
  regionName: string;
  terrain: TerrainType;
  numberToken: number | null;
  hasRobber: boolean;
}

export interface Vertex {
  id: string;
  x: number;
  y: number;
  adjacentHexIds: string[];
  adjacentVertexIds: string[];
  adjacentEdgeIds: string[];
  building: {
    playerId: string;
    type: 'settlement' | 'city';
  } | null;
  harbor: HarborType | null;
}

export interface Edge {
  id: string;
  vertexIds: [string, string];
  adjacentHexIds: string[];
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  roadPlayerId: string | null;
}

export interface Harbor {
  id: string;
  edgeId: string;
  vertexIds: [string, string];
  type: HarborType;
  x: number;
  y: number;
  nx: number;
  ny: number;
}

export interface DevCardItem {
  id: string;
  type: DevCardType;
  boughtOnTurn: number;
  played: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  color: PlayerColor;
  resources: ResourceHand;
  hiddenResourceCount?: number;
  devCards: DevCardItem[];
  hiddenDevCardCount?: number;
  knightsPlayed: number;
  longestRoadLength: number;
  settlementsBuilt: number;
  citiesBuilt: number;
  roadsBuilt: number;
  connected?: boolean;
}

export interface TradeOffer {
  id: string;
  fromPlayerId: string;
  give: ResourceHand;
  want: ResourceHand;
  declinedBy: string[];
}

export interface LogEntry {
  id: string;
  turn: number;
  message: string;
  playerId?: string;
}

export type GamePhase = 'SETUP' | 'PLAYING' | 'GAME_OVER';

export type TurnSubPhase =
  | 'SETUP_SETTLEMENT'
  | 'SETUP_ROAD'
  | 'ROLL_DICE'
  | 'DISCARD'
  | 'MOVE_ROBBER'
  | 'STEAL'
  | 'ROAD_BUILDING'
  | 'MAIN_ACTION';

export interface GameState {
  id: string;
  mapVariant: MapVariant;
  turnNumber: number;
  phase: GamePhase;
  subPhase: TurnSubPhase;
  players: PlayerState[];
  currentPlayerIndex: number;
  setupOrder: number[];
  setupStepIndex: number;
  lastSetupVertexId: string | null;
  hexes: HexTile[];
  vertices: Record<string, Vertex>;
  edges: Record<string, Edge>;
  harbors: Harbor[];
  bank: ResourceHand;
  devCardDeck: DevCardType[];
  devCardDeckCount?: number;
  dice: [number, number] | null;
  pendingDiscards: Record<string, number>;
  stealCandidates: string[];
  roadBuildingRemaining: number;
  playedDevCardThisTurn: boolean;
  longestRoadPlayerId: string | null;
  largestArmyPlayerId: string | null;
  activeTradeOffer: TradeOffer | null;
  winnerId: string | null;
  logs: LogEntry[];
  updatedAt: number;
}

export interface SavedGameRecord {
  saveId: string;
  saveName: string;
  savedAt: number;
  turnNumber: number;
  playerSummaries: Array<{
    id: string;
    name: string;
    color: PlayerColor;
    publicVp: number;
  }>;
  state: GameState;
}

export interface LobbyPlayer {
  seatIndex: number;
  id: string;
  name: string;
  color: PlayerColor;
  connected: boolean;
  isHost: boolean;
  claimedByToken: string | null;
}

export interface RoomSummary {
  code: string;
  status: 'WAITING' | 'IN_GAME';
  isOpen: boolean;
  mapVariant: MapVariant;
  maxPlayers: number;
  players: LobbyPlayer[];
  resumedFromSaveName: string | null;
}

export type GameAction =
  | { type: 'PLACE_SETTLEMENT'; vertexId: string }
  | { type: 'PLACE_ROAD'; edgeId: string }
  | { type: 'UPGRADE_CITY'; vertexId: string }
  | { type: 'ROLL_DICE' }
  | { type: 'DISCARD_RESOURCES'; resources: ResourceHand }
  | { type: 'MOVE_ROBBER'; hexId: string }
  | { type: 'STEAL_RESOURCE'; targetPlayerId: string }
  | { type: 'BUY_DEV_CARD' }
  | { type: 'PLAY_KNIGHT' }
  | { type: 'PLAY_ROAD_BUILDING' }
  | { type: 'PLAY_YEAR_OF_PLENTY'; resourceA: ResourceType; resourceB: ResourceType }
  | { type: 'PLAY_MONOPOLY'; resource: ResourceType }
  | { type: 'BANK_TRADE'; give: ResourceType; want: ResourceType; amount: number }
  | { type: 'PROPOSE_TRADE'; give: ResourceHand; want: ResourceHand }
  | { type: 'RESPOND_TRADE'; accept: boolean }
  | { type: 'CANCEL_TRADE' }
  | { type: 'END_TURN' };

export type ClientMessage =
  | {
      type: 'CREATE_ROOM';
      playerName: string;
      clientToken: string;
      isOpen?: boolean;
      mapVariant: MapVariant;
      maxPlayers: number;
      savedState?: GameState;
      savedName?: string;
    }
  | {
      type: 'JOIN_ROOM';
      code: string;
      playerName: string;
      clientToken: string;
    }
  | {
      type: 'CLAIM_SEAT';
      seatIndex: number;
      playerName: string;
    }
  | {
      type: 'UPDATE_LOBBY_PLAYER';
      name?: string;
      color?: PlayerColor;
      mapVariant?: MapVariant;
      maxPlayers?: number;
      isOpen?: boolean;
    }
  | { type: 'START_GAME' }
  | { type: 'GAME_ACTION'; action: GameAction }
  | { type: 'REQUEST_SAVE_SNAPSHOT' }
  | { type: 'PING' };

export type ServerMessage =
  | {
      type: 'ROOM_JOINED';
      code: string;
      yourPlayerId: string | null;
      yourSeatIndex: number | null;
      room: RoomSummary;
      state: GameState | null;
    }
  | {
      type: 'ROOM_UPDATED';
      room: RoomSummary;
      yourPlayerId: string | null;
      yourSeatIndex: number | null;
    }
  | {
      type: 'STATE_UPDATE';
      state: GameState;
      yourPlayerId: string | null;
    }
  | {
      type: 'SAVE_SNAPSHOT';
      state: GameState;
    }
  | {
      type: 'ERROR';
      message: string;
    }
  | { type: 'PONG' };
