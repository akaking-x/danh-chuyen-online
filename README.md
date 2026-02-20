# 🎋 Đánh Chuyền Online

> Trò chơi dân gian Việt Nam "Đánh Chuyền" phiên bản multiplayer online 2 người chơi.

## Cấu trúc dự án

```
danh-chuyen-online/
├── shared/              ✅ Types, events, constants (đã có)
├── server/src/          🔵 Agent 1 — Backend
│   ├── index.ts
│   ├── player/          Auth & session
│   ├── room/            Room & matchmaking
│   ├── socket/          WebSocket handlers
│   └── game/            🟢 Agent 2 — Game Logic
├── client/src/          🔴 Agent 3 — Frontend
│   ├── components/      React screens
│   ├── game/            Canvas renderer
│   ├── socket/          Socket.IO client
│   ├── stores/          Zustand state
│   └── styles/          ✅ CSS theme (đã có)
└── scripts/             ✅ Run & dev scripts (đã có)
```

## Quick Start

```bash
# Cài đặt
npm run setup

# Dev mode (hot reload + Cloudflare tunnel)
chmod +x scripts/dev.sh && ./scripts/dev.sh

# Production
chmod +x scripts/run.sh && ./scripts/run.sh
```

## Tech Stack

- **Server:** Node.js + Express + Socket.IO + TypeScript
- **Client:** React + Vite + HTML5 Canvas + Zustand
- **Auth:** In-memory (UUID token, no database)
- **Tunnel:** Cloudflare Quick Tunnel (test mobile)

## Test trên điện thoại

Sau khi chạy `./scripts/dev.sh`, Cloudflare Tunnel tạo URL public.
Mở URL trên 2 thiết bị khác nhau để test multiplayer.
