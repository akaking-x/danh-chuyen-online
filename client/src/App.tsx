import React, { useEffect, useState, useCallback } from 'react';
import { useGameStore } from './stores/gameStore';
import { audioManager } from './audio/AudioManager';
import { voiceChat } from './voice/VoiceChat';
import HomeScreen from './components/HomeScreen';
import WaitingRoom from './components/WaitingRoom';
import GameBoard from './components/GameBoard';
import ResultScreen from './components/ResultScreen';

export default function App() {
  const screen = useGameStore(s => s.screen);
  const error = useGameStore(s => s.ui.error);
  const floatingEmojis = useGameStore(s => s.ui.floatingEmojis);
  const [soundOn, setSoundOn] = useState(!audioManager.muted);
  const [micOn, setMicOn] = useState(false);

  // Auto-reconnect on mount
  useEffect(() => {
    useGameStore.getState().tryReconnect();
  }, []);

  // Switch music track based on screen
  useEffect(() => {
    if (screen === 'home' || screen === 'waiting') {
      audioManager.play('menu');
    } else {
      audioManager.play('ingame');
    }
  }, [screen]);

  // Unlock autoplay on first user interaction
  useEffect(() => {
    const unlock = () => {
      audioManager.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('touchstart', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, []);

  // End voice call when leaving game
  useEffect(() => {
    if (screen === 'home') {
      voiceChat.endCall();
      setMicOn(false);
    }
  }, [screen]);

  const toggleSound = useCallback(() => {
    const on = audioManager.toggle();
    setSoundOn(on);
  }, []);

  const toggleMic = useCallback(async () => {
    const on = await voiceChat.toggleMic();
    setMicOn(on);
  }, []);

  return (
    <div className="app">
      {error && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
          background: 'var(--c-error)', color: '#fff', padding: 'var(--sp-2) var(--sp-4)',
          textAlign: 'center', fontSize: '0.9rem',
        }}>
          {error}
          <button
            onClick={() => useGameStore.getState().setError(null)}
            style={{ marginLeft: 'var(--sp-2)', background: 'transparent', border: 'none', color: '#fff', fontSize: '1.2rem', cursor: 'pointer' }}
          >
            &times;
          </button>
        </div>
      )}

      {/* Sound + Mic toggles */}
      <div style={{
        position: 'fixed',
        top: 'max(8px, env(safe-area-inset-top, 0px))',
        left: 8,
        zIndex: 90,
        display: 'flex',
        gap: 6,
      }}>
        <button
          onClick={toggleSound}
          style={controlBtnStyle}
          title={soundOn ? 'Tat am thanh' : 'Bat am thanh'}
        >
          {soundOn ? '\u{1F50A}' : '\u{1F507}'}
        </button>
        {(screen === 'waiting' || screen === 'game') && (
          <button
            onClick={toggleMic}
            style={{
              ...controlBtnStyle,
              background: micOn ? 'rgba(76,175,80,0.85)' : 'rgba(0,0,0,0.45)',
              border: micOn ? '2px solid #4CAF50' : 'none',
            }}
            title={micOn ? 'Tat mic' : 'Bat mic'}
          >
            {micOn ? '\u{1F3A4}' : '\u{1F3A4}'}
          </button>
        )}
      </div>

      {screen === 'home' && <HomeScreen />}
      {screen === 'waiting' && <WaitingRoom />}
      {screen === 'game' && <GameBoard />}
      {screen === 'result' && <ResultScreen />}

      {/* Floating emojis */}
      {floatingEmojis.map(e => (
        <div key={e.id} className="floating-emoji" style={{
          position: 'fixed',
          left: e.fromOpponent ? '20%' : '80%',
          bottom: '30%',
          fontSize: '2.5rem',
          animation: 'floatUp 2s ease-out forwards',
          pointerEvents: 'none',
          zIndex: 50,
        }}>
          {getEmojiChar(e.type)}
        </div>
      ))}
    </div>
  );
}

const controlBtnStyle: React.CSSProperties = {
  width: 40, height: 40,
  borderRadius: '50%',
  border: 'none',
  background: 'rgba(0,0,0,0.45)',
  color: '#fff',
  fontSize: '1.2rem',
  cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  backdropFilter: 'blur(4px)',
};

function getEmojiChar(type: string): string {
  const map: Record<string, string> = {
    cheer: '\u{1F44F}', laugh: '\u{1F602}', shock: '\u{1F631}',
    fire: '\u{1F525}', cry: '\u{1F622}', heart: '\u2764\uFE0F',
  };
  return map[type] || '\u{1F44F}';
}
