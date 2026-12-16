import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NewfoundlandBoard } from '../src/components/NewfoundlandBoard.tsx';
import { createInitialGameState } from '../src/shared/catanRules.ts';
import {
  ORIGINAL_CATAN_HEXES,
  generateNewfoundlandBoard,
} from '../src/shared/newfoundlandMap.ts';
import type { HexTile } from '../src/shared/types.ts';

const PLAYERS = [
  { id: 'p1', name: 'Alice', color: 'crimson' as const },
  { id: 'p2', name: 'Bob', color: 'cobalt' as const },
];

function hexesAdjacent(a: HexTile, b: HexTile): boolean {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2 === 1;
}

test('original Catan board is a 3-4-5-4-3 island with standard terrain and number mix', () => {
  const board = generateNewfoundlandBoard('original');
  assert.equal(board.hexes.length, 19);

  const rowCounts = new Map<number, number>();
  for (const hex of board.hexes) {
    rowCounts.set(hex.r, (rowCounts.get(hex.r) || 0) + 1);
  }
  assert.deepEqual([...rowCounts.entries()].sort((a, b) => a[0] - b[0]), [
    [-2, 3],
    [-1, 4],
    [0, 5],
    [1, 4],
    [2, 3],
  ]);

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

  const water = board.hexes.find((hex) => hex.terrain === 'water');
  assert.ok(water);
  assert.equal(water.q, 0);
  assert.equal(water.r, 0);
  assert.equal(water.numberToken, null);

  const numbers = board.hexes
    .filter((hex) => hex.terrain !== 'water')
    .map((hex) => hex.numberToken)
    .sort((a, b) => (a ?? 0) - (b ?? 0));
  assert.deepEqual(numbers, [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);

  const redTokens = board.hexes.filter(
    (hex) => hex.numberToken === 6 || hex.numberToken === 8
  );
  for (let i = 0; i < redTokens.length; i++) {
    for (let j = i + 1; j < redTokens.length; j++) {
      assert.equal(hexesAdjacent(redTokens[i], redTokens[j]), false);
    }
  }

  assert.equal(board.harbors.length, 9);
  assert.deepEqual(
    board.harbors.map((harbor) => harbor.type).sort(),
    ['brick', 'generic', 'generic', 'generic', 'generic', 'grain', 'lumber', 'ore', 'wool']
  );
  assert.equal(ORIGINAL_CATAN_HEXES.length, 19);
});

test('original Catan board renders over the Newfoundland background layer', () => {
  const originalState = createInitialGameState(PLAYERS, 'original');
  assert.equal(originalState.mapVariant, 'original');

  const originalMarkup = renderToStaticMarkup(
    React.createElement(NewfoundlandBoard, {
      state: originalState,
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
  assert.match(originalMarkup, /data-map-variant="original"/);
  assert.match(originalMarkup, /data-testid="newfoundland-background-map"/);
  assert.match(originalMarkup, /aria-label="Original Catan map with Newfoundland background"/);

  const stockState = createInitialGameState(PLAYERS, 'stock');
  const stockMarkup = renderToStaticMarkup(
    React.createElement(NewfoundlandBoard, {
      state: stockState,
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
  assert.doesNotMatch(stockMarkup, /data-testid="newfoundland-background-map"/);
});
