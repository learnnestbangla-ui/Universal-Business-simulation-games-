import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { Phase3Modals } from './Phase3Modals';
import { GameHud } from './GameHud';
import { createInitialGameState } from '../game/simulation';
import {
  ensurePhase3,
  generateCorporateEvents,
  openBranch,
  openInvestorConversation,
  scheduleMeeting,
} from '../game/phase3';
import type { GameState } from '../game/types';

const noop = () => {};
const inertActions = new Proxy({}, { get: () => noop }) as never;

function populatedState(): GameState {
  const state = createInitialGameState();
  ensurePhase3(state);
  state.cash = 500000;
  openInvestorConversation(state, 'invp_1');
  openBranch(state, 'local');
  scheduleMeeting(state, 'executive');
  generateCorporateEvents(state);
  return state;
}

test('P03-41 CEO Office and Corporate Hub panels render from live state', () => {
  const state = populatedState();
  const ceo = renderToString(<Phase3Modals state={state} activeModal={'ceo'} actions={inertActions} />);
  assert.ok(ceo.includes('CEO Office'));
  assert.ok(ceo.includes('Decision History'));
  assert.ok(ceo.includes('Leadership') || ceo.includes('Strategy'));
  const hub = renderToString(<Phase3Modals state={state} activeModal={'empire'} actions={inertActions} />);
  assert.ok(hub.includes('Corporate Hub'));
  for (const label of ['Investors', 'Funding', 'Board', 'Executives', 'Rivals', 'Market', 'M&amp;A', 'Portfolio', 'Branches', 'Brand', 'Events', 'Partners', 'Meetings']) {
    assert.ok(hub.includes(label), `hub should expose the ${label} tab`);
  }
  // Live conversation content must be rendered in the investor panel.
  assert.ok(hub.includes('Victor Sterling'));
});

test('P03-42 HUD exposes the CEO / Empire entry points with live alert badges', () => {
  const state = populatedState();
  const html = renderToString(
    <GameHud
      state={state}
      activeModal={'none'}
      onSwitchFloor={noop}
      onOpenModal={noop}
      onSetSpeed={noop}
      onZoom={noop}
      onResetCam={noop}
      onPause={noop}
    />
  );
  assert.ok(html.includes('Empire'));
  assert.ok(html.includes('CEO'));
  assert.ok(html.includes('Corporate Hub'));
});
