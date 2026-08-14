// ============================================================
// src/ai.js — 中国象棋 AI 引擎
// 极小极大搜索 + Alpha-Beta 剪枝 + 静态评估
// ============================================================

import {
  RED, BLACK, EMPTY, colorOf, isRed,
  getAllLegalMoves, isInCheck, cloneBoard,
} from './game.js';

// 棋子基础价值
const PIECE_VALUE = {
  1: 10000, 2: 200, 3: 200, 4: 400, 5: 900, 6: 450, 7: 100,
  11: 10000, 12: 200, 13: 200, 14: 400, 15: 900, 16: 450, 17: 100,
};

// 简单位置加成（数值越大越好；红方视角）
const PAWN_ADV = [0, 10, 30, 60, 80, 90, 100, 110, 120, 0];
// 兵卒位置加成（按行，红方 y=6 起点，越往前越高）
function pawnPosBonus(piece, x, y) {
  if (piece === 7) { // 红兵
    if (y <= 4) return PAWN_ADV[y] + 30; // 过河
    return PAWN_ADV[y];
  }
  if (piece === 17) { // 黑卒
    const ry = 9 - y;
    if (ry <= 4) return PAWN_ADV[ry] + 30;
    return PAWN_ADV[ry];
  }
  return 0;
}

// 马中心加成
function horsePosBonus(piece, x, y) {
  if (piece === 4 || piece === 14) {
    const cx = Math.abs(4 - x), cy = Math.abs(4.5 - y);
    return 30 - cx * 6 - cy * 5;
  }
  return 0;
}

export function evaluate(board) {
  let score = 0;
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 9; x++) {
      const p = board[y][x];
      if (p === EMPTY) continue;
      let v = PIECE_VALUE[p];
      v += pawnPosBonus(p, x, y) + horsePosBonus(p, x, y);
      score += isRed(p) ? v : -v;
    }
  }
  // 送杀倾向小加分：被将军的一方减分
  if (isInCheck(board, RED)) score -= 80;
  if (isInCheck(board, BLACK)) score += 80;
  return score;
}

function orderMoves(moves) {
  // 吃子优先，提高剪枝效率
  return moves.map(m => ({
    ...m,
    score: (m.captured ? PIECE_VALUE[m.captured] * 10 : 0) + (Math.random() * 5),
  })).sort((a, b) => b.score - a.score);
}

/**
 * Alpha-Beta 搜索
 * @param {*} board 棋盘
 * @param {*} depth 剩余深度
 * @param {*} alpha
 * @param {*} beta
 * @param {*} color 当前行棋方
 * @returns {number} 红方视角分数（正 = 红优）
 */
export function alphaBeta(board, depth, alpha, beta, color) {
  const moves = getAllLegalMoves(board, color);
  if (moves.length === 0) {
    // 无棋可走：被将死或困毙
    const winFor = color === RED ? -1 : 1; // 对方获胜
    return winFor * (100000 + depth * 100);
  }
  if (depth === 0) return evaluate(board);

  const maximizing = color === RED;
  let best = maximizing ? -Infinity : Infinity;
  for (const m of orderMoves(moves)) {
    const nb = cloneBoard(board);
    nb[m.to.y][m.to.x] = m.piece;
    nb[m.from.y][m.from.x] = EMPTY;
    const val = alphaBeta(nb, depth - 1, alpha, beta, color === RED ? BLACK : RED);
    if (maximizing) {
      best = Math.max(best, val);
      alpha = Math.max(alpha, val);
    } else {
      best = Math.min(best, val);
      beta = Math.min(beta, val);
    }
    if (beta <= alpha) break;
  }
  return best;
}

/**
 * 选择 AI 走法
 * @param {*} board 棋盘
 * @param {*} color AI 执子颜色
 * @param {*} depth 搜索深度（1-4）
 * @returns {null | {from:{x,y},to:{x,y}}}
 */
export function chooseAiMove(board, color, depth = 3) {
  const moves = getAllLegalMoves(board, color);
  if (moves.length === 0) return null;

  let bestMove = null;
  let bestScore = color === RED ? -Infinity : Infinity;

  for (const m of orderMoves(moves)) {
    const nb = cloneBoard(board);
    nb[m.to.y][m.to.x] = m.piece;
    nb[m.from.y][m.from.x] = EMPTY;
    const val = alphaBeta(nb, depth - 1, -Infinity, Infinity, color === RED ? BLACK : RED);
    if (color === RED) {
      if (val > bestScore) { bestScore = val; bestMove = m; }
    } else {
      if (val < bestScore) { bestScore = val; bestMove = m; }
    }
  }
  return bestMove ? { from: bestMove.from, to: bestMove.to } : null;
}
