// ─── CHESSOLOGY WEBRTC MULTIPLAYER ───────────────────────────────────────────
window.webrtc = {
  peer: null,
  conn: null,
  active: false,
  myColor: 'w', // 'w' or 'b'
  peerId: '',

  init(hostColor, onIdCallback, onConnectCallback, onDataCallback, onErrorCallback) {
    if (this.peer) {
      try { this.peer.destroy(); } catch(e) {}
    }
    this.isHost = true; // set immediately — calling init() always means you're the host

    const tryCreatePeer = () => {
      const shortId = Math.random().toString(36).substring(2, 8).toUpperCase();
      this.peer = new Peer(shortId);
      
      this.peer.on('open', (id) => {
        this.peerId = id;
        if (onIdCallback) onIdCallback(id);
      });

      this.peer.on('connection', (connection) => {
        // Host receives connection
        this.conn = connection;
        this.isHost = true;
        this.myColor = hostColor || 'w';
        this.setupConnectionListeners(onConnectCallback, onDataCallback);
      });

      this.peer.on('error', (err) => {
        if (err.type === 'unavailable-id') {
          console.warn("Peer ID collision detected! Retrying with a new code...");
          try { this.peer.destroy(); } catch(e) {}
          tryCreatePeer();
        } else {
          if (onErrorCallback) onErrorCallback(err);
        }
      });
    };

    tryCreatePeer();
  },

  connectToHost(hostId, onConnectCallback, onDataCallback, onErrorCallback) {
    if (this.peer) {
      try { this.peer.destroy(); } catch(e) {}
      this.peer = null;
    }
    
    // Joiner does not need a short ID since they don't share it. Use a very long ID to guarantee no collisions.
    const longId = Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
    this.peer = new Peer(longId);
    this.isHost = false;
    
    this.peer.on('open', () => {
      this.conn = this.peer.connect(hostId);
      this.setupConnectionListeners(onConnectCallback, onDataCallback);
    });

    this.peer.on('error', (err) => {
      if (onErrorCallback) onErrorCallback(err);
    });
  },

  setupConnectionListeners(onConnectCallback, onDataCallback) {
    this.conn.on('open', () => {
      this.active = true;
      if (onConnectCallback) onConnectCallback(this.myColor);
      
      // If host connected, sync initial settings
      if (this.isHost) {
        this.sendData({
          type: 'init-settings',
          hostColor: this.myColor,
          variants: {
            diceChessEnabled: window.variants.diceChessEnabled,
            fogOfWarEnabled: window.variants.fogOfWarEnabled,
            draftEnabled: window.variants.draftEnabled,
            identityTheftEnabled: window.variants.identityTheftEnabled,
            identityTheftMode: window.variants.identityTheftMode
          }
        });
      }
    });

    this.conn.on('data', (data) => {
      if (onDataCallback) onDataCallback(data);
    });

    this.conn.on('close', () => {
      this.active = false;
      alert("Opponent disconnected.");
      if (window.app && window.app.renderAll) window.app.renderAll();
    });
  },

  sendData(data) {
    if (this.conn && this.active) {
      this.conn.send(data);
    }
  },

  sendMove(fr, fc, tr, tc, flags, promo) {
    this.sendData({
      type: 'move',
      move: { fr, fc, tr, tc, flags, promo }
    });
  },

  sendDraftLock(color, draftBoard = null) {
    // If sending locked board (host sending final synced state)
    this.sendData({
      type: 'draft-lock',
      color: color,
      board: draftBoard
    });
  },

  sendUndo() {
    this.sendData({ type: 'undo' });
  },

  sendReset() {
    this.sendData({ type: 'reset' });
  }
};
