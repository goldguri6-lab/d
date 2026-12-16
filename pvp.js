/* =============================================================================
   pvp.js — Black Flash Arena 글로벌 멀티플레이 (PvP) 코어
   -----------------------------------------------------------------------------
   - 백엔드: Supabase Realtime (무료 플랜) 의 공개 채널
       · Presence  : 글로벌 로비 접속자/대기열/방 목록, 방 안의 참가자 명단
       · Broadcast : 위치·시선·캐릭터/스킨·스킬·공격·피격 데미지·KO
   - 의존성 없음: supabase-js 없이 Phoenix(WebSocket) 프로토콜을 직접 다룬다.
   - 이 파일은 화면(DOM)을 만들지 않는다. index.html 이 넘겨주는 ctx/ui 로만
     게임과 대화한다. (netcode + 3D 아바타/아레나 + 전투 판정)
   ============================================================================= */

/* ---------------------------------------------------------------- 설정 */
export const PVP_CONFIG = {
  realtimeUrl: "wss://gagubfmdclgmxtfyqlhy.supabase.co/realtime/v1/websocket",
  apiKey: "sb_publishable_6Dl3dNj1xmXROXKmaOublQ_ZKnobqy5",
  lobbyTopic: "realtime:bfa.lobby.v1",
  roomTopicPrefix: "realtime:bfa.room.v1:",
  maxPlayers: 4,
  poseHz: 12,            // 초당 위치 전송 횟수
  winScore: 3,           // 먼저 3 KO
  maxHp: 600,            // PvP 체력
  damageScale: 2.0,      // 싱글 플레이 데미지 → PvP 체력 스케일
  respawnMs: 4000,
  countdownMs: 3400,
  heartbeatMs: 25000
};

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_RE = /^[A-Z0-9]{4,6}$/;
const AVATAR_ACCENTS = {
  itadori: 0xff5a47,
  megumi: 0x6fa8ff,
  choso: 0xff2f45,
  gojo: 0xa678ff,
  ishigori: 0x45e2ff,
  toji: 0xd6e2f0,
  sukuna: 0xff8a2b
};
const AVATAR_HAIR = {
  itadori: 0xd97b8f,
  megumi: 0x12141c,
  choso: 0x241018,
  gojo: 0xf2f6ff,
  ishigori: 0xbfe9ff,
  toji: 0x14161d,
  sukuna: 0xe48ba6
};
const SKIN_ACCENTS = {
  default: null,
  crimson: 0xff3b2f,
  azure: 0x3b8bff,
  obsidian: 0xc2ccda,
  tokyo_phantom: 0xffb066
};
const AVATAR_UNIFORM = {
  itadori: 0x1d2430,
  megumi: 0x141a26,
  choso: 0x2a1218,
  gojo: 0x161a24,
  ishigori: 0x1a2531,
  toji: 0x11151b,
  sukuna: 0x2b1218
};

function makeRoomCode(len = 4) {
  let out = "";
  for (let i = 0; i < len; i += 1) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function clampNumber(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerpAngle(from, to, t) {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return from + diff * t;
}

function parsePresenceList(payload) {
  const out = [];
  if (!payload || typeof payload !== "object") return out;
  for (const key of Object.keys(payload)) {
    const entry = payload[key] || {};
    const metas = Array.isArray(entry.metas) ? entry.metas : Array.isArray(entry) ? entry : [];
    const meta = metas.find((m) => m && typeof m === "object") || null;
    if (key === "metas") continue;
    out.push({ key, meta });
  }
  return out;
}

function parsePresenceDiff(payload) {
  const joins = parsePresenceList(payload && payload.joins);
  const leaves = parsePresenceList(payload && payload.leaves);
  return { joins, leaves };
}

/* =============================================================================
   1) Supabase Realtime 최소 클라이언트
   ============================================================================= */
class RealtimeClient {
  constructor(config = {}) {
    this.url = config.realtimeUrl;
    this.key = config.apiKey;
    this.presenceKey = config.presenceKey || "anon";
    this.onStatus = config.onStatus || (() => {});
    this.ws = null;
    this.status = "offline";
    this.channels = new Map();
    this.refSeq = 0;
    this.beatTimer = 0;
    this.lastBeatAt = 0;
    this.reconnectTimer = 0;
    this.attempts = 0;
    this.closedByUser = false;
  }

  _status(next) {
    if (this.status === next) return;
    this.status = next;
    try {
      this.onStatus(next);
    } catch (err) {
      /* 상태 콜백 오류는 무시 */
    }
  }

  _nextRef() {
    this.refSeq += 1;
    return String(this.refSeq);
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return Promise.resolve();
    }
    this.closedByUser = false;
    return new Promise((resolve, reject) => {
      let settled = false;
      let socket;
      this._status("connecting");
      try {
        socket = new WebSocket(`${this.url}?apikey=${encodeURIComponent(this.key)}&vsn=1.0.0`);
      } catch (err) {
        this._status("offline");
        if (!this.closedByUser) this._scheduleReconnect();
        reject(err);
        return;
      }
      this.ws = socket;
      const failTimer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error("realtime_connect_timeout"));
      }, 12000);

      socket.onopen = () => {
        window.clearTimeout(failTimer);
        this.attempts = 0;
        this.lastBeatAt = Date.now();
        this._status("online");
        this._startHeartbeat();
        for (const [topic, channel] of this.channels) {
          channel.joined = false;
          this._joinChannel(topic, channel);
        }
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      socket.onmessage = (event) => this._handleRaw(event.data);
      socket.onerror = () => {
        /* onclose 가 뒤따른다 */
      };
      socket.onclose = () => {
        window.clearTimeout(failTimer);
        this.ws = null;
        this._stopHeartbeat();
        for (const channel of this.channels.values()) channel.joined = false;
        this._status("offline");
        if (!settled) {
          settled = true;
          reject(new Error("realtime_connection_failed"));
        }
        if (!this.closedByUser) this._scheduleReconnect();
      };
    });
  }

  disconnect() {
    this.closedByUser = true;
    window.clearTimeout(this.reconnectTimer);
    this._stopHeartbeat();
    if (this.ws) {
      try {
        this.ws.close();
      } catch (err) {
        /* ignore */
      }
    }
    this.ws = null;
    this.channels.clear();
    this._status("offline");
  }

  _scheduleReconnect() {
    window.clearTimeout(this.reconnectTimer);
    this.attempts += 1;
    const delay = Math.min(12000, 900 * Math.pow(1.7, this.attempts - 1));
    this._status(this.attempts > 2 ? "error" : "connecting");
    this.reconnectTimer = window.setTimeout(() => {
      this.connect().catch(() => {
        /* onclose 가 다시 예약한다 */
      });
    }, delay);
  }

  _startHeartbeat() {
    this._stopHeartbeat();
    this.beatTimer = window.setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      if (Date.now() - this.lastBeatAt > PVP_CONFIG.heartbeatMs * 3) {
        try {
          this.ws.close();
        } catch (err) {
          /* ignore */
        }
        return;
      }
      this._sendRaw({ topic: "phoenix", event: "heartbeat", payload: {}, ref: this._nextRef() });
    }, PVP_CONFIG.heartbeatMs);
  }

  _stopHeartbeat() {
    if (this.beatTimer) window.clearInterval(this.beatTimer);
    this.beatTimer = 0;
  }

  _joinChannel(topic, channel) {
    const ref = this._nextRef();
    channel.joinRef = ref;
    channel.joined = false;
    this._sendRaw({
      topic,
      event: "phx_join",
      ref,
      join_ref: ref,
      payload: {
        config: {
          broadcast: { self: false, ack: false },
          presence: { key: channel.presenceKey || this.presenceKey },
          private: false
        }
      }
    });
  }

  join(topic, handlers = {}, meta = null) {
    let channel = this.channels.get(topic);
    if (!channel) {
      channel = { handlers, joined: false, pending: [], meta: null, presenceKey: this.presenceKey, presence: [] };
      this.channels.set(topic, channel);
    } else {
      channel.handlers = handlers || channel.handlers;
    }
    if (meta !== undefined && meta !== null) channel.meta = meta;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this._joinChannel(topic, channel);
    return channel;
  }

  leave(topic) {
    const channel = this.channels.get(topic);
    if (!channel) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this._sendRaw({ topic, event: "phx_leave", payload: {}, ref: this._nextRef() });
    }
    this.channels.delete(topic);
  }

  updateMeta(topic, meta) {
    const channel = this.channels.get(topic);
    if (!channel) return;
    channel.meta = meta;
    this.track(topic, meta);
  }

  track(topic, meta) {
    this._push(topic, {
      topic,
      event: "presence",
      payload: { type: "presence", event: "track", payload: meta },
      ref: null
    });
  }

  broadcast(topic, event, payload) {
    this._push(topic, {
      topic,
      event: "broadcast",
      payload: { type: "broadcast", event, payload },
      ref: null
    });
  }

  _push(topic, message) {
    const channel = this.channels.get(topic);
    if (!channel) return;
    if (channel.joined && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this._sendRaw(message);
      return;
    }
    if (channel.pending.length > 40) channel.pending.shift();
    channel.pending.push(message);
  }

  _sendRaw(message) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(message));
    } catch (err) {
      /* 전송 실패는 상태 이벤트로만 드러난다 */
    }
  }

  _handleRaw(raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (err) {
      return;
    }
    if (!msg || !msg.topic) return;
    if (msg.topic === "phoenix") {
      this.lastBeatAt = Date.now();
      return;
    }
    const channel = this.channels.get(msg.topic);
    if (!channel) return;

    if (msg.event === "system") {
      // rate limit 등 시스템 공지
      return;
    }

    if (msg.event === "phx_reply") {
      const payload = msg.payload || {};
      if (payload.status === "ok") {
        if (!channel.joined) {
          channel.joined = true;
          const queued = channel.pending.slice();
          channel.pending.length = 0;
          for (const item of queued) this._sendRaw(item);
          if (channel.meta) this.track(msg.topic, channel.meta);
          if (channel.handlers.onJoin) {
            try {
              channel.handlers.onJoin(payload.response || {});
            } catch (err) {
              /* ignore */
            }
          }
        }
      } else if (channel.handlers.onError) {
        try {
          channel.handlers.onError(payload);
        } catch (err) {
          /* ignore */
        }
      }
      return;
    }

    if (msg.event === "presence_state") {
      channel.presence = parsePresenceList(msg.payload);
      if (channel.handlers.onPresence) {
        try {
          channel.handlers.onPresence(channel.presence.slice());
        } catch (err) {
          /* ignore */
        }
      }
      return;
    }

    if (msg.event === "presence_diff") {
      const diff = parsePresenceDiff(msg.payload);
      const map = new Map(channel.presence.map((item) => [item.key, item]));
      for (const item of diff.leaves) map.delete(item.key);
      for (const item of diff.joins) map.set(item.key, item);
      channel.presence = Array.from(map.values());
      if (channel.handlers.onPresenceDiff) {
        try {
          channel.handlers.onPresenceDiff(diff, channel.presence.slice());
        } catch (err) {
          /* ignore */
        }
      }
      return;
    }

    if (msg.event === "broadcast") {
      const payload = msg.payload || {};
      if (channel.handlers.onEvent) {
        try {
          channel.handlers.onEvent(payload.event, payload.payload || {});
        } catch (err) {
          if (window.console && console.warn) console.warn("[PVP] event handler error", err);
        }
      }
      return;
    }

    if (msg.event === "phx_error" || msg.event === "phx_close") {
      channel.joined = false;
    }
  }
}

/* =============================================================================
   2) PvP 컨트롤러 — 로비, 방, 전투 동기화, 아바타/아레나
   ============================================================================= */
class PvPController {
  constructor() {
    this.ctx = null;
    this.ui = {
      onStatus: () => {},
      onLobby: () => {},
      onQueue: () => {},
      onRoom: () => {},
      onCountdown: () => {},
      onFight: () => {},
      onScore: () => {},
      onResult: () => {},
      onRemoteJoin: () => {},
      onRemoteLeave: () => {},
      onLocalHp: () => {},
      onLocalKO: () => {},
      onToast: () => {}
    };
    this.attached = false;
    this.net = null;
    this.status = "offline";
    this.identity = { id: "", name: "" };
    this.lobby = new Map();
    this.room = null;
    this.match = null;
    this.remotes = new Map();
    this.arena = null;
    this.arenaBuilt = false;
    this.queue = { active: false, since: 0 };
    this.poseClock = 0;
    this.lastPoseAt = 0;
    this.startAt = 0;
    this.countdownShown = -1;
    this._pairTimer = 0;
    this._startTimer = 0;
    this._hpSentAt = 0;
    this._lastHp = 0;
    this._pendingPair = null;
    this._overSent = false;
    this._frame = 0;
  }

  /* ------------------------------------------------------------ 연결부 */
  attach(ctx) {
    this.ctx = ctx;
    this.THREE = ctx.THREE;
    this.identity.id = ctx.getMyId();
    this.identity.name = ctx.getDefaultName();
    this.attached = true;
  }

  setUI(ui) {
    Object.assign(this.ui, ui || {});
  }

  get active() {
    return Boolean(this.match && this.match.running && !this.match.over);
  }

  get inRoom() {
    return Boolean(this.room);
  }

  get isInputBlocked() {
    if (!this.match) return false;
    if (this.match.over) return false;
    return Boolean(this.match.localDead) || this.match.countdown > 0;
  }

  setName(name) {
    const clean = String(name || "").trim().slice(0, 12);
    if (!clean) return;
    this.identity.name = clean;
    if (this.ctx && this.ctx.saveName) this.ctx.saveName(clean);
    this._refreshPresenceMeta();
  }

  /* ------------------------------------------------------------ 로비 */
  async ensureNet() {
    if (!this.attached) throw new Error("PVP.attach() 가 먼저 필요합니다");
    if (this.net) {
      if (!this.net.ws || this.net.ws.readyState !== WebSocket.OPEN) {
        await this.net.connect();
      }
      return this.net;
    }
    this.net = new RealtimeClient({
      realtimeUrl: PVP_CONFIG.realtimeUrl,
      apiKey: PVP_CONFIG.apiKey,
      presenceKey: this.identity.id,
      onStatus: (status) => {
        this.status = status;
        this.ui.onStatus(status);
        if (status === "online") this._refreshPresenceMeta();
        if (status === "offline" && this.room) {
          if (this.match && this.match.running) {
            this.ui.onToast("연결이 끊겨 대결이 중단되었습니다. 자동으로 다시 연결합니다.");
          }
          this._teardownRoom(false);
          this.queue.active = false;
          this._emitQueue();
        }
      }
    });
    await this.net.connect();
    this._joinLobby();
    return this.net;
  }

  _lobbyMeta() {
    const state = this.room ? "room" : this.queue.active ? "queue" : "idle";
    return {
      id: this.identity.id,
      name: this.identity.name,
      char: this.ctx ? this.ctx.getLocalCharacter() : "itadori",
      skin: this.ctx ? this.ctx.getLocalSkin() : "default",
      st: state,
      room: this.room ? this.room.code : "",
      count: this.room ? this.room.players.size : 0,
      max: PVP_CONFIG.maxPlayers,
      ts: Date.now()
    };
  }

  _joinLobby() {
    this.net.join(
      PVP_CONFIG.lobbyTopic,
      {
        onPresence: (list) => this._applyLobbyPresence(list),
        onPresenceDiff: () => this._syncLobbyFromChannel(),
        onEvent: (event, payload) => this._onLobbyEvent(event, payload)
      },
      this._lobbyMeta()
    );
  }

  _refreshPresenceMeta() {
    if (!this.net) return;
    if (this.room) {
      this.net.updateMeta(this.room.topic, this._roomMeta());
      this.net.updateMeta(PVP_CONFIG.lobbyTopic, this._lobbyMeta());
      return;
    }
    this.net.updateMeta(PVP_CONFIG.lobbyTopic, this._lobbyMeta());
  }

  _syncLobbyFromChannel() {
    if (!this.net) return;
    const channel = this.net.channels.get(PVP_CONFIG.lobbyTopic);
    if (!channel) return;
    this._applyLobbyPresence(channel.presence.slice());
  }

  _applyLobbyPresence(list) {
    this.lobby.clear();
    for (const item of list) {
      if (!item.meta) continue;
      const meta = item.meta;
      if (!meta.id) continue;
      this.lobby.set(meta.id, meta);
    }
    this._emitLobby();
    if (this.queue.active) this._tryPair();
  }

  _emitLobby() {
    const me = this.identity.id;
    const players = [];
    const rooms = new Map();
    let waiting = 0;
    for (const meta of this.lobby.values()) {
      if (meta.id === me) continue;
      players.push(meta);
      if (meta.st === "queue") waiting += 1;
      if (meta.st === "room" && meta.room && ROOM_CODE_RE.test(String(meta.room).toUpperCase())) {
        const code = String(meta.room).toUpperCase();
        const existing = rooms.get(code);
        const count = Math.max(1, Number(meta.count) || 1);
        if (!existing) {
          rooms.set(code, { code, host: meta.name || "?", count, max: Number(meta.max) || PVP_CONFIG.maxPlayers });
        } else {
          existing.count = Math.max(existing.count, count);
        }
      }
    }
    const roomList = Array.from(rooms.values())
      .filter((room) => room.count < room.max)
      .sort((a, b) => b.count - a.count);
    this.ui.onLobby({
      players,
      rooms: roomList,
      online: this.lobby.size,
      waiting,
      myId: me
    });
  }

  _onLobbyEvent(event, payload) {
    if (event === "pair" && payload) {
      if (payload.to !== this.identity.id) return;
      if (this.room) return;
      this._pendingPair = { code: String(payload.code || ""), from: payload.from || "" };
      this.joinRoom(this._pendingPair.code).catch(() => {
        this.ui.onToast("방 입장에 실패했습니다. 다시 빠른 매칭을 눌러 주세요.");
        this.queue.active = false;
        this._emitQueue();
      });
      return;
    }
    if (event === "ping") {
      this._syncLobbyFromChannel();
    }
  }

  /* ------------------------------------------------------------ 빠른 매칭 */
  async quickMatch() {
    await this.ensureNet();
    if (this.queue.active) {
      this.cancelQueue();
      return;
    }
    this.queue.active = true;
    this.queue.since = Date.now();
    this._emitQueue();
    this._refreshPresenceMeta();
    this.net.broadcast(PVP_CONFIG.lobbyTopic, "ping", { id: this.identity.id, ts: Date.now() });
    this._tryPair();
    window.clearInterval(this._pairTimer);
    this._pairTimer = window.setInterval(() => {
      if (!this.queue.active) return;
      this._syncLobbyFromChannel();
      this._tryPair();
      this._emitQueue();
    }, 1500);
  }

  cancelQueue() {
    this.queue.active = false;
    this._emitQueue();
    window.clearInterval(this._pairTimer);
    this._pairTimer = 0;
    this._refreshPresenceMeta();
  }

  _emitQueue() {
    this.ui.onQueue({
      active: this.queue.active,
      since: this.queue.since,
      waiting: Array.from(this.lobby.values()).filter((m) => m.st === "queue" && m.id !== this.identity.id).length
    });
  }

  _tryPair() {
    if (!this.queue.active || this.room || !this.net) return;
    // 결정적 규칙: 대기자 중 id 가 가장 작은 쪽이 방을 만든다.
    const candidates = Array.from(this.lobby.values())
      .filter((m) => m.id !== this.identity.id && m.st === "queue")
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (!candidates.length) return;
    const smallest = candidates[0].id;
    const myId = this.identity.id;
    const iAmSmallest = [smallest, myId].sort((a, b) => String(a).localeCompare(String(b)))[0] === myId;
    if (!iAmSmallest) return; // 상대가 방을 만든다
    // 상대가 이미 매칭 중이면 넘어간다
    const code = makeRoomCode(4);
    this.net.broadcast(PVP_CONFIG.lobbyTopic, "pair", { to: smallest, from: myId, code });
    this.queue.active = false;
    this._emitQueue();
    this._enterRoom(code, true);
  }

  /* ------------------------------------------------------------ 방 */
  async createRoom() {
    await this.ensureNet();
    const code = makeRoomCode(4);
    await this._enterRoom(code, true);
    return code;
  }

  async joinRoom(rawCode) {
    await this.ensureNet();
    const code = String(rawCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    if (!ROOM_CODE_RE.test(code)) {
      this.ui.onToast("방 코드는 4~6자리 영문·숫자입니다.");
      return false;
    }
    await this._enterRoom(code, false);
    return true;
  }

  async _enterRoom(code, isHost) {
    if (this.room && this.room.code === code) return;
    if (this.room) this._teardownRoom(true);
    this.cancelQueue();
    this.room = {
      code,
      topic: PVP_CONFIG.roomTopicPrefix + code,
      isHost,
      players: new Map(),
      started: false,
      scores: {},
      chat: []
    };
    this.match = null;
    this._startScheduled = false;
    this.net.join(
      this.room.topic,
      {
        onPresence: () => this._syncRoster(),
        onPresenceDiff: () => this._syncRoster(),
        onEvent: (event, payload) => this._onRoomEvent(event, payload)
      },
      this._roomMeta()
    );
    this._refreshPresenceMeta();
    this._emitLobby();
    this.ui.onRoom(this._roomSnapshot());
  }

  _roomMeta() {
    return {
      id: this.identity.id,
      name: this.identity.name,
      char: this.ctx ? this.ctx.getLocalCharacter() : "itadori",
      skin: this.ctx ? this.ctx.getLocalSkin() : "default",
      host: this.room && this.room.isHost ? 1 : 0,
      score: this.room && this.room.scores ? this.room.scores[this.identity.id] || 0 : 0,
      joinedAt: Date.now()
    };
  }

  _syncRoster() {
    if (!this.room || !this.net) return;
    const channel = this.net.channels.get(this.room.topic);
    if (!channel) return;
    const roster = new Map();
    for (const item of channel.presence) {
      const meta = item.meta;
      if (!meta || !meta.id) continue;
      const prev = this.room.players.get(meta.id);
      roster.set(meta.id, {
        id: meta.id,
        name: meta.name || "Player",
        char: meta.char || "itadori",
        skin: meta.skin || "default",
        host: Boolean(meta.host),
        score: Number(meta.score) || 0,
        hp: prev ? prev.hp : PVP_CONFIG.maxHp
      });
    }
    // 방장이 끊겨 아무도 호스트가 아닐 때만 다음 사람이 방장을 이어받는다
    if (!this.room.isHost) {
      const hostPresent = Array.from(roster.values()).some((player) => player.host);
      const sorted = Array.from(roster.keys()).sort();
      if (!hostPresent && roster.size >= 2 && sorted[0] === this.identity.id) {
        this.room.isHost = true;
        this._refreshPresenceMeta();
      }
    }
    this.room.players = roster;
    this.ui.onRoom(this._roomSnapshot());
    if (this.net) this.net.updateMeta(PVP_CONFIG.lobbyTopic, this._lobbyMeta());
    if (this.match && this.match.running && roster.size < 2) {
      this.ui.onToast("상대가 방을 떠났습니다.");
      this._finishMatch(this.identity.id, true);
      return;
    }
    if (this.room.started && !this.match && roster.size >= 2) {
      // 전투 중에 늦게 들어온 참가자도 같은 아레나에 합류한다.
      this._beginCountdown(Date.now() + PVP_CONFIG.countdownMs);
      return;
    }
    this._maybeStart();
  }

  _roomSnapshot() {
    if (!this.room) return null;
    return {
      code: this.room.code,
      isHost: this.room.isHost,
      started: this.room.started,
      players: Array.from(this.room.players.values()).sort((a, b) => String(a.id).localeCompare(String(b.id))),
      scores: this.room.scores || {},
      myId: this.identity.id,
      max: PVP_CONFIG.maxPlayers
    };
  }

  _maybeStart() {
    if (!this.room || this.room.started || this._startScheduled) return;
    if (this.room.players.size < 2) return;
    if (!this.room.isHost) return;
    this._startScheduled = true;
    window.clearTimeout(this._startTimer);
    this._startTimer = window.setTimeout(() => {
      this._startScheduled = false;
      if (!this.room || this.room.started) return;
      if (this.room.players.size < 2) return;
      const at = Date.now() + PVP_CONFIG.countdownMs;
      this.net.broadcast(this.room.topic, "start", { at, by: this.identity.id, scores: {} });
      this._beginCountdown(at);
    }, 1200);
  }

  _beginCountdown(atMs) {
    if (!this.room) return;
    this.room.started = true;
    this.room.scores = {};
    this.match = {
      running: false,
      over: false,
      winner: null,
      hp: PVP_CONFIG.maxHp,
      maxHp: PVP_CONFIG.maxHp,
      localDead: false,
      deadAt: 0,
      countdown: 1,
      lastHpBroadcast: 0
    };
    this.startAt = atMs;
    this.countdownShown = -1;
    this._overSent = false;
    const spawn = this._spawnFor(this.identity.id);
    if (this.ctx && this.ctx.onFightStart) {
      this.ctx.onFightStart({ spawn, maxHp: PVP_CONFIG.maxHp, players: this._playerList() });
    }
    this.ui.onFight({ spawn, players: this._playerList(), maxHp: PVP_CONFIG.maxHp });
    this.ui.onRoom(this._roomSnapshot());
  }

  _startFight() {
    if (!this.room || !this.match) return;
    if (this.match.running) return;
    this.match.running = true;
    this.match.countdown = 0;
    this.match.hp = PVP_CONFIG.maxHp;
    this.match.localDead = false;
    this._buildRemotesFromRoster();
    for (const remote of this.remotes.values()) {
      remote.dead = false;
      remote.hp = PVP_CONFIG.maxHp;
      remote.plate.visible = true;
      this._refreshPlate(remote);
    }
    const spawn = this._spawnFor(this.identity.id);
    if (this.ctx && this.ctx.onFightGo) this.ctx.onFightGo({ spawn });
    this.ui.onLocalHp(this.match.hp, this.match.maxHp);
    this.net.broadcast(this.room.topic, "pose", this._posePayload());
  }

  _playerList() {
    if (!this.room) return [];
    return Array.from(this.room.players.values()).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }

  _spawnFor(id) {
    const list = this._playerList();
    const index = Math.max(0, list.findIndex((p) => p.id === id));
    const count = Math.max(2, list.length);
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    const radius = 13.5;
    return {
      index,
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      yaw: Math.atan2(-(0 - Math.cos(angle) * radius), -(0 - Math.sin(angle) * radius))
    };
  }

  async leaveRoom() {
    if (!this.room) return;
    const topic = this.room.topic;
    if (this.net) {
      this.net.broadcast(topic, "leave", { id: this.identity.id });
      this.net.leave(topic);
    }
    this._teardownRoom(false);
    this.queue.active = false;
    this._refreshPresenceMeta();
    this._emitLobby();
    this._rejoinLobby();
  }

  _rejoinLobby() {
    if (!this.net) return;
    this.net.updateMeta(PVP_CONFIG.lobbyTopic, this._lobbyMeta());
    this._syncLobbyFromChannel();
  }

  _teardownRoom(keepNet) {
    window.clearTimeout(this._startTimer);
    this._startScheduled = false;
    this.room = null;
    this.match = null;
    this.remotes.clear();
    this._clearRemoteObjects();
    if (this.ctx && this.ctx.onMatchEnd) this.ctx.onMatchEnd();
    if (this.net && !keepNet) {
      /* lobby 채널은 유지한다 */
    }
    this.ui.onRoom(null);
  }

  /* ------------------------------------------------------------ 방 이벤트 */
  _onRoomEvent(event, payload) {
    if (!this.room) return;
    switch (event) {
      case "start":
        if (this.room.started) return;
        this._beginCountdown(Number(payload.at) || Date.now() + PVP_CONFIG.countdownMs);
        break;
      case "pose":
        this._onRemotePose(payload);
        break;
      case "hit":
        if (payload.to === this.identity.id) this._applyIncomingHit(payload.f, payload.d, Boolean(payload.c));
        break;
      case "hp":
        this._onRemoteHp(payload.i, payload.h);
        break;
      case "ko":
        this._onKo(payload.id, payload.by);
        break;
      case "skill":
        this._onRemoteSkill(payload.i, payload.c, payload.k);
        break;
      case "atk":
        this._onRemoteAttack(payload.i);
        break;
      case "respawn":
        this._onRemoteRespawn(payload.i);
        break;
      case "over":
        this._onOver(payload.winner, payload.scores);
        break;
      case "leave":
        this._removeRemote(payload.id);
        break;
      default:
        break;
    }
  }

  /* ------------------------------------------------------------ 전투 */
  _applyIncomingHit(fromId, dmg, crit) {
    if (!this.match || !this.match.running || this.match.over) return;
    if (this.match.localDead) return;
    const amount = Math.max(1, Math.round(Number(dmg) || 0));
    this.match.hp = Math.max(0, this.match.hp - amount);
    this.ui.onLocalHp(this.match.hp, this.match.maxHp);
    if (this.ctx && this.ctx.onLocalDamaged) this.ctx.onLocalDamaged(amount, { crit, from: fromId });
    this._broadcastHp();
    if (this.match.hp <= 0) this._localKO(fromId || "");
  }

  _broadcastHp() {
    if (!this.room || !this.net || !this.match) return;
    const now = performance.now();
    if (now - this._hpSentAt < 90 && this.match.hp > 0) return;
    this._hpSentAt = now;
    this.net.broadcast(this.room.topic, "hp", { i: this.identity.id, h: this.match.hp });
  }

  _localKO(byId) {
    if (!this.match || this.match.localDead) return;
    this.match.localDead = true;
    this.match.deadAt = performance.now();
    if (this.net) this.net.broadcast(this.room.topic, "ko", { id: this.identity.id, by: byId, ts: Date.now() });
    this._addScore(byId);
    this.ui.onLocalKO({ by: byId });
    if (this.ctx && this.ctx.onLocalKO) this.ctx.onLocalKO(byId);
    this._checkWinner();
  }

  _addScore(id) {
    if (!this.room || !id) return;
    this.room.scores[id] = (this.room.scores[id] || 0) + 1;
    this.ui.onScore({ scores: this.room.scores, players: this._playerList(), myId: this.identity.id });
    const channel = this.net && this.net.channels.get(this.room.topic);
    if (channel && this.room.players.get(id)) this.room.players.get(id).score = this.room.scores[id];
  }

  _onKo(deadId, byId) {
    if (!this.match) return;
    if (deadId === this.identity.id) return; // 내 KO 는 로컬에서 이미 처리
    const remote = this.remotes.get(deadId);
    if (remote) {
      remote.dead = true;
      remote.deadUntil = performance.now() + PVP_CONFIG.respawnMs;
      remote.group.visible = true;
      remote.plate.visible = false;
    }
    this._addScore(byId);
    if (this.ctx && this.ctx.onRemoteKO) this.ctx.onRemoteKO(deadId, byId);
    this._checkWinner();
  }

  _checkWinner() {
    if (!this.room || !this.match || this.match.over) return;
    let winner = null;
    for (const id of Object.keys(this.room.scores || {})) {
      if (this.room.scores[id] >= PVP_CONFIG.winScore) winner = id;
    }
    if (!winner) return;
    this._finishMatch(winner, true);
  }

  _finishMatch(winner, announce) {
    if (!this.match) return;
    if (this.match.over) return;
    this.match.over = true;
    this.match.running = false;
    this.match.winner = winner;
    const scores = { ...(this.room ? this.room.scores : {}) };
    if (announce && this.net && this.room && !this._overSent) {
      this._overSent = true;
      this.net.broadcast(this.room.topic, "over", { winner, scores });
    }
    const iWon = winner === this.identity.id;
    const players = this._playerList();
    this.ui.onResult({ winner, scores, players, iWon, myId: this.identity.id });
    if (this.ctx && this.ctx.onMatchOver) this.ctx.onMatchOver({ winner, scores, players, iWon });
  }

  _onOver(winner, scores) {
    if (!this.room) return;
    if (scores && typeof scores === "object") {
      this.room.scores = { ...scores };
    }
    this._finishMatch(winner, false);
  }

  async requestRematch() {
    if (!this.room) return;
    if (!this.room.isHost) {
      this.ui.onToast("방장이 다시 시작할 수 있습니다. 조금만 기다려 주세요.");
      return;
    }
    this.room.started = false;
    this.room.scores = {};
    this._startScheduled = false;
    this._overSent = false;
    this.remotes.forEach((remote) => {
      remote.dead = false;
      remote.hp = PVP_CONFIG.maxHp;
    });
    const at = Date.now() + PVP_CONFIG.countdownMs;
    this.net.broadcast(this.room.topic, "start", { at, by: this.identity.id, scores: {} });
    this._beginCountdown(at);
  }

  /* ------------------------------------------------------------ 원격 상태 */
  _posePayload() {
    const pose = this.ctx ? this.ctx.getLocalPose() : null;
    if (!pose) return {};
    return {
      i: this.identity.id,
      x: Math.round(pose.x * 100) / 100,
      y: Math.round(pose.y * 100) / 100,
      z: Math.round(pose.z * 100) / 100,
      r: Math.round(pose.yaw * 1000) / 1000,
      c: pose.char,
      s: pose.skin,
      m: pose.moving ? 1 : 0,
      h: this.match ? this.match.hp : PVP_CONFIG.maxHp
    };
  }

  _onRemotePose(payload) {
    if (!payload || !payload.i) return;
    if (payload.i === this.identity.id) return;
    if (!this.match || !this.match.running) return;
    const remote = this._ensureRemote(payload);
    if (!remote) return;
    remote.target.set(Number(payload.x) || 0, Number(payload.y) || 0, Number(payload.z) || 0);
    remote.targetYaw = Number(payload.r) || 0;
    remote.moving = Boolean(payload.m);
    remote.lastSeen = performance.now();
    if (typeof payload.h === "number" && payload.h !== remote.hp) {
      remote.hp = clampNumber(payload.h, 0, PVP_CONFIG.maxHp);
      this._refreshPlate(remote);
    }
    if (payload.c && payload.c !== remote.char) {
      remote.char = payload.c;
      this._applyAvatarTheme(remote);
    }
    if (payload.s && payload.s !== remote.skin) {
      remote.skin = payload.s;
      this._applyAvatarTheme(remote);
    }
  }

  _onRemoteHp(id, hp) {
    const remote = this.remotes.get(id);
    if (!remote) return;
    remote.hp = clampNumber(Number(hp) || 0, 0, PVP_CONFIG.maxHp);
    this._refreshPlate(remote);
    this.ui.onScore({ scores: this.getScores(), players: this._playerList(), myId: this.identity.id });
  }

  _onRemoteAttack(id) {
    const remote = this.remotes.get(id);
    if (!remote) return;
    remote.attackUntil = performance.now() + 320;
  }

  _onRemoteSkill(id, charId, index) {
    const remote = this.remotes.get(id);
    if (!remote) return;
    remote.attackUntil = performance.now() + 380;
    if (this.ctx && this.ctx.playRemoteSkill) {
      this.ctx.playRemoteSkill(remote.group.position.clone().setY(0), charId || remote.char, Number(index) || 0);
    }
  }

  _onRemoteRespawn(id) {
    const remote = this.remotes.get(id);
    if (!remote) return;
    remote.dead = false;
    remote.hp = PVP_CONFIG.maxHp;
    remote.plate.visible = true;
    this._refreshPlate(remote);
  }

  /* ------------------------------------------------------------ 타깃 */
  getTargets() {
    if (!this.active) return [];
    const list = [];
    for (const [id, remote] of this.remotes) {
      if (remote.dead) continue;
      list.push({
        type: "player",
        id,
        body: remote.group,
        hitbox: remote.hitbox,
        getCenter: () => remote.hitbox.getWorldPosition(new this.THREE.Vector3())
      });
    }
    return list;
  }

  _pickTarget(range, coneCos) {
    if (!this.ctx) return null;
    const camera = this.ctx.camera;
    const forward = this.ctx.getForward();
    let best = null;
    let bestScore = Infinity;
    for (const [id, remote] of this.remotes) {
      if (remote.dead) continue;
      const center = remote.hitbox.getWorldPosition(new this.THREE.Vector3());
      const to = center.clone().sub(camera.position);
      const dist = to.length();
      if (dist > range + 1.4) continue;
      const flat = to.clone().setY(0);
      if (flat.lengthSq() < 0.0001) return { id, dist, center };
      flat.normalize();
      const dot = flat.dot(forward);
      if (dist > 2.6 && dot < coneCos) continue;
      const score = dist * (1.35 - Math.max(0, dot));
      if (score < bestScore) {
        bestScore = score;
        best = { id, dist, center };
      }
    }
    return best;
  }

  tryMeleeHit({ damage, critChance = 0.2, knockback = 0 } = {}) {
    if (!this.active) return false;
    if (this.match && this.match.localDead) return false;
    const target = this._pickTarget(this.ctx.state.attackRange, 0.15);
    if (!target) return false;
    const crit = Math.random() < critChance;
    const base = crit ? this.ctx.state.critDamage : damage;
    this.hitRemote(target.id, base, { crit, knockback });
    return true;
  }

  hitRemote(id, baseDamage, { crit = false, knockback = 0 } = {}) {
    if (!this.active || !this.room || !this.net) return false;
    const remote = this.remotes.get(id);
    if (!remote || remote.dead) return false;
    const dmg = Math.max(1, Math.round(Number(baseDamage) * PVP_CONFIG.damageScale));
    this.net.broadcast(this.room.topic, "hit", { to: id, d: dmg, c: crit ? 1 : 0, f: this.identity.id });
    remote.hp = Math.max(0, remote.hp - dmg);
    remote.flashUntil = performance.now() + 220;
    this._refreshPlate(remote);
    const center = remote.hitbox.getWorldPosition(new this.THREE.Vector3());
    if (this.ctx) {
      this.ctx.showDamageNumber(center, dmg, { crit });
      if (this.ctx.onHitFx) this.ctx.onHitFx(center, crit);
      if (knockback > 0) {
        remote.target.addScaledVector(this.ctx.getForward(), knockback);
      }
    }
    this.ui.onScore({ scores: this.getScores(), players: this._playerList(), myId: this.identity.id });
    return true;
  }

  notifyAttack() {
    if (!this.active || !this.room || !this.net) return;
    this.net.broadcast(this.room.topic, "atk", { i: this.identity.id });
  }

  notifySkill(characterId, index) {
    if (!this.active || !this.room || !this.net) return;
    this.net.broadcast(this.room.topic, "skill", { i: this.identity.id, c: characterId, k: Number(index) || 0 });
  }

  respawnLocal() {
    if (!this.match) return;
    this.match.localDead = false;
    this.match.hp = this.match.maxHp;
    const spawn = this._spawnFor(this.identity.id);
    if (this.ctx && this.ctx.respawnLocal) this.ctx.respawnLocal(spawn, this.match.maxHp);
    this.ui.onLocalHp(this.match.hp, this.match.maxHp);
    if (this.net && this.room) {
      this.net.broadcast(this.room.topic, "hp", { i: this.identity.id, h: this.match.hp });
      this.net.broadcast(this.room.topic, "respawn", { i: this.identity.id });
    }
  }

  /* ------------------------------------------------------------ 아바타 */
  _ensureRemote(payload) {
    if (!this.ctx) return null;
    let remote = this.remotes.get(payload.i);
    if (remote) return remote;
    const rosterEntry = this.room ? this.room.players.get(payload.i) : null;
    const name = (rosterEntry && rosterEntry.name) || payload.n || "Player";
    const char = payload.c || (rosterEntry && rosterEntry.char) || "itadori";
    const skin = payload.s || (rosterEntry && rosterEntry.skin) || "default";
    const avatar = this._buildAvatar(char, skin);
    avatar.group.position.set(Number(payload.x) || 0, 0, Number(payload.z) || 0);
    this.ctx.scene.add(avatar.group);
    const plate = this._makePlate(name);
    plate.sprite.position.set(0, 2.95, 0);
    avatar.group.add(plate.sprite);
    remote = {
      id: payload.i,
      name,
      char,
      skin,
      group: avatar.group,
      parts: avatar.parts,
      hitbox: avatar.hitbox,
      plate,
      hp: PVP_CONFIG.maxHp,
      target: new this.THREE.Vector3(Number(payload.x) || 0, 0, Number(payload.z) || 0),
      targetYaw: Number(payload.r) || 0,
      yaw: Number(payload.r) || 0,
      moving: false,
      dead: false,
      deadUntil: 0,
      attackUntil: 0,
      flashUntil: 0,
      lastSeen: performance.now(),
      few: 0
    };
    this._refreshPlate(remote);
    this._applyAvatarTheme(remote);
    this.remotes.set(payload.i, remote);
    this.ui.onRemoteJoin({ id: payload.i, name });
    return remote;
  }

  _buildRemotesFromRoster() {
    if (!this.room || !this.ctx) return;
    // 실제 pose 가 오기 전에도 상대가 보이도록 명단 기준으로 미리 만든다.
    const list = this._playerList();
    for (const player of list) {
      if (player.id === this.identity.id) continue;
      const spawn = this._spawnFor(player.id);
      this._ensureRemote({ i: player.id, n: player.name, c: player.char, s: player.skin, x: spawn.x, z: spawn.z, r: spawn.yaw });
    }
  }

  _removeRemote(id) {
    const remote = this.remotes.get(id);
    if (!remote) return;
    if (this.ctx && remote.group.parent) this.ctx.scene.remove(remote.group);
    this._disposeObject(remote.group);
    this.remotes.delete(id);
    this.ui.onRemoteLeave({ id });
  }

  _clearRemoteObjects() {
    for (const remote of this.remotes.values()) {
      if (this.ctx && remote && remote.group && remote.group.parent) this.ctx.scene.remove(remote.group);
      if (remote && remote.group) this._disposeObject(remote.group);
    }
    this.remotes.clear();
  }

  _disposeObject(root) {
    root.traverse((node) => {
      if (node.geometry && node.geometry.dispose) node.geometry.dispose();
      const materials = node.material ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
      for (const mat of materials) {
        if (mat.map && mat.map.dispose) mat.map.dispose();
        if (mat.dispose) mat.dispose();
      }
    });
  }

  _buildAvatar(charId, skinId) {
    const THREE = this.THREE;
    const accent = AVATAR_ACCENTS[charId] || AVATAR_ACCENTS.itadori;
    const hairColor = AVATAR_HAIR[charId] || 0x15171d;
    const uniformColor = AVATAR_UNIFORM[charId] || 0x1c2330;
    const group = new THREE.Group();

    // 밤거리 조명에서도 상대가 보이도록 약한 자체 발광을 준다
    const uniformMat = new THREE.MeshStandardMaterial({ color: uniformColor, emissive: 0x111a28, emissiveIntensity: 0.9, roughness: 0.82, metalness: 0.06 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.32, roughness: 0.42 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0d2b4, emissive: 0x3a2a20, emissiveIntensity: 0.65, roughness: 0.72 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, emissive: 0x0a0a10, emissiveIntensity: 0.55, roughness: 0.7 });

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    group.add(shadow);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.4), uniformMat);
    torso.position.set(0, 1.4, 0);
    torso.castShadow = true;
    group.add(torso);

    const jacket = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.38, 0.44), accentMat);
    jacket.position.set(0, 1.66, 0.01);
    group.add(jacket);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 16), skinMat);
    head.position.set(0, 2.04, 0.02);
    head.castShadow = true;
    group.add(head);

    // 머리카락은 뒤통수+정수리만 덮는 캡 형태로 얹어 얼굴이 드러나게 한다
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.262, 16, 16), hairMat);
    hair.scale.set(1.03, 0.6, 1.0);
    hair.position.set(0, 2.2, -0.06);
    group.add(hair);

    const eyeGeo = new THREE.BoxGeometry(0.07, 0.055, 0.02);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xf6fbff, emissive: accent, emissiveIntensity: 0.9, roughness: 0.4 });
    const eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
    eyeLeft.position.set(-0.088, 2.06, 0.243);
    const eyeRight = new THREE.Mesh(eyeGeo, eyeMat);
    eyeRight.position.set(0.088, 2.06, 0.243);
    group.add(eyeLeft, eyeRight);

    if (charId === "gojo") {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.24), new THREE.MeshStandardMaterial({ color: 0x11131a, roughness: 0.5 }));
      band.position.set(0, 2.07, 0.2);
      group.add(band);
    }
    if (charId === "toji") {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 0.14), new THREE.MeshStandardMaterial({ color: 0xdfe7f2, emissive: 0x557, emissiveIntensity: 0.5, metalness: 0.7, roughness: 0.3 }));
      blade.position.set(0.52, 1.25, 0.12);
      blade.rotation.z = -0.18;
      group.add(blade);
    }
    if (charId === "sukuna") {
      const marks = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.02), new THREE.MeshStandardMaterial({ color: 0x1a0c10, emissive: 0xff5a3a, emissiveIntensity: 0.5 }));
      marks.position.set(0, 2.0, 0.25);
      group.add(marks);
    }

    const armGeo = new THREE.BoxGeometry(0.16, 0.78, 0.16);
    const leftArm = new THREE.Mesh(armGeo, uniformMat);
    leftArm.position.set(-0.44, 1.36, 0);
    const rightArm = new THREE.Mesh(armGeo, uniformMat);
    rightArm.position.set(0.44, 1.36, 0);
    group.add(leftArm, rightArm);

    const handGeo = new THREE.SphereGeometry(0.11, 10, 10);
    const leftHand = new THREE.Mesh(handGeo, skinMat);
    leftHand.position.set(-0.44, 0.94, 0.02);
    const rightHand = new THREE.Mesh(handGeo, skinMat);
    rightHand.position.set(0.44, 0.94, 0.02);
    group.add(leftHand, rightHand);

    const legGeo = new THREE.BoxGeometry(0.2, 0.92, 0.2);
    const leftLeg = new THREE.Mesh(legGeo, uniformMat);
    leftLeg.position.set(-0.16, 0.47, 0);
    const rightLeg = new THREE.Mesh(legGeo, uniformMat);
    rightLeg.position.set(0.16, 0.47, 0);
    group.add(leftLeg, rightLeg);

    // 얼굴·몸이 밤에도 읽히도록 앞쪽에 약한 중성광을 둔다(색광은 얼굴을 물들여서 사용하지 않음)
    const glow = new THREE.PointLight(0xffe6c8, 2.2, 5.5, 2);
    glow.position.set(0, 2.0, 0.85);
    group.add(glow);

    const aura = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.72, 28),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.03;
    group.add(aura);

    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 2.2, 0.9),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitbox.position.set(0, 1.1, 0);
    group.add(hitbox);

    const parts = { torso, jacket, head, hair, leftArm, rightArm, leftHand, rightHand, leftLeg, rightLeg, aura, accentMat, uniformMat, hairMat };
    return { group, parts, hitbox };
  }

  _applyAvatarTheme(remote) {
    const base = AVATAR_ACCENTS[remote.char] || AVATAR_ACCENTS.itadori;
    const skinAccent = SKIN_ACCENTS[remote.skin];
    const accent = skinAccent == null ? base : skinAccent;
    if (remote.parts) {
      remote.parts.accentMat.color.setHex(accent);
      remote.parts.accentMat.emissive.setHex(accent);
      remote.parts.aura.material.color.setHex(accent);
    }
  }

  _makePlate(name) {
    const THREE = this.THREE;
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 92;
    const ctx2d = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    if ("colorSpace" in texture) texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
    sprite.scale.set(2.6, 0.75, 1);
    const plate = {
      sprite,
      canvas,
      ctx: ctx2d,
      texture,
      draw(hp, maxHp, flash) {
        const w = canvas.width;
        const h = canvas.height;
        ctx2d.clearRect(0, 0, w, h);
        ctx2d.font = "700 30px 'Trebuchet MS', 'Segoe UI', sans-serif";
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.fillStyle = "rgba(0,0,0,0.55)";
        ctx2d.fillText(name, w / 2 + 2, 26 + 2);
        ctx2d.fillStyle = flash ? "#ffe6a8" : "#f4f8ff";
        ctx2d.fillText(name, w / 2, 26);
        const barW = w - 60;
        const barH = 14;
        const x = 30;
        const y = 52;
        ctx2d.fillStyle = "rgba(4, 8, 14, 0.78)";
        ctx2d.fillRect(x, y, barW, barH);
        const ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
        const grad = ctx2d.createLinearGradient(x, y, x + barW, y);
        if (ratio > 0.5) {
          grad.addColorStop(0, "#5ef2b0");
          grad.addColorStop(1, "#b8ff8a");
        } else if (ratio > 0.22) {
          grad.addColorStop(0, "#ffd166");
          grad.addColorStop(1, "#ff9f45");
        } else {
          grad.addColorStop(0, "#ff5a5a");
          grad.addColorStop(1, "#ff2e6a");
        }
        ctx2d.fillStyle = grad;
        ctx2d.fillRect(x, y, barW * ratio, barH);
        ctx2d.strokeStyle = "rgba(255,255,255,0.5)";
        ctx2d.lineWidth = 1.5;
        ctx2d.strokeRect(x, y, barW, barH);
        texture.needsUpdate = true;
      }
    };
    plate.draw(PVP_CONFIG.maxHp, PVP_CONFIG.maxHp, false);
    return plate;
  }

  _refreshPlate(remote) {
    if (!remote || !remote.plate) return;
    remote.plate.draw(remote.hp, PVP_CONFIG.maxHp, performance.now() < remote.flashUntil);
  }

  /* ------------------------------------------------------------ 아레나 */
  ensureArena() {
    if (this.arenaBuilt || !this.ctx) return this.arena;
    const THREE = this.THREE;
    const group = new THREE.Group();
    group.visible = false;

    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0c131c, roughness: 0.92, metalness: 0.12, emissive: 0x0a2233, emissiveIntensity: 0.55 });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(25, 27.5, 1.2, 72, 1), floorMat);
    floor.position.y = -0.62;
    floor.receiveShadow = true;
    group.add(floor);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(25.1, 0.34, 10, 96),
      new THREE.MeshStandardMaterial({ color: 0x9fe9ff, emissive: 0x35b6ff, emissiveIntensity: 1.4, roughness: 0.28 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.05;
    group.add(rim);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(6.0, 6.35, 72),
      new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.04;
    group.add(innerRing);

    const crest = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.5, 48),
      new THREE.MeshBasicMaterial({ color: 0xff8a5c, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    );
    crest.rotation.x = -Math.PI / 2;
    crest.position.y = 0.045;
    group.add(crest);

    // 경계 표식(위험 구역) — 24개 짧은 발광 블록
    for (let i = 0; i < 24; i += 1) {
      const angle = (i / 24) * Math.PI * 2;
      const dash = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.05, 1.5),
        new THREE.MeshStandardMaterial({ color: 0x27506b, emissive: 0x1f7fbf, emissiveIntensity: 0.9, transparent: true, opacity: 0.85 })
      );
      dash.position.set(Math.cos(angle) * 23.6, 0.04, Math.sin(angle) * 23.6);
      dash.rotation.y = -angle + Math.PI / 2;
      group.add(dash);
    }

    // 기둥 6개
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const pillar = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 1.25, 5.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x1b2735, roughness: 0.7, emissive: 0x0d2130, emissiveIntensity: 0.5 })
      );
      base.position.y = 2.8;
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.05, 0),
        new THREE.MeshStandardMaterial({ color: 0xeafaff, emissive: 0x7fd8ff, emissiveIntensity: 1.5, roughness: 0.16 })
      );
      shard.position.y = 6.2;
      shard.scale.set(0.7, 1.3, 0.7);
      pillar.add(base, shard);
      pillar.position.set(Math.cos(angle) * 26.6, 0, Math.sin(angle) * 26.6);
      group.add(pillar);
    }

    // 스폰 패드 4개
    const spawnPads = [];
    for (let i = 0; i < PVP_CONFIG.maxPlayers; i += 1) {
      const angle = (i / PVP_CONFIG.maxPlayers) * Math.PI * 2 - Math.PI / 2;
      const pad = new THREE.Mesh(
        new THREE.RingGeometry(1.3, 1.85, 40),
        new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(Math.cos(angle) * 13.5, 0.05, Math.sin(angle) * 13.5);
      group.add(pad);
      spawnPads.push(pad);
    }

    group.userData = { rim, innerRing, crest, spawnPads };
    this.ctx.scene.add(group);
    this.arena = group;
    this.arenaBuilt = true;
    return group;
  }

  setArenaVisible(visible) {
    const arena = this.ensureArena();
    if (arena) arena.visible = Boolean(visible);
  }

  /* ------------------------------------------------------------ 매 프레임 */
  update(delta) {
    this._frame += 1;
    const now = performance.now();

    if (this.arena && this.arena.visible) {
      const t = now * 0.001;
      const data = this.arena.userData;
      if (data.rim) data.rim.material.emissiveIntensity = 1.1 + Math.sin(t * 2.1) * 0.45;
      if (data.innerRing) data.innerRing.material.opacity = 0.3 + Math.sin(t * 1.7) * 0.16;
      if (data.crest) data.crest.rotation.z = t * 0.35;
      if (data.spawnPads) {
        data.spawnPads.forEach((pad, index) => {
          pad.material.opacity = 0.28 + Math.sin(t * 2.4 + index) * 0.18;
        });
      }
    }

    // 카운트다운
    if (this.match && !this.match.running && !this.match.over && this.startAt) {
      const remain = this.startAt - Date.now();
      const seconds = Math.ceil(remain / 1000);
      if (seconds > 0 && seconds !== this.countdownShown) {
        this.countdownShown = seconds;
        this.ui.onCountdown({ seconds });
      }
      if (remain <= 0) {
        this.startAt = 0;
        this._startFight();
      }
    }

    if (!this.match || !this.match.running) {
      this._animateRemotes(delta, now);
      return;
    }

    // 위치 전송
    if (now - this.lastPoseAt >= 1000 / PVP_CONFIG.poseHz) {
      this.lastPoseAt = now;
      if (this.room && this.net) this.net.broadcast(this.room.topic, "pose", this._posePayload());
    }

    // 사망 후 자동 리스폰
    if (this.match.localDead && !this.match.over) {
      if (now - this.match.deadAt > PVP_CONFIG.respawnMs) this.respawnLocal();
    }

    // 원격 사망 리스폰 표시
    for (const remote of this.remotes.values()) {
      if (remote.dead && now > remote.deadUntil) {
        remote.dead = false;
        remote.plate.visible = true;
        remote.hp = PVP_CONFIG.maxHp;
        this._refreshPlate(remote);
      }
    }

    this._animateRemotes(delta, now);
  }

  _animateRemotes(delta, now) {
    if (!this.remotes.size) return;
    const t = now * 0.001;
    const damp = 1 - Math.exp(-13 * Math.max(0.001, delta));
    for (const remote of this.remotes.values()) {
      const pos = remote.group.position;
      pos.x += (remote.target.x - pos.x) * damp;
      pos.z += (remote.target.z - pos.z) * damp;
      pos.y += (remote.target.y - pos.y) * damp;
      if (pos.distanceTo(remote.target) > 14) pos.copy(remote.target);
      remote.yaw = lerpAngle(remote.yaw, remote.targetYaw, damp);
      remote.group.rotation.y = remote.yaw;

      const parts = remote.parts;
      if (parts) {
        const stride = remote.moving ? Math.sin(t * 9.5) * 0.5 : Math.sin(t * 2.2) * 0.06;
        parts.leftLeg.rotation.x = stride;
        parts.rightLeg.rotation.x = -stride;
        const attacking = now < remote.attackUntil;
        const swing = attacking ? Math.sin((1 - (remote.attackUntil - now) / 320) * Math.PI) : 0;
        parts.leftArm.rotation.x = -stride * 0.8 - swing * 1.4;
        parts.rightArm.rotation.x = stride * 0.8 - swing * 1.4;
        parts.torso.rotation.y = attacking ? swing * 0.3 : 0;
        parts.aura.rotation.z = t * 0.8;
        const pulse = 1 + Math.sin(t * 3.2) * 0.06;
        parts.aura.scale.setScalar(pulse);
        if (now < remote.flashUntil) {
          parts.accentMat.emissiveIntensity = 1.6;
          remote.plate.sprite.scale.set(2.8, 0.8, 1);
        } else {
          parts.accentMat.emissiveIntensity = 0.28;
          remote.plate.sprite.scale.set(2.6, 0.75, 1);
        }
      }
      if (remote.plate) {
        const fade = remote.dead ? 0 : 1;
        remote.plate.sprite.material.opacity = fade;
        if (remote.plate.sprite.material.opacity !== fade) remote.plate.sprite.material.opacity = fade;
      }
    }
  }

  /* ------------------------------------------------------------ 조회 */
  getPlayers() {
    return this._playerList();
  }

  getScores() {
    return this.room ? { ...this.room.scores } : {};
  }

  getRoomCode() {
    return this.room ? this.room.code : "";
  }

  /* ------------------------------------------------------------ 디버그 */
  debugState() {
    return {
      status: this.status,
      myId: this.identity.id,
      name: this.identity.name,
      lobby: this.lobby.size,
      queue: this.queue.active,
      room: this.room ? { code: this.room.code, host: this.room.isHost, players: this._playerList().map((p) => p.name), started: this.room.started, scores: { ...this.room.scores } } : null,
      match: this.match ? { running: this.match.running, hp: this.match.hp, dead: this.match.localDead, over: this.match.over, winner: this.match.winner } : null,
      remotes: Array.from(this.remotes.values()).map((r) => ({
        id: r.id,
        name: r.name,
        char: r.char,
        hp: r.hp,
        x: Math.round(r.group.position.x * 10) / 10,
        z: Math.round(r.group.position.z * 10) / 10,
        dead: r.dead
      }))
    };
  }
}

export const PVP = new PvPController();
export default PVP;
