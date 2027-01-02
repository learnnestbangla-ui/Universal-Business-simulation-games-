/* Office Empire — Simulation engine, fixed timestep & service wiring */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util, E = OE.economy, W = OE.world, EMP = OE.employees, B = OE.business, P = OE.progression, SAVE = OE.save, S = OE.state;

  OE.bus = new U.EventBus();
  OE.now = () => (OE.game && OE.game.state ? OE.game.state.clock.elapsed : Date.now() / 1000);

  class Game {
    constructor(state) {
      this.state = state || S.createNewGame();
      this.acc = 0;
      this.aiAcc = 0;
      this.saveAcc = 0;
      this.missionAcc = 0;
      this.rates = E.computeRates(this.state);
      this.lastDay = 1;
      this.listeners = [];
    }
    step(dt) {
      const s = this.state;
      if (s.clock.paused) return;
      dt = Math.min(dt, 0.5) * (s.clock.speed || 1);
      s.clock.elapsed += dt;
      s.clock.lastWall = Date.now();
      W.tickConstruction(s);
      this.rates = E.accrue(s, dt);
      W.tickRooms(s, dt);
      EMP.tickTraining(s);
      B.tickProjects(s, dt);
      P.tickResearch(s);
      P.tickEvents(s);
      this.aiAcc += dt;
      if (this.aiAcc >= C.AI_INTERVAL) { EMP.tickAI(s, this.aiAcc); this.aiAcc = 0; }
      this.missionAcc += dt;
      if (this.missionAcc >= 2) { P.tickMissions(s); this.missionAcc = 0; }
      const day = Math.floor(s.clock.elapsed / C.DAY_SECONDS) + 1;
      if (day > this.lastDay) { E.snapshotDaily(s); this.lastDay = day; }
      this.saveAcc += dt;
      if (this.saveAcc >= C.AUTOSAVE_SECONDS) { this.saveAcc = 0; SAVE.save(s, { silent: true }); }
    }
    advance(seconds, stepSize) {
      const dt = stepSize || C.TICK_SECONDS;
      let left = Math.max(0, seconds);
      while (left > 0) { const d = Math.min(dt, left); this.step(d); left -= d; }
      return this.state.clock.elapsed;
    }
    save(opts) { return SAVE.save(this.state, opts); }
    setPaused(v) { this.state.clock.paused = !!v; OE.bus.emit('pauseChanged', !!v); }
    destroy() { this.listeners.forEach(f => f()); this.listeners = []; }
  }

  function createGame(state) { if (OE.game) OE.game.destroy(); OE.game = new Game(state); return OE.game; }
  OE.createGame = createGame;
  OE.Game = Game;

  // Shared notification helper bound to state
  OE.notify = (title, body, kind) => { if (OE.game) P.notify(OE.game.state, title, body, kind); };
  OE.bus.on('notify', n => { if (OE.game) P.notify(OE.game.state, n.title, n.body, n.kind); });

  // Piggy bank gems on shop purchases
  OE.bus.on('purchase', () => {
    if (!OE.game) return;
    const s = OE.game.state;
    P.addPiggyGems(s, 2 + Math.floor(s.player.level / 5));
  });

  OE.engine = { Game, createGame };
})(typeof globalThis !== 'undefined' ? globalThis : this);
