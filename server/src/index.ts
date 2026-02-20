import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { SERVER_CONFIG } from '../../shared/constants';
import { PlayerManager } from './player/PlayerManager';
import { RoomManager } from './room/RoomManager';
import { authMiddleware } from './socket/middleware';
import { setupSocketHandlers } from './socket/handler';

const app = express();
const httpServer = createServer(app);

app.use(cors({ origin: [...SERVER_CONFIG.CORS_ORIGINS] }));
app.use(express.json());

// Serve static client build
// In dev (tsx): __dirname = server/src/ → ../../client/dist
// In prod (tsc): __dirname = server/dist/server/src/ → ../../../../client/dist
const isProd = __dirname.includes('dist');
const clientDist = isProd
  ? path.join(__dirname, '../../../../client/dist')
  : path.join(__dirname, '../../client/dist');
app.use(express.static(clientDist, {
  cacheControl: false,
  etag: false,
  lastModified: false,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  },
}));

// Managers
const playerManager = new PlayerManager();
const roomManager = new RoomManager();

// Socket.IO
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

io.use(authMiddleware(playerManager));
setupSocketHandlers(io, playerManager, roomManager);

// API
app.post('/api/quick-join', (req, res) => {
  const { displayName } = req.body;
  if (!displayName) {
    res.status(400).json({ error: 'Vui lòng nhập tên', code: 'MISSING_NAME' });
    return;
  }

  const result = playerManager.createPlayer(displayName);
  if ('error' in result) {
    res.status(400).json({ error: result.error, code: 'INVALID_NAME' });
    return;
  }

  res.json({
    token: result.token,
    playerId: result.id,
    displayName: result.displayName,
  });
});

// Validate token for auto-reconnect
app.get('/api/validate-token', (req, res) => {
  const token = req.query.token as string;
  if (!token) {
    res.json({ valid: false });
    return;
  }

  const player = playerManager.getByToken(token);
  if (!player) {
    res.json({ valid: false });
    return;
  }

  res.json({
    valid: true,
    playerId: player.id,
    displayName: player.displayName,
    inGame: !!(player.currentRoomId),
  });
});

// SPA fallback
app.get('*', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(clientDist, 'index.html'));
});

httpServer.listen(SERVER_CONFIG.PORT, () => {
  console.log(`[SERVER] Đánh Chuyền Online running on port ${SERVER_CONFIG.PORT}`);
});
