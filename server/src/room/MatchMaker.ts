import { RoomManager } from './RoomManager';
import { GameRoom } from '../../../shared/types';

interface QueueEntry {
  playerId: string;
  joinedAt: number;
  timeoutHandle: ReturnType<typeof setTimeout>;
}

export class MatchMaker {
  private queue: QueueEntry[] = [];
  private roomManager: RoomManager;
  private onMatchFound: (room: GameRoom, p1Id: string, p2Id: string) => void;
  private onTimeout: (playerId: string) => void;

  constructor(
    roomManager: RoomManager,
    onMatchFound: (room: GameRoom, p1Id: string, p2Id: string) => void,
    onTimeout: (playerId: string) => void
  ) {
    this.roomManager = roomManager;
    this.onMatchFound = onMatchFound;
    this.onTimeout = onTimeout;
  }

  addToQueue(playerId: string): void {
    if (this.queue.some(e => e.playerId === playerId)) return;

    const timeoutHandle = setTimeout(() => {
      this.removeFromQueue(playerId);
      this.onTimeout(playerId);
    }, 60000);

    this.queue.push({ playerId, joinedAt: Date.now(), timeoutHandle });
    console.log(`[SOCKET] Player ${playerId} joined queue (size: ${this.queue.length})`);

    this.tryMatch();
  }

  removeFromQueue(playerId: string): boolean {
    const idx = this.queue.findIndex(e => e.playerId === playerId);
    if (idx === -1) return false;
    clearTimeout(this.queue[idx].timeoutHandle);
    this.queue.splice(idx, 1);
    console.log(`[SOCKET] Player ${playerId} left queue (size: ${this.queue.length})`);
    return true;
  }

  private tryMatch(): void {
    if (this.queue.length < 2) return;

    const p1 = this.queue.shift()!;
    const p2 = this.queue.shift()!;
    clearTimeout(p1.timeoutHandle);
    clearTimeout(p2.timeoutHandle);

    const result = this.roomManager.createRoom(p1.playerId);
    if ('error' in result) {
      console.log(`[SOCKET] Match failed: ${result.error}`);
      return;
    }

    const joinResult = this.roomManager.joinRoom(result.id, p2.playerId);
    if ('error' in joinResult) {
      console.log(`[SOCKET] Match join failed: ${joinResult.error}`);
      return;
    }

    console.log(`[SOCKET] Match found: ${p1.playerId} vs ${p2.playerId} in room ${result.code}`);
    this.onMatchFound(result, p1.playerId, p2.playerId);
  }
}
