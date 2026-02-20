import { v4 as uuidv4 } from 'uuid';
import { Player } from '../../../shared/types';
import { SERVER_CONFIG } from '../../../shared/constants';

export class PlayerManager {
  private players = new Map<string, Player>();
  private tokenIndex = new Map<string, string>(); // token -> playerId

  constructor() {
    setInterval(() => this.cleanup(), SERVER_CONFIG.CLEANUP_INTERVAL);
  }

  createPlayer(displayName: string): Player | { error: string } {
    const name = this.sanitize(displayName);
    if (name.length < SERVER_CONFIG.DISPLAY_NAME_MIN || name.length > SERVER_CONFIG.DISPLAY_NAME_MAX) {
      return { error: `Tên phải từ ${SERVER_CONFIG.DISPLAY_NAME_MIN}-${SERVER_CONFIG.DISPLAY_NAME_MAX} ký tự` };
    }

    const id = uuidv4();
    const token = uuidv4();
    const now = Date.now();
    const player: Player = {
      id,
      displayName: name,
      token,
      socketId: null,
      currentRoomId: null,
      stats: { wins: 0, losses: 0, gamesPlayed: 0, highestBan: 0, totalScore: 0 },
      createdAt: now,
      lastActiveAt: now,
    };

    this.players.set(id, player);
    this.tokenIndex.set(token, id);
    console.log(`[AUTH] Player created: ${name} (${id})`);
    return player;
  }

  getById(id: string): Player | undefined {
    return this.players.get(id);
  }

  getByToken(token: string): Player | undefined {
    const id = this.tokenIndex.get(token);
    return id ? this.players.get(id) : undefined;
  }

  updateSocketId(playerId: string, socketId: string | null): void {
    const player = this.players.get(playerId);
    if (player) {
      player.socketId = socketId;
      player.lastActiveAt = Date.now();
    }
  }

  setCurrentRoom(playerId: string, roomId: string | null): void {
    const player = this.players.get(playerId);
    if (player) {
      player.currentRoomId = roomId;
      player.lastActiveAt = Date.now();
    }
  }

  touch(playerId: string): void {
    const player = this.players.get(playerId);
    if (player) player.lastActiveAt = Date.now();
  }

  private sanitize(input: string): string {
    return input.replace(/<[^>]*>/g, '').trim();
  }

  private cleanup(): void {
    const now = Date.now();
    let removed = 0;
    for (const [id, player] of this.players) {
      if (now - player.lastActiveAt > SERVER_CONFIG.SESSION_TTL && !player.currentRoomId) {
        this.tokenIndex.delete(player.token);
        this.players.delete(id);
        removed++;
      }
    }
    if (removed > 0) {
      console.log(`[AUTH] Cleaned up ${removed} expired sessions`);
    }
  }
}
