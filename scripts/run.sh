#!/bin/bash
# ============================================================
# ĐÁNH CHUYỀN ONLINE — Setup & Run Script
# Bao gồm Cloudflare Tunnel để test trên điện thoại
# ============================================================

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
NC='\033[0m'

echo -e "${CYAN}"
echo "  🎋 ═══════════════════════════════════════════ 🎋"
echo "       ĐÁNH CHUYỀN ONLINE — Setup & Run"
echo "       Trò chơi dân gian Việt Nam multiplayer"
echo "  🎋 ═══════════════════════════════════════════ 🎋"
echo -e "${NC}"

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

# ─── Step 1: Install dependencies ────────────────────────────

echo -e "${GREEN}[1/5] Cài đặt dependencies...${NC}"

npm install --silent 2>/dev/null

cd server
npm install --silent 2>/dev/null
cd ..

cd client
npm install --silent 2>/dev/null
cd ..

echo -e "${GREEN}  ✓ Dependencies đã cài xong${NC}"

# ─── Step 2: Install cloudflared (nếu chưa có) ──────────────

echo -e "${GREEN}[2/5] Kiểm tra Cloudflare Tunnel...${NC}"

if ! command -v cloudflared &> /dev/null; then
  echo -e "${YELLOW}  → Đang cài cloudflared...${NC}"
  
  if [[ "$OSTYPE" == "linux-gnu"* ]]; then
    # Linux
    curl -sL https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -o /tmp/cloudflared
    chmod +x /tmp/cloudflared
    sudo mv /tmp/cloudflared /usr/local/bin/cloudflared 2>/dev/null || mv /tmp/cloudflared ~/.local/bin/cloudflared
  elif [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    brew install cloudflared 2>/dev/null || {
      curl -sL https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-amd64.tgz | tar xz -C /tmp
      sudo mv /tmp/cloudflared /usr/local/bin/cloudflared
    }
  else
    echo -e "${RED}  ✗ Hệ điều hành chưa hỗ trợ tự cài cloudflared${NC}"
    echo -e "${YELLOW}  → Tải thủ công: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/${NC}"
  fi
  
  echo -e "${GREEN}  ✓ cloudflared đã cài${NC}"
else
  echo -e "${GREEN}  ✓ cloudflared đã có sẵn${NC}"
fi

# ─── Step 3: Build client for production mode ────────────────

echo -e "${GREEN}[3/5] Build client...${NC}"

cd client
npx vite build --outDir dist 2>/dev/null
cd ..

echo -e "${GREEN}  ✓ Client build xong${NC}"

# ─── Step 4: Start server ────────────────────────────────────

echo -e "${GREEN}[4/5] Khởi động server...${NC}"

# Server sẽ serve cả static files từ client/dist
cd server
npx tsx src/index.ts &
SERVER_PID=$!
cd ..

sleep 2

if kill -0 $SERVER_PID 2>/dev/null; then
  echo -e "${GREEN}  ✓ Server chạy tại http://localhost:3456${NC}"
else
  echo -e "${RED}  ✗ Server không khởi động được!${NC}"
  exit 1
fi

# ─── Step 5: Start Cloudflare Tunnel ─────────────────────────

echo -e "${GREEN}[5/5] Mở Cloudflare Tunnel...${NC}"
echo ""
echo -e "${CYAN}  ╔═══════════════════════════════════════════════╗"
echo -e "  ║  Đợi vài giây để lấy URL public...            ║"
echo -e "  ║  URL sẽ hiện bên dưới, dùng để test trên ĐT   ║"
echo -e "  ║  Nhấn Ctrl+C để dừng tất cả                   ║"
echo -e "  ╚═══════════════════════════════════════════════════╝${NC}"
echo ""

# Trap để cleanup khi Ctrl+C
cleanup() {
  echo ""
  echo -e "${YELLOW}Đang dừng...${NC}"
  kill $SERVER_PID 2>/dev/null
  kill $TUNNEL_PID 2>/dev/null
  echo -e "${GREEN}✓ Đã dừng tất cả${NC}"
  exit 0
}
trap cleanup INT TERM

# Start tunnel
cloudflared tunnel --url http://localhost:3456 &
TUNNEL_PID=$!

# Wait
wait $SERVER_PID $TUNNEL_PID
