/* Office Empire — Static game configuration (ScriptableObject-style data tables) */
(function (OE) {
  'use strict';

  const C = {};

  C.VERSION = 1;
  C.GAME_NAME = 'Office Empire';
  C.TICK_SECONDS = 0.25;         // simulation step
  C.AI_INTERVAL = 0.5;           // throttled employee AI update
  C.INCOME_CYCLE = 10;           // HUD shows income per 10s
  C.DAY_SECONDS = 180;           // one in-game day = 3 real minutes
  C.AUTOSAVE_SECONDS = 20;
  C.MAX_EMPLOYEES_BASE = 20;
  C.GRID_W = 14;
  C.GRID_H = 14;
  C.ROOM_GRID_W = 8;
  C.ROOM_GRID_H = 6;

  C.PALETTE = {
    deep: '#0b1d4d', navy: '#122d6e', royal: '#1f63d6', blue: '#2f82f0',
    sky: '#67c8ff', ice: '#e8f6ff', white: '#ffffff', gold: '#ffc83d',
    green: '#2fc456', red: '#e54848', purple: '#9352e8', cyan: '#24d2e8'
  };

  C.DISTRICTS = [
    { id: 'oak', name: 'Oak Town', unlockLevel: 1, cost: 0, color: '#4ec46b', req: null },
    { id: 'uptown', name: 'Uptown Area', unlockLevel: 3, cost: 25000, color: '#f2a93b', req: 'office_2' },
    { id: 'liberty', name: 'Liberty Bay', unlockLevel: 6, cost: 90000, color: '#31b6e8', req: 'tech_office' },
    { id: 'harbor', name: 'Harbor City', unlockLevel: 9, cost: 260000, color: '#7a6be8', req: 'corporate' },
    { id: 'skyline', name: 'Skyline City', unlockLevel: 12, cost: 750000, color: '#e85a9a', req: 'tower' },
    { id: 'central', name: 'Central Sector', unlockLevel: 16, cost: 2200000, color: '#ffc83d', req: 'tower' }
  ];

  C.BUILDINGS = [
    { id: 'starter', name: 'Starter Office', cat: 'Office', cost: 12000, rooms: 2, maxFloors: 2, upkeep: 120, req: null, desc: 'A cozy beginning for your business empire.', color: '#e8b98a', accent: '#4aa8d8' },
    { id: 'small_office', name: 'Small Office', cat: 'Office', cost: 28000, rooms: 3, maxFloors: 3, upkeep: 240, req: null, desc: 'Perfect for a growing team.', color: '#f0c39a', accent: '#3f9ad9' },
    { id: 'office_2', name: 'Modern Office', cat: 'Office', cost: 65000, rooms: 4, maxFloors: 4, upkeep: 480, req: 'small_office', desc: 'Glass facade and open work spaces.', color: '#dfe9f2', accent: '#2c86d8' },
    { id: 'tech_office', name: 'Tech Hub', cat: 'Corporate', cost: 180000, rooms: 5, maxFloors: 5, upkeep: 1100, req: 'office_2', desc: 'Built for developers and innovators.', color: '#c7d8ea', accent: '#25c2d8' },
    { id: 'corporate', name: 'Corporate Center', cat: 'Corporate', cost: 450000, rooms: 6, maxFloors: 6, upkeep: 2600, req: 'tech_office', desc: 'Prestigious headquarters with premium facilities.', color: '#b8c9e0', accent: '#1f63d6' },
    { id: 'tower', name: 'Corporate Tower', cat: 'Corporate', cost: 1200000, rooms: 8, maxFloors: 8, upkeep: 6200, req: 'corporate', desc: 'A landmark skyscraper visible across the city.', color: '#9eb7d8', accent: '#68d0ff' },
    { id: 'studio', name: 'Creative Studio', cat: 'Commercial', cost: 42000, rooms: 3, maxFloors: 3, upkeep: 320, req: null, desc: 'Bright space for design and media teams.', color: '#f3d2a0', accent: '#e8697a' },
    { id: 'mall', name: 'Business Plaza', cat: 'Commercial', cost: 240000, rooms: 5, maxFloors: 4, upkeep: 1500, req: 'office_2', desc: 'Retail, cafes and offices under one roof.', color: '#f5cfae', accent: '#f19c3c' },
    { id: 'lab', name: 'Research Lab', cat: 'Special', cost: 320000, rooms: 4, maxFloors: 4, upkeep: 1900, req: 'tech_office', desc: 'Accelerates technology research.', color: '#d4e5ef', accent: '#7a5ce8' },
    { id: 'power', name: 'Power Station', cat: 'Special', cost: 95000, rooms: 2, maxFloors: 2, upkeep: 600, req: 'small_office', desc: 'Generates energy for the whole district.', color: '#b9c4d4', accent: '#f0b429' }
  ];

  C.ROOM_TYPES = [
    { id: 'office', name: 'Office Room', icon: '🖥️', cost: 4500, cap: 6, benefit: 'Base revenue from desks & staff', req: null, cat: 'Work' },
    { id: 'manager', name: 'Manager Office', icon: '💼', cost: 11000, cap: 2, benefit: '+15% productivity for department', req: 'office', cat: 'Work' },
    { id: 'ceo', name: 'CEO Office', icon: '👑', cost: 28000, cap: 1, benefit: '+25% company revenue', req: 'manager', cat: 'Work' },
    { id: 'meeting', name: 'Meeting Room', icon: '🗣️', cost: 8000, cap: 6, benefit: '+10% contract success', req: 'office', cat: 'Work' },
    { id: 'conference', name: 'Conference Room', icon: '📊', cost: 16500, cap: 12, benefit: '+20% project completion speed', req: 'meeting', cat: 'Work' },
    { id: 'development', name: 'Development Room', icon: '💻', cost: 14000, cap: 6, benefit: 'Software & game projects +25%', req: 'office', cat: 'Work' },
    { id: 'design', name: 'Design Studio', icon: '🎨', cost: 13500, cap: 5, benefit: 'Animation & media projects +25%', req: 'office', cat: 'Work' },
    { id: 'marketing', name: 'Marketing Room', icon: '📣', cost: 12000, cap: 5, benefit: '+12% client & reputation gain', req: 'office', cat: 'Work' },
    { id: 'finance', name: 'Finance Room', icon: '💰', cost: 15000, cap: 4, benefit: '-10% operational expenses', req: 'office', cat: 'Work' },
    { id: 'hr', name: 'HR Room', icon: '🧾', cost: 10000, cap: 4, benefit: 'Faster training, +5% happiness', req: 'office', cat: 'Work' },
    { id: 'lab', name: 'Research Laboratory', icon: '🔬', cost: 24000, cap: 4, benefit: 'Research 20% faster', req: 'office', cat: 'Special' },
    { id: 'server', name: 'Server Room', icon: '🗄️', cost: 19000, cap: 2, benefit: '+8% passive income, +energy', req: 'office', cat: 'Special' },
    { id: 'training', name: 'Training Room', icon: '🎓', cost: 9500, cap: 6, benefit: 'Unlocks advanced employee courses', req: 'office', cat: 'Facility' },
    { id: 'cafeteria', name: 'Cafeteria', icon: '☕', cost: 7500, cap: 8, benefit: 'Restores employee energy & mood', req: null, cat: 'Facility' },
    { id: 'rest', name: 'Rest Room', icon: '🛋️', cost: 5500, cap: 4, benefit: '+8% employee happiness', req: null, cat: 'Facility' },
    { id: 'gym', name: 'Gym', icon: '🏋️', cost: 13000, cap: 6, benefit: '+10% employee health & energy', req: null, cat: 'Facility' },
    { id: 'storage', name: 'Storage Room', icon: '📦', cost: 3500, cap: 2, benefit: '+20 furniture inventory capacity', req: null, cat: 'Facility' }
  ];

  C.FURNITURE = [
    { id: 'solid_desk', name: 'Solid Wood Desk', cat: 'Furniture', cost: 1200, income: 14, mood: 2, reqLevel: 1, icon: '🪑', color: '#a46b3f', size: 1, tag: 'Desk' },
    { id: 'dual_desk', name: 'Dual Screen Desk', cat: 'Furniture', cost: 3200, income: 34, mood: 5, reqLevel: 2, icon: '🖥️', color: '#6f7c8c', size: 1, tag: 'Desk' },
    { id: 'ceo_desk', name: 'Dopamine CEO Desk', cat: 'Furniture', cost: 48000, income: 260, mood: 15, reqLevel: 3, icon: '💼', color: '#c59a5e', size: 2, tag: 'Desk' },
    { id: 'exec_chair', name: 'Executive Chair', cat: 'Furniture', cost: 850, income: 5, mood: 4, reqLevel: 1, icon: '🪑', color: '#3a4658', size: 1, tag: 'Seat' },
    { id: 'ergo_chair', name: 'Ergo Chair', cat: 'Furniture', cost: 2100, income: 9, mood: 8, reqLevel: 2, icon: '💺', color: '#2b7dc4', size: 1, tag: 'Seat' },
    { id: 'bookshelf', name: 'Bookshelf', cat: 'Decor', cost: 650, income: 3, mood: 3, reqLevel: 1, icon: '📚', color: '#8a5a34', size: 1, tag: 'Decor' },
    { id: 'plant', name: 'Office Plant', cat: 'Decor', cost: 420, income: 2, mood: 5, reqLevel: 1, icon: '🪴', color: '#3da65b', size: 1, tag: 'Decor' },
    { id: 'fountain', name: 'Indoor Fountain', cat: 'Decor', cost: 5400, income: 25, mood: 10, reqLevel: 2, icon: '⛲', color: '#39b5e0', size: 1, tag: 'Decor' },
    { id: 'printer', name: 'Laser Printer', cat: 'Equipment', cost: 1800, income: 11, mood: 1, reqLevel: 1, icon: '🖨️', color: '#d8dde5', size: 1, tag: 'Equip' },
    { id: 'server_rack', name: 'Server Rack', cat: 'Equipment', cost: 6800, income: 48, mood: -1, reqLevel: 2, icon: '🗄️', color: '#3d4757', size: 1, tag: 'Equip' },
    { id: 'coffee_machine', name: 'Coffee Machine', cat: 'Equipment', cost: 2400, income: 8, mood: 9, reqLevel: 1, icon: '☕', color: '#d46b3c', size: 1, tag: 'Equip' },
    { id: 'meeting_table', name: 'Conference Table', cat: 'Furniture', cost: 3600, income: 22, mood: 5, reqLevel: 2, icon: '🪴', color: '#9b6b42', size: 2, tag: 'Table' },
    { id: 'whiteboard', name: 'Smart Whiteboard', cat: 'Equipment', cost: 2900, income: 18, mood: 3, reqLevel: 2, icon: '📋', color: '#eef4fa', size: 1, tag: 'Equip' },
    { id: 'gym_bike', name: 'Exercise Bike', cat: 'Special', cost: 4100, income: 6, mood: 14, reqLevel: 2, icon: '🚲', color: '#e05252', size: 1, tag: 'Gym' },
    { id: 'gold_trophy', name: 'Gold Trophy', cat: 'Special', cost: 12500, income: 75, mood: 18, reqLevel: 3, icon: '🏆', color: '#ffc83d', size: 1, tag: 'Decor' }
  ];

  C.COMPANY_TYPES = [
    { id: 'software', name: 'Software Development', icon: '💻', base: 1.0, color: '#2f82f0' },
    { id: 'games', name: 'Game Development', icon: '🎮', base: 1.15, color: '#9352e8' },
    { id: 'animation', name: 'Animation Production', icon: '🎬', base: 1.1, color: '#e85a9a' },
    { id: 'marketing', name: 'Digital Marketing', icon: '📣', base: 0.95, color: '#f2a93b' },
    { id: 'consulting', name: 'IT Consulting', icon: '🧠', base: 1.05, color: '#24d2e8' },
    { id: 'manufacturing', name: 'Manufacturing', icon: '🏭', base: 1.2, color: '#7a8b99' },
    { id: 'research', name: 'Research & Development', icon: '🔬', base: 1.25, color: '#5c6ce8' },
    { id: 'media', name: 'Media Production', icon: '📺', base: 1.0, color: '#e57373' },
    { id: 'ecommerce', name: 'E-commerce', icon: '🛒', base: 1.08, color: '#2fc456' },
    { id: 'finance', name: 'Financial Services', icon: '🏦', base: 1.3, color: '#ffc83d' }
  ];

  C.DEPARTMENTS = [
    { id: 'developers', name: 'Developers', icon: '💻', primary: 'Programming' },
    { id: 'designers', name: 'Designers', icon: '🎨', primary: 'Design' },
    { id: 'marketing', name: 'Marketing', icon: '📣', primary: 'Marketing' },
    { id: 'finance', name: 'Finance', icon: '💰', primary: 'Management' },
    { id: 'hr', name: 'HR', icon: '🧾', primary: 'Management' },
    { id: 'others', name: 'Others', icon: '👔', primary: 'Management' }
  ];

  C.PROFESSIONS = [
    { id: 'developer', name: 'Developer', dept: 'developers', salary: 1800, skill: 'Programming' },
    { id: 'designer', name: 'Designer', dept: 'designers', salary: 1650, skill: 'Design' },
    { id: 'marketer', name: 'Marketer', dept: 'marketing', salary: 1500, skill: 'Marketing' },
    { id: 'analyst', name: 'Financial Analyst', dept: 'finance', salary: 2100, skill: 'Management' },
    { id: 'manager', name: 'Manager', dept: 'hr', salary: 2400, skill: 'Management' },
    { id: 'researcher', name: 'Researcher', dept: 'developers', salary: 2600, skill: 'Programming' },
    { id: 'intern', name: 'Intern', dept: 'others', salary: 850, skill: 'Management' }
  ];

  C.SKILLS = ['Programming', 'Design', 'Marketing', 'Management', 'Communication', 'Analytics'];
  C.TRAININGS = [
    { id: 'adv_programming', name: 'Advanced Programming', icon: '💻', skill: 'Programming', cost: 2500, hours: 2, gain: 18, desc: 'Improve coding speed and project quality.' },
    { id: 'ui_design', name: 'UI/UX Masterclass', icon: '🎨', skill: 'Design', cost: 2200, hours: 2, gain: 18, desc: 'Craft polished interfaces clients love.' },
    { id: 'growth_marketing', name: 'Growth Marketing', icon: '📣', skill: 'Marketing', cost: 1900, hours: 2, gain: 16, desc: 'Win more contracts and raise reputation.' },
    { id: 'leadership', name: 'Leadership & Management', icon: '👔', skill: 'Management', cost: 3100, hours: 3, gain: 20, desc: 'Boost team productivity and loyalty.' },
    { id: 'data_analytics', name: 'Business Analytics', icon: '📊', skill: 'Analytics', cost: 2700, hours: 2, gain: 18, desc: 'Optimise revenue and reduce overhead.' },
    { id: 'communication', name: 'Client Communication', icon: '🗣️', skill: 'Communication', cost: 1400, hours: 1, gain: 14, desc: 'Higher client satisfaction on delivery.' }
  ];

  C.RESEARCH = [
    { id: 'office_automation', name: 'Office Automation', icon: '⚙️', cost: 8000, gems: 0, time: 20, req: [], desc: '+15% all room revenue' },
    { id: 'employee_productivity', name: 'Employee Productivity', icon: '⚡', cost: 14000, gems: 0, time: 30, req: ['office_automation'], desc: '+15% employee productivity' },
    { id: 'business_analytics', name: 'Business Analytics', icon: '📊', cost: 22000, gems: 10, time: 40, req: ['office_automation'], desc: '+12% project payouts, -8% expenses' },
    { id: 'marketing_tech', name: 'Marketing Technology', icon: '📣', cost: 30000, gems: 15, time: 45, req: ['business_analytics'], desc: '+20% reputation & contract offers' },
    { id: 'financial_tech', name: 'Financial Technology', icon: '💳', cost: 42000, gems: 20, time: 55, req: ['business_analytics'], desc: '+10% passive income, cheaper upgrades' },
    { id: 'communication_tech', name: 'Communication Technology', icon: '📡', cost: 52000, gems: 25, time: 60, req: ['marketing_tech'], desc: '+15% project speed & team mood' },
    { id: 'manufacturing_tech', name: 'Manufacturing Technology', icon: '🏭', cost: 68000, gems: 30, time: 70, req: ['financial_tech'], desc: '+25% commercial building revenue' },
    { id: 'artificial_intelligence', name: 'Artificial Intelligence', icon: '🤖', cost: 120000, gems: 60, time: 90, req: ['employee_productivity', 'communication_tech'], desc: '+35% overall revenue, unlocks AI advisor bonus' }
  ];

  C.PROJECT_TEMPLATES = [
    { id: 'website', name: 'Corporate Website', type: 'software', reward: 4200, xp: 60, rep: 4, work: 100, deadline: 240, minSkill: 20, dept: 'developers' },
    { id: 'mobile_app', name: 'Mobile App Launch', type: 'software', reward: 11500, xp: 140, rep: 8, work: 220, deadline: 360, minSkill: 35, dept: 'developers' },
    { id: 'indie_game', name: 'Indie Game Prototype', type: 'games', reward: 18500, xp: 220, rep: 12, work: 300, deadline: 420, minSkill: 45, dept: 'developers' },
    { id: 'brand_identity', name: 'Brand Identity Package', type: 'animation', reward: 7800, xp: 110, rep: 7, work: 160, deadline: 300, minSkill: 28, dept: 'designers' },
    { id: 'ad_campaign', name: 'Digital Ad Campaign', type: 'marketing', reward: 6400, xp: 90, rep: 6, work: 140, deadline: 280, minSkill: 25, dept: 'marketing' },
    { id: 'it_audit', name: 'Enterprise IT Audit', type: 'consulting', reward: 15000, xp: 170, rep: 10, work: 230, deadline: 380, minSkill: 40, dept: 'developers' },
    { id: 'product_line', name: 'Smart Device Production', type: 'manufacturing', reward: 34000, xp: 300, rep: 16, work: 420, deadline: 520, minSkill: 55, dept: 'others' },
    { id: 'ai_module', name: 'AI Analytics Module', type: 'research', reward: 52000, xp: 420, rep: 22, work: 560, deadline: 600, minSkill: 65, dept: 'developers' },
    { id: 'shop_launch', name: 'E-commerce Storefront', type: 'ecommerce', reward: 12500, xp: 150, rep: 9, work: 200, deadline: 340, minSkill: 32, dept: 'marketing' },
    { id: 'fintech_dashboard', name: 'FinTech Dashboard', type: 'finance', reward: 44000, xp: 350, rep: 18, work: 460, deadline: 540, minSkill: 58, dept: 'finance' }
  ];

  C.CLIENTS = ['Global Tech', 'Vertex Group', 'Future Corp', 'Nova Media', 'BluePeak', 'MetroSoft', 'Apex Retail', 'Sunrise Labs', 'Orbit Systems', 'Coco-Cool', 'eBay Partners', 'Amazing Co.'];

  C.MISSIONS = [
    { id: 'm_first_employee', cat: 'Main', title: 'Hire your first employee', target: 1, stat: 'employeesHired', reward: { money: 2500, xp: 40, gems: 5 } },
    { id: 'm_first_room', cat: 'Main', title: 'Build a new room', target: 1, stat: 'roomsBuilt', reward: { money: 3000, xp: 50 } },
    { id: 'm_first_furniture', cat: 'Main', title: 'Buy 3 furniture items', target: 3, stat: 'furnitureBought', reward: { money: 4000, xp: 60, gems: 5 } },
    { id: 'm_first_project', cat: 'Main', title: 'Complete your first project', target: 1, stat: 'projectsCompleted', reward: { money: 8000, xp: 100, gems: 10 } },
    { id: 'm_expand_office', cat: 'Main', title: 'Reach Office Level 20', target: 20, stat: 'level', reward: { money: 100000, xp: 300, gems: 25 } },
    { id: 'm_million', cat: 'Main', title: 'Earn $1,000,000 profit within 90 days', target: 1000000, stat: 'totalEarned', reward: { money: 100000, xp: 1000, gems: 100 } },
    { id: 'm_company', cat: 'Business', title: 'Own 2 companies', target: 2, stat: 'companies', reward: { money: 15000, xp: 120 } },
    { id: 'm_research', cat: 'Business', title: 'Complete 1 research', target: 1, stat: 'researchDone', reward: { money: 9000, xp: 90 } },
    { id: 'd_income', cat: 'Daily', title: 'Earn $15,000 today', target: 15000, stat: 'dailyIncome', reward: { money: 3000, xp: 40, gems: 5 } },
    { id: 'd_train', cat: 'Daily', title: 'Train an employee', target: 1, stat: 'trainingsDone', reward: { money: 2500, xp: 35 } },
    { id: 'd_build', cat: 'Daily', title: 'Place 3 furniture items', target: 3, stat: 'furniturePlaced', reward: { money: 2000, xp: 30 } },
    { id: 'd_shop', cat: 'Daily', title: 'Make 2 shop purchases', target: 2, stat: 'shopPurchases', reward: { gems: 10, xp: 25 } },
    { id: 'd_project', cat: 'Daily', title: 'Complete 1 contract', target: 1, stat: 'projectsCompleted', reward: { money: 5000, xp: 50 } },
    { id: 'w_income', cat: 'Weekly', title: 'Earn $100,000 this week', target: 100000, stat: 'weeklyIncome', reward: { money: 25000, xp: 200, gems: 30 } },
    { id: 'w_buildings', cat: 'Weekly', title: 'Construct 2 buildings', target: 2, stat: 'buildingsBuilt', reward: { money: 20000, xp: 180 } },
    { id: 'w_employees', cat: 'Weekly', title: 'Grow team to 8 employees', target: 8, stat: 'employeeCount', reward: { money: 18000, xp: 160, gems: 20 } },
    { id: 's_reputation', cat: 'Special', title: 'Reach 100 reputation', target: 100, stat: 'reputation', reward: { money: 50000, xp: 300, gems: 50 } }
  ];

  C.ACHIEVEMENTS = [
    { id: 'a_first_office', name: 'First Office', icon: '🏢', desc: 'Own your first building', stat: 'buildingsBuilt', target: 1, reward: { money: 2000, gems: 5 } },
    { id: 'a_first_employee', name: 'First Employee', icon: '👔', desc: 'Hire your first team member', stat: 'employeesHired', target: 1, reward: { money: 2000, gems: 5 } },
    { id: 'a_first_company', name: 'First Company', icon: '🏛️', desc: 'Establish your first company', stat: 'companies', target: 1, reward: { money: 2500, gems: 5 } },
    { id: 'a_team_10', name: 'Growing Team', icon: '👥', desc: 'Manage 10 employees', stat: 'employeeCount', target: 10, reward: { money: 20000, gems: 25 } },
    { id: 'a_first_million', name: 'First Million', icon: '💰', desc: 'Earn $1,000,000 total', stat: 'totalEarned', target: 1000000, reward: { money: 100000, gems: 100 } },
    { id: 'a_tech_expert', name: 'Tech Expert', icon: '🎓', desc: 'Complete 3 training programs', stat: 'trainingsDone', target: 3, reward: { money: 10000, gems: 20 } },
    { id: 'a_expansion', name: 'Business Expansion', icon: '🗺️', desc: 'Unlock 2 city districts', stat: 'districtsUnlocked', target: 2, reward: { money: 30000, gems: 30 } },
    { id: 'a_business_master', name: 'Business Master', icon: '🏆', desc: 'Reach Player Level 15', stat: 'level', target: 15, reward: { money: 60000, gems: 50 } }
  ];

  C.EVENTS = [
    { id: 'angel', title: 'ANGEL INVESTMENT!', icon: '🧑‍💼', desc: 'The wealthy man thinks highly of you! He will invest a large sum in your company.', kind: 'money', scale: 0.35, positive: true },
    { id: 'equipment', title: 'Equipment Failure', icon: '⚠️', desc: 'A server rack overheated. Pay for repairs or lose revenue until it is fixed.', kind: 'repair', scale: 0.05, positive: false },
    { id: 'resign', title: 'Employee Resignation', icon: '📤', desc: 'An underpaid employee is considering leaving. Offer a bonus to keep them.', kind: 'resign', scale: 0, positive: false },
    { id: 'market', title: 'Market Boom', icon: '📈', desc: 'Demand for office services surged! Revenue is boosted for a short period.', kind: 'boost', scale: 0.5, positive: true },
    { id: 'contract', title: 'Special Contract', icon: '📄', desc: 'A VIP client offers a lucrative rush contract with a tight deadline.', kind: 'contract', scale: 1, positive: true },
    { id: 'competition', title: 'Business Competition', icon: '⚔️', desc: 'A rival firm is undercutting prices. Invest in marketing to defend reputation.', kind: 'competition', scale: 0.04, positive: false }
  ];

  C.GEM_PACKS = [
    { id: 'free_daily', name: 'Free Gems Daily', gems: 10, cost: 0, cooldown: 14400, desc: 'Daily offline reward' },
    { id: 'pack_1', name: 'Gems', gems: 150, cost: 25000, desc: 'Earn gems with game cash — no real money' },
    { id: 'pack_2', name: 'A few Gems', gems: 800, cost: 120000, desc: 'Earn gems with game cash' },
    { id: 'pack_3', name: 'Fistful of Gems', gems: 1800, cost: 260000 },
    { id: 'pack_4', name: 'Handful of Gems', gems: 4000, cost: 600000 },
    { id: 'pack_5', name: 'Bowl of Gems', gems: 12000, cost: 1800000 },
    { id: 'pack_6', name: 'Box of Gems', gems: 30000, cost: 4500000 }
  ];

  C.SPIN_REWARDS = [
    { label: '$2,500', kind: 'money', value: 2500 },
    { label: '15 Gems', kind: 'gems', value: 15 },
    { label: '$5,000', kind: 'money', value: 5000 },
    { label: 'XP 60', kind: 'xp', value: 60 },
    { label: '$12,000', kind: 'money', value: 12000 },
    { label: '40 Gems', kind: 'gems', value: 40 },
    { label: '$25,000', kind: 'money', value: 25000 },
    { label: 'Energy +30', kind: 'energy', value: 30 }
  ];

  C.ADVISORS = [
    { name: 'Sophia', role: 'Business Advisor', lines: ['Your business is growing! Keep it up!', 'A happy team builds a stronger empire.', 'Consider upgrading your desks for more revenue.', 'New contracts are waiting in the Business tab.'] },
    { name: 'Marcus', role: 'Investment Consultant', lines: ['Diversify into new company sectors!', 'Research unlocks powerful long-term bonuses.', 'Keep your energy high to claim rewards.'] }
  ];

  C.NAMES_F = ['Rahima', 'Sadia', 'Tasnim', 'Nusrat', 'Anika', 'Jannat', 'Renee', 'Zoe', 'Beth', 'Gina', 'Kate', 'Judy', 'Emily', 'Sarah'];
  C.NAMES_M = ['Rahim', 'Sabbir', 'Tanvir', 'Arif', 'Rafi', 'Karim', 'Alex', 'Eric', 'Jack', 'Daniel', 'Omar', 'Leo', 'Hasan', 'Imran'];
  C.SURNAMES = ['Khan', 'Ahmed', 'Alam', 'Hossain', 'Rahman', 'Islam', 'Miller', 'Chen', 'Patel', 'Smith'];

  OE.config = C;
})(typeof globalThis !== 'undefined' ? globalThis : this);
