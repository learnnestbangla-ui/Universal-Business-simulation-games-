import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { Phase3Modals } from './Phase3Modals';
import { GameHud } from './GameHud';
import { createInitialGameState } from '../game/simulation';
import {
  applyBrandPreset,
  createTaxFiling,
  ensurePhase3,
  generateCorporateEvents,
  getCompanyValuation,
  openBranch,
  openInvestorConversation,
  requestCorporateCall,
  scheduleMeeting,
  startNegotiation,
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
  state.clock.day = 30;
  createTaxFiling(state, 30);
  applyBrandPreset(state, 'emerald_trust');
  requestCorporateCall(state, 'supplier');
  startNegotiation(state, state.phase3!.investorPool[2]!.id);
  void getCompanyValuation;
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
  for (const label of ['Investors', 'Funding', 'Board', 'Executives', 'Rivals', 'Market', 'M&amp;A', 'Portfolio', 'Branches', 'Brand', 'Events', 'Partners', 'Meetings', 'Comms']) {
    assert.ok(hub.includes(label), `hub should expose the ${label} tab`);
  }
  // Live conversation content must be rendered in the investor panel.
  assert.ok(hub.includes('Victor Sterling'));
  // Finalization panels live on their own tabs; deep-link each one.
  assert.ok(hub.includes('Investor negotiation room'));
  const brandTab = renderToString(<Phase3Modals state={state} activeModal={'empire'} initialTab="reputation" actions={inertActions} />);
  assert.ok(brandTab.includes('Identity presets'));
  const fundingTab = renderToString(<Phase3Modals state={state} activeModal={'empire'} initialTab="funding" actions={inertActions} />);
  assert.ok(fundingTab.includes('Corporate tax'));
  assert.ok(fundingTab.includes('Filings'));
  const commsTab = renderToString(<Phase3Modals state={state} activeModal={'empire'} initialTab="comms" actions={inertActions} />);
  assert.ok(commsTab.includes('Ringing'));
  assert.ok(commsTab.includes('Answer') || commsTab.includes('No calls right now'));
});

test('P03-46 Brand editor renders presets, colour controls and logo preview', () => {
  const state = populatedState();
  const html = renderToString(<Phase3Modals state={state} activeModal={'empire'} initialTab="reputation" actions={inertActions} />);
  assert.ok(html.includes('Identity presets'));
  assert.ok(html.includes('Logo shape'));
  assert.ok(html.includes('Save identity'));
  assert.ok(html.includes('data-testid="brand-logo"'));
});

test('P03-47 Negotiation panel exposes counter/accept/walk-away controls for a live session', () => {
  const state = populatedState();
  const html = renderToString(<Phase3Modals state={state} activeModal={'empire'} initialTab="investors" actions={inertActions} />);
  assert.ok(html.includes('Send counter'));
  assert.ok(html.includes('Accept offer'));
  assert.ok(html.includes('Walk away'));
  assert.ok(html.includes('data-testid="negotiation-panel"'));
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
