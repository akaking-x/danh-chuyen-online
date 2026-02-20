import { Socket } from 'socket.io';
import { PlayerManager } from '../player/PlayerManager';

export function authMiddleware(playerManager: PlayerManager) {
  return (socket: Socket, next: (err?: Error) => void) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error('Token không được cung cấp'));
    }

    const player = playerManager.getByToken(token);
    if (!player) {
      return next(new Error('Token không hợp lệ'));
    }

    (socket as any).playerId = player.id;
    (socket as any).player = player;
    playerManager.updateSocketId(player.id, socket.id);
    console.log(`[AUTH] Socket authenticated: ${player.displayName} (${player.id})`);
    next();
  };
}
