import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyGameAction,
  createInitialGameState,
  RESOURCE_LABELS,
  TERRAIN_TO_RESOURCE,
} from '../src/shared/catanRules.ts';
import type { GameState, ResourceType } from '../src/shared/types.ts';

const playerList = [
  { id: 'p1', name: 'Alice', color: 'crimson' as const },
  { id: 'p2', name: 'Bob', color: 'cobalt' as const },
];

function newPlayingState(): GameState {
  const state = createInitialGameState(playerList);
  state.phase = 'PLAYING';
  state.subPhase = 'ROLL_DICE';
  state.currentPlayerIndex = 0;
  state.dice = null;
  return state;
}

/** Find a producing hex (pasture/forest/etc.) and three pairwise non-adjacent corners. */
function pickProducingHex(state: GameState, preferredResource: ResourceType) {
  const hex =
    state.hexes.find(
      (h) =>
        !h.hasRobber &&
        h.numberToken !== null &&
        h.numberToken !== 7 &&
        TERRAIN_TO_RESOURCE[h.terrain] === preferredResource
    ) ??
    state.hexes.find((h) => !h.hasRobber && h.numberToken !== null && h.numberToken !== 7);
  assert.ok(hex, 'expected at least one producing hex');
  const resource = TERRAIN_TO_RESOURCE[hex.terrain];
  assert.ok(resource, 'expected producing hex to map to a resource');

  const corners = Object.values(state.vertices).filter((v) => v.adjacentHexIds.includes(hex.id));
  // Take corners that are not connected by an edge to the previously chosen ones.
  const chosen: typeof corners = [];
  for (const corner of corners) {
    if (chosen.every((c) => c.id !== corner.id && !c.adjacentVertexIds.includes(corner.id))) {
      chosen.push(corner);
    }
    if (chosen.length === 3) break;
  }
  assert.ok(chosen.length >= 2, 'expected non-adjacent corners on the hex');
  return { hex, resource, corners: chosen };
}

function rollFor(state: GameState, sum: number): GameState {
  const d1 = Math.floor(sum / 2);
  const d2 = sum - d1;
  assert.ok(d1 >= 1 && d1 <= 6 && d2 >= 1 && d2 <= 6, 'sum must be rollable with two dice');
  // Math.random() values that make Math.floor(rand * 6) + 1 return d1 then d2.
  const seq = [(d1 - 1 + 0.5) / 6, (d2 - 1 + 0.5) / 6];
  const originalRandom = Math.random;
  Math.random = () => (seq.length > 0 ? seq.shift()! : 0.5);
  try {
    const result = applyGameAction(state, 'p1', { type: 'ROLL_DICE' });
    assert.equal(result.ok, true, `roll failed: ${result.ok ? '' : result.error}`);
    assert.deepEqual(result.state.dice, [d1, d2]);
    return result.state;
  } finally {
    Math.random = originalRandom;
  }
}

test('pays every settlement on the same tile when the bank has enough cards', () => {
  const state = newPlayingState();
  const { hex, resource, corners } = pickProducingHex(state, 'wool');
  state.vertices[corners[0].id].building = { playerId: 'p1', type: 'settlement' };
  state.vertices[corners[1].id].building = { playerId: 'p2', type: 'settlement' };

  const before = state.bank[resource];
  const after = rollFor(state, hex.numberToken!);
  const alice = after.players.find((p) => p.id === 'p1')!;
  const bob = after.players.find((p) => p.id === 'p2')!;

  assert.equal(alice.resources[resource], 1);
  assert.equal(bob.resources[resource], 1);
  assert.equal(after.bank[resource], before - 2);
});

test('pays both settlements on the same tile when the bank is short (regression)', () => {
  const state = newPlayingState();
  const { hex, resource, corners } = pickProducingHex(state, 'grain');
  // Alice has a city (2 demand) and Bob a settlement (1 demand) on the same tile.
  // The bank only holds 2 cards, so the old code paid nobody at all.
  state.vertices[corners[0].id].building = { playerId: 'p1', type: 'city' };
  state.vertices[corners[1].id].building = { playerId: 'p2', type: 'settlement' };
  state.bank[resource] = 2;

  const after = rollFor(state, hex.numberToken!);
  const alice = after.players.find((p) => p.id === 'p1')!;
  const bob = after.players.find((p) => p.id === 'p2')!;

  assert.ok(alice.resources[resource] >= 1, `Alice should be paid, got ${alice.resources[resource]}`);
  assert.ok(bob.resources[resource] >= 1, `Bob should be paid, got ${bob.resources[resource]}`);
  assert.equal(after.bank[resource], 0);
  assert.equal(
    alice.resources[resource] + bob.resources[resource],
    2,
    'all available cards should be distributed'
  );

  const summary = after.logs.map((l) => l.message).join('\n');
  assert.match(summary, new RegExp(`Alice \\+\\d ${RESOURCE_LABELS[resource]}`));
  assert.match(summary, new RegExp(`Bob \\+\\d ${RESOURCE_LABELS[resource]}`));
});

test('pays every settlement of the same player on the same tile', () => {
  const state = newPlayingState();
  const { hex, resource, corners } = pickProducingHex(state, 'wool');
  state.vertices[corners[0].id].building = { playerId: 'p1', type: 'settlement' };
  state.vertices[corners[1].id].building = { playerId: 'p1', type: 'settlement' };

  const before = state.bank[resource];
  const after = rollFor(state, hex.numberToken!);
  const alice = after.players.find((p) => p.id === 'p1')!;

  assert.equal(alice.resources[resource], 2);
  assert.equal(after.bank[resource], before - 2);
});

test('bank never goes negative when multiple claimants share scarce cards', () => {
  const state = newPlayingState();
  const { hex, resource, corners } = pickProducingHex(state, 'wool');
  state.vertices[corners[0].id].building = { playerId: 'p1', type: 'city' };
  state.vertices[corners[1].id].building = { playerId: 'p2', type: 'city' };
  state.bank[resource] = 1;

  const after = rollFor(state, hex.numberToken!);
  const alice = after.players.find((p) => p.id === 'p1')!;
  const bob = after.players.find((p) => p.id === 'p2')!;

  assert.equal(after.bank[resource], 0);
  assert.equal(alice.resources[resource] + bob.resources[resource], 1);
});
