// ─── CHESSOLOGY CORE ENGINE ──────────────────────────────────────────────────
const FILES = 'abcdefgh';
const VALS = { K: 0, Q: 9, R: 5, B: 3, N: 3, P: 1 };
const INIT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

let board = [];
let turn = 'w';
let castling = { wK: true, wQ: true, bK: true, bQ: true };
let ep = null;
let hmc = 0;
let fmn = 1;
let sel = null;
let legal = [];
let mhist = [];
let bhist = [];
let lastMv = null;
let flipped = false;
let opFlip = false;
let over = false;
let viewIdx = 0;
let liveState = null;

function initBoard(fen) {
  board = Array.from({ length: 8 }, () => Array(8).fill(null));
  fen.split('/').forEach((row, r) => {
    let c = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        c += +ch;
      } else {
        const type = ch.toUpperCase();
        board[r][c++] = {
          color: ch === type ? 'w' : 'b',
          type: type,
          types: [type] // Supports Identity Theft variant aggregation
        };
      }
    }
  });
}

const cloneB = b => b.map(r => r.map(s => s ? { ...s, types: s.types ? [...s.types] : [s.type] } : null));

const cloneS = () => ({
  board: cloneB(board),
  turn,
  castling: { ...castling },
  ep: ep ? { ...ep } : null,
  hmc,
  fmn,
  lastMv: lastMv ? { ...lastMv } : null,
  dice: window.variants && window.variants.allowedDiceTypes ? [...window.variants.allowedDiceTypes] : null
});

function restoreS(s) {
  board = cloneB(s.board);
  turn = s.turn;
  castling = { ...s.castling };
  ep = s.ep ? { ...s.ep } : null;
  hmc = s.hmc;
  fmn = s.fmn;
  lastMv = s.lastMv ? { ...s.lastMv } : null;
  if (window.variants && s.dice) {
    window.variants.allowedDiceTypes = [...s.dice];
  } else if (window.variants) {
    window.variants.allowedDiceTypes = [];
  }
}

const ib = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const enemy = (p, col) => p && p.color !== col;
const friend = (p, col) => p && p.color === col;

function getFen(b, t, cast, ep2) {
  let res = '';
  for (let r = 0; r < 8; r++) {
    let emp = 0;
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (p) {
        if (emp) {
          res += emp;
          emp = 0;
        }
        res += p.color === 'w' ? p.type : p.type.toLowerCase();
      } else {
        emp++;
      }
    }
    if (emp) res += emp;
    if (r < 7) res += '/';
  }
  const cStr = (cast.wK ? 'K' : '') + (cast.wQ ? 'Q' : '') + (cast.bK ? 'k' : '') + (cast.bQ ? 'q' : '');
  res += ` ${t} ${cStr || '-'} ${ep2 ? toAlg(ep2.r, ep2.c) : '-'}`;
  return res;
}

function getPosCounts() {
  const counts = {};
  for (let i = bhist.length - 1; i >= 0; i--) {
    const s = bhist[i];
    const hash = getFen(s.board, s.turn, s.castling, s.ep);
    counts[hash] = (counts[hash] || 0) + 1;
    if (s.hmc === 0) break;
  }
  const curr = getFen(board, turn, castling, ep);
  counts[curr] = (counts[curr] || 0) + 1;
  return counts;
}

function checkInsufficient(b) {
  let wk = 0, bk = 0, wn = 0, bn = 0, wb = [], bb = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p) continue;
      if (p.type === 'P' || p.type === 'R' || p.type === 'Q') return false;
      if (p.type === 'K') {
        if (p.color === 'w') wk++; else bk++;
      } else if (p.type === 'N') {
        if (p.color === 'w') wn++; else bn++;
      } else if (p.type === 'B') {
        if (p.color === 'w') wb.push((r + c) % 2); else bb.push((r + c) % 2);
      }
    }
  }
  const wm = wn + wb.length, bm = bn + bb.length;
  if (wm === 0 && bm === 0) return true;
  if ((wm === 1 && bm === 0) || (wm === 0 && bm === 1)) return true;
  if (wn === 0 && bn === 0 && wb.length === 1 && bb.length === 1 && wb[0] === bb[0]) return true;
  return false;
}

function getMovesForType(type, r, c, b, ep2, cast, color) {
  const ms = [];
  const add = (tr, tc, f = {}) => {
    if (ib(tr, tc)) ms.push({ r: tr, c: tc, ...f });
  };
  if (type === 'P') {
    const dir = color === 'w' ? -1 : 1, sr = color === 'w' ? 6 : 1;
    if (ib(r + dir, c) && !b[r + dir][c]) {
      add(r + dir, c);
      if (r === sr && !b[r + 2 * dir][c]) add(r + 2 * dir, c, { dp: true });
    }
    for (const dc of [-1, 1]) {
      if (ib(r + dir, c + dc)) {
        if (enemy(b[r + dir][c + dc], color)) add(r + dir, c + dc);
        if (ep2 && r + dir === ep2.r && c + dc === ep2.c) add(r + dir, c + dc, { enp: true });
      }
    }
  } else if (type === 'N') {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      if (ib(r + dr, c + dc) && !friend(b[r + dr][c + dc], color)) add(r + dr, c + dc);
    }
  } else if ('BRQ'.includes(type)) {
    const D = [[-1, -1], [-1, 1], [1, -1], [1, 1]], S = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const dirs = type === 'B' ? D : type === 'R' ? S : [...D, ...S];
    for (const [dr, dc] of dirs) {
      for (let i = 1; i < 8; i++) {
        const tr = r + dr * i, tc = c + dc * i;
        if (!ib(tr, tc)) break;
        if (friend(b[tr][tc], color)) break;
        add(tr, tc);
        if (enemy(b[tr][tc], color)) break;
      }
    }
  } else if (type === 'K') {
    for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
      if (ib(r + dr, c + dc) && !friend(b[r + dr][c + dc], color)) add(r + dr, c + dc);
    }
    const bk = color === 'w' ? 7 : 0;
    if (r === bk && c === 4) {
      if ((color === 'w' ? cast.wK : cast.bK) && !b[bk][5] && !b[bk][6] && !atk(bk, 4, color, b) && !atk(bk, 5, color, b) && !atk(bk, 6, color, b)) add(bk, 6, { castle: 'K' });
      if ((color === 'w' ? cast.wQ : cast.bQ) && !b[bk][3] && !b[bk][2] && !b[bk][1] && !atk(bk, 4, color, b) && !atk(bk, 3, color, b) && !atk(bk, 2, color, b)) add(bk, 2, { castle: 'Q' });
    }
  }
  return ms;
}

function rawMoves(r, c, b, ep2, cast) {
  const p = b[r][c];
  if (!p) return [];
  const { color, type, types } = p;
  const activeTypes = types || [type];
  let ms = [];
  for (const t of activeTypes) {
    ms = ms.concat(getMovesForType(t, r, c, b, ep2, cast, color));
  }
  const unique = [];
  const seen = new Set();
  for (const m of ms) {
    const key = `${m.r},${m.c},${m.castle || ''},${m.enp || ''},${m.dp || ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(m);
    }
  }
  return unique;
}

function atk(r, c, color, b) {
  const opp = color === 'w' ? 'b' : 'w';
  const noCast = { wK: false, wQ: false, bK: false, bQ: false };
  for (let rr = 0; rr < 8; rr++) {
    for (let cc = 0; cc < 8; cc++) {
      const p = b[rr][cc];
      if (!p || p.color !== opp) continue;
      if (rawMoves(rr, cc, b, null, noCast).some(m => m.r === r && m.c === c)) return true;
    }
  }
  return false;
}

function kingPos(color, b) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (b[r][c]?.type === 'K' && b[r][c]?.color === color) return { r, c };
    }
  }
  return null;
}

function inChk(color, b) {
  const k = kingPos(color, b);
  return k ? atk(k.r, k.c, color, b) : false;
}

function legalMs(r, c, b, ep2, cast) {
  const p = b[r][c];
  if (!p) return [];
  // Dice Chess Variant check
  if (window.variants && window.variants.isDiceChessActive && !window.variants.isDicePieceAllowed(p)) {
    return [];
  }
  const col = p.color, raw = rawMoves(r, c, b, ep2, cast), res = [];
  for (const m of raw) {
    const simB = applyMv(b, { r, c }, { r: m.r, c: m.c }, m, m.promo);
    if ((window.variants && window.variants.isFogOfWarActive) || !inChk(col, simB)) {
      res.push(m);
    }
  }
  return res;
}

function allLegal(col, b, ep2, cast) {
  const ms = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (b[r][c]?.color === col) {
        // Dice Chess Variant check
        if (window.variants && window.variants.isDiceChessActive && !window.variants.isDicePieceAllowed(b[r][c])) {
          continue;
        }
        const l = legalMs(r, c, b, ep2, cast);
        l.forEach(m => ms.push({ from: { r, c }, to: m, flags: m, promo: m.promo }));
      }
    }
  }
  return ms;
}

function applyMv(b, from, to, flags, promo) {
  const nb = cloneB(b);
  const p = nb[from.r][from.c];

  // Identity Theft Variant morph handling
  if (window.variants && window.variants.isIdentityTheftActive) {
    let captured = nb[to.r][to.c];
    if (flags.enp) {
      const dir = p.color === 'w' ? 1 : -1;
      captured = nb[to.r + dir][to.c];
    }
    if (captured) {
      window.variants.handleIdentityTheft(p, captured);
    }
  }

  nb[to.r][to.c] = p;
  nb[from.r][from.c] = null;

  if (flags.enp) {
    const dir = p.color === 'w' ? 1 : -1;
    nb[to.r + dir][to.c] = null;
  }
  if (flags.castle === 'K') {
    const bk = from.r;
    nb[bk][5] = nb[bk][7];
    nb[bk][7] = null;
  }
  if (flags.castle === 'Q') {
    const bk = from.r;
    nb[bk][3] = nb[bk][0];
    nb[bk][0] = null;
  }
  if (promo) {
    p.type = promo;
    if (!p.types) {
      p.types = [promo];
    } else {
      const pIdx = p.types.indexOf('P');
      if (pIdx !== -1) p.types.splice(pIdx, 1);
      if (!p.types.includes(promo)) p.types.push(promo);
      const val = t => t === 'Q' ? 9 : t === 'R' ? 5 : t === 'B' ? 3 : t === 'N' ? 3 : 1;
      p.types.sort((a, b) => val(b) - val(a));
    }
  }
  return nb;
}

function toAlg(r, c) { return FILES[c] + (8 - r); }

function toSAN(from, to, piece, cap, flags, bb, isMate, isChk, promo, ep2, cast2) {
  // ep2 / cast2 are the PRE-MOVE values; callers should pass them explicitly.
  // Fall back to current globals only when generating SAN outside execMoveDirect
  // (e.g. importPgn's candidate loop, where globals are still pre-move correct).
  const _ep = (ep2 !== undefined) ? ep2 : ep;
  const _cast = (cast2 !== undefined) ? cast2 : castling;
  if (flags.castle === 'K') return isMate ? 'O-O#' : isChk ? 'O-O+' : 'O-O';
  if (flags.castle === 'Q') return isMate ? 'O-O-O#' : isChk ? 'O-O-O+' : 'O-O-O';
  let s = '';
  // Identify base piece representation for compound pieces
  const pType = piece.type;
  if (pType === 'P') {
    if (cap || flags.enp) s = FILES[from.c] + 'x';
    s += toAlg(to.r, to.c);
    if (promo) s += '=' + promo;
  } else {
    s += pType;
    const amb = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (r === from.r && c === from.c) continue;
        const p = bb[r][c];
        if (p?.color === piece.color && p?.type === pType && legalMs(r, c, bb, _ep, _cast).some(m => m.r === to.r && m.c === to.c)) {
          amb.push({ r, c });
        }
      }
    }
    if (amb.length) {
      if (!amb.some(a => a.c === from.c)) s += FILES[from.c];
      else if (!amb.some(a => a.r === from.r)) s += (8 - from.r);
      else s += FILES[from.c] + (8 - from.r);
    }
    if (cap) s += 'x';
    s += toAlg(to.r, to.c);
  }
  return s + (isMate ? '#' : isChk ? '+' : '');
}

// ─── FEN/PGN IMPORT & EXPORT ──────────────────────────────────────────────────
function isValidFen(fenStr) {
  if (!fenStr) return false;
  const parts = fenStr.trim().split(/\s+/);
  const rows = parts[0].split('/');
  if (rows.length !== 8) return false;
  for (const row of rows) {
    let sum = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        sum += parseInt(ch);
      } else {
        const up = ch.toUpperCase();
        if (/[RNBPQK]/.test(up)) sum += 1;
        else return false;
      }
    }
    if (sum !== 8) return false;
  }
  return true;
}

function importFen(fenStr, silent = false) {
  if (!isValidFen(fenStr)) {
    if (!silent) alert("Invalid FEN string!");
    return false;
  }
  const backup = cloneS();
  try {
    const parts = fenStr.trim().split(/\s+/);
    initBoard(parts[0]);
    turn = (parts[1] && parts[1] === 'b') ? 'b' : 'w';
    castling = { wK: false, wQ: false, bK: false, bQ: false };
    if (parts[2]) {
      if (parts[2].includes('K')) castling.wK = true;
      if (parts[2].includes('Q')) castling.wQ = true;
      if (parts[2].includes('k')) castling.bK = true;
      if (parts[2].includes('q')) castling.bQ = true;
    }
    ep = null;
    if (parts[3] && parts[3] !== '-') {
      const file = parts[3].charCodeAt(0) - 97;
      const rank = 8 - parseInt(parts[3].charAt(1));
      if (file >= 0 && file < 8 && rank >= 0 && rank < 8) {
        ep = { r: rank, c: file };
      }
    }
    hmc = (parts[4]) ? parseInt(parts[4]) : 0;
    if (isNaN(hmc)) hmc = 0;
    fmn = (parts[5]) ? parseInt(parts[5]) : 1;
    if (isNaN(fmn)) fmn = 1;

    sel = null; legal = []; mhist = []; bhist = []; lastMv = null; over = false;
    if (window.app && window.app.hideResultBanner) window.app.hideResultBanner();
    if (window.app && window.app.renderAll) window.app.renderAll();
    return true;
  } catch (err) {
    restoreS(backup);
    if (!silent) alert("Error parsing FEN: " + err.message);
    if (window.app && window.app.renderAll) window.app.renderAll();
    return false;
  }
}

function exportFen() {
  return getFen(board, turn, castling, ep) + ` ${hmc} ${fmn}`;
}

function exportPgn() {
  let pgn = "";
  for (let i = 0; i < mhist.length; i += 2) {
    const num = (i / 2 + 1) + ".";
    const wMove = mhist[i]?.san || "";
    const bMove = mhist[i + 1]?.san || "";
    pgn += `${num} ${wMove} ${bMove} `.trim() + " ";
  }
  return pgn.trim();
}

function importPgn(pgnStr) {
  const backup = cloneS();
  try {
    const fenMatch = pgnStr.match(/\[FEN\s+"(.*?)"]/i);
    const startingFen = fenMatch ? fenMatch[1].trim() : INIT_FEN;

    if (!importFen(startingFen, true)) {
      throw new Error("Invalid FEN layout in PGN headers");
    }

    let cleaned = pgnStr.replace(/\[.*?\]/g, "");
    cleaned = cleaned.replace(/\{.*?\}/g, "");
    cleaned = cleaned.replace(/\d+\.\.\./g, "");
    cleaned = cleaned.replace(/\d+\./g, "");
    cleaned = cleaned.replace(/[\?\!]/g, "");
    cleaned = cleaned.replace(/\s+/g, " ").trim();

    if (!cleaned) {
      if (window.app && window.app.renderAll) window.app.renderAll();
      return;
    }

    const moves = cleaned.split(" ").filter(m => m && m !== "*" && m !== "1/2" && m !== "1-0" && m !== "0-1" && m !== "1/2-1/2");

    // SAN normalizer: removes all annotation noise for robust matching
    const normSan = s => s
      .replace(/[+#]/g, "")
      .replace(/0/g, "O")
      .replace(/[-\u2013\u2014\u2011]/g, "-")
      .replace(/x/g, "")
      .replace(/[=\/()]/g, "")
      .replace(/e\.p\.?/g, "")
      .trim();

    for (const move of moves) {
      const nxt = allLegal(turn, board, ep, castling);
      let matched = null;
      const candidates = [];

      for (const mv of nxt) {
        const rawFlags = mv.flags;
        const bb = cloneB(board);
        const piece = board[mv.from.r][mv.from.c];
        const cap = rawFlags.enp ? { color: turn === 'w' ? 'b' : 'w', type: 'P' } : board[mv.to.r][mv.to.c];
        const simBoard = applyMv(board, mv.from, mv.to, rawFlags, mv.promo);

        const nextTurn = turn === 'w' ? 'b' : 'w';
        const simCast = { ...castling };
        if (piece.type === 'K') { if (turn === 'w') { simCast.wK = false; simCast.wQ = false; } else { simCast.bK = false; simCast.bQ = false; } }
        if (piece.type === 'R') {
          if (mv.from.r === 7 && mv.from.c === 7) simCast.wK = false;
          if (mv.from.r === 7 && mv.from.c === 0) simCast.wQ = false;
          if (mv.from.r === 0 && mv.from.c === 7) simCast.bK = false;
          if (mv.from.r === 0 && mv.from.c === 0) simCast.bQ = false;
        }
        if (mv.to.r === 7 && mv.to.c === 7) simCast.wK = false;
        if (mv.to.r === 7 && mv.to.c === 0) simCast.wQ = false;
        if (mv.to.r === 0 && mv.to.c === 7) simCast.bK = false;
        if (mv.to.r === 0 && mv.to.c === 0) simCast.bQ = false;
        const simEp = rawFlags.dp ? { r: (mv.from.r + mv.to.r) / 2, c: mv.from.c } : null;

        const nextLegal = allLegal(nextTurn, simBoard, simEp, simCast);
        const chk = inChk(nextTurn, simBoard);
        const isMate = nextLegal.length === 0 && chk;

        const san = toSAN(mv.from, mv.to, piece, cap, rawFlags, bb, isMate, chk, mv.promo);

        // Tier 1: normalised match (x, =, 0->O, dashes, +, #, e.p., parens all stripped)
        if (normSan(san) === normSan(move) || san === move) {
          matched = { from: mv.from, to: mv.to, flags: rawFlags, promo: mv.promo, piece, cap, san };
          break;
        }
        candidates.push({ san, mv, rawFlags, piece, cap });
      }

      // Tier 2: fuzzy fallback - match by piece-letter + destination square only
      // Handles wrong disambiguation, completely absent/wrong capture markers, etc.
      if (!matched) {
        const nm = normSan(move);
        const dest = nm.slice(-2);
        const pieceLetter = /^[NBRQK]/.test(nm) ? nm[0] : 'P';
        const fuzzy = candidates.filter(c => {
          const ns = normSan(c.san);
          return ns.slice(-2) === dest && (pieceLetter === 'P' ? c.piece.type === 'P' : c.piece.type === pieceLetter);
        });
        if (fuzzy.length === 1) {
          const fz = fuzzy[0];
          matched = { from: fz.mv.from, to: fz.mv.to, flags: fz.rawFlags, promo: fz.mv.promo, piece: fz.piece, cap: fz.cap, san: fz.san };
        }
      }

      if (matched) {
        bhist.push(cloneS());
        board = applyMv(board, matched.from, matched.to, matched.flags, matched.promo);

        const { piece, cap, flags: f, from, to } = matched;
        if (piece.type === 'K') { if (turn === 'w') { castling.wK = false; castling.wQ = false; } else { castling.bK = false; castling.bQ = false; } }
        if (piece.type === 'R') {
          if (from.r === 7 && from.c === 7) castling.wK = false;
          if (from.r === 7 && from.c === 0) castling.wQ = false;
          if (from.r === 0 && from.c === 7) castling.bK = false;
          if (from.r === 0 && from.c === 0) castling.bQ = false;
        }
        if (to.r === 7 && to.c === 7) castling.wK = false;
        if (to.r === 7 && to.c === 0) castling.wQ = false;
        if (to.r === 0 && to.c === 7) castling.bK = false;
        if (to.r === 0 && to.c === 0) castling.bQ = false;

        ep = f.dp ? { r: (from.r + to.r) / 2, c: from.c } : null;
        if (piece.type === 'P' || cap) hmc = 0; else hmc++;

        const prev = turn;
        turn = turn === 'w' ? 'b' : 'w';
        if (prev === 'b') fmn++;

        mhist.push({ san: matched.san, turn: prev, cap });
        lastMv = { from, to };
        viewIdx = mhist.length;
      } else {
        console.warn('[PGN] Skipped unrecognised move token:', move);
      }
    }

    sel = null; legal = [];
    if (window.app && window.app.renderAll) window.app.renderAll();
  } catch (err) {
    restoreS(backup);
    alert("Error importing PGN: " + err.message);
    if (window.app && window.app.renderAll) window.app.renderAll();
  }
}
