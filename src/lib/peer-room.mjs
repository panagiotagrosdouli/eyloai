// A small video room that needs no media server: browsers connect to each other directly
// and use a private Supabase Realtime topic only to find one another. It offers the part of
// the LiveKit interface that MeetingRoom uses, so the interface stays the same with either.

const ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
// Everyone sends to everyone, so a home connection stays comfortable up to about six people.
export const PEER_ROOM_LIMIT = 6;
const CONNECT_DEADLINE_MS = 25_000;

export const RoomEvent = Object.freeze({
  TrackSubscribed: 'trackSubscribed', TrackUnsubscribed: 'trackUnsubscribed',
  ParticipantConnected: 'participantConnected', ParticipantDisconnected: 'participantDisconnected',
  LocalTrackPublished: 'localTrackPublished', LocalTrackUnpublished: 'localTrackUnpublished',
  ConnectionStateChanged: 'connectionStateChanged', Reconnecting: 'reconnecting', Reconnected: 'reconnected',
  DataReceived: 'dataReceived', RoomEnded: 'roomEnded', PeerUnreachable: 'peerUnreachable',
});
export const Track = Object.freeze({ Source: Object.freeze({ Microphone: 'microphone', Camera: 'camera', ScreenShare: 'screen_share' }) });
// Every connection carries these three lanes in this order from the start. Turning a camera
// on or off swaps the track inside its lane, so a running call never has to renegotiate.
const LANES = [Track.Source.Microphone, Track.Source.Camera, Track.Source.ScreenShare];

const wrapTrack = mediaStreamTrack => {
  const stream = new MediaStream([mediaStreamTrack]);
  const attached = new Set();
  return {
    mediaStreamTrack,
    attach(element) {
      attached.add(element);
      if (element.srcObject !== stream) { element.srcObject = stream; element.play?.()?.catch?.(() => {}); }
      return element;
    },
    // The interface detaches and attaches again on every change. Waiting a moment avoids a black flash.
    detach(element) {
      attached.delete(element);
      setTimeout(() => { if (!attached.has(element) && element.srcObject === stream) element.srcObject = null; });
      return element;
    },
  };
};

class Participant {
  constructor(identity, name) { this.identity = identity; this.sid = identity; this.name = name; this.tracks = new Map(); }
  getTrackPublication(source) { const track = this.tracks.get(source); return track ? { source, track } : undefined; }
}

/** @param {{ client: any, name?: string, peerConnection?: any, mediaDevices?: any }} options */
export function createPeerSdk({ client, name = 'Participant', peerConnection = globalThis.RTCPeerConnection, mediaDevices = globalThis.navigator?.mediaDevices }) {
  class Room {
    constructor() {
      this.id = globalThis.crypto.randomUUID();
      this.remoteParticipants = new Map();
      this.peers = new Map();
      this.listeners = new Map();
      this.closed = false;
      this.queue = Promise.resolve();
      const local = new Participant(this.id, name);
      this.localParticipant = Object.assign(local, {
        setMicrophoneEnabled: (enabled, options) => this.setSource(Track.Source.Microphone, enabled, options),
        setCameraEnabled: (enabled, options) => this.setSource(Track.Source.Camera, enabled, options),
        setScreenShareEnabled: enabled => this.setSource(Track.Source.ScreenShare, enabled),
        publishData: async (data, { topic = '' } = {}) => {
          const text = JSON.stringify({ topic, data: new TextDecoder().decode(data) });
          for (const peer of this.peers.values()) {
            if (peer.channel?.readyState === 'open') peer.channel.send(text);
            // Someone who is still joining gets the message as soon as their line opens.
            else if (peer.channel?.readyState === 'connecting' && peer.waiting.length < 100) peer.waiting.push(text);
          }
        },
      });
    }

    on(event, listener) { this.listeners.set(event, [...(this.listeners.get(event) || []), listener]); return this; }
    emit(event, ...values) { for (const listener of this.listeners.get(event) || []) listener(...values); }
    signal(type, body = {}) { return this.channel?.send({ type: 'broadcast', event: 'signal', payload: { type, from: this.id, name, ...body } }); }

    async connect(_serverUrl, topic) {
      if (typeof peerConnection !== 'function') throw new Error('This browser does not support video calls.');
      this.channel = client.channel(topic, { config: { broadcast: { self: false, ack: false } } });
      this.channel.on('broadcast', { event: 'signal' }, message => {
        // One at a time: a network candidate must wait for the description before it.
        this.queue = this.queue.then(() => this.receive(message.payload)).catch(() => {});
      });
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('The meeting could not be reached. Check your connection and retry.')), 15_000);
        this.channel.subscribe(status => {
          if (status === 'SUBSCRIBED') { clearTimeout(timer); resolve(undefined); }
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(timer); reject(new Error('The meeting could not be reached. Check your connection and retry.')); }
        });
      });
      if (this.closed) return;
      this.leave = () => this.disconnect();
      globalThis.addEventListener?.('pagehide', this.leave);
      this.emit(RoomEvent.ConnectionStateChanged, 'connected');
      await this.signal('hello');
    }

    async receive(message) {
      if (this.closed || typeof message?.from !== 'string' || message.from.length > 64 || message.from === this.id) return;
      const { type, from } = message;
      if (message.to && message.to !== this.id) return;
      if (type === 'end') return this.emit(RoomEvent.RoomEnded);
      if (type === 'bye') return this.dropPeer(from);
      if (type === 'full') { this.disconnect(); return this.emit(RoomEvent.ConnectionStateChanged, 'full'); }
      if (type === 'hello') {
        if (this.peers.has(from)) return undefined;
        if (this.peers.size >= PEER_ROOM_LIMIT - 1) return this.signal('full', { to: from });
        this.addPeer(from, message.name);
        await this.signal('welcome', { to: from });
        return this.offer(this.peers.get(from));
      }
      if (type === 'welcome') {
        if (this.peers.has(from)) return undefined;
        this.addPeer(from, message.name);
        return this.offer(this.peers.get(from));
      }
      const peer = this.peers.get(from);
      if (!peer) return undefined;
      if (type === 'sources') { this.setPeerSources(peer, message.sources); return this.refreshTracks(peer); }
      if (type === 'restart') return this.offer(peer, { iceRestart: true });
      if (type === 'candidate') return peer.connection.addIceCandidate(message.candidate);
      if (type === 'description') return this.acceptDescription(peer, message.description, message.sources);
      return undefined;
    }

    // Exactly one side of each pair calls, so two people can never call each other at once.
    async offer(peer, options = {}) {
      if (!peer || this.id < peer.id) return;
      const { connection } = peer;
      if (!peer.lanes.length) {
        peer.lanes = LANES.map(source => connection.addTransceiver(source === Track.Source.Microphone ? 'audio' : 'video', { direction: 'sendrecv' }));
        await this.fillLanes(peer);
      }
      await connection.setLocalDescription(await connection.createOffer(options));
      await this.signal('description', { to: peer.id, description: connection.localDescription, sources: this.localSources() });
    }

    async acceptDescription(peer, description, sources) {
      const { connection } = peer;
      const expected = this.id < peer.id ? 'offer' : 'answer';
      if (description?.type !== expected) return;
      await connection.setRemoteDescription(description);
      this.setPeerSources(peer, sources);
      if (expected === 'offer') {
        peer.lanes = connection.getTransceivers().slice(0, LANES.length);
        for (const lane of peer.lanes) lane.direction = 'sendrecv';
        await this.fillLanes(peer);
        await connection.setLocalDescription(await connection.createAnswer());
        await this.signal('description', { to: peer.id, description: connection.localDescription, sources: this.localSources() });
      }
      this.refreshTracks(peer);
    }

    fillLanes(peer) {
      return Promise.all(peer.lanes.map((lane, index) => lane.sender.replaceTrack(this.localParticipant.tracks.get(LANES[index])?.mediaStreamTrack || null)));
    }

    setPeerSources(peer, sources) { if (Array.isArray(sources)) peer.sources = new Set(sources.filter(source => LANES.includes(source))); }

    addPeer(id, remoteName) {
      const connection = new peerConnection({ iceServers: ICE_SERVERS });
      const participant = new Participant(id, String(remoteName || 'Participant').slice(0, 80));
      const peer = { id, connection, participant, sources: new Set(), lanes: [], channel: null, waiting: [], timer: null };
      this.peers.set(id, peer);
      this.remoteParticipants.set(id, participant);
      peer.channel = connection.createDataChannel('eylo', { negotiated: true, id: 0 });
      peer.channel.onopen = () => { for (const text of peer.waiting.splice(0)) peer.channel.send(text); };
      peer.channel.onmessage = event => {
        try {
          const { topic, data } = JSON.parse(event.data);
          if (typeof data === 'string' && data.length <= 8000) this.emit(RoomEvent.DataReceived, new TextEncoder().encode(data), participant, undefined, topic);
        } catch { /* Ignore malformed peer data. */ }
      };
      connection.onicecandidate = event => { if (event.candidate) void this.signal('candidate', { to: id, candidate: event.candidate }); };
      connection.onconnectionstatechange = () => {
        if (connection.connectionState === 'connected') { clearTimeout(peer.timer); peer.timer = null; }
        if (connection.connectionState === 'failed') {
          this.watch(peer);
          void (this.id < id ? this.signal('restart', { to: id }) : this.offer(peer, { iceRestart: true }))?.catch?.(() => {});
        }
        if (connection.connectionState === 'closed') this.dropPeer(id);
      };
      this.watch(peer);
      this.emit(RoomEvent.ParticipantConnected, participant);
      return peer;
    }

    watch(peer) {
      if (peer.timer) return;
      peer.timer = setTimeout(() => {
        peer.timer = null;
        if (!this.closed && this.peers.get(peer.id) === peer && peer.connection.connectionState !== 'connected') this.emit(RoomEvent.PeerUnreachable, peer.participant);
      }, CONNECT_DEADLINE_MS);
    }

    localSources() { return [...this.localParticipant.tracks.keys()]; }

    // A lane always has a track, so the sender says which lanes carry something.
    refreshTracks(peer) {
      const next = new Map();
      LANES.forEach((source, index) => {
        const track = peer.lanes[index]?.receiver.track;
        if (!track || !peer.sources.has(source)) return;
        const current = peer.participant.tracks.get(source);
        next.set(source, current?.mediaStreamTrack === track ? current : wrapTrack(track));
      });
      peer.participant.tracks = next;
      this.emit(RoomEvent.TrackSubscribed);
    }

    async setSource(source, enabled, options = {}) {
      const { tracks } = this.localParticipant;
      const previous = tracks.get(source);
      if (!enabled) {
        if (!previous) return;
        previous.mediaStreamTrack.stop();
        tracks.delete(source);
        await this.updateLane(source);
        this.emit(RoomEvent.LocalTrackUnpublished, { source });
        return;
      }
      if (previous && !options?.deviceId) return;
      if (!mediaDevices) throw new Error('This browser does not allow camera or microphone access here.');
      const device = options?.deviceId ? { deviceId: { exact: options.deviceId } } : true;
      const stream = source === Track.Source.ScreenShare ? await mediaDevices.getDisplayMedia({ video: true })
        : await mediaDevices.getUserMedia(source === Track.Source.Camera
          ? { video: { ...(device === true ? {} : device), width: { ideal: 960 }, height: { ideal: 540 } } }
          : { audio: { ...(device === true ? {} : device), echoCancellation: true, noiseSuppression: true } });
      const [mediaStreamTrack] = stream.getTracks();
      if (this.closed) { mediaStreamTrack.stop(); return; }
      previous?.mediaStreamTrack.stop();
      tracks.set(source, wrapTrack(mediaStreamTrack));
      if (source === Track.Source.ScreenShare) mediaStreamTrack.onended = () => { void this.setSource(source, false); };
      await this.updateLane(source);
      this.emit(RoomEvent.LocalTrackPublished, { source });
    }

    async updateLane(source) {
      const track = this.localParticipant.tracks.get(source)?.mediaStreamTrack || null;
      await Promise.all([...this.peers.values()].map(async peer => {
        await peer.lanes[LANES.indexOf(source)]?.sender.replaceTrack(track);
        await this.signal('sources', { to: peer.id, sources: this.localSources() });
      }));
    }

    dropPeer(id) {
      const peer = this.peers.get(id);
      if (!peer) return;
      clearTimeout(peer.timer);
      this.peers.delete(id);
      this.remoteParticipants.delete(id);
      peer.connection.onconnectionstatechange = null;
      peer.connection.close();
      this.emit(RoomEvent.ParticipantDisconnected, peer.participant);
    }

    /** Asks everyone to check whether the host closed the meeting. */
    announceEnd() { return this.signal('end'); }

    disconnect() {
      if (this.closed) return;
      this.closed = true;
      if (this.leave) globalThis.removeEventListener?.('pagehide', this.leave);
      const { channel } = this;
      void Promise.resolve(this.signal('bye')).catch(() => {}).finally(() => { if (channel) void client.removeChannel(channel); });
      for (const track of this.localParticipant.tracks.values()) track.mediaStreamTrack.stop();
      for (const id of [...this.peers.keys()]) this.dropPeer(id);
      this.emit(RoomEvent.ConnectionStateChanged, 'disconnected');
    }
  }
  return { Room, RoomEvent, Track };
}
