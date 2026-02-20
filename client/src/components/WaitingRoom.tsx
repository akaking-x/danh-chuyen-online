import React, { useState } from 'react';
import { useGameStore } from '../stores/gameStore';

// Decorative avatar ring
function AvatarRing({ letter, color, ready }: { letter: string; color: string; ready: boolean }) {
  return (
    <div style={{
      position: 'relative',
      width: 56, height: 56,
      margin: '0 auto var(--sp-2)',
    }}>
      {/* Ornament ring */}
      <svg width="56" height="56" viewBox="0 0 56 56" style={{ position: 'absolute', inset: 0 }}>
        <circle cx="28" cy="28" r="26" fill="none" stroke={ready ? '#2E8B57' : '#E0D5C5'}
          strokeWidth="2" strokeDasharray={ready ? 'none' : '4 3'}/>
        {ready && (
          <>
            <circle cx="28" cy="2" r="3" fill="#2E8B57"/>
            <circle cx="28" cy="54" r="3" fill="#2E8B57"/>
            <circle cx="2" cy="28" r="3" fill="#2E8B57"/>
            <circle cx="54" cy="28" r="3" fill="#2E8B57"/>
          </>
        )}
      </svg>
      {/* Avatar circle */}
      <div style={{
        width: 44, height: 44, borderRadius: '50%',
        background: color, color: '#fff',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '1.2rem', fontWeight: 'bold',
        position: 'absolute', top: 6, left: 6,
        animation: ready ? 'avatarReadyPulse 2s ease-in-out infinite' : 'none',
      }}>
        {letter}
      </div>
    </div>
  );
}

export default function WaitingRoom() {
  const { auth, room, leaveRoom, setReady, ui } = useGameStore();
  const [copied, setCopied] = useState(false);

  const copyCode = () => {
    if (room?.code) {
      navigator.clipboard.writeText(room.code).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  // Countdown display
  const countdown = ui.countdown;

  if (countdown !== null && countdown > 0) {
    return (
      <div className="screen screen-center screen-waiting">
        <div style={{
          fontSize: '6rem', fontWeight: 'bold',
          color: 'var(--c-primary)', fontFamily: 'var(--font-heading)',
          animation: 'countdownPop 0.8s ease-out',
          textShadow: '0 4px 20px rgba(196, 30, 58, 0.3)',
        }}>
          {countdown}
        </div>
        <p style={{ color: 'var(--c-text-light)', marginTop: 'var(--sp-2)', fontWeight: '600' }}>
          Chuẩn bị...
        </p>
      </div>
    );
  }

  return (
    <div className="screen screen-center screen-waiting" style={{ padding: 'var(--sp-4)', paddingTop: 56 }}>
      <h2 style={{
        fontFamily: 'var(--font-heading)',
        color: 'var(--c-primary)',
        marginBottom: 'var(--sp-4)',
        textAlign: 'center',
      }}>
        Phòng chờ
      </h2>

      {/* Room code card */}
      {room?.code && (
        <div className="card" style={{
          textAlign: 'center', marginBottom: 'var(--sp-4)',
          maxWidth: 280, width: '100%',
        }}>
          <p style={{ fontSize: '0.82rem', color: 'var(--c-text-light)', marginBottom: 'var(--sp-1)' }}>
            Mã phòng
          </p>
          <p style={{
            fontSize: '2rem', fontWeight: 'bold', letterSpacing: '0.3em',
            color: 'var(--c-primary)', fontFamily: 'monospace',
            background: 'var(--c-surface-alt)',
            borderRadius: 'var(--r-sm)',
            padding: '4px 0',
            border: '1px dashed var(--c-border)',
          }}>
            {room.code}
          </p>
          <button
            className="btn btn-outline"
            onClick={copyCode}
            style={{ marginTop: 'var(--sp-2)', fontSize: '0.82rem', padding: '4px 16px', minHeight: 36 }}
          >
            {copied ? 'Đã sao chép!' : 'Sao chép mã'}
          </button>
        </div>
      )}

      {/* Player slots */}
      <div style={{
        display: 'flex', gap: 'var(--sp-3)',
        justifyContent: 'center', marginBottom: 'var(--sp-4)',
        width: '100%', maxWidth: 360,
      }}>
        {/* Player 1 slot */}
        <div className="card" style={{
          flex: 1, maxWidth: 160, textAlign: 'center',
          border: room?.myReady ? '2px solid var(--c-success)' : '1px solid rgba(224,213,197,0.6)',
          transition: 'border-color 0.3s',
        }}>
          <AvatarRing
            letter={auth?.displayName?.charAt(0).toUpperCase() || '?'}
            color="var(--c-primary)"
            ready={!!room?.myReady}
          />
          <p style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>
            {auth?.displayName || 'Bạn'}
          </p>
          {room?.myReady && (
            <p style={{ color: 'var(--c-success)', fontSize: '0.78rem', marginTop: 'var(--sp-1)', fontWeight: '600' }}>
              Sẵn sàng!
            </p>
          )}
        </div>

        {/* VS divider */}
        <div style={{
          display: 'flex', alignItems: 'center', fontWeight: 'bold',
          color: 'var(--c-text-light)', fontSize: '0.9rem',
        }}>
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: 'var(--c-surface-alt)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '2px solid var(--c-border)',
          }}>
            VS
          </div>
        </div>

        {/* Player 2 slot */}
        <div className="card" style={{
          flex: 1, maxWidth: 160, textAlign: 'center',
          border: room?.opponentReady ? '2px solid var(--c-success)' : '1px solid rgba(224,213,197,0.6)',
          transition: 'border-color 0.3s',
        }}>
          {room?.opponent ? (
            <>
              <AvatarRing
                letter={room.opponent.displayName.charAt(0).toUpperCase()}
                color="var(--c-secondary)"
                ready={!!room.opponentReady}
              />
              <p style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>
                {room.opponent.displayName}
              </p>
              {room.opponentReady && (
                <p style={{ color: 'var(--c-success)', fontSize: '0.78rem', marginTop: 'var(--sp-1)', fontWeight: '600' }}>
                  Sẵn sàng!
                </p>
              )}
            </>
          ) : (
            <>
              <div style={{
                width: 56, height: 56, margin: '0 auto var(--sp-2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <div style={{
                  width: 44, height: 44, borderRadius: '50%',
                  background: '#eee', color: '#999',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '1.5rem',
                  border: '2px dashed #ccc',
                }}>
                  ?
                </div>
              </div>
              <p style={{ color: 'var(--c-text-light)', fontSize: '0.9rem' }}>
                Đang chờ...
              </p>
              <div className="spinner" style={{ margin: 'var(--sp-2) auto 0', width: 28, height: 28 }} />
            </>
          )}
        </div>
      </div>

      {/* Action buttons */}
      <div style={{ width: '100%', maxWidth: 320 }}>
        {room?.opponent && (
          <button
            className={`btn btn-large btn-block ${room.myReady ? 'btn-outline' : 'btn-primary'}`}
            onClick={() => setReady(!room.myReady)}
            style={{ marginBottom: 'var(--sp-3)' }}
          >
            {room.myReady ? 'Huỷ sẵn sàng' : 'Sẵn Sàng!'}
          </button>
        )}

        <button
          className="btn btn-outline btn-block"
          onClick={leaveRoom}
        >
          Rời phòng
        </button>
      </div>
    </div>
  );
}
