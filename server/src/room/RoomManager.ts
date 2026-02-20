import { v4 as uuidv4 } from 'uuid';
import { GameRoom } from '../../../shared/types';
import { SERVER_CONFIG } from '../../../shared/constants';

export class RoomManager {
  private rooms = new Map<string, GameRoom>();
  private codeIndex = new Map<string, string>(); // code -> roomId

  createRoom(player1Id: string): GameRoom | { error: string } {
    if (this.rooms.size >= SERVER_CONFIG.MAX_ROOMS) {
      return { error: 'Đã đạt giới hạn phòng. Vui lòng thử lại sau.' };
    }

    const id = uuidv4();
    const code = this.generateCode();

    const room: GameRoom = {
      id,
      code,
      players: [player1Id, null],
      readyState: [false, false],
      state: 'waiting',
      gameState: null,
      createdAt: Date.now(),
    };

    this.rooms.set(id, room);
    this.codeIndex.set(code, id);
    console.log(`[ROOM] Created room ${code} (${id}) by player ${player1Id}`);
    return room;
  }

  createSinglePlayerRoom(playerId: string, options?: { sandbox?: boolean }): GameRoom | { error: string } {
    if (this.rooms.size >= SERVER_CONFIG.MAX_ROOMS) {
      return { error: 'Đã đạt giới hạn phòng. Vui lòng thử lại sau.' };
    }

    const id = uuidv4();
    const code = this.generateCode();

    const room: GameRoom = {
      id,
      code,
      players: [playerId, '__bot__'],
      readyState: [true, true],
      state: 'waiting',
      gameState: null,
      createdAt: Date.now(),
      singlePlayer: true,
      sandbox: options?.sandbox || false,
    };

    this.rooms.set(id, room);
    this.codeIndex.set(code, id);
    console.log(`[ROOM] Created single-player room ${code} (${id}) by player ${playerId}`);
    return room;
  }

  getById(id: string): GameRoom | undefined {
    return this.rooms.get(id);
  }

  getByCode(code: string): GameRoom | undefined {
    const id = this.codeIndex.get(code.toUpperCase());
    return id ? this.rooms.get(id) : undefined;
  }

  joinRoom(roomId: string, playerId: string): GameRoom | { error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { error: 'Phòng không tồn tại' };
    if (room.state !== 'waiting') return { error: 'Phòng đã bắt đầu' };
    if (room.players[1] !== null) return { error: 'Phòng đã đầy' };
    if (room.players[0] === playerId) return { error: 'Bạn đã trong phòng' };

    room.players[1] = playerId;
    console.log(`[ROOM] Player ${playerId} joined room ${room.code}`);
    return room;
  }

  leaveRoom(roomId: string, playerId: string): { room: GameRoom; playerIndex: number } | { error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { error: 'Phòng không tồn tại' };

    const idx = room.players.indexOf(playerId);
    if (idx === -1) return { error: 'Bạn không trong phòng' };

    if (room.state === 'playing') {
      return { room, playerIndex: idx };
    }

    room.players[idx] = null as any;
    room.readyState[idx] = false;

    // If room empty, delete it
    if (room.players[0] === null && room.players[1] === null) {
      this.deleteRoom(roomId);
    } else if (idx === 0 && room.players[1]) {
      // Promote player 2 to player 1
      room.players[0] = room.players[1];
      room.readyState[0] = room.readyState[1];
      room.players[1] = null;
      room.readyState[1] = false;
    }

    console.log(`[ROOM] Player ${playerId} left room ${room.code}`);
    return { room, playerIndex: idx };
  }

  setReady(roomId: string, playerId: string, ready: boolean): GameRoom | { error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { error: 'Phòng không tồn tại' };
    const idx = room.players.indexOf(playerId);
    if (idx === -1) return { error: 'Bạn không trong phòng' };

    room.readyState[idx] = ready;
    return room;
  }

  areBothReady(room: GameRoom): boolean {
    return room.players[0] !== null && room.players[1] !== null
      && room.readyState[0] && room.readyState[1];
  }

  setGameState(roomId: string, state: 'playing' | 'finished'): void {
    const room = this.rooms.get(roomId);
    if (room) room.state = state;
  }

  deleteRoom(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (room) {
      this.codeIndex.delete(room.code);
      this.rooms.delete(roomId);
      console.log(`[ROOM] Deleted room ${room.code}`);
    }
  }

  private generateCode(): string {
    const chars = SERVER_CONFIG.ROOM_CODE_CHARS;
    let code: string;
    do {
      code = '';
      for (let i = 0; i < SERVER_CONFIG.ROOM_CODE_LENGTH; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
    } while (this.codeIndex.has(code));
    return code;
  }
}
