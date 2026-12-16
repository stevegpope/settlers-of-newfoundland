import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NEWFIE_FAMILY_NAMES,
  chooseAiAction,
  fillEmptySeatsWithAi,
  generateAiName,
  isAiPlayerId,
} from '../src/shared/aiPlayer.ts';
import { applyGameAction, createInitialGameState } from '../src/shared/catanRules.ts';

function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

test('fills missing seats with AI players and leaves real players untouched', () => {
  const humans = [
    { id: 'local_0', name: 'Skipper', color: 'crimson' as const },
    { id: 'local_1', name: 'Nan', color: 'gold' as const },
  ];
  const filled = fillEmptySeatsWithAi(humans, 4, seededRandom(7));

  assert.equal(filled.length, 4);
  assert.deepEqual(filled[0], humans[0]);
  assert.deepEqual(filled[1], humans[1]);

  const aiPlayers = filled.filter((p) => isAiPlayerId(p.id));
  assert.equal(aiPlayers.length, 2);
  assert.equal(new Set(aiPlayers.map((p) => p.name)).size, 2);
  assert.deepEqual(
    aiPlayers.map((p) => p.color).sort(),
    ['cobalt', 'emerald']
  );
  for (const ai of aiPlayers) {
    const familyName = ai.name.split(' ').pop() || '';
    assert.ok(
      NEWFIE_FAMILY_NAMES.includes(familyName as (typeof NEWFIE_FAMILY_NAMES)[number]),
      `expected a classic Newfie family name in ${ai.name}`
    );
  }
});

test('fills an entirely empty table with AI players, e.g. a solo start', () => {
  const filled = fillEmptySeatsWithAi([], 2, seededRandom(11));
  assert.equal(filled.length, 2);
  assert.ok(filled.every((p) => isAiPlayerId(p.id)));
  assert.equal(new Set(filled.map((p) => p.color)).size, 2);
  assert.equal(new Set(filled.map((p) => p.name)).size, 2);
});

test('generateAiName avoids duplicates and uses classic family names', () => {
  const rng = seededRandom(3);
  const first = generateAiName([], rng);
  const second = generateAiName([first], rng);
  assert.notEqual(first, second);
  assert.ok(NEWFIE_FAMILY_NAMES.some((surname) => first.endsWith(surname)));
  assert.ok(NEWFIE_FAMILY_NAMES.some((surname) => second.endsWith(surname)));
});

test('AI players can play a full game through every phase without stalling', () => {
  const rng = seededRandom(23);
  const players = fillEmptySeatsWithAi([], 3, rng);
  let state = createInitialGameState(players, 'stock');
  const seenPhases = new Set<string>();
  const seenActions = new Set<string>();
  let steps = 0;

  while (state.phase !== 'GAME_OVER' && steps < 12000) {
    seenPhases.add(`${state.phase}/${state.subPhase}`);
    const decision = chooseAiAction(state);
    assert.ok(decision, `AI stalled at ${state.phase}/${state.subPhase} on step ${steps}`);

    const result = applyGameAction(state, decision.playerId, decision.action);
    assert.equal(
      result.ok,
      true,
      `AI action ${decision.action.type} was rejected at ${state.phase}/${state.subPhase}: ${
        result.ok ? '' : result.error
      }`
    );
    if (!result.ok) return;
    seenActions.add(decision.action.type);
    state = result.state;
    steps += 1;
  }

  assert.equal(state.phase, 'GAME_OVER', `AI game did not finish; ended at ${state.phase}/${state.subPhase}`);
  assert.ok(steps > 10, 'game should take multiple AI actions');
  assert.ok(seenActions.has('PLACE_SETTLEMENT'));
  assert.ok(seenActions.has('PLACE_ROAD'));
  assert.ok(seenActions.has('ROLL_DICE'));
  assert.ok(seenActions.has('END_TURN'));
  // Setup snake and active turns must all have been exercised.
  assert.ok(seenPhases.has('SETUP/SETUP_SETTLEMENT'));
  assert.ok(seenPhases.has('SETUP/SETUP_ROAD'));
  assert.ok(seenPhases.has('PLAYING/ROLL_DICE'));

  const winner = state.winnerPlayerId ? state.players.find((p) => p.id === state.winnerPlayerId) : null;
  assert.ok(winner && isAiPlayerId(winner.id), 'an AI player should win an all-AI game');
});
