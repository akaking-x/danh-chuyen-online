import { socketClient } from '../socket/SocketClient';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

class VoiceChatManager {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteAudio: HTMLAudioElement;
  private _micOn = false;
  private _connected = false;
  private pendingCandidates: RTCIceCandidateInit[] = [];

  constructor() {
    this.remoteAudio = document.createElement('audio');
    this.remoteAudio.autoplay = true;

    socketClient.on(SERVER_EVENTS.VOICE_OFFER, (data: { sdp: any }) => this.handleOffer(data));
    socketClient.on(SERVER_EVENTS.VOICE_ANSWER, (data: { sdp: any }) => this.handleAnswer(data));
    socketClient.on(SERVER_EVENTS.VOICE_ICE, (data: { candidate: any }) => this.handleIce(data));
  }

  get micOn() { return this._micOn; }
  get connected() { return this._connected; }

  async toggleMic(): Promise<boolean> {
    if (this._micOn) {
      this.disableMic();
      return false;
    }
    return this.enableMic();
  }

  private async enableMic(): Promise<boolean> {
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this._micOn = true;

      if (!this.pc) {
        // First time — create connection and send offer
        await this.createConnection(true);
      } else {
        // Connection exists — replace sender track
        const sender = this.pc.getSenders().find(s => s.track?.kind === 'audio' || !s.track);
        if (sender) {
          await sender.replaceTrack(this.localStream.getAudioTracks()[0]);
        } else {
          this.localStream.getTracks().forEach(t => this.pc!.addTrack(t, this.localStream!));
        }
      }
      return true;
    } catch (e) {
      console.error('[VOICE] Mic permission denied:', e);
      this._micOn = false;
      return false;
    }
  }

  private disableMic(): void {
    if (this.localStream) {
      this.localStream.getTracks().forEach(t => t.stop());
      this.localStream = null;
    }
    if (this.pc) {
      const sender = this.pc.getSenders().find(s => s.track?.kind === 'audio');
      if (sender) sender.replaceTrack(null);
    }
    this._micOn = false;
  }

  private async createConnection(isInitiator: boolean): Promise<void> {
    this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    this.pc.onicecandidate = (e) => {
      if (e.candidate) {
        socketClient.emit(CLIENT_EVENTS.VOICE_ICE, { candidate: e.candidate.toJSON() });
      }
    };

    this.pc.ontrack = (e) => {
      this.remoteAudio.srcObject = e.streams[0] || new MediaStream([e.track]);
      this._connected = true;
    };

    this.pc.onconnectionstatechange = () => {
      const state = this.pc?.connectionState;
      this._connected = state === 'connected';
    };

    if (this.localStream) {
      this.localStream.getTracks().forEach(t => this.pc!.addTrack(t, this.localStream!));
    } else {
      // Add transceiver for bidirectional audio even without local mic
      this.pc.addTransceiver('audio', { direction: 'sendrecv' });
    }

    if (isInitiator) {
      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      socketClient.emit(CLIENT_EVENTS.VOICE_OFFER, { sdp: this.pc.localDescription!.toJSON() });
    }
  }

  private async handleOffer(data: { sdp: any }): Promise<void> {
    try {
      if (!this.pc) {
        await this.createConnection(false);
      }
      await this.pc!.setRemoteDescription(new RTCSessionDescription(data.sdp));

      for (const c of this.pendingCandidates) {
        await this.pc!.addIceCandidate(new RTCIceCandidate(c));
      }
      this.pendingCandidates = [];

      const answer = await this.pc!.createAnswer();
      await this.pc!.setLocalDescription(answer);
      socketClient.emit(CLIENT_EVENTS.VOICE_ANSWER, { sdp: this.pc!.localDescription!.toJSON() });
    } catch (e) {
      console.error('[VOICE] Error handling offer:', e);
    }
  }

  private async handleAnswer(data: { sdp: any }): Promise<void> {
    try {
      if (this.pc) {
        await this.pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        for (const c of this.pendingCandidates) {
          await this.pc.addIceCandidate(new RTCIceCandidate(c));
        }
        this.pendingCandidates = [];
      }
    } catch (e) {
      console.error('[VOICE] Error handling answer:', e);
    }
  }

  private async handleIce(data: { candidate: any }): Promise<void> {
    try {
      if (this.pc && this.pc.remoteDescription) {
        await this.pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      } else {
        this.pendingCandidates.push(data.candidate);
      }
    } catch (e) {
      console.error('[VOICE] Error handling ICE:', e);
    }
  }

  endCall(): void {
    this.disableMic();
    this.pc?.close();
    this.pc = null;
    this._connected = false;
    this.pendingCandidates = [];
    this.remoteAudio.srcObject = null;
  }
}

export const voiceChat = new VoiceChatManager();
