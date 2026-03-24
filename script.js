/* ============================================================
   MATRIX PUZZLE — script.js
   3×3 (8-puzzle) — Medium Difficulty (~2-3 min solve time)
   Pure Vanilla JS — No frameworks
   ============================================================ */

'use strict';

/* ──────────────────────────────────────────────
   CONFIG
────────────────────────────────────────────── */
const CONFIG = {
  IMAGE_PATH: 'photos/puzzle.jpg',   // Change to any square image
  GRID:       3,
  TILE_COUNT: 9,                      // 3×3
  EMPTY_IDX:  8,                      // last tile is the hole (index 8)
};

/* ──────────────────────────────────────────────
   STATE
────────────────────────────────────────────── */
let state = {
  tiles:         [],   // array of 9 values; value = original tile index (8 = empty)
  emptyPos:      0,    // flat index of the empty slot
  shuffleIndex:  0,    // cycles through shuffle patterns
  isSolved:      false,
  imageLoaded:   false,
  imageUrl:      '',
  boardSize:     0,    // px — computed after DOM ready
};

/* ──────────────────────────────────────────────
   MATRIX RAIN CANVAS
────────────────────────────────────────────── */
(function initRain() {
  const canvas = document.getElementById('matrix-rain');
  const ctx    = canvas.getContext('2d');

  const CHARS  = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789ABCDEF<>[]{}|\\/*';
  const FONT_SIZE = 14;
  let columns = 0;
  let drops   = [];

  function resize() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
    columns = Math.floor(canvas.width / FONT_SIZE);
    drops   = Array.from({ length: columns }, () => Math.random() * -100);
  }

  function draw() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = `${FONT_SIZE}px Share Tech Mono, monospace`;

    for (let i = 0; i < drops.length; i++) {
      const isHead = drops[i] * FONT_SIZE > 0 && drops[i] * FONT_SIZE < canvas.height;
      ctx.fillStyle = isHead ? '#00ff41' : '#007a1f';
      const char = CHARS[Math.floor(Math.random() * CHARS.length)];
      ctx.fillText(char, i * FONT_SIZE, drops[i] * FONT_SIZE);

      if (drops[i] * FONT_SIZE > canvas.height && Math.random() > 0.975) {
        drops[i] = 0;
      }
      drops[i] += 0.5 + Math.random() * 0.3;
    }
  }

  resize();
  window.addEventListener('resize', resize);
  setInterval(draw, 40);
})();

/* ──────────────────────────────────────────────
   PUZZLE MATH
────────────────────────────────────────────── */

/** Count inversions for solvability check */
function countInversions(arr) {
  let inv = 0;
  const flat = arr.filter(v => v !== CONFIG.EMPTY_IDX);
  for (let i = 0; i < flat.length - 1; i++) {
    for (let j = i + 1; j < flat.length; j++) {
      if (flat[i] > flat[j]) inv++;
    }
  }
  return inv;
}

/**
 * 3×3 (odd grid width) solvability rule:
 * A state is solvable if and only if the number of inversions is EVEN.
 * (The blank tile's row doesn't matter for odd-width grids.)
 */
function isSolvable(arr) {
  return countInversions(arr) % 2 === 0;
}

/** Flat index → {row, col} */
function idxToRC(idx) {
  return { row: Math.floor(idx / CONFIG.GRID), col: idx % CONFIG.GRID };
}

/** {row, col} → flat index */
function rcToIdx(row, col) {
  return row * CONFIG.GRID + col;
}

/** Are two flat positions neighbours (sharing an edge)? */
function areNeighbours(a, b) {
  const ra = idxToRC(a), rb = idxToRC(b);
  return (Math.abs(ra.row - rb.row) + Math.abs(ra.col - rb.col)) === 1;
}

/* ──────────────────────────────────────────────
   SHUFFLE PATTERNS
   Three distinct algorithms tuned for ~2-3 min solve time.
   For 3×3: medium difficulty = 60-100 random moves from solved,
   targeting 8-14 inversions (out of max 28 possible).
────────────────────────────────────────────── */

/**
 * Core random-walk shuffler.
 * MOVES controls difficulty. 80-120 gives a solid medium challenge
 * for a 3×3 — enough scrambling that it takes ~2-3 min to solve,
 * but not so deep that it becomes frustrating.
 */
function randomWalk(arr, startEmpty, moves) {
  let ep = startEmpty;
  let lastEp = -1; // prevent immediate back-tracking (makes scramble more effective)

  for (let m = 0; m < moves; m++) {
    const { row, col } = idxToRC(ep);
    const candidates = [];
    if (row > 0) candidates.push(rcToIdx(row - 1, col));
    if (row < CONFIG.GRID - 1) candidates.push(rcToIdx(row + 1, col));
    if (col > 0) candidates.push(rcToIdx(row, col - 1));
    if (col < CONFIG.GRID - 1) candidates.push(rcToIdx(row, col + 1));

    // Avoid immediate reversal for better scrambling quality
    const filtered = candidates.filter(c => c !== lastEp);
    const pool = filtered.length > 0 ? filtered : candidates;
    const pick = pool[Math.floor(Math.random() * pool.length)];

    lastEp = ep;
    arr[ep] = arr[pick];
    arr[pick] = CONFIG.EMPTY_IDX;
    ep = pick;
  }
  return ep;
}

/**
 * Pattern 0 — "Drift" — pure random walk, 80-100 moves.
 * Produces a clean, medium-scrambled state.
 */
function shuffleDrift(arr, emptyPos) {
  const moves = 80 + Math.floor(Math.random() * 21); // 80-100
  return randomWalk(arr, emptyPos, moves);
}

/**
 * Pattern 1 — "Corner Bias" — walks toward corners first, then scrambles.
 * Tiles end up far from home, creating visually complex states.
 */
function shuffleCornerBias(arr, emptyPos) {
  // Push empty to a random corner first
  const corners = [
    rcToIdx(0, 0),
    rcToIdx(0, CONFIG.GRID - 1),
    rcToIdx(CONFIG.GRID - 1, 0),
    rcToIdx(CONFIG.GRID - 1, CONFIG.GRID - 1),
  ];
  const targetCorner = corners[Math.floor(Math.random() * corners.length)];

  // Walk toward corner greedily (30 steps)
  let ep = emptyPos;
  for (let step = 0; step < 30; step++) {
    const { row, col } = idxToRC(ep);
    const { row: tr, col: tc } = idxToRC(targetCorner);
    const candidates = [];
    if (row > 0) candidates.push(rcToIdx(row - 1, col));
    if (row < CONFIG.GRID - 1) candidates.push(rcToIdx(row + 1, col));
    if (col > 0) candidates.push(rcToIdx(row, col - 1));
    if (col < CONFIG.GRID - 1) candidates.push(rcToIdx(row, col + 1));

    // Prefer moves that get closer to target corner
    const preferred = candidates.filter(c => {
      const rc = idxToRC(c);
      return (Math.abs(rc.row - tr) + Math.abs(rc.col - tc)) <
             (Math.abs(row - tr) + Math.abs(col - tc));
    });
    const pool = preferred.length > 0 ? preferred : candidates;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    arr[ep] = arr[pick];
    arr[pick] = CONFIG.EMPTY_IDX;
    ep = pick;
  }

  // Then random-walk 90 moves for thorough scrambling
  return randomWalk(arr, ep, 90);
}

/**
 * Pattern 2 — "Zigzag" — alternates horizontal and vertical moves,
 * creating a striped scramble pattern before final random walk.
 */
function shuffleZigzag(arr, emptyPos) {
  let ep = emptyPos;
  const ZIGZAG_STEPS = 24;

  for (let z = 0; z < ZIGZAG_STEPS; z++) {
    const { row, col } = idxToRC(ep);
    let pick;
    if (z % 2 === 0) {
      // Prefer horizontal move
      const horiz = [];
      if (col > 0) horiz.push(rcToIdx(row, col - 1));
      if (col < CONFIG.GRID - 1) horiz.push(rcToIdx(row, col + 1));
      if (horiz.length > 0) {
        pick = horiz[Math.floor(Math.random() * horiz.length)];
      }
    } else {
      // Prefer vertical move
      const vert = [];
      if (row > 0) vert.push(rcToIdx(row - 1, col));
      if (row < CONFIG.GRID - 1) vert.push(rcToIdx(row + 1, col));
      if (vert.length > 0) {
        pick = vert[Math.floor(Math.random() * vert.length)];
      }
    }
    if (pick !== undefined) {
      arr[ep] = arr[pick];
      arr[pick] = CONFIG.EMPTY_IDX;
      ep = pick;
    }
  }

  // Finish with a solid random walk
  return randomWalk(arr, ep, 85 + Math.floor(Math.random() * 16)); // 85-100
}

/** Dispatch to the correct shuffle pattern */
function applyShuffle(pattern) {
  // Start from solved state
  const arr = Array.from({ length: CONFIG.TILE_COUNT }, (_, i) => i);
  let ep;

  switch (pattern % 3) {
    case 0: ep = shuffleDrift(arr, CONFIG.EMPTY_IDX); break;
    case 1: ep = shuffleCornerBias(arr, CONFIG.EMPTY_IDX); break;
    case 2: ep = shuffleZigzag(arr, CONFIG.EMPTY_IDX); break;
  }

  // Guarantee solvability — for odd-width grids, inversion count must be even.
  // Random-walk always produces solvable states, but this is a safety net.
  if (!isSolvable(arr)) {
    const nonEmpty = arr.map((v, i) => v !== CONFIG.EMPTY_IDX ? i : -1).filter(i => i !== -1);
    [arr[nonEmpty[0]], arr[nonEmpty[1]]] = [arr[nonEmpty[1]], arr[nonEmpty[0]]];
    ep = arr.indexOf(CONFIG.EMPTY_IDX);
  }

  // Reject trivially easy states: require at least 5 inversions (out of 28 max).
  // This ensures the puzzle is never accidentally near-solved.
  const inv = countInversions(arr);
  if (inv < 5) return applyShuffle(pattern);

  return { tiles: arr, emptyPos: ep };
}

/* ──────────────────────────────────────────────
   SOLVED DETECTION
────────────────────────────────────────────── */
function checkSolved() {
  for (let i = 0; i < CONFIG.TILE_COUNT; i++) {
    if (state.tiles[i] !== i) return false;
  }
  return true;
}

/* ──────────────────────────────────────────────
   RENDER
────────────────────────────────────────────── */
const board = document.getElementById('puzzle-board');

/** Compute the CSS background-size and background-position for a tile */
function getTileStyle(tileValue) {
  const N   = CONFIG.GRID;
  const bs  = state.boardSize;    // full image rendered size in px

  const origRow = Math.floor(tileValue / N);
  const origCol = tileValue % N;

  const bgSize = `${bs}px ${bs}px`;
  const tileSize = bs / N;
  const bpX = -(origCol * tileSize);
  const bpY = -(origRow * tileSize);
  const bgPos  = `${bpX}px ${bpY}px`;

  return { bgSize, bgPos };
}

/** Render / update the board DOM */
function render(justMovedPos = -1) {
  state.boardSize = board.clientWidth;
  board.innerHTML = '';

  for (let i = 0; i < CONFIG.TILE_COUNT; i++) {
    const tileValue = state.tiles[i];
    const isEmpty   = tileValue === CONFIG.EMPTY_IDX;

    const tile = document.createElement('div');
    tile.classList.add('tile');
    if (isEmpty)                        tile.classList.add('empty');
    if (i === justMovedPos && !isEmpty) tile.classList.add('just-moved');
    if (state.isSolved && !isEmpty)     tile.classList.add('solved-glow');

    tile.dataset.pos = i;

    if (!isEmpty) {
      const img = document.createElement('div');
      img.classList.add('tile-img');
      const { bgSize, bgPos } = getTileStyle(tileValue);
      img.style.backgroundImage    = `url('${state.imageUrl}')`;
      img.style.backgroundSize     = bgSize;
      img.style.backgroundPosition = bgPos;
      img.style.backgroundRepeat   = 'no-repeat';
      tile.appendChild(img);

      const scan = document.createElement('div');
      scan.classList.add('tile-scan');
      scan.style.animationDelay = `${(i * 0.27) % 3}s`;
      tile.appendChild(scan);

      tile.addEventListener('click', onTileClick);
    }

    board.appendChild(tile);
  }
}

/* ──────────────────────────────────────────────
   TILE CLICK HANDLER
────────────────────────────────────────────── */
function onTileClick(e) {
  if (state.isSolved) return;

  const clickedPos = parseInt(e.currentTarget.dataset.pos, 10);
  if (!areNeighbours(clickedPos, state.emptyPos)) return;

  state.tiles[state.emptyPos] = state.tiles[clickedPos];
  state.tiles[clickedPos] = CONFIG.EMPTY_IDX;
  const movedTo = state.emptyPos;
  state.emptyPos = clickedPos;

  state.isSolved = checkSolved();
  render(movedTo);

  if (state.isSolved) {
    setTimeout(showSolvedOverlay, 600);
  }
}

/* ──────────────────────────────────────────────
   SOLVED OVERLAY
────────────────────────────────────────────── */
const solvedOverlay = document.getElementById('solved-overlay');

function showSolvedOverlay() {
  solvedOverlay.classList.remove('hidden');
}

function hideSolvedOverlay() {
  solvedOverlay.classList.add('hidden');
}

/* ──────────────────────────────────────────────
   RESTART
────────────────────────────────────────────── */
function restart() {
  hideSolvedOverlay();
  state.isSolved = false;

  const { tiles, emptyPos } = applyShuffle(state.shuffleIndex);
  state.tiles    = tiles;
  state.emptyPos = emptyPos;
  state.shuffleIndex++;

  render();
}

/* ──────────────────────────────────────────────
   IMAGE LOADING
────────────────────────────────────────────── */
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload  = () => resolve(url);
    img.onerror = () => reject(new Error(`Failed to load: ${url}`));
    img.src = url;
  });
}

async function resolveImage() {
  const candidates = [
    CONFIG.IMAGE_PATH,
    'photos/puzzle.jpg',
    'photos/puzzle.png',
    'photos/puzzle.webp',
    'puzzle.jpg',
    'puzzle.png',
  ];

  for (const path of candidates) {
    try {
      await loadImage(path);
      return path;
    } catch (_) { /* try next */ }
  }

  return generateFallbackImage();
}

/** Generate a Matrix-flavoured procedural image as a data URL */
function generateFallbackImage() {
  const SIZE = 512;
  const canvas = document.createElement('canvas');
  canvas.width  = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#020a04';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const CHARS = '01アイウエオカキ<>{}[]';
  const CELL  = 32;
  ctx.font = `bold ${CELL * 0.75}px Share Tech Mono, monospace`;

  for (let row = 0; row < SIZE / CELL; row++) {
    for (let col = 0; col < SIZE / CELL; col++) {
      const brightness = 0.2 + Math.random() * 0.8;
      const g = Math.floor(brightness * 255);
      ctx.fillStyle = `rgb(0,${g},${Math.floor(g * 0.3)})`;
      const ch = CHARS[Math.floor(Math.random() * CHARS.length)];
      ctx.fillText(ch, col * CELL + 4, row * CELL + CELL - 4);
    }
  }

  ctx.strokeStyle = 'rgba(0,255,65,0.15)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const v = (SIZE / 3) * i;
    ctx.beginPath(); ctx.moveTo(v, 0); ctx.lineTo(v, SIZE); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, v); ctx.lineTo(SIZE, v); ctx.stroke();
  }

  const grad = ctx.createRadialGradient(SIZE/2, SIZE/2, 20, SIZE/2, SIZE/2, 200);
  grad.addColorStop(0, 'rgba(0,255,65,0.25)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SIZE, SIZE);

  return canvas.toDataURL('image/png');
}

/* ──────────────────────────────────────────────
   INIT
────────────────────────────────────────────── */
async function init() {
  document.getElementById('btn-restart').addEventListener('click', restart);
  document.getElementById('btn-solved-restart').addEventListener('click', restart);

  state.imageUrl = await resolveImage();
  state.imageLoaded = true;

  const { tiles, emptyPos } = applyShuffle(state.shuffleIndex);
  state.tiles    = tiles;
  state.emptyPos = emptyPos;
  state.shuffleIndex++;

  requestAnimationFrame(() => { render(); });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => render(), 120);
  });
}

document.addEventListener('DOMContentLoaded', init);