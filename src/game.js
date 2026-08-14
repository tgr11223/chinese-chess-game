// ============================================================
// src/game.js — 中国象棋核心规则引擎（纯 JS，无 DOM 依赖，可单测）
// 坐标：x 0-8（列，从左到右），y 0-9（行，从上到下）
// 红方在下（y=9 底线），黑方在上（y=0 底线）
// ============================================================

export const EMPTY = 0;

// 红方棋子
export const R_KING = 1, R_ADVISOR = 2, R_ELEPHANT = 3, R_HORSE = 4,
  R_ROOK = 5, R_CANNON = 6, R_PAWN = 7;
// 黑方棋子
export const B_KING = 11, B_ADVISOR = 12, B_ELEPHANT = 13, B_HORSE = 14,
  B_ROOK = 15, B_CANNON = 16, B_PAWN = 17;

export const RED = 'red';
export const BLACK = 'black';

export const PIECE_CHARS = {
  [R_KING]: '帅', [R_ADVISOR]: '仕', [R_ELEPHANT]: '相', [R_HORSE]: '马',
  [R_ROOK]: '车', [R_CANNON]: '炮', [R_PAWN]: '兵',
  [B_KING]: '将', [B_ADVISOR]: '士', [B_ELEPHANT]: '象', [B_HORSE]: '马',
  [B_ROOK]: '车', [B_CANNON]: '炮', [B_PAWN]: '卒',
};

export const PIECE_NAMES = {
  [R_KING]: '帅', [R_ADVISOR]: '仕', [R_ELEPHANT]: '相', [R_HORSE]: '马',
  [R_ROOK]: '车', [R_CANNON]: '炮', [R_PAWN]: '兵',
  [B_KING]: '将', [B_ADVISOR]: '士', [B_ELEPHANT]: '象', [B_HORSE]: '马',
  [B_ROOK]: '车', [B_CANNON]: '炮', [B_PAWN]: '卒',
};

// ---- 基础工具 ----
export function colorOf(p) {
  if (p === EMPTY) return null;
  return p < 10 ? RED : BLACK;
}
export function isRed(p) { return p > 0 && p < 10; }
export function isBlack(p) { return p > 10; }
export function enemyOf(c) { return c === RED ? BLACK : RED; }
export const inBoard = (x, y) => x >= 0 && x < 9 && y >= 0 && y < 10;

export function createInitialBoard() {
  const b = Array.from({ length: 10 }, () => Array(9).fill(EMPTY));
  const back = [R_ROOK, R_HORSE, R_ELEPHANT, R_ADVISOR, R_KING, R_ADVISOR, R_ELEPHANT, R_HORSE, R_ROOK];
  b[9] = [...back];
  b[7][1] = R_CANNON; b[7][7] = R_CANNON;
  for (let x = 0; x < 9; x += 2) b[6][x] = R_PAWN;
  b[0] = back.map(p => p + 10);
  b[2][1] = B_CANNON; b[2][7] = B_CANNON;
  for (let x = 0; x < 9; x += 2) b[3][x] = B_PAWN;
  return b;
}

export function cloneBoard(b) { return b.map(r => [...r]); }

function inPalace(x, y, color) {
  if (x < 3 || x > 5) return false;
  return color === RED ? y >= 7 && y <= 9 : y >= 0 && y <= 2;
}

function crossedRiver(y, color) { return color === RED ? y <= 4 : y >= 5; }

function canLand(board, x, y, c) {
  const p = board[y][x];
  return p === EMPTY || colorOf(p) !== c;
}

// ---- 伪走法（不含"走后不能将军"过滤） ----
export function getPseudoMoves(board, x, y) {
  const piece = board[y][x];
  const moves = [];
  if (piece === EMPTY) return moves;
  const c = colorOf(piece);

  switch (piece) {
    case R_KING:
    case B_KING: {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (inPalace(nx, ny, c) && canLand(board, nx, ny, c)) moves.push({ x: nx, y: ny });
      }
      // 将帅照面：沿纵线直走，若第一步即对方将帅可"飞将"吃掉
      const step = c === RED ? -1 : 1;
      let ny = y + step;
      while (inBoard(x, ny)) {
        const p = board[ny][x];
        if (p !== EMPTY) {
          const target = c === RED ? B_KING : R_KING;
          if (p === target) moves.push({ x, y: ny });
          break;
        }
        ny += step;
      }
      break;
    }
    case R_ADVISOR:
    case B_ADVISOR: {
      for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (inPalace(nx, ny, c) && canLand(board, nx, ny, c)) moves.push({ x: nx, y: ny });
      }
      break;
    }
    case R_ELEPHANT:
    case B_ELEPHANT: {
      const allow = c === RED ? ny => ny >= 5 : ny => ny <= 4;
      for (const [dx, dy] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
        const nx = x + dx, ny = y + dy;
        const mx = x + dx / 2, my = y + dy / 2;
        if (inBoard(nx, ny) && allow(ny) && board[my][mx] === EMPTY && canLand(board, nx, ny, c)) {
          moves.push({ x: nx, y: ny });
        }
      }
      break;
    }
    case R_HORSE:
    case B_HORSE: {
      const legs = [
        [1, 0, 2, 1], [1, 0, 2, -1], [-1, 0, -2, 1], [-1, 0, -2, -1],
        [0, 1, 1, 2], [0, 1, -1, 2], [0, -1, 1, -2], [0, -1, -1, -2],
      ];
      for (const [lx, ly, dx, dy] of legs) {
        const nx = x + dx, ny = y + dy;
        if (inBoard(nx, ny) && board[y + ly][x + lx] === EMPTY && canLand(board, nx, ny, c)) {
          moves.push({ x: nx, y: ny });
        }
      }
      break;
    }
    case R_ROOK:
    case B_ROOK: {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let nx = x + dx, ny = y + dy;
        while (inBoard(nx, ny)) {
          const p = board[ny][nx];
          if (p === EMPTY) moves.push({ x: nx, y: ny });
          else { if (colorOf(p) !== c) moves.push({ x: nx, y: ny }); break; }
          nx += dx; ny += dy;
        }
      }
      break;
    }
    case R_CANNON:
    case B_CANNON: {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let nx = x + dx, ny = y + dy, jumped = false;
        while (inBoard(nx, ny)) {
          const p = board[ny][nx];
          if (!jumped) {
            if (p === EMPTY) moves.push({ x: nx, y: ny });
            else jumped = true;
          } else if (p !== EMPTY) {
            if (colorOf(p) !== c) moves.push({ x: nx, y: ny });
            break;
          }
          nx += dx; ny += dy;
        }
      }
      break;
    }
    case R_PAWN:
    case B_PAWN: {
      const fwd = c === RED ? -1 : 1;
      if (inBoard(x, y + fwd) && canLand(board, x, y + fwd, c)) moves.push({ x, y: y + fwd });
      if (crossedRiver(y, c)) {
        for (const dx of [1, -1]) {
          if (inBoard(x + dx, y) && canLand(board, x + dx, y, c)) moves.push({ x: x + dx, y });
        }
      }
      break;
    }
  }
  return moves;
}

// ---- 将军检测 ----
export function findKing(board, color) {
  const king = color === RED ? R_KING : B_KING;
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 9; x++) {
      if (board[y][x] === king) return { x, y };
    }
  }
  return null;
}

export function isInCheck(board, color) {
  const k = findKing(board, color);
  if (!k) return true; // 无帅/将 = 已被将死（用于模拟吃帅）
  const enemy = enemyOf(color);
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 9; x++) {
      const p = board[y][x];
      if (p !== EMPTY && colorOf(p) === enemy) {
        for (const m of getPseudoMoves(board, x, y)) {
          if (m.x === k.x && m.y === k.y) return true;
        }
      }
    }
  }
  return false;
}

// ---- 合法走法（过滤走后被将军） ----
export function getLegalMoves(board, x, y) {
  const piece = board[y][x];
  if (piece === EMPTY) return [];
  const c = colorOf(piece);
  const res = [];
  for (const m of getPseudoMoves(board, x, y)) {
    const nb = cloneBoard(board);
    nb[m.y][m.x] = piece;
    nb[y][x] = EMPTY;
    if (!isInCheck(nb, c)) res.push(m);
  }
  return res;
}

export function hasAnyLegalMove(board, color) {
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 9; x++) {
      if (board[y][x] !== EMPTY && colorOf(board[y][x]) === color) {
        if (getLegalMoves(board, x, y).length > 0) return true;
      }
    }
  }
  return false;
}

export function getAllLegalMoves(board, color) {
  const moves = [];
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 9; x++) {
      if (board[y][x] !== EMPTY && colorOf(board[y][x]) === color) {
        for (const m of getLegalMoves(board, x, y)) {
          moves.push({ from: { x, y }, to: m, piece: board[y][x] });
        }
      }
    }
  }
  return moves;
}

// ---- 对局封装 ----
export class Game {
  constructor() {
    this.reset();
  }

  reset() {
    this.board = createInitialBoard();
    this.turn = RED;
    this.status = 'playing'; // playing | redWin | blackWin | draw
    this.history = [];
    this.capturedRed = [];
    this.capturedBlack = [];
    this.lastMove = null;
    this.inCheck = false;
  }

  getLegalMovesAt(x, y) {
    if (this.status !== 'playing') return [];
    const piece = this.board[y][x];
    if (piece === EMPTY || colorOf(piece) !== this.turn) return [];
    return getLegalMoves(this.board, x, y);
  }

  /** 执行走子，返回 {ok, move, captured, check, status} */
  move(from, to) {
    if (this.status !== 'playing') return { ok: false, reason: 'game_over' };
    const { x: fx, y: fy } = from;
    const { x: tx, y: ty } = to;
    const piece = this.board[fy][fx];
    if (piece === EMPTY) return { ok: false, reason: 'empty' };
    if (colorOf(piece) !== this.turn) return { ok: false, reason: 'not_your_turn' };
    const legal = getLegalMoves(this.board, fx, fy);
    if (!legal.some(m => m.x === tx && m.y === ty)) return { ok: false, reason: 'illegal' };

    const captured = this.board[ty][tx];
    this.board[ty][tx] = piece;
    this.board[fy][fx] = EMPTY;

    if (captured !== EMPTY) {
      (colorOf(captured) === RED ? this.capturedRed : this.capturedBlack).push(captured);
    }
    this.lastMove = { from: { x: fx, y: fy }, to: { x: tx, y: ty }, piece, captured };
    this.history.push(this.lastMove);

    this.turn = enemyOf(colorOf(piece));
    this.inCheck = isInCheck(this.board, this.turn);
    if (this.inCheck) {
      if (!hasAnyLegalMove(this.board, this.turn)) {
        this.status = colorOf(piece) === RED ? 'redWin' : 'blackWin';
      }
    } else if (!hasAnyLegalMove(this.board, this.turn)) {
      this.status = 'draw'; // 困毙
    }

    return {
      ok: true,
      move: this.lastMove,
      captured,
      check: this.inCheck,
      status: this.status,
    };
  }

  undo() {
    const m = this.history.pop();
    if (!m) return null;
    this.board[m.from.y][m.from.x] = m.piece;
    this.board[m.to.y][m.to.x] = m.captured;
    if (m.captured !== EMPTY) {
      (colorOf(m.captured) === RED ? this.capturedRed : this.capturedBlack).pop();
    }
    this.turn = colorOf(m.piece);
    this.status = 'playing';
    this.inCheck = false;
    this.lastMove = this.history.length ? this.history[this.history.length - 1] : null;
    return m;
  }

  /** 中文记谱，如：炮二平五 */
  toSAN(move) {
    return toSAN(this.board, move);
  }
}

const FILE_NAMES = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const FILE_NAMES_B = ['9', '8', '7', '6', '5', '4', '3', '2', '1'];

/** 简易中文记谱 */
export function toSAN(board, move) {
  const { from, piece, captured } = move;
  const c = colorOf(piece);
  const char = PIECE_CHARS[piece];
  // 红方从右向左编号，黑方从左向右编号
  const fileNames = c === RED ? FILE_NAMES : FILE_NAMES_B;
  const fromFile = fileNames[from.x];
  const fileDelta = move.to.x - from.x;
  const rankDelta = move.to.y - from.y;
  let action;
  if (char === '马' || char === '相' || char === '象' || char === '仕' || char === '士') {
    const dir = fileDelta > 0 ? (c === RED ? '进' : '进') : (c === RED ? '退' : '退');
    action = dir + fileNames[Math.abs(fileDelta)];
  } else {
    if (rankDelta === 0) action = '平' + fileNames[move.to.x];
    else {
      const fwd = (c === RED ? -1 : 1);
      if (rankDelta === fwd) action = '进' + fileNames[Math.abs(fileDelta) || 1];
      else if (Math.abs(rankDelta) === 1) action = '进' + fileNames[Math.abs(fileDelta) || 1];
      else action = '退' + fileNames[Math.abs(fileDelta) || 1];
    }
  }
  const prefix = captured !== EMPTY ? '×' : '';
  return char + fromFile + action + prefix;
}
