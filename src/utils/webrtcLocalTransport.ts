import {
  CompactSignalingPayload,
  createShortId,
  decodeSignalingQr,
  encodeSignalingQr,
  LocalPeerInfo,
  SyncEnvelope,
  SyncRole
} from './localSyncProtocol';

export type WebRtcConnectionState =
  | 'idle'
  | 'creating_offer'
  | 'awaiting_answer'
  | 'joining'
  | 'showing_answer'
  | 'connecting'
  | 'connected'
  | 'failed_fallback_qr';

interface PeerSlot {
  peerId: string;
  pc: RTCPeerConnection;
  dataChannel: RTCDataChannel | null;
  liveChannel: RTCDataChannel | null;
  info: LocalPeerInfo;
  connectTimer: number | null;
  chunkBuffers: Map<string, { total: number; parts: string[]; received: number }>;
}

const MAX_SCTP_CHUNK = 14_000;
const ICE_GATHER_TIMEOUT_MS = 2_400;
const CONNECT_TIMEOUT_MS = 10_000;

export interface LocalWebRtcCallbacks {
  onEnvelope: (envelope: SyncEnvelope, fromPeerId: string) => void;
  onPeersChange: (peers: LocalPeerInfo[]) => void;
  onStateChange: (state: WebRtcConnectionState, message?: string) => void;
}

export class LocalWebRtcHub {
  private peers = new Map<string, PeerSlot>();
  private pendingLeaderSlot: PeerSlot | null = null;
  private roomId = '';
  private localPeer: LocalPeerInfo;
  private callbacks: LocalWebRtcCallbacks;
  private pingTimer: number | null = null;
  private disposed = false;

  constructor(localPeer: LocalPeerInfo, callbacks: LocalWebRtcCallbacks) {
    this.localPeer = localPeer;
    this.callbacks = callbacks;
  }

  setLocalProfile(name: string, role: SyncRole): void {
    this.localPeer = { ...this.localPeer, name, role };
  }

  getRoomId(): string {
    return this.roomId;
  }

  getConnectedPeers(): LocalPeerInfo[] {
    const out: LocalPeerInfo[] = [];
    for (const slot of this.peers.values()) {
      if (slot.dataChannel?.readyState === 'open') {
        out.push(slot.info);
      }
    }
    return out;
  }

  private isSupported(): boolean {
    return typeof window !== 'undefined' && typeof RTCPeerConnection !== 'undefined';
  }

  private waitForIceGathering(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onState);
        pc.removeEventListener('icecandidate', onCandidate);
        resolve();
      };
      const onState = () => {
        if (pc.iceGatheringState === 'complete') finish();
      };
      const onCandidate = (ev: RTCPeerConnectionIceEvent) => {
        if (!ev.candidate) finish();
      };
      const timer = window.setTimeout(finish, ICE_GATHER_TIMEOUT_MS);
      pc.addEventListener('icegatheringstatechange', onState);
      pc.addEventListener('icecandidate', onCandidate);
    });
  }

  private createPeerConnection(): RTCPeerConnection {
    // Zero STUN/TURN servers: pure local LAN / hotspot host candidates for 100% offline use
    return new RTCPeerConnection({ iceServers: [] });
  }

  private emitPeers(): void {
    if (this.disposed) return;
    this.callbacks.onPeersChange(this.getConnectedPeers());
  }

  private ensurePingLoop(): void {
    if (this.pingTimer !== null) return;
    this.pingTimer = window.setInterval(() => {
      const open = this.getConnectedPeers();
      if (open.length === 0) return;
      this.broadcast(
        {
          msgId: createShortId('ping'),
          roomId: this.roomId,
          senderId: this.localPeer.peerId,
          ts: Date.now(),
          kind: 'peer:ping',
          pingTs: Date.now()
        },
        'live'
      );
    }, 5_000);
  }

  private wireChannel(slot: PeerSlot, channel: RTCDataChannel, kind: 'data' | 'live'): void {
    if (kind === 'data') slot.dataChannel = channel;
    else slot.liveChannel = channel;

    channel.onopen = () => {
      if (this.disposed) return;
      if (slot.connectTimer !== null) {
        window.clearTimeout(slot.connectTimer);
        slot.connectTimer = null;
      }
      this.peers.set(slot.peerId, slot);
      this.ensurePingLoop();
      this.sendToPeer(
        slot.peerId,
        {
          msgId: createShortId('hello'),
          roomId: this.roomId,
          senderId: this.localPeer.peerId,
          ts: Date.now(),
          kind: 'peer:hello',
          peer: { ...this.localPeer, connectedAt: Date.now() }
        },
        'data'
      );
      this.callbacks.onStateChange('connected', 'Connexion locale établie');
      this.emitPeers();
    };

    channel.onmessage = (ev) => {
      if (this.disposed || typeof ev.data !== 'string') return;
      this.handleRawMessage(slot, ev.data);
    };

    channel.onclose = () => {
      if (this.disposed) return;
      if (kind === 'data') {
        this.peers.delete(slot.peerId);
        this.emitPeers();
        if (this.getConnectedPeers().length === 0) {
          this.callbacks.onStateChange('idle', 'Session locale déconnectée');
        }
      }
    };
  }

  private handleRawMessage(slot: PeerSlot, raw: string): void {
    // Reassemble chunked SCTP payloads
    if (raw.startsWith('MBC|')) {
      const firstSep = raw.indexOf('|', 4);
      const secondSep = firstSep > 0 ? raw.indexOf('|', firstSep + 1) : -1;
      if (firstSep > 0 && secondSep > firstSep) {
        const transferId = raw.slice(4, firstSep);
        const ratio = raw.slice(firstSep + 1, secondSep);
        const part = raw.slice(secondSep + 1);
        const [idxStr, totalStr] = ratio.split('/');
        const idx = Number(idxStr) - 1;
        const total = Number(totalStr);
        if (Number.isInteger(idx) && Number.isInteger(total) && idx >= 0 && idx < total && total <= 400) {
          let buf = slot.chunkBuffers.get(transferId);
          if (!buf) {
            buf = { total, parts: new Array<string>(total), received: 0 };
            slot.chunkBuffers.set(transferId, buf);
          }
          if (buf.parts[idx] === undefined) {
            buf.parts[idx] = part;
            buf.received++;
          }
          if (buf.received === buf.total) {
            slot.chunkBuffers.delete(transferId);
            this.handleParsedJson(slot, buf.parts.join(''));
          }
        }
      }
      return;
    }
    this.handleParsedJson(slot, raw);
  }

  private handleParsedJson(slot: PeerSlot, json: string): void {
    let env: SyncEnvelope;
    try {
      env = JSON.parse(json) as SyncEnvelope;
    } catch {
      return;
    }
    if (!env || typeof env.kind !== 'string') return;

    if (env.kind === 'peer:hello') {
      slot.info = {
        ...env.peer,
        connectedAt: slot.info.connectedAt || Date.now()
      };
      // Update map key if provisional peerId differs from real peerId
      if (slot.peerId !== env.peer.peerId) {
        this.peers.delete(slot.peerId);
        slot.peerId = env.peer.peerId;
        this.peers.set(slot.peerId, slot);
      }
      this.emitPeers();
    } else if (env.kind === 'peer:ping') {
      this.sendToPeer(
        slot.peerId,
        {
          msgId: createShortId('pong'),
          roomId: this.roomId,
          senderId: this.localPeer.peerId,
          ts: Date.now(),
          kind: 'peer:pong',
          pingTs: env.pingTs
        },
        'live'
      );
      return;
    } else if (env.kind === 'peer:pong') {
      const rtt = Math.max(0, Date.now() - env.pingTs);
      slot.info = { ...slot.info, latencyMs: Math.round(rtt / 2) };
      this.emitPeers();
      return;
    }

    // Star-topology relay: Leader forwards non-handshake messages to all other peers
    if (this.localPeer.role === 'leader' && (env.kind === 'stage:cue' || env.kind === 'projection:state' || env.kind === 'data:delta')) {
      const channelKind = env.kind === 'data:delta' ? 'data' : 'live';
      for (const other of this.peers.values()) {
        if (other.peerId !== slot.peerId && other.dataChannel?.readyState === 'open') {
          this.sendToPeer(other.peerId, env, channelKind);
        }
      }
    }

    this.callbacks.onEnvelope(env, slot.peerId);
  }

  /**
   * Étape 1 (Leader) : crée une nouvelle offre WebRTC compressée en QR code.
   */
  async createOfferQr(): Promise<string> {
    if (!this.isSupported()) {
      this.callbacks.onStateChange('failed_fallback_qr', 'WebRTC non disponible sur ce navigateur. Utilisez QR animé ou fichier.');
      throw new Error('WebRTC non supporté');
    }

    this.cancelPendingOffer();
    if (!this.roomId) this.roomId = createShortId('rm').slice(0, 12);

    this.callbacks.onStateChange('creating_offer', 'Préparation de l’invitation locale...');
    const pc = this.createPeerConnection();
    const provisionalId = createShortId('peer');
    const slot: PeerSlot = {
      peerId: provisionalId,
      pc,
      dataChannel: null,
      liveChannel: null,
      info: { peerId: provisionalId, name: 'Nouvel appareil', role: 'musician', connectedAt: Date.now() },
      connectTimer: null,
      chunkBuffers: new Map()
    };

    const dataCh = pc.createDataChannel('sync-data', { ordered: true });
    const liveCh = pc.createDataChannel('sync-live', { ordered: false, maxRetransmits: 0 });
    this.wireChannel(slot, dataCh, 'data');
    this.wireChannel(slot, liveCh, 'live');

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        if (slot.dataChannel?.readyState !== 'open') {
          this.handleConnectFailure(slot);
        }
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.waitForIceGathering(pc);

    const localSdp = pc.localDescription?.sdp || '';
    if (!localSdp) {
      pc.close();
      this.callbacks.onStateChange('failed_fallback_qr', 'Impossible de générer la session locale.');
      throw new Error('SDP local vide');
    }

    this.pendingLeaderSlot = slot;
    this.callbacks.onStateChange('awaiting_answer', 'Faites scanner ce QR par le participant, puis scannez sa réponse.');

    const payload: CompactSignalingPayload = {
      v: 1,
      t: 'o',
      r: this.roomId,
      p: this.localPeer.peerId,
      n: this.localPeer.name,
      rl: 'leader',
      s: localSdp
    };
    return encodeSignalingQr(payload);
  }

  /**
   * Étape 2 (Participant / Régie) : lit le QR d'offre du Leader et produit son QR de réponse.
   */
  async acceptOfferAndCreateAnswerQr(rawOfferQr: string): Promise<string> {
    if (!this.isSupported()) {
      this.callbacks.onStateChange('failed_fallback_qr', 'WebRTC non disponible sur ce navigateur.');
      throw new Error('WebRTC non supporté');
    }

    const offer = await decodeSignalingQr(rawOfferQr);
    if (offer.t !== 'o') throw new Error('Ce QR code n’est pas une invitation de salon.');

    this.disconnectAll();
    this.roomId = offer.r;
    this.callbacks.onStateChange('joining', 'Création de la réponse locale...');

    const pc = this.createPeerConnection();
    const slot: PeerSlot = {
      peerId: offer.p,
      pc,
      dataChannel: null,
      liveChannel: null,
      info: { peerId: offer.p, name: offer.n, role: 'leader', connectedAt: Date.now() },
      connectTimer: null,
      chunkBuffers: new Map()
    };

    pc.ondatachannel = (ev) => {
      if (ev.channel.label === 'sync-live') {
        this.wireChannel(slot, ev.channel, 'live');
      } else {
        this.wireChannel(slot, ev.channel, 'data');
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        if (slot.dataChannel?.readyState !== 'open') {
          this.handleConnectFailure(slot);
        }
      }
    };

    await pc.setRemoteDescription({ type: 'offer', sdp: offer.s });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitForIceGathering(pc);

    const answerSdp = pc.localDescription?.sdp || '';
    if (!answerSdp) {
      pc.close();
      this.callbacks.onStateChange('failed_fallback_qr', 'Impossible de créer la réponse locale.');
      throw new Error('SDP réponse vide');
    }

    slot.connectTimer = window.setTimeout(() => {
      if (slot.dataChannel?.readyState !== 'open') {
        this.handleConnectFailure(slot);
      }
    }, CONNECT_TIMEOUT_MS + 10_000);

    this.peers.set(slot.peerId, slot);
    this.callbacks.onStateChange('showing_answer', 'Présentez ce QR au Leader pour finaliser la connexion.');

    const payload: CompactSignalingPayload = {
      v: 1,
      t: 'a',
      r: this.roomId,
      p: this.localPeer.peerId,
      n: this.localPeer.name,
      rl: this.localPeer.role === 'regie' ? 'regie' : 'musician',
      s: answerSdp
    };
    return encodeSignalingQr(payload);
  }

  /**
   * Étape 3 (Leader) : scanne le QR de réponse d'un Participant pour ouvrir le DataChannel direct.
   */
  async finalizeWithAnswerQr(rawAnswerQr: string): Promise<void> {
    const slot = this.pendingLeaderSlot;
    if (!slot) throw new Error('Aucune invitation en attente. Créez d’abord un salon.');

    const answer = await decodeSignalingQr(rawAnswerQr);
    if (answer.t !== 'a') throw new Error('Ce QR code n’est pas une réponse de participant.');
    if (answer.r !== this.roomId) throw new Error('Ce participant appartient à un autre salon.');

    slot.peerId = answer.p;
    slot.info = { peerId: answer.p, name: answer.n, role: answer.rl, connectedAt: Date.now() };
    this.pendingLeaderSlot = null;
    this.peers.set(slot.peerId, slot);

    this.callbacks.onStateChange('connecting', 'Établissement du lien direct local...');
    slot.connectTimer = window.setTimeout(() => {
      if (slot.dataChannel?.readyState !== 'open') {
        this.handleConnectFailure(slot);
      }
    }, CONNECT_TIMEOUT_MS);

    await slot.pc.setRemoteDescription({ type: 'answer', sdp: answer.s });
  }

  private handleConnectFailure(slot: PeerSlot): void {
    if (slot.connectTimer !== null) {
      window.clearTimeout(slot.connectTimer);
      slot.connectTimer = null;
    }
    try {
      slot.pc.close();
    } catch {}
    this.peers.delete(slot.peerId);
    this.emitPeers();
    if (this.getConnectedPeers().length === 0) {
      this.callbacks.onStateChange(
        'failed_fallback_qr',
        'Lien direct bloqué (hotspot isolé ou sans Wi-Fi local). Utilisez l’onglet QR animé ou Fichier .melobook.'
      );
    }
  }

  cancelPendingOffer(): void {
    if (this.pendingLeaderSlot) {
      try {
        this.pendingLeaderSlot.pc.close();
      } catch {}
      this.pendingLeaderSlot = null;
    }
  }

  private sendRaw(channel: RTCDataChannel, json: string): void {
    if (channel.readyState !== 'open') return;
    if (json.length <= MAX_SCTP_CHUNK) {
      try {
        channel.send(json);
      } catch {}
      return;
    }
    const transferId = createShortId('tr').slice(0, 10);
    const total = Math.ceil(json.length / MAX_SCTP_CHUNK);
    for (let i = 0; i < total; i++) {
      const part = json.slice(i * MAX_SCTP_CHUNK, (i + 1) * MAX_SCTP_CHUNK);
      try {
        channel.send(`MBC|${transferId}|${i + 1}/${total}|${part}`);
      } catch {
        break;
      }
    }
  }

  sendToPeer(peerId: string, envelope: SyncEnvelope, kind: 'data' | 'live' = 'data'): void {
    const slot = this.peers.get(peerId);
    if (!slot) return;
    const ch = kind === 'live' && slot.liveChannel?.readyState === 'open' ? slot.liveChannel : slot.dataChannel;
    if (!ch || ch.readyState !== 'open') return;
    this.sendRaw(ch, JSON.stringify(envelope));
  }

  broadcast(envelope: SyncEnvelope, kind: 'data' | 'live' = 'data'): void {
    const json = JSON.stringify(envelope);
    for (const slot of this.peers.values()) {
      const ch = kind === 'live' && slot.liveChannel?.readyState === 'open' ? slot.liveChannel : slot.dataChannel;
      if (ch && ch.readyState === 'open') {
        this.sendRaw(ch, json);
      }
    }
  }

  disconnectAll(): void {
    this.cancelPendingOffer();
    for (const slot of this.peers.values()) {
      if (slot.connectTimer !== null) window.clearTimeout(slot.connectTimer);
      try {
        slot.dataChannel?.close();
        slot.liveChannel?.close();
        slot.pc.close();
      } catch {}
    }
    this.peers.clear();
    this.roomId = '';
    if (!this.disposed) {
      this.callbacks.onPeersChange([]);
      this.callbacks.onStateChange('idle', 'Hors session locale');
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.disconnectAll();
  }
}
