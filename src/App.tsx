import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Info, Play, Settings } from 'lucide-react';
import { GameHud } from './components/GameHud';
import { TitleLogoSvg } from './components/GameIcons';
import { ManagementModals, type ModalActions } from './components/ManagementModals';
import { Phase2Modals, type Phase2ModalActions } from './components/Phase2Modals';
import { Phase2SystemsModals, type Phase2SystemsActions } from './components/Phase2SystemsModals';
import { Phase4Modals, type Phase4Actions } from './components/Phase4Modals';
import { Phase3Modals } from './components/Phase3Modals';
import { createPhase3Actions, type Phase3Actions } from './game/phase3Actions';
import { ThoughtBubblesOverlay } from './components/ThoughtBubblesOverlay';
import { soundEngine } from './game/audio';
import {
  OfficeSceneController,
  detectRenderQuality,
  type FloatingGain,
  type ProjectedBubble,
} from './game/OfficeScene';
import {
  acceptContract,
  advanceTutorial,
  applyOfflineReport,
  cancelContract,
  claimAchievement,
  claimDailyReward,
  claimMissionReward,
  clearSavedGame,
  computeOfflineReport,
  createInitialGameState,
  bankDeposit,
  bankWithdraw,
  buyGenerator,
  createCustomDepartment,
  decorateRoom,
  demoteEmployee,
  dismissLevelUpBanner,
  dismissTutorial,
  generateManagerRequests,
  grantBonus,
  grantLeave,
  hireCandidate,
  purchaseEquipment,
  refreshCandidates,
  rejectContractOffer,
  relocateEquipment,
  renovateRoom,
  repairEquipment,
  replaceEquipment,
  repayLoan,
  respondToManagerRequest,
  sellEquipment,
  setEmployeeSchedule,
  startInfrastructureRepair,
  takeLoan,
  triggerInfrastructureFault,
  unlockFloor,
  unlockRoom,
  upgradeEquipmentItem,
  expandOfficeFloor,
  fireEmployee,
  hireEmployee,
  loadFromLocalStorage,
  restoreSavedBackup,
  negotiateEmployeeSalary,
  performLuckySpin,
  promoteEmployee,
  purchaseCityProperty,
  reassignEmployeeDepartment,
  reassignEmployeeWorkstation,
  resolveGameEvent,
  respondToEmployeeRequest,
  respondToInvestor,
  reviewEmployeePerformance,
  saveToLocalStorage,
  setDepartmentBudget,
  stepSimulation,
  switchViewFloor,
  togglePropertyManager,
  trainEmployee,
  triggerRandomEvent,
  upgradeCityProperty,
  upgradeOfficeFacility,
  upgradeWorkstationPart,
} from './game/simulation';
import {
  acquireBusiness,
  appointExecutive,
  castBoardVote,
  declineAcquisition,
  proposeBoardMotion,
  removeExecutive,
  respondToPartnership,
  resolveBoardMotion,
} from './game/corporate';
import type { GameScreen, GameState, ModalId } from './game/types';

function shouldAutostart(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<OfficeSceneController | null>(null);
  const speedBeforeHideRef = useRef<0 | 1 | 2 | 4>(1);

  // Authoritative simulation state stored in ref (zero 60Hz React reconciliation!)
  const stateRef = useRef<GameState>(null as unknown as GameState);
  if (!stateRef.current) {
    stateRef.current = loadFromLocalStorage() ?? createInitialGameState();
    soundEngine.setEnabled(stateRef.current.settings.soundEnabled);
    soundEngine.setSfxVolume(stateRef.current.settings.sfxVolume);
    soundEngine.setMusicVolume(stateRef.current.settings.musicVolume);
    soundEngine.setMusicEnabled(stateRef.current.settings.musicEnabled);
    soundEngine.setMasterVolume(stateRef.current.settings.masterVolume ?? 1);
    soundEngine.setMasterMuted(stateRef.current.settings.masterMuted ?? false);
  }

  const [screen, setScreen] = useState<GameScreen>(() => (shouldAutostart() ? 'playing' : 'title'));
  const [activeModal, setActiveModal] = useState<ModalId>('none');
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [selectedWsId, setSelectedWsId] = useState<string | null>(null);
  const [uiVersion, setUiVersion] = useState(0);
  const [bubbles, setBubbles] = useState<ProjectedBubble[]>([]);
  const [gains, setGains] = useState<FloatingGain[]>([]);

  const screenRef = useRef<GameScreen>(screen);
  screenRef.current = screen;

  const selectionRef = useRef<{ type: 'employee' | 'workstation' | null; id: string | null }>({
    type: null,
    id: null,
  });
  selectionRef.current = selectedEmpId
    ? { type: 'employee', id: selectedEmpId }
    : selectedWsId
    ? { type: 'workstation', id: selectedWsId }
    : { type: null, id: null };

  const hudSyncAccRef = useRef(0);
  const autoSaveAccRef = useRef(0);

  const forceUiSync = useCallback(() => {
    setUiVersion((v) => v + 1);
  }, []);

  // Sync game state to body[data-state]
  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  useEffect(() => {
    const settings = stateRef.current.settings;
    document.body.style.zoom = String(settings.uiScale ?? 1);
    document.documentElement.lang = settings.language ?? 'en';
    document.body.classList.toggle('reduce-motion', settings.reduceMotion ?? false);
  }, [uiVersion, screen]);

  const startGame = useCallback(() => {
    soundEngine.unlockFromGesture();
    soundEngine.playClick();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setScreen('playing');
    setActiveModal(stateRef.current.settings.tutorialEnabled && stateRef.current.tutorial?.active ? 'tutorial' : 'none');
    forceUiSync();
  }, [forceUiSync]);

  // Global keyboard shortcuts (Enter/Space on Title, Esc/P to Pause/Close Modal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;

      if (screenRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startGame();
        }
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        if (activeModal !== 'none') {
          setActiveModal('none');
        } else if (screenRef.current === 'playing') {
          setScreen('paused');
        } else if (screenRef.current === 'paused') {
          setScreen('playing');
        }
      } else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
        const fid = e.code === 'Digit1' ? 'floor_1' : e.code === 'Digit2' ? 'floor_2' : 'floor_3';
        const r = switchViewFloor(stateRef.current, fid);
        if (!r.ok && r.error) { stateRef.current.toastText = r.error; stateRef.current.toastTimer = 3; }
        forceUiSync();
      } else if (e.code === 'KeyP' && activeModal === 'none') {
        e.preventDefault();
        setScreen((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, startGame]);

  // Mount Three.js office scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new OfficeSceneController(container, {
      getState: () => stateRef.current,
      getScreenMode: () => screenRef.current,
      getSelection: () => selectionRef.current,
      onSelectEmployee: (empId) => {
        soundEngine.playClick();
        setSelectedWsId(null);
        setSelectedEmpId(empId);
        setActiveModal('employee_detail');
        forceUiSync();
      },
      onSelectWorkstation: (wsId) => {
        soundEngine.playClick();
        setSelectedEmpId(null);
        setSelectedWsId(wsId);
        setActiveModal('furniture_detail');
        forceUiSync();
      },
      onSelectCeo: () => {
        soundEngine.playClick();
        setActiveModal('ceo');
        forceUiSync();
      },
      onBubblesUpdate: (b, g) => {
        setBubbles(b);
        setGains(g);
      },
      onTickSimulation: (dt) => {
        const mode = screenRef.current;
        if (mode === 'paused') return [];

        const events = stepSimulation(stateRef.current, dt);
        const taskGains = (events.taskCompleted ?? []).map((t) => ({
          revenue: t.revenue,
          x: t.x,
          z: t.z,
          y: (t.y ?? 0) + 1.55,
        }));

        if (mode === 'playing' && taskGains.length > 0) {
          soundEngine.playCash();
        }
        if (mode === 'playing' && events.eventSpawned) {
          soundEngine.playEvent();
        }
        if (mode === 'playing' && events.levelUp) {
          soundEngine.playLevelUp();
        }

        // Throttle React HUD updates to ~4Hz (immediate on task completion/events/level-up)
        hudSyncAccRef.current += dt;
        if (hudSyncAccRef.current >= 0.25 || taskGains.length > 0 || events.eventSpawned || events.levelUp) {
          hudSyncAccRef.current = 0;
          setUiVersion((v) => v + 1);
        }

        // Periodic auto-save every 20s
        if (mode === 'playing') {
          autoSaveAccRef.current += dt;
          if (autoSaveAccRef.current >= 20) {
            autoSaveAccRef.current = 0;
            saveToLocalStorage(stateRef.current);
          }
        }
        return taskGains;
      },
    });
    sceneRef.current = controller;
    controller.applyGraphicsQuality(stateRef.current.settings.graphicsQuality ?? detectRenderQuality());
    controller.applyAnimationSettings(stateRef.current.settings.animationQuality ?? 'high', stateRef.current.settings.reduceMotion ?? false);
    // QA/debug handle for the documented performance procedure (read-only usage).
    (window as unknown as { __ubeScene?: unknown }).__ubeScene = controller;

    const onBeforeUnload = () => {
      saveToLocalStorage(stateRef.current);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        // Tab suspended: save, then stop the clock so wages/rent are not paid for a
        // backgrounded tab (offline catch-up is handled by the offline report on return).
        speedBeforeHideRef.current = stateRef.current.clock.speed;
        stateRef.current.clock.speed = 0;
        saveToLocalStorage(stateRef.current);
      } else if (document.visibilityState === 'visible') {
        if (speedBeforeHideRef.current > 0) stateRef.current.clock.speed = speedBeforeHideRef.current;
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      controller.dispose();
      sceneRef.current = null;
    };
  }, [forceUiSync]);

  const showToast = useCallback(
    (text: string) => {
      stateRef.current.toastText = text;
      stateRef.current.toastTimer = 3.5;
      forceUiSync();
    },
    [forceUiSync]
  );

  const actions: ModalActions = {
    onClose: () => {
      soundEngine.playClick();
      setActiveModal('none');
      setSelectedEmpId(null);
      setSelectedWsId(null);
    },
    onOpenModal: (id) => {
      soundEngine.playClick();
      setActiveModal(id);
      forceUiSync();
    },
    onSelectEmployee: (id) => {
      soundEngine.playClick();
      setSelectedWsId(null);
      setSelectedEmpId(id);
      setActiveModal('employee_detail');
      forceUiSync();
    },
    onSelectWorkstation: (id) => {
      soundEngine.playClick();
      setSelectedEmpId(null);
      setSelectedWsId(id);
      setActiveModal('furniture_detail');
      forceUiSync();
    },
    onHire: (idx) => {
      const res = hireEmployee(stateRef.current, idx);
      if (res.ok) {
        soundEngine.playUpgrade();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onTrain: (id) => {
      const res = trainEmployee(stateRef.current, id);
      if (res.ok) {
        soundEngine.playUpgrade();
        showToast('Training complete! +8 Skill');
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onPromote: (id) => {
      const res = promoteEmployee(stateRef.current, id);
      if (res.ok) {
        soundEngine.playUpgrade();
        showToast('Employee promoted!');
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onFire: (id) => {
      const res = fireEmployee(stateRef.current, id);
      if (res.ok) {
        soundEngine.playClick();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onReassignDept: (empId, deptId) => {
      reassignEmployeeDepartment(stateRef.current, empId, deptId);
      soundEngine.playClick();
      forceUiSync();
    },
    onReassignWs: (empId, wsId) => {
      const res = reassignEmployeeWorkstation(stateRef.current, empId, wsId);
      if (res.ok) soundEngine.playClick();
      else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onUpgradeWs: (wsId, part) => {
      const res = upgradeWorkstationPart(stateRef.current, wsId, part);
      if (res.ok) {
        soundEngine.playUpgrade();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onUpgradeFacility: (kind) => {
      const res = upgradeOfficeFacility(stateRef.current, kind);
      if (res.ok) {
        soundEngine.playUpgrade();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onExpandFloor: () => {
      const res = expandOfficeFloor(stateRef.current);
      if (res.ok) {
        soundEngine.playLevelUp();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onSetDeptBudget: (deptId, budgetPct) => {
      setDepartmentBudget(stateRef.current, deptId, budgetPct);
      forceUiSync();
    },
    onReviewEmployee: (empId) => {
      const res = reviewEmployeePerformance(stateRef.current, empId);
      if (res.ok) {
        soundEngine.playNotify();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onNegotiateSalary: (empId, newSalary) => {
      const res = negotiateEmployeeSalary(stateRef.current, empId, newSalary);
      if (res.ok) {
        soundEngine.playClick();
        if (res.message) showToast(res.message);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onRespondRequest: (reqId, action) => {
      const res = respondToEmployeeRequest(stateRef.current, reqId, action);
      if (res.ok) soundEngine.playNotify();
      else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onMarkMessageRead: (msgId) => {
      const msg = stateRef.current.messages.find((m) => m.id === msgId);
      if (msg) msg.read = true;
      forceUiSync();
    },
    onRespondInvestor: (invId, action) => {
      const res = respondToInvestor(stateRef.current, invId, action);
      if (res.ok) {
        soundEngine.playUpgrade();
        saveToLocalStorage(stateRef.current);
        if (res.message) showToast(res.message);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onClaimMission: (missionId) => {
      const res = claimMissionReward(stateRef.current, missionId);
      if (res.ok) {
        soundEngine.playUpgrade();
        saveToLocalStorage(stateRef.current);
        showToast('Mission reward claimed!');
      }
      forceUiSync();
    },
    onClaimDaily: () => {
      const res = claimDailyReward(stateRef.current);
      if (res.ok) {
        soundEngine.playUpgrade();
        saveToLocalStorage(stateRef.current);
        showToast(`Daily reward: +$${res.cash?.toLocaleString()} & +${res.diamonds} Gems!`);
      }
      forceUiSync();
    },
    onCollectOffline: () => {
      const r = stateRef.current.pendingOfflineReport;
      if (r && applyOfflineReport(stateRef.current, r)) {
        soundEngine.playCash();
        saveToLocalStorage(stateRef.current);
      }
      forceUiSync();
    },
    onSimulateOffline: (hours) => {
      const report = computeOfflineReport(stateRef.current, hours * 3600);
      if (report) {
        stateRef.current.pendingOfflineReport = report;
        setActiveModal('none');
        soundEngine.playNotify();
        forceUiSync();
      }
    },
    onUpdateSettings: (patch) => {
      stateRef.current.settings = { ...stateRef.current.settings, ...patch };
      if (patch.soundEnabled !== undefined) soundEngine.setEnabled(patch.soundEnabled);
      if (patch.sfxVolume !== undefined) soundEngine.setSfxVolume(patch.sfxVolume);
      if (patch.musicVolume !== undefined) soundEngine.setMusicVolume(patch.musicVolume);
      if (patch.musicEnabled !== undefined) {
        soundEngine.unlockFromGesture();
        soundEngine.setMusicEnabled(patch.musicEnabled);
      }
      if (patch.graphicsQuality !== undefined) {
        sceneRef.current?.applyGraphicsQuality(patch.graphicsQuality);
      }
      if (patch.masterVolume !== undefined) soundEngine.setMasterVolume(patch.masterVolume);
      if (patch.masterMuted !== undefined) soundEngine.setMasterMuted(patch.masterMuted);
      if (patch.animationQuality !== undefined || patch.reduceMotion !== undefined) {
        sceneRef.current?.applyAnimationSettings(
          patch.animationQuality ?? stateRef.current.settings.animationQuality ?? 'high',
          patch.reduceMotion ?? stateRef.current.settings.reduceMotion ?? false,
        );
      }
      if (patch.uiScale !== undefined) document.body.style.zoom = String(patch.uiScale);
      if (patch.language !== undefined) document.documentElement.lang = patch.language;
      if (patch.tutorialEnabled !== undefined && stateRef.current.tutorial) {
        stateRef.current.tutorial.active = patch.tutorialEnabled && !stateRef.current.tutorial.completed;
      }
      saveToLocalStorage(stateRef.current);
      forceUiSync();
    },
    onSaveGame: () => {
      saveToLocalStorage(stateRef.current);
      soundEngine.playNotify();
      setActiveModal('save_confirm');
      forceUiSync();
    },
    onResetGame: () => {
      if (stateRef.current.settings.confirmDestructive !== false && typeof window !== 'undefined' && !window.confirm('Reset the company and delete the local save? This cannot be undone.')) return;
      clearSavedGame();
      stateRef.current = createInitialGameState();
      setSelectedEmpId(null);
      setSelectedWsId(null);
      setActiveModal('none');
      setScreen('playing');
      soundEngine.playClick();
      forceUiSync();
    },
    onResumeGame: () => {
      soundEngine.playClick();
      setScreen('playing');
      setActiveModal('none');
    },
    onReturnToTitle: () => {
      saveToLocalStorage(stateRef.current);
      soundEngine.playClick();
      setActiveModal('none');
      setScreen('title');
    },
    onAdvanceClockTo: (hour) => {
      stateRef.current.clock.hour = hour;
      soundEngine.playClick();
      showToast(hour >= 19 || hour < 6 ? 'Switched to Night shift' : `Clock set to ${Math.floor(hour)}:00`);
      forceUiSync();
    },
    onGrantBonus: (id) => { const r = grantBonus(stateRef.current, id); if (r.ok) { soundEngine.playCash(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onGrantLeave: (id) => { const r = grantLeave(stateRef.current, id, 2); if (r.ok) { soundEngine.playClick(); saveToLocalStorage(stateRef.current); showToast('Leave granted (2 days).'); } else if (r.error) showToast(r.error); forceUiSync(); },
    onDemote: (id) => { const r = demoteEmployee(stateRef.current, id); if (r.ok) soundEngine.playClick(); else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onRepairEquipment: (id) => { const r = repairEquipment(stateRef.current, id); if (r.ok) { soundEngine.playUpgrade(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onUpgradeEquipment: (id) => { const r = upgradeEquipmentItem(stateRef.current, id); if (r.ok) { soundEngine.playUpgrade(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onReplaceEquipment: (id) => { const r = replaceEquipment(stateRef.current, id); if (r.ok) { soundEngine.playUpgrade(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onSellEquipment: (id) => { const r = sellEquipment(stateRef.current, id); if (r.ok) { soundEngine.playCash(); saveToLocalStorage(stateRef.current); if (r.value) showToast(`Sold for $${r.value.toLocaleString()}`); } else if (r.error) showToast(r.error); forceUiSync(); },
    onRespondManager: (reqId, action) => { const r = respondToManagerRequest(stateRef.current, reqId, action); if (r.ok) { soundEngine.playNotify(); saveToLocalStorage(stateRef.current); if (r.message) showToast(r.message); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onCreateDepartment: (name) => { const r = createCustomDepartment(stateRef.current, name); if (r.ok) { soundEngine.playUpgrade(); saveToLocalStorage(stateRef.current); showToast(`Department ${name} created!`); } else if (r.error) showToast(r.error); forceUiSync(); },
  };

  const phase2SystemsActions: Phase2SystemsActions = {
    onClose: actions.onClose,
    onUnlockFloor: (floorId) => { const r = unlockFloor(stateRef.current, floorId); if (r.ok) { soundEngine.playLevelUp(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onUnlockRoom: (roomId) => { const r = unlockRoom(stateRef.current, roomId); if (r.ok) { soundEngine.playLevelUp(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onRenovateRoom: (roomId) => { const r = renovateRoom(stateRef.current, roomId); if (r.ok) { soundEngine.playUpgrade(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onDecorateRoom: (roomId) => { const r = decorateRoom(stateRef.current, roomId); if (r.ok) { soundEngine.playUpgrade(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onPurchaseEquipment: (idx, wsId, roomId) => { const r = purchaseEquipment(stateRef.current, idx, wsId, roomId); if (r.ok) { soundEngine.playUpgrade(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onRepairEquipment: actions.onRepairEquipment,
    onUpgradeEquipment: actions.onUpgradeEquipment,
    onReplaceEquipment: actions.onReplaceEquipment,
    onRelocateEquipment: (id, wsId, roomId) => { const r = relocateEquipment(stateRef.current, id, wsId, roomId); if (r.ok) soundEngine.playClick(); else if (r.error) showToast(r.error); forceUiSync(); },
    onSellEquipment: actions.onSellEquipment,
    onHireCandidate: (id) => { const r = hireCandidate(stateRef.current, id); if (r.ok) { soundEngine.playUpgrade(); saveToLocalStorage(stateRef.current); showToast(`Hired ${r.employee?.name}!`); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onRefreshCandidates: () => { refreshCandidates(stateRef.current); soundEngine.playClick(); forceUiSync(); },
    onBankDeposit: (a) => { const r = bankDeposit(stateRef.current, a); if (r.ok) { soundEngine.playCash(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onBankWithdraw: (a) => { const r = bankWithdraw(stateRef.current, a); if (r.ok) { soundEngine.playCash(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onTakeLoan: (a) => { const r = takeLoan(stateRef.current, a); if (r.ok) { soundEngine.playCash(); saveToLocalStorage(stateRef.current); showToast('Loan disbursed to cash.'); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onRepayLoan: (loanId, a) => { const r = repayLoan(stateRef.current, loanId, a); if (r.ok) { soundEngine.playClick(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onStartRepair: () => { const r = startInfrastructureRepair(stateRef.current); if (r.ok) { soundEngine.playUpgrade(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onBuyGenerator: () => { const r = buyGenerator(stateRef.current); if (r.ok) { soundEngine.playLevelUp(); saveToLocalStorage(stateRef.current); } else { soundEngine.playError(); if (r.error) showToast(r.error); } forceUiSync(); },
    onTriggerFault: (kind) => { const r = triggerInfrastructureFault(stateRef.current, kind); if (r.ok) soundEngine.playEvent(); forceUiSync(); },
  };

  const phase2Actions: Phase2ModalActions = {
    onClose: actions.onClose,
    onOpenModal: actions.onOpenModal,
    onPurchaseProperty: (id) => {
      const res = purchaseCityProperty(stateRef.current, id);
      if (res.ok) {
        soundEngine.playLevelUp();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onUpgradeProperty: (id) => {
      const res = upgradeCityProperty(stateRef.current, id);
      if (res.ok) {
        soundEngine.playUpgrade();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onTogglePropertyManager: (id) => {
      togglePropertyManager(stateRef.current, id);
      soundEngine.playClick();
      saveToLocalStorage(stateRef.current);
      forceUiSync();
    },
    onAcceptContract: (id) => {
      const res = acceptContract(stateRef.current, id);
      if (res.ok) {
        soundEngine.playNotify();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onCancelContract: (id) => {
      const res = cancelContract(stateRef.current, id);
      if (res.ok) {
        soundEngine.playClick();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onResolveEvent: (id, choice) => {
      const res = resolveGameEvent(stateRef.current, id, choice);
      if (res.ok) {
        soundEngine.playUpgrade();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
    },
    onTriggerNewsEvent: () => {
      const ev = triggerRandomEvent(stateRef.current);
      if (ev) {
        soundEngine.playEvent();
        saveToLocalStorage(stateRef.current);
      } else {
        showToast('Two live events already active.');
      }
      forceUiSync();
    },
    onSpinWheel: (useFree) => {
      const res = performLuckySpin(stateRef.current, useFree);
      if (res.ok) {
        soundEngine.playSpin();
        saveToLocalStorage(stateRef.current);
      } else {
        soundEngine.playError();
        if (res.error) showToast(res.error);
      }
      forceUiSync();
      return res;
    },
    onClaimAchievement: (id) => {
      const res = claimAchievement(stateRef.current, id);
      if (res.ok) {
        soundEngine.playLevelUp();
        saveToLocalStorage(stateRef.current);
      }
      forceUiSync();
    },
    onDismissLevelUp: () => {
      dismissLevelUpBanner(stateRef.current);
      soundEngine.playClick();
      forceUiSync();
    },
  };


  const phase3Actions: Phase3Actions = useMemo(
    () =>
      createPhase3Actions({
        getState: () => stateRef.current,
        commit: () => {
          saveToLocalStorage(stateRef.current);
          forceUiSync();
        },
        notify: (text) => showToast(text),
        play: (kind) => {
          if (kind === 'cash') soundEngine.playCash();
          else if (kind === 'upgrade') soundEngine.playUpgrade();
          else if (kind === 'levelup') soundEngine.playLevelUp();
          else if (kind === 'notify') soundEngine.playNotify();
          else if (kind === 'error') soundEngine.playError();
          else soundEngine.playClick();
        },
        close: actions.onClose,
        openModal: actions.onOpenModal,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Read live state (uiVersion forces fresh render on throttled sync ticks)
  void uiVersion;
  const handleCorporateResult = (result: { ok: boolean; error?: string; message?: string }) => {
    if (!result.ok) {
      soundEngine.playError();
      if (result.error) showToast(result.error);
    } else {
      soundEngine.playNotify();
      saveToLocalStorage(stateRef.current);
      if (result.message) showToast(result.message);
    }
    forceUiSync();
  };

  const phase4Actions: Phase4Actions = {
    onClose: actions.onClose,
    onOpenModal: actions.onOpenModal,
    onAppointExecutive: (employeeId, role) => handleCorporateResult(appointExecutive(stateRef.current, employeeId, role)),
    onRemoveExecutive: (executiveId) => handleCorporateResult(removeExecutive(stateRef.current, executiveId)),
    onProposeMotion: (input) => handleCorporateResult(proposeBoardMotion(stateRef.current, input)),
    onVote: (motionId, memberId, choice) => handleCorporateResult(castBoardVote(stateRef.current, motionId, memberId, choice)),
    onResolveMotion: (motionId) => handleCorporateResult(resolveBoardMotion(stateRef.current, motionId)),
    onAcquire: (offerId) => handleCorporateResult(acquireBusiness(stateRef.current, offerId)),
    onDeclineAcquisition: (offerId) => handleCorporateResult(declineAcquisition(stateRef.current, offerId)),
    onPartnership: (partnershipId, action) => handleCorporateResult(respondToPartnership(stateRef.current, partnershipId, action)),
    onRestoreBackup: () => {
      const restored = restoreSavedBackup();
      if (!restored) {
        showToast('No valid backup is available.');
        soundEngine.playError();
      } else {
        stateRef.current = restored;
        stateRef.current.saveStatus = 'recovered';
        stateRef.current.toastText = 'Valid backup restored. Your previous save was preserved.';
        stateRef.current.toastTimer = 5;
        soundEngine.playNotify();
        saveToLocalStorage(stateRef.current);
      }
      forceUiSync();
    },
    onTutorialStep: (step) => {
      advanceTutorial(stateRef.current, step);
      saveToLocalStorage(stateRef.current);
      if (step >= 4) actions.onClose();
      forceUiSync();
    },
    onDismissTutorial: () => { dismissTutorial(stateRef.current); saveToLocalStorage(stateRef.current); actions.onClose(); },
  };

  const state = stateRef.current;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#8bc6fc]">
      {/* Isolated Three.js WebGL Mount (never re-created by React HUD state!) */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* TITLE SCREEN OVERLAY over Live Isometric 3D Office */}
      {screen === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-between px-4 py-6 sm:py-8">
          <div className="flex flex-col items-center pt-1 sm:pt-3">
            <TitleLogoSvg className="w-[310px] sm:w-[440px] md:w-[500px]" />
          </div>

          <div className="pointer-events-auto flex w-full max-w-[270px] flex-col items-center gap-3 pb-2">
            <button
              type="button"
              data-start="true"
              onClick={startGame}
              className="clay-btn-green flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl py-3.5 font-display text-2xl font-bold tracking-wide"
            >
              <Play className="h-6 w-6 fill-current" />
              Play
            </button>

            <div className="flex w-full gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setScreen('playing');
                  setActiveModal('settings');
                }}
                className="clay-btn-blue flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl py-2.5 font-display text-base font-bold"
              >
                <Settings className="h-4 w-4" />
                Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setScreen('playing');
                  setActiveModal('about');
                }}
                className="clay-btn-purple flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl py-2.5 font-display text-base font-bold"
              >
                <Info className="h-4 w-4" />
                About
              </button>
            </div>

            <div className="pt-1 text-center text-xs font-extrabold text-[#1e3a8a] text-stroke-white whitespace-nowrap">
              Drag Pan · Scroll Zoom · Click Staff/Desk · Esc Pause
            </div>
          </div>
        </div>
      )}

      {/* PLAYING / PAUSED WORLD OVERLAYS */}
      {screen !== 'title' && (
        <>
          <ThoughtBubblesOverlay
            bubbles={bubbles}
            gains={gains}
            onClickBubble={(empId) => actions.onSelectEmployee(empId)}
          />

          <GameHud
            state={state}
            activeModal={activeModal}
            onSwitchFloor={(fid) => {
              const r = switchViewFloor(stateRef.current, fid);
              if (r.ok) soundEngine.playClick();
              else { soundEngine.playError(); if (r.error) showToast(r.error); }
              forceUiSync();
            }}
            onOpenModal={(m) => {
              soundEngine.playClick();
              setActiveModal(m);
              forceUiSync();
            }}
            onSetSpeed={(spd) => {
              soundEngine.playClick();
              stateRef.current.clock.speed = spd;
              forceUiSync();
            }}
            onZoom={(d) => sceneRef.current?.setZoomStep(d)}
            onResetCam={() => sceneRef.current?.resetCamera()}
            onPause={() => {
              soundEngine.playClick();
              setScreen('paused');
              setActiveModal('none');
            }}
          />

          <ManagementModals
            state={state}
            activeModal={activeModal}
            selectedEmployeeId={selectedEmpId}
            selectedWorkstationId={selectedWsId}
            isPaused={screen === 'paused'}
            actions={actions}
          />

          <Phase2Modals
            state={state}
            activeModal={activeModal}
            actions={phase2Actions}
          />

          <Phase2SystemsModals
            state={state}
            activeModal={activeModal}
            actions={phase2SystemsActions}
          />

          <Phase4Modals
            state={state}
            activeModal={activeModal}
            actions={phase4Actions}
          />

          <Phase3Modals
            state={state}
            activeModal={activeModal}
            actions={phase3Actions}
          />
        </>
      )}
    </div>
  );
}
