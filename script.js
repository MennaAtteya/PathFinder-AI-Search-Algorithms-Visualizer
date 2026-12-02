/* ============================================================
   PathFinder AI — script.js
   All 7 search algorithms with step-by-step visualisation
   ============================================================ */

'use strict';

// ── CONFIG ────────────────────────────────────────────────────────────────────
const ROWS = 22;
const COLS = 30;

// Speed map: slider value 1-5 → delay in ms per step
const SPEED_MAP = { 1: 120, 2: 60, 3: 25, 4: 8, 5: 1 };

// Algorithm metadata
const ALGO_META = {
  bfs:    { name:'Breadth-First Search',       desc:'Explores all neighbours at the current depth before moving deeper. Guarantees the shortest path on unweighted graphs.',       props:'Complete: Yes | Optimal: Yes | Time: O(b^d) | Space: O(b^d)' },
  dfs:    { name:'Depth-First Search',          desc:'Explores as deep as possible along each branch before backtracking. Memory efficient but does NOT guarantee shortest path.', props:'Complete: No  | Optimal: No  | Time: O(b^m) | Space: O(bm)'  },
  dls:    { name:'Depth-Limited Search',        desc:'DFS with a depth cut-off. Prevents infinite loops but may miss solutions deeper than the limit.',                           props:'Complete: No  | Optimal: No  | Time: O(b^l) | Space: O(bl)'  },
  ids:    { name:'Iterative Deepening Search',  desc:'Runs DLS repeatedly, increasing the depth limit each time. Combines BFS completeness with DFS memory efficiency.',          props:'Complete: Yes | Optimal: Yes | Time: O(b^d) | Space: O(bd)'  },
  ucs:    { name:'Uniform Cost Search',         desc:'Expands the node with the lowest cumulative path cost. Optimal on weighted graphs where costs vary.',                        props:'Complete: Yes | Optimal: Yes | Time: O(b^(C*/ε)) | Space: O(b^(C*/ε))' },
  greedy: { name:'Greedy Best-First Search',    desc:'Always expands the node that appears closest to the goal using heuristic h(n)=Manhattan distance. Fast but not optimal.',   props:'Complete: Yes | Optimal: No  | Time: O(b^m) | Space: O(b^m)' },
  astar:  { name:'A* Search',                   desc:'Combines UCS and Greedy. Uses f(n)=g(n)+h(n) where g is path cost and h is Manhattan distance heuristic. Optimal & complete.', props:'Complete: Yes | Optimal: Yes | Time: O(b^d) | Space: O(b^d)' },
};

// ── STATE ─────────────────────────────────────────────────────────────────────
let grid = [];           // 2D array of cell state objects
let startCell = null;    // {r, c}
let goalCell  = null;    // {r, c}
let currentAlgo = 'bfs';
let currentMode = 'wall';
let isRunning   = false;
let isMouseDown = false;
let astarData   = {};    // row_col -> {g,h,f} for A* inspector

// ── INIT ──────────────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  buildGrid();
  placeDefaults();
  setupAlgoTabs();
  setupSliders();
  document.addEventListener('mouseup', () => { isMouseDown = false; });
});

// ── GRID CONSTRUCTION ─────────────────────────────────────────────────────────
function buildGrid() {
  const gridEl = document.getElementById('grid');
  gridEl.innerHTML = '';

  // Compute cell size to fill the available space (set in CSS via container)
  // We set the grid-template dynamically
  gridEl.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;
  gridEl.style.gridTemplateRows    = `repeat(${ROWS}, 1fr)`;

  // Compute a square cell size that fits inside the grid wrapper
  const wrapper = document.querySelector('.grid-wrapper');
  const availW = wrapper.clientWidth  - 44;
  const availH = wrapper.clientHeight - 44;
  const cellW  = Math.floor(availW / COLS);
  const cellH  = Math.floor(availH / ROWS);
  const cellSize = Math.max(14, Math.min(cellW, cellH));

  gridEl.style.width  = `${cellSize * COLS + COLS}px`;
  gridEl.style.height = `${cellSize * ROWS + ROWS}px`;

  grid = [];
  for (let r = 0; r < ROWS; r++) {
    grid[r] = [];
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.id = `${r}-${c}`;
      cell.style.width  = `${cellSize}px`;
      cell.style.height = `${cellSize}px`;

      // Mouse events
      cell.addEventListener('mousedown', (e) => { e.preventDefault(); isMouseDown = true; handleCellInteraction(r, c); });
      cell.addEventListener('mouseenter', ()  => { if (isMouseDown) handleCellInteraction(r, c); });
      cell.addEventListener('mouseup',   ()   => { isMouseDown = false; });

      // A* inspector tooltip
      cell.addEventListener('mouseover', () => { if (currentAlgo === 'astar') showAstarInspector(r, c); });

      gridEl.appendChild(cell);
      grid[r][c] = { r, c, type: 'empty', el: cell };
    }
  }
}

function placeDefaults() {
  setStart(Math.floor(ROWS/2), 3);
  setGoal(Math.floor(ROWS/2), COLS - 4);
}

// ── CELL INTERACTION ──────────────────────────────────────────────────────────
function handleCellInteraction(r, c) {
  if (isRunning) return;
  const cell = grid[r][c];

  if (currentMode === 'start') {
    setStart(r, c);
  } else if (currentMode === 'goal') {
    setGoal(r, c);
  } else if (currentMode === 'wall') {
    if (cell.type === 'start' || cell.type === 'goal') return;
    setType(r, c, 'wall');
  } else if (currentMode === 'erase') {
    if (cell.type === 'wall') setType(r, c, 'empty');
  }
}

function setStart(r, c) {
  if (grid[r][c].type === 'wall' || grid[r][c].type === 'goal') return;
  if (startCell) setType(startCell.r, startCell.c, 'empty');
  startCell = { r, c };
  setType(r, c, 'start');
}

function setGoal(r, c) {
  if (grid[r][c].type === 'wall' || grid[r][c].type === 'start') return;
  if (goalCell) setType(goalCell.r, goalCell.c, 'empty');
  goalCell = { r, c };
  setType(r, c, 'goal');
}

function setType(r, c, type) {
  grid[r][c].type = type;
  const el = grid[r][c].el;
  el.className = 'cell' + (type !== 'empty' ? ' ' + type : '');
}

// ── MODE ──────────────────────────────────────────────────────────────────────
function setMode(mode) {
  currentMode = mode;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
  const map = { wall:'modeWall', start:'modeStart', goal:'modeGoal', erase:'modeErase' };
  document.getElementById(map[mode]).classList.add('active');
}
window.setMode = setMode;

// ── ALGO TABS ─────────────────────────────────────────────────────────────────
function setupAlgoTabs() {
  document.querySelectorAll('.algo-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      if (isRunning) return;
      document.querySelectorAll('.algo-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentAlgo = btn.dataset.algo;
      updateAlgoInfo();
    });
  });
  updateAlgoInfo();
}

function updateAlgoInfo() {
  const m = ALGO_META[currentAlgo];
  document.getElementById('algoName').textContent  = m.name;
  document.getElementById('algoDesc').textContent  = m.desc;
  const props = m.props.split('|');
  document.getElementById('algoProps').innerHTML   = props.map(p => `<span class="prop">${p.trim().replace(': ',':<b> ').replace(/$/,'</b>')}</span>`).join('');
  document.getElementById('statAlgo').textContent  = m.name.split(' ').map(w=>w[0]).join('');
  document.getElementById('dlsPanel').style.display   = currentAlgo === 'dls'   ? '' : 'none';
  document.getElementById('astarPanel').style.display = currentAlgo === 'astar' ? '' : 'none';
}

// ── SLIDERS ───────────────────────────────────────────────────────────────────
function setupSliders() {
  const dlsSlider = document.getElementById('dlsDepth');
  const dlsVal    = document.getElementById('dlsDepthVal');
  dlsSlider.addEventListener('input', () => { dlsVal.textContent = dlsSlider.value; });
}

function getDelay() {
  const val = parseInt(document.getElementById('speedSlider').value);
  return SPEED_MAP[val] || 25;
}

// ── RESET / CLEAR ─────────────────────────────────────────────────────────────
function resetGrid() {
  if (isRunning) return;
  buildGrid();
  placeDefaults();
  clearLog();
  resetStats();
  astarData = {};
}
window.resetGrid = resetGrid;

function clearPath() {
  if (isRunning) return;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = grid[r][c];
      if (cell.type === 'visited' || cell.type === 'frontier' || cell.type === 'path') {
        setType(r, c, 'empty');
      }
    }
  }
  resetStats();
  astarData = {};
  clearLog();
}
window.clearPath = clearPath;

// ── MAZE GENERATION (Recursive Backtracker) ──────────────────────────────────
function generateMaze() {
  if (isRunning) return;
  // Fill everything with walls
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (grid[r][c].type !== 'start' && grid[r][c].type !== 'goal')
        setType(r, c, 'wall');

  // Carve passages via iterative DFS on odd cells
  const visited = Array.from({length:ROWS}, () => new Array(COLS).fill(false));
  const stack = [];
  let sr = 1, sc = 1;

  // Ensure start row/col are odd
  if (startCell) { sr = startCell.r % 2 === 0 ? Math.max(1,startCell.r-1) : startCell.r; sc = startCell.c % 2 === 0 ? Math.max(1,startCell.c-1) : startCell.c; }

  const carve = (r, c) => {
    visited[r][c] = true;
    if (grid[r][c].type !== 'start' && grid[r][c].type !== 'goal') setType(r, c, 'empty');
    const dirs = [[0,2],[0,-2],[2,0],[-2,0]].sort(() => Math.random()-.5);
    for (const [dr,dc] of dirs) {
      const nr = r + dr, nc = c + dc;
      if (nr>0 && nr<ROWS-1 && nc>0 && nc<COLS-1 && !visited[nr][nc]) {
        const wr = r+dr/2, wc = c+dc/2;
        if (grid[wr][wc].type !== 'start' && grid[wr][wc].type !== 'goal') setType(wr, wc, 'empty');
        carve(nr, nc);
      }
    }
  };
  carve(sr, sc);

  // Ensure start and goal cells are clear
  if (startCell) setType(startCell.r, startCell.c, 'start');
  if (goalCell)  setType(goalCell.r,  goalCell.c,  'goal');
  showToast('Random maze generated!');
}
window.generateMaze = generateMaze;

// ── HELPERS ───────────────────────────────────────────────────────────────────
const sleep = ms => new Promise(res => setTimeout(res, ms));

function getNeighbors(r, c) {
  const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
  return dirs
    .map(([dr,dc]) => [r+dr, c+dc])
    .filter(([nr,nc]) => nr>=0 && nr<ROWS && nc>=0 && nc<COLS && grid[nr][nc].type !== 'wall');
}

function heuristic(r, c) {
  if (!goalCell) return 0;
  return Math.abs(r - goalCell.r) + Math.abs(c - goalCell.c);
}

function isGoal(r, c) {
  return goalCell && r === goalCell.r && c === goalCell.c;
}

function key(r, c) { return `${r}_${c}`; }

// ── VISUALIZATION HELPERS ─────────────────────────────────────────────────────
async function markVisited(r, c, delay) {
  if (grid[r][c].type === 'start' || grid[r][c].type === 'goal') return;
  setType(r, c, 'visited');
  if (delay > 0) await sleep(delay);
}

async function markFrontier(r, c, delay) {
  if (grid[r][c].type === 'start' || grid[r][c].type === 'goal') return;
  setType(r, c, 'frontier');
  if (delay > 0) await sleep(delay);
}

async function drawPath(parent, delay) {
  // Reconstruct path from goal to start
  let path = [];
  let cur = goalCell;
  while (cur) {
    path.push(cur);
    cur = parent[key(cur.r, cur.c)];
  }
  path.reverse();
  for (const node of path) {
    if (grid[node.r][node.c].type !== 'start' && grid[node.r][node.c].type !== 'goal') {
      setType(node.r, node.c, 'path');
    }
    await sleep(Math.max(30, delay * 2));
  }
  return path.length - 2; // exclude start+goal from count
}

// ── LOG ───────────────────────────────────────────────────────────────────────
function log(msg, cls='') {
  const logEl = document.getElementById('stepLog');
  const entry = document.createElement('div');
  entry.className = 'log-entry' + (cls ? ' '+cls : '');
  entry.textContent = msg;
  logEl.appendChild(entry);
  logEl.scrollTop = logEl.scrollHeight;
}
function clearLog() { document.getElementById('stepLog').innerHTML = ''; }

// ── STATS ─────────────────────────────────────────────────────────────────────
function resetStats() {
  document.getElementById('statNodes').textContent  = '—';
  document.getElementById('statTime').textContent   = '—';
  document.getElementById('statCost').textContent   = '—';
  document.getElementById('statLength').textContent = '—';
  document.getElementById('statStatus').textContent = 'Ready';
}

function setStats(nodes, ms, cost, length, status) {
  document.getElementById('statNodes').textContent  = nodes;
  document.getElementById('statTime').textContent   = ms < 1000 ? `${ms}ms` : `${(ms/1000).toFixed(2)}s`;
  document.getElementById('statCost').textContent   = cost ?? '—';
  document.getElementById('statLength').textContent = length ?? '—';
  document.getElementById('statStatus').textContent = status;
}

// ── A* INSPECTOR ─────────────────────────────────────────────────────────────
function showAstarInspector(r, c) {
  const d = astarData[key(r,c)];
  if (d) {
    document.getElementById('inspG').textContent = d.g;
    document.getElementById('inspH').textContent = d.h;
    document.getElementById('inspF').textContent = d.f;
  } else {
    document.getElementById('inspG').textContent = '—';
    document.getElementById('inspH').textContent = '—';
    document.getElementById('inspF').textContent = '—';
  }
}

// ── TOAST ─────────────────────────────────────────────────────────────────────
function showToast(msg, isError=false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className   = 'toast' + (isError ? ' error' : '');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.className = 'toast hidden'; }, 3000);
}

// ── RUN ENTRY POINT ───────────────────────────────────────────────────────────
async function runAlgorithm() {
  if (isRunning) return;
  if (!startCell || !goalCell) { showToast('Set a start and goal first!', true); return; }

  clearPath();
  clearLog();
  astarData = {};

  isRunning = true;
  document.getElementById('runBtn').disabled = true;
  document.getElementById('runOverlay').classList.remove('hidden');
  document.getElementById('overlayText').textContent = `Running ${ALGO_META[currentAlgo].name}…`;
  document.getElementById('statStatus').textContent = 'Running…';

  const t0 = performance.now();
  let result;

  try {
    switch (currentAlgo) {
      case 'bfs':    result = await runBFS();    break;
      case 'dfs':    result = await runDFS();    break;
      case 'dls':    result = await runDLS(parseInt(document.getElementById('dlsDepth').value)); break;
      case 'ids':    result = await runIDS();    break;
      case 'ucs':    result = await runUCS();    break;
      case 'greedy': result = await runGreedy(); break;
      case 'astar':  result = await runAstar();  break;
    }
  } catch(e) {
    console.error(e);
    showToast('Algorithm error: ' + e.message, true);
    result = { found: false, nodes: 0, cost: null, pathLen: 0 };
  }

  const elapsed = Math.round(performance.now() - t0);

  if (result.found) {
    setStats(result.nodes, elapsed, result.cost, result.pathLen, '✓ Found');
    log(`Path found! Length=${result.pathLen} Cost=${result.cost} Nodes=${result.nodes}`, 'log-found');
    showToast(`✓ Path found in ${elapsed}ms`);
  } else {
    setStats(result.nodes, elapsed, '—', '—', '✗ No Path');
    log('No path found.', 'log-fail');
    showToast('✗ No path found', true);
  }

  isRunning = false;
  document.getElementById('runBtn').disabled = false;
  document.getElementById('runOverlay').classList.add('hidden');
}
window.runAlgorithm = runAlgorithm;

// ═══════════════════════════════════════════════════════════════════════════════
//  ALGORITHM IMPLEMENTATIONS
// ═══════════════════════════════════════════════════════════════════════════════

// ── 1. BFS ────────────────────────────────────────────────────────────────────
async function runBFS() {
  const delay   = getDelay();
  const visited = new Set();
  const parent  = {};
  const queue   = [startCell];
  visited.add(key(startCell.r, startCell.c));
  let expanded = 0;

  log('[BFS] Starting…');

  while (queue.length > 0) {
    const { r, c } = queue.shift();
    expanded++;
    await markVisited(r, c, delay);
    log(`Expanding (${r},${c}) | Queue=${queue.length}`);

    if (isGoal(r, c)) {
      const pLen = await drawPath(parent, delay);
      return { found:true, nodes:expanded, cost:pLen, pathLen:pLen };
    }

    for (const [nr, nc] of getNeighbors(r, c)) {
      if (!visited.has(key(nr, nc))) {
        visited.add(key(nr, nc));
        parent[key(nr, nc)] = { r, c };
        await markFrontier(nr, nc, Math.floor(delay/2));
        queue.push({ r:nr, c:nc });
      }
    }
  }
  return { found:false, nodes:expanded };
}

// ── 2. DFS ────────────────────────────────────────────────────────────────────
async function runDFS() {
  const delay   = getDelay();
  const visited = new Set();
  const parent  = {};
  const stack   = [startCell];
  let expanded  = 0;

  log('[DFS] Starting…');

  while (stack.length > 0) {
    const { r, c } = stack.pop();
    if (visited.has(key(r, c))) continue;

    visited.add(key(r, c));
    expanded++;
    await markVisited(r, c, delay);
    log(`Expanding (${r},${c}) | Stack=${stack.length}`);

    if (isGoal(r, c)) {
      const pLen = await drawPath(parent, delay);
      return { found:true, nodes:expanded, cost:pLen, pathLen:pLen };
    }

    for (const [nr, nc] of getNeighbors(r, c)) {
      if (!visited.has(key(nr, nc))) {
        parent[key(nr, nc)] = { r, c };
        await markFrontier(nr, nc, Math.floor(delay/2));
        stack.push({ r:nr, c:nc });
      }
    }
  }
  return { found:false, nodes:expanded };
}

// ── 3. DLS (Depth-Limited Search) ────────────────────────────────────────────
async function runDLS(limit) {
  const delay  = getDelay();
  const parent = {};
  let expanded = 0;
  log(`[DLS] Starting with depth limit = ${limit}…`);

  // Iterative implementation using an explicit stack with depth tracking
  const visited = new Set();
  const stack   = [{ r:startCell.r, c:startCell.c, depth:0 }];

  while (stack.length > 0) {
    const { r, c, depth } = stack.pop();
    const k = key(r, c);

    if (visited.has(k + '_' + depth)) continue;
    visited.add(k + '_' + depth);

    expanded++;
    await markVisited(r, c, delay);
    log(`Expanding (${r},${c}) depth=${depth}`);

    if (isGoal(r, c)) {
      const pLen = await drawPath(parent, delay);
      return { found:true, nodes:expanded, cost:pLen, pathLen:pLen };
    }

    if (depth < limit) {
      for (const [nr, nc] of getNeighbors(r, c)) {
        const nk = key(nr, nc) + '_' + (depth+1);
        if (!visited.has(nk)) {
          if (!parent[key(nr, nc)]) parent[key(nr, nc)] = { r, c };
          await markFrontier(nr, nc, Math.floor(delay/2));
          stack.push({ r:nr, c:nc, depth:depth+1 });
        }
      }
    } else {
      log(`Depth limit ${limit} reached at (${r},${c})`);
    }
  }
  return { found:false, nodes:expanded };
}

// ── 4. IDS (Iterative Deepening Search) ──────────────────────────────────────
async function runIDS() {
  const delay = getDelay();
  let totalExpanded = 0;
  log('[IDS] Starting iterative deepening…');

  for (let limit = 0; limit <= ROWS * COLS; limit++) {
    log(`[IDS] Trying depth limit = ${limit}`);
    // Clear visited visuals for each iteration
    for (let r=0;r<ROWS;r++) for (let c=0;c<COLS;c++)
      if (grid[r][c].type==='visited'||grid[r][c].type==='frontier') setType(r,c,'empty');

    const parent  = {};
    const visited = new Set();
    const stack   = [{ r:startCell.r, c:startCell.c, depth:0 }];

    while (stack.length > 0) {
      const { r, c, depth } = stack.pop();
      const k = key(r, c) + '@' + depth;
      if (visited.has(k)) continue;
      visited.add(k);

      totalExpanded++;
      await markVisited(r, c, delay);

      if (isGoal(r, c)) {
        log(`[IDS] Goal found at depth ${depth}`);
        const pLen = await drawPath(parent, delay);
        return { found:true, nodes:totalExpanded, cost:pLen, pathLen:pLen };
      }

      if (depth < limit) {
        for (const [nr, nc] of getNeighbors(r, c)) {
          const nk = key(nr, nc) + '@' + (depth+1);
          if (!visited.has(nk)) {
            if (!parent[key(nr, nc)]) parent[key(nr, nc)] = { r, c };
            await markFrontier(nr, nc, Math.floor(delay/2));
            stack.push({ r:nr, c:nc, depth:depth+1 });
          }
        }
      }
    }
  }
  return { found:false, nodes:totalExpanded };
}

// ── 5. UCS (Uniform Cost Search) ─────────────────────────────────────────────
async function runUCS() {
  const delay   = getDelay();
  // Min-heap via sorted array (acceptable for grid sizes ≤30x22)
  const frontier = [{ r:startCell.r, c:startCell.c, cost:0 }];
  const costSoFar = { [key(startCell.r, startCell.c)]: 0 };
  const parent    = {};
  let expanded    = 0;

  log('[UCS] Starting…');

  while (frontier.length > 0) {
    // Pop minimum cost node
    frontier.sort((a,b) => a.cost - b.cost);
    const { r, c, cost } = frontier.shift();
    const k = key(r, c);

    expanded++;
    await markVisited(r, c, delay);
    log(`Expanding (${r},${c}) g=${cost} | Frontier=${frontier.length}`);

    if (isGoal(r, c)) {
      const pLen = await drawPath(parent, delay);
      return { found:true, nodes:expanded, cost, pathLen:pLen };
    }

    for (const [nr, nc] of getNeighbors(r, c)) {
      const newCost = cost + 1; // uniform step cost = 1
      const nk = key(nr, nc);
      if (costSoFar[nk] === undefined || newCost < costSoFar[nk]) {
        costSoFar[nk] = newCost;
        parent[nk] = { r, c };
        await markFrontier(nr, nc, Math.floor(delay/2));
        frontier.push({ r:nr, c:nc, cost:newCost });
      }
    }
  }
  return { found:false, nodes:expanded };
}

// ── 6. GREEDY BEST-FIRST SEARCH ───────────────────────────────────────────────
async function runGreedy() {
  const delay    = getDelay();
  const frontier = [{ r:startCell.r, c:startCell.c, h: heuristic(startCell.r, startCell.c) }];
  const visited  = new Set([key(startCell.r, startCell.c)]);
  const parent   = {};
  let expanded   = 0;

  log('[Greedy] Starting…');

  while (frontier.length > 0) {
    frontier.sort((a,b) => a.h - b.h);
    const { r, c } = frontier.shift();

    expanded++;
    await markVisited(r, c, delay);
    log(`Expanding (${r},${c}) h=${heuristic(r,c)}`);

    if (isGoal(r, c)) {
      const pLen = await drawPath(parent, delay);
      return { found:true, nodes:expanded, cost:pLen, pathLen:pLen };
    }

    for (const [nr, nc] of getNeighbors(r, c)) {
      const nk = key(nr, nc);
      if (!visited.has(nk)) {
        visited.add(nk);
        parent[nk] = { r, c };
        await markFrontier(nr, nc, Math.floor(delay/2));
        frontier.push({ r:nr, c:nc, h: heuristic(nr, nc) });
      }
    }
  }
  return { found:false, nodes:expanded };
}

// ── 7. A* SEARCH ──────────────────────────────────────────────────────────────
async function runAstar() {
  const delay   = getDelay();
  const g       = { [key(startCell.r, startCell.c)]: 0 };
  const h0      = heuristic(startCell.r, startCell.c);
  const frontier = [{ r:startCell.r, c:startCell.c, f: h0, g:0, h:h0 }];
  const closed  = new Set();
  const parent  = {};
  let expanded  = 0;

  // Store initial g/h/f for inspector
  astarData[key(startCell.r, startCell.c)] = { g:0, h:h0, f:h0 };

  log('[A*] Starting…');

  while (frontier.length > 0) {
    frontier.sort((a,b) => a.f - b.f || a.h - b.h);
    const node = frontier.shift();
    const { r, c } = node;
    const k = key(r, c);

    if (closed.has(k)) continue;
    closed.add(k);

    expanded++;
    await markVisited(r, c, delay);
    log(`Expanding (${r},${c}) g=${node.g} h=${node.h} f=${node.f}`);

    if (isGoal(r, c)) {
      const pLen = await drawPath(parent, delay);
      return { found:true, nodes:expanded, cost:node.g, pathLen:pLen };
    }

    for (const [nr, nc] of getNeighbors(r, c)) {
      const nk = key(nr, nc);
      if (closed.has(nk)) continue;

      const newG = (g[k] ?? 0) + 1;
      if (g[nk] === undefined || newG < g[nk]) {
        g[nk] = newG;
        const newH = heuristic(nr, nc);
        const newF = newG + newH;
        parent[nk] = { r, c };

        // Store for A* inspector
        astarData[nk] = { g:newG, h:newH, f:newF };

        await markFrontier(nr, nc, Math.floor(delay/2));
        frontier.push({ r:nr, c:nc, f:newF, g:newG, h:newH });
      }
    }
  }
  return { found:false, nodes:expanded };
}

// ── WINDOW RESIZE ──────────────────────────────────────────────────────────────
window.addEventListener('resize', () => {
  if (isRunning) return;
  // Re-measure cell size and reapply without destroying state
  const wrapper  = document.querySelector('.grid-wrapper');
  const gridEl   = document.getElementById('grid');
  const availW   = wrapper.clientWidth  - 44;
  const availH   = wrapper.clientHeight - 44;
  const cellW    = Math.floor(availW / COLS);
  const cellH    = Math.floor(availH / ROWS);
  const cellSize = Math.max(14, Math.min(cellW, cellH));

  gridEl.style.width  = `${cellSize * COLS + COLS}px`;
  gridEl.style.height = `${cellSize * ROWS + ROWS}px`;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      grid[r][c].el.style.width  = `${cellSize}px`;
      grid[r][c].el.style.height = `${cellSize}px`;
    }
  }
});
