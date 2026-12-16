import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NewfoundlandBoard } from '../src/components/NewfoundlandBoard.tsx';
import {
  RESOURCE_TYPES,
  applyGameAction,
  createInitialGameState,
  getBestTradeRate,
} from '../src/shared/catanRules.ts';
import { generateNewfoundlandBoard } from '../src/shared/newfoundlandMap.ts';
import type { GameState, HexTile } from '../src/shared/types.ts';

const PLAYERS = [
  { id: 'p1', name: 'Alice', color: 'crimson' as const },
  { id: 'p2', name: 'Bob', color: 'cobalt' as const },
];

function hexesAdjacent(a: HexTile, b: HexTile): boolean {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2 === 1;
}

test('stock and shuffled boards keep the standard Catan terrain and number mix', () => {
  for (const variant of ['stock', 'shuffled'] as const) {
    const board = generateNewfoundlandBoard(variant);
    assert.equal(board.hexes.length, 19);

    const terrainCounts: Record<string, number> = {};
    for (const hex of board.hexes) {
      terrainCounts[hex.terrain] = (terrainCounts[hex.terrain] || 0) + 1;
    }

    assert.deepEqual(terrainCounts, {
      forest: 4,
      hills: 3,
      pasture: 4,
      fields: 4,
      mountains: 3,
      water: 1,
    });

    const water = board.hexes.filter((hex) => hex.terrain === 'water');
    assert.equal(water.length, 1);
    assert.equal(water[0].numberToken, null);
    assert.equal(water[0].hasRobber, false);

    const numbers = board.hexes
      .filter((hex) => hex.terrain !== 'water')
      .map((hex) => hex.numberToken)
      .sort((a, b) => (a ?? 0) - (b ?? 0));
    assert.deepEqual(numbers, [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);

    const highTokens = board.hexes.filter(
      (hex) => hex.numberToken === 6 || hex.numberToken === 8
    );
    assert.equal(highTokens.length, 4);
    for (let i = 0; i < highTokens.length; i++) {
      for (let j = i + 1; j < highTokens.length; j++) {
        assert.equal(
          hexesAdjacent(highTokens[i], highTokens[j]),
          false,
          `6/8 tokens must not be adjacent on ${variant} board`
        );
      }
    }
  }
});

test('shuffled board actually varies tile terrain and number placement between games', () => {
  const terrainSignatures = new Set<string>();
  const tokenSignatures = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const board = generateNewfoundlandBoard('shuffled');
    terrainSignatures.add(board.hexes.map((hex) => hex.terrain).join(','));
    tokenSignatures.add(board.hexes.map((hex) => hex.numberToken ?? '-').join(','));
  }
  assert.ok(terrainSignatures.size > 1, 'expected terrain layout to shuffle between games');
  assert.ok(tokenSignatures.size > 1, 'expected number token layout to shuffle between games');
});

test('new games default to a randomized board with one water tile and nine ports', () => {
  const state = createInitialGameState(PLAYERS);
  assert.equal(state.mapVariant, 'shuffled');
  assert.equal(state.hexes.filter((hex) => hex.terrain === 'water').length, 1);
  assert.equal(state.harbors.length, 9);

  const harborTypes = state.harbors.map((harbor) => harbor.type);
  assert.equal(harborTypes.filter((type) => type === 'generic').length, 4);
  for (const resource of RESOURCE_TYPES) {
    assert.equal(
      harborTypes.filter((type) => type === resource).length,
      1,
      `expected exactly one 2:1 ${resource} port`
    );
  }

  const portVertices = new Set<string>();
  for (const harbor of state.harbors) {
    const edge = state.edges[harbor.edgeId];
    assert.ok(edge, `harbor ${harbor.id} must reference an edge`);
    assert.equal(edge.adjacentHexIds.length, 1, 'ports must sit on a coastal edge');
    assert.deepEqual(harbor.vertexIds, edge.vertexIds);
    for (const vertexId of harbor.vertexIds) {
      assert.equal(portVertices.has(vertexId), false, 'ports must not share a vertex');
      portVertices.add(vertexId);
      assert.equal(state.vertices[vertexId].harbor, harbor.type);
    }
  }
  assert.equal(portVertices.size, 18);
});

test('ports grant real 3:1 generic and 2:1 resource trade rates', () => {
  const genericState = createInitialGameState(PLAYERS, 'stock');
  genericState.phase = 'PLAYING';
  genericState.subPhase = 'MAIN_ACTION';
  genericState.currentPlayerIndex = 0;
  const genericHarbor = genericState.harbors.find((harbor) => harbor.type === 'generic')!;
  genericState.vertices[genericHarbor.vertexIds[0]].building = {
    playerId: 'p1',
    type: 'settlement',
  };

  for (const resource of RESOURCE_TYPES) {
    assert.equal(getBestTradeRate(genericState, 'p1', resource), 3);
    assert.equal(getBestTradeRate(genericState, 'p2', resource), 4);
  }

  const trader = genericState.players[0];
  trader.resources.lumber = 3;
  const genericTrade = applyGameAction(genericState, 'p1', {
    type: 'BANK_TRADE',
    give: 'lumber',
    want: 'brick',
    amount: 1,
  });
  assert.ok(genericTrade.ok);
  const genericTrader = genericTrade.state.players[0];
  assert.equal(genericTrader.resources.lumber, 0);
  assert.equal(genericTrader.resources.brick, 1);

  const specificState = createInitialGameState(PLAYERS, 'stock');
  specificState.phase = 'PLAYING';
  specificState.subPhase = 'MAIN_ACTION';
  specificState.currentPlayerIndex = 0;
  const lumberHarbor = specificState.harbors.find((harbor) => harbor.type === 'lumber')!;
  specificState.vertices[lumberHarbor.vertexIds[0]].building = {
    playerId: 'p1',
    type: 'city',
  };

  assert.equal(getBestTradeRate(specificState, 'p1', 'lumber'), 2);
  assert.equal(getBestTradeRate(specificState, 'p1', 'wool'), 4);

  const specificTrader = specificState.players[0];
  specificTrader.resources.lumber = 2;
  const specificTrade = applyGameAction(specificState, 'p1', {
    type: 'BANK_TRADE',
    give: 'lumber',
    want: 'wool',
    amount: 1,
  });
  assert.ok(specificTrade.ok);
  const specificTraderAfter = specificTrade.state.players[0];
  assert.equal(specificTraderAfter.resources.lumber, 0);
  assert.equal(specificTraderAfter.resources.wool, 1);
});

test('the robber cannot move onto water', () => {
  const state: GameState = createInitialGameState(PLAYERS, 'stock');
  state.phase = 'PLAYING';
  state.subPhase = 'MOVE_ROBBER';
  state.currentPlayerIndex = 0;
  const water = state.hexes.find((hex) => hex.terrain === 'water')!;
  const land = state.hexes.find((hex) => hex.terrain !== 'water')!;

  const waterMove = applyGameAction(state, 'p1', { type: 'MOVE_ROBBER', hexId: water.id });
  assert.equal(waterMove.ok, false);
  assert.equal(water.hasRobber, false);

  const landMove = applyGameAction(state, 'p1', { type: 'MOVE_ROBBER', hexId: land.id });
  assert.ok(landMove.ok);
  const movedLand = landMove.state.hexes.find((hex) => hex.id === land.id)!;
  assert.equal(movedLand.hasRobber, true);
});

test('board renders water styling and all nine coastal ports', () => {
  const state = createInitialGameState(PLAYERS, 'stock');
  const markup = renderToStaticMarkup(
    React.createElement(NewfoundlandBoard, {
      state,
      yourPlayerId: 'p1',
      buildMode: 'none',
      validVertexIds: new Set<string>(),
      validEdgeIds: new Set<string>(),
      canMoveRobber: false,
      selectedVertexId: null,
      selectedEdgeId: null,
      onSelectVertex: () => {},
      onSelectEdge: () => {},
      onSelectHex: () => {},
    })
  );

  assert.match(markup, /fill="#3D7FA6"/);
  assert.equal((markup.match(/data-testid="harbor-harbor_\d+"/g) || []).length, 9);
  assert.equal((markup.match(/3:1 Port/g) || []).length, 4);
  assert.equal((markup.match(/2:1 (Lumber|Brick|Wool|Grain|Ore)/g) || []).length, 5);
});
