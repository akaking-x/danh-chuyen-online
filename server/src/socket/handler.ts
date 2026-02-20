import { Server, Socket } from 'socket.io';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events';
import { TIMING_CONFIG, SERVER_CONFIG, getBanConfig, AUGMENT_CONFIG, AUGMENT_DEFINITIONS } from '../../../shared/constants';
import { PlayerManager } from '../player/PlayerManager';
import { RoomManager } from '../room/RoomManager';
import { MatchMaker } from '../room/MatchMaker';
import { GameLogic } from '../game/GameLogic';
import type { GameRoom, GameState, AugmentId } from '../../../shared/types';

// Score drain intervals per room
const scoreDrainTimers = new Map<string, ReturnType<typeof setInterval>>();
// Moving target intervals per room
const movingTargetTimers = new Map<string, ReturnType<typeof setInterval>>();

// Per-room game logic instances
const gameInstances = new Map<string, GameLogic>();
// Disconnect timers
const disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
// Rate limiting
const rateLimits = new Map<string, { count: number; resetAt: number }>();
// Phase auto-fail timers (one per room)
const phaseTimers = new Map<string, ReturnType<typeof setTimeout>>();
// OanTuTi PvP state: roomId → { choices, timeout }
const oanTuTiState = new Map<string, {
  choices: Record<string, 'keo' | 'bua' | 'bao'>;
  timer: ReturnType<typeof setTimeout>;
}>();

function getPlayerId(socket: Socket): string {
  return (socket as any).playerId;
}

function rateLimit(socketId: string): boolean {
  const now = Date.now();
  let entry = rateLimits.get(socketId);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + 1000 };
    rateLimits.set(socketId, entry);
  }
  entry.count++;
  return entry.count > SERVER_CONFIG.RATE_LIMIT_PER_SEC;
}

function clearPhaseTimer(roomId: string): void {
  const timer = phaseTimers.get(roomId);
  if (timer) {
    clearTimeout(timer);
    phaseTimers.delete(roomId);
  }
  // Also clear score drain and moving target intervals
  const drainTimer = scoreDrainTimers.get(roomId);
  if (drainTimer) {
    clearInterval(drainTimer);
    scoreDrainTimers.delete(roomId);
  }
  const mtTimer = movingTargetTimers.get(roomId);
  if (mtTimer) {
    clearInterval(mtTimer);
    movingTargetTimers.delete(roomId);
  }
}

function setPhaseTimer(roomId: string, callback: () => void, delay: number): void {
  clearPhaseTimer(roomId);
  phaseTimers.set(roomId, setTimeout(() => {
    phaseTimers.delete(roomId);
    callback();
  }, delay));
}

function getOpponentSocketId(room: GameRoom, playerId: string, playerManager: PlayerManager): string | null {
  const opponentId = room.players.find(id => id !== null && id !== playerId);
  if (!opponentId) return null;
  const opponent = playerManager.getById(opponentId);
  return opponent?.socketId || null;
}

function startOanTuTi(io: Server, room: GameRoom, playerManager: PlayerManager, roomManager: RoomManager): void {
  // Clear any existing OTT state
  const existing = oanTuTiState.get(room.id);
  if (existing) clearTimeout(existing.timer);

  const timeout = AUGMENT_CONFIG.OAN_TU_TI_TIMEOUT;
  const state = {
    choices: {} as Record<string, 'keo' | 'bua' | 'bao'>,
    timer: setTimeout(() => {
      // Auto-pick random for players who haven't chosen
      const playerIds = room.players.filter((id): id is string => !!id);
      const options: Array<'keo' | 'bua' | 'bao'> = ['keo', 'bua', 'bao'];
      for (const pid of playerIds) {
        if (!state.choices[pid]) {
          state.choices[pid] = options[Math.floor(Math.random() * 3)];
        }
      }
      resolveOanTuTi(io, room, playerManager, roomManager, state);
    }, timeout),
  };
  oanTuTiState.set(room.id, state);

  // Send start to BOTH players
  emitToRoom(io, room, playerManager, SERVER_EVENTS.OAN_TU_TI_START, { timeout });
}

function resolveOanTuTi(
  io: Server, room: GameRoom, playerManager: PlayerManager,
  roomManager: RoomManager,
  state: { choices: Record<string, 'keo' | 'bua' | 'bao'>; timer: ReturnType<typeof setTimeout> }
): void {
  clearTimeout(state.timer);
  oanTuTiState.delete(room.id);

  const playerIds = room.players.filter((id): id is string => !!id);
  if (playerIds.length < 2) return;
  const [p1, p2] = playerIds;
  const c1 = state.choices[p1] || 'keo';
  const c2 = state.choices[p2] || 'keo';

  const winMap: Record<string, string> = { keo: 'bao', bua: 'keo', bao: 'bua' };
  const isDraw = c1 === c2;
  const p1Wins = winMap[c1] === c2;

  // Send personalized result to each player
  for (const pid of playerIds) {
    const myChoice = state.choices[pid] || 'keo';
    const oppChoice = pid === p1 ? c2 : c1;
    const won = pid === p1 ? p1Wins : !p1Wins && !isDraw;
    emitToPlayer(io, playerManager, pid, SERVER_EVENTS.OAN_TU_TI_RESULT, {
      myChoice, opponentChoice: oppChoice, won, draw: isDraw,
    });
  }

  // Draw → restart after a short delay
  if (isDraw) {
    setTimeout(() => {
      if (room?.gameState) {
        startOanTuTi(io, room, playerManager, roomManager);
      }
    }, 1500);
    return;
  }

  // Debuffed player (current turn) must WIN to continue. If they lose → turn fail.
  const currentTurnId = room.gameState?.currentTurn;
  if (!currentTurnId || !room.gameState) return;
  const debuffedWon = currentTurnId === p1 ? p1Wins : !p1Wins;

  if (!debuffedWon) {
    // Debuffed player lost → fail their turn after result display
    setTimeout(() => {
      if (!room.gameState) return;
      const currentPlayer = room.gameState.currentTurn;
      const player = room.gameState.players[currentPlayer];
      if (player) {
        room.gameState.players = {
          ...room.gameState.players,
          [currentPlayer]: {
            ...player,
            failCount: player.failCount + 1,
            comboCount: 0,
            comboMultiplier: 1.0,
          },
        };
      }
      room.gameState.phase = 'turn_fail' as any;

      emitToRoom(io, room, playerManager, SERVER_EVENTS.PHASE_TURN_FAIL, {
        reason: 'Thua oẳn tù tì!',
        failedAtPhase: 'toss',
      });
      emitToRoom(io, room, playerManager, SERVER_EVENTS.SCORE_UPDATE, {
        scores: room.gameState.players,
      });
      schedulePhaseTransition(io, room, playerManager, roomManager, room.gameState);
    }, 2000);
  }
  // If debuffed player won → game continues normally (toss phase proceeds)
}

function emitToRoom(io: Server, room: GameRoom, playerManager: PlayerManager, event: string, data: any): void {
  for (const pid of room.players) {
    if (!pid || pid === '__bot__') continue;
    const p = playerManager.getById(pid);
    if (p?.socketId) {
      io.to(p.socketId).emit(event, data);
    }
  }
}

function emitToPlayer(io: Server, playerManager: PlayerManager, playerId: string, event: string, data: any): void {
  if (playerId === '__bot__') return;
  const p = playerManager.getById(playerId);
  if (p?.socketId) {
    io.to(p.socketId).emit(event, data);
  }
}

export function setupSocketHandlers(
  io: Server,
  playerManager: PlayerManager,
  roomManager: RoomManager
) {
  let matchMaker: MatchMaker;

  matchMaker = new MatchMaker(
    roomManager,
    // onMatchFound
    (room, p1Id, p2Id) => {
      const p1 = playerManager.getById(p1Id);
      const p2 = playerManager.getById(p2Id);
      if (!p1 || !p2) return;

      playerManager.setCurrentRoom(p1Id, room.id);
      playerManager.setCurrentRoom(p2Id, room.id);

      if (p1.socketId) {
        io.to(p1.socketId).emit(SERVER_EVENTS.MATCH_FOUND, {
          roomId: room.id,
          opponent: { id: p2.id, displayName: p2.displayName, stats: p2.stats },
        });
      }
      if (p2.socketId) {
        io.to(p2.socketId).emit(SERVER_EVENTS.MATCH_FOUND, {
          roomId: room.id,
          opponent: { id: p1.id, displayName: p1.displayName, stats: p1.stats },
        });
      }
    },
    // onTimeout
    (playerId) => {
      const player = playerManager.getById(playerId);
      if (player?.socketId) {
        io.to(player.socketId).emit(SERVER_EVENTS.MATCH_CANCELLED, {});
      }
    }
  );

  io.on('connection', (socket: Socket) => {
    const playerId = getPlayerId(socket);
    console.log(`[SOCKET] Connected: ${playerId}`);
    socket.emit(SERVER_EVENTS.CONNECTED, { playerId });

    // ── Quick Match ──
    socket.on(CLIENT_EVENTS.QUICK_MATCH, () => {
      if (rateLimit(socket.id)) return;
      // Emit WAITING_MATCH BEFORE adding to queue, because addToQueue
      // may synchronously find a match and emit MATCH_FOUND.
      // If we emit WAITING_MATCH after, it overwrites the room state.
      socket.emit(SERVER_EVENTS.WAITING_MATCH, {});
      matchMaker.addToQueue(playerId);
    });

    socket.on(CLIENT_EVENTS.CANCEL_MATCH, () => {
      matchMaker.removeFromQueue(playerId);
      socket.emit(SERVER_EVENTS.MATCH_CANCELLED, {});
    });

    // ── Create Room ──
    socket.on(CLIENT_EVENTS.CREATE_ROOM, () => {
      if (rateLimit(socket.id)) return;
      const result = roomManager.createRoom(playerId);
      if ('error' in result) {
        socket.emit(SERVER_EVENTS.ERROR, { message: result.error, code: 'ROOM_ERROR' });
        return;
      }
      playerManager.setCurrentRoom(playerId, result.id);
      socket.emit(SERVER_EVENTS.ROOM_CREATED, { roomId: result.id, code: result.code });
    });

    // ── Join Room ──
    socket.on(CLIENT_EVENTS.JOIN_ROOM, (data: { code: string }) => {
      if (rateLimit(socket.id)) return;
      const room = roomManager.getByCode(data.code);
      if (!room) {
        socket.emit(SERVER_EVENTS.ERROR, { message: 'Mã phòng không hợp lệ', code: 'ROOM_NOT_FOUND' });
        return;
      }
      const result = roomManager.joinRoom(room.id, playerId);
      if ('error' in result) {
        socket.emit(SERVER_EVENTS.ERROR, { message: result.error, code: 'JOIN_ERROR' });
        return;
      }
      playerManager.setCurrentRoom(playerId, room.id);
      const player = playerManager.getById(playerId)!;
      const playerPublic = { id: player.id, displayName: player.displayName, stats: player.stats };

      // Notify the joiner about the room
      const hostId = room.players[0];
      const host = hostId ? playerManager.getById(hostId) : null;
      socket.emit(SERVER_EVENTS.MATCH_FOUND, {
        roomId: room.id,
        opponent: host ? { id: host.id, displayName: host.displayName, stats: host.stats } : null,
      });

      // Notify the host
      const hostSocketId = host?.socketId;
      if (hostSocketId) {
        io.to(hostSocketId).emit(SERVER_EVENTS.PLAYER_JOINED, { player: playerPublic });
      }
    });

    // ── Leave Room ──
    socket.on(CLIENT_EVENTS.LEAVE_ROOM, () => {
      handleLeaveRoom(playerId, socket, io, playerManager, roomManager);
    });

    // ── Single Player ──
    socket.on(CLIENT_EVENTS.SINGLE_PLAYER_START, () => {
      if (rateLimit(socket.id)) return;
      const result = roomManager.createSinglePlayerRoom(playerId);
      if ('error' in result) {
        socket.emit(SERVER_EVENTS.ERROR, { message: result.error, code: 'ROOM_ERROR' });
        return;
      }
      playerManager.setCurrentRoom(playerId, result.id);
      startGame(io, result, playerManager, roomManager);
    });

    // ── Sandbox ──
    socket.on(CLIENT_EVENTS.SANDBOX_START, () => {
      if (rateLimit(socket.id)) return;
      const result = roomManager.createSinglePlayerRoom(playerId, { sandbox: true });
      if ('error' in result) {
        socket.emit(SERVER_EVENTS.ERROR, { message: result.error, code: 'ROOM_ERROR' });
        return;
      }
      playerManager.setCurrentRoom(playerId, result.id);
      startGame(io, result, playerManager, roomManager);
    });

    socket.on(CLIENT_EVENTS.SANDBOX_TOGGLE_AUGMENT, (data: { augmentId: AugmentId }) => {
      if (rateLimit(socket.id)) return;
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room?.gameState || !room.sandbox) return;

      const effects = room.gameState.activeEffects[playerId];
      if (!effects) return;

      if (effects.activeDebuffs.includes(data.augmentId)) {
        effects.activeDebuffs = effects.activeDebuffs.filter(id => id !== data.augmentId);
      } else {
        effects.activeDebuffs.push(data.augmentId);
      }
      room.gameState.activeEffects = {
        ...room.gameState.activeEffects,
        [playerId]: { ...effects },
      };

      emitToPlayer(io, playerManager, playerId, SERVER_EVENTS.DEBUFF_ACTIVE, {
        playerId,
        debuffs: effects.activeDebuffs,
      });
    });

    // ── Ready ──
    socket.on(CLIENT_EVENTS.PLAYER_READY, () => {
      if (rateLimit(socket.id)) return;
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const result = roomManager.setReady(player.currentRoomId, playerId, true);
      if ('error' in result) return;

      emitToRoom(io, result, playerManager, SERVER_EVENTS.PLAYER_READY_UPDATE, {
        playerId, ready: true,
      });

      if (roomManager.areBothReady(result)) {
        startGame(io, result, playerManager, roomManager);
      }
    });

    socket.on(CLIENT_EVENTS.PLAYER_UNREADY, () => {
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const result = roomManager.setReady(player.currentRoomId, playerId, false);
      if ('error' in result) return;

      emitToRoom(io, result, playerManager, SERVER_EVENTS.PLAYER_READY_UPDATE, {
        playerId, ready: false,
      });
    });

    // ── Game Actions ──
    socket.on(CLIENT_EVENTS.TOSS_SWIPE, (data: { swipeSpeed: number }) => {
      if (rateLimit(socket.id)) return;
      // Map swipeSpeed (0-1) to power (0-100)
      const power = Math.max(0, Math.min(100, data.swipeSpeed * 100));
      handleGameAction(playerId, io, playerManager, roomManager, (gameLogic, state) => {
        return gameLogic.processToss(state, playerId, power);
      }, (result, room) => {
        if ('result' in result) {
          clearPhaseTimer(room.id);

          // Include phantomTargets in toss result if PHANTOM_BALL active
          const tossResultPayload: any = { result: result.result };
          if (result.phantomTargets) {
            tossResultPayload.phantomTargets = result.phantomTargets;
            tossResultPayload.hideLandingMarker = true;
          }
          emitToRoom(io, room, playerManager, SERVER_EVENTS.TOSS_RESULT, tossResultPayload);

          // Apply HEAVY_BALL/SPEED_BALL: modify effective air time
          const tossEffects = result.newState.activeEffects[playerId];
          const baseAirTime = result.newState.currentBanConfig.airTime;
          const tossGameLogic = gameInstances.get(room.id);
          const airTime = tossGameLogic
            ? tossGameLogic.augmentManager.getModifiedAirTime(baseAirTime, tossEffects)
            : baseAirTime;

          // Check blindfold: sticks hidden for first 800ms of pick phase
          const blindfoldUntil = tossEffects?.activeDebuffs.includes('BLINDFOLD') ? Date.now() + AUGMENT_CONFIG.BLINDFOLD_DURATION : 0;

          emitToRoom(io, room, playerManager, SERVER_EVENTS.PHASE_PICK, {
            sticks: result.newState.sticks,
            required: result.newState.currentBanConfig.sticksToPickup,
            timeLimit: airTime,
            blindfoldUntil,
          });

          // Schedule blindfold lift
          if (blindfoldUntil > 0) {
            setTimeout(() => {
              emitToRoom(io, room, playerManager, SERVER_EVENTS.BLINDFOLD_LIFT, { playerId });
            }, AUGMENT_CONFIG.BLINDFOLD_DURATION);
          }

          // Auto-fail pick when ball lands (airTime expires) and sticks not yet picked
          setPhaseTimer(room.id, () => {
            autoFailPhase(io, room, playerManager, roomManager, 'pick', 'Bóng rơi mà chưa nhặt đủ que!');
          }, airTime);
        }
      });
    });

    socket.on(CLIENT_EVENTS.PICK_STICK, (data: { stickIndex: number }) => {
      if (rateLimit(socket.id)) return;
      handleGameAction(playerId, io, playerManager, roomManager, (gameLogic, state) => {
        return gameLogic.processPickStick(state, playerId, data.stickIndex);
      }, (result, room) => {
        if ('result' in result) {
          // Ghost stick feedback
          if (result.ghostHit) {
            emitToPlayer(io, playerManager, playerId, SERVER_EVENTS.PICK_UPDATE, {
              result: { ...result.result, ghostHit: true },
            });
            return;
          }

          emitToRoom(io, room, playerManager, SERVER_EVENTS.PICK_UPDATE, { result: result.result });

          // Auto-transition: pick phase completed, move to catch
          if (result.autoTransitioned) {
            clearPhaseTimer(room.id);
            const landingTarget = result.newState.ball.landingTarget || { x: 0, z: 0 };
            const pickEffects = result.newState.activeEffects[playerId];
            const gameLogicRef = gameInstances.get(room.id);
            const catchRadius = gameLogicRef
              ? gameLogicRef.augmentManager.getModifiedCatchRadius(1.0, pickEffects)
              : 1.0;
            emitToRoom(io, room, playerManager, SERVER_EVENTS.PHASE_CATCH, {
              catchWindow: result.newState.currentBanConfig.catchWindow,
              ballState: result.newState.ball,
              landingTarget,
              catchRadius,
            });

            // SCORE_DRAIN: start draining score during catch phase
            if (pickEffects?.activeDebuffs.includes('SCORE_DRAIN')) {
              const drainStart = Date.now();
              const drainInterval = setInterval(() => {
                if (!room.gameState || room.gameState.phase !== 'catch') {
                  clearInterval(drainInterval);
                  scoreDrainTimers.delete(room.id);
                  return;
                }
                const elapsed = Date.now() - drainStart;
                room.gameState = gameLogicRef!.augmentManager.applyScoreDrain(room.gameState, playerId, 1000);
                emitToRoom(io, room, playerManager, SERVER_EVENTS.SCORE_UPDATE, {
                  scores: room.gameState.players,
                });
              }, 1000);
              scoreDrainTimers.set(room.id, drainInterval);
            }

            // MOVING_TARGET: periodically update landing target
            if (pickEffects?.activeDebuffs.includes('MOVING_TARGET')) {
              const mtInterval = setInterval(() => {
                if (!room.gameState || room.gameState.phase !== 'catch') {
                  clearInterval(mtInterval);
                  movingTargetTimers.delete(room.id);
                  return;
                }
                const lt = room.gameState.ball.landingTarget;
                if (lt) {
                  const newX = lt.x + (Math.random() - 0.5) * AUGMENT_CONFIG.MOVING_TARGET_SPEED;
                  const newZ = lt.z + (Math.random() - 0.5) * AUGMENT_CONFIG.MOVING_TARGET_SPEED;
                  const clampedX = Math.max(-1.2, Math.min(1.2, newX));
                  const clampedZ = Math.max(0, Math.min(1.5, newZ));
                  room.gameState.ball = { ...room.gameState.ball, landingTarget: { x: clampedX, z: clampedZ } };
                  emitToRoom(io, room, playerManager, SERVER_EVENTS.MOVING_TARGET_UPDATE, {
                    x: clampedX, z: clampedZ,
                  });
                }
              }, 500);
              movingTargetTimers.set(room.id, mtInterval);
            }
            // Auto-fail catch if player doesn't position hand in time (5s for joystick)
            setPhaseTimer(room.id, () => {
              autoFailPhase(io, room, playerManager, roomManager, 'catch', 'Bat hut bong!');
            }, 5000);
          }
        }
      });
    });

    socket.on(CLIENT_EVENTS.CATCH_POSITION, (data: { handX: number; handZ: number }) => {
      if (rateLimit(socket.id)) return;
      handleGameAction(playerId, io, playerManager, roomManager, (gameLogic, state) => {
        return gameLogic.processCatch(state, playerId, data.handX, data.handZ);
      }, (result, room) => {
        if ('result' in result) {
          clearPhaseTimer(room.id);
          // Emit catch result immediately so client can animate ball
          emitToRoom(io, room, playerManager, SERVER_EVENTS.CATCH_RESULT, { result: result.result });

          // Reveal phantom balls if active
          const catchEffects = room.gameState?.activeEffects[playerId];
          if (catchEffects?.activeDebuffs.includes('PHANTOM_BALL')) {
            emitToRoom(io, room, playerManager, SERVER_EVENTS.PHANTOM_REVEAL, { playerId });
          }

          if (result.result.success) {
            // Delay next phase by 1000ms to let ball-snap-to-hand animation play
            setTimeout(() => {
              if (!room.gameState) return;

              if (result.cycleComplete) {
                // More sticks remaining — emit cycle complete, then start next toss
                emitToRoom(io, room, playerManager, SERVER_EVENTS.CYCLE_COMPLETE, {
                  cycle: result.newState.cycleInBan - 1,
                  totalCycles: result.newState.totalCyclesInBan,
                  sticksRemaining: result.newState.sticksRemaining,
                });
                // Short delay before next toss in same bàn
                setTimeout(() => {
                  if (!room.gameState) return;
                  emitTossPhase(io, room, playerManager, roomManager);
                  // AFK auto-fail for toss
                  setPhaseTimer(room.id, () => {
                    autoFailPhase(io, room, playerManager, roomManager, 'toss', 'Het thoi gian hat bong!');
                  }, TIMING_CONFIG.AFK_TIMEOUT);
                }, 500);
              } else if (result.newState.phase === 'boc_loi') {
                // Bốc lõi phase — augment selection
                handleBocLoiPhase(io, room, playerManager, roomManager, result.newState, playerId);
              } else if (result.newState.phase === 'ban_success') {
                handleBanSuccess(io, room, playerManager, roomManager, result.newState, playerId);
              } else if (result.newState.phase === 'game_over') {
                handleGameOver(io, room, playerManager, roomManager, result.newState);
              }
            }, 1000);
          } else {
            // Delay fail overlay by 2000ms to let ball-drop+bounce animation play
            setTimeout(() => {
              if (!room.gameState) return;
              emitToRoom(io, room, playerManager, SERVER_EVENTS.PHASE_TURN_FAIL, {
                reason: 'Bat hut bong!',
                failedAtPhase: 'catch',
              });
              schedulePhaseTransition(io, room, playerManager, roomManager, result.newState);
            }, 2000);
          }
        }
      });
    });

    // ── Bốc Lõi (Augment Selection) — Both players choose ──
    socket.on(CLIENT_EVENTS.BOC_LOI_SELECT, (data: { augmentId: AugmentId }) => {
      if (rateLimit(socket.id)) return;
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room?.gameState || room.gameState.phase !== 'boc_loi') return;
      const gameLogic = gameInstances.get(room.id);
      if (!gameLogic) return;

      // Already selected
      if (room.gameState.bocLoiSelections[playerId]) return;

      const result = gameLogic.processBocLoiSelect(room.gameState, playerId, data.augmentId);
      if ('error' in result) {
        socket.emit(SERVER_EVENTS.ERROR, { message: result.error, code: 'GAME_ERROR' });
        return;
      }

      room.gameState = result.newState;
      const def = AUGMENT_DEFINITIONS.find(a => a.id === data.augmentId);
      if (def) {
        emitToRoom(io, room, playerManager, SERVER_EVENTS.BOC_LOI_RESULT, {
          augment: def,
          playerId,
        });
        emitToRoom(io, room, playerManager, SERVER_EVENTS.AUGMENT_APPLIED, {
          augmentId: data.augmentId,
          playerId,
        });
      }
      emitToRoom(io, room, playerManager, SERVER_EVENTS.SCORE_UPDATE, {
        scores: room.gameState.players,
      });

      // Emit DEBUFF_ACTIVE immediately so both clients see the effect
      const opponentOfSelector = Object.keys(room.gameState.players).find(id => id !== playerId);
      if (opponentOfSelector) {
        emitToRoom(io, room, playerManager, SERVER_EVENTS.DEBUFF_ACTIVE, {
          playerId: opponentOfSelector,
          debuffs: room.gameState.activeEffects[opponentOfSelector].activeDebuffs,
        });
      }

      // If both done, clear timer and proceed
      if (result.bothDone) {
        clearPhaseTimer(room.id);
        delete (room as any)._bocLoiOfferings;
        // Find the active player who triggered this boc_loi (the one who completed the bàn)
        const activePlayer = room.gameState.currentTurn;
        handleBanSuccess(io, room, playerManager, roomManager, room.gameState, activePlayer);
      }
    });

    socket.on(CLIENT_EVENTS.BOC_LOI_REROLL, () => {
      if (rateLimit(socket.id)) return;
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room?.gameState || room.gameState.phase !== 'boc_loi') return;
      const gameLogic = gameInstances.get(room.id);
      if (!gameLogic) return;

      if (room.gameState.bocLoiSelections[playerId]) return;

      // Get this player's specific offering
      const perPlayerOfferings = (room as any)._bocLoiOfferings as Record<string, import('../../../shared/types').BocLoiOffering> | undefined;
      const myOffering = perPlayerOfferings?.[playerId] || room.gameState.bocLoiOffering;
      if (!myOffering || myOffering.rerollsLeft <= 0) return;

      const newOffering = gameLogic.augmentManager.rerollOffering(room.gameState, playerId, myOffering);
      if (!newOffering) return;

      // Update per-player offering
      if (perPlayerOfferings) {
        perPlayerOfferings[playerId] = newOffering;
      }

      emitToPlayer(io, playerManager, playerId, SERVER_EVENTS.BOC_LOI_REROLL_RESULT, {
        offering: newOffering,
      });
    });

    // ── Mini-game handlers ──
    socket.on(CLIENT_EVENTS.OAN_TU_TI_CHOICE, (data: { choice: 'keo' | 'bua' | 'bao' }) => {
      if (rateLimit(socket.id)) return;
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room?.gameState) return;

      const state = oanTuTiState.get(room.id);
      if (!state) return;
      if (state.choices[playerId]) return; // Already chose

      state.choices[playerId] = data.choice;

      // Notify opponent that this player has chosen
      const opponentSocketId = getOpponentSocketId(room, playerId, playerManager);
      if (opponentSocketId) {
        io.to(opponentSocketId).emit(SERVER_EVENTS.OAN_TU_TI_OPPONENT_CHOSEN, {});
      }

      // Check if both players have chosen
      const playerIds = room.players.filter((id): id is string => !!id);
      if (playerIds.every(id => state.choices[id])) {
        resolveOanTuTi(io, room, playerManager, roomManager, state);
      }
    });

    socket.on(CLIENT_EVENTS.BOM_TAP, () => {
      if (rateLimit(socket.id)) return;
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room) return;
      emitToPlayer(io, playerManager, playerId, SERVER_EVENTS.BOM_RESULT, { defused: true });
    });

    socket.on(CLIENT_EVENTS.MINI_MATH_ANSWER, (data: { answer: number }) => {
      if (rateLimit(socket.id)) return;
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room) return;
      // Correctness is validated client-side via the emitted correctAnswer
      emitToPlayer(io, playerManager, playerId, SERVER_EVENTS.MINI_MATH_RESULT, {
        correct: true, // Server trusts client validation for now
        answer: data.answer,
      });
    });

    // ── Hand Move (relay to opponent for spectating) ──
    socket.on(CLIENT_EVENTS.HAND_MOVE, (data: { x: number; z: number }) => {
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room) return;
      const opponentSocketId = getOpponentSocketId(room, playerId, playerManager);
      if (opponentSocketId) {
        io.to(opponentSocketId).emit(SERVER_EVENTS.OPPONENT_HAND_MOVE, {
          x: data.x, z: data.z,
        });
      }
    });

    // ── Emoji ──
    socket.on(CLIENT_EVENTS.EMOJI, (data: { type: string }) => {
      if (rateLimit(socket.id)) return;
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room) return;

      const opponentSocketId = getOpponentSocketId(room, playerId, playerManager);
      if (opponentSocketId) {
        io.to(opponentSocketId).emit(SERVER_EVENTS.OPPONENT_EMOJI, {
          type: data.type, fromPlayerId: playerId,
        });
      }
    });

    // ── Voice Chat Signaling (relay to opponent) ──
    const relayVoice = (event: string) => {
      socket.on(event, (data: any) => {
        const player = playerManager.getById(playerId);
        if (!player?.currentRoomId) return;
        const room = roomManager.getById(player.currentRoomId);
        if (!room) return;
        const opponentSocketId = getOpponentSocketId(room, playerId, playerManager);
        if (opponentSocketId) {
          io.to(opponentSocketId).emit(event, data);
        }
      });
    };
    relayVoice(CLIENT_EVENTS.VOICE_OFFER);
    relayVoice(CLIENT_EVENTS.VOICE_ANSWER);
    relayVoice(CLIENT_EVENTS.VOICE_ICE);

    // ── De-buff Cleanse ──
    socket.on(CLIENT_EVENTS.CLEANSE_DEBUFF, (data: { augmentId: AugmentId }) => {
      if (rateLimit(socket.id)) return;
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room?.gameState || room.state !== 'playing') return;

      const playerState = room.gameState.players[playerId];
      if (!playerState || playerState.cleanseCharges <= 0) return;

      const effects = room.gameState.activeEffects[playerId];
      if (!effects || !effects.activeDebuffs.includes(data.augmentId)) return;

      // Remove the debuff
      effects.activeDebuffs = effects.activeDebuffs.filter(id => id !== data.augmentId);
      room.gameState.activeEffects = {
        ...room.gameState.activeEffects,
        [playerId]: { ...effects },
      };

      // Decrement charges
      const newCharges = playerState.cleanseCharges - 1;
      room.gameState.players = {
        ...room.gameState.players,
        [playerId]: { ...playerState, cleanseCharges: newCharges },
      };

      // Notify both players
      emitToRoom(io, room, playerManager, SERVER_EVENTS.CLEANSE_RESULT, {
        playerId,
        removedDebuff: data.augmentId,
        chargesLeft: newCharges,
      });
      emitToRoom(io, room, playerManager, SERVER_EVENTS.DEBUFF_ACTIVE, {
        playerId,
        debuffs: effects.activeDebuffs,
      });
      emitToRoom(io, room, playerManager, SERVER_EVENTS.SCORE_UPDATE, {
        scores: room.gameState.players,
      });
    });

    // ── Surrender ──
    socket.on(CLIENT_EVENTS.SURRENDER, () => {
      if (rateLimit(socket.id)) return;
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room?.gameState || room.state !== 'playing') return;

      clearPhaseTimer(room.id);

      // Single player: just end the game with results
      if (room.singlePlayer) {
        room.gameState.phase = 'game_over';
        const result = {
          winnerId: null,
          loserId: playerId,
          reason: 'opponent_forfeit' as const,
          finalScores: {} as any,
          duration: Date.now() - room.gameState.startedAt,
        };
        for (const pid of room.players) {
          if (!pid) continue;
          const p = pid === '__bot__' ? null : playerManager.getById(pid);
          result.finalScores[pid] = {
            playerId: pid,
            displayName: pid === '__bot__' ? 'Bot' : (p?.displayName || ''),
            highestBan: room.gameState.players[pid]?.currentBan || 1,
            totalScore: room.gameState.players[pid]?.totalScore || 0,
            perfectCount: 0, goodCount: 0, missCount: 0, maxCombo: 0,
          };
        }
        emitToRoom(io, room, playerManager, SERVER_EVENTS.GAME_OVER, { result });
        roomManager.setGameState(room.id, 'finished');
        gameInstances.delete(room.id);
        setTimeout(() => {
          playerManager.setCurrentRoom(playerId, null);
          roomManager.deleteRoom(room.id);
        }, 5000);
        return;
      }

      const opponentId = room.players.find(id => id !== null && id !== playerId);
      if (!opponentId) return;

      room.gameState.phase = 'game_over';
      const result = {
        winnerId: opponentId,
        loserId: playerId,
        reason: 'opponent_forfeit' as const,
        finalScores: {} as any,
        duration: Date.now() - room.gameState.startedAt,
      };

      for (const pid of room.players) {
        if (!pid) continue;
        const p = playerManager.getById(pid);
        result.finalScores[pid] = {
          playerId: pid,
          displayName: p?.displayName || '',
          highestBan: room.gameState.players[pid]?.currentBan || 1,
          totalScore: room.gameState.players[pid]?.totalScore || 0,
          perfectCount: 0, goodCount: 0, missCount: 0, maxCombo: 0,
        };
      }

      emitToRoom(io, room, playerManager, SERVER_EVENTS.GAME_OVER, { result });
      roomManager.setGameState(room.id, 'finished');
      gameInstances.delete(room.id);

      setTimeout(() => {
        for (const pid of room.players) {
          if (pid) playerManager.setCurrentRoom(pid, null);
        }
        roomManager.deleteRoom(room.id);
      }, 5000);
    });

    // ── Disconnect ──
    socket.on('disconnect', () => {
      console.log(`[SOCKET] Disconnected: ${playerId}`);
      matchMaker.removeFromQueue(playerId);
      playerManager.updateSocketId(playerId, null);

      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room) return;

      if (room.state === 'playing') {
        // Single player: clean up room on disconnect
        if (room.singlePlayer) {
          clearPhaseTimer(room.id);
          gameInstances.delete(room.id);
          playerManager.setCurrentRoom(playerId, null);
          roomManager.deleteRoom(room.id);
          return;
        }

        // Start reconnect timer
        const opponentSocketId = getOpponentSocketId(room, playerId, playerManager);
        if (opponentSocketId) {
          io.to(opponentSocketId).emit(SERVER_EVENTS.OPPONENT_DISCONNECTED, {
            reconnectTimeout: TIMING_CONFIG.RECONNECT_TIMEOUT,
          });
        }

        disconnectTimers.set(playerId, setTimeout(() => {
          handleDisconnectTimeout(playerId, io, playerManager, roomManager);
        }, TIMING_CONFIG.RECONNECT_TIMEOUT));
      } else {
        handleLeaveRoom(playerId, socket, io, playerManager, roomManager);
      }
    });

    // ── Reconnect ──
    socket.on(CLIENT_EVENTS.RECONNECT_GAME, () => {
      const timer = disconnectTimers.get(playerId);
      if (timer) {
        clearTimeout(timer);
        disconnectTimers.delete(playerId);
      }

      playerManager.updateSocketId(playerId, socket.id);
      const player = playerManager.getById(playerId);
      if (!player?.currentRoomId) return;
      const room = roomManager.getById(player.currentRoomId);
      if (!room?.gameState) return;

      socket.emit(SERVER_EVENTS.GAME_STATE_SYNC, { gameState: room.gameState });

      // Re-emit debuff state for both players so client restores augment effects
      const gs = room.gameState;
      for (const pid of Object.keys(gs.players)) {
        const debuffs = gs.activeEffects[pid]?.activeDebuffs || [];
        if (debuffs.length > 0) {
          socket.emit(SERVER_EVENTS.DEBUFF_ACTIVE, { playerId: pid, debuffs });
        }
      }

      const opponentSocketId = getOpponentSocketId(room, playerId, playerManager);
      if (opponentSocketId) {
        io.to(opponentSocketId).emit(SERVER_EVENTS.OPPONENT_RECONNECTED, {});
      }
      console.log(`[SOCKET] Player ${playerId} reconnected to game`);
    });
  });
}

function handleLeaveRoom(
  playerId: string, socket: Socket, io: Server,
  playerManager: PlayerManager, roomManager: RoomManager
) {
  const player = playerManager.getById(playerId);
  if (!player?.currentRoomId) return;

  clearPhaseTimer(player.currentRoomId);
  const result = roomManager.leaveRoom(player.currentRoomId, playerId);
  playerManager.setCurrentRoom(playerId, null);

  if ('error' in result) return;

  const opponentSocketId = getOpponentSocketId(result.room, playerId, playerManager);
  if (opponentSocketId) {
    io.to(opponentSocketId).emit(SERVER_EVENTS.PLAYER_LEFT, { playerId });
  }
}

function startGame(
  io: Server, room: GameRoom,
  playerManager: PlayerManager, roomManager: RoomManager
) {
  const [p1Id, p2Id] = room.players;
  if (!p1Id || !p2Id) return;

  const gameLogic = new GameLogic();
  const gameState = gameLogic.initGame(p1Id, p2Id);
  gameState.roomId = room.id;
  gameInstances.set(room.id, gameLogic);

  room.gameState = gameState;
  roomManager.setGameState(room.id, 'playing');

  // Single player: skip countdown, start immediately
  if (room.singlePlayer) {
    // Always set turn to the real player
    room.gameState.currentTurn = p1Id;
    room.gameState.phase = 'toss';
    room.gameState.phaseStartedAt = Date.now();
    room.gameState.phaseDeadline = 0;
    emitToRoom(io, room, playerManager, SERVER_EVENTS.GAME_START, { gameState: room.gameState });
    emitTossPhase(io, room, playerManager, roomManager);
    setPhaseTimer(room.id, () => {
      autoFailPhase(io, room, playerManager, roomManager, 'toss', 'Het thoi gian hat bong!');
    }, TIMING_CONFIG.AFK_TIMEOUT);
    return;
  }

  // Countdown
  let countdown = TIMING_CONFIG.COUNTDOWN_SECONDS;
  emitToRoom(io, room, playerManager, SERVER_EVENTS.GAME_COUNTDOWN, { seconds: countdown });

  const countdownInterval = setInterval(() => {
    countdown--;
    if (countdown <= 0) {
      clearInterval(countdownInterval);
      room.gameState!.phase = 'toss';
      room.gameState!.phaseStartedAt = Date.now();
      room.gameState!.phaseDeadline = 0; // No deadline — AFK handled by timer
      emitToRoom(io, room, playerManager, SERVER_EVENTS.GAME_START, { gameState: room.gameState });
      emitTossPhase(io, room, playerManager, roomManager);
      // AFK auto-fail for toss
      setPhaseTimer(room.id, () => {
        autoFailPhase(io, room, playerManager, roomManager, 'toss', 'Het thoi gian hat bong!');
      }, TIMING_CONFIG.AFK_TIMEOUT);
    } else {
      emitToRoom(io, room, playerManager, SERVER_EVENTS.GAME_COUNTDOWN, { seconds: countdown });
    }
  }, 1000);
}

// Centralized toss phase emission (no timer — player tosses at own pace)
function emitTossPhase(
  io: Server, room: GameRoom,
  playerManager: PlayerManager, _roomManager: RoomManager
) {
  if (!room.gameState) return;
  // Send full game state sync so client is always up-to-date
  emitToRoom(io, room, playerManager, SERVER_EVENTS.GAME_STATE_SYNC, { gameState: room.gameState });
  emitToRoom(io, room, playerManager, SERVER_EVENTS.PHASE_TOSS, {
    banConfig: room.gameState.currentBanConfig,
    playerId: room.gameState.currentTurn,
  });
}

function autoFailPhase(
  io: Server, room: GameRoom,
  playerManager: PlayerManager, roomManager: RoomManager,
  failedAtPhase: string, reason: string
) {
  if (!room.gameState) return;
  const gameLogic = gameInstances.get(room.id);
  if (!gameLogic) return;

  // Only auto-fail if still in the expected phase
  if (room.gameState.phase !== failedAtPhase) return;

  const currentPlayer = room.gameState.currentTurn;

  if (failedAtPhase === 'toss') {
    // Toss timeout — mark as turn fail
    room.gameState.phase = 'turn_fail' as any;
  } else if (failedAtPhase === 'pick') {
    // Ball landed before enough sticks picked — directly mark as turn fail
    // (bypass processPickDone to avoid validation issues with deadline/phase)
    const player = room.gameState.players[currentPlayer];
    if (player) {
      room.gameState.players = {
        ...room.gameState.players,
        [currentPlayer]: {
          ...player,
          failCount: player.failCount + 1,
          comboCount: 0,
          comboMultiplier: 1.0,
        },
      };
    }
    // Drop ball if in flight
    const ballState = room.gameState.ball.state;
    if (ballState === 'rising' || ballState === 'falling') {
      room.gameState.ball = { ...room.gameState.ball, state: 'dropped' };
    }
    room.gameState.phase = 'turn_fail' as any;
  } else if (failedAtPhase === 'catch') {
    // Force a catch with far-away hand position (guaranteed miss)
    room.gameState.phaseDeadline = Date.now() + 5000;
    const result = gameLogic.processCatch(room.gameState, currentPlayer, 999, 999);
    if ('newState' in result) {
      room.gameState = result.newState;
    }
  }

  emitToRoom(io, room, playerManager, SERVER_EVENTS.PHASE_TURN_FAIL, {
    reason,
    failedAtPhase,
  });
  emitToRoom(io, room, playerManager, SERVER_EVENTS.SCORE_UPDATE, {
    scores: room.gameState.players,
  });
  schedulePhaseTransition(io, room, playerManager, roomManager, room.gameState);
}

function handleGameAction(
  playerId: string, io: Server,
  playerManager: PlayerManager, roomManager: RoomManager,
  action: (gameLogic: GameLogic, state: GameState) => any,
  onResult: (result: any, room: GameRoom) => void
) {
  const player = playerManager.getById(playerId);
  if (!player?.currentRoomId) return;
  const room = roomManager.getById(player.currentRoomId);
  if (!room?.gameState) return;
  const gameLogic = gameInstances.get(room.id);
  if (!gameLogic) return;

  playerManager.touch(playerId);
  const result = action(gameLogic, room.gameState);

  if ('error' in result) {
    const p = playerManager.getById(playerId);
    if (p?.socketId) {
      io.to(p.socketId).emit(SERVER_EVENTS.ERROR, { message: result.error, code: 'GAME_ERROR' });
    }
    return;
  }

  if ('newState' in result) {
    room.gameState = result.newState;
    emitToRoom(io, room, playerManager, SERVER_EVENTS.SCORE_UPDATE, {
      scores: result.newState.players,
    });
  }

  onResult(result, room);
}

function handleBocLoiPhase(
  io: Server, room: GameRoom,
  playerManager: PlayerManager, roomManager: RoomManager,
  state: GameState, playerId: string
) {
  clearPhaseTimer(room.id);

  const gameLogic = gameInstances.get(room.id);
  if (!gameLogic) return;

  // Sandbox: skip boc_loi entirely — player controls debuffs manually
  if (room.sandbox) {
    room.gameState = { ...state, phase: 'ban_success' as any };
    handleBanSuccess(io, room, playerManager, roomManager, room.gameState!, playerId);
    return;
  }

  // Single player: auto-select for both players immediately
  if (room.singlePlayer) {
    const playerIds = Object.keys(state.players);
    room.gameState = { ...state, bocLoiSelections: {}, bocLoiPlayerId: null };

    for (const pid of playerIds) {
      const offering = gameLogic.augmentManager.generateOffering(room.gameState!, pid);
      if (offering.augments.length === 0) continue;
      const randomAugment = offering.augments[Math.floor(Math.random() * offering.augments.length)];
      const result = gameLogic.processBocLoiSelect(room.gameState!, pid, randomAugment.id);
      if ('newState' in result) {
        room.gameState = result.newState;
        emitToRoom(io, room, playerManager, SERVER_EVENTS.BOC_LOI_RESULT, {
          augment: randomAugment, playerId: pid,
        });
        emitToRoom(io, room, playerManager, SERVER_EVENTS.AUGMENT_APPLIED, {
          augmentId: randomAugment.id, playerId: pid,
        });
        const opponentOfPid = playerIds.find(id => id !== pid);
        if (opponentOfPid) {
          emitToRoom(io, room, playerManager, SERVER_EVENTS.DEBUFF_ACTIVE, {
            playerId: opponentOfPid,
            debuffs: room.gameState!.activeEffects[opponentOfPid]?.activeDebuffs || [],
          });
        }
      }
    }
    emitToRoom(io, room, playerManager, SERVER_EVENTS.SCORE_UPDATE, { scores: room.gameState!.players });
    handleBanSuccess(io, room, playerManager, roomManager, room.gameState!, playerId);
    return;
  }

  // Generate offerings for BOTH players
  const playerIds = Object.keys(state.players);
  const offerings: Record<string, import('../../../shared/types').BocLoiOffering> = {};

  for (const pid of playerIds) {
    offerings[pid] = gameLogic.augmentManager.generateOffering(state, pid);
  }

  // Store the first offering in state (for reroll support)
  room.gameState = {
    ...state,
    bocLoiSelections: {},
    bocLoiPlayerId: null,
  };

  // Send offerings to each player individually
  for (const pid of playerIds) {
    room.gameState!.bocLoiOffering = offerings[pid]; // Temporarily set for the emit
    emitToPlayer(io, playerManager, pid, SERVER_EVENTS.PHASE_BOC_LOI, {
      offering: offerings[pid],
      playerId: pid,  // Each player sees themselves as the chooser
    });
  }

  // Store per-player offerings for reroll/select validation
  (room as any)._bocLoiOfferings = offerings;

  // Auto-select random augments on timeout for any player who hasn't chosen
  setPhaseTimer(room.id, () => {
    if (!room.gameState || room.gameState.phase !== 'boc_loi') return;
    const gl = gameInstances.get(room.id);
    if (!gl) return;

    const perPlayerOfferings = (room as any)._bocLoiOfferings as Record<string, import('../../../shared/types').BocLoiOffering> | undefined;

    for (const pid of playerIds) {
      if (room.gameState.bocLoiSelections[pid]) continue; // Already selected

      const offering = perPlayerOfferings?.[pid];
      if (!offering || offering.augments.length === 0) continue;

      const randomAugment = offering.augments[Math.floor(Math.random() * offering.augments.length)];
      const result = gl.processBocLoiSelect(room.gameState, pid, randomAugment.id);
      if ('newState' in result) {
        room.gameState = result.newState;
        emitToRoom(io, room, playerManager, SERVER_EVENTS.BOC_LOI_RESULT, {
          augment: randomAugment,
          playerId: pid,
        });
        emitToRoom(io, room, playerManager, SERVER_EVENTS.AUGMENT_APPLIED, {
          augmentId: randomAugment.id,
          playerId: pid,
        });
        // Emit DEBUFF_ACTIVE immediately for the opponent of this auto-select
        const opponentOfPid = Object.keys(room.gameState.players).find(id => id !== pid);
        if (opponentOfPid) {
          emitToRoom(io, room, playerManager, SERVER_EVENTS.DEBUFF_ACTIVE, {
            playerId: opponentOfPid,
            debuffs: room.gameState.activeEffects[opponentOfPid].activeDebuffs,
          });
        }
      }
    }

    // Both done (forced) — proceed to ban success
    delete (room as any)._bocLoiOfferings;
    if (room.gameState) {
      room.gameState = {
        ...room.gameState,
        bocLoiOffering: null,
        bocLoiPlayerId: null,
        bocLoiSelections: {},
      };
      room.gameState.phase = 'ban_success' as any;
      handleBanSuccess(io, room, playerManager, roomManager, room.gameState, playerId);
    }
  }, AUGMENT_CONFIG.SELECTION_TIMEOUT);
}

function handleBanSuccess(
  io: Server, room: GameRoom,
  playerManager: PlayerManager, roomManager: RoomManager,
  state: GameState, playerId: string
) {
  const playerState = state.players[playerId];
  if (!playerState) return;

  clearPhaseTimer(room.id);

  if (state.phase === 'game_over') {
    handleGameOver(io, room, playerManager, roomManager, state);
    return;
  }

  const currentBan = playerState.currentBan;
  const prevBan = currentBan - 1;
  const lastScore = playerState.banScores[playerState.banScores.length - 1] || 0;

  emitToRoom(io, room, playerManager, SERVER_EVENTS.PHASE_BAN_SUCCESS, {
    ban: prevBan,
    score: lastScore,
    nextBan: currentBan,
  });

  // After delay, continue game
  setTimeout(() => {
    if (!room.gameState) return;

    // If this player finished all bàn
    const finishedPlayers = room.gameState.finishedPlayers || [];
    if (finishedPlayers.includes(playerId)) {
      // Single player: game over immediately when all bàn completed
      if (room.singlePlayer) {
        room.gameState.phase = 'game_over';
        handleGameOver(io, room, playerManager, roomManager, room.gameState);
        return;
      }
      // Check if opponent also finished — if so, game over
      const otherPlayerId = Object.keys(room.gameState.players).find(id => id !== playerId);
      if (!otherPlayerId || finishedPlayers.includes(otherPlayerId)) {
        room.gameState.phase = 'game_over';
        handleGameOver(io, room, playerManager, roomManager, room.gameState);
        return;
      }
      // Switch to opponent — they still have bàn to play
      room.gameState.phase = 'turn_fail' as any; // Trigger turn switch
      schedulePhaseTransition(io, room, playerManager, roomManager, room.gameState);
      return;
    }

    const banConfig = getBanConfig(currentBan);

    room.gameState = {
      ...room.gameState,
      phase: 'toss',
      currentBanConfig: banConfig,
      phaseStartedAt: Date.now(),
      phaseDeadline: 0, // No deadline — AFK handled by timer
      ball: { position: { x: 0.5, y: 0.4 }, velocity: { x: 0, y: 0 }, airTime: banConfig.airTime, launchTime: 0, state: 'held' as const },
      sticksRemaining: 10,
      cycleInBan: 1,
      totalCyclesInBan: banConfig.cyclesNeeded,
      sticksPickedThisCycle: 0,
    };
    // Generate fresh sticks for new bàn
    const { StickGenerator } = require('../game/StickGenerator');
    const stickGen = new StickGenerator();
    room.gameState.sticks = stickGen.generateStickPositions();
    emitTossPhase(io, room, playerManager, roomManager);
    // AFK auto-fail for toss
    setPhaseTimer(room.id, () => {
      autoFailPhase(io, room, playerManager, roomManager, 'toss', 'Het thoi gian hat bong!');
    }, TIMING_CONFIG.AFK_TIMEOUT);
  }, TIMING_CONFIG.BAN_SUCCESS_DELAY);
}

function schedulePhaseTransition(
  io: Server, room: GameRoom,
  playerManager: PlayerManager, roomManager: RoomManager,
  state: GameState
) {
  setTimeout(() => {
    try {
      if (!room.gameState) return;
      const gameLogic = gameInstances.get(room.id);
      if (!gameLogic) return;

      // Single player: don't switch turns, just restart toss for same player
      if (room.singlePlayer) {
        room.gameState.phase = 'toss';
        room.gameState.phaseStartedAt = Date.now();
        room.gameState.phaseDeadline = 0;
        // Reset ball
        const banConfig = room.gameState.currentBanConfig;
        room.gameState.ball = {
          position: { x: 0.5, y: 0.4 }, velocity: { x: 0, y: 0 },
          airTime: banConfig.airTime, launchTime: 0, state: 'held' as const,
        };
        emitTossPhase(io, room, playerManager, roomManager);
        setPhaseTimer(room.id, () => {
          autoFailPhase(io, room, playerManager, roomManager, 'toss', 'Het thoi gian hat bong!');
        }, TIMING_CONFIG.AFK_TIMEOUT);
        return;
      }

      const playerIds = Object.keys(state.players);
      const otherPlayer = playerIds.find(id => id !== state.currentTurn);

      if (otherPlayer) {
        const switchResult = gameLogic.switchTurn(room.gameState);
        room.gameState = switchResult.newState;

        // If switchTurn determined game is over (next player already finished)
        if (switchResult.gameOver) {
          handleGameOver(io, room, playerManager, roomManager, room.gameState);
          return;
        }

        // Emit full active debuffs for BOTH players (debuffs persist all game)
        const currentTurnId = room.gameState.currentTurn;

        // Emit debuffs for both players so each client updates activeDebuffs + opponentDebuffs
        for (const pid of playerIds) {
          const debuffs = room.gameState.activeEffects[pid]?.activeDebuffs || [];
          if (debuffs.length > 0) {
            emitToRoom(io, room, playerManager, SERVER_EVENTS.DEBUFF_ACTIVE, {
              playerId: pid,
              debuffs,
            });
          }
        }

        const allDebuffs = room.gameState.activeEffects[currentTurnId]?.activeDebuffs || [];
        if (allDebuffs.length > 0) {
          // Emit scrambled sticks if scramble is active
          if (allDebuffs.includes('SCRAMBLE')) {
            emitToRoom(io, room, playerManager, SERVER_EVENTS.STICKS_SCRAMBLED, {
              sticks: room.gameState.sticks,
            });
          }

          // Mini-game triggers
          const glRef = gameInstances.get(room.id);
          if (allDebuffs.includes('OAN_TU_TI') && glRef) {
            startOanTuTi(io, room, playerManager, roomManager);
          }
          if (allDebuffs.includes('BOM_NO') && glRef) {
            emitToPlayer(io, playerManager, currentTurnId, SERVER_EVENTS.BOM_START, {
              timer: AUGMENT_CONFIG.BOM_TIMER,
            });
          }
          if (allDebuffs.includes('MINI_MATH') && glRef) {
            const mathProblem = glRef.augmentManager.generateMathProblem();
            emitToPlayer(io, playerManager, currentTurnId, SERVER_EVENTS.MINI_MATH_START, {
              problem: mathProblem.problem,
              choices: mathProblem.choices,
              timeout: AUGMENT_CONFIG.MINI_MATH_TIMEOUT,
              correctAnswer: mathProblem.correctAnswer,
            });
          }
          if (allDebuffs.includes('ORDERED_PICK') && room.gameState) {
            const order = glRef?.augmentManager.generatePickOrder(room.gameState.sticks) || [];
            emitToPlayer(io, playerManager, currentTurnId, SERVER_EVENTS.ORDERED_PICK_ORDER, {
              order,
            });
          }
          if (allDebuffs.includes('REVERSE_PHASE')) {
            emitToRoom(io, room, playerManager, SERVER_EVENTS.REVERSE_PHASE_ACTIVE, {
              playerId: currentTurnId,
            });
          }
        }

        emitToRoom(io, room, playerManager, SERVER_EVENTS.PHASE_TURN_SWITCH, {
          nextPlayerId: room.gameState.currentTurn,
        });

        setTimeout(() => {
          if (!room.gameState) return;
          emitTossPhase(io, room, playerManager, roomManager);
          // AFK auto-fail for toss
          setPhaseTimer(room.id, () => {
            autoFailPhase(io, room, playerManager, roomManager, 'toss', 'Het thoi gian hat bong!');
          }, TIMING_CONFIG.AFK_TIMEOUT);
        }, TIMING_CONFIG.TURN_SWITCH_DELAY);
      }
    } catch (err) {
      console.error('[GAME] schedulePhaseTransition error:', err);
    }
  }, TIMING_CONFIG.PHASE_TRANSITION_DELAY);
}

function handleGameOver(
  io: Server, room: GameRoom,
  playerManager: PlayerManager, roomManager: RoomManager,
  state: GameState
) {
  const gameLogic = gameInstances.get(room.id);
  if (!gameLogic) return;

  clearPhaseTimer(room.id);

  const result = gameLogic.checkWinCondition(state);
  if (!result) return;

  // Fill in display names
  for (const [pid, score] of Object.entries(result.finalScores)) {
    if (pid === '__bot__') {
      score.displayName = 'Bot';
      continue;
    }
    const p = playerManager.getById(pid);
    if (p) score.displayName = p.displayName;
  }

  emitToRoom(io, room, playerManager, SERVER_EVENTS.GAME_OVER, { result });

  roomManager.setGameState(room.id, 'finished');
  gameInstances.delete(room.id);

  // Cleanup room after delay
  setTimeout(() => {
    for (const pid of room.players) {
      if (pid && pid !== '__bot__') playerManager.setCurrentRoom(pid, null);
    }
    roomManager.deleteRoom(room.id);
  }, 10000);
}

function handleDisconnectTimeout(
  playerId: string, io: Server,
  playerManager: PlayerManager, roomManager: RoomManager
) {
  disconnectTimers.delete(playerId);
  const player = playerManager.getById(playerId);
  if (!player?.currentRoomId) return;

  const room = roomManager.getById(player.currentRoomId);
  if (!room?.gameState) return;

  clearPhaseTimer(room.id);

  // Opponent wins
  const opponentId = room.players.find(id => id !== null && id !== playerId);
  if (!opponentId) return;

  room.gameState.phase = 'game_over';
  const result = {
    winnerId: opponentId,
    loserId: playerId,
    reason: 'opponent_disconnected' as const,
    finalScores: {} as any,
    duration: Date.now() - room.gameState.startedAt,
  };

  for (const pid of room.players) {
    if (!pid) continue;
    const p = playerManager.getById(pid);
    result.finalScores[pid] = {
      playerId: pid,
      displayName: p?.displayName || '',
      highestBan: room.gameState.players[pid]?.currentBan || 1,
      totalScore: room.gameState.players[pid]?.totalScore || 0,
      perfectCount: 0, goodCount: 0, missCount: 0, maxCombo: 0,
    };
  }

  emitToRoom(io, room, playerManager, SERVER_EVENTS.GAME_OVER, { result });
  roomManager.setGameState(room.id, 'finished');
  gameInstances.delete(room.id);

  setTimeout(() => {
    for (const pid of room.players) {
      if (pid) playerManager.setCurrentRoom(pid, null);
    }
    roomManager.deleteRoom(room.id);
  }, 5000);
}
