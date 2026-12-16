import type { Edge, Harbor, HarborType, HexTile, MapVariant, TerrainType, Vertex } from './types.ts';

export const HEX_SIZE = 54;
const SQRT3 = Math.sqrt(3);

export interface NewfoundlandHexDef {
  q: number;
  r: number;
  regionName: string;
  terrain: TerrainType;
  numberToken: number | null;
}

/**
 * Stock 19-hex layout shaped like the Island of Newfoundland:
 * - Great Northern Peninsula rising NNE: (1,-3) -> (0,-2) -> (-1,-1)
 * - Port au Port & West Coast: (-3,0), (-2,0), (-3,1)
 * - Central & Northeast Bays: (0,-1), (1,-1), (-1,0), (0,0), (1,0), (2,0)
 * - South Coast & Burin Peninsula: (-2,1), (-1,1), (-1,2), (0,1)
 * - Isthmus & Avalon Peninsula (SE): (1,1), (2,1), (1,2)
 *
 * Terrain counts match official Catan with the desert replaced by open water:
 * 4 Forest, 4 Pasture, 4 Fields, 3 Hills, 3 Mountains, 1 Water.
 * Number tokens match official Catan (2..12 excluding 7), with 6 & 8 never adjacent.
 */
export const NEWFOUNDLAND_STOCK_HEXES: NewfoundlandHexDef[] = [
  { q: 1, r: -3, regionName: 'St. Anthony', terrain: 'pasture', numberToken: 11 },
  { q: 0, r: -2, regionName: "Hawke's Bay", terrain: 'forest', numberToken: 4 },
  { q: -1, r: -1, regionName: 'Gros Morne', terrain: 'mountains', numberToken: 6 },
  { q: 0, r: -1, regionName: 'Baie Verte', terrain: 'hills', numberToken: 9 },
  { q: 1, r: -1, regionName: 'Twillingate', terrain: 'fields', numberToken: 8 },
  { q: -3, r: 0, regionName: 'Port au Port', terrain: 'fields', numberToken: 3 },
  { q: -2, r: 0, regionName: 'Corner Brook', terrain: 'forest', numberToken: 5 },
  { q: -1, r: 0, regionName: 'Topsails Basin', terrain: 'water', numberToken: null },
  { q: 0, r: 0, regionName: 'Grand Falls', terrain: 'forest', numberToken: 10 },
  { q: 1, r: 0, regionName: 'Gander', terrain: 'pasture', numberToken: 4 },
  { q: 2, r: 0, regionName: 'Bonavista', terrain: 'hills', numberToken: 11 },
  { q: -3, r: 1, regionName: 'Port aux Basques', terrain: 'pasture', numberToken: 12 },
  { q: -2, r: 1, regionName: 'Burgeo', terrain: 'hills', numberToken: 8 },
  { q: -1, r: 1, regionName: 'Connaigre', terrain: 'mountains', numberToken: 5 },
  { q: 0, r: 1, regionName: 'Clarenville', terrain: 'fields', numberToken: 9 },
  { q: 1, r: 1, regionName: 'Isthmus', terrain: 'forest', numberToken: 6 },
  { q: 2, r: 1, regionName: "St. John's", terrain: 'mountains', numberToken: 3 },
  { q: -1, r: 2, regionName: 'Burin', terrain: 'fields', numberToken: 2 },
  { q: 1, r: 2, regionName: 'Cape Race', terrain: 'pasture', numberToken: 10 },
];

/**
 * The original Catan island: centered 3-4-5-4-3 rows (19 hexes) with the standard
 * terrain mix and classic number distribution. The desert is represented by the
 * single non-producing water tile so the Newfoundland backdrop stays visible.
 */
export const ORIGINAL_CATAN_HEXES: NewfoundlandHexDef[] = [
  { q: 0, r: -2, regionName: 'North Woods', terrain: 'forest', numberToken: 10 },
  { q: 1, r: -2, regionName: 'High Pasture', terrain: 'pasture', numberToken: 2 },
  { q: 2, r: -2, regionName: 'Ore Peaks', terrain: 'mountains', numberToken: 9 },
  { q: -1, r: -1, regionName: 'Golden Fields', terrain: 'fields', numberToken: 12 },
  { q: 0, r: -1, regionName: 'Brick Hills', terrain: 'hills', numberToken: 6 },
  { q: 1, r: -1, regionName: 'Green Pasture', terrain: 'pasture', numberToken: 4 },
  { q: 2, r: -1, regionName: 'East Forest', terrain: 'forest', numberToken: 8 },
  { q: -2, r: 0, regionName: 'West Forest', terrain: 'forest', numberToken: 11 },
  { q: -1, r: 0, regionName: 'Grain Plain', terrain: 'fields', numberToken: 3 },
  { q: 0, r: 0, regionName: 'Catan Sound', terrain: 'water', numberToken: null },
  { q: 1, r: 0, regionName: 'Stone Ridge', terrain: 'mountains', numberToken: 5 },
  { q: 2, r: 0, regionName: 'Sheep Downs', terrain: 'pasture', numberToken: 9 },
  { q: -2, r: 1, regionName: 'Clay Valley', terrain: 'hills', numberToken: 8 },
  { q: -1, r: 1, regionName: 'Lamb Meadow', terrain: 'pasture', numberToken: 10 },
  { q: 0, r: 1, regionName: 'South Woods', terrain: 'forest', numberToken: 6 },
  { q: 1, r: 1, regionName: 'Harvest Flat', terrain: 'fields', numberToken: 4 },
  { q: -2, r: 2, regionName: 'Highland Ore', terrain: 'mountains', numberToken: 3 },
  { q: -1, r: 2, regionName: 'Wheat Coast', terrain: 'fields', numberToken: 5 },
  { q: 0, r: 2, regionName: 'Low Hills', terrain: 'hills', numberToken: 11 },
];

const STANDARD_NUMBER_TOKENS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function areHexesAdjacent(a: { q: number; r: number }, b: { q: number; r: number }): boolean {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2 === 1;
}

function hasAdjacentRedTokens(hexDefs: NewfoundlandHexDef[]): boolean {
  const reds = hexDefs.filter((h) => h.numberToken === 6 || h.numberToken === 8);
  for (let i = 0; i < reds.length; i++) {
    for (let j = i + 1; j < reds.length; j++) {
      if (areHexesAdjacent(reds[i], reds[j])) {
        return true;
      }
    }
  }
  return false;
}

function buildShuffledDefs(): NewfoundlandHexDef[] {
  const terrains = shuffleArray(NEWFOUNDLAND_STOCK_HEXES.map((h) => h.terrain));

  for (let attempt = 0; attempt < 200; attempt++) {
    const tokens = shuffleArray(STANDARD_NUMBER_TOKENS);
    let tokenIdx = 0;
    const candidate = NEWFOUNDLAND_STOCK_HEXES.map((base, idx) => {
      const terrain = terrains[idx];
      const numberToken =
        terrain === 'water' || terrain === 'desert' ? null : tokens[tokenIdx++];
      return {
        ...base,
        terrain,
        numberToken,
      };
    });

    if (!hasAdjacentRedTokens(candidate)) {
      return candidate;
    }
  }

  // Fallback to stock tokens if random placement failed after 200 attempts
  return NEWFOUNDLAND_STOCK_HEXES.map((h) => ({ ...h }));
}

function axialToPixel(q: number, r: number): { x: number; y: number } {
  const x = HEX_SIZE * SQRT3 * (q + r / 2);
  const y = HEX_SIZE * 1.5 * r;
  return { x, y };
}

function roundCoord(n: number): number {
  return Math.round(n * 10) / 10;
}

function vertexKey(x: number, y: number): string {
  return `v_${Math.round(x * 10)}_${Math.round(y * 10)}`;
}

function edgeKey(v1: string, v2: string): string {
  return v1 < v2 ? `e_${v1}__${v2}` : `e_${v2}__${v1}`;
}

export interface GeneratedBoard {
  hexes: HexTile[];
  vertices: Record<string, Vertex>;
  edges: Record<string, Edge>;
  harbors: Harbor[];
}

const HARBOR_TYPES: HarborType[] = [
  'generic',
  'lumber',
  'generic',
  'brick',
  'wool',
  'generic',
  'grain',
  'generic',
  'ore',
];

export function generateNewfoundlandBoard(variant: MapVariant): GeneratedBoard {
  const defs =
    variant === 'stock'
      ? NEWFOUNDLAND_STOCK_HEXES.map((h) => ({ ...h }))
      : variant === 'original'
        ? ORIGINAL_CATAN_HEXES.map((h) => ({ ...h }))
        : buildShuffledDefs();

  const hexes: HexTile[] = defs.map((def, idx) => {
    const { x, y } = axialToPixel(def.q, def.r);
    return {
      id: `hex_${idx}`,
      q: def.q,
      r: def.r,
      x: roundCoord(x),
      y: roundCoord(y),
      regionName: def.regionName,
      terrain: def.terrain,
      numberToken: def.numberToken,
      // The non-producing water tile starts clear; a 7 or Knight moves the Robber to land.
      hasRobber: false,
    };
  });

  const vertices: Record<string, Vertex> = {};
  const edges: Record<string, Edge> = {};

  for (const hex of hexes) {
    const cornerIds: string[] = [];
    for (let i = 0; i < 6; i++) {
      const angleDeg = 60 * i - 30;
      const angleRad = (Math.PI / 180) * angleDeg;
      const vx = roundCoord(hex.x + HEX_SIZE * Math.cos(angleRad));
      const vy = roundCoord(hex.y + HEX_SIZE * Math.sin(angleRad));
      const vid = vertexKey(vx, vy);
      cornerIds.push(vid);

      if (!vertices[vid]) {
        vertices[vid] = {
          id: vid,
          x: vx,
          y: vy,
          adjacentHexIds: [],
          adjacentVertexIds: [],
          adjacentEdgeIds: [],
          building: null,
          harbor: null,
        };
      }
      if (!vertices[vid].adjacentHexIds.includes(hex.id)) {
        vertices[vid].adjacentHexIds.push(hex.id);
      }
    }

    for (let i = 0; i < 6; i++) {
      const v1 = cornerIds[i];
      const v2 = cornerIds[(i + 1) % 6];
      const eid = edgeKey(v1, v2);
      if (!edges[eid]) {
        const sorted: [string, string] = v1 < v2 ? [v1, v2] : [v2, v1];
        edges[eid] = {
          id: eid,
          vertexIds: sorted,
          adjacentHexIds: [],
          x1: vertices[sorted[0]].x,
          y1: vertices[sorted[0]].y,
          x2: vertices[sorted[1]].x,
          y2: vertices[sorted[1]].y,
          roadPlayerId: null,
        };
      }
      if (!edges[eid].adjacentHexIds.includes(hex.id)) {
        edges[eid].adjacentHexIds.push(hex.id);
      }
      if (!vertices[v1].adjacentVertexIds.includes(v2)) {
        vertices[v1].adjacentVertexIds.push(v2);
      }
      if (!vertices[v2].adjacentVertexIds.includes(v1)) {
        vertices[v2].adjacentVertexIds.push(v1);
      }
      if (!vertices[v1].adjacentEdgeIds.includes(eid)) {
        vertices[v1].adjacentEdgeIds.push(eid);
      }
      if (!vertices[v2].adjacentEdgeIds.includes(eid)) {
        vertices[v2].adjacentEdgeIds.push(eid);
      }
    }
  }

  // Place 9 harbors evenly around coastal perimeter edges (1 adjacent hex)
  const coastalEdges = Object.values(edges).filter((e) => e.adjacentHexIds.length === 1);

  // Order coastal edges by angle around board centroid so spacing is balanced around the island
  const centroidX = hexes.reduce((sum, h) => sum + h.x, 0) / hexes.length;
  const centroidY = hexes.reduce((sum, h) => sum + h.y, 0) / hexes.length;

  const sortedCoastal = [...coastalEdges].sort((a, b) => {
    const ax = (a.x1 + a.x2) / 2 - centroidX;
    const ay = (a.y1 + a.y2) / 2 - centroidY;
    const bx = (b.x1 + b.x2) / 2 - centroidX;
    const by = (b.y1 + b.y2) / 2 - centroidY;
    return Math.atan2(ay, ax) - Math.atan2(by, bx);
  });

  // Walk perimeter sequentially starting from a deterministic edge so harbors stay well separated
  const harbors: Harbor[] = [];
  const usedVertices = new Set<string>();
  // Pick 9 well-spaced coastal edges without sharing any vertex
  const chosenEdges: Edge[] = [];
  const idealStride = sortedCoastal.length / HARBOR_TYPES.length;
  for (let slot = 0; slot < HARBOR_TYPES.length; slot++) {
    const startIdx = Math.round(slot * idealStride) % sortedCoastal.length;
    let picked: Edge | null = null;
    for (let delta = 0; delta < sortedCoastal.length; delta++) {
      const idx = (startIdx + delta) % sortedCoastal.length;
      const edge = sortedCoastal[idx];
      const [v1, v2] = edge.vertexIds;
      const touchesUsedNeighbor =
        usedVertices.has(v1) ||
        usedVertices.has(v2) ||
        vertices[v1].adjacentVertexIds.some((n) => usedVertices.has(n)) ||
        vertices[v2].adjacentVertexIds.some((n) => usedVertices.has(n));
      if (!touchesUsedNeighbor && !chosenEdges.includes(edge)) {
        picked = edge;
        break;
      }
    }
    if (!picked) {
      // Fallback without neighbor buffer if perimeter is tight
      for (let delta = 0; delta < sortedCoastal.length; delta++) {
        const idx = (startIdx + delta) % sortedCoastal.length;
        const edge = sortedCoastal[idx];
        const [v1, v2] = edge.vertexIds;
        if (!usedVertices.has(v1) && !usedVertices.has(v2) && !chosenEdges.includes(edge)) {
          picked = edge;
          break;
        }
      }
    }
    if (picked) {
      chosenEdges.push(picked);
      usedVertices.add(picked.vertexIds[0]);
      usedVertices.add(picked.vertexIds[1]);
    }
  }

  const harborTypes = variant === 'shuffled' ? shuffleArray(HARBOR_TYPES) : HARBOR_TYPES;

  chosenEdges.forEach((edge, idx) => {
    const type = harborTypes[idx];
    const adjHex = hexes.find((h) => h.id === edge.adjacentHexIds[0])!;
    const mx = (edge.x1 + edge.x2) / 2;
    const my = (edge.y1 + edge.y2) / 2;
    const dx = mx - adjHex.x;
    const dy = my - adjHex.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;

    const hx = roundCoord(mx + nx * 28);
    const hy = roundCoord(my + ny * 28);

    harbors.push({
      id: `harbor_${idx}`,
      edgeId: edge.id,
      vertexIds: edge.vertexIds,
      type,
      x: hx,
      y: hy,
      nx: roundCoord(nx),
      ny: roundCoord(ny),
    });

    vertices[edge.vertexIds[0]].harbor = type;
    vertices[edge.vertexIds[1]].harbor = type;
  });

  return { hexes, vertices, edges, harbors };
}
