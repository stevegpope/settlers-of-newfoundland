import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NewfoundlandBoard } from '../src/components/NewfoundlandBoard.tsx';
import { createInitialGameState } from '../src/shared/catanRules.ts';

test('renders a built vertical setup road without an SVG filter on its line group', () => {
  const state = createInitialGameState([
    { id: 'p1', name: 'Alice', color: 'crimson' },
    { id: 'p2', name: 'Bob', color: 'cobalt' },
  ]);

  const verticalEdge = Object.values(state.edges).find((edge) => edge.x1 === edge.x2);
  assert.ok(verticalEdge, 'expected the hex grid to contain a vertical road edge');
  verticalEdge.roadPlayerId = 'p1';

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

  const roadLine = markup.match(
    new RegExp(`<line x1="${verticalEdge.x1}" y1="${verticalEdge.y1}" x2="${verticalEdge.x2}" y2="${verticalEdge.y2}" stroke="#C83E37"`)
  );
  assert.ok(roadLine, 'expected the vertical road to be rendered in the player color');

  const roadGroupStart = markup.lastIndexOf('<g', roadLine.index);
  const roadGroupTag = markup.slice(roadGroupStart, markup.indexOf('>', roadGroupStart) + 1);
  assert.doesNotMatch(
    roadGroupTag,
    /filter="url\(#softShadow\)"/,
    'a zero-width vertical road group must not use an objectBoundingBox filter'
  );
});
