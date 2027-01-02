/* Office Empire — Economy, transactions, XP & financial reporting */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util;
  const MAX_TX = 300;

  function logTx(s, amount, reason, category, companyId) {
    s.economy.transactions.unshift({
      id: U.uid('tx'), at: s.clock.elapsed, day: Math.floor(s.clock.elapsed / C.DAY_SECONDS) + 1,
      amount, reason, category, companyId: companyId || s.activeCompanyId
    });
    if (s.economy.transactions.length > MAX_TX) s.economy.transactions.length = MAX_TX;
  }

  function credit(s, amount, reason, category, companyId, opts) {
    amount = Math.round(Number(amount) || 0);
    if (amount <= 0) return false;
    if (opts && opts.ref && s.economy.transactions.some(t => t.ref === opts.ref)) return false;
    s.player.money += amount;
    s.player.totalEarned += amount;
    s.economy.todayIncome += amount;
    s.economy.weekIncome += amount;
    s.economy.totalIncome += amount;
    s.economy.cycleIncome += amount;
    const co = s.companies.find(c => c.id === (companyId || s.activeCompanyId));
    if (co) { co.revenue += amount; co.profit = co.revenue - co.expenses; }
    logTx(s, amount, reason, category || 'income', companyId);
    if (opts && opts.ref) s.economy.transactions[0].ref = opts.ref;
    return true;
  }

  function debit(s, amount, reason, category, companyId, opts) {
    amount = Math.round(Number(amount) || 0);
    if (amount <= 0) return false;
    if (opts && opts.ref && s.economy.transactions.some(t => t.ref === opts.ref)) return false;
    if (!opts || !opts.allowDebt) {
      if (s.player.money < amount) return false;
    }
    s.player.money -= amount;
    s.player.totalSpent += amount;
    s.economy.todayExpense += amount;
    s.economy.weekExpense += amount;
    s.economy.totalExpense += amount;
    s.economy.cycleExpense += amount;
    const co = s.companies.find(c => c.id === (companyId || s.activeCompanyId));
    if (co) { co.expenses += amount; co.profit = co.revenue - co.expenses; }
    logTx(s, -amount, reason, category || 'expense', companyId);
    if (opts && opts.ref) s.economy.transactions[0].ref = opts.ref;
    return true;
  }

  function canAfford(s, money, gems) {
    return s.player.money >= (money || 0) && s.player.gems >= (gems || 0);
  }

  function spend(s, money, gems, reason, category, opts) {
    if (!canAfford(s, money, gems)) return false;
    if (money > 0) debit(s, money, reason, category, null, opts);
    if (gems > 0) s.player.gems -= gems;
    return true;
  }

  function addGems(s, amount, reason) {
    amount = Math.round(amount || 0);
    if (amount === 0) return;
    s.player.gems = Math.max(0, s.player.gems + amount);
    if (amount > 0) OE.bus.emit('toast', { text: '+' + amount + ' 💎 ' + (reason || ''), kind: 'gem' });
  }

  function addXp(s, amount) {
    amount = Math.round(amount || 0);
    if (amount <= 0) return;
    s.player.xp += amount;
    let leveled = 0;
    const need = () => 500 + s.player.level * 250;
    while (s.player.xp >= need()) {
      s.player.xp -= need();
      s.player.level++;
      s.player.maxEnergy += 5;
      s.player.energy = s.player.maxEnergy;
      leveled++;
    }
    if (leveled) {
      s.stats.counters.levelUp = (s.stats.counters.levelUp || 0) + leveled;
      OE.bus.emit('levelUp', { level: s.player.level });
    }
  }

  function researchBonus(s, id) { return !!s.research.completed[id]; }

  function roomRevenue(s, room) {
    const def = C.ROOM_TYPES.find(r => r.id === room.type) || C.ROOM_TYPES[0];
    let base = 2.2 + room.level * 1.2;
    for (const f of room.furniture) {
      const fd = C.FURNITURE.find(x => x.id === f.type);
      if (fd) base += fd.income * (1 + (f.level - 1) * 0.35) * (0.4 + 0.6 * (f.condition / 100));
    }
    let prod = 0;
    for (const eid of room.employees) {
      const e = s.employees.find(x => x.id === eid && x.status === 'active');
      if (e) prod += (0.5 + e.productivity / 100) * (0.6 + e.skills[def.cat === 'Work' ? 'Programming' : 'Management'] / 200);
    }
    let mult = 1;
    if (researchBonus(s, 'office_automation')) mult *= 1.15;
    if (researchBonus(s, 'artificial_intelligence')) mult *= 1.35;
    if (researchBonus(s, 'financial_tech') && room.type === 'finance') mult *= 1.2;
    if (researchBonus(s, 'manufacturing_tech') && room.type === 'design') mult *= 1.25;
    if (s.player.managerOfficeLevel > 1 && room.type !== 'ceo') mult *= 1 + (s.player.managerOfficeLevel - 1) * 0.08;
    if (s.events.boostUntil > s.clock.elapsed) mult *= s.events.boostMult;
    // Facility requirement penalty: rooms need desks to operate efficiently
    const desks = room.furniture.filter(f => {
      const fd = C.FURNITURE.find(x => x.id === f.type); return fd && fd.tag === 'Desk';
    }).length;
    const need = room.type === 'office' || room.type === 'development' ? Math.min(4, Math.max(1, room.employees.length)) : 1;
    if (desks < need) mult *= Math.max(0.25, 0.35 + 0.65 * (desks / need));
    return Math.max(0, base * (1 + prod * 0.6) * mult * (0.7 + room.mood / 300));
  }

  function computeRates(s) {
    let gross = 0, wages = 0, upkeep = 0, assets = s.player.money;
    const breakdown = [];
    for (const r of s.rooms) {
      const rev = roomRevenue(s, r);
      r.revenue = rev;
      gross += rev;
      breakdown.push({ id: r.id, name: r.name, type: r.type, amount: rev, icon: C.ROOM_TYPES.find(t => t.id === r.type).icon });
      assets += r.valuation || 0;
    }
    for (const e of s.employees) if (e.status === 'active') wages += e.salary / 360; // salary per 10s cycle (1 day=180s -> 18 cycles)
    for (const b of s.world.buildings) {
      if (!b.built) continue;
      const def = C.BUILDINGS.find(x => x.id === b.type);
      upkeep += (def ? def.upkeep : 100) / 360 * (1 + (b.level - 1) * 0.4);
      assets += (def ? def.cost : 0) * (1 + (b.level - 1) * 0.5);
    }
    for (const f of Object.keys(s.inventory)) {
      const fd = C.FURNITURE.find(x => x.id === f);
      if (fd) assets += fd.cost * s.inventory[f];
    }
    for (const f of s.rooms.flatMap(r => r.furniture)) {
      const fd = C.FURNITURE.find(x => x.id === f.type);
      if (fd) assets += fd.cost * 0.7;
    }
    let expense = wages + upkeep;
    if (researchBonus(s, 'business_analytics')) expense *= 0.92;
    const net = gross - expense;
    return {
      gross, wages, upkeep, expense, net, assets,
      liabilities: 0, netWorth: assets, breakdown,
      incomePerCycle: Math.round(gross * C.INCOME_CYCLE),
      expensePerCycle: Math.round(expense * C.INCOME_CYCLE),
      netPerCycle: Math.round(net * C.INCOME_CYCLE)
    };
  }

  // Income is credited gradually in small real transactions so balance always matches displayed rate
  function accrue(s, dt) {
    const rates = computeRates(s);
    const inc = rates.gross * dt;
    const exp = rates.expense * dt;
    if (inc > 0) credit(s, inc, 'Office operations', 'operations', null, { silent: true });
    if (exp > 0) debit(s, exp, 'Salaries & maintenance', 'upkeep', null, { silent: true, allowDebt: true });
    return rates;
  }

  function snapshotDaily(s) {
    const rates = computeRates(s);
    const day = Math.floor(s.clock.elapsed / C.DAY_SECONDS) + 1;
    s.economy.chart.push({ day, income: Math.round(s.economy.todayIncome), expense: Math.round(s.economy.todayExpense), netWorth: Math.round(rates.netWorth) });
    if (s.economy.chart.length > 30) s.economy.chart.shift();
    s.economy.todayIncome = 0; s.economy.todayExpense = 0;
    if (day % 7 === 0) { s.economy.weekIncome = 0; s.economy.weekExpense = 0; }
    for (const co of s.companies) {
      co.history.push({ day, revenue: Math.round(co.revenue), expenses: Math.round(co.expenses), profit: Math.round(co.profit) });
      if (co.history.length > 20) co.history.shift();
    }
  }

  OE.economy = { credit, debit, spend, canAfford, addGems, addXp, computeRates, roomRevenue, accrue, snapshotDaily, researchBonus };
})(typeof globalThis !== 'undefined' ? globalThis : this);
