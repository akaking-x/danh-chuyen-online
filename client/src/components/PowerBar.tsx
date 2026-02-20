import React, { useEffect, useRef, useState, useCallback } from 'react';

/** Desktop detection: device has hover + fine pointer (mouse) */
export function isDesktop(): boolean {
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

interface PowerBarProps {
  /** Sweet spot range 0-100 */
  sweetSpotMin: number;
  sweetSpotMax: number;
  /** Current ban number (affects oscillation speed) */
  ban: number;
  /** Called with power 0-1 when player stops the bar */
  onStop: (power: number) => void;
}

export default function PowerBar({ sweetSpotMin, sweetSpotMax, ban, onStop }: PowerBarProps) {
  const [power, setPower] = useState(0);
  const [stopped, setStopped] = useState(false);
  const animRef = useRef<number>(0);
  const powerRef = useRef(0);
  const dirRef = useRef(1); // 1 = going up, -1 = going down
  const stoppedRef = useRef(false);

  // Don't render on mobile
  if (!isDesktop()) return null;

  const speed = 80 + ban * 15; // units/sec, faster at higher bans

  // Animate the bar oscillation
  useEffect(() => {
    stoppedRef.current = false;
    setStopped(false);
    powerRef.current = 0;
    dirRef.current = 1;

    let lastTime = performance.now();

    const tick = (now: number) => {
      if (stoppedRef.current) return;
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      powerRef.current += dirRef.current * speed * dt;
      if (powerRef.current >= 100) {
        powerRef.current = 100;
        dirRef.current = -1;
      } else if (powerRef.current <= 0) {
        powerRef.current = 0;
        dirRef.current = 1;
      }

      setPower(powerRef.current);
      animRef.current = requestAnimationFrame(tick);
    };

    animRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animRef.current);
  }, [speed]);

  // SPACE key handler
  const handleStop = useCallback(() => {
    if (stoppedRef.current) return;
    stoppedRef.current = true;
    setStopped(true);
    cancelAnimationFrame(animRef.current);
    onStop(powerRef.current / 100);
  }, [onStop]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleStop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleStop]);

  const barHeight = 200;
  const fillHeight = (power / 100) * barHeight;
  const sweetTopPx = ((100 - sweetSpotMax) / 100) * barHeight;
  const sweetHeightPx = ((sweetSpotMax - sweetSpotMin) / 100) * barHeight;
  const inSweet = power >= sweetSpotMin && power <= sweetSpotMax;

  return (
    <div style={{
      position: 'absolute', right: 16, top: '50%',
      transform: 'translateY(-50%)',
      zIndex: 15, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
      pointerEvents: stopped ? 'none' : 'auto',
    }}>
      {/* Bar container */}
      <div style={{
        width: 32, height: barHeight,
        borderRadius: 16, overflow: 'hidden',
        border: `2px solid ${inSweet ? '#FFD700' : 'rgba(255,255,255,0.5)'}`,
        background: 'rgba(0,0,0,0.45)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        position: 'relative',
        transition: 'border-color 0.15s',
      }}>
        {/* Sweet spot zone */}
        <div style={{
          position: 'absolute', left: 0, right: 0,
          top: sweetTopPx, height: sweetHeightPx,
          background: 'rgba(255, 215, 0, 0.25)',
          borderTop: '1px dashed rgba(255,215,0,0.6)',
          borderBottom: '1px dashed rgba(255,215,0,0.6)',
        }} />

        {/* Fill */}
        <div style={{
          position: 'absolute', bottom: 0, left: 0, right: 0,
          height: fillHeight,
          background: inSweet
            ? 'linear-gradient(to top, #FFD700, #FFA500)'
            : 'linear-gradient(to top, #C41E3A, #ff6b6b)',
          transition: stopped ? 'none' : 'background 0.1s',
          borderRadius: '0 0 14px 14px',
        }} />

        {/* Marker line */}
        <div style={{
          position: 'absolute', left: 0, right: 0,
          bottom: fillHeight - 1, height: 2,
          background: '#fff',
          boxShadow: '0 0 6px rgba(255,255,255,0.8)',
        }} />
      </div>

      {/* Hint text */}
      {!stopped && (
        <div style={{
          background: 'rgba(0,0,0,0.65)', color: '#fff',
          padding: '4px 10px', borderRadius: 8,
          fontSize: '0.7rem', whiteSpace: 'nowrap',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          border: '1px solid rgba(255,255,255,0.15)',
          textAlign: 'center',
          maxWidth: 120,
        }}>
          <span style={{ fontWeight: 'bold' }}>SPACE</span>
          <br />
          <span style={{ fontSize: '0.6rem', opacity: 0.8 }}>tung b&#243;ng</span>
        </div>
      )}
    </div>
  );
}
