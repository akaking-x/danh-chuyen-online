import React, { useState, useEffect, useCallback } from 'react';
import { useGameStore } from '../stores/gameStore';
import { socketClient } from '../socket/SocketClient';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';

export default function MiniMathOverlay() {
  const miniGame = useGameStore(s => s.augment.miniGame);
  const [answered, setAnswered] = useState(false);
  const [correct, setCorrect] = useState<boolean | null>(null);
  const [timeLeft, setTimeLeft] = useState(5);

  useEffect(() => {
    const handler = (data: { correct: boolean }) => {
      setCorrect(data.correct);
    };
    socketClient.on(SERVER_EVENTS.MINI_MATH_RESULT, handler);
    return () => { socketClient.off(SERVER_EVENTS.MINI_MATH_RESULT, handler); };
  }, []);

  useEffect(() => {
    if (answered || correct !== null) return;
    const timer = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) {
          setAnswered(true);
          setCorrect(false);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [answered, correct]);

  const handleAnswer = useCallback((answer: number) => {
    if (answered) return;
    setAnswered(true);
    const isCorrect = miniGame?.data?.correctAnswer === answer;
    setCorrect(isCorrect);
    socketClient.emit(CLIENT_EVENTS.MINI_MATH_ANSWER, { answer });
  }, [answered, miniGame]);

  if (!miniGame || miniGame.type !== 'mini_math') return null;

  const { problem, choices } = miniGame.data || {};

  return (
    <div className="phase-overlay" style={{ background: 'rgba(0,0,0,0.85)', zIndex: 30 }}>
      {correct !== null ? (
        <p style={{ color: correct ? '#4CAF50' : '#F44336', fontSize: '1.5rem', fontWeight: 'bold' }}>
          {correct ? 'Dung!' : 'Sai!'}
        </p>
      ) : (
        <>
          <p style={{ color: '#FFD700', fontSize: '0.9rem', marginBottom: 8 }}>
            Giai nhanh! ({timeLeft}s)
          </p>
          <p style={{ color: '#fff', fontSize: '1.8rem', fontWeight: 'bold', marginBottom: 20, fontFamily: 'monospace' }}>
            {problem}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
            {(choices || []).map((c: number, i: number) => (
              <button
                key={i}
                onPointerDown={() => handleAnswer(c)}
                disabled={answered}
                style={{
                  width: 70, height: 50, borderRadius: 12,
                  border: '2px solid rgba(255,255,255,0.3)',
                  background: 'rgba(255,255,255,0.15)',
                  color: '#fff', fontSize: '1.3rem', fontWeight: 'bold',
                  cursor: answered ? 'default' : 'pointer',
                  fontFamily: 'monospace',
                }}
              >
                {c}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
