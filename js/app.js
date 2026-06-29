// ─── CHESSOLOGY APPLICATION LAYER ───────────────────────────────────────────
window.app = {
  audioCtx: null,
  passPlayMode: 'static', // 'static', 'rotate', 'bothSides'
  draftColor: 'w',        // For local draft setup selection
  gameState: 'setup',

  init() {
    this.bindEvents();
    this.setupMultiplayer();
    newGame();
  },

  hideResultBanner() {
    document.getElementById('resultBanner').classList.remove('show');
  },

  // ─── AUDIO ENGINE ──────────────────────────────────────────────────────────
  initAudio() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
  },

  playSynthSound(type) {
    this.initAudio();
    if (!this.audioCtx) return;
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    try {
      if (type === 'move') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, this.audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(180, this.audioCtx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.2, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.08);
        osc.start();
        osc.stop(this.audioCtx.currentTime + 0.08);
      } else if (type === 'capture') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, this.audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(200, this.audioCtx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.25, this.audioCtx.currentTime);
        gain.gain.setValueAtTime(0.08, this.audioCtx.currentTime + 0.02);
        gain.gain.setValueAtTime(0.2, this.audioCtx.currentTime + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.1);
        osc.start();
        osc.stop(this.audioCtx.currentTime + 0.1);
      } else if (type === 'check') {
        const osc1 = this.audioCtx.createOscillator();
        const osc2 = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(520, this.audioCtx.currentTime);
        osc2.frequency.setValueAtTime(650, this.audioCtx.currentTime);
        gain.gain.setValueAtTime(0.15, this.audioCtx.currentTime);
        gain.gain.setValueAtTime(0.05, this.audioCtx.currentTime + 0.04);
        gain.gain.setValueAtTime(0.12, this.audioCtx.currentTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.2);
        osc1.start(); osc2.start();
        osc1.stop(this.audioCtx.currentTime + 0.2);
        osc2.stop(this.audioCtx.currentTime + 0.2);
      } else if (type === 'end') {
        const notes = [261.63, 329.63, 392.00, 523.25];
        notes.forEach(f => {
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();
          osc.connect(gain);
          gain.connect(this.audioCtx.destination);
          osc.type = 'sine';
          osc.frequency.value = f;
          gain.gain.setValueAtTime(0.06, this.audioCtx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.5);
          osc.start();
          osc.stop(this.audioCtx.currentTime + 0.5);
        });
      }
    } catch(e) {}
  },

  playSound(type) {
    const url = SOUND_URLS[type];
    let played = false;
    if (url) {
      if (!audioCache[type]) {
        audioCache[type] = new Audio(url);
      }
      const audio = audioCache[type];
      audio.currentTime = 0;
      
      const playPromise = audio.play();
      const timeout = setTimeout(() => {
        if (!played) {
          this.playSynthSound(type);
        }
      }, 100);
      
      if (playPromise !== undefined) {
        playPromise.then(() => {
          played = true;
          clearTimeout(timeout);
        }).catch(() => {
          if (!played) {
            this.playSynthSound(type);
            played = true;
            clearTimeout(timeout);
          }
        });
      }
    } else {
      this.playSynthSound(type);
    }
  },

  // ─── RENDERING UI ──────────────────────────────────────────────────────────
  renderAll() {
    // 1. Fog of War online-only restriction check
    // Allow when fully connected OR when the host is set up and waiting for a joiner
    const fogToggle = document.getElementById('fogOfWarToggle');
    if (fogToggle) {
      const isOnlineOrHost = webrtc.active || (webrtc.peer && webrtc.isHost);
      if (isOnlineOrHost) {
        fogToggle.disabled = false;
      } else {
        fogToggle.disabled = true;
        fogToggle.checked = false;
        window.variants.fogOfWarEnabled = false;
      }
    }

    // 2. Hide Multiplayer & Variants cards once the game starts
    const gameActive = this.gameState !== 'setup';
    const setupCard = document.getElementById('setupCard');
    const variantsCard = document.getElementById('variantsCard');
    if (setupCard) setupCard.style.display = gameActive ? 'none' : 'block';
    if (variantsCard) variantsCard.style.display = gameActive ? 'none' : 'block';

    const startBtn = document.getElementById('startGameBtn');
    const resignBtn = document.getElementById('resignBtn');
    const undoBtn = document.getElementById('undoBtn');
    if (startBtn) {
      if (gameActive) {
        startBtn.style.display = 'none';
      } else {
        startBtn.style.display = 'block';
        if (webrtc.active && !webrtc.isHost) {
          startBtn.textContent = 'Waiting for Host...';
          startBtn.disabled = true;
        } else {
          startBtn.textContent = 'Start Game';
          startBtn.disabled = false;
        }
      }
    }
    if (resignBtn) resignBtn.style.display = gameActive && !over ? 'block' : 'none';
    if (undoBtn) undoBtn.style.display = gameActive && !over && !webrtc.active ? 'block' : 'none';

    const passPlaySegBtns = document.querySelectorAll('#passPlaySeg .segmented-btn');
    passPlaySegBtns.forEach(btn => {
      btn.style.opacity = webrtc.active ? '0.4' : '1';
      btn.style.cursor = webrtc.active ? 'not-allowed' : 'pointer';
    });

    const isJoiner = webrtc.active && !webrtc.isHost;
    // fogOfWarToggle is excluded here — it's already handled by the online-only check above
    ['diceChessToggle', 'draftModeToggle', 'identityTheftToggle', 'identityTheftMode'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.disabled = isJoiner;
    });
    // Joiners also cannot toggle Fog of War, but only disable (not re-enable) it here
    const fogToggleJoiner = document.getElementById('fogOfWarToggle');
    if (fogToggleJoiner && isJoiner) fogToggleJoiner.disabled = true;

    this.renderBoard();
    this.renderBars();
    this.renderHist();
    this.renderStatus();
    this.renderDraftUI();
  },

  renderBoard() {
    const el = document.getElementById('boardEl');
    el.innerHTML = '';
    
    let ckr = -1, ckc = -1;
    if (!over && !window.variants.isDraftActive && !(window.variants && window.variants.isFogOfWarActive) && inChk(turn, board)) {
      const k = kingPos(turn, board);
      if (k) { ckr = k.r; ckc = k.c; }
    }

    // Determine perspective color for Fog of War and Coordinate Flipped states
    const activeViewer = webrtc.active ? webrtc.myColor : turn;
    const isPerspectiveFlipped = webrtc.active ? (webrtc.myColor === 'b') : flipped;
    
    const DR = dr => isPerspectiveFlipped ? 7 - dr : dr;
    const DC = dc => isPerspectiveFlipped ? 7 - dc : dc;

    // Get Fog of War visibility map
    const hasFog = window.variants.isFogOfWarActive && !window.variants.isDraftActive;
    const visibleSquares = hasFog ? window.variants.getVisibleSquares(activeViewer, board) : null;

    // Highlights validation on draft mode rows
    const isDrafting = window.variants.isDraftActive;
    const activeDraftColor = webrtc.active ? webrtc.myColor : this.draftColor;

    for (let dr = 0; dr < 8; dr++) {
      for (let dc = 0; dc < 8; dc++) {
        const r = DR(dr), c = DC(dc);
        const light = (r + c) % 2 === 0;
        const sq = document.createElement('div');
        sq.className = 'sq ' + (light ? 'light' : 'dark');
        sq.dataset.r = r;
        sq.dataset.c = c;

        // Is this square covered in Fog of War?
        const isFogged = hasFog && !visibleSquares.has(`${r},${c}`);
        if (isFogged) {
          sq.classList.add('fog');
        }

        // Apply draft highlighting
        if (isDrafting && !window.variants.draftLocked[activeDraftColor]) {
          const isMyDraftRow = activeDraftColor === 'w' ? (r >= 4 && r <= 7) : (r >= 0 && r <= 3);
          if (isMyDraftRow) {
            sq.classList.add('draft-valid');
          }
        }

        if (!isFogged) {
          if (sel?.r === r && sel?.c === c) sq.classList.add('sel');
          if (lastMv) {
            if (lastMv.from.r === r && lastMv.from.c === c) sq.classList.add('lf');
            if (lastMv.to.r === r && lastMv.to.c === c) sq.classList.add('lt');
          }
          if (r === ckr && c === ckc) sq.classList.add('chk');
          if (sel) {
            const mv = legal.find(m => m.r === r && m.c === c);
            if (mv) sq.classList.add(board[r][c] || mv.enp ? 'chint' : 'mhint');
          }
        }

          const piece = board[r][c];
          if (piece && !isFogged) {
            // Hide opponent's pieces during draft phase for secret drafting
            if (isDrafting && piece.color !== activeDraftColor) {
              el.appendChild(sq);
              continue;
            }
  
            const pe = document.createElement('div');
            pe.className = 'piece';
            const shouldFlip = opFlip && ((!isPerspectiveFlipped && piece.color === 'b') || (isPerspectiveFlipped && piece.color === 'w'));
            if (shouldFlip) pe.classList.add('flip-piece');
            
            const isMyTurnOnline = webrtc.active ? (webrtc.myColor === turn) : true;
            if (piece.color === turn && !over && isMyTurnOnline && !isDrafting) {
              pe.classList.add('mine');
            }
            // Allow draft edits on user pieces
            if (isDrafting && piece.color === activeDraftColor && !window.variants.draftLocked[activeDraftColor]) {
              pe.classList.add('mine');
            }

          // Build SVG representation (aggregates compound icons for Append mode)
          const pTypes = piece.types || [piece.type];
          if (pTypes.length > 1) {
            // Render composite compound layout
            pe.innerHTML = this.generateCompositeSVG(piece.color, pTypes);
          } else {
            pe.innerHTML = SVG[piece.color + piece.type];
          }
          sq.appendChild(pe);
        }
        el.appendChild(sq);
      }
    }
    this.renderCoords(isPerspectiveFlipped);
  },

  generateCompositeSVG(color, types) {
    // Renders primary piece slightly scaled with secondary piece badge
    const p1 = SVG[color + types[0]];
    const p2 = SVG[color + types[1]];
    return `
      <div style="position:relative;width:100%;height:100%">
        <div style="width:85%;height:85%;position:absolute;top:0;left:0">${p1}</div>
        <div style="width:50%;height:50%;position:absolute;bottom:-2px;right:-2px;background:var(--panel2);border:1px solid var(--gold);border-radius:4px;padding:1px">${p2}</div>
      </div>
    `;
  },

  renderCoords(isPerspectiveFlipped) {
    const DR = dr => isPerspectiveFlipped ? 7 - dr : dr;
    const DC = dc => isPerspectiveFlipped ? 7 - dc : dc;
    
    const rc = document.getElementById('rankCol'); rc.innerHTML = '';
    const fr = document.getElementById('fileRow'); fr.innerHTML = '';
    for (let dr = 0; dr < 8; dr++) {
      const r = DR(dr);
      const d = document.createElement('div');
      d.className = 'lbl r';
      d.textContent = 8 - r;
      rc.appendChild(d);
    }
    for (let dc = 0; dc < 8; dc++) {
      const c = DC(dc);
      const d = document.createElement('div');
      d.className = 'lbl f';
      d.textContent = FILES[c];
      fr.appendChild(d);
    }
  },

  renderBars() {
    // Hide active players dots on draft
    const isDrafting = window.variants.isDraftActive;
    document.getElementById('barW').classList.toggle('active', turn === 'w' && !over && !isDrafting);
    document.getElementById('barB').classList.toggle('active', turn === 'b' && !over && !isDrafting);

    const wc = mhist.filter(m => m.cap && m.turn === 'w').map(m => m.cap);
    const bc = mhist.filter(m => m.cap && m.turn === 'b').map(m => m.cap);

    const wm = wc.reduce((s, p) => s + (VALS[p.type] || 0), 0);
    const bm = bc.reduce((s, p) => s + (VALS[p.type] || 0), 0);

    const wCounts = { P: 0, N: 0, B: 0, R: 0, Q: 0 };
    const bCounts = { P: 0, N: 0, B: 0, R: 0, Q: 0 };
    wc.forEach(p => wCounts[p.type]++);
    bc.forEach(p => bCounts[p.type]++);

    const types = ['P', 'N', 'B', 'R', 'Q'];
    let netW = [], netB = [];

    types.forEach(t => {
      const diff = wCounts[t] - bCounts[t];
      if (diff > 0) {
        for (let i = 0; i < diff; i++) netW.push({ color: 'b', type: t });
      } else if (diff < 0) {
        for (let i = 0; i < Math.abs(diff); i++) netB.push({ color: 'w', type: t });
      }
    });

    document.getElementById('capW').innerHTML = netW.map(p => `<span>${SVG[p.color + p.type]}</span>`).join('');
    document.getElementById('scoreW').textContent = wm > bm ? '+' + (wm - bm) : '';

    document.getElementById('capB').innerHTML = netB.map(p => `<span>${SVG[p.color + p.type]}</span>`).join('');
    document.getElementById('scoreB').textContent = bm > wm ? '+' + (bm - wm) : '';
  },

  renderHist() {
    const body = document.getElementById('histBody'); body.innerHTML = '';
    const activeIdx = viewIdx - 1;
    for (let i = 0; i < mhist.length; i += 2) {
      const wm = mhist[i], bm = mhist[i + 1];
      const row = document.createElement('div'); row.className = 'mrow';
      const num = document.createElement('div'); num.className = 'mnum'; num.textContent = (i / 2 + 1) + '.';

      const wc = document.createElement('div'); wc.className = 'mcell'; wc.textContent = wm?.san || '';
      wc.onclick = () => jumpTo(i + 1);
      if (i === activeIdx) wc.classList.add('cur');

      const bc2 = document.createElement('div'); bc2.className = 'mcell'; bc2.textContent = bm?.san || '';
      if (bm) {
        bc2.onclick = () => jumpTo(i + 2);
        if (i + 1 === activeIdx) bc2.classList.add('cur');
      }

      row.append(num, wc, bc2); body.appendChild(row);
    }
    if (viewIdx === mhist.length) {
      body.scrollTop = body.scrollHeight;
    } else {
      const activeEl = body.querySelector('.mcell.cur');
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  },

  renderStatus() {
    const el = document.getElementById('statusTxt');
    if (!el) return;
    if (over) return; // handled by result banner

    if (this.gameState === 'setup') {
      el.textContent = "Game Setup Phase";
      return;
    }

    if (window.pendingPowerSelection) {
      el.textContent = "Waiting for opponent to select powers...";
      return;
    }

    // Draft phase status text
    if (window.variants.isDraftActive) {
      const activeColor = webrtc.active ? webrtc.myColor : this.draftColor;
      const points = window.variants.draftPointsLeft[activeColor];
      const lockedSelf = window.variants.draftLocked[activeColor];
      
      if (lockedSelf) {
        el.textContent = "Locked in. Waiting for opponent...";
      } else {
        el.textContent = `Drafting: ${points} pts left`;
      }
      return;
    }

    // Normal game play status
    const isFog = window.variants && window.variants.isFogOfWarActive;
    let txt = (turn === 'w' ? 'White' : 'Black') + ((!isFog && inChk(turn, board)) ? ' is in check!' : ' to move');

    // Dice Chess allowed pieces info
    if (window.variants.isDiceChessActive && window.variants.allowedDiceTypes.length > 0) {
      const icons = window.variants.allowedDiceTypes.map(t => {
        return `<span class="dice-piece-icon">${SVG[turn + t]}</span>`;
      }).join('');
      txt += `<div class="dice-info">🎲 Move: ${icons}</div>`;
    }

    el.innerHTML = txt;
  },

  renderDraftUI() {
    const container = document.getElementById('draftUI');
    if (!window.variants.isDraftActive || this.gameState === 'setup') {
      container.style.display = 'none';
      return;
    }
    container.style.display = 'block';

    const activeColor = webrtc.active ? webrtc.myColor : this.draftColor;
    const lockedSelf = window.variants.draftLocked[activeColor];
    const points = window.variants.draftPointsLeft[activeColor];

    let html = `<div class="draft-pts">Draft Points Left: <strong>${points}</strong></div>`;
    
    if (!lockedSelf) {
      const types = ['P', 'N', 'B', 'R', 'Q', 'K'];
      html += `<div class="draft-bank">`;
      types.forEach(t => {
        const cost = window.variants.getPieceCost(t);
        const label = t === 'K' ? 'Free' : `(${cost})`;
        const activeClass = window.variants.draftActivePieceType === t ? 'active' : '';
        html += `
          <button class="draft-piece-btn ${activeClass}" onclick="window.app.selectDraftPiece('${t}')">
            ${SVG[activeColor + t]}
            <span>${t} ${label}</span>
          </button>
        `;
      });
      html += `</div>`;
      html += `<button class="btn primary" style="width:100%;margin-top:6px" onclick="window.app.lockDraftSelf()">Lock Draft</button>`;
    } else {
      html += `<div class="draft-pts" style="color:var(--dim)">Draft setup submitted successfully.</div>`;
    }

    container.innerHTML = html;
  },

  selectDraftPiece(type) {
    window.variants.draftActivePieceType = type;
    this.renderAll();
  },

  lockDraftSelf() {
    const activeColor = webrtc.active ? webrtc.myColor : this.draftColor;
    if (window.variants.lockDraft(activeColor)) {
      if (webrtc.active) {
        // Send our locked draft board pieces
        const myPieces = [];
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            if (board[r][c] && board[r][c].color === activeColor) {
              myPieces.push({ r, c, type: board[r][c].type, types: board[r][c].types });
            }
          }
        }
        webrtc.sendDraftLock(activeColor, myPieces);
      } else {
        // Local mode: automatically switch to the other color if it's not locked
        if (activeColor === 'w' && !window.variants.draftLocked.b) {
          this.draftColor = 'b';
        } else if (activeColor === 'b' && !window.variants.draftLocked.w) {
          this.draftColor = 'w';
        }
      }
      this.checkDraftCompletion();
      this.renderAll();
    }
  },

  checkDraftCompletion() {
    if (window.variants.draftLocked.w && window.variants.draftLocked.b) {
      // Both locked! Start standard match
      window.variants.draftEnabled = false;
      
      // Roll dice for first turn if Dice Chess
      if (window.variants.diceChessEnabled) {
        window.variants.rollDice('w');
      }
      
      // Sync complete board to other side if host
      if (webrtc.active && webrtc.isHost) {
        const allPieces = [];
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            if (board[r][c]) {
              allPieces.push({ r, c, type: board[r][c].type, color: board[r][c].color, types: board[r][c].types });
            }
          }
        }
        webrtc.sendData({
          type: 'draft-complete-sync',
          board: allPieces
        });
      }
      
      alert("Draft completed! The battle begins.");
      // Reset live state history baseline
      bhist = [cloneS()];
      viewIdx = 0;
      liveState = null;
    }
  },

  // ─── MOVE EXECUTION ────────────────────────────────────────────────────────
  execMove(fr, fc, tr, tc, flags, promo = null) {
    this.execMoveDirect(fr, fc, tr, tc, flags, promo);

    // Roll dice for next turn if Dice Chess
    if (window.variants.diceChessEnabled) {
      window.variants.rollDice(turn);
    }

    // Sync online move if multi
    if (webrtc.active && turn !== webrtc.myColor) {
      webrtc.sendMove(fr, fc, tr, tc, flags, promo);
    }

    this.renderAll();
  },

  execMoveDirect(fr, fc, tr, tc, flags, promo = null) {
    const bb = cloneB(board);
    bhist.push(cloneS());
    const piece = board[fr][fc];
    const cap = flags.enp ? { color: turn === 'w' ? 'b' : 'w', type: 'P' } : board[tr][tc];

    // Snapshot pre-move ep/castling for correct SAN disambiguation
    const prevEp = ep ? { ...ep } : null;
    const prevCastling = { ...castling };

    board = applyMv(board, { r: fr, c: fc }, { r: tr, c: tc }, flags, promo);
    
    if (piece.type === 'K') {
      if (turn === 'w') { castling.wK = false; castling.wQ = false; }
      else { castling.bK = false; castling.bQ = false; }
    }
    if (piece.type === 'R') {
      if (fr === 7 && fc === 7) castling.wK = false;
      if (fr === 7 && fc === 0) castling.wQ = false;
      if (fr === 0 && fc === 7) castling.bK = false;
      if (fr === 0 && fc === 0) castling.bQ = false;
    }
    if (tr === 7 && tc === 7) castling.wK = false;
    if (tr === 7 && tc === 0) castling.wQ = false;
    if (tr === 0 && tc === 7) castling.bK = false;
    if (tr === 0 && tc === 0) castling.bQ = false;

    ep = flags.dp ? { r: (fr + tr) / 2, c: fc } : null;
    if (piece.type === 'P' || cap) hmc = 0; else hmc++;
    
    const prev = turn;
    turn = turn === 'w' ? 'b' : 'w';
    if (prev === 'b') fmn++;

    const nxt = allLegal(turn, board, ep, castling);
    const chk = (window.variants && window.variants.isFogOfWarActive) ? false : inChk(turn, board);
    const isMate = nxt.length === 0 && chk, isStale = nxt.length === 0 && !chk;

    const currFen = getFen(board, turn, castling, ep);
    const counts = getPosCounts();
    const isRep = counts[currFen] >= 3;
    const isInsuff = checkInsufficient(board);

    const san = toSAN({ r: fr, c: fc }, { r: tr, c: tc }, piece, cap, flags, bb, isMate, chk, promo, prevEp, prevCastling);
    lastMv = { from: { r: fr, c: fc }, to: { r: tr, c: tc } };
    mhist.push({ san, turn: prev, cap });
    
    viewIdx = mhist.length;
    liveState = null;
    sel = null; legal = [];

    // Trigger local sounds
    if (isMate) this.playSound('end');
    else if (chk) this.playSound('check');
    else if (cap) this.playSound('capture');
    else this.playSound('move');

    // Auto rotate perspective locally if set in Pass 'n' Play
    if (!webrtc.active && this.passPlayMode === 'rotate') {
      flipped = (turn === 'b');
    }

    const doEnd = (title, sub) => {
      over = true;
      setTimeout(() => {
        document.getElementById('resultTitle').textContent = title;
        document.getElementById('resultSub').textContent = sub;
        document.getElementById('resultBanner').classList.add('show');
        if (!isMate && !(cap && cap.type === 'K')) this.playSound('end');
      }, 300);
    };

    if (cap && cap.type === 'K') {
      const winner = cap.color === 'w' ? 'Black' : 'White';
      doEnd(`${winner} Wins!`, 'King Captured');
      return;
    }

    if (isMate || isStale || hmc >= 100 || isRep || isInsuff) {
      if (isMate) doEnd((prev === 'w' ? 'White' : 'Black') + ' Wins!', 'by checkmate');
      else if (isStale) doEnd('Draw', 'Stalemate');
      else if (hmc >= 100) doEnd('Draw', '50-move rule');
      else if (isRep) doEnd('Draw', 'Threefold repetition');
      else if (isInsuff) doEnd('Draw', 'Insufficient material');
      return;
    }

    const movedPiece = board[tr][tc];
    if (window.variants.isIdentityTheftActive && window.variants.identityTheftMode === 'append' && movedPiece && movedPiece.types && movedPiece.types.length > 2) {
      window.pendingPowerSelection = { r: tr, c: tc, types: [...movedPiece.types], selected: [] };
      const isMyPiece = webrtc.active ? (webrtc.myColor === prev) : true;
      if (isMyPiece) {
        this.showPowerSelect(tr, tc, movedPiece.color, movedPiece.types);
      }
    }
  },

  showPowerSelect(r, c, color, types) {
    const container = document.getElementById('powerSelectContainer');
    const confirmBtn = document.getElementById('confirmPowerSelectBtn');
    container.innerHTML = '';
    window.pendingPowerSelection.selected = [];
    confirmBtn.disabled = true;

    types.forEach(t => {
      const btn = document.createElement('div');
      btn.className = 'pbtn';
      btn.style.width = '48px'; btn.style.height = '48px';
      btn.innerHTML = SVG[color + t];
      btn.dataset.type = t;
      btn.addEventListener('click', () => {
        const sel = window.pendingPowerSelection.selected;
        if (sel.includes(t)) {
          sel.splice(sel.indexOf(t), 1);
          btn.style.borderColor = 'var(--border)';
        } else if (sel.length < 2) {
          sel.push(t);
          btn.style.borderColor = 'var(--gold)';
        }
        confirmBtn.disabled = sel.length !== 2;
      });
      container.appendChild(btn);
    });

    confirmBtn.onclick = () => {
      const sel = window.pendingPowerSelection.selected;
      document.getElementById('powerSelectOverlay').classList.remove('show');
      
      // Update locally
      const p = board[r][c];
      p.types = [...sel];
      p.types.sort((a, b) => (VALS[b] || 0) - (VALS[a] || 0));
      p.type = p.types[0];
      
      window.pendingPowerSelection = null;
      this.renderAll();

      if (webrtc.active) {
        webrtc.sendData({ type: 'trim-powers', r, c, types: p.types });
      }
    };

    document.getElementById('powerSelectOverlay').classList.add('show');
  },

  // ─── USER INTERACTION ──────────────────────────────────────────────────────
  bindEvents() {
    // Board pointer interactions
    const boardEl = document.getElementById('boardEl');
    boardEl.addEventListener('pointerdown', this.onPointerDown.bind(this));

    // Keyboard Arrow navigation & Escape bindings
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && sel && !over) {
        clearHints();
        this.renderAll();
      }
      if (mhist.length > 0) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          if (viewIdx > 0) jumpTo(viewIdx - 1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          if (viewIdx < mhist.length) jumpTo(viewIdx + 1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          jumpTo(0);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          jumpTo(mhist.length);
        }
      }
    });

    // Sidebar selectors setup
    const passPlaySeg = document.getElementById('passPlaySeg');
    if (passPlaySeg) {
      passPlaySeg.querySelectorAll('.segmented-btn').forEach(btn => {
        btn.addEventListener('click', e => {
          if (webrtc.active) return; // Disabled in online mode
          const wasActive = e.target.classList.contains('active');
          
          passPlaySeg.querySelectorAll('.segmented-btn').forEach(b => b.classList.remove('active'));
          e.target.classList.add('active');
          this.passPlayMode = e.target.dataset.val;
          opFlip = (this.passPlayMode === 'bothSides');
          
          if (this.passPlayMode === 'static') {
            if (wasActive) {
              flipped = !flipped;
            } else {
              flipped = false;
            }
          } else if (this.passPlayMode === 'rotate') {
            flipped = (turn === 'b');
          } else {
            flipped = false;
          }
          this.renderAll();
        });
      });
    }

    // Offline / Online Mode toggle
    const playModeSeg = document.getElementById('playModeSeg');
    if (playModeSeg) {
      playModeSeg.querySelectorAll('.segmented-btn').forEach(btn => {
        btn.addEventListener('click', e => {
          playModeSeg.querySelectorAll('.segmented-btn').forEach(b => b.classList.remove('active'));
          e.target.classList.add('active');
          const connPanel = document.getElementById('connPanel');
          if (e.target.dataset.val === 'online') {
            connPanel.style.display = 'block';
          } else {
            connPanel.style.display = 'none';
            if (webrtc.active && webrtc.peer) {
              try { webrtc.peer.destroy(); } catch(err) {}
              webrtc.active = false;
              newGame();
            }
          }
        });
      });
    }

    // Variants toggles have no immediate side-effects.
    // They are securely read and locked in when startGame() is called.
  },

  onPointerDown(e) {
    if (over || ptrId !== null || window.pendingPowerSelection || this.gameState === 'setup') return;
    
    // Lock controls online when it is opponent's turn
    if (webrtc.active && turn !== webrtc.myColor) return;

    // Snaps back to live if viewing history
    if (viewIdx !== mhist.length) {
      jumpTo(mhist.length);
      return;
    }

    const sq = sqFromXY(e.clientX, e.clientY);
    if (!sq) return;
    const { r, c } = sq;

    // Handle Draft placement click interactions
    if (window.variants.isDraftActive) {
      const activeColor = webrtc.active ? webrtc.myColor : this.draftColor;
      if (!window.variants.draftLocked[activeColor]) {
        window.variants.handleDraftPlace(r, c, activeColor);
        this.renderAll();
      }
      return;
    }

    const piece = board[r][c];
    if (!piece || piece.color !== turn) {
      this.clickSq(r, c);
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    this.initAudio();

    ptrId = e.pointerId;
    dFrom = { r, c };
    dDragging = false;
    dStartX = e.clientX;
    dStartY = e.clientY;
    
    // Call clickSq first, which may re-render the board and update hints
    this.clickSq(r, c);

    // Now grab the fresh DOM element
    const sqEl = boardEl.querySelector(`.sq[data-r="${r}"][data-c="${c}"]`);
    dDragEl = sqEl ? sqEl.querySelector('.piece') : null;

    if (dDragEl) {
      dDragEl.setPointerCapture(ptrId);
      dDragEl.classList.add('dragging-active');
    }

    const onPointerMove = (ev) => {
      if (ptrId === null || ev.pointerId !== ptrId || !dDragEl) return;
      const dx = ev.clientX - dStartX;
      const dy = ev.clientY - dStartY;
      if (!dDragging && Math.hypot(dx, dy) > 6) {
        dDragging = true;
      }
      if (dDragging) {
        dDragEl.style.transform = `translate(${dx}px, ${dy}px)`;
        hlDropXY(ev.clientX, ev.clientY);
      }
    };

    const onPointerUp = (ev) => {
      if (ptrId === null || ev.pointerId !== ptrId) return;
      
      boardEl.removeEventListener('pointermove', onPointerMove);
      boardEl.removeEventListener('pointerup', onPointerUp);
      document.querySelectorAll('.sq.dov').forEach(el2 => el2.classList.remove('dov'));

      if (dDragEl) {
        dDragEl.releasePointerCapture(ptrId);
        dDragEl.classList.remove('dragging-active');
        dDragEl.style.transform = '';
      }

      const endSq = sqFromXY(ev.clientX, ev.clientY);
      const wasDragged = dDragging;

      ptrId = null;
      dDragEl = null;
      dDragging = false;

      if (wasDragged && endSq && dFrom && (endSq.r !== dFrom.r || endSq.c !== dFrom.c)) {
        const mv = legal.find(m => m.r === endSq.r && m.c === endSq.c);
        if (mv) {
          const mp = board[dFrom.r][dFrom.c];
          if (this.checkPromo(mp, endSq.r, endSq.c)) {
            showPromo(mp.color, p => this.execMove(dFrom.r, dFrom.c, endSq.r, endSq.c, mv, p));
            return;
          }
          clearHints();
          this.execMove(dFrom.r, dFrom.c, endSq.r, endSq.c, mv);
          return;
        }
      }
      this.renderAll();
    };

    boardEl.addEventListener('pointermove', onPointerMove);
    boardEl.addEventListener('pointerup', onPointerUp);
  },

  clickSq(r, c) {
    if (over || window.pendingPowerSelection || this.gameState === 'setup') return;
    const piece = board[r][c];
    if (sel) {
      const { r: sr, c: sc } = sel;
      if (sr === r && sc === c) {
        clearHints();
        this.renderAll();
        return;
      }
      const mv = legal.find(m => m.r === r && m.c === c);
      if (mv) {
        const mp = board[sr][sc];
        if (this.checkPromo(mp, r, c)) {
          showPromo(mp.color, p => this.execMove(sr, sc, r, c, mv, p));
          return;
        }
        clearHints();
        this.execMove(sr, sc, r, c, mv);
        return;
      }
      if (piece && piece.color === turn) {
        clearHints();
        this.showHints(r, c);
        this.renderAll();
        return;
      }
      clearHints();
      this.renderAll();
      return;
    }
    if (piece && piece.color === turn) {
      this.showHints(r, c);
      this.renderAll();
    }
  },

  checkPromo(mp, r, c) {
    const promoRank = mp.color === 'w' ? 0 : 7;
    if (mp.type === 'P' && r === promoRank) return true;
    
    // Identity Theft Steal Mode handling:
    // If a non-pawn piece captures a Pawn in 'steal' mode on its promotion rank, it immediately promotes.
    if (window.variants.isIdentityTheftActive && window.variants.identityTheftMode === 'steal') {
      const target = board[r][c];
      if (target && target.type === 'P' && r === promoRank) {
        return true;
      }
    }
    return false;
  },

  showHints(r, c) {
    sel = { r, c };
    legal = legalMs(r, c, board, ep, castling);
  },

  // ─── SIGNALING & MULTIPLAYER SETUP ─────────────────────────────────────────
  setupMultiplayer() {
    const hostJoinSeg = document.getElementById('hostJoinSeg');
    const joinPanel = document.getElementById('joinPanelSection');
    const hostPanel = document.getElementById('hostPanelSection');
    
    if (hostJoinSeg) {
      hostJoinSeg.querySelectorAll('.segmented-btn').forEach(btn => {
        btn.addEventListener('click', e => {
          hostJoinSeg.querySelectorAll('.segmented-btn').forEach(b => b.classList.remove('active'));
          e.target.classList.add('active');
          if (e.target.dataset.val === 'host') {
            joinPanel.style.display = 'none';
            hostPanel.style.display = 'block';
          } else {
            hostPanel.style.display = 'none';
            joinPanel.style.display = 'block';
          }
        });
      });
    }

    const hostWhiteBtn = document.getElementById('hostWhiteBtn');
    const hostBlackBtn = document.getElementById('hostBlackBtn');
    const hostCodeDisplay = document.getElementById('hostCodeDisplay');
    const hostCodeValue = document.getElementById('hostCodeValue');
    const copyCodeBtn = document.getElementById('copyCodeBtn');

    const startHost = (color) => {
      hostWhiteBtn.disabled = true;
      hostBlackBtn.disabled = true;
      
      webrtc.init(
        color,
        (id) => {
          hostCodeValue.textContent = id;
          hostCodeDisplay.style.display = 'block';
          app.renderAll(); // unlock fog toggle now that we're a host
        },
        (c) => {
          alert("Opponent connected! You are playing as " + (c === 'w' ? "White" : "Black") + ".");
          newGame();
        },
        (data) => {
          this.handleMultiplayerMessage(data);
        },
        (err) => {
          alert("Multiplayer error: " + err.message);
          hostWhiteBtn.disabled = false;
          hostBlackBtn.disabled = false;
        }
      );
    };

    if (hostWhiteBtn) hostWhiteBtn.addEventListener('click', () => startHost('w'));
    if (hostBlackBtn) hostBlackBtn.addEventListener('click', () => startHost('b'));
    
    if (copyCodeBtn) {
      copyCodeBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(hostCodeValue.textContent);
        copyCodeBtn.textContent = "Copied!";
        setTimeout(() => copyCodeBtn.textContent = "Copy Code", 2000);
      });
    }

    const joinBtn = document.getElementById('joinGameBtn');
    const connInput = document.getElementById('connIdInput');

    if (joinBtn) {
      joinBtn.addEventListener('click', () => {
        const id = connInput.value.trim().toUpperCase();
        if (!id) {
          alert("Please enter the Host Code first!");
          return;
        }
        joinBtn.disabled = true;

        webrtc.connectToHost(
          id,
          (c) => {
            // My color will be set by init-settings
            alert("Connected to Host! Syncing game rules...");
          },
          (data) => {
            this.handleMultiplayerMessage(data);
          },
          (err) => {
            alert("Failed to connect: " + err.message);
            joinBtn.disabled = false;
          }
        );
      });
    }
  },

  handleMultiplayerMessage(data) {
    if (data.type === 'init-settings') {
      webrtc.myColor = data.hostColor === 'w' ? 'b' : 'w';
      // Sync host rules with joiner
      window.variants.diceChessEnabled = data.variants.diceChessEnabled;
      window.variants.fogOfWarEnabled = data.variants.fogOfWarEnabled;
      window.variants.draftEnabled = data.variants.draftEnabled;
      window.variants.identityTheftEnabled = data.variants.identityTheftEnabled;
      window.variants.identityTheftMode = data.variants.identityTheftMode;

      // Update checkboxes in UI
      document.getElementById('diceChessToggle').checked = data.variants.diceChessEnabled;
      document.getElementById('fogOfWarToggle').checked = data.variants.fogOfWarEnabled;
      document.getElementById('draftModeToggle').checked = data.variants.draftEnabled;
      document.getElementById('identityTheftToggle').checked = data.variants.identityTheftEnabled;
      document.getElementById('identityTheftMode').value = data.variants.identityTheftMode;
      
      if (window.variants.draftEnabled) {
        newGame();
      }
      this.renderAll();
    } else if (data.type === 'move') {
      const { fr, fc, tr, tc, flags, promo } = data.move;
      this.execMoveDirect(fr, fc, tr, tc, flags, promo);
      if (window.variants.diceChessEnabled) {
        window.variants.rollDice(turn);
      }
      this.renderAll();
    } else if (data.type === 'draft-lock') {
      window.variants.draftLocked[data.color] = true;
      if (data.board && Array.isArray(data.board)) {
        // Opponent sent finalized drafted pieces
        data.board.forEach(p => {
          board[p.r][p.c] = { type: p.type, color: data.color, types: p.types };
        });
      }
      this.checkDraftCompletion();
      this.renderAll();
    } else if (data.type === 'draft-complete-sync') {
      // Host sent final authoritative board state
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          board[r][c] = null;
        }
      }
      data.board.forEach(p => {
        board[p.r][p.c] = { type: p.type, color: p.color, types: p.types };
      });
      this.renderAll();
    } else if (data.type === 'trim-powers') {
      const p = board[data.r][data.c];
      if (p) {
        p.types = data.types;
        p.type = data.types[0];
      }
      window.pendingPowerSelection = null;
      this.renderAll();
    } else if (data.type === 'undo') {
      this.localUndo();
    } else if (data.type === 'reset') {
      this.localReset();
    } else if (data.type === 'start-game') {
      this.gameState = 'playing';
      
      if (data.variants) {
        window.variants.diceChessEnabled = data.variants.diceChessEnabled;
        window.variants.fogOfWarEnabled = data.variants.fogOfWarEnabled;
        window.variants.draftEnabled = data.variants.draftEnabled;
        window.variants.identityTheftEnabled = data.variants.identityTheftEnabled;
        window.variants.identityTheftMode = data.variants.identityTheftMode;
        
        // Reflect final locked settings in the Joiner's UI
        const dc = document.getElementById('diceChessToggle'); if(dc) dc.checked = data.variants.diceChessEnabled;
        const fw = document.getElementById('fogOfWarToggle'); if(fw) fw.checked = data.variants.fogOfWarEnabled;
        const dm = document.getElementById('draftModeToggle'); if(dm) dm.checked = data.variants.draftEnabled;
        const it = document.getElementById('identityTheftToggle'); if(it) it.checked = data.variants.identityTheftEnabled;
        const im = document.getElementById('identityTheftMode'); if(im) im.value = data.variants.identityTheftMode;
      }
      
      window.variants.init();
      this.renderAll();
    } else if (data.type === 'resign') {
      const isWhite = webrtc.active ? (webrtc.myColor !== 'w') : (turn !== 'w');
      const title = (isWhite ? 'White' : 'Black') + ' Resigned';
      over = true;
      document.getElementById('resultTitle').textContent = title;
      document.getElementById('resultSub').textContent = 'You win!';
      document.getElementById('resultBanner').classList.add('show');
      this.playSound('end');
      this.renderAll();
    }
  },

  localUndo() {
    if (!bhist.length) return;
    restoreS(bhist.pop()); mhist.pop();
    clearHints(); over = false;
    viewIdx = mhist.length; liveState = null;
    this.hideResultBanner();
    this.renderAll();
  },

  localReset() {
    initBoard(INIT_FEN); turn = 'w'; castling = { wK: true, wQ: true, bK: true, bQ: true }; ep = null; hmc = 0; fmn = 1;
    sel = null; legal = []; mhist = []; bhist = []; lastMv = null; over = false;
    dFrom = null; dDragEl = null; dDragging = false;
    viewIdx = 0; liveState = null;
    this.gameState = 'setup';
    
    // Sync internal variant states from the UI checkboxes, since previous games may have altered them (like completing a draft)
    window.variants.diceChessEnabled = document.getElementById('diceChessToggle')?.checked || false;
    window.variants.fogOfWarEnabled = document.getElementById('fogOfWarToggle')?.checked || false;
    window.variants.draftEnabled = document.getElementById('draftModeToggle')?.checked || false;
    window.variants.identityTheftEnabled = document.getElementById('identityTheftToggle')?.checked || false;
    window.variants.identityTheftMode = document.getElementById('identityTheftMode')?.value || 'steal';
    
    // We only init variants on reset to reset their internal state, but we don't apply the board wipe until startGame
    window.variants.draftLocked = { w: false, b: false };
    window.variants.draftPointsLeft = { w: 39, b: 39 };
    window.variants.draftActivePieceType = null;
    
    this.hideResultBanner();
    this.renderAll();
  },

  startGame() {
    if (webrtc.active && !webrtc.isHost) return; // Only host starts
    
    // Lock in variants strictly at game start
    window.variants.diceChessEnabled = document.getElementById('diceChessToggle')?.checked || false;
    window.variants.fogOfWarEnabled = document.getElementById('fogOfWarToggle')?.checked || false;
    window.variants.draftEnabled = document.getElementById('draftModeToggle')?.checked || false;
    window.variants.identityTheftEnabled = document.getElementById('identityTheftToggle')?.checked || false;
    window.variants.identityTheftMode = document.getElementById('identityTheftMode')?.value || 'steal';

    this.gameState = 'playing';
    
    window.variants.init();
    
    // Initial dice roll on start if applicable
    if (window.variants.diceChessEnabled && !window.variants.draftEnabled) {
      window.variants.rollDice('w');
    }

    if (webrtc.active) {
      webrtc.sendData({ 
        type: 'start-game',
        variants: {
          diceChessEnabled: window.variants.diceChessEnabled,
          fogOfWarEnabled: window.variants.fogOfWarEnabled,
          draftEnabled: window.variants.draftEnabled,
          identityTheftEnabled: window.variants.identityTheftEnabled,
          identityTheftMode: window.variants.identityTheftMode
        }
      });
    }
    this.renderAll();
  },

  resignGame() {
    if (this.gameState !== 'playing' || over) return;
    if (confirm("Are you sure you want to resign?")) {
      const isWhite = webrtc.active ? (webrtc.myColor === 'w') : (turn === 'w');
      const title = (isWhite ? 'White' : 'Black') + ' Resigned';
      
      over = true;
      document.getElementById('resultTitle').textContent = title;
      document.getElementById('resultSub').textContent = 'Opponent wins!';
      document.getElementById('resultBanner').classList.add('show');
      this.playSound('end');
      
      if (webrtc.active) {
        webrtc.sendData({ type: 'resign' });
      }
      this.renderAll();
    }
  }
};

// ─── IMPORT / EXPORT TRIGGERS (called from index.html) ───────────────────────
function triggerImport() {
  const val = document.getElementById('fenPgnInput').value.trim();
  if (!val) { alert("Please paste a FEN or PGN first!"); return; }
  if (isValidFen(val)) {
    importFen(val);
  } else {
    importPgn(val);
  }
}

function triggerExportFen() {
  const fen = exportFen();
  document.getElementById('fenPgnInput').value = fen;
  navigator.clipboard.writeText(fen).catch(() => {});
}

function triggerExportPgn() {
  const pgn = exportPgn();
  document.getElementById('fenPgnInput').value = pgn;
  navigator.clipboard.writeText(pgn).catch(() => {});
}


function clearHints() {
  sel = null; legal = [];
}

function jumpTo(idx) {
  if (idx < 0 || idx > mhist.length) return;
  if (viewIdx === mhist.length) {
    liveState = cloneS();
  }
  viewIdx = idx;
  if (viewIdx === mhist.length) {
    if (liveState) {
      restoreS(liveState);
      liveState = null;
    }
  } else {
    restoreS(bhist[viewIdx]);
  }
  window.app.renderAll();
}

function undoMove() {
  if (webrtc.active) {
    webrtc.sendUndo();
  }
  window.app.localUndo();
}

function newGame() {
  if (webrtc.active) {
    webrtc.sendReset();
  }
  window.app.localReset();
}

let promoCB = null;
function showPromo(color, cb) {
  promoCB = cb;
  const row = document.getElementById('promoRow'); row.innerHTML = '';
  ['Q', 'R', 'B', 'N'].forEach(t => {
    const btn = document.createElement('button'); btn.className = 'pbtn';
    btn.innerHTML = SVG[color + t];
    btn.onclick = () => {
      document.getElementById('promoOv').classList.remove('show');
      promoCB(t);
    };
    row.appendChild(btn);
  });
  document.getElementById('promoOv').classList.add('show');
}

// Unified Pointer detection coordinates helper
let dFrom = null, dDragEl = null, dDragging = false, dStartX = 0, dStartY = 0;
let ptrId = null;

const boardEl = document.getElementById('boardEl');

function sqFromXY(x, y) {
  const rect = boardEl.getBoundingClientRect();
  const col = Math.floor((x - rect.left) / (rect.width / 8));
  const row = Math.floor((y - rect.top) / (rect.height / 8));
  if (col < 0 || col > 7 || row < 0 || row > 7) return null;
  const isPerspectiveFlipped = webrtc.active ? (webrtc.myColor === 'b') : flipped;
  const r = isPerspectiveFlipped ? 7 - row : row;
  const c = isPerspectiveFlipped ? 7 - col : col;
  return { r, c };
}

function hlDropXY(x, y) {
  document.querySelectorAll('.sq.dov').forEach(el => el.classList.remove('dov'));
  const sq = sqFromXY(x, y);
  if (sq && legal.some(m => m.r === sq.r && m.c === sq.c)) {
    const el = boardEl.querySelector(`.sq[data-r="${sq.r}"][data-c="${sq.c}"]`);
    if (el) el.classList.add('dov');
  }
}
