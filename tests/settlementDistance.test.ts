import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyGameAction,
  canPlaceSettlement,
  createInitialGameState,
} from '../src/shared/catanRules.ts';

const players = [
  { id: 'p1', name: 'Alice', color: 'crimson' as const },
  { id: 'p2', name: 'Bob', color: 'cobalt' as const },
];

function adjacentPair(state: ReturnType<typeof createInitialGameState>) {
  const vertex = Object.values(state.vertices).find((v) => v.adjacentVertexIds.length > 0);
  assert.ok(vertex, 'expected a vertex with adjacent neighbors');
  const adjacent = state.vertices[vertex.adjacentVertexIds[0]];
  assert.ok(adjacent, 'expected adjacent vertex to exist');
  return { vertex, adjacent };
}

test('blocks a settlement on an intersection adjacent to a settlement or city', () => {
  const state = createInitialGameState(players);
  const { vertex: occupied, adjacent } = adjacentPair(state);

  state.vertices[occupied.id].building = { playerId: 'p1', type: 'settlement' };
  assert.equal(canPlaceSettlement(state, 'p2', adjacent.id, true), false);
  assert.equal(canPlaceSettlement(state, 'p1', adjacent.id, true), false);
  assert.equal(canPlaceSettlement(state, 'p2', adjacent.id, false), false);

  state.vertices[occupied.id].building = { playerId: 'p1', type: 'city' };
  assert.equal(canPlaceSettlement(state, 'p2', adjacent.id, true), false);
});

test('allows a non-adjacent intersection during setup', () => {
  const state = createInitialGameState(players);
  const { vertex: occupied, adjacent } = adjacentPair(state);
  state.vertices[occupied.id].building = { playerId: 'p1', type: 'settlement' };

  const distant = Object.values(state.vertices).find(
    (v) =>
      v.id !== occupied.id &&
      v.id !== adjacent.id &&
      !v.adjacentVertexIds.includes(occupied.id) &&
      v.building === null
  );
  assert.ok(distant, 'expected a non-adjacent open intersection');
  assert.equal(canPlaceSettlement(state, 'p2', distant.id, true), true);
});

test('setup action rejects an intersection adjacent to a settlement with a clear error', () => {
  const state = createInitialGameState(players);
  const { vertex: occupied, adjacent } = adjacentPair(state);
  state.vertices[occupied.id].building = { playerId: 'p2', type: 'settlement' };
  state.currentPlayerIndex = 0;

  const result = applyGameAction(state, 'p1', {
    type: 'PLACE_SETTLEMENT',
    vertexId: adjacent.id,
  });
  assert.equal(result.ok, false);
  assert.match(result.ok ? '' : result.error, /adjacent to an existing settlement or city/i);
  assert.equal(state.vertices[adjacent.id].building, null);
});

test('main-turn action rejects building next to another settlement and keeps the spot empty', () => {
  const state = createInitialGameState(players);
  state.phase = 'PLAYING';
  state.subPhase = 'MAIN_ACTION';
  state.currentPlayerIndex = 0;

  const { vertex: occupied, adjacent } = adjacentPair(state);
  state.vertices[occupied.id].building = { playerId: 'p2', type: 'settlement' };
  state.players[0].resources = { lumber: 1, brick: 1, wool: 1, grain: 1, ore: 0 };
  const ownRoad = Object.values(state.edges).find(
    (edge) => edge.vertexIds.includes(adjacent.id) && edge.roadPlayerId === null
  );
  assert.ok(ownRoad, 'expected an open edge touching the adjacent intersection');
  ownRoad.roadPlayerId = 'p1';

  const result = applyGameAction(state, 'p1', {
    type: 'PLACE_SETTLEMENT',
    vertexId: adjacent.id,
  });
  assert.equal(result.ok, false);
  assert.match(result.ok ? '' : result.error, /adjacent to an existing settlement or city/i);
  assert.equal(state.vertices[adjacent.id].building, null);
});
