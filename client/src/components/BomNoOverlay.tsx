import React, { useState, useEffect, useCallback } from 'react';
import { useGameStore } from '../stores/gameStore';
import { socketClient } from '../socket/SocketClient';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';

export default function BomNoOverlay() {
  const miniGame = useGameStore(s => s.augment.miniGame);
  const [timeLeft, setTimeLeft] = useState(5);
  const [defused, setDefused] = useState(false);
  const [exploded, setExploded] = useState(false);

  useEffect(() => {
    const handler = (data: { defused: boolean }) => {
      setDefused(data.defused);
    };
    socketClient.on(SERVER_EVENTS.BOM_RESULT, handler);
    return () => { socketClient.off(SERVER_EVENTS.BOM_RESULT, handler); };
  }, []);

  useEffect(() => {
    if (defused || exploded) return;
    const timer = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 0.1) {
          setExploded(true);
          return 0;
        }
        return Math.max(0, t - 0.1);
      });
    }, 100);
    return () => clearInterval(timer);
  }, [defused, exploded]);

  const handleTap = useCallback(() => {
    if (defused || exploded) return;
    socketClient.emit(CLIENT_EVENTS.BOM_TAP);
    setDefused(true);
  }, [defused, exploded]);

  if (!miniGame || miniGame.type !== 'bom_no') return null;

  return (
    <div className="phase-overlay" style={{ background: 'rgba(0,0,0,0.85)', zIndex: 30 }}>
      {defused ? (
        <p style={{ color: '#4CAF50', fontSize: '1.5rem', fontWeight: 'bold' }}>Go bom thanh cong!</p>
      ) : exploded ? (
        <p style={{ color: '#F44336', fontSize: '1.5rem', fontWeight: 'bold' }}>BOM!!!</p>
      ) : (
        <>
          <div
            onPointerDown={handleTap}
            style={{
              width: 120, height: 120, borderRadius: '50%',
              background: `radial-gradient(circle, #FF4444 0%, #8B0000 100%)`,
              border: '4px solid #FFD700',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer',
              animation: 'bomPulse 0.3s ease-in-out infinite alternate',
              boxShadow: `0 0 ${30 * (1 - timeLeft / 5)}px rgba(255,0,0,0.8)`,
            }}
          >
            <span style={{ fontSize: '2rem' }}>
              {'\uD83D\uDCA3'}
            </span>
          </div>
          <p style={{ color: '#FFD700', fontSize: '1.5rem', fontWeight: 'bold', marginTop: 16, fontFamily: 'monospace' }}>
            {timeLeft.toFixed(1)}s
          </p>
          <p style={{ color: '#ccc', fontSize: '0.85rem', marginTop: 4 }}>
            Tap de go bom!
          </p>
        </>
      )}
    </div>
  );
}
