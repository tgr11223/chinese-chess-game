// ============================================================
// test/game.test.js — 核心规则单元测试（≥10 用例）
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  EMPTY, RED, BLACK,
  R_KING, R_ADVISOR, R_ELEPHANT, R_HORSE, R_ROOK, R_CANNON, R_PAWN,
  B_KING, B_ADVISOR, B_ELEPHANT, B_HORSE, B_ROOK, B_CANNON, B_PAWN,
  createInitialBoard, colorOf, isRed, isBlack,
  getPseudoMoves, getLegalMoves, isInCheck, findKing, hasAnyLegalMove,
  getAllLegalMoves, Game, toSAN, cloneBoard,
} from '../src/game.js';
import { evaluate, chooseAiMove } from '../src/ai.js';

describe('初始棋盘', () => {
  it('初始布局：32 枚棋子，红下黑上', () => {
    const b = createInitialBoard();
    let count = 0;
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 9; x++) {
        if (b[y][x] !== EMPTY) count++;
      }
    }
    expect(count).toBe(32);
    // 红方底线
    expect(b[9]).toEqual([R_ROOK, R_HORSE, R_ELEPHANT, R_ADVISOR, R_KING, R_ADVISOR, R_ELEPHANT, R_HORSE, R_ROOK]);
    // 黑方底线
    expect(b[0]).toEqual([B_ROOK, B_HORSE, B_ELEPHANT, B_ADVISOR, B_KING, B_ADVISOR, B_ELEPHANT, B_HORSE, B_ROOK]);
    // 兵/炮位
    expect(b[6][0]).toBe(R_PAWN);
    expect(b[7][1]).toBe(R_CANNON);
    expect(b[3][8]).toBe(B_PAWN);
    expect(b[2][7]).toBe(B_CANNON);
  });

  it('colorOf / isRed / isBlack 判定正确', () => {
    expect(colorOf(R_KING)).toBe(RED);
    expect(colorOf(B_KING)).toBe(BLACK);
    expect(colorOf(EMPTY)).toBeNull();
    expect(isRed(R_PAWN)).toBe(true);
    expect(isBlack(B_PAWN)).toBe(true);
    expect(isRed(B_PAWN)).toBe(false);
  });
});

// 工具：清空棋盘
function clearBoard(b) {
  for (let y = 0; y < 10; y++) for (let x = 0; x < 9; x++) b[y][x] = EMPTY;
}

describe('棋子走法', () => {
  it('车：直线任意距离，可吃子', () => {
    const b = createInitialBoard();
    clearBoard(b);
    b[5][3] = R_ROOK;
    const m = getPseudoMoves(b, 3, 5);
    expect(m.some(x => x.x === 3 && x.y === 0)).toBe(true); // 上到底
    expect(m.some(x => x.x === 8 && x.y === 5)).toBe(true); // 右到底
    expect(m.some(x => x.x === 0 && x.y === 5)).toBe(true); // 左到底
    expect(m.some(x => x.x === 3 && x.y === 9)).toBe(true); // 下到底
    expect(m.length).toBe(5 + 4 + 3 + 5); // 上5 下4 左3 右5
    // 敌方子可吃，己方子不可吃
    b[5][5] = B_PAWN; // 敌方 (5,5) → 可吃
    b[5][0] = R_PAWN; // 己方 (0,5) → 不可吃
    const m2 = getPseudoMoves(b, 3, 5);
    expect(m2.some(x => x.x === 5 && x.y === 5)).toBe(true);
    expect(m2.some(x => x.x === 0 && x.y === 5)).toBe(false); // 被己方兵挡
  });

  it('马：走日字，蹩马腿限制', () => {
    const b = createInitialBoard();
    clearBoard(b);
    b[5][4] = R_HORSE;
    let m = getPseudoMoves(b, 4, 5);
    expect(m.length).toBe(8);
    // 蹩马腿：在 (4,4) 放子挡住向上两条
    b[4][4] = R_PAWN;
    m = getPseudoMoves(b, 4, 5);
    expect(m.length).toBe(6);
    expect(m.some(x => x.x === 3 && x.y === 3)).toBe(false);
    expect(m.some(x => x.x === 5 && x.y === 3)).toBe(false);
  });

  it('象：走田字，塞象眼且不过河', () => {
    const b = createInitialBoard();
    clearBoard(b);
    b[7][4] = R_ELEPHANT;
    let m = getPseudoMoves(b, 4, 7);
    expect(m.length).toBe(4); // 可前进也可后退
    // 塞象眼 (3,6)(5,6) 后剩 2 个
    b[6][3] = R_PAWN;
    b[6][5] = R_PAWN;
    m = getPseudoMoves(b, 4, 7);
    expect(m.length).toBe(2);
    // 象不能过河
    const b2 = createInitialBoard();
    clearBoard(b2);
    b2[3][4] = R_ELEPHANT;
    const m2 = getPseudoMoves(b2, 4, 3);
    expect(m2.every(x => x.y >= 5)).toBe(true);
  });

  it('士：九宫内斜走一格', () => {
    const b = createInitialBoard();
    clearBoard(b);
    b[8][3] = R_ADVISOR; // 士在 (3,8)
    const m = getPseudoMoves(b, 3, 8);
    expect(m.length).toBe(2); // (4,9)(4,7)
    expect(m.every(x => x.x >= 3 && x.x <= 5 && x.y >= 7 && x.y <= 9)).toBe(true);
  });

  it('帅：九宫内直走一格，且可与将飞将', () => {
    const b = createInitialBoard();
    clearBoard(b);
    b[9][4] = R_KING;
    b[0][4] = B_KING;
    let m = getPseudoMoves(b, 4, 9);
    // 黑将照面：帅可直接吃将（飞将）
    expect(m.some(x => x.x === 4 && x.y === 0)).toBe(true);
    // 中间垫子挡住后不可飞将
    b[5][4] = R_PAWN;
    m = getPseudoMoves(b, 4, 9);
    expect(m.some(x => x.x === 4 && x.y === 0)).toBe(false);
  });

  it('炮：隔子吃子，无炮架不越子', () => {
    const b = createInitialBoard();
    clearBoard(b);
    b[5][3] = R_CANNON;
    let m = getPseudoMoves(b, 3, 5);
    expect(m.some(x => x.x === 3 && x.y === 4)).toBe(true); // 平移
    // 有炮架才能吃
    b[4][3] = R_PAWN; // 炮架
    b[3][3] = B_PAWN; // 目标
    m = getPseudoMoves(b, 3, 5);
    expect(m.some(x => x.x === 3 && x.y === 3)).toBe(true);  // 隔子吃
    expect(m.some(x => x.x === 3 && x.y === 4)).toBe(false); // 炮架不可吃
    // 无炮架不能跳跃
    b[4][3] = EMPTY;
    m = getPseudoMoves(b, 3, 5);
    expect(m.some(x => x.x === 3 && x.y === 3)).toBe(false);
  });

  it('兵：未过河只前进，过河可横走不可后退', () => {
    const b = createInitialBoard();
    clearBoard(b);
    b[5][4] = R_PAWN; // 未过河
    let m = getPseudoMoves(b, 4, 5);
    expect(m.length).toBe(1);
    expect(m[0]).toEqual({ x: 4, y: 4 });
    // 过河后可横走
    clearBoard(b);
    b[4][4] = R_PAWN;
    m = getPseudoMoves(b, 4, 4);
    expect(m.length).toBe(3);
    expect(m.some(x => x.x === 3 && x.y === 4)).toBe(true);
    expect(m.some(x => x.x === 5 && x.y === 4)).toBe(true);
    expect(m.some(x => x.y === 5)).toBe(false); // 不可后退
  });
});

describe('将军与胜负', () => {
  it('isInCheck：正确识别被将军', () => {
    const b = createInitialBoard();
    // 清掉红方车马象士，红车在 (4,3) 直指 (4,9) 帅? 实际帅在(4,9)
    // 直接放一个黑车到 (4,1)，中间清空
    for (let y = 1; y < 9; y++) for (let x = 0; x < 9; x++) b[y][x] = EMPTY;
    b[0][4] = B_KING;
    b[9][4] = R_KING;
    b[1][4] = B_ROOK;
    expect(isInCheck(b, RED)).toBe(true);
    expect(isInCheck(b, BLACK)).toBe(false);
    // 垫子挡住
    b[5][4] = R_PAWN;
    expect(isInCheck(b, RED)).toBe(false);
  });

  it('getLegalMoves：过滤"走后仍被将军"的走法', () => {
    const b = createInitialBoard();
    for (let y = 0; y < 10; y++) for (let x = 0; x < 9; x++) b[y][x] = EMPTY;
    b[9][4] = R_KING;
    b[0][4] = B_KING;
    b[8][4] = R_ADVISOR; // 士在帅前
    b[0][5] = B_ROOK;    // 黑车正对红方士线
    // 红士若走开会让帅暴露? 需要构造。简化：直接验证 hasAnyLegalMove
    b[0][5] = EMPTY;
    b[5][4] = B_ROOK; // 黑车正对帅 (4,9) 中间有士 (4,8)
    // 士只能挡住，不能走；若士走开则被将 → 士无合法走法
    expect(getLegalMoves(b, 4, 8).length).toBe(0);
    // 但帅可以横向移动
    expect(getLegalMoves(b, 4, 9).length).toBeGreaterThan(0);
  });

  it('将死检测：三车围将，黑将无路可走', () => {
    const b = createInitialBoard();
    for (let y = 0; y < 10; y++) for (let x = 0; x < 9; x++) b[y][x] = EMPTY;
    b[0][4] = B_KING;      // 黑将 (4,0)
    b[9][7] = R_KING;      // 红帅 (7,9)（避开照面，杜绝飞将吃帅）
    b[0][0] = R_ROOK;      // 车封左
    b[0][8] = R_ROOK;      // 车封右
    b[2][4] = R_ROOK;      // 车封下 (4,2)→(4,1)
    expect(isInCheck(b, BLACK)).toBe(true);
    expect(hasAnyLegalMove(b, BLACK)).toBe(false);
  });

  it('困毙判和：无子可走且未被将军', () => {
    const b = createInitialBoard();
    for (let y = 0; y < 10; y++) for (let x = 0; x < 9; x++) b[y][x] = EMPTY;
    b[0][4] = B_KING;      // 黑将 (4,0)
    b[9][7] = R_KING;      // 红帅 (7,9)
    b[0][3] = R_HORSE;     // 占 (3,0)，吃则被 (0,0)车将（马不将军黑将）
    b[0][5] = R_HORSE;     // 占 (5,0)，吃则被 (8,0)车将
    b[1][4] = R_HORSE;     // 占 (4,1)，吃则被 (4,2)车将
    b[0][0] = R_ROOK;
    b[0][8] = R_ROOK;
    b[2][4] = R_ROOK;
    expect(isInCheck(b, BLACK)).toBe(false);
    expect(hasAnyLegalMove(b, BLACK)).toBe(false);
  });
});

describe('Game 对局类', () => {
  it('move：合法走子、回合切换、吃子记录', () => {
    const g = new Game();
    // 红炮二平五
    const r = g.move({ x: 1, y: 7 }, { x: 4, y: 7 });
    expect(r.ok).toBe(true);
    expect(g.turn).toBe(BLACK);
    expect(g.history.length).toBe(1);
    // 非法走子被拒
    const bad = g.move({ x: 0, y: 0 }, { x: 4, y: 4 }); // 黑方车
    expect(bad.ok).toBe(false);
    // 走完红方兵再走
    g.move({ x: 0, y: 6 }, { x: 0, y: 5 });
    // 黑方吃红兵
    const cap = g.move({ x: 0, y: 3 }, { x: 0, y: 5 }); // 黑卒吃红兵? 卒在(0,3)前进到(0,4)再(0,5)
    expect(cap.ok).toBe(false); // 卒一步只能一格
    g.move({ x: 0, y: 3 }, { x: 0, y: 4 });
    g.move({ x: 0, y: 6 }, { x: 0, y: 5 });
    const cap2 = g.move({ x: 0, y: 4 }, { x: 0, y: 5 });
    expect(cap2.ok).toBe(true);
    expect(cap2.captured).toBe(R_PAWN);
  });

  it('undo：悔棋恢复局面', () => {
    const g = new Game();
    g.move({ x: 1, y: 7 }, { x: 4, y: 7 });
    const snapshot = JSON.stringify(g.board);
    g.move({ x: 1, y: 2 }, { x: 4, y: 2 });
    g.undo();
    expect(JSON.stringify(g.board)).toBe(snapshot);
    expect(g.turn).toBe(BLACK);
  });

  it('toSAN：中文记谱输出', () => {
    const g = new Game();
    const mv = g.move({ x: 1, y: 7 }, { x: 4, y: 7 });
    expect(mv.ok).toBe(true);
    const san = g.toSAN(mv.move);
    expect(san.includes('炮')).toBe(true);
    expect(san.includes('平')).toBe(true);
  });
});

describe('AI 引擎', () => {
  it('evaluate：红方开局对称，分数为 0 附近', () => {
    const b = createInitialBoard();
    const s = evaluate(b);
    expect(Math.abs(s)).toBeLessThan(50);
  });

  it('evaluate：吃子后优势方分数更高', () => {
    const b = createInitialBoard();
    // 红方多吃一个黑车
    b[9][0] = EMPTY;
    b[0][0] = EMPTY;
    b[9][0] = R_ROOK;
    // 红多一车
    const redAdv = evaluate(b);
    const b2 = createInitialBoard();
    b2[9][0] = EMPTY;
    b2[0][0] = EMPTY;
    b2[0][0] = B_ROOK;
    const blackAdv = evaluate(b2);
    expect(redAdv).toBeGreaterThan(blackAdv);
  });

  it('chooseAiMove：返回合法走法', () => {
    const b = createInitialBoard();
    const mv = chooseAiMove(b, RED, 1);
    expect(mv).not.toBeNull();
    // 验证走法合法
    const legal = getAllLegalMoves(b, RED);
    expect(legal.some(m => m.from.x === mv.from.x && m.from.y === mv.from.y &&
      m.to.x === mv.to.x && m.to.y === mv.to.y)).toBe(true);
  });

  it('chooseAiMove：可吃子时会选择吃子', () => {
    const b = createInitialBoard();
    // 构造：红车一步可吃同列黑车（红帅与黑将之间有子挡，无照面）
    for (let y = 0; y < 10; y++) for (let x = 0; x < 9; x++) b[y][x] = EMPTY;
    b[9][4] = R_KING;
    b[0][4] = B_KING;
    b[5][4] = R_ROOK;
    b[3][4] = B_ROOK;
    const mv = chooseAiMove(b, RED, 2);
    expect(mv).not.toBeNull();
    expect(mv.to).toEqual({ x: 4, y: 3 });
  });
});

describe('边界情况', () => {
  it('克隆棋盘不共享引用', () => {
    const b = createInitialBoard();
    const c = cloneBoard(b);
    c[9][4] = EMPTY;
    expect(b[9][4]).toBe(R_KING);
  });

  it('棋盘边界：越界走法不产生', () => {
    const b = createInitialBoard();
    b[0][0] = EMPTY;
    b[0][1] = EMPTY;
    b[0][2] = EMPTY;
    b[0][0] = B_HORSE;
    const m = getPseudoMoves(b, 0, 0);
    expect(m.every(x => x.x >= 0 && x.x < 9 && x.y >= 0 && x.y < 10)).toBe(true);
  });
});
