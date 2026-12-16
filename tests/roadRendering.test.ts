import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NewfoundlandBoard } from '../src/components/NewfoundlandBoard.tsx';
import { createInitialGameState } from '../src/shared/catanRules.ts';

test('renders a built vertical setup road with non-zero geometry and no SVG filter', () => {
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

  const roadRect = markup.match(
    new RegExp(
      `<rect[^>]*data-testid="built-road-${verticalEdge.id}"[^>]*width="([^"]+)"[^>]*height="([^"]+)"`
    )
  );
  assert.ok(roadRect, 'expected the vertical road to render as a measured rect');
  assert.ok(Number(roadRect[1]) > 0 && Number(roadRect[2]) > 0, 'road geometry must be non-zero');

  const roadGroupStart = markup.lastIndexOf('<g', roadRect.index);
  const roadGroupTag = markup.slice(roadGroupStart, markup.indexOf('>', roadGroupStart) + 1);
  assert.doesNotMatch(
    roadGroupTag,
    /filter="url\(#softShadow\)"/,
    'a vertical road group must not use an objectBoundingBox filter'
  );
  assert.match(markup, /fill="#C83E37"[^>]*data-testid="built-road-|data-testid="built-road-[^"]*"[^>]*fill="#C83E37"/);
});
