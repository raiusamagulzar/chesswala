// ─── CHESSOLOGY VARIANTS ENGINE ──────────────────────────────────────────────
window.variants = {
  // Dice Chess
  diceChessEnabled: false,
  allowedDiceTypes: [],

  // Fog of War
  fogOfWarEnabled: false,

  // Salary Cap (The Draft)
  draftEnabled: false,
  draftLocked: { w: false, b: false },
  draftPointsLeft: { w: 39, b: 39 },
  draftActivePieceType: null, // 'P', 'N', 'B', 'R', 'Q', 'K'
  draftActiveColor: 'w',      // client side placing color

  // Identity Theft
  identityTheftEnabled: false,
  identityTheftMode: 'steal', // 'steal' or 'append'

  init() {
    this.allowedDiceTypes = [];
    this.draftLocked = { w: false, b: false };
    this.draftPointsLeft = { w: 39, b: 39 };
    this.draftActivePieceType = null;
    
    if (this.draftEnabled) {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          board[r][c] = null;
        }
      }
    }
  },

  get isDiceChessActive() {
    return this.diceChessEnabled && !this.draftEnabled; // Draft phase suspends variants until game start
  },

  get isFogOfWarActive() {
    return this.fogOfWarEnabled;
  },

  get isDraftActive() {
    return this.draftEnabled && (!this.draftLocked.w || !this.draftLocked.b);
  },

  get isIdentityTheftActive() {
    return this.identityTheftEnabled;
  },

  // 1. Dice Chess logic
  rollDice(color) {
    if (!this.diceChessEnabled) return;
    
    let totalPieces = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.color === color) {
          totalPieces++;
        }
      }
    }

    // Find all piece types that actually have legal moves in the current position
    const prevEnabled = this.diceChessEnabled;
    this.diceChessEnabled = false;
    const allMs = allLegal(color, board, ep, castling);
    this.diceChessEnabled = prevEnabled;

    const movableTypes = new Set();
    allMs.forEach(m => {
      const p = board[m.from.r][m.from.c];
      if (p) {
        p.types.forEach(t => movableTypes.add(t));
      }
    });

    const movableArr = Array.from(movableTypes);

    if (totalPieces <= 2 || movableArr.length <= 2) {
      this.allowedDiceTypes = movableArr;
      return;
    }

    // Pick 2 random movable types
    const shuffled = movableArr.sort(() => 0.5 - Math.random());
    this.allowedDiceTypes = [shuffled[0], shuffled[1]];
  },

  isDicePieceAllowed(piece) {
    if (!this.isDiceChessActive) return true;
    if (this.allowedDiceTypes.length === 0) return true;
    // Check if the piece contains any allowed type in its types array
    const pTypes = piece.types || [piece.type];
    return pTypes.some(t => this.allowedDiceTypes.includes(t));
  },

  // 2. Fog of War visibility map calculation
  getVisibleSquares(playerColor, boardState) {
    const visible = new Set();
    const noCast = { wK: false, wQ: false, bK: false, bQ: false };
    
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = boardState[r][c];
        if (p && p.color === playerColor) {
          // Self squares are always visible
          visible.add(`${r},${c}`);
          
          // Generate raw moves (all squares this piece attacks or can occupy)
          const moves = rawMoves(r, c, boardState, ep, castling);
          moves.forEach(m => {
            visible.add(`${m.r},${m.c}`);
          });
        }
      }
    }
    return visible;
  },

  // 3. Salary Cap Draft management
  getPieceCost(type) {
    const costs = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
    return costs[type] !== undefined ? costs[type] : 0;
  },

  handleDraftPlace(r, c, color) {
    // Validate rows
    const isRowValid = color === 'w' ? (r >= 4 && r <= 7) : (r >= 0 && r <= 3);
    if (!isRowValid) return false;

    const existing = board[r][c];
    
    // Refund points if removing
    if (existing) {
      if (existing.color !== color) return false;
      const cost = this.getPieceCost(existing.type);
      this.draftPointsLeft[color] += cost;
      board[r][c] = null;
      if (existing.type === 'K') {
        // King removed
      }
      return true;
    }

    if (!this.draftActivePieceType) return false;
    const cost = this.getPieceCost(this.draftActivePieceType);
    
    if (this.draftPointsLeft[color] < cost) {
      alert("Not enough points!");
      return false;
    }

    // King logic: Only 1 King allowed
    if (this.draftActivePieceType === 'K') {
      // Remove any existing King for this player
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          if (board[row][col]?.type === 'K' && board[row][col]?.color === color) {
            board[row][col] = null;
          }
        }
      }
    }

    // Place the piece
    board[r][c] = {
      color: color,
      type: this.draftActivePieceType,
      types: [this.draftActivePieceType]
    };
    this.draftPointsLeft[color] -= cost;
    return true;
  },

  lockDraft(color) {
    // Check if King is placed
    let hasKing = false;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (board[r][c]?.type === 'K' && board[r][c]?.color === color) {
          hasKing = true;
        }
      }
    }
    if (!hasKing) {
      alert("You must place your King before locking!");
      return false;
    }
    this.draftLocked[color] = true;
    return true;
  },

  // 4. Identity Theft morphs
  handleIdentityTheft(attacker, captured) {
    if (!this.identityTheftEnabled) return;
    if (attacker.type === 'K') return; // Kings retain their royal status and do not steal identities
    
    const capTypes = captured.types || [captured.type];
    
    if (this.identityTheftMode === 'steal') {
      // Overwrite entirely
      attacker.type = captured.type;
      attacker.types = [...capTypes];
    } else if (this.identityTheftMode === 'append') {
      // Additive - merge types (avoiding duplicates and subsumed powers)
      if (!attacker.types) attacker.types = [attacker.type];
      
      const isSubsumed = (t, currentTypes) => {
        if (currentTypes.includes(t)) return true;
        // Queen covers all Bishop, Rook, and Pawn moves (it already moves/captures diagonally and in all directions)
        if (currentTypes.includes('Q') && (t === 'B' || t === 'R' || t === 'P')) return true;
        return false;
      };

      capTypes.forEach(t => {
        if (!isSubsumed(t, attacker.types)) {
          attacker.types.push(t);
        }
      });
      // Sort types by point values so the base type is always the strongest
      attacker.types.sort((a, b) => (VALS[b] || 0) - (VALS[a] || 0));
      attacker.type = attacker.types[0];
    }
  }
};
