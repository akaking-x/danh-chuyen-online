# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Đánh Chuyền Online** — a Vietnamese traditional stick-juggling game ("đánh chuyền") as a real-time multiplayer web game for 2 players. All UI text is in Vietnamese.

## Commands

```bash
# Install all dependencies (root + shared + server + client)
npm run setup

# Development with hot reload (server tsx watch + Vite client + Cloudflare tunnel)
chmod +x scripts/dev.sh && ./scripts/dev.sh

# Or run server and client separately:
npm run dev:server    # tsx watch server/src/index.ts on port 3456
npm run dev:client    # Vite dev server on port 5173

# Build for production
npm run build         # Builds client (tsc + vite build) then server (tsc)

# Start production server
npm start             # node server/dist/index.js

# Cloudflare tunnel for mobile testing
npm run tunnel        # Tunnels localhost:3456
```

## Architecture

Monorepo with three packages — `shared/`, `server/`, `client/` — no workspace manager, just npm scripts with `cd`.

### shared/ (Contract Layer — complete)
TypeScript-only package exporting types, socket events, and constants. Barrel-exported via `index.ts`. Contains:
- **types.ts** — All interfaces: `Player`, `GameRoom`, `GameState`, `PlayerGameState`, `StickState`, `BallState`, result types (`TossResult`, `CatchResult`, etc.), `BanConfig`, `DongDaoData`
- **events.ts** — `CLIENT_EVENTS` / `SERVER_EVENTS` string constants + `ServerToClientPayloads` / `ClientToServerPayloads` type-safe payload interfaces
- **constants.ts** — `SERVER_CONFIG`, `TIMING_CONFIG`, `SCORE_CONFIG`, `DIFFICULTY`, `DONG_DAO` (12 bàn with lyrics/beats), `EMOJI_SET`, `THEME`, `CANVAS_CONFIG`

### server/ (Node.js + Express + Socket.IO)
- CommonJS module, compiled to `dist/` via `tsc`
- Server runs on port 3456, serves `../client/dist` as static in production
- Planned structure: `src/player/` (auth/session), `src/room/` (room/matchmaking), `src/socket/` (handlers/middleware), `src/game/` (pure game logic)

### client/ (React 18 + Vite + Zustand)
- ESM module, Vite dev server on port 5173
- Vite proxies `/api` and `/socket.io` to `localhost:3456`
- State routing (no react-router) between screens: home → waiting → game → result
- HTML5 Canvas for game rendering (3:4 aspect ratio, max 600px)
- `public/index.html` and `src/styles/global.css` are complete with mobile-optimized setup

### Path Aliases
Both client and server tsconfigs define `@shared/*` → `../shared/*`. Vite resolves this alias in `vite.config.ts`. In server code, use relative imports (`../../shared/`) since CommonJS doesn't support path aliases at runtime without extra tooling (tsx handles it in dev).

## Key Design Principles

- **Server-authoritative**: All game logic runs on the server. Client sends only user input (tap timestamps, power bar stop, stick index). Never compute game results client-side.
- **Immutable state**: Game logic functions return new state objects via spread operator. Never mutate `GameState` directly.
- **Pure game logic**: `server/src/game/` classes must be pure — no Express, Socket.IO, or network dependencies.
- **Mobile-first**: Design for 375px viewport first. Touch targets ≥ 44px. Use `onPointerDown` for game actions (not `onClick`). Set `touch-action: none` on canvas.
- **Type-safe sockets**: Use event names from `CLIENT_EVENTS`/`SERVER_EVENTS` and payload types from shared for all socket communication.

## Game Flow

12 "bàn" (rounds) with increasing difficulty. Each bàn follows a phase machine:
`countdown → toss → pick → catch → [chant for bàn 11,12] → ban_success` or `turn_fail → turn_switch`

Difficulty scales across bàns: sweet spot shrinks (50% → 15%), air time decreases (3500ms → 1600ms), catch window tightens (350ms → 100ms). Scoring uses timing ratings (perfect/good/ok/miss) with combo multipliers (up to 2.0x).

## Conventions

- Server log prefixes: `[AUTH]`, `[ROOM]`, `[SOCKET]`, `[GAME]`
- Room codes: 6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no ambiguous I/O/0/1)
- Rate limit: 15 socket events/sec per client
- Reconnect window: 30s disconnect tolerance before opponent auto-wins
- CSS: use variables from `global.css` (`--c-primary`, `--sp-4`, etc.)
- Canvas: scale by `devicePixelRatio` for Retina displays
