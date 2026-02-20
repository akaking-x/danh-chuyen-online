import React, { useState, useEffect, useCallback } from 'react';
import { useGameStore } from '../stores/gameStore';
import { socketClient } from '../socket/SocketClient';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';

const CHOICES = [
  { id: 'keo' as const, label: 'Keo', emoji: '\u2702\uFE0F' },
  { id: 'bua' as const, label: 'Bua', emoji: '\u270A' },
  { id: 'bao' as const, label: 'Bao', emoji: '\u270B' },
];

export default function OanTuTiOverlay() {
  const miniGame = useGameStore(s => s.augment.miniGame);
  const [chosen, setChosen] = useState(false);
  const [myChoice, setMyChoice] = useState<string | null>(null);
  const [opponentChosen, setOpponentChosen] = useState(false);
  const [result, setResult] = useState<{
    won: boolean; draw: boolean; myChoice: string; opponentChoice: string;
  } | null>(null);
  const [timeLeft, setTimeLeft] = useState(5);

  // Reset state when a new OTT round starts
  useEffect(() => {
    if (miniGame?.type === 'oan_tu_ti') {
      setChosen(false);
      setMyChoice(null);
      setOpponentChosen(false);
      setResult(null);
      setTimeLeft(Math.floor((miniGame.data?.timeout || 5000) / 1000));
    }
  }, [miniGame?.type === 'oan_tu_ti' ? miniGame?.data?.timeout : null]);

  // Listen for opponent chosen
  useEffect(() => {
    const handler = () => setOpponentChosen(true);
    socketClient.on(SERVER_EVENTS.OAN_TU_TI_OPPONENT_CHOSEN, handler);
    return () => { socketClient.off(SERVER_EVENTS.OAN_TU_TI_OPPONENT_CHOSEN, handler); };
  }, []);

  // Listen for result
  useEffect(() => {
    const handler = (data: { myChoice: string; opponentChoice: string; won: boolean; draw: boolean }) => {
      setResult(data);
    };
    socketClient.on(SERVER_EVENTS.OAN_TU_TI_RESULT, handler);
    return () => { socketClient.off(SERVER_EVENTS.OAN_TU_TI_RESULT, handler); };
  }, []);

  // Countdown timer
  useEffect(() => {
    if (chosen || result) return;
    const timer = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) {
          // Auto-pick random
          const random = CHOICES[Math.floor(Math.random() * 3)];
          socketClient.emit(CLIENT_EVENTS.OAN_TU_TI_CHOICE, { choice: random.id });
          setChosen(true);
          setMyChoice(random.id);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [chosen, result]);

  const handleChoice = useCallback((choice: 'keo' | 'bua' | 'bao') => {
    if (chosen) return;
    setChosen(true);
    setMyChoice(choice);
    socketClient.emit(CLIENT_EVENTS.OAN_TU_TI_CHOICE, { choice });
  }, [chosen]);

  if (!miniGame || miniGame.type !== 'oan_tu_ti') return null;

  return (
    <div className="phase-overlay" style={{ background: 'rgba(0,0,0,0.85)', zIndex: 30 }}>
      <p style={{ color: '#FFD700', fontSize: '1.2rem', fontWeight: 'bold', marginBottom: 12 }}>
        Oan Tu Ti!
      </p>

      {result ? (
        <div style={{ textAlign: 'center' }}>
          <p style={{
            color: result.draw ? '#FFD700' : result.won ? '#4CAF50' : '#F44336',
            fontSize: '1.5rem', fontWeight: 'bold',
          }}>
            {result.draw ? 'Hoa!' : result.won ? 'Thang!' : 'Thua!'}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 32, marginTop: 12 }}>
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '2rem' }}>
                {CHOICES.find(c => c.id === result.myChoice)?.emoji}
              </span>
              <p style={{ color: '#aaa', fontSize: '0.75rem', marginTop: 4 }}>Ban</p>
            </div>
            <span style={{ color: '#666', fontSize: '1.5rem', alignSelf: 'center' }}>vs</span>
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '2rem' }}>
                {CHOICES.find(c => c.id === result.opponentChoice)?.emoji}
              </span>
              <p style={{ color: '#aaa', fontSize: '0.75rem', marginTop: 4 }}>Doi thu</p>
            </div>
          </div>
          {result.draw && (
            <p style={{ color: '#FFD700', fontSize: '0.8rem', marginTop: 8 }}>Choi lai...</p>
          )}
        </div>
      ) : (
        <>
          <p style={{ color: '#ccc', fontSize: '0.85rem', marginBottom: 8 }}>
            {chosen
              ? (opponentChosen ? 'Dang xu ly...' : 'Doi doi thu chon...')
              : `Chon trong ${timeLeft}s`}
          </p>
          <div style={{ display: 'flex', gap: 16 }}>
            {CHOICES.map(c => (
              <button
                key={c.id}
                onPointerDown={() => handleChoice(c.id)}
                disabled={chosen}
                style={{
                  width: 70, height: 70, borderRadius: 16,
                  border: `2px solid ${chosen && myChoice === c.id ? '#FFD700' : 'rgba(255,255,255,0.3)'}`,
                  background: chosen && myChoice === c.id
                    ? 'rgba(255,215,0,0.2)'
                    : chosen ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.2)',
                  color: '#fff', fontSize: '2rem', cursor: chosen ? 'default' : 'pointer',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  gap: 2,
                  opacity: chosen && myChoice !== c.id ? 0.3 : 1,
                  transition: 'all 0.2s ease',
                }}
              >
                <span>{c.emoji}</span>
                <span style={{ fontSize: '0.6rem' }}>{c.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
