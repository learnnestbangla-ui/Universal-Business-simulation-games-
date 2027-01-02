/* Office Empire — Missions, achievements, research, events & special features */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util, E = OE.economy, S = OE.state, B = OE.business;

  function missionValue(s, stat) { return S.getStateStats(s)[stat] || 0; }
  function missionProgress(s, m) {
    if (m.cat === 'Daily' || m.cat === 'Weekly') {
      const key = (m.cat === 'Daily' ? 'd_' : 'w_') + m.stat;
      return Math.min(m.target, s.missions.progress[key] || 0);
    }
    return Math.min(m.target, missionValue(s, m.stat));
  }
  function tickMissions(s) {
    const now = Date.now();
    if (now >= s.missions.resetAt) { s.missions.progress = {}; s.missions.resetAt = now + 86400 * 1000; }
    if (now >= s.missions.weekResetAt) { s.missions.progress = {}; s.missions.weekResetAt = now + 7 * 86400 * 1000; }
    for (const m of C.MISSIONS) {
      if (m.cat === 'Daily' || m.cat === 'Weekly') {
        const key = (m.cat === 'Daily' ? 'd_' : 'w_') + m.stat;
        s.missions.progress[key] = Math.max(s.missions.progress[key] || 0, Math.min(m.target, missionValue(s, m.stat)));
      }
      if (!s.missions.claimed[m.id] && missionProgress(s, m) >= m.target) OE.bus.emit('missionReady', m);
    }
    for (const a of C.ACHIEVEMENTS) {
      if (!s.achievements.unlocked[a.id] && (S.getStateStats(s)[a.stat] || 0) >= a.target) {
        s.achievements.unlocked[a.id] = true;
        grantReward(s, a.reward, 'achievement');
        OE.bus.emit('achievementUnlocked', a);
      }
    }
  }
  function grantReward(s, reward, reason) {
    reward = reward || {};
    if (reward.money) E.credit(s, reward.money, 'Reward: ' + (reason || 'bonus'), 'reward');
    if (reward.xp) E.addXp(s, reward.xp);
    if (reward.gems) E.addGems(s, reward.gems, reason || '');
    if (reward.energy) s.player.energy = Math.min(s.player.maxEnergy, s.player.energy + reward.energy);
  }
  function claimMission(s, id) {
    const m = C.MISSIONS.find(x => x.id === id);
    if (!m) return { ok: false, reason: 'Mission not found' };
    if (s.missions.claimed[id]) return { ok: false, reason: 'Already claimed' };
    if (missionProgress(s, m) < m.target) return { ok: false, reason: 'Not complete yet' };
    s.missions.claimed[id] = true;
    s.stats.missionsClaimed++;
    grantReward(s, m.reward, m.title);
    OE.bus.emit('missionClaimed', m);
    return { ok: true, reward: m.reward };
  }

  function startResearch(s, id) {
    if (s.research.active) return { ok: false, reason: 'Research already in progress' };
    const tech = C.RESEARCH.find(t => t.id === id);
    if (!tech) return { ok: false, reason: 'Unknown technology' };
    if (s.research.completed[id]) return { ok: false, reason: 'Already researched' };
    if (!tech.req.every(r => s.research.completed[r])) return { ok: false, reason: 'Missing prerequisite technology' };
    if (!E.spend(s, tech.cost, tech.gems || 0, 'Research: ' + tech.name, 'research')) return { ok: false, reason: 'Not enough resources' };
    const lab = s.rooms.some(r => r.type === 'lab');
    const duration = tech.time * (lab ? 0.8 : 1);
    s.research.active = { id, start: s.clock.elapsed, ends: s.clock.elapsed + duration, duration };
    return { ok: true };
  }
  function tickResearch(s) {
    const a = s.research.active;
    if (!a || s.clock.elapsed < a.ends) return;
    const tech = C.RESEARCH.find(t => t.id === a.id);
    s.research.completed[a.id] = true;
    s.research.active = null;
    s.stats.researchDone++;
    E.addXp(s, 120);
    OE.bus.emit('researchCompleted', tech);
    OE.bus.emit('notify', { title: 'Research Complete', body: tech.name + ' unlocked: ' + tech.desc, kind: 'success' });
  }

  function unlockDistrict(s, id) {
    const d = C.DISTRICTS.find(x => x.id === id);
    if (!d) return { ok: false, reason: 'Unknown district' };
    if (s.world.unlocked.includes(id)) return { ok: true, already: true };
    if (s.player.level < d.unlockLevel) return { ok: false, reason: 'Requires player Lv.' + d.unlockLevel };
    if (d.req && !s.world.buildings.some(b => b.type === d.req && b.built)) return { ok: false, reason: 'Requires a ' + (C.BUILDINGS.find(b => b.id === d.req) || {}).name };
    if (!E.spend(s, d.cost, 0, 'Unlock ' + d.name, 'expansion')) return { ok: false, reason: 'Not enough cash' };
    s.world.unlocked.push(id); s.world.district = id;
    s.stats.districtsUnlocked = s.world.unlocked.length;
    E.addXp(s, 150);
    OE.bus.emit('districtUnlocked', d);
    return { ok: true };
  }
  function setDistrict(s, id) {
    if (!s.world.unlocked.includes(id)) return unlockDistrict(s, id);
    s.world.district = id; return { ok: true };
  }

  function upgradePower(s) {
    if (s.player.powerLevel >= 10) return { ok: false, reason: 'Max power level' };
    const cost = 30000 * s.player.powerLevel;
    if (!E.spend(s, cost, 0, 'Power Room Gen ' + (s.player.powerLevel + 1), 'upgrade')) return { ok: false, reason: 'Not enough cash' };
    s.player.powerLevel++;
    s.player.maxEnergy += 10; s.player.energy = s.player.maxEnergy;
    return { ok: true };
  }
  function upgradeManagerOffice(s) {
    if (s.player.managerOfficeLevel >= 5) return { ok: false, reason: 'Max manager office level' };
    const cost = 50000 * s.player.managerOfficeLevel;
    if (!E.spend(s, cost, 0, 'Manager Office Lv.' + (s.player.managerOfficeLevel + 1), 'upgrade')) return { ok: false, reason: 'Not enough cash' };
    s.player.managerOfficeLevel++;
    return { ok: true };
  }

  function spin(s) {
    const now = Date.now();
    if (s.player.spin.tickets < 1 && now < s.player.spin.freeAt) return { ok: false, reason: 'Free spin not ready' };
    if (s.player.spin.tickets > 0) s.player.spin.tickets--;
    else s.player.spin.freeAt = now + 15 * 60 * 1000;
    const r = U.makeRng(s.rngSeed + s.stats.spins * 997 + now);
    const reward = U.pick(r, C.SPIN_REWARDS);
    grantReward(s, { [reward.kind]: reward.value }, 'Lucky Spin');
    s.stats.spins++;
    s.player.spin.lastReward = reward;
    OE.bus.emit('spinResult', reward);
    return { ok: true, reward };
  }
  function buySpinTicket(s) {
    if (!E.spend(s, 8000, 0, 'Lucky Spin ticket', 'shop')) return { ok: false, reason: 'Not enough cash' };
    s.player.spin.tickets++;
    return { ok: true };
  }
  function collectPiggy(s) {
    const gems = s.player.piggy.gems;
    if (gems <= 0) return { ok: false, reason: 'Piggy Bank is empty' };
    s.player.piggy.gems = 0;
    s.player.piggy.level++;
    s.player.piggy.cap = 350 + (s.player.piggy.level - 1) * 50;
    E.addGems(s, gems, 'Piggy Bank');
    return { ok: true, gems };
  }
  function addPiggyGems(s, amount) {
    const room = s.player.piggy.cap - s.player.piggy.gems;
    const add = Math.min(room, amount);
    s.player.piggy.gems += add;
    return add;
  }
  function claimFreeGems(s) {
    const now = Date.now();
    if (now < s.player.freeGemsAt) return { ok: false, reason: 'Free gems not ready' };
    s.player.freeGemsAt = now + 4 * 3600 * 1000;
    E.addGems(s, 10, 'Free Daily Gems');
    s.stats.shopPurchases++;
    return { ok: true, gems: 10 };
  }
  function buyGemPack(s, id) {
    const pack = C.GEM_PACKS.find(p => p.id === id);
    if (!pack) return { ok: false, reason: 'Pack not found' };
    if (pack.id === 'free_daily') return claimFreeGems(s);
    if (!E.spend(s, pack.cost, 0, 'Gems x' + pack.gems, 'shop')) return { ok: false, reason: 'Not enough cash' };
    E.addGems(s, pack.gems, pack.name);
    s.stats.shopPurchases++;
    return { ok: true };
  }

  function triggerEvent(s, forceId) {
    if (s.events.active && !forceId) return null;
    const r = U.makeRng(s.rngSeed + Math.floor(s.clock.elapsed) * 31 + s.events.log.length);
    const candidates = C.EVENTS.filter(e => e.id !== s.events.lastId);
    const ev = forceId ? C.EVENTS.find(e => e.id === forceId) : U.pick(r, candidates);
    if (!ev) return null;
    s.events.active = { id: ev.id, at: s.clock.elapsed, choices: [] };
    s.events.lastId = ev.id;
    s.events.nextAt = s.clock.elapsed + 150 + r() * 120;
    OE.bus.emit('eventTriggered', ev);
    return ev;
  }
  function resolveEvent(s, choice) {
    const a = s.events.active;
    if (!a) return { ok: false, reason: 'No active event' };
    const ev = C.EVENTS.find(e => e.id === a.id);
    const co = B.activeCompany(s);
    let message = '';
    if (ev.id === 'angel') {
      if (choice === 'accept') {
        const amount = Math.round((2500 + s.player.level * 1200 + co.revenue * 0.05) * (1 + ev.scale));
        E.credit(s, amount, 'Angel Investment', 'investment');
        message = 'Investor wired ' + U.fmtMoney(amount) + ' to your account!';
      }
    } else if (ev.id === 'equipment') {
      const cost = Math.round(800 + s.player.level * 250 + s.player.totalEarned * ev.scale * 0.02);
      if (choice === 'repair') { E.spend(s, cost, 0, 'Equipment repairs', 'upkeep'); message = 'Servers repaired for ' + U.fmtMoney(cost) + '.'; }
      else { s.events.boostUntil = s.clock.elapsed + 60; s.events.boostMult = 0.7; message = 'Output reduced to 70% until repairs are made.'; }
    } else if (ev.id === 'resign') {
      const e = s.employees.find(x => x.status === 'active');
      if (choice === 'bonus' && e) {
        const cost = Math.round(e.salary * 0.8);
        if (E.spend(s, cost, 0, 'Retention bonus: ' + e.name, 'payroll')) { e.loyalty = Math.min(100, e.loyalty + 20); e.happiness = Math.min(100, e.happiness + 15); message = e.name + ' stays with the team!'; }
        else message = 'Not enough cash for the retention bonus.';
      } else if (e) {
        EMP.fire(s, e.id); message = e.name + ' has resigned. Hire a replacement soon.';
      }
    } else if (ev.id === 'market') {
      if (choice === 'invest') {
        const cost = Math.round(3000 + s.player.level * 500);
        if (E.spend(s, cost, 0, 'Market campaign', 'marketing')) { s.events.boostUntil = s.clock.elapsed + 120; s.events.boostMult = 1.5; message = 'Revenue boosted +50% for 2 minutes!'; }
      } else { s.events.boostUntil = s.clock.elapsed + 60; s.events.boostMult = 1.25; message = 'Revenue boosted +25% for 1 minute.'; }
    } else if (ev.id === 'contract') {
      if (choice === 'accept') {
        const offer = offers(s)[0];
        if (offer) { B.acceptProject(s, offer); message = 'Signed rush contract: ' + offer.name + '!'; }
      } else message = 'You declined the VIP contract.';
    } else if (ev.id === 'competition') {
      const cost = Math.round(2000 + s.player.level * 400);
      if (choice === 'marketing' && E.spend(s, cost, 0, 'Defensive marketing', 'marketing')) { if (co) co.reputation = Math.min(100, co.reputation + 3); message = 'Reputation defended!'; }
      else if (co) { co.reputation = Math.max(0, co.reputation - 4); message = 'Reputation dropped by 4 due to competitor pricing.'; }
    }
    s.events.log.unshift({ title: ev.title, message, at: s.clock.elapsed });
    if (s.events.log.length > 30) s.events.log.length = 30;
    s.events.active = null;
    OE.bus.emit('notify', { title: ev.title, body: message, kind: ev.positive ? 'success' : 'danger' });
    return { ok: true, message };
  }
  function tickEvents(s) {
    if (!s.events.active && s.clock.elapsed >= s.events.nextAt) triggerEvent(s);
    if (s.events.boostUntil && s.clock.elapsed > s.events.boostUntil) { s.events.boostUntil = 0; s.events.boostMult = 1; }
    // Piggy bank fills from shop purchases (addPiggyGems called on purchase)
  }
  function notify(s, title, body, kind) {
    s.notifications.unshift({ id: U.uid('n'), title, body, kind: kind || 'info', at: s.clock.elapsed, read: false });
    if (s.notifications.length > 40) s.notifications.length = 40;
    OE.bus.emit('notification', s.notifications[0]);
  }

  OE.progression = {
    missionProgress, tickMissions, claimMission, grantReward, startResearch, tickResearch,
    unlockDistrict, setDistrict, upgradePower, upgradeManagerOffice,
    spin, buySpinTicket, collectPiggy, addPiggyGems, claimFreeGems, buyGemPack,
    triggerEvent, resolveEvent, tickEvents, notify
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
