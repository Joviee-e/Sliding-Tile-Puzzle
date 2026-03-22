/* ============================================================
   MATRIX PUZZLE — script.js
   Pure Vanilla JS — No frameworks
   ============================================================ */

'use strict';

/* ──────────────────────────────────────────────
   CONFIG
────────────────────────────────────────────── */
const CONFIG = {
  IMAGE_PATH: 'photos/puzzle.jpg',   // Change to any square image
  GRID:       4,
  TILE_COUNT: 16,                     // 4×4
  EMPTY_IDX:  15,                     // last tile is the hole
};

/* ──────────────────────────────────────────────
   STATE
────────────────────────────────────────────── */
let state = {
  tiles:         [],   // array of 16 values; value = original tile index (15 = empty)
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
      // Vary brightness: some chars brighter (head of stream)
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

/** Row of empty tile from bottom (1-indexed) */
function emptyRowFromBottom(arr) {
  const emptyFlat = arr.indexOf(CONFIG.EMPTY_IDX);
  const row = Math.floor(emptyFlat / CONFIG.GRID); // 0-indexed from top
  return CONFIG.GRID - row;                         // 1-indexed from bottom
}

/** Is this 4×4 board solvable? */
function isSolvable(arr) {
  const inv = countInversions(arr);
  const emptyRow = emptyRowFromBottom(arr);
  // Standard 15-puzzle solvability rule (even grid width):
  // solvable if (inversions even && empty on odd row from bottom)
  //          or (inversions odd  && empty on even row from bottom)
  if (emptyRow % 2 === 0) return inv % 2 === 1;
  return inv % 2 === 0;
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
   Three distinct algorithms, each medium-hard.
────────────────────────────────────────────── */

/**
 * Pattern 0 — "Chaos Walk"
 * Random-walk from the empty tile: picks a random neighbour and swaps.
 * Produces highly varied, medium-hard states.
 */
function shuffleChaosWalk(arr, emptyPos) {
  const MOVES = 280 + Math.floor(Math.random() * 120); // 280-400 random moves
  let ep = emptyPos;

  for (let m = 0; m < MOVES; m++) {
    const { row, col } = idxToRC(ep);
    const candidates = [];
    if (row > 0) candidates.push(rcToIdx(row - 1, col));
    if (row < CONFIG.GRID - 1) candidates.push(rcToIdx(row + 1, col));
    if (col > 0) candidates.push(rcToIdx(row, col - 1));
    if (col < CONFIG.GRID - 1) candidates.push(rcToIdx(row, col + 1));

    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    arr[ep] = arr[pick];
    arr[pick] = CONFIG.EMPTY_IDX;
    ep = pick;
  }
  return ep;
}

/**
 * Pattern 1 — "Spiral Sweep"
 * Applies a pre-seeded spiral rotation sequence then random-walk finishes.
 */
function shuffleSpiralSweep(arr, emptyPos) {
  // First: move empty to top-left corner via random walks
  let ep = shuffleChaosWalk(arr, emptyPos);

  // Then: execute a fixed spiral sequence of moves (encoded as direction offsets)
  const SPIRAL = [
    [0,1],[0,1],[0,1],        // right ×3
    [1,0],[1,0],[1,0],        // down ×3
    [0,-1],[0,-1],[0,-1],     // left ×3
    [-1,0],[-1,0],            // up ×2
    [0,1],[0,1],              // right ×2
    [1,0],[1,0],              // down ×2
    [0,-1],                   // left ×1
    [-1,0],                   // up ×1
  ];

  for (const [dr, dc] of SPIRAL) {
    const { row, col } = idxToRC(ep);
    const nr = row + dr, nc = col + dc;
    if (nr >= 0 && nr < CONFIG.GRID && nc >= 0 && nc < CONFIG.GRID) {
      const ni = rcToIdx(nr, nc);
      arr[ep] = arr[ni];
      arr[ni] = CONFIG.EMPTY_IDX;
      ep = ni;
    }
  }

  // Finish with additional chaos
  ep = shuffleChaosWalk(arr, ep);
  return ep;
}

/**
 * Pattern 2 — "Column Shuffle"
 * Shuffles columns of logical tile values, then random-walks to solvable state.
 * Produces very scrambled states biased toward column displacement.
 */
function shuffleColumnBias(arr, emptyPos) {
  // Temporarily remove empty
  const withoutEmpty = arr.filter(v => v !== CONFIG.EMPTY_IDX);

  // Shuffle columns: swap tile values that belong to different columns
  for (let pass = 0; pass < 60; pass++) {
    const i = Math.floor(Math.random() * withoutEmpty.length);
    const j = Math.floor(Math.random() * withoutEmpty.length);
    [withoutEmpty[i], withoutEmpty[j]] = [withoutEmpty[j], withoutEmpty[i]];
  }

  // Reinsert empty at a random position
  const emptyAt = Math.floor(Math.random() * CONFIG.TILE_COUNT);
  withoutEmpty.splice(emptyAt, 0, CONFIG.EMPTY_IDX);
  for (let k = 0; k < CONFIG.TILE_COUNT; k++) arr[k] = withoutEmpty[k];

  // Fix solvability if needed by swapping two non-empty tiles
  if (!isSolvable(arr)) {
    const nonEmpty = arr.map((v, i) => v !== CONFIG.EMPTY_IDX ? i : -1).filter(i => i !== -1);
    [arr[nonEmpty[0]], arr[nonEmpty[1]]] = [arr[nonEmpty[1]], arr[nonEmpty[0]]];
  }

  // Finish with chaos walk to deeply scramble
  const ep = arr.indexOf(CONFIG.EMPTY_IDX);
  return shuffleChaosWalk(arr, ep);
}

/** Dispatch to the correct shuffle pattern */
function applyShuffle(pattern) {
  // Start from solved state
  const arr = Array.from({ length: CONFIG.TILE_COUNT }, (_, i) => i);
  let ep;

  switch (pattern % 3) {
    case 0: ep = shuffleChaosWalk(arr, CONFIG.EMPTY_IDX); break;
    case 1: ep = shuffleSpiralSweep(arr, CONFIG.EMPTY_IDX); break;
    case 2: ep = shuffleColumnBias(arr, CONFIG.EMPTY_IDX); break;
  }

  // Guarantee solvability (shouldn't be needed for walk-based, but safety net)
  if (!isSolvable(arr)) {
    const nonEmpty = arr.map((v, i) => v !== CONFIG.EMPTY_IDX ? i : -1).filter(i => i !== -1);
    [arr[nonEmpty[0]], arr[nonEmpty[1]]] = [arr[nonEmpty[1]], arr[nonEmpty[0]]];
    ep = arr.indexOf(CONFIG.EMPTY_IDX);
  }

  // Reject near-solved states (fewer than 40 inversions = too easy, reshuf)
  if (countInversions(arr) < 40) return applyShuffle(pattern);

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

  // Tile image-space row and col
  const origRow = Math.floor(tileValue / N);
  const origCol = tileValue % N;

  // background-size: the whole image fills exactly bs×bs
  const bgSize = `${bs}px ${bs}px`;

  // background-position: shift so the correct slice shows
  const tileSize = bs / N;
  const bpX = -(origCol * tileSize);
  const bpY = -(origRow * tileSize);
  const bgPos  = `${bpX}px ${bpY}px`;

  return { bgSize, bgPos };
}

/** Render / update the board DOM */
function render(justMovedPos = -1) {
  // Measure board size once
  state.boardSize = board.clientWidth;

  // Clear board
  board.innerHTML = '';

  const N = CONFIG.GRID;

  for (let i = 0; i < CONFIG.TILE_COUNT; i++) {
    const tileValue = state.tiles[i];
    const isEmpty   = tileValue === CONFIG.EMPTY_IDX;

    const tile = document.createElement('div');
    tile.classList.add('tile');
    if (isEmpty)      tile.classList.add('empty');
    if (i === justMovedPos && !isEmpty) tile.classList.add('just-moved');
    if (state.isSolved && !isEmpty) tile.classList.add('solved-glow');

    tile.dataset.pos = i;

    if (!isEmpty) {
      // Image layer
      const img = document.createElement('div');
      img.classList.add('tile-img');
      const { bgSize, bgPos } = getTileStyle(tileValue);
      img.style.backgroundImage    = `url('${state.imageUrl}')`;
      img.style.backgroundSize     = bgSize;
      img.style.backgroundPosition = bgPos;
      img.style.backgroundRepeat   = 'no-repeat';
      tile.appendChild(img);

      // Scan overlay
      const scan = document.createElement('div');
      scan.classList.add('tile-scan');
      // Stagger animation per tile
      scan.style.animationDelay = `${(i * 0.19) % 3}s`;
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

  // Only allow move if adjacent to empty
  if (!areNeighbours(clickedPos, state.emptyPos)) return;

  // Swap clicked tile with empty
  state.tiles[state.emptyPos] = state.tiles[clickedPos];
  state.tiles[clickedPos] = CONFIG.EMPTY_IDX;
  const movedTo = state.emptyPos;
  state.emptyPos = clickedPos;

  // Check solved
  state.isSolved = checkSolved();

  // Re-render (pass position of tile that just moved, for animation)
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

/**
 * Try a list of image paths in order.
 * Falls back to a procedurally generated canvas image if none load.
 */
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

  // Generate a fallback canvas image
  return generateFallbackImage();
}

/** Generate a Matrix-flavoured procedural image as a data URL */
function generateFallbackImage() {
  const SIZE = 512;
  const canvas = document.createElement('canvas');
  canvas.width  = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#020a04';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Matrix character grid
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

  // Grid lines
  ctx.strokeStyle = 'rgba(0,255,65,0.15)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const v = (SIZE / 4) * i;
    ctx.beginPath(); ctx.moveTo(v, 0); ctx.lineTo(v, SIZE); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, v); ctx.lineTo(SIZE, v); ctx.stroke();
  }

  // Glowing circle center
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
  // Wire buttons
  document.getElementById('btn-restart').addEventListener('click', restart);
  document.getElementById('btn-solved-restart').addEventListener('click', restart);

  // Resolve image
  state.imageUrl = await resolveImage();
  state.imageLoaded = true;

  // Initial shuffle
  const { tiles, emptyPos } = applyShuffle(state.shuffleIndex);
  state.tiles    = tiles;
  state.emptyPos = emptyPos;
  state.shuffleIndex++;

  // Wait for layout, then render
  requestAnimationFrame(() => {
    render();
  });

  // Handle window resize: re-render to recalculate background positions
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => render(), 120);
  });
}

// Kick off
document.addEventListener('DOMContentLoaded', init);
