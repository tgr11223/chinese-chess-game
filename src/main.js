// ============================================================
// src/main.js — 界面交互：棋盘渲染、对弈控制、特效联动
// ============================================================

import {
  RED, BLACK, EMPTY, colorOf, PIECE_CHARS,
  Game, toSAN,
} from './game.js';
import { chooseAiMove } from './ai.js';
import { initBackground, Fx, sfx, resumeAudio } from './fx.js';

const CELL = 64;
const PAD = 34;
const PIECE_SIZE = 54;

// ---- DOM ----
const $ = (sel) => document.querySelector(sel);
const boardCanvas = $('#board-canvas');
const piecesEl = $('#pieces');
const hintsEl = $('#move-hints');
const turnDot = $('#turn-dot');
const turnText = $('#turn-text');
const statusText = $('#status-text');
const moveList = $('#move-list');
const capturedRed = $('#captured-red');
const capturedBlack = $('#captured-black');
const checkWarning = $('#check-warning');
const victoryOverlay = $('#victory-overlay');
const victoryTitle = $('#victory-title');
const victoryDesc = $('#victory-desc');

const fx = new Fx($('#fx-canvas'));

// ---- 对局状态 ----
let game = new Game();
let mode = 'ai';          // ai | human
let humanSide = RED;      // 人机模式下玩家执子
let depth = 2;
let selected = null;      // {x, y}
let legalHints = [];
let thinking = false;     // AI 正在思考
let gameOverShown = false;

// ---------- 棋盘绘制 ----------
function drawBoard() {
  const ctx = boardCanvas.getContext('2d');
  const w = 8 * CELL + PAD * 2;
  const h = 9 * CELL + PAD * 2;
  boardCanvas.width = w;
  boardCanvas.height = h;

  // 背景：宣纸
  ctx.fillStyle = '#e8cf9e';
  ctx.fillRect(0, 0, w, h);
  const grad = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w / 2);
  grad.addColorStop(0, 'rgba(255,244,214,0.5)');
  grad.addColorStop(1, 'rgba(160,116,60,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#4a2f1a';
  ctx.lineWidth = 1.6;

  // 横线
  for (let y = 0; y < 10; y++) {
    line(ctx, PAD, PAD + y * CELL, PAD + 8 * CELL, PAD + y * CELL);
  }
  // 纵线（中间河界断开）
  for (let x = 0; x < 9; x++) {
    line(ctx, PAD + x * CELL, PAD, PAD + x * CELL, PAD + 4 * CELL);
    line(ctx, PAD + x * CELL, PAD + 5 * CELL, PAD + x * CELL, PAD + 9 * CELL);
  }
  // 九宫斜线
  line(ctx, PAD + 3 * CELL, PAD, PAD + 5 * CELL, PAD + 2 * CELL);
  line(ctx, PAD + 5 * CELL, PAD, PAD + 3 * CELL, PAD + 2 * CELL);
  line(ctx, PAD + 3 * CELL, PAD + 7 * CELL, PAD + 5 * CELL, PAD + 9 * CELL);
  line(ctx, PAD + 5 * CELL, PAD + 7 * CELL, PAD + 3 * CELL, PAD + 9 * CELL);

  // 楚河汉界
  ctx.fillStyle = 'rgba(74,47,26,0.75)';
  ctx.font = '26px KaiTi, STKaiti, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('楚 河', PAD + 2 * CELL, PAD + 4.5 * CELL);
  ctx.fillText('汉 界', PAD + 6 * CELL, PAD + 4.5 * CELL);

  // 兵/炮位置标记
  drawMarks(ctx);

  // 边框
  ctx.strokeStyle = '#4a2f1a';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(PAD - 6, PAD - 6, 8 * CELL + 12, 9 * CELL + 12);
}

function drawMarks(ctx) {
  ctx.strokeStyle = 'rgba(74,47,26,0.55)';
  ctx.lineWidth = 1.2;
  const corner = (x, y) => {
    const cx = PAD + x * CELL, cy = PAD + y * CELL;
    const L = 8;
    line(ctx, cx - L, cy - L, cx - L, cy); line(ctx, cx - L, cy - L, cx, cy - L);
    line(ctx, cx + L, cy - L, cx + L, cy); line(ctx, cx + L, cy - L, cx, cy - L);
    line(ctx, cx - L, cy + L, cx - L, cy); line(ctx, cx - L, cy + L, cx, cy + L);
    line(ctx, cx + L, cy + L, cx + L, cy); line(ctx, cx + L, cy + L, cx, cy + L);
  };
  // 炮位
  corner(1, 2); corner(7, 2); corner(1, 7); corner(7, 7);
  // 兵位
  for (const x of [0, 2, 4, 6, 8]) { corner(x, 3); corner(x, 6); }
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

// ---------- 棋子渲染 ----------
function renderPieces() {
  piecesEl.innerHTML = '';
  const b = game.board;
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 9; x++) {
      const p = b[y][x];
      if (p === EMPTY) continue;
      const el = createPieceEl(p, x, y);
      piecesEl.appendChild(el);
    }
  }
  // 最近一步高亮
  if (game.lastMove) {
    for (const pos of [game.lastMove.to, game.lastMove.from]) {
      const el = pieceAt(pos.x, pos.y);
      if (el) el.classList.add('last-moved');
    }
  }
}

function createPieceEl(p, x, y) {
  const el = document.createElement('div');
  el.className = `piece ${colorOf(p)}`;
  el.textContent = PIECE_CHARS[p];
  el.dataset.x = x;
  el.dataset.y = y;
  positionPiece(el, x, y);
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    // 必须用元素当前 dataset 坐标（棋子移动后闭包里的 x/y 已过期）
    onPieceClick(+el.dataset.x, +el.dataset.y, el);
  });
  return el;
}

function positionPiece(el, x, y) {
  el.style.left = (PAD + x * CELL - PIECE_SIZE / 2) + 'px';
  el.style.top = (PAD + y * CELL - PIECE_SIZE / 2) + 'px';
}

function pieceAt(x, y) {
  return piecesEl.querySelector(`.piece[data-x="${x}"][data-y="${y}"]`);
}

// ---------- 走法提示 ----------
function showHints() {
  hintsEl.innerHTML = '';
  for (const m of legalHints) {
    const hint = document.createElement('div');
    hint.className = 'hint' + (game.board[m.y][m.x] !== EMPTY ? ' capture' : '');
    hint.style.left = (PAD + m.x * CELL - 25) + 'px';
    hint.style.top = (PAD + m.y * CELL - 25) + 'px';
    hint.innerHTML = game.board[m.y][m.x] !== EMPTY
      ? '<div class="ring"></div>'
      : '<div class="dot"></div>';
    hint.addEventListener('click', (e) => {
      e.stopPropagation();
      if (selected) doMove(selected, { x: m.x, y: m.y });
    });
    hint.addEventListener('mousedown', (e) => e.stopPropagation());
    hintsEl.appendChild(hint);
  }
}

function clearHints() {
  hintsEl.innerHTML = '';
}

// ---------- 点击交互 ----------
function onPieceClick(x, y, el) {
  if (game.status !== 'playing') return;
  if (mode === 'ai' && game.turn !== humanSide) return; // AI 回合不可操作
  if (thinking) return;
  resumeAudio();

  const piece = game.board[y][x];

  // 点击己方棋子 → 选中
  if (piece !== EMPTY && colorOf(piece) === game.turn) {
    if (selected && selected.x === x && selected.y === y) {
      deselect();
      return;
    }
    selectPiece(x, y);
    return;
  }

  // 点击目标格 → 走子
  if (selected) {
    if (legalHints.some(m => m.x === x && m.y === y)) {
      doMove(selected, { x, y });
    } else {
      deselect();
    }
  }
}

function selectPiece(x, y) {
  clearHints();
  const prev = piecesEl.querySelector('.piece.selected');
  if (prev) prev.classList.remove('selected');
  selected = { x, y };
  const el = pieceAt(x, y);
  if (el) el.classList.add('selected');
  legalHints = game.getLegalMovesAt(x, y);
  showHints();
  sfx.select();
}

function deselect() {
  const el = piecesEl.querySelector('.piece.selected');
  if (el) el.classList.remove('selected');
  selected = null;
  legalHints = [];
  clearHints();
}

// ---------- 走子 ----------
function doMove(from, to, isAi = false) {
  const result = game.move(from, to);
  if (!result.ok) return;
  deselect();

  // 动画：原棋子飞到位
  animateMove(from, to, result.captured, isAi);

  // 特效
  const { px, py } = boardToScreen(to.x, to.y);
  if (result.captured !== EMPTY) {
    fx.burst(px, py, { count: 22, colors: ['#ffd75e', '#ff6b6b', '#fff', '#ff9f43'] });
    sfx.capture();
  } else {
    sfx.move();
  }
  fx.ripple($('.board-frame'), px, py);

  // 将军警示
  if (result.check) {
    checkWarning.classList.remove('show');
    void checkWarning.offsetWidth;
    checkWarning.classList.add('show');
    sfx.check();
  }

  updateUI();
  renderCaptured();

  // 胜利判定
  if (result.status !== 'playing') {
    handleGameOver(result.status);
    return;
  }

  // AI 回合
  if (mode === 'ai' && game.status === 'playing' && game.turn !== humanSide) {
    scheduleAiMove();
  }
}

function animateMove(from, to, captured, isAi) {
  // 删除目标处旧棋子（被吃），或移动原棋子
  const target = pieceAt(to.x, to.y);
  const src = pieceAt(from.x, from.y);
  if (target && target !== src) {
    target.classList.add('captured-anim');
    setTimeout(() => target.remove(), 500);
  }
  if (src) {
    src.classList.add('moving');
    positionPiece(src, to.x, to.y);
    src.dataset.x = to.x;
    src.dataset.y = to.y;
    src.addEventListener('transitionend', () => src.classList.remove('moving'), { once: true });
    setTimeout(() => {
      src.classList.add('drop');
      setTimeout(() => src.classList.remove('drop'), 320);
    }, 40);
  }
}

function boardToScreen(x, y) {
  const rect = boardCanvas.getBoundingClientRect();
  const fxRect = $('#fx-canvas').getBoundingClientRect();
  return {
    px: rect.left - fxRect.left + PAD + x * CELL,
    py: rect.top - fxRect.top + PAD + y * CELL,
  };
}

// ---------- AI ----------
function scheduleAiMove() {
  thinking = true;
  statusText.textContent = 'AI 思考中…';
  setTimeout(() => {
    const mv = chooseAiMove(game.board, game.turn, depth);
    thinking = false;
    if (mv) {
      doMove(mv.from, mv.to, true);
    } else {
      // 无棋可走（理论不该出现，兜底）
      statusText.textContent = '无棋可走';
    }
  }, 500);
}

// ---------- UI 更新 ----------
function updateUI() {
  const redTurn = game.turn === RED;
  turnDot.classList.toggle('black', !redTurn);
  turnText.textContent = redTurn ? '红方行棋' : '黑方行棋';
  turnText.style.color = redTurn ? '#f08272' : '#9fb4c6';

  if (game.status !== 'playing') {
    statusText.textContent = '对局结束';
    return;
  }
  if (mode === 'ai') {
    statusText.textContent = game.turn === humanSide ? '轮到你行棋' : 'AI 思考中…';
  } else {
    statusText.textContent = redTurn ? '红方请行棋' : '黑方请行棋';
  }
}

function renderMoveList() {
  moveList.innerHTML = '';
  const rows = [];
  game.history.forEach((m, i) => {
    const no = Math.floor(i / 2) + 1;
    const entry = { no, mv: toSAN(game.board, m), c: colorOf(m.piece) };
    if (m.captured !== EMPTY) entry.mv += '*';
    if (i % 2 === 0) rows.push({ no, red: entry.mv });
    else {
      const row = rows[rows.length - 1];
      if (row) row.black = entry.mv;
    }
  });
  rows.forEach((row, i) => {
    const div = document.createElement('div');
    div.className = 'move-item' + (i === rows.length - 1 ? ' current' : '');
    div.innerHTML = `<span class="no">${row.no}.</span>` +
      `<span class="mv red">${row.red || ''}</span>` +
      `<span class="mv black">${row.black || ''}</span>`;
    moveList.appendChild(div);
  });
  moveList.scrollTop = moveList.scrollHeight;
}

function renderCaptured() {
  const render = (arr, el, cls) => {
    el.innerHTML = arr.map(p =>
      `<span class="mini ${cls}">${PIECE_CHARS[p]}</span>`).join('');
  };
  render(game.capturedBlack, capturedRed, 'red');   // 红方吃到的黑子
  render(game.capturedRed, capturedBlack, 'black'); // 黑方吃到的红子
}

// ---------- 对局结束 ----------
function handleGameOver(status) {
  const humanWon =
    (status === 'redWin' && humanSide === RED) ||
    (status === 'blackWin' && humanSide === BLACK);

  if (mode === 'human') {
    victoryTitle.textContent = status === 'draw' ? '和棋！' : (status === 'redWin' ? '红方获胜！' : '黑方获胜！');
    victoryDesc.textContent = status === 'draw' ? '双方无子可走，握手言和' : '将死对方，胜局已定';
    victoryOverlay.classList.remove('hidden');
    fx.fireworks();
    sfx.win();
    return;
  }

  if (status === 'draw') {
    victoryTitle.textContent = '和棋！';
    victoryDesc.textContent = '双方无子可走，握手言和';
  } else if (humanWon) {
    victoryTitle.textContent = '你赢了！';
    victoryDesc.textContent = '运筹帷幄，决胜千里';
  } else {
    victoryTitle.textContent = '你输了';
    victoryDesc.textContent = '棋逢对手，再接再厉';
  }
  victoryOverlay.classList.remove('hidden');
  fx.fireworks();
  humanWon || status === 'draw' ? sfx.win() : sfx.lose();
}

// ---------- 新开局 ----------
function newGame() {
  game = new Game();
  selected = null;
  thinking = false;
  clearHints();
  checkWarning.classList.remove('show');
  victoryOverlay.classList.add('hidden');
  renderPieces();
  updateUI();
  renderMoveList();
  renderCaptured();
  statusText.textContent = mode === 'ai'
    ? (game.turn === humanSide ? '轮到你行棋' : 'AI 先行…')
    : '红方请行棋';
  if (mode === 'ai' && game.turn !== humanSide) scheduleAiMove();
}

// ---------- 事件绑定 ----------
$('#btn-vs-ai').addEventListener('click', () => {
  mode = 'ai';
  $('#btn-vs-ai').classList.add('active');
  $('#btn-vs-human').classList.remove('active');
  newGame();
});
$('#btn-vs-human').addEventListener('click', () => {
  mode = 'human';
  $('#btn-vs-human').classList.add('active');
  $('#btn-vs-ai').classList.remove('active');
  newGame();
});

document.querySelectorAll('.depth-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    depth = Number(btn.dataset.depth);
    document.querySelectorAll('.depth-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

$('#btn-side-red').addEventListener('click', () => {
  humanSide = RED;
  $('#btn-side-red').classList.add('active');
  $('#btn-side-black').classList.remove('active');
  newGame();
});
$('#btn-side-black').addEventListener('click', () => {
  humanSide = BLACK;
  $('#btn-side-black').classList.add('active');
  $('#btn-side-red').classList.remove('active');
  newGame();
});

$('#btn-undo').addEventListener('click', () => {
  if (game.history.length === 0) return;
  game.undo();
  if (mode === 'ai') game.undo(); // 撤回自己 + AI 的一步
  renderPieces();
  updateUI();
  renderMoveList();
  renderCaptured();
  statusText.textContent = '已悔棋';
});

$('#btn-restart').addEventListener('click', newGame);
$('#btn-again').addEventListener('click', newGame);

// 点击空白取消选中
piecesEl.addEventListener('click', (e) => {
  if (e.target === piecesEl) deselect();
});

// ---------- 启动 ----------
initBackground($('#bg-canvas'));
drawBoard();
newGame();
