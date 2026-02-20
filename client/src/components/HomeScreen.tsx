import React, { useState } from 'react';
import { useGameStore } from '../stores/gameStore';

// Inline SVG logo: crossed sticks with ball above
function GameLogo() {
  return (
    <svg width="80" height="60" viewBox="0 0 80 60" style={{ display: 'block', margin: '0 auto 8px' }}>
      {/* Ball */}
      <circle cx="40" cy="12" r="8" fill="#C41E3A"/>
      <circle cx="37" cy="10" r="2" fill="rgba(255,255,255,0.3)"/>
      {/* Crossed sticks */}
      <line x1="12" y1="50" x2="56" y2="26" stroke="#B8860B" strokeWidth="4" strokeLinecap="round"/>
      <line x1="24" y1="26" x2="68" y2="50" stroke="#DAA520" strokeWidth="4" strokeLinecap="round"/>
      {/* Stick nodes */}
      <circle cx="30" cy="34" r="2.5" fill="#8B6914"/>
      <circle cx="50" cy="34" r="2.5" fill="#8B6914"/>
    </svg>
  );
}

// Decorative Vietnamese banner frame around title
function TitleBanner({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ position: 'relative', display: 'inline-block', padding: '0 16px' }}>
      {/* Left ornament */}
      <svg style={{ position: 'absolute', left: -8, top: '50%', transform: 'translateY(-50%)' }}
        width="20" height="40" viewBox="0 0 20 40">
        <path d="M16 4 Q4 10 4 20 Q4 30 16 36" fill="none" stroke="#DAA520" strokeWidth="2" strokeLinecap="round"/>
        <circle cx="16" cy="4" r="2" fill="#DAA520"/>
        <circle cx="16" cy="36" r="2" fill="#DAA520"/>
      </svg>
      {children}
      {/* Right ornament */}
      <svg style={{ position: 'absolute', right: -8, top: '50%', transform: 'translateY(-50%)' }}
        width="20" height="40" viewBox="0 0 20 40">
        <path d="M4 4 Q16 10 16 20 Q16 30 4 36" fill="none" stroke="#DAA520" strokeWidth="2" strokeLinecap="round"/>
        <circle cx="4" cy="4" r="2" fill="#DAA520"/>
        <circle cx="4" cy="36" r="2" fill="#DAA520"/>
      </svg>
    </div>
  );
}

export default function HomeScreen() {
  const { auth, quickJoin, quickMatch, createRoom, joinRoom, playSinglePlayer, ui } = useGameStore();
  const [name, setName] = useState(localStorage.getItem('dc_name') || '');
  const [roomCode, setRoomCode] = useState('');
  const [nameError, setNameError] = useState('');

  const handleQuickJoin = async (action: 'match' | 'create' | 'single' | 'sandbox') => {
    if (!auth) {
      if (name.trim().length < 2 || name.trim().length > 20) {
        setNameError('Tên phải từ 2-20 ký tự');
        return;
      }
      setNameError('');
      await quickJoin(name.trim());
      setTimeout(() => {
        if (action === 'match') useGameStore.getState().quickMatch();
        else if (action === 'create') useGameStore.getState().createRoom();
        else if (action === 'sandbox') useGameStore.getState().playSandbox();
        else useGameStore.getState().playSinglePlayer();
      }, 500);
    } else {
      if (action === 'match') quickMatch();
      else if (action === 'create') createRoom();
      else if (action === 'sandbox') useGameStore.getState().playSandbox();
      else playSinglePlayer();
    }
  };

  const handleJoinRoom = async () => {
    if (roomCode.length !== 6) return;
    if (!auth) {
      if (name.trim().length < 2) {
        setNameError('Vui lòng nhập tên trước');
        return;
      }
      await quickJoin(name.trim());
      setTimeout(() => useGameStore.getState().joinRoom(roomCode), 500);
    } else {
      joinRoom(roomCode);
    }
  };

  const wins = parseInt(localStorage.getItem('dc_wins') || '0');
  const losses = parseInt(localStorage.getItem('dc_losses') || '0');

  return (
    <div className="screen screen-center screen-home" style={{ padding: 'var(--sp-4)' }}>
      {/* Title block */}
      <div style={{ textAlign: 'center', marginBottom: 'var(--sp-6)' }}>
        <GameLogo />
        <TitleBanner>
          <h1 style={{
            fontFamily: 'var(--font-heading)',
            color: 'var(--c-primary)',
            fontSize: '2rem',
            marginBottom: 'var(--sp-1)',
            textShadow: '0 2px 8px rgba(196, 30, 58, 0.15)',
          }}>
            Đánh Chuyền Online
          </h1>
        </TitleBanner>
        <p style={{ color: 'var(--c-text-light)', fontStyle: 'italic', fontSize: '0.9rem' }}>
          Trò chơi dân gian Việt Nam
        </p>
      </div>

      {/* Name input */}
      {!auth && (
        <div style={{ marginBottom: 'var(--sp-4)', width: '100%', maxWidth: 340 }}>
          <input
            className="input"
            type="text"
            placeholder="Nhập tên của bạn..."
            value={name}
            onChange={e => {
              setName(e.target.value);
              if (e.target.value.trim().length >= 2) setNameError('');
            }}
            maxLength={20}
            style={{ width: '100%', fontSize: '1.1rem', textAlign: 'center' }}
          />
          {nameError && (
            <p style={{ color: 'var(--c-error)', fontSize: '0.85rem', marginTop: 'var(--sp-1)', textAlign: 'center' }}>
              {nameError}
            </p>
          )}
        </div>
      )}

      {auth && (
        <p style={{ textAlign: 'center', marginBottom: 'var(--sp-4)', color: 'var(--c-text-light)' }}>
          Xin chào, <strong>{auth.displayName}</strong>!
        </p>
      )}

      {/* Action buttons */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', width: '100%', maxWidth: 340 }}>
        <button
          className="btn btn-primary btn-large btn-block"
          onClick={() => handleQuickJoin('match')}
          disabled={ui.connecting}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" style={{ flexShrink: 0 }}>
            <polygon points="4,2 16,9 4,16" fill="currentColor"/>
          </svg>
          {ui.connecting ? 'Đang kết nối...' : 'Tìm Trận Nhanh'}
        </button>

        <button
          className="btn btn-secondary btn-large btn-block"
          onClick={() => handleQuickJoin('single')}
          disabled={ui.connecting}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" style={{ flexShrink: 0 }}>
            <circle cx="9" cy="7" r="3.5" fill="none" stroke="currentColor" strokeWidth="2"/>
            <path d="M3 16 Q3 12 9 12 Q15 12 15 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
          Chơi Đơn
        </button>

        <button
          className="btn btn-secondary btn-large btn-block"
          onClick={() => handleQuickJoin('create')}
          disabled={ui.connecting}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" style={{ flexShrink: 0 }}>
            <rect x="3" y="3" width="12" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="2"/>
            <line x1="9" y1="6" x2="9" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            <line x1="6" y1="9" x2="12" y2="9" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
          Tạo Phòng Riêng
        </button>

        <button
          className="btn btn-secondary btn-large btn-block"
          onClick={() => handleQuickJoin('sandbox')}
          disabled={ui.connecting}
          style={{ borderStyle: 'dashed' }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" style={{ flexShrink: 0 }}>
            <circle cx="9" cy="9" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5"/>
            <circle cx="9" cy="9" r="2" fill="currentColor"/>
            <line x1="9" y1="2.5" x2="9" y2="5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            <line x1="9" y1="13" x2="9" y2="15.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            <line x1="2.5" y1="9" x2="5" y2="9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            <line x1="13" y1="9" x2="15.5" y2="9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
          Sandbox
        </button>

        <div style={{
          display: 'flex', gap: 'var(--sp-2)',
          alignItems: 'stretch', marginTop: 'var(--sp-2)',
        }}>
          <input
            className="input"
            type="text"
            placeholder="Mã phòng"
            value={roomCode}
            onChange={e => setRoomCode(e.target.value.toUpperCase().slice(0, 6))}
            maxLength={6}
            style={{ flex: 1, textAlign: 'center', letterSpacing: '0.2em', textTransform: 'uppercase' }}
          />
          <button
            className="btn btn-outline"
            onClick={handleJoinRoom}
            disabled={roomCode.length !== 6 || ui.connecting}
            style={{ whiteSpace: 'nowrap' }}
          >
            Vào Phòng
          </button>
        </div>
      </div>

      {/* Stats card */}
      {(wins > 0 || losses > 0) && (
        <div className="card" style={{
          marginTop: 'var(--sp-6)', textAlign: 'center',
          width: '100%', maxWidth: 340,
        }}>
          <div style={{
            display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 'var(--sp-4)',
          }}>
            <div style={{ textAlign: 'center' }}>
              <svg width="20" height="20" viewBox="0 0 20 20" style={{ display: 'block', margin: '0 auto 2px' }}>
                <path d="M10 2 L12 7 L17 7 L13 10 L14.5 15 L10 12 L5.5 15 L7 10 L3 7 L8 7 Z" fill="#DAA520"/>
              </svg>
              <p style={{ color: 'var(--c-success)', fontSize: '1.2rem', fontWeight: 'bold' }}>{wins}</p>
              <p style={{ color: 'var(--c-text-light)', fontSize: '0.75rem' }}>Thắng</p>
            </div>
            <div style={{ width: 1, height: 36, background: 'var(--c-border)' }}/>
            <div style={{ textAlign: 'center' }}>
              <svg width="20" height="20" viewBox="0 0 20 20" style={{ display: 'block', margin: '0 auto 2px' }}>
                <circle cx="10" cy="10" r="7" fill="none" stroke="#999" strokeWidth="2"/>
                <line x1="7" y1="7" x2="13" y2="13" stroke="#999" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              <p style={{ color: 'var(--c-error)', fontSize: '1.2rem', fontWeight: 'bold' }}>{losses}</p>
              <p style={{ color: 'var(--c-text-light)', fontSize: '0.75rem' }}>Thua</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
