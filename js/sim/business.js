/* Office Empire — Companies, departments, projects & client contracts */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util, E = OE.economy, S = OE.state, EMP = OE.employees;

  function activeCompany(s) { return s.companies.find(c => c.id === s.activeCompanyId) || s.companies[0]; }
  function createCompany(s, typeId, name) {
    const def = C.COMPANY_TYPES.find(t => t.id === typeId);
    if (!def) return { ok: false, reason: 'Unknown sector' };
    const cost = 20000 + s.companies.length * 15000;
    if (s.companies.length >= 10) return { ok: false, reason: 'Maximum 10 companies' };
    if (!E.spend(s, cost, 0, 'Establish ' + (name || def.name), 'business')) return { ok: false, reason: 'Not enough cash' };
    const co = S.makeCompany(U.makeRng(s.rngSeed + s.companies.length * 53), typeId, name, s.clock.elapsed);
    s.companies.push(co); s.activeCompanyId = co.id;
    E.addXp(s, 120);
    OE.bus.emit('newCompany', co);
    return { ok: true, company: co, cost };
  }
  function switchCompany(s, id) {
    if (!s.companies.some(c => c.id === id)) return { ok: false, reason: 'Company not found' };
    s.activeCompanyId = id;
    return { ok: true };
  }
  function upgradeCompany(s, id) {
    const co = s.companies.find(c => c.id === id);
    if (!co) return { ok: false, reason: 'Not found' };
    if (co.upgradeLevel >= 10) return { ok: false, reason: 'Max company level' };
    const cost = 8000 * co.upgradeLevel * co.upgradeLevel;
    if (!E.spend(s, cost, 0, 'Upgrade ' + co.name, 'business')) return { ok: false, reason: 'Not enough cash' };
    co.upgradeLevel++; co.level++; co.reputation = Math.min(100, co.reputation + 5);
    E.addXp(s, 60 * co.upgradeLevel);
    return { ok: true };
  }
  function upgradeDepartment(s, companyId, deptId) {
    const co = s.companies.find(c => c.id === companyId);
    const d = co && co.departments.find(x => x.id === deptId);
    if (!d) return { ok: false, reason: 'Department not found' };
    if (d.level >= 5) return { ok: false, reason: 'Max department level' };
    const cost = 5000 * d.level;
    if (!E.spend(s, cost, 0, 'Upgrade ' + d.name + ' dept', 'business')) return { ok: false, reason: 'Not enough cash' };
    d.level++;
    for (const e of s.employees) if (e.dept === deptId && e.companyId === co.id) e.productivity = U.clamp(e.productivity + 5, 0, 100);
    return { ok: true };
  }

  function offers(s) {
    const co = activeCompany(s);
    const level = s.player.level;
    const rep = co ? co.reputation : 0;
    const seed = U.makeRng(s.rngSeed + Math.floor(s.clock.elapsed / 60) * 131 + (s.stats.counters.offerRoll || 0) * 17);
    return C.PROJECT_TEMPLATES.filter(t => level >= Math.floor(C.PROJECT_TEMPLATES.indexOf(t) / 2) + 1 || rep > 40)
      .slice(0, 6)
      .map((t, i) => {
        const client = C.CLIENTS[Math.floor(seed() * C.CLIENTS.length)];
        const payMult = 1 + (rep / 100) * 0.35 + (E.researchBonus(s, 'marketing_tech') ? 0.15 : 0);
        return {
          templateId: t.id, name: t.name, client, type: t.type,
          reward: Math.round(t.reward * payMult), xp: t.xp, rep: t.rep,
          work: t.work, deadline: t.deadline, minSkill: t.minSkill, dept: t.dept,
          icon: (C.COMPANY_TYPES.find(c => c.id === t.type) || {}).icon || '📄'
        };
      });
  }
  function acceptProject(s, offer) {
    const active = s.projects.filter(p => p.status === 'active').length;
    if (active >= 4) return { ok: false, reason: 'Max 4 active projects' };
    const co = activeCompany(s);
    if (!co) return { ok: false, reason: 'No company' };
    const p = {
      id: U.uid('prj'), templateId: offer.templateId, name: offer.name, client: offer.client,
      companyId: co.id, reward: offer.reward, xp: offer.xp, rep: offer.rep,
      work: offer.work, progress: 0, deadline: offer.deadline,
      minSkill: offer.minSkill, dept: offer.dept, icon: offer.icon,
      assigned: [], status: 'active', startedAt: s.clock.elapsed, satisfaction: 100
    };
    s.projects.push(p);
    // Auto-assign up to 3 best matching free employees
    const pool = s.employees.filter(e => e.status === 'active' && e.companyId === co.id)
      .sort((a, b) => (b.skills.Programming + b.skills.Design + b.productivity) - (a.skills.Programming + a.skills.Design + a.productivity));
    for (const e of pool.slice(0, 3)) p.assigned.push(e.id);
    OE.bus.emit('projectAccepted', p);
    return { ok: true, project: p };
  }
  function toggleAssignment(s, projectId, empId) {
    const p = s.projects.find(x => x.id === projectId && x.status === 'active');
    if (!p) return { ok: false, reason: 'Project not active' };
    const i = p.assigned.indexOf(empId);
    if (i >= 0) p.assigned.splice(i, 1);
    else {
      if (p.assigned.length >= 6) return { ok: false, reason: 'Team is full' };
      p.assigned.push(empId);
    }
    return { ok: true };
  }
  function cancelProject(s, id) {
    const p = s.projects.find(x => x.id === id && x.status === 'active');
    if (!p) return { ok: false, reason: 'Project not found' };
    p.status = 'cancelled';
    const co = s.companies.find(c => c.id === p.companyId);
    if (co) co.reputation = Math.max(0, co.reputation - 4);
    const penalty = Math.round(p.reward * 0.1);
    if (penalty > 0) E.debit(s, penalty, 'Cancellation fee: ' + p.name, 'penalty', p.companyId, { allowDebt: true });
    return { ok: true, penalty };
  }
  function tickProjects(s, dt) {
    const conf = s.rooms.some(r => r.type === 'conference');
    for (const p of s.projects) {
      if (p.status !== 'active') continue;
      let power = 0;
      for (const eid of p.assigned) {
        const e = s.employees.find(x => x.id === eid && x.status === 'active');
        if (!e) continue;
        const primary = e.dept === p.dept ? 1.25 : 0.85;
        const skill = ((e.skills.Programming + e.skills.Design + e.skills.Management) / 3) / 100;
        power += (e.productivity / 100) * (0.6 + skill) * primary * (0.5 + e.energy / 200);
      }
      let speed = 1 + power * 0.55;
      if (conf) speed *= 1.2;
      if (E.researchBonus(s, 'communication_tech')) speed *= 1.15;
      if (E.researchBonus(s, 'business_analytics')) speed *= 1.12;
      p.progress = Math.min(p.work, p.progress + dt * speed * (1.6 + s.player.level * 0.06));
      if (p.progress >= p.work) {
        p.status = 'completed'; p.completedAt = s.clock.elapsed;
        const co = s.companies.find(c => c.id === p.companyId);
        const bonus = E.researchBonus(s, 'business_analytics') ? 1.12 : 1;
        const payout = Math.round(p.reward * bonus);
        E.credit(s, payout, 'Project: ' + p.name, 'project', p.companyId);
        E.addXp(s, p.xp);
        if (co) {
          co.reputation = Math.min(100, co.reputation + p.rep);
          co.satisfaction = Math.min(100, co.satisfaction + 2);
        }
        s.stats.projectsCompleted++;
        for (const eid of p.assigned) {
          const e = s.employees.find(x => x.id === eid);
          if (e) { e.experience++; e.happiness = Math.min(100, e.happiness + 3); e.history.unshift({ at: s.clock.elapsed, text: 'Delivered ' + p.name }); }
        }
        OE.bus.emit('projectCompleted', { project: p, payout });
      } else if (s.clock.elapsed - p.startedAt > p.deadline) {
        const co = s.companies.find(c => c.id === p.companyId);
        if (co) { co.reputation = Math.max(0, co.reputation - 5); co.satisfaction = Math.max(0, co.satisfaction - 8); }
        p.status = 'failed';
        OE.bus.emit('notify', { title: 'Deadline Missed', body: p.client + ' cancelled ' + p.name + '. Reputation decreased.', kind: 'danger' });
      }
    }
    if (s.projects.length > 60) s.projects = s.projects.filter(p => p.status === 'active').concat(s.projects.filter(p => p.status !== 'active').slice(-30));
  }

  OE.business = { activeCompany, createCompany, switchCompany, upgradeCompany, upgradeDepartment, offers, acceptProject, toggleAssignment, cancelProject, tickProjects };
})(typeof globalThis !== 'undefined' ? globalThis : this);
