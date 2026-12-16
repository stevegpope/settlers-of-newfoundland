import React from 'react';
import { HARBOR_LABELS, PLAYER_COLOR_META } from '../shared/catanRules.ts';
import { HEX_SIZE } from '../shared/newfoundlandMap.ts';
import type { GameState, HexTile, TerrainType } from '../shared/types.ts';
import { ResourceIcon } from './ResourceIcon.tsx';

export type BoardBuildMode = 'none' | 'road' | 'settlement' | 'city';

interface NewfoundlandBoardProps {
  state: GameState;
  yourPlayerId: string | null;
  buildMode: BoardBuildMode;
  validVertexIds: Set<string>;
  validEdgeIds: Set<string>;
  canMoveRobber: boolean;
  selectedVertexId: string | null;
  selectedEdgeId: string | null;
  onSelectVertex: (vertexId: string) => void;
  onSelectEdge: (edgeId: string) => void;
  onSelectHex: (hexId: string) => void;
}

const TERRAIN_PALETTE: Record<
  TerrainType,
  { fill: string; shade: string; stroke: string; labelColor: string }
> = {
  forest: {
    fill: '#2E6B47',
    shade: '#215236',
    stroke: '#1B422B',
    labelColor: '#E8F3EC',
  },
  hills: {
    fill: '#B85A3A',
    shade: '#944328',
    stroke: '#78341D',
    labelColor: '#FCEEE8',
  },
  pasture: {
    fill: '#78A84B',
    shade: '#608C37',
    stroke: '#4C7129',
    labelColor: '#F5FAEE',
  },
  fields: {
    fill: '#D9A738',
    shade: '#BA8922',
    stroke: '#946B15',
    labelColor: '#FFF9EB',
  },
  mountains: {
    fill: '#6D7A89',
    shade: '#515D6B',
    stroke: '#3C4652',
    labelColor: '#F2F5F8',
  },
  water: {
    fill: '#3D7FA6',
    shade: '#2D6688',
    stroke: '#A9D5EA',
    labelColor: '#EAF6FC',
  },
  desert: {
    fill: '#3D7FA6',
    shade: '#2D6688',
    stroke: '#A9D5EA',
    labelColor: '#EAF6FC',
  },
};

function hexCornerPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function getPips(num: number): number {
  const map: Record<number, number> = {
    2: 1,
    12: 1,
    3: 2,
    11: 2,
    4: 3,
    10: 3,
    5: 4,
    9: 4,
    6: 5,
    8: 5,
  };
  return map[num] || 0;
}

const TerrainArtwork: React.FC<{ hex: HexTile }> = ({ hex }) => {
  const { x, y, terrain } = hex;
  switch (terrain) {
    case 'forest':
      return (
        <g opacity="0.45" pointerEvents="none">
          <path d={`M${x - 18},${y - 8} L${x - 11},${y - 26} L${x - 4},${y - 8} Z`} fill="#133421" />
          <path d={`M${x + 4},${y - 10} L${x + 12},${y - 30} L${x + 20},${y - 10} Z`} fill="#133421" />
          <path d={`M${x - 8},${y + 4} L${x},${y - 18} L${x + 8},${y + 4} Z`} fill="#19442B" />
        </g>
      );
    case 'hills':
      return (
        <g opacity="0.4" pointerEvents="none">
          <path
            d={`M${x - 28},${y + 10} Q${x - 10},${y - 18} ${x + 6},${y + 10} Z`}
            fill="#6E2E19"
          />
          <path
            d={`M${x - 4},${y + 14} Q${x + 14},${y - 14} ${x + 28},${y + 14} Z`}
            fill="#7D361E"
          />
        </g>
      );
    case 'pasture':
      return (
        <g opacity="0.38" pointerEvents="none">
          <path
            d={`M${x - 28},${y + 8} Q${x - 8},${y - 6} ${x + 14},${y + 8}`}
            stroke="#3C5E1E"
            strokeWidth="2.5"
            fill="none"
          />
          <path
            d={`M${x - 14},${y - 12} Q${x + 8},${y - 24} ${x + 26},${y - 12}`}
            stroke="#3C5E1E"
            strokeWidth="2.2"
            fill="none"
          />
          <circle cx={x - 15} cy={y - 16} r="3.5" fill="#F8FAF2" />
          <circle cx={x + 16} cy={y - 10} r="3.2" fill="#F8FAF2" />
        </g>
      );
    case 'fields':
      return (
        <g opacity="0.4" stroke="#855D10" strokeWidth="2" strokeLinecap="round" pointerEvents="none">
          <line x1={x - 18} y1={y - 20} x2={x - 18} y2={y + 4} />
          <line x1={x - 10} y1={y - 24} x2={x - 10} y2={y + 2} />
          <line x1={x + 10} y1={y - 24} x2={x + 10} y2={y + 2} />
          <line x1={x + 18} y1={y - 20} x2={x + 18} y2={y + 4} />
        </g>
      );
    case 'mountains':
      return (
        <g opacity="0.52" pointerEvents="none">
          <path d={`M${x - 27},${y + 10} L${x - 8},${y - 25} L${x + 10},${y + 10} Z`} fill="#36404B" />
          <path d={`M${x - 2},${y + 12} L${x + 15},${y - 20} L${x + 29},${y + 12} Z`} fill="#2C353F" />
          <path d={`M${x - 8},${y - 25} L${x - 14},${y - 14} L${x - 8},${y - 16} L${x - 2},${y - 14} Z`} fill="#EEF3F7" />
          <path d={`M${x + 15},${y - 20} L${x + 10},${y - 11} L${x + 15},${y - 13} L${x + 20},${y - 11} Z`} fill="#EEF3F7" />
        </g>
      );
    case 'water':
    case 'desert':
      return (
        <g
          opacity="0.55"
          fill="none"
          stroke="#D6EEF9"
          strokeWidth="1.8"
          strokeLinecap="round"
          pointerEvents="none"
        >
          <path d={`M${x - 26},${y - 14} q7,-5 14,0 t14,0 t14,0 t14,0`} />
          <path d={`M${x - 20},${y + 1} q7,-5 14,0 t14,0 t14,0`} />
          <path d={`M${x - 14},${y + 16} q7,-5 14,0 t14,0`} />
        </g>
      );
  }
};

export const NewfoundlandBoard: React.FC<NewfoundlandBoardProps> = ({
  state,
  yourPlayerId,
  buildMode,
  validVertexIds,
  validEdgeIds,
  canMoveRobber,
  selectedVertexId,
  selectedEdgeId,
  onSelectVertex,
  onSelectEdge,
  onSelectHex,
}) => {
  const playerColorMap = new Map<string, string>();
  for (const p of state.players) {
    playerColorMap.set(p.id, PLAYER_COLOR_META[p.color].hex);
  }

  const showVertexTargets =
    state.subPhase === 'SETUP_SETTLEMENT' ||
    buildMode === 'settlement' ||
    buildMode === 'city';

  const showEdgeTargets =
    state.subPhase === 'SETUP_ROAD' ||
    state.subPhase === 'ROAD_BUILDING' ||
    buildMode === 'road';

  const isOriginalCatan = state.mapVariant === 'original';

  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden rounded-2xl bg-[#0D2338] border border-[#1E3A54] shadow-xl select-none">
      {/* Subtle Compass & Title Cartouche inside container */}
      <svg
        viewBox={isOriginalCatan ? '-348 -292 696 584' : '-385 -337 695 592'}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full max-h-none lg:max-h-[76vh] object-contain"
        role="img"
        data-map-variant={state.mapVariant}
        aria-label={
          isOriginalCatan
            ? 'Original Catan map with Newfoundland background'
            : 'Island of Newfoundland Settlers board'
        }
      >
        <defs>
          <radialGradient id="oceanGlow" cx="50%" cy="48%" r="60%">
            <stop offset="0%" stopColor="#163957" />
            <stop offset="65%" stopColor="#0E273F" />
            <stop offset="100%" stopColor="#091A2B" />
          </radialGradient>
          <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#040D16" floodOpacity="0.45" />
          </filter>
        </defs>

        {/* North Atlantic Background */}
        <rect x="-420" y="-380" width="840" height="720" fill="url(#oceanGlow)" />

        {/* Nautical Latitude / Longitude Graticule */}
        <g stroke="#FFFFFF" strokeOpacity="0.05" strokeWidth="1" strokeDasharray="4 6">
          <line x1="-380" y1="-220" x2="380" y2="-220" />
          <line x1="-380" y1="-60" x2="380" y2="-60" />
          <line x1="-380" y1="100" x2="380" y2="100" />
          <line x1="-220" y1="-340" x2="-220" y2="290" />
          <line x1="-20" y1="-340" x2="-20" y2="290" />
          <line x1="180" y1="-340" x2="180" y2="290" />
        </g>

        {/* Compass Rose (Top Right Atlantic) */}
        <g transform="translate(275, -245)" opacity="0.52" pointerEvents="none">
          <circle cx="0" cy="0" r="34" fill="none" stroke="#DFC89A" strokeWidth="1" />
          <circle cx="0" cy="0" r="28" fill="none" stroke="#DFC89A" strokeWidth="0.6" strokeDasharray="2 3" />
          <path d="M0,-30 L5,-5 L30,0 L5,5 L0,30 L-5,5 L-30,0 L-5,-5 Z" fill="#DFC89A" fillOpacity="0.35" stroke="#DFC89A" strokeWidth="0.9" />
          <path d="M0,-30 L5,-5 L0,0 Z" fill="#E8C680" />
          <text x="0" y="-37" textAnchor="middle" fill="#E8D4AC" fontSize="10" fontWeight="700" fontFamily="Fraunces, serif">
            N
          </text>
          <text x="0" y="45" textAnchor="middle" fill="#B5C5D6" fontSize="8" fontFamily="Plus Jakarta Sans, sans-serif">
            ATLANTIC
          </text>
        </g>

        {/* Gulf of St. Lawrence subtle label */}
        <text
          x="-285"
          y="-175"
          fill="#8BB0CE"
          fillOpacity="0.32"
          fontSize="11"
          letterSpacing="2.5"
          fontStyle="italic"
          fontFamily="Fraunces, serif"
          pointerEvents="none"
        >
          GULF OF ST. LAWRENCE
        </text>

        {isOriginalCatan && (
          <g data-testid="newfoundland-background-map" pointerEvents="none" aria-hidden="true">
            {/* Stylized Newfoundland landmass kept purely as the chart backdrop behind the Catan island */}
            <path
              d="M -62 -274 L -44 -254 L -54 -234 L -32 -216 L -46 -194 L -32 -170 L -46 -148 L -24 -130 L 0 -116 L 26 -122 L 44 -102 L 66 -112 L 84 -88 L 110 -96 L 132 -72 L 158 -80 L 182 -56 L 206 -64 L 230 -42 L 256 -52 L 278 -32 L 260 -12 L 234 -4 L 246 14 L 278 24 L 302 18 L 286 38 L 258 48 L 230 58 L 204 74 L 176 80 L 156 96 L 182 108 L 208 102 L 234 110 L 260 108 L 286 124 L 308 144 L 322 168 L 308 188 L 324 206 L 304 226 L 280 228 L 256 218 L 236 202 L 216 184 L 198 170 L 180 156 L 160 150 L 142 158 L 128 174 L 110 188 L 92 180 L 76 172 L 60 188 L 54 212 L 44 234 L 30 254 L 16 276 L -4 284 L -22 266 L -14 244 L -28 224 L -42 204 L -32 184 L -44 164 L -66 152 L -88 162 L -108 146 L -126 154 L -144 142 L -162 152 L -184 140 L -206 148 L -228 134 L -250 142 L -270 130 L -290 140 L -308 158 L -294 136 L -306 118 L -292 100 L -304 80 L -286 62 L -296 42 L -278 28 L -260 34 L -244 16 L -224 6 L -206 -10 L -186 -26 L -164 -36 L -148 -56 L -126 -68 L -104 -84 L -84 -102 L -72 -126 L -82 -148 L -68 -168 L -80 -190 L -64 -210 L -74 -234 L -84 -250 L -68 -262 Z"
              fill="#C9B58A"
              fillOpacity="0.17"
              stroke="#E2D3B0"
              strokeOpacity="0.36"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M -205 -16 C -192 -28, -172 -30, -158 -18 C -170 -4, -188 -2, -204 -6 Z M -118 -16 C -108 -24, -95 -22, -86 -12 C -95 -2, -108 -2, -118 -10 Z M -228 66 C -218 56, -204 58, -196 70 C -204 82, -218 82, -228 76 Z"
              fill="#6F9DBB"
              fillOpacity="0.22"
            />
            <text
              x="-168"
              y="276"
              textAnchor="middle"
              fill="#E1D1AC"
              fillOpacity="0.34"
              fontSize="12"
              letterSpacing="4"
              fontFamily="Fraunces, serif"
            >
              NEWFOUNDLAND
            </text>
          </g>
        )}

        {/* Coastal Shelf / Shoreline Halo under the 19 Board Hexes */}
        <g pointerEvents="none">
          {state.hexes.map((hex) => (
            <polygon
              key={`shelf_${hex.id}`}
              points={hexCornerPoints(hex.x, hex.y, HEX_SIZE + 9)}
              fill="#1E4B6E"
              stroke="#6EA3C9"
              strokeOpacity="0.22"
              strokeWidth="1.5"
            />
          ))}
          {state.hexes.map((hex) => (
            <polygon
              key={`sand_${hex.id}`}
              points={hexCornerPoints(hex.x, hex.y, HEX_SIZE + 3)}
              fill="#D4BE92"
              fillOpacity="0.88"
            />
          ))}
        </g>

        {/* Harbor Piers & Medallions */}
        {state.harbors.map((harbor) => {
          const edge = state.edges[harbor.edgeId];
          if (!edge) return null;
          return (
            <g key={harbor.id} data-testid={`harbor-${harbor.id}`} pointerEvents="none">
              <line
                x1={edge.x1}
                y1={edge.y1}
                x2={harbor.x}
                y2={harbor.y}
                stroke="#A57B4F"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <line
                x1={edge.x2}
                y1={edge.y2}
                x2={harbor.x}
                y2={harbor.y}
                stroke="#A57B4F"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <circle
                cx={harbor.x}
                cy={harbor.y}
                r="17"
                fill="#FBF7EE"
                stroke="#7A5A3A"
                strokeWidth="2"
                filter="url(#softShadow)"
              />
              {harbor.type === 'generic' ? (
                <text
                  x={harbor.x}
                  y={harbor.y + 4}
                  textAnchor="middle"
                  fill="#1A242F"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  3:1
                </text>
              ) : (
                <g transform={`translate(${harbor.x}, ${harbor.y})`}>
                  <text
                    x="0"
                    y="-3.5"
                    textAnchor="middle"
                    fill="#1A242F"
                    fontSize="8.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    2:1
                  </text>
                  <g transform="translate(-7, -1)">
                    <ResourceIcon resource={harbor.type} size={14} />
                  </g>
                </g>
              )}
              <title>{HARBOR_LABELS[harbor.type]}</title>
            </g>
          );
        })}

        {/* 19 Newfoundland Terrain Hexes */}
        {state.hexes.map((hex) => {
          const pal = TERRAIN_PALETTE[hex.terrain];
          const isRobberTarget =
            canMoveRobber &&
            !hex.hasRobber &&
            hex.terrain !== 'water' &&
            hex.terrain !== 'desert';
          const isHotNumber = hex.numberToken === 6 || hex.numberToken === 8;
          const pips = hex.numberToken ? getPips(hex.numberToken) : 0;

          return (
            <g
              key={hex.id}
              onClick={() => {
                if (isRobberTarget) onSelectHex(hex.id);
              }}
              className={isRobberTarget ? 'cursor-pointer group' : ''}
            >
              <polygon
                points={hexCornerPoints(hex.x, hex.y, HEX_SIZE - 0.8)}
                fill={pal.fill}
                stroke={isRobberTarget ? '#F8D477' : pal.stroke}
                strokeWidth={isRobberTarget ? 2.8 : 1.8}
              />
              {/* Subtle inner rim */}
              <polygon
                points={hexCornerPoints(hex.x, hex.y, HEX_SIZE - 4.5)}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.16"
                strokeWidth="1"
                pointerEvents="none"
              />

              <TerrainArtwork hex={hex} />

              {/* Region Label */}
              <text
                x={hex.x}
                y={hex.y + 32}
                textAnchor="middle"
                fill={pal.labelColor}
                fillOpacity="0.9"
                fontSize="7.2"
                fontWeight="600"
                fontFamily="Plus Jakarta Sans, sans-serif"
                pointerEvents="none"
              >
                {hex.regionName}
              </text>

              {/* Number Token */}
              {hex.numberToken !== null && (
                <g pointerEvents="none">
                  <circle
                    cx={hex.x}
                    cy={hex.y - 2}
                    r="16.5"
                    fill="#FCF8EF"
                    stroke="#8A7652"
                    strokeWidth="1.4"
                    filter="url(#softShadow)"
                  />
                  <text
                    x={hex.x}
                    y={hex.y + 2}
                    textAnchor="middle"
                    fill={isHotNumber ? '#C22727' : '#1A242F'}
                    fontSize="13.5"
                    fontWeight="700"
                    fontFamily="Fraunces, serif"
                  >
                    {hex.numberToken}
                  </text>
                  {/* Probability Pips */}
                  <g>
                    {Array.from({ length: pips }).map((_, i) => {
                      const totalW = (pips - 1) * 3.8;
                      const px = hex.x - totalW / 2 + i * 3.8;
                      return (
                        <circle
                          key={i}
                          cx={px}
                          cy={hex.y + 8.5}
                          r="1.15"
                          fill={isHotNumber ? '#C22727' : '#55606E'}
                        />
                      );
                    })}
                  </g>
                </g>
              )}

              {/* Robber Pawn */}
              {hex.hasRobber && (
                <g transform={`translate(${hex.x + 17}, ${hex.y - 14})`} pointerEvents="none" filter="url(#softShadow)">
                  <circle cx="0" cy="0" r="11.5" fill="#1D232A" stroke="#F4D37C" strokeWidth="1.8" />
                  <circle cx="0" cy="-3.5" r="3.6" fill="#E9E2D0" />
                  <path d="M-5.5,6.5 C-5.5,2 5.5,2 5.5,6.5 Z" fill="#E9E2D0" />
                </g>
              )}

              {/* Robber Hover Highlight */}
              {isRobberTarget && (
                <polygon
                  points={hexCornerPoints(hex.x, hex.y, HEX_SIZE - 2)}
                  fill="#F59E0B"
                  fillOpacity="0.16"
                  className="opacity-0 group-hover:opacity-100 transition-opacity"
                />
              )}
            </g>
          );
        })}

        {/* Built Roads */}
        {Object.values(state.edges).map((edge) => {
          if (!edge.roadPlayerId) return null;
          const color = playerColorMap.get(edge.roadPlayerId) || '#C83E37';
          const dx = edge.x2 - edge.x1;
          const dy = edge.y2 - edge.y1;
          const length = Math.hypot(dx, dy);
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          const cx = (edge.x1 + edge.x2) / 2;
          const cy = (edge.y1 + edge.y2) / 2;
          return (
            // Use rounded rects instead of zero-width lines: a vertical line
            // has a zero-area bounding box, which breaks both objectBoundingBox
            // SVG filters and strict visibility checks.
            <g key={edge.id} pointerEvents="none">
              <rect
                x={-length / 2}
                y={-10.5 / 2}
                width={length}
                height={10.5}
                rx={5.25}
                transform={`translate(${cx}, ${cy + 1.5}) rotate(${angle})`}
                fill="#040D16"
                fillOpacity="0.4"
              />
              <rect
                x={-length / 2}
                y={-9.5 / 2}
                width={length}
                height={9.5}
                rx={4.75}
                transform={`translate(${cx}, ${cy}) rotate(${angle})`}
                fill="#182028"
              />
              <rect
                data-testid={`built-road-${edge.id}`}
                x={-length / 2}
                y={-6.2 / 2}
                width={length}
                height={6.2}
                rx={3.1}
                transform={`translate(${cx}, ${cy}) rotate(${angle})`}
                fill={color}
              />
            </g>
          );
        })}

        {/* Interactive Valid Road Edge Targets */}
        {showEdgeTargets &&
          Object.values(state.edges).map((edge) => {
            if (!validEdgeIds.has(edge.id)) return null;
            const isSelected = selectedEdgeId === edge.id;
            return (
              <g
                key={`target_${edge.id}`}
                data-testid={`edge-target-${edge.id}`}
                onClick={() => onSelectEdge(edge.id)}
                className="cursor-pointer group"
              >
                <line
                  x1={edge.x1}
                  y1={edge.y1}
                  x2={edge.x2}
                  y2={edge.y2}
                  stroke="transparent"
                  strokeWidth="20"
                  strokeLinecap="round"
                />
                {isSelected && (
                  <line
                    x1={edge.x1}
                    y1={edge.y1}
                    x2={edge.x2}
                    y2={edge.y2}
                    stroke="#FBBF24"
                    strokeOpacity="0.32"
                    strokeWidth="14"
                    strokeLinecap="round"
                    pointerEvents="none"
                  />
                )}
                <line
                  x1={edge.x1}
                  y1={edge.y1}
                  x2={edge.x2}
                  y2={edge.y2}
                  stroke={isSelected ? '#FBBF24' : '#FFF7D6'}
                  strokeWidth={isSelected ? 7.5 : 6}
                  strokeDasharray={isSelected ? undefined : '5 4'}
                  strokeLinecap="round"
                  className={
                    isSelected
                      ? 'opacity-100'
                      : 'opacity-85 group-hover:opacity-100 group-hover:stroke-[#FBBF24] transition-colors'
                  }
                />
                <circle
                  cx={(edge.x1 + edge.x2) / 2}
                  cy={(edge.y1 + edge.y2) / 2}
                  r="10"
                  fill="transparent"
                  pointerEvents="all"
                />
              </g>
            );
          })}

        {/* Built Settlements & Cities */}
        {Object.values(state.vertices).map((vertex) => {
          if (!vertex.building) return null;
          const color = playerColorMap.get(vertex.building.playerId) || '#C83E37';
          const isOwnUpgradable =
            buildMode === 'city' &&
            vertex.building.playerId === yourPlayerId &&
            vertex.building.type === 'settlement' &&
            validVertexIds.has(vertex.id);
          const isChosenUpgrade = isOwnUpgradable && selectedVertexId === vertex.id;

          if (vertex.building.type === 'settlement') {
            return (
              <g
                key={vertex.id}
                transform={`translate(${vertex.x}, ${vertex.y})`}
                onClick={() => {
                  if (isOwnUpgradable) onSelectVertex(vertex.id);
                }}
                className={isOwnUpgradable ? 'cursor-pointer' : 'pointer-events-none'}
                filter="url(#softShadow)"
              >
                {isChosenUpgrade ? (
                  <circle
                    cx="0"
                    cy="0"
                    r="18.5"
                    fill="#FBBF24"
                    fillOpacity="0.3"
                    stroke="#FBBF24"
                    strokeWidth="2.8"
                  />
                ) : (
                  isOwnUpgradable && (
                    <circle
                      cx="0"
                      cy="0"
                      r="16"
                      fill="#FBBF24"
                      fillOpacity="0.28"
                      stroke="#FDE68A"
                      strokeWidth="2"
                      className="animate-target-ring"
                    />
                  )
                )}
                <path
                  d="M-8,7 L-8,-1 L0,-8.5 L8,-1 L8,7 Z"
                  fill={color}
                  stroke="#FFFDF8"
                  strokeWidth={isChosenUpgrade ? 2.6 : 1.8}
                  strokeLinejoin="round"
                />
              </g>
            );
          }

          // City (harbor stone hall / tower)
          return (
            <g
              key={vertex.id}
              transform={`translate(${vertex.x}, ${vertex.y})`}
              pointerEvents="none"
              filter="url(#softShadow)"
            >
              <path
                d="M-11,8 L-11,-3 L-5,-3 L-5,-10 L2,-15 L9,-10 L9,8 Z"
                fill={color}
                stroke="#FFFDF8"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <rect x="-8" y="0" width="3" height="3.5" fill="#FFFDF8" fillOpacity="0.85" />
              <rect x="0" y="-4" width="3.5" height="4" fill="#FFFDF8" fillOpacity="0.85" />
            </g>
          );
        })}

        {/* Interactive Valid Settlement Targets */}
        {showVertexTargets &&
          buildMode !== 'city' &&
          Object.values(state.vertices).map((vertex) => {
            if (!validVertexIds.has(vertex.id)) return null;
            const isSelected = selectedVertexId === vertex.id;
            return (
              <g
                key={`vtarget_${vertex.id}`}
                data-testid={`vertex-target-${vertex.id}`}
                transform={`translate(${vertex.x}, ${vertex.y})`}
                onClick={() => onSelectVertex(vertex.id)}
                className="cursor-pointer group"
              >
                <circle cx="0" cy="0" r="18" fill="transparent" />
                {isSelected && (
                  <circle
                    cx="0"
                    cy="0"
                    r="15"
                    fill="none"
                    stroke="#FBBF24"
                    strokeWidth="1.6"
                    strokeOpacity="0.9"
                    strokeDasharray="3 2.5"
                    pointerEvents="none"
                  />
                )}
                <circle
                  cx="0"
                  cy="0"
                  r={isSelected ? 10 : 8.5}
                  fill={isSelected ? '#FBBF24' : '#FFFBEB'}
                  fillOpacity={isSelected ? 0.95 : 0.32}
                  stroke={isSelected ? '#FFFDF8' : '#FDE68A'}
                  strokeWidth={isSelected ? 3 : 2.2}
                  className={
                    isSelected
                      ? 'animate-target-ring'
                      : 'animate-target-ring group-hover:fill-[#FBBF24] group-hover:fill-opacity-60'
                  }
                />
              </g>
            );
          })}
      </svg>
    </div>
  );
};
