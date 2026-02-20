import React, { useEffect, useMemo } from 'react';
import { useGameStore } from '../stores/gameStore';

// Trophy SVG for winner
function TrophySvg() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" style={{
      display: 'block', margin: '0 auto 8px',
      animation: 'crownBounce 2s ease-in-out infinite',
      filter: 'drop-shadow(0 2px 8px rgba(218, 165, 32, 0.4))',
    }}>
      {/* Cup */}
      <path d="M14 10 L34 10 L32 28 Q28 34 24 34 Q20 34 16 28 Z" fill="#DAA520"/>
      <path d="M14 10 L34 10 L33 20 Q28 12 14 10 Z" fill="#FFD700" opacity="0.6"/>
      {/* Handles */}
      <path d="M14 14 Q6 14 6 22 Q6 28 14 26" fill="none" stroke="#DAA520" strokeWidth="3" strokeLinecap="round"/>
      <path d="M34 14 Q42 14 42 22 Q42 28 34 26" fill="none" stroke="#DAA520" strokeWidth="3" strokeLinecap="round"/>
      {/* Base */}
      <rect x="20" y="34" width="8" height="4" rx="1" fill="#B8860B"/>
      <rect x="16" y="38" width="16" height="4" rx="2" fill="#DAA520"/>
      {/* Star */}
      <path d="M24 16 L25.5 20 L30 20 L26.5 23 L28 27 L24 24 L20 27 L21.5 23 L18 20 L22.5 20 Z" fill="#FFF8DC"/>
    </svg>
  );
}

// Enhanced confetti with varied shapes
function Confetti() {
  const pieces = useMemo(() => {
    const colors = ['#C41E3A', '#DAA520', '#4CAF50', '#2196F3', '#FFD700', '#FF6B35', '#9C27B0'];
    return Array.from({ length: 24 }).map((_, i) => ({
      left: `${Math.random() * 100}%`,
      color: colors[i % colors.length],
      delay: `${Math.random() * 0.8}s`,
      duration: `${2.5 + Math.random() * 1.5}s`,
      width: Math.random() > 0.5 ? 8 : 6,
      height: Math.random() > 0.5 ? 8 : 12,
      borderRadius: Math.random() > 0.5 ? '50%' : '2px',
    }));
  }, []);

  return (
    <>
      {pieces.map((p, i) => (
        <div key={i} className="confetti-piece" style={{
          left: p.left,
          width: p.width,
          height: p.height,
          borderRadius: p.borderRadius,
          background: p.color,
          animationDelay: p.delay,
          animationDuration: p.duration,
        }} />
      ))}
    </>
  );
}

// Rain effect for defeat
function RainEffect() {
  const drops = useMemo(() =>
    Array.from({ length: 20 }).map((_, i) => ({
      left: `${(i / 20) * 100 + Math.random() * 5}%`,
      height: 15 + Math.random() * 25,
      delay: `${Math.random() * 2}s`,
      duration: `${1 + Math.random() * 0.8}s`,
    })),
  []);

  return (
    <>
      {drops.map((d, i) => (
        <div key={i} className="rain-drop" style={{
          left: d.left,
          height: d.height,
          animationDelay: d.delay,
          animationDuration: d.duration,
        }} />
      ))}
    </>
  );
}

export default function ResultScreen() {
  const { auth, gameResult, goHome, quickMatch } = useGameStore();
  const myId = auth?.playerId;

  const isWinner = gameResult?.winnerId === myId;
  const isDraw = gameResult?.reason === 'draw';

  const myScore = myId ? gameResult?.finalScores[myId] : null;
  const opponentScore = gameResult
    ? Object.values(gameResult.finalScores).find(s => s.playerId !== myId)
    : null;

  // Save stats
  useEffect(() => {
    if (!gameResult || !myId) return;
    if (isWinner) {
      const wins = parseInt(localStorage.getItem('dc_wins') || '0') + 1;
      localStorage.setItem('dc_wins', String(wins));
    } else if (!isDraw) {
      const losses = parseInt(localStorage.getItem('dc_losses') || '0') + 1;
      localStorage.setItem('dc_losses', String(losses));
    }
  }, [gameResult, myId, isWinner, isDraw]);

  const reasonText: Record<string, string> = {
    completed_all: 'Hoàn thành tất cả bàn!',
    higher_ban: 'Đi xa hơn đối thủ!',
    higher_score: 'Điểm cao hơn!',
    opponent_disconnected: 'Đối thủ mất kết nối',
    opponent_forfeit: 'Đối thủ bỏ cuộc',
    draw: 'Hoà!',
  };

  const duration = gameResult?.duration
    ? `${Math.floor(gameResult.duration / 60000)}:${String(Math.floor((gameResult.duration % 60000) / 1000)).padStart(2, '0')}`
    : '';

  const bgClass = isWinner ? 'screen-result-win' : (!isDraw ? 'screen-result-lose' : '');

  return (
    <div className={`screen screen-center ${bgClass}`} style={{ padding: 'var(--sp-4)', position: 'relative', overflow: 'hidden' }}>
      {/* Background effects */}
      {isWinner && <Confetti />}
      {!isWinner && !isDraw && <RainEffect />}

      {/* Winner announcement */}
      <div style={{ textAlign: 'center', marginBottom: 'var(--sp-4)', position: 'relative', zIndex: 1 }}>
        {isWinner && (
          <>
            <TrophySvg />
            <h1 style={{
              fontFamily: 'var(--font-heading)',
              color: 'var(--c-secondary)',
              fontSize: '2.5rem',
              marginBottom: 'var(--sp-1)',
              textShadow: '0 2px 12px rgba(218, 165, 32, 0.3)',
            }}>
              Chiến Thắng!
            </h1>
          </>
        )}
        {!isWinner && !isDraw && (
          <h1 style={{
            fontFamily: 'var(--font-heading)',
            color: 'var(--c-text-light)',
            fontSize: '2rem',
          }}>
            Thua Cuộc
          </h1>
        )}
        {isDraw && (
          <h1 style={{
            fontFamily: 'var(--font-heading)',
            color: 'var(--c-secondary)',
            fontSize: '2rem',
          }}>
            Hoà!
          </h1>
        )}
        <p style={{ color: 'var(--c-text-light)', marginTop: 'var(--sp-1)' }}>
          {reasonText[gameResult?.reason || 'draw']}
        </p>
      </div>

      {/* Score comparison */}
      <div style={{
        display: 'flex', gap: 'var(--sp-3)',
        marginBottom: 'var(--sp-4)',
        position: 'relative', zIndex: 1,
        width: '100%', maxWidth: 380,
      }}>
        {/* My score */}
        <div className="card" style={{
          flex: 1, textAlign: 'center',
          border: isWinner ? '2px solid var(--c-secondary)' : '1px solid rgba(224,213,197,0.6)',
          background: isWinner ? 'rgba(255, 248, 220, 0.9)' : 'var(--c-surface)',
        }}>
          {isWinner && (
            <svg width="16" height="16" viewBox="0 0 16 16" style={{ display: 'block', margin: '-2px auto 4px' }}>
              <path d="M8 1 L9.5 5.5 L14 5.5 L10.5 8 L12 12.5 L8 10 L4 12.5 L5.5 8 L2 5.5 L6.5 5.5 Z" fill="#DAA520"/>
            </svg>
          )}
          <p style={{ fontWeight: 'bold', marginBottom: 'var(--sp-1)', fontSize: '0.9rem' }}>
            {myScore?.displayName || auth?.displayName || 'Bạn'}
          </p>
          <p style={{
            fontSize: '2.2rem', fontWeight: 'bold',
            color: isWinner ? 'var(--c-secondary)' : 'var(--c-primary)',
            lineHeight: 1,
          }}>
            {myScore?.totalScore || 0}
          </p>
          <div style={{ fontSize: '0.78rem', color: 'var(--c-text-light)', marginTop: 'var(--sp-2)' }}>
            <p style={{ display: 'flex', justifyContent: 'space-between', padding: '1px 0' }}>
              <span>Bàn cao nhất</span>
              <strong>{myScore?.highestBan || 0}</strong>
            </p>
            <p style={{ display: 'flex', justifyContent: 'space-between', padding: '1px 0' }}>
              <span>Tuyệt vời</span>
              <strong>{myScore?.perfectCount || 0}</strong>
            </p>
            <p style={{ display: 'flex', justifyContent: 'space-between', padding: '1px 0' }}>
              <span>Combo tối đa</span>
              <strong>{myScore?.maxCombo || 0}</strong>
            </p>
          </div>
        </div>

        {/* Opponent score */}
        <div className="card" style={{
          flex: 1, textAlign: 'center',
          border: !isWinner && !isDraw ? '2px solid var(--c-secondary)' : '1px solid rgba(224,213,197,0.6)',
          background: !isWinner && !isDraw ? 'rgba(255, 248, 220, 0.9)' : 'var(--c-surface)',
        }}>
          {!isWinner && !isDraw && (
            <svg width="16" height="16" viewBox="0 0 16 16" style={{ display: 'block', margin: '-2px auto 4px' }}>
              <path d="M8 1 L9.5 5.5 L14 5.5 L10.5 8 L12 12.5 L8 10 L4 12.5 L5.5 8 L2 5.5 L6.5 5.5 Z" fill="#DAA520"/>
            </svg>
          )}
          <p style={{ fontWeight: 'bold', marginBottom: 'var(--sp-1)', fontSize: '0.9rem' }}>
            {opponentScore?.displayName || 'Đối thủ'}
          </p>
          <p style={{
            fontSize: '2.2rem', fontWeight: 'bold',
            color: (!isWinner && !isDraw) ? 'var(--c-secondary)' : 'var(--c-primary)',
            lineHeight: 1,
          }}>
            {opponentScore?.totalScore || 0}
          </p>
          <div style={{ fontSize: '0.78rem', color: 'var(--c-text-light)', marginTop: 'var(--sp-2)' }}>
            <p style={{ display: 'flex', justifyContent: 'space-between', padding: '1px 0' }}>
              <span>Bàn cao nhất</span>
              <strong>{opponentScore?.highestBan || 0}</strong>
            </p>
            <p style={{ display: 'flex', justifyContent: 'space-between', padding: '1px 0' }}>
              <span>Tuyệt vời</span>
              <strong>{opponentScore?.perfectCount || 0}</strong>
            </p>
            <p style={{ display: 'flex', justifyContent: 'space-between', padding: '1px 0' }}>
              <span>Combo tối đa</span>
              <strong>{opponentScore?.maxCombo || 0}</strong>
            </p>
          </div>
        </div>
      </div>

      {duration && (
        <p style={{
          textAlign: 'center', color: 'var(--c-text-light)', fontSize: '0.82rem',
          marginBottom: 'var(--sp-3)', position: 'relative', zIndex: 1,
        }}>
          Thời gian: {duration}
        </p>
      )}

      <div style={{
        display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)',
        position: 'relative', zIndex: 1,
        width: '100%', maxWidth: 320,
      }}>
        <button
          className="btn btn-primary btn-large btn-block"
          onClick={() => {
            goHome();
            setTimeout(() => useGameStore.getState().quickMatch(), 300);
          }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" style={{ flexShrink: 0 }}>
            <path d="M3 9 A6 6 0 1 1 9 15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            <polyline points="3,5 3,9 7,9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Chơi Lại
        </button>
        <button
          className="btn btn-outline btn-block"
          onClick={goHome}
        >
          Về Trang Chủ
        </button>
      </div>
    </div>
  );
}
