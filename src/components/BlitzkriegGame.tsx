"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { planNextAiAction } from "@/ai/tacticalAi";
import { sfx } from "@/audio/sfx";
import { BattleModal, type AnimSpeed } from "@/components/BattleModal";
import { CampaignTreeModal } from "@/components/CampaignTreeModal";
import { EvolutionTreeModal } from "@/components/EvolutionTreeModal";
import { HelpModal } from "@/components/HelpModal";
import { ProductionModal } from "@/components/ProductionModal";
import { ResultModal } from "@/components/ResultModal";
import { UnitInfoCard } from "@/components/UnitInfoCard";
import { ScenarioSelectModal } from "@/components/ScenarioSelectModal";
import { BLITZKRIEG_CAMPAIGN } from "@/data/campaign";
import { getScenarioById, SCENARIO_1, SCENARIOS } from "@/data/scenarios";
import { getTerrainSpec } from "@/data/terrains";
import { getUnitSpec } from "@/data/units";
import {
  advanceCampaign,
  createCampaignState,
  extractSurvivingCoreUnits,
  resolveCampaignBranch,
  type CampaignState,
} from "@/engine/campaign";
import { canAttackTarget, forecastCombat, getAttackableTargets, isLongRangeUnit } from "@/engine/combat";
import {
  getEnvironmentAttackModifier,
  getEnvironmentEffectSummary,
  getTimeOfDayLabel,
  getWeatherLabel,
} from "@/engine/environment";
import {
  airdropUnit,
  attackUnit,
  canEvolveUnit,
  canProduceAtTile,
  captureTile,
  countUnactedUnits,
  createScenarioState,
  endTurn,
  evolveUnit,
  finalizePendingMove,
  getAirdropHexes,
  getCapturePreview,
  getCargoUnits,
  getFactionIncome,
  getMergePreview,
  getResuppliableNeighbors,
  getUnloadableHexes,
  isHomeProductionFacility,
  loadUnit,
  MAX_UNIT_HP,
  mergeUnits,
  moveUnit,
  produceUnit,
  resupplyAdjacent,
  undoLastMove,
  unloadUnit,
  waitUnit,
} from "@/engine/gameState";
import { hexDistance, hexKey } from "@/engine/hex";
import {
  computeLoadableTransports,
  computeMergeableTargets,
  computeReachableHexes,
  getTileAt,
  getUnitAt,
  type LoadTargetNode,
  type MergeTargetNode,
} from "@/engine/movement";
import type { CombatResult, GameState, HexCoord, ScenarioDef, UnitInstance } from "@/engine/types";
import { isUnitVisible, isUnitVisibleTo } from "@/engine/visibility";
import { resolveModalVisibility } from "@/lib/modal-visibility";
import { MapCanvasRenderer } from "@/render/mapCanvas";

function animSpeedLabel(speed: AnimSpeed): string {
  if (speed === "normal") return "通常";
  if (speed === "fast") return "高速";
  return "OFF";
}

function countBases(state: GameState, faction: "germany" | "allies"): number {
  return state.tiles.filter(
    (t) =>
      t.owner === faction &&
      (t.terrain === "city" ||
        t.terrain === "factory" ||
        t.terrain === "airport" ||
        t.terrain === "port" ||
        t.terrain === "hq")
  ).length;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function BlitzkriegGame() {
  const [currentScenario, setCurrentScenario] = useState<ScenarioDef>(SCENARIO_1);
  const [scenarioModalOpen, setScenarioModalOpen] = useState(false);
  const [campaignState, setCampaignState] = useState<CampaignState>(() =>
    createCampaignState(BLITZKRIEG_CAMPAIGN)
  );
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [evolutionModalOpen, setEvolutionModalOpen] = useState(false);
  const [state, setState] = useState<GameState>(() => createScenarioState(SCENARIO_1, false));
  const [selectedUnitUid, setSelectedUnitUid] = useState<string | null>(null);
  const [unloadCargoUid, setUnloadCargoUid] = useState<string | null>(null);
  const [selectedFacility, setSelectedFacility] = useState<HexCoord | null>(null);
  const [hoveredHex, setHoveredHex] = useState<HexCoord | null>(null);
  const [produceModalOpen, setProduceModalOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [animSpeed, setAnimSpeed] = useState<AnimSpeed>("normal");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [battleResult, setBattleResult] = useState<CombatResult | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<MapCanvasRenderer | null>(null);
  const stateRef = useRef(state);
  const animSpeedRef = useRef(animSpeed);
  const battleResolveRef = useRef<(() => void) | null>(null);
  const pointerDownRef = useRef(false);
  const dragMovedRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const hoveredHexRef = useRef<HexCoord | null>(null);
  const viewStateRef = useRef<{
    selectedUnitUid: string | null;
    unloadCargoUid: string | null;
    hoveredHex: HexCoord | null;
    reachable: ReturnType<typeof computeReachableHexes>;
    attackableUids: Set<string>;
    mergeableUids: Set<string>;
    loadableTransportUids: Set<string>;
    unloadTargetKeys: Set<string>;
    unloadModeLabel: "降車" | "揚陸" | "降下";
    selectedFacility: HexCoord | null;
    capturableReachableKeys: Set<string>;
    canCaptureSelectedTile: boolean;
  }>({
    selectedUnitUid: null,
    unloadCargoUid: null,
    hoveredHex: null,
    reachable: new Map(),
    attackableUids: new Set(),
    mergeableUids: new Set(),
    loadableTransportUids: new Set(),
    unloadTargetKeys: new Set(),
    unloadModeLabel: "降車",
    selectedFacility: null,
    capturableReachableKeys: new Set(),
    canCaptureSelectedTile: false,
  });

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    animSpeedRef.current = animSpeed;
  }, [animSpeed]);

  const selectedUnit = useMemo(
    () => (selectedUnitUid ? state.units.find((u) => u.uid === selectedUnitUid) ?? null : null),
    [selectedUnitUid, state.units]
  );

  const reachable = useMemo(() => {
    if (!selectedUnit || selectedUnit.faction !== "germany" || state.activeFaction !== "germany" || aiBusy) {
      return new Map();
    }
    return selectedUnit.hasMoved || selectedUnit.hasActed ? new Map() : computeReachableHexes(state, selectedUnit);
  }, [aiBusy, selectedUnit, state]);

  const capturePreview = useMemo(() => {
    if (!selectedUnit || aiBusy || state.activeFaction !== "germany") return null;
    return getCapturePreview(state, selectedUnit);
  }, [aiBusy, selectedUnit, state]);

  const capturableReachableKeys = useMemo(() => {
    const keys = new Set<string>();
    if (!selectedUnit || selectedUnit.faction !== "germany" || selectedUnit.hasActed || aiBusy) {
      return keys;
    }
    if (!getUnitSpec(selectedUnit.specId).canCapture) return keys;
    for (const node of reachable.values()) {
      const tile = getTileAt(state, node.col, node.row);
      if (!tile) continue;
      if (getTerrainSpec(tile.terrain).capturable && tile.owner !== selectedUnit.faction) {
        keys.add(hexKey(node.col, node.row));
      }
    }
    return keys;
  }, [aiBusy, reachable, selectedUnit, state]);

  const attackableUids = useMemo(() => {
    if (!selectedUnit || selectedUnit.faction !== "germany" || state.activeFaction !== "germany" || aiBusy) {
      return new Set<string>();
    }
    const targets = getAttackableTargets(state, selectedUnit, selectedUnit.hasMoved);
    return new Set(targets.map((t) => t.uid));
  }, [aiBusy, selectedUnit, state]);

  const mergeableTargets = useMemo((): Map<string, MergeTargetNode> => {
    if (!selectedUnit || selectedUnit.faction !== "germany" || state.activeFaction !== "germany" || aiBusy) {
      return new Map<string, MergeTargetNode>();
    }
    return computeMergeableTargets(state, selectedUnit);
  }, [aiBusy, selectedUnit, state]);

  const mergeableUids = useMemo(
    () => new Set(mergeableTargets.keys()),
    [mergeableTargets]
  );

  const adjacentMergeTargets = useMemo(() => {
    if (!selectedUnit) return [];
    return Array.from(mergeableTargets.values()).filter(
      (n) => hexDistance({ col: selectedUnit.col, row: selectedUnit.row }, { col: n.target.col, row: n.target.row }) === 1
    );
  }, [mergeableTargets, selectedUnit]);

  const loadableTransports = useMemo((): Map<string, LoadTargetNode> => {
    if (!selectedUnit || selectedUnit.faction !== "germany" || state.activeFaction !== "germany" || aiBusy) {
      return new Map<string, LoadTargetNode>();
    }
    return computeLoadableTransports(state, selectedUnit);
  }, [aiBusy, selectedUnit, state]);

  const loadableTransportUids = useMemo(
    () => new Set(loadableTransports.keys()),
    [loadableTransports]
  );

  const adjacentLoadableTransports = useMemo(() => {
    if (!selectedUnit) return [];
    return Array.from(loadableTransports.values()).filter(
      (n) =>
        hexDistance(
          { col: selectedUnit.col, row: selectedUnit.row },
          { col: n.transport.col, row: n.transport.row }
        ) === 1
    );
  }, [loadableTransports, selectedUnit]);

  const selectedCargoUnits = useMemo(
    () => (selectedUnit ? getCargoUnits(state, selectedUnit.uid) : []),
    [selectedUnit, state]
  );

  const unloadModeInfo = useMemo((): {
    keys: Set<string>;
    label: "降車" | "揚陸" | "降下";
    isAirdrop: boolean;
  } => {
    if (!selectedUnit || !unloadCargoUid || aiBusy || state.activeFaction !== "germany") {
      return { keys: new Set(), label: "降車", isAirdrop: false };
    }
    const spec = getUnitSpec(selectedUnit.specId);
    const normalHexes = getUnloadableHexes(state, selectedUnit, unloadCargoUid);
    if (normalHexes.length > 0) {
      return {
        keys: new Set(normalHexes.map((h) => hexKey(h.col, h.row))),
        label: spec.domain === "sea" ? "揚陸" : "降車",
        isAirdrop: false,
      };
    }
    if (spec.canAirdrop) {
      const dropHexes = getAirdropHexes(state, selectedUnit, unloadCargoUid);
      if (dropHexes.length > 0) {
        return {
          keys: new Set(dropHexes.map((h) => hexKey(h.col, h.row))),
          label: "降下",
          isAirdrop: true,
        };
      }
    }
    return { keys: new Set(), label: "降車", isAirdrop: false };
  }, [aiBusy, selectedUnit, state, unloadCargoUid]);

  const hoveredUnit: UnitInstance | null = useMemo(() => {
    if (!hoveredHex) return null;
    const u = getUnitAt(state, hoveredHex.col, hoveredHex.row);
    if (!u) return null;
    if (!isUnitVisibleTo(state, u.faction, u.col, u.row, "germany")) return null;
    return u;
  }, [hoveredHex, state]);

  const forecast = useMemo(() => {
    if (!selectedUnit || !hoveredUnit || !attackableUids.has(hoveredUnit.uid)) return null;
    return forecastCombat(state, selectedUnit, hoveredUnit);
  }, [attackableUids, hoveredUnit, selectedUnit, state]);

  const mergePreview = useMemo(() => {
    if (!selectedUnit || !hoveredUnit || !mergeableUids.has(hoveredUnit.uid)) return null;
    return getMergePreview(state, selectedUnit, hoveredUnit);
  }, [hoveredUnit, mergeableUids, selectedUnit, state]);

  useEffect(() => {
    viewStateRef.current = {
      selectedUnitUid,
      unloadCargoUid,
      hoveredHex,
      reachable,
      attackableUids,
      mergeableUids,
      loadableTransportUids,
      unloadTargetKeys: unloadModeInfo.keys,
      unloadModeLabel: unloadModeInfo.label,
      selectedFacility,
      capturableReachableKeys,
      canCaptureSelectedTile: capturePreview !== null,
    };
  }, [
    attackableUids,
    capturableReachableKeys,
    capturePreview,
    hoveredHex,
    loadableTransportUids,
    mergeableUids,
    reachable,
    selectedFacility,
    selectedUnitUid,
    unloadCargoUid,
    unloadModeInfo,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new MapCanvasRenderer(canvas);
    rendererRef.current = renderer;
    renderer.resize(stateRef.current);
    renderer.fitToState(stateRef.current);

    let rafId = 0;
    const loop = (now: number) => {
      renderer.render(stateRef.current, {
        ...viewStateRef.current,
        pulseTime: now,
      });
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    const onResize = () => {
      renderer.resize(stateRef.current);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      rendererRef.current = null;
    };
  }, []);

  const playCutscene = useCallback((result: CombatResult): Promise<void> => {
    if (animSpeedRef.current === "off") {
      if (result.attackerWeaponIndex === 0 && getUnitSpec(result.attackerSpecId).category === "bomber") {
        sfx.diveBomb();
      } else {
        sfx.cannon();
      }
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      battleResolveRef.current = resolve;
      setBattleResult(result);
    });
  }, []);

  const handleBattleDone = useCallback(() => {
    setBattleResult(null);
    const fn = battleResolveRef.current;
    battleResolveRef.current = null;
    if (fn) fn();
  }, []);

  const runAiTurn = useCallback(async (initialState: GameState) => {
    let cur = initialState;
    setAiBusy(true);
    setSelectedUnitUid(null);
    setUnloadCargoUid(null);
    setSelectedFacility(null);
    setProduceModalOpen(false);

    let safety = 0;
    while (cur.activeFaction === "allies" && cur.result === "ongoing" && safety < 80) {
      safety += 1;
      const action = planNextAiAction(cur);

      if (action.type === "end_turn") {
        cur = endTurn(cur);
        stateRef.current = cur;
        setState(cur);
        sfx.turnStart();
        break;
      }

      if (action.type === "produce") {
        cur = produceUnit(cur, action.specId, action.col, action.row);
        stateRef.current = cur;
        setState(cur);
        await sleep(220);
        continue;
      }

      if (action.type === "evolve") {
        cur = evolveUnit(cur, action.uid);
        stateRef.current = cur;
        setState(cur);
        await sleep(220);
        continue;
      }

      if (action.type === "unload") {
        cur = action.airdrop
          ? airdropUnit(cur, action.uid, action.cargoUid, action.to.col, action.to.row)
          : unloadUnit(cur, action.uid, action.cargoUid, action.to.col, action.to.row);
        stateRef.current = cur;
        setState(cur);
        sfx.move();
        await sleep(220);
        continue;
      }

      if (action.type === "move_and_wait") {
        cur = moveUnit(cur, action.uid, action.moveTo.col, action.moveTo.row);
        cur = waitUnit(cur, action.uid);
        stateRef.current = cur;
        setState(cur);
        sfx.move();
        await sleep(200);
        continue;
      }

      if (action.type === "move_and_capture") {
        if (action.moveTo) {
          cur = moveUnit(cur, action.uid, action.moveTo.col, action.moveTo.row);
          stateRef.current = cur;
          setState(cur);
          sfx.move();
          await sleep(180);
        }
        cur = captureTile(cur, action.uid);
        stateRef.current = cur;
        setState(cur);
        sfx.capture();
        await sleep(220);
        continue;
      }

      if (action.type === "move_and_resupply") {
        if (action.moveTo) {
          cur = moveUnit(cur, action.uid, action.moveTo.col, action.moveTo.row);
          stateRef.current = cur;
          setState(cur);
          sfx.move();
          await sleep(180);
        }
        cur = resupplyAdjacent(cur, action.uid);
        stateRef.current = cur;
        setState(cur);
        sfx.capture();
        await sleep(200);
        continue;
      }

      if (action.type === "move_and_attack") {
        if (action.moveTo) {
          cur = moveUnit(cur, action.uid, action.moveTo.col, action.moveTo.row);
          stateRef.current = cur;
          setState(cur);
          sfx.move();
          await sleep(180);
        }
        const res = attackUnit(cur, action.uid, action.targetUid);
        if (res) {
          cur = res.nextState;
          stateRef.current = cur;
          setState(cur);
          const attackerPos = cur.units.find((u) => u.uid === action.uid);
          const involvesVisible =
            isUnitVisibleTo(
              cur,
              res.result.attackerFaction,
              attackerPos?.col ?? 0,
              attackerPos?.row ?? 0,
              "germany"
            ) || res.result.defenderFaction === "germany";
          if (involvesVisible) {
            await playCutscene(res.result);
          } else {
            await sleep(180);
          }
        } else {
          cur = waitUnit(cur, action.uid);
          stateRef.current = cur;
          setState(cur);
        }
        continue;
      }

      if (action.type === "wait") {
        cur = waitUnit(cur, action.uid);
        stateRef.current = cur;
        setState(cur);
        await sleep(80);
      }
    }

    setAiBusy(false);
    if (cur.result !== "ongoing") {
      sfx.victory();
    }
  }, [playCutscene]);

  const handleHexClick = useCallback(
    async (coord: HexCoord) => {
      const cur = stateRef.current;
      if (aiBusy || cur.activeFaction !== "germany" || cur.result !== "ongoing") return;

      const clickedUnit = getUnitAt(cur, coord.col, coord.row);
      const clickedVisibleUnit =
        clickedUnit && isUnitVisible(cur, clickedUnit, "germany") ? clickedUnit : undefined;
      const clickedTile = getTileAt(cur, coord.col, coord.row);
      const sel = viewStateRef.current.selectedUnitUid
        ? cur.units.find((u) => u.uid === viewStateRef.current.selectedUnitUid) ?? null
        : null;
      const activeUnloadCargoUid = viewStateRef.current.unloadCargoUid;

      if (
        sel &&
        activeUnloadCargoUid &&
        viewStateRef.current.unloadTargetKeys.has(hexKey(coord.col, coord.row))
      ) {
        const isDrop = viewStateRef.current.unloadModeLabel === "降下";
        const next = isDrop
          ? airdropUnit(cur, sel.uid, activeUnloadCargoUid, coord.col, coord.row)
          : unloadUnit(cur, sel.uid, activeUnloadCargoUid, coord.col, coord.row);
        if (next !== cur) {
          stateRef.current = next;
          setState(next);
          setUnloadCargoUid(null);
          const updatedSel = next.units.find((u) => u.uid === sel.uid);
          if (
            !updatedSel ||
            updatedSel.hasActed ||
            (updatedSel.cargoUids?.length ?? 0) === 0
          ) {
            setSelectedUnitUid(null);
          }
          setSelectedFacility(null);
          sfx.move();
          return;
        }
      }

      if (
        sel &&
        clickedVisibleUnit &&
        viewStateRef.current.attackableUids.has(clickedVisibleUnit.uid) &&
        canAttackTarget(cur, sel, clickedVisibleUnit, sel.hasMoved)
      ) {
        const res = attackUnit(cur, sel.uid, clickedVisibleUnit.uid);
        if (res) {
          stateRef.current = res.nextState;
          setState(res.nextState);
          setUnloadCargoUid(null);
          setSelectedUnitUid(res.nextState.units.some((u) => u.uid === sel.uid) ? sel.uid : null);
          setSelectedFacility(null);
          await playCutscene(res.result);
          if (res.nextState.result !== "ongoing") sfx.victory();
        }
        return;
      }

      if (sel && clickedUnit && viewStateRef.current.loadableTransportUids.has(clickedUnit.uid)) {
        const next = loadUnit(cur, sel.uid, clickedUnit.uid);
        if (next !== cur) {
          stateRef.current = next;
          setState(next);
          setUnloadCargoUid(null);
          setSelectedUnitUid(clickedUnit.uid);
          setSelectedFacility(null);
          sfx.capture();
          return;
        }
      }

      if (sel && !clickedVisibleUnit && viewStateRef.current.reachable.has(`${coord.col},${coord.row}`)) {
        const next = moveUnit(cur, sel.uid, coord.col, coord.row);
        stateRef.current = next;
        setState(next);
        setUnloadCargoUid(null);
        const wasAmbushed =
          next.log[0] !== cur.log[0] && Boolean(next.log[0]?.text.includes("遭遇・待ち伏せ"));
        if (wasAmbushed) sfx.cannon();
        else sfx.move();
        setSelectedFacility(null);
        return;
      }

      if (sel && clickedUnit && viewStateRef.current.mergeableUids.has(clickedUnit.uid)) {
        const next = mergeUnits(cur, sel.uid, clickedUnit.uid);
        if (next !== cur) {
          stateRef.current = next;
          setState(next);
          setUnloadCargoUid(null);
          setSelectedUnitUid(clickedUnit.uid);
          setSelectedFacility(null);
          sfx.capture();
          return;
        }
      }

      if (clickedUnit && clickedUnit.faction === "germany") {
        if (clickedUnit.uid !== sel?.uid) {
          const committed = finalizePendingMove(cur);
          if (committed !== cur) {
            stateRef.current = committed;
            setState(committed);
          }
        }
        setUnloadCargoUid(null);
        setSelectedUnitUid(clickedUnit.uid);
        setSelectedFacility(null);
        sfx.select();
        return;
      }

      const committed = finalizePendingMove(cur);
      if (committed !== cur) {
        stateRef.current = committed;
        setState(committed);
      }

      if (!clickedUnit && clickedTile && canProduceAtTile(cur, clickedTile, "germany")) {
        setUnloadCargoUid(null);
        setSelectedUnitUid(null);
        setSelectedFacility({ col: clickedTile.col, row: clickedTile.row });
        setProduceModalOpen(true);
        sfx.select();
        return;
      }

      if (
        !clickedUnit &&
        clickedTile &&
        clickedTile.owner === "germany" &&
        getTerrainSpec(clickedTile.terrain).producesDomain !== null
      ) {
        setUnloadCargoUid(null);
        setSelectedUnitUid(null);
        setSelectedFacility({ col: clickedTile.col, row: clickedTile.row });
        setProduceModalOpen(false);
        sfx.cursor();
        return;
      }

      setUnloadCargoUid(null);
      setSelectedUnitUid(null);
      setSelectedFacility(null);
    },
    [aiBusy, playCutscene]
  );

  const handleCancelOrUndo = useCallback(() => {
    if (aiBusy) return;
    if (unloadCargoUid !== null) {
      setUnloadCargoUid(null);
      sfx.cursor();
      return;
    }
    const cur = stateRef.current;
    if (cur.undoMove && cur.activeFaction === "germany") {
      const uid = cur.undoMove.uid;
      const next = undoLastMove(cur);
      stateRef.current = next;
      setState(next);
      setSelectedUnitUid(uid);
      setSelectedFacility(null);
      sfx.cursor();
      return;
    }
    if (selectedUnitUid !== null || selectedFacility !== null || produceModalOpen) {
      setSelectedUnitUid(null);
      setSelectedFacility(null);
      setProduceModalOpen(false);
      sfx.cursor();
    }
  }, [aiBusy, produceModalOpen, selectedFacility, selectedUnitUid, unloadCargoUid]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (helpModalOpen) {
        setHelpModalOpen(false);
        return;
      }
      if (campaignModalOpen) {
        setCampaignModalOpen(false);
        return;
      }
      if (evolutionModalOpen) {
        setEvolutionModalOpen(false);
        return;
      }
      if (scenarioModalOpen) {
        setScenarioModalOpen(false);
        return;
      }
      if (produceModalOpen) {
        setProduceModalOpen(false);
        return;
      }
      handleCancelOrUndo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [campaignModalOpen, evolutionModalOpen, handleCancelOrUndo, helpModalOpen, produceModalOpen, scenarioModalOpen]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    pointerDownRef.current = true;
    dragMovedRef.current = false;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    if (pointerDownRef.current) {
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        dragMovedRef.current = true;
        renderer.panBy(dx, dy);
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
        return;
      }
    }
    const nextHex = renderer.screenToHex(e.clientX, e.clientY, stateRef.current);
    const prevHex = hoveredHexRef.current;
    if (nextHex?.col !== prevHex?.col || nextHex?.row !== prevHex?.row) {
      hoveredHexRef.current = nextHex;
      setHoveredHex(nextHex);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    if (!pointerDownRef.current) return;
    pointerDownRef.current = false;
    const renderer = rendererRef.current;
    if (!dragMovedRef.current && renderer) {
      const coord = renderer.screenToHex(e.clientX, e.clientY, stateRef.current);
      if (coord) {
        void handleHexClick(coord);
      }
    }
  };

  const gerBases = countBases(state, "germany");
  const allBases = countBases(state, "allies");
  const gerIncome = getFactionIncome(state, "germany");
  const unactedStats = countUnactedUnits(state, "germany");
  const canUndo = Boolean(state.undoMove) && !aiBusy && state.activeFaction === "germany";

  const inspectCoord = hoveredHex ?? selectedFacility ?? (selectedUnit ? { col: selectedUnit.col, row: selectedUnit.row } : null);
  const inspectTile = inspectCoord ? getTileAt(state, inspectCoord.col, inspectCoord.row) : undefined;
  const showHoveredCard = hoveredUnit !== null && hoveredUnit.uid !== selectedUnit?.uid;

  const facilityTile = selectedFacility ? getTileAt(state, selectedFacility.col, selectedFacility.row) : undefined;
  const canProduceHere =
    !selectedUnit &&
    !aiBusy &&
    facilityTile !== undefined &&
    canProduceAtTile(state, facilityTile, "germany");

  let hintText = "歩兵を中立/敵拠点へ移動して占領 / 行動終了した部隊には左下に E マーク表示";
  if (capturePreview && selectedUnit) {
    hintText = canUndo
      ? `この${capturePreview.terrainName}は占領できます！「占領」を押す（右クリック / Esc で移動取消）`
      : `この${capturePreview.terrainName}は占領できます！「占領」ボタンを押してください（占領度0で制圧）`;
  } else if (canUndo && selectedUnit?.hasActed) {
    hintText = "移動完了（E）: 右クリック / Esc で移動取消できます（他部隊選択で確定）";
  } else if (canUndo) {
    hintText =
      mergeableUids.size > 0
        ? "移動後: 緑枠「合流」・攻撃・占領・待機を実行、または右クリック / Esc で移動取消"
        : "移動後: 攻撃・占領・待機を実行、または右クリック / Esc で移動取消";
  } else if (selectedUnit && selectedUnit.faction === "germany" && !selectedUnit.hasActed && !aiBusy) {
    const selSpec = getUnitSpec(selectedUnit.specId);
    const mergeHint = mergeableUids.size > 0 ? " / 緑枠「合流」:同一部隊へ合流" : "";
    if (isLongRangeUnit(selSpec)) {
      hintText = `長射程部隊（移動後攻撃不可）: 青マスへ移動すると行動終了 / 移動前に赤枠の敵へ砲撃可能${mergeHint}`;
    } else if (selSpec.canCapture) {
      hintText = `青マス:移動 / 黄枠「占領可」:拠点へ移動して占領 / 赤枠:攻撃${mergeHint}`;
    } else {
      hintText = `青マス:移動先 / 赤枠:攻撃対象${mergeHint} / 行動後は「待機」`;
    }
  } else if (canProduceHere && facilityTile) {
    hintText = `${getTerrainSpec(facilityTile.terrain).name}(${facilityTile.col},${facilityTile.row}) 選択中（初期拠点・生産可）`;
  } else if (
    !selectedUnit &&
    !aiBusy &&
    facilityTile &&
    getTerrainSpec(facilityTile.terrain).producesDomain !== null &&
    facilityTile.owner === "germany" &&
    !isHomeProductionFacility(facilityTile, "germany")
  ) {
    hintText = `${getTerrainSpec(facilityTile.terrain).name}(${facilityTile.col},${facilityTile.row}) は占領拠点のため生産不可（補給・修理専用）`;
  }

  const handleCaptureSelected = () => {
    if (!selectedUnit || aiBusy) return;
    const next = captureTile(stateRef.current, selectedUnit.uid);
    stateRef.current = next;
    setState(next);
    sfx.capture();
    setSelectedUnitUid(null);
    if (next.result !== "ongoing") sfx.victory();
  };

  const loadScenario = useCallback((scenario: ScenarioDef, carryoverCount = 0) => {
    const baseNext = createScenarioState(scenario, stateRef.current.fogOfWar);
    const next: GameState =
      carryoverCount > 0
        ? {
            ...baseNext,
            log: [
              {
                turn: 1,
                faction: "germany",
                text: `精鋭コア部隊 ${carryoverCount} 部隊を前作戦から引き継いで配備！`,
                kind: "info",
              },
              ...baseNext.log,
            ],
          }
        : baseNext;
    setCurrentScenario(scenario);
    setCampaignState((prev) => ({
      ...prev,
      currentScenarioId: scenario.id,
      completed: false,
    }));
    stateRef.current = next;
    setState(next);
    setSelectedUnitUid(null);
    setSelectedFacility(null);
    setHoveredHex(null);
    hoveredHexRef.current = null;
    setProduceModalOpen(false);
    setScenarioModalOpen(false);
    setCampaignModalOpen(false);
    setEvolutionModalOpen(false);
    setAiBusy(false);
    rendererRef.current?.fitToState(next);
    sfx.turnStart();
  }, []);

  const handleAdvanceCampaign = useCallback(() => {
    const { nextCampaign, nextScenario } = advanceCampaign(
      BLITZKRIEG_CAMPAIGN,
      campaignState,
      stateRef.current,
      getScenarioById
    );
    setCampaignState(nextCampaign);
    if (nextScenario) {
      loadScenario(nextScenario, nextCampaign.coreUnits.length);
    } else {
      setCampaignModalOpen(true);
    }
  }, [campaignState, loadScenario]);

  const handleRestartCampaign = useCallback(() => {
    setCampaignState(createCampaignState(BLITZKRIEG_CAMPAIGN));
    setCampaignModalOpen(false);
    loadScenario(SCENARIO_1);
  }, [loadScenario]);

  const resultBranch = useMemo(() => {
    if (state.result === "ongoing") return null;
    return resolveCampaignBranch(BLITZKRIEG_CAMPAIGN, state.scenarioId, state.result);
  }, [state.result, state.scenarioId]);

  const nextScenarioName = useMemo(() => {
    if (!resultBranch?.nextScenarioId) return null;
    return getScenarioById(resultBranch.nextScenarioId)?.name ?? resultBranch.nextScenarioId;
  }, [resultBranch]);

  const survivingCore = useMemo(() => {
    if (state.result === "ongoing" || state.result === "defeat") return [];
    return extractSurvivingCoreUnits(state);
  }, [state]);

  const modals = resolveModalVisibility({
    result: state.result,
    battleOpen: battleResult !== null,
    produceOpen: produceModalOpen,
    helpOpen: helpModalOpen,
    scenarioOpen: scenarioModalOpen,
    campaignOpen: campaignModalOpen,
    evolutionOpen: evolutionModalOpen,
  });

  return (
    <div id="app">
      <header className="topbar">
        <div className="topbar-left">
          <h1 className="game-title">電撃戦線 1939</h1>
          <span className={`faction-pill ${state.activeFaction}`}>
            {state.activeFaction === "germany" ? "ドイツ軍" : "連合軍"}手番
          </span>
          <span className="stat-chip">
            <span className="lbl">T</span>
            <strong>
              {state.turn}/{state.maxTurns}
            </strong>
          </span>
          <span className="stat-chip">
            <span className="lbl">未行動</span>
            <strong>{unactedStats.unacted}</strong>
            <span className="lbl">/{unactedStats.total}</span>
          </span>
          <span
            className={`stat-chip weather-chip ${state.weather}`}
            title={getEnvironmentEffectSummary(state.weather, state.timeOfDay)}
          >
            {getWeatherLabel(state.weather)}
          </span>
          <span
            className={`stat-chip time-chip ${state.timeOfDay}`}
            title={getEnvironmentEffectSummary(state.weather, state.timeOfDay)}
          >
            {getTimeOfDayLabel(state.timeOfDay)}
          </span>
          <span className="stat-chip">
            <span className="lbl">資金</span>
            <strong>{state.funds.germany}</strong>
            <span className="lbl">(+{gerIncome})</span>
          </span>
          <span className="stat-chip">
            <span className="lbl">拠点</span>
            <strong>{gerBases}</strong>:{allBases}
          </span>
        </div>
        <div className="topbar-right">
          <button
            type="button"
            className="cmd-btn"
            disabled={aiBusy}
            onClick={() => {
              setEvolutionModalOpen(true);
              sfx.cursor();
            }}
          >
            兵器図鑑
          </button>
          <button
            type="button"
            className="cmd-btn"
            disabled={aiBusy}
            onClick={() => {
              setCampaignModalOpen(true);
              sfx.cursor();
            }}
          >
            戦線ルート
          </button>
          <button
            type="button"
            className="cmd-btn"
            disabled={aiBusy}
            onClick={() => {
              setScenarioModalOpen(true);
              sfx.cursor();
            }}
          >
            作戦選択
          </button>
          <button
            type="button"
            className="cmd-btn"
            onClick={() => {
              setHelpModalOpen(true);
              sfx.cursor();
            }}
          >
            操作ガイド
          </button>
          <button
            type="button"
            className={`cmd-btn ${state.fogOfWar ? "active" : ""}`}
            onClick={() => {
              setState((prev) => ({ ...prev, fogOfWar: !prev.fogOfWar }));
              sfx.cursor();
            }}
          >
            索敵:{state.fogOfWar ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            className="cmd-btn"
            onClick={() => {
              setAnimSpeed((prev) => (prev === "normal" ? "fast" : prev === "fast" ? "off" : "normal"));
              sfx.cursor();
            }}
          >
            戦闘アニメ:{animSpeedLabel(animSpeed)}
          </button>
          <button
            type="button"
            className="cmd-btn"
            onClick={() => {
              const next = !soundEnabled;
              sfx.enabled = next;
              setSoundEnabled(next);
            }}
          >
            音:{soundEnabled ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            className="cmd-btn"
            disabled={!canUndo}
            title="右クリック / Esc でも移動取消できます"
            onClick={() => {
              if (!canUndo) return;
              handleCancelOrUndo();
            }}
          >
            移動取消
          </button>
          <button
            type="button"
            className="cmd-btn primary"
            disabled={aiBusy || state.result !== "ongoing"}
            onClick={() => {
              if (aiBusy || state.result !== "ongoing") return;
              setSelectedUnitUid(null);
              setSelectedFacility(null);
              setProduceModalOpen(false);
              const next = endTurn(stateRef.current);
              stateRef.current = next;
              setState(next);
              sfx.turnStart();
              if (next.activeFaction === "allies") {
                void runAiTurn(next);
              }
            }}
          >
            ターン終了
          </button>
        </div>
      </header>

      <main className="workspace">
        <section className="map-column">
          <div className="canvas-wrap">
            <canvas
              ref={canvasRef}
              id="map-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={() => {
                pointerDownRef.current = false;
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                handleCancelOrUndo();
              }}
            />
            <div className="map-overlay-tools">
              <button
                type="button"
                className="cmd-btn"
                title="拡大"
                onClick={() => {
                  const r = rendererRef.current;
                  if (r) r.setZoom(r.getRadius() + 5);
                }}
              >
                +
              </button>
              <button
                type="button"
                className="cmd-btn"
                title="縮小"
                onClick={() => {
                  const r = rendererRef.current;
                  if (r) r.setZoom(r.getRadius() - 5);
                }}
              >
                -
              </button>
              <button
                type="button"
                className="cmd-btn"
                title="全体表示"
                onClick={() => rendererRef.current?.fitToState(stateRef.current)}
              >
                全体
              </button>
            </div>
            {aiBusy ? <div className="ai-banner">敵軍思考中…</div> : null}
            {selectedUnit && capturePreview && !aiBusy ? (
              <div className="capture-floating-bar">
                <span className="capture-floating-text">
                  {capturePreview.terrainName}を占領可能（占領度 {capturePreview.currentProgress} → {capturePreview.nextProgress}）
                </span>
                <button
                  type="button"
                  className="cmd-btn primary"
                  onClick={handleCaptureSelected}
                >
                  {capturePreview.willComplete ? "占領を完了する！" : "この拠点を占領する"}
                </button>
              </div>
            ) : null}
          </div>

          <div className="action-bar">
            <div className="action-buttons">
              {selectedUnit && selectedUnit.faction === "germany" && !selectedUnit.hasActed && !aiBusy ? (
                <>
                  {capturePreview ? (
                    <button
                      type="button"
                      className="cmd-btn primary"
                      onClick={handleCaptureSelected}
                    >
                      {capturePreview.willComplete
                        ? "占領完了！"
                        : `占領（残${capturePreview.currentProgress}→${capturePreview.nextProgress}）`}
                    </button>
                  ) : null}
                  {adjacentLoadableTransports.map((node) => {
                    const tSpec = getUnitSpec(node.transport.specId);
                    return (
                      <button
                        key={node.transport.uid}
                        type="button"
                        className="cmd-btn transport-btn"
                        onClick={() => {
                          const next = loadUnit(stateRef.current, selectedUnit.uid, node.transport.uid);
                          if (next !== stateRef.current) {
                            stateRef.current = next;
                            setState(next);
                            setUnloadCargoUid(null);
                            setSelectedUnitUid(node.transport.uid);
                            setSelectedFacility(null);
                            sfx.capture();
                          }
                        }}
                      >
                        搭載（{tSpec.shortName}）
                      </button>
                    );
                  })}
                  {selectedCargoUnits.map((cargo) => {
                    const tSpec = getUnitSpec(selectedUnit.specId);
                    const cSpec = getUnitSpec(cargo.specId);
                    const normalHexes = getUnloadableHexes(state, selectedUnit, cargo.uid);
                    const dropHexes =
                      normalHexes.length === 0 && tSpec.canAirdrop
                        ? getAirdropHexes(state, selectedUnit, cargo.uid)
                        : [];
                    if (normalHexes.length === 0 && dropHexes.length === 0) return null;
                    const label =
                      normalHexes.length > 0
                        ? `${tSpec.domain === "sea" ? "揚陸" : "降車"}（${cSpec.shortName}）`
                        : `空挺降下（${cSpec.shortName}）`;
                    const isActive = unloadCargoUid === cargo.uid;
                    return (
                      <button
                        key={cargo.uid}
                        type="button"
                        className={`cmd-btn transport-btn ${isActive ? "active" : ""}`}
                        onClick={() => {
                          setUnloadCargoUid(isActive ? null : cargo.uid);
                          sfx.cursor();
                        }}
                      >
                        {isActive ? `${label} 取消` : label}
                      </button>
                    );
                  })}
                  {adjacentMergeTargets.map((node) => {
                    const afterHp = Math.min(MAX_UNIT_HP, node.target.hp + selectedUnit.hp);
                    return (
                      <button
                        key={node.target.uid}
                        type="button"
                        className="cmd-btn merge-btn"
                        onClick={() => {
                          const next = mergeUnits(stateRef.current, selectedUnit.uid, node.target.uid);
                          if (next !== stateRef.current) {
                            stateRef.current = next;
                            setState(next);
                            setUnloadCargoUid(null);
                            setSelectedUnitUid(node.target.uid);
                            setSelectedFacility(null);
                            sfx.capture();
                          }
                        }}
                      >
                        合流（→戦力{afterHp}）
                      </button>
                    );
                  })}
                  {getResuppliableNeighbors(state, selectedUnit).length > 0 ? (
                    <button
                      type="button"
                      className="cmd-btn active"
                      onClick={() => {
                        const next = resupplyAdjacent(stateRef.current, selectedUnit.uid);
                        stateRef.current = next;
                        setState(next);
                        sfx.capture();
                        setUnloadCargoUid(null);
                        setSelectedUnitUid(null);
                      }}
                    >
                      補給
                    </button>
                  ) : null}
                  {canEvolveUnit(state, selectedUnit) ? (
                    <button
                      type="button"
                      className="cmd-btn primary"
                      onClick={() => {
                        const next = evolveUnit(stateRef.current, selectedUnit.uid);
                        stateRef.current = next;
                        setState(next);
                        sfx.victory();
                      }}
                    >
                      機種転換(進化)
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="cmd-btn"
                    onClick={() => {
                      const next = waitUnit(stateRef.current, selectedUnit.uid);
                      stateRef.current = next;
                      setState(next);
                      setUnloadCargoUid(null);
                      setSelectedUnitUid(null);
                      sfx.cursor();
                    }}
                  >
                    待機
                  </button>
                </>
              ) : canProduceHere && facilityTile ? (
                <button
                  type="button"
                  className="cmd-btn primary"
                  onClick={() => setProduceModalOpen(true)}
                >
                  {(() => {
                    const domain = getTerrainSpec(facilityTile.terrain).producesDomain;
                    if (domain === "air") return "航空機を生産";
                    if (domain === "sea") return "艦船を生産";
                    return "陸軍を生産";
                  })()}
                </button>
              ) : null}
            </div>
            <div className="hint-text">{hintText}</div>
          </div>
        </section>

        <aside className="sidebar">
          <div className="card panel-box">
            <div className="card-title">
              <span>{inspectTile ? `地形情報 (${inspectTile.col},${inspectTile.row})` : "地形情報"}</span>
              {inspectTile ? (
                <span>
                  {inspectTile.owner === "germany"
                    ? "ドイツ軍"
                    : inspectTile.owner === "allies"
                    ? "連合軍"
                    : getTerrainSpec(inspectTile.terrain).capturable
                    ? "中立"
                    : "—"}
                </span>
              ) : null}
            </div>
            {inspectTile ? (
              <>
                <div className="terrain-row">
                  <span className="terrain-name">{getTerrainSpec(inspectTile.terrain).name}</span>
                  <span className="stat-chip">
                    <span className="lbl">防御</span>
                    <strong>{Math.round(getTerrainSpec(inspectTile.terrain).defense * 100)}%</strong>
                  </span>
                </div>
                {getTerrainSpec(inspectTile.terrain).capturable ? (
                  <div className="unit-sub">
                    収入 +{getTerrainSpec(inspectTile.terrain).income}/T　占領度{" "}
                    {inspectTile.captureProgress}/{inspectTile.maxCapture}
                  </div>
                ) : null}
                {getTerrainSpec(inspectTile.terrain).producesDomain !== null ? (
                  <div className="facility-tag-row">
                    {isHomeProductionFacility(inspectTile, "germany") ? (
                      <span className="facility-tag home">生産可（初期拠点）</span>
                    ) : inspectTile.owner === "germany" ? (
                      <span className="facility-tag supply-only">補給専用（占領拠点）</span>
                    ) : inspectTile.owner === null ? (
                      <span className="facility-tag supply-only">補給専用（中立）</span>
                    ) : (
                      <span className="facility-tag enemy-base">占領後は補給専用</span>
                    )}
                  </div>
                ) : null}
                {getTerrainSpec(inspectTile.terrain).capturable && inspectTile.owner !== "germany" ? (
                  selectedUnit &&
                  capturePreview &&
                  inspectTile.col === selectedUnit.col &&
                  inspectTile.row === selectedUnit.row &&
                  !aiBusy ? (
                    <button
                      type="button"
                      className="cmd-btn primary sidebar-capture-btn"
                      onClick={handleCaptureSelected}
                    >
                      {capturePreview.willComplete
                        ? "占領を完了する！"
                        : `占領する（残${capturePreview.currentProgress}→${capturePreview.nextProgress}）`}
                    </button>
                  ) : selectedUnit &&
                    inspectTile.col === selectedUnit.col &&
                    inspectTile.row === selectedUnit.row &&
                    !getUnitSpec(selectedUnit.specId).canCapture ? (
                    <div className="capture-tip warn">
                      ※この部隊は占領不可（歩兵で占領してください）
                    </div>
                  ) : (
                    <div className="capture-tip">
                      占領方法: 歩兵をこのマスへ移動 →「占領」を押す（占領度0で制圧）
                    </div>
                  )
                ) : null}
              </>
            ) : (
              <div className="unit-sub">マップ上のヘックスにカーソルを合わせてください。</div>
            )}
          </div>

          {forecast ? (() => {
            const atk = state.units.find((u) => u.uid === forecast.attackerUid);
            const def = state.units.find((u) => u.uid === forecast.defenderUid);
            if (!atk || !def) return null;
            const atkSpec = getUnitSpec(atk.specId);
            const atkWeapon = atkSpec.weapons[forecast.attackerWeaponIndex];
            const envMod = getEnvironmentAttackModifier(
              atkSpec.domain,
              Boolean(atkWeapon && atkWeapon.maxRange > 1),
              state.weather,
              state.timeOfDay
            );
            return (
              <div className="card panel-box forecast-card">
                <div className="card-title">
                  <span>戦闘予測（距離 {forecast.distance}）</span>
                  <span>{forecast.canCounter ? "反撃あり" : "反撃なし"}</span>
                </div>
                <div className="forecast-grid">
                  <div>
                    <div className="fc-sub">{atkSpec.shortName}</div>
                    <div className="fc-num dmg">-{forecast.expectedDefenderDmg}</div>
                    <div className="fc-sub">残 {forecast.attackerSurvivesHp}</div>
                  </div>
                  <div className="fc-vs">VS</div>
                  <div>
                    <div className="fc-sub">{getUnitSpec(def.specId).shortName}</div>
                    <div className="fc-num dmg">-{forecast.expectedAttackerDmg}</div>
                    <div className="fc-sub">残 {forecast.defenderSurvivesHp}</div>
                  </div>
                </div>
                <div className="fc-sub fc-meta">
                  {forecast.attackerWeaponName} / 敵地形防御 {Math.round(forecast.defenderTerrainDef * 100)}%
                </div>
                {envMod < 1 ? (
                  <div className="fc-env-note">
                    環境補正: 攻撃力 {Math.round(envMod * 100)}%（{getWeatherLabel(state.weather)}・{getTimeOfDayLabel(state.timeOfDay)}）
                  </div>
                ) : null}
              </div>
            );
          })() : null}

          {mergePreview ? (
            <div className="card panel-box merge-preview-card">
              <div className="card-title">
                <span>部隊合流プレビュー</span>
                <span>同一部隊</span>
              </div>
              <div className="merge-preview-main">
                戦力 {mergePreview.targetBeforeHp} → {mergePreview.targetAfterHp}（+{mergePreview.transferHp}）
              </div>
              <div className={`merge-preview-note ${mergePreview.willAbsorbSource ? "" : "overflow"}`}>
                {mergePreview.willAbsorbSource
                  ? "完全合流（合流元の部隊は統合されます）"
                  : `上限(${MAX_UNIT_HP})超過のため、合流前の部隊が残存（戦力 ${mergePreview.remainingSourceHp} / E）`}
              </div>
            </div>
          ) : null}

          {showHoveredCard && hoveredUnit ? (
            <UnitInfoCard
              state={state}
              unit={hoveredUnit}
              title={forecast ? "攻撃対象（カーソル先）" : "カーソル先の部隊"}
              variant="hovered"
            />
          ) : null}

          {selectedUnit ? (
            <UnitInfoCard
              state={state}
              unit={selectedUnit}
              title="選択部隊"
              variant="selected"
            />
          ) : null}

          {!selectedUnit && !hoveredUnit ? (
            <div className="card panel-box">
              <div className="card-title">
                <span>部隊情報</span>
              </div>
              <div className="unit-sub">ユニットを選択するか、カーソルを重ねると部隊情報が表示されます。</div>
            </div>
          ) : null}

          <div className="card panel-box">
            <div className="card-title">
              <span>作戦ログ</span>
            </div>
            <div className="log-list">
              {state.log.slice(0, 7).map((entry, idx) => (
                <div key={`${entry.turn}-${entry.kind}-${idx}`} className={`log-entry ${entry.kind}`}>
                  [T{entry.turn}] {entry.text}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>

      {modals.showBattleModal && battleResult ? (
        <BattleModal result={battleResult} speed={animSpeed} onDone={handleBattleDone} />
      ) : null}

      {modals.showProductionModal &&
      selectedFacility &&
      facilityTile &&
      canProduceAtTile(state, facilityTile, "germany") ? (
        <ProductionModal
          facilityType={facilityTile.terrain}
          funds={state.funds.germany}
          onProduce={(specId) => {
            if (!selectedFacility || aiBusy) return;
            const next = produceUnit(stateRef.current, specId, selectedFacility.col, selectedFacility.row);
            stateRef.current = next;
            setState(next);
            setProduceModalOpen(false);
            setSelectedFacility(null);
            sfx.select();
          }}
          onClose={() => setProduceModalOpen(false)}
        />
      ) : null}

      {modals.showResultModal ? (
        <ResultModal
          state={state}
          nextBranch={resultBranch}
          nextScenarioName={nextScenarioName}
          survivingCore={survivingCore}
          onAdvanceCampaign={handleAdvanceCampaign}
          onOpenCampaignTree={() => setCampaignModalOpen(true)}
          onRestart={() => loadScenario(currentScenario)}
          onSelectScenario={() => setScenarioModalOpen(true)}
        />
      ) : null}

      {modals.showCampaignModal ? (
        <CampaignTreeModal
          campaign={BLITZKRIEG_CAMPAIGN}
          campaignState={campaignState}
          onClose={() => setCampaignModalOpen(false)}
          onRestartCampaign={handleRestartCampaign}
        />
      ) : null}

      {modals.showEvolutionModal ? (
        <EvolutionTreeModal onClose={() => setEvolutionModalOpen(false)} />
      ) : null}

      {modals.showHelpModal ? (
        <HelpModal onClose={() => setHelpModalOpen(false)} />
      ) : null}

      {modals.showScenarioModal ? (
        <ScenarioSelectModal
          scenarios={SCENARIOS}
          currentScenarioId={currentScenario.id}
          onSelect={(sc) => loadScenario(sc)}
          onClose={() => setScenarioModalOpen(false)}
        />
      ) : null}
    </div>
  );
}
