import { OFFICE_BOUNDS, STATIC_OBSTACLES } from './config';
import type { Vec2, Workstation } from './types';

function toGrid(x: number, z: number): { ix: number; iz: number } {
  const ix = Math.floor((x - OFFICE_BOUNDS.minX) / OFFICE_BOUNDS.cellSize);
  const iz = Math.floor((z - OFFICE_BOUNDS.minZ) / OFFICE_BOUNDS.cellSize);
  return {
    ix: Math.max(0, Math.min(OFFICE_BOUNDS.cols - 1, ix)),
    iz: Math.max(0, Math.min(OFFICE_BOUNDS.rows - 1, iz)),
  };
}

function toWorld(ix: number, iz: number): Vec2 {
  return {
    x: OFFICE_BOUNDS.minX + (ix + 0.5) * OFFICE_BOUNDS.cellSize,
    z: OFFICE_BOUNDS.minZ + (iz + 0.5) * OFFICE_BOUNDS.cellSize,
  };
}

export function workstationFloorId(ws: Workstation): string {
  return ws.floorId ?? 'floor_1';
}

export function buildBlockedGrid(workstations: Workstation[], floorId = 'floor_1'): Uint8Array {
  const { cols, rows, cellSize, minX, minZ } = OFFICE_BOUNDS;
  const grid = new Uint8Array(cols * rows);
  const pad = 0.22;

  const markRect = (rMinX: number, rMaxX: number, rMinZ: number, rMaxZ: number) => {
    for (let iz = 0; iz < rows; iz++) {
      const wz = minZ + (iz + 0.5) * cellSize;
      if (wz < rMinZ - pad || wz > rMaxZ + pad) continue;
      for (let ix = 0; ix < cols; ix++) {
        const wx = minX + (ix + 0.5) * cellSize;
        if (wx >= rMinX - pad && wx <= rMaxX + pad) {
          grid[iz * cols + ix] = 1;
        }
      }
    }
  };

  for (const obs of STATIC_OBSTACLES) {
    markRect(obs.minX, obs.maxX, obs.minZ, obs.maxZ);
  }

  // Mark desks as blocked (chairs remain approachable via standPos) — per floor!
  for (const ws of workstations) {
    if (workstationFloorId(ws) !== floorId) continue;
    const hw = ws.isExecutive ? 1.15 : 0.78;
    const hd = ws.isExecutive ? 0.58 : 0.42;
    markRect(ws.deskPos.x - hw, ws.deskPos.x + hw, ws.deskPos.z - hd, ws.deskPos.z + hd);
  }

  return grid;
}

function findNearestWalkable(
  grid: Uint8Array,
  startIx: number,
  startIz: number
): { ix: number; iz: number } {
  const { cols, rows } = OFFICE_BOUNDS;
  if (grid[startIz * cols + startIx] === 0) return { ix: startIx, iz: startIz };

  for (let radius = 1; radius <= 6; radius++) {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const nx = startIx + dx;
        const nz = startIz + dz;
        if (nx >= 0 && nx < cols && nz >= 0 && nz < rows && grid[nz * cols + nx] === 0) {
          return { ix: nx, iz: nz };
        }
      }
    }
  }
  return { ix: startIx, iz: startIz };
}

export function findPath(
  from: Vec2,
  to: Vec2,
  workstations: Workstation[],
  floorId = 'floor_1'
): Vec2[] {
  // Handle outdoor exit/entrance straight-line segments around south doorway (x=0, z=7.5)
  const fromOutside = from.z > OFFICE_BOUNDS.maxZ - 0.1;
  const toOutside = to.z > OFFICE_BOUNDS.maxZ - 0.1;

  if (fromOutside && toOutside) {
    return [{ x: to.x, z: to.z }];
  }

  const doorInside = { x: 0.0, z: 6.4 };
  if (fromOutside) {
    const innerPath = findPath(doorInside, to, workstations, floorId);
    return [doorInside, ...innerPath];
  }
  if (toOutside) {
    const innerPath = findPath(from, doorInside, workstations, floorId);
    return [...innerPath, { x: to.x, z: to.z }];
  }

  const grid = buildBlockedGrid(workstations, floorId);
  const { cols, rows } = OFFICE_BOUNDS;
  const startRaw = toGrid(from.x, from.z);
  const goalRaw = toGrid(to.x, to.z);
  const start = findNearestWalkable(grid, startRaw.ix, startRaw.iz);
  const goal = findNearestWalkable(grid, goalRaw.ix, goalRaw.iz);

  if (start.ix === goal.ix && start.iz === goal.iz) {
    return [{ x: to.x, z: to.z }];
  }

  const size = cols * rows;
  const gScore = new Float32Array(size).fill(1e9);
  const fScore = new Float32Array(size).fill(1e9);
  const cameFrom = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const inOpen = new Uint8Array(size);

  const startIdx = start.iz * cols + start.ix;
  const goalIdx = goal.iz * cols + goal.ix;
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(goal.ix - start.ix, goal.iz - start.iz);
  const open: number[] = [startIdx];
  inOpen[startIdx] = 1;

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [-1, -1, 1.414],
  ];

  let found = false;
  let iterations = 0;
  while (open.length > 0 && iterations++ < 1500) {
    let bestPos = 0;
    let bestF = fScore[open[0]];
    for (let i = 1; i < open.length; i++) {
      const f = fScore[open[i]];
      if (f < bestF) {
        bestF = f;
        bestPos = i;
      }
    }
    const current = open.splice(bestPos, 1)[0];
    inOpen[current] = 0;

    if (current === goalIdx) {
      found = true;
      break;
    }
    closed[current] = 1;

    const cx = current % cols;
    const cz = (current - cx) / cols;

    for (let d = 0; d < dirs.length; d++) {
      const [dx, dz, cost] = dirs[d];
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
      const nIdx = nz * cols + nx;
      if (closed[nIdx] || grid[nIdx]) continue;
      // Prevent corner clipping diagonally through blocked cells
      if (dx !== 0 && dz !== 0) {
        if (grid[cz * cols + nx] || grid[nz * cols + cx]) continue;
      }
      const tentativeG = gScore[current] + cost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.hypot(goal.ix - nx, goal.iz - nz);
        if (!inOpen[nIdx]) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  if (!found) {
    // Navigation recovery: route via the floor lobby hub (always connected) rather than through walls.
    const hub = { x: 0.0, z: 3.4 };
    const leg1 = findPath(from, hub, workstations, floorId);
    const leg2 = findPath(hub, to, workstations, floorId);
    const merged = [...leg1, ...leg2];
    // Avoid infinite recursion artifacts: if hub legs also collapsed to direct jumps, return direct.
    return merged.length > 0 ? merged : [{ x: to.x, z: to.z }];
  }

  const rawPoints: Vec2[] = [];
  let cur = goalIdx;
  while (cur !== -1 && cur !== startIdx) {
    const cx = cur % cols;
    const cz = (cur - cx) / cols;
    rawPoints.push(toWorld(cx, cz));
    cur = cameFrom[cur];
  }
  rawPoints.reverse();

  // Simplify collinear points to keep movement smooth
  const simplified: Vec2[] = [];
  for (let i = 0; i < rawPoints.length; i++) {
    if (i === 0 || i === rawPoints.length - 1) {
      simplified.push(rawPoints[i]);
      continue;
    }
    const prev = rawPoints[i - 1];
    const curr = rawPoints[i];
    const next = rawPoints[i + 1];
    const d1x = Math.sign(curr.x - prev.x);
    const d1z = Math.sign(curr.z - prev.z);
    const d2x = Math.sign(next.x - curr.x);
    const d2z = Math.sign(next.z - curr.z);
    if (d1x !== d2x || d1z !== d2z) {
      simplified.push(curr);
    }
  }

  if (simplified.length > 0) {
    simplified[simplified.length - 1] = { x: to.x, z: to.z };
  } else {
    simplified.push({ x: to.x, z: to.z });
  }
  return simplified;
}

export function isPointBlocked(x: number, z: number, workstations: Workstation[], floorId = 'floor_1'): boolean {
  const grid = buildBlockedGrid(workstations, floorId);
  const { ix, iz } = toGrid(x, z);
  return grid[iz * OFFICE_BOUNDS.cols + ix] === 1;
}
