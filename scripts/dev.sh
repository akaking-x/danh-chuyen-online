#!/bin/bash
# ============================================================
# DEV MODE — Chạy server + client + tunnel đồng thời
# Hot reload cả 2 bên
# ============================================================

set -e

GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
NC='\033[0m'

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

echo -e "${CYAN}"
echo "  🎋 ĐÁNH CHUYỀN ONLINE — Dev Mode"
echo -e "${NC}"

# Install nếu chưa có node_modules
[ ! -d "server/node_modules" ] && (cd server && npm install)
[ ! -d "client/node_modules" ] && (cd client && npm install)
[ ! -d "node_modules" ] && npm install

cleanup() {
  echo -e "\n${YELLOW}Dừng tất cả...${NC}"
  kill $SERVER_PID $CLIENT_PID $TUNNEL_PID 2>/dev/null
  exit 0
}
trap cleanup INT TERM

# Start server (hot reload)
echo -e "${GREEN}▶ Server starting on :3456...${NC}"
cd server && npx tsx watch src/index.ts &
SERVER_PID=$!
cd "$PROJECT_DIR"

sleep 1

# Start client (Vite dev server)
echo -e "${GREEN}▶ Client starting on :5173...${NC}"
cd client && npx vite --host &
CLIENT_PID=$!
cd "$PROJECT_DIR"

sleep 2

# Start tunnel (trỏ vào Vite dev server vì nó đã proxy API)
echo -e "${GREEN}▶ Cloudflare Tunnel starting...${NC}"
echo -e "${CYAN}  → URL tunnel sẽ hiện bên dưới, quét QR hoặc copy link vào ĐT${NC}"
echo ""

if command -v cloudflared &> /dev/null; then
  cloudflared tunnel --url http://localhost:5173 &
  TUNNEL_PID=$!
else
  echo -e "${YELLOW}  ⚠ cloudflared chưa cài, bỏ qua tunnel${NC}"
  echo -e "${YELLOW}  → Cài: npm run tunnel (hoặc chạy scripts/run.sh)${NC}"
  TUNNEL_PID=0
fi

echo ""
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo -e "${GREEN}  Server:  http://localhost:3456${NC}"
echo -e "${GREEN}  Client:  http://localhost:5173${NC}"
echo -e "${GREEN}  Tunnel:  (xem URL bên trên)${NC}"
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo -e "${YELLOW}  Ctrl+C để dừng tất cả${NC}"
echo ""

wait
