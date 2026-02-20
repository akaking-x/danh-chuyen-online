import React, { useState, useEffect, useRef } from 'react';
import { useGameStore } from '../stores/gameStore';
import { AugmentIcon } from './AugmentIcons';
import type { AugmentDefinition, AugmentRarity, AugmentId } from '@shared/types';

const RARITY_STYLES: Record<AugmentRarity, {
  border: string;
  bg: string;
  label: string;
  labelColor: string;
  glow: string;
  headerBg: string;
}> = {
  common: {
    border: '#C0C0C0',
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #F0F0F0 100%)',
    label: 'Thường',
    labelColor: '#888',
    glow: '0 0 8px rgba(192,192,192,0.4)',
    headerBg: 'linear-gradient(180deg, #E8E8E8, #D0D0D0)',
  },
  rare: {
    border: '#DAA520',
    bg: 'linear-gradient(180deg, #FFFDE8 0%, #FFF5CC 100%)',
    label: 'Hiếm',
    labelColor: '#B8860B',
    glow: '0 0 16px rgba(218,165,32,0.5)',
    headerBg: 'linear-gradient(180deg, #FFE680, #DAA520)',
  },
  prismatic: {
    border: '#C41E3A',
    bg: 'linear-gradient(180deg, #FFF0F0 0%, #FFE4E4 100%)',
    label: 'Quý',
    labelColor: '#C41E3A',
    glow: '0 0 20px rgba(196,30,58,0.5), 0 0 40px rgba(255,215,0,0.3)',
    headerBg: 'linear-gradient(135deg, #C41E3A, #DAA520, #C41E3A)',
  },
};

// SVG card back pattern
function CardBackPattern() {
  return (
    <svg width="100%" height="100%" viewBox="0 0 120 180" style={{ position: 'absolute', inset: 0 }}>
      <defs>
        <pattern id="cardHoaVan" x="0" y="0" width="30" height="30" patternUnits="userSpaceOnUse">
          <path d="M15 2 Q18 8 15 14 Q12 8 15 2 Z" fill="rgba(255,215,0,0.15)"/>
          <path d="M2 15 Q8 18 14 15 Q8 12 2 15 Z" fill="rgba(255,215,0,0.1)"/>
          <circle cx="15" cy="15" r="2" fill="rgba(255,215,0,0.12)"/>
        </pattern>
      </defs>
      <rect width="120" height="180" fill="url(#cardHoaVan)"/>
      {/* Center ornament */}
      <circle cx="60" cy="90" r="20" fill="none" stroke="rgba(255,215,0,0.3)" strokeWidth="1.5"/>
      <circle cx="60" cy="90" r="12" fill="none" stroke="rgba(255,215,0,0.25)" strokeWidth="1"/>
      <path d="M60 70 Q70 80 60 90 Q50 80 60 70 Z" fill="rgba(255,215,0,0.15)"/>
      <path d="M60 90 Q70 100 60 110 Q50 100 60 90 Z" fill="rgba(255,215,0,0.15)"/>
      <path d="M40 90 Q50 80 60 90 Q50 100 40 90 Z" fill="rgba(255,215,0,0.12)"/>
      <path d="M60 90 Q70 80 80 90 Q70 100 60 90 Z" fill="rgba(255,215,0,0.12)"/>
    </svg>
  );
}

// Corner ornament SVG for rare/prismatic cards
function CornerOrnament({ color }: { color: string }) {
  return (
    <>
      {/* Top-left */}
      <svg style={{ position: 'absolute', top: 2, left: 2 }} width="16" height="16" viewBox="0 0 16 16">
        <path d="M2 14 L2 4 Q2 2 4 2 L14 2" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
        <circle cx="4" cy="4" r="1.5" fill={color}/>
      </svg>
      {/* Top-right */}
      <svg style={{ position: 'absolute', top: 2, right: 2 }} width="16" height="16" viewBox="0 0 16 16">
        <path d="M14 14 L14 4 Q14 2 12 2 L2 2" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
        <circle cx="12" cy="4" r="1.5" fill={color}/>
      </svg>
      {/* Bottom-left */}
      <svg style={{ position: 'absolute', bottom: 2, left: 2 }} width="16" height="16" viewBox="0 0 16 16">
        <path d="M2 2 L2 12 Q2 14 4 14 L14 14" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
        <circle cx="4" cy="12" r="1.5" fill={color}/>
      </svg>
      {/* Bottom-right */}
      <svg style={{ position: 'absolute', bottom: 2, right: 2 }} width="16" height="16" viewBox="0 0 16 16">
        <path d="M14 2 L14 12 Q14 14 12 14 L2 14" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
        <circle cx="12" cy="12" r="1.5" fill={color}/>
      </svg>
    </>
  );
}

export default function BocLoiScreen() {
  const { auth, augment, bocLoiSelect, bocLoiReroll } = useGameStore();
  const { bocLoiOffering, opponentChoosing } = augment;

  const [revealedCards, setRevealedCards] = useState<boolean[]>([false, false, false]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(15);

  // Both players can choose — show cards whenever we have an offering
  const hasOffering = !!bocLoiOffering;

  // Card flip animation on mount
  useEffect(() => {
    if (!bocLoiOffering) return;
    setRevealedCards([false, false, false]);
    setSelectedId(null);

    const timers = bocLoiOffering.augments.map((_, i) =>
      setTimeout(() => {
        setRevealedCards(prev => {
          const next = [...prev];
          next[i] = true;
          return next;
        });
      }, 300 + i * 200)
    );
    return () => timers.forEach(clearTimeout);
  }, [bocLoiOffering]);

  // Countdown timer
  useEffect(() => {
    if (!bocLoiOffering) return;
    const deadline = bocLoiOffering.deadline;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setTimeLeft(remaining);
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [bocLoiOffering]);

  const handleSelect = (augmentDef: AugmentDefinition) => {
    if (selectedId) return;
    setSelectedId(augmentDef.id);
    bocLoiSelect(augmentDef.id);
  };

  const handleReroll = () => {
    if (!bocLoiOffering || bocLoiOffering.rerollsLeft <= 0) return;
    setRevealedCards([false, false, false]);
    setSelectedId(null);
    bocLoiReroll();
  };

  // If opponent is still choosing but we already selected, show waiting
  if (selectedId && opponentChoosing) {
    return (
      <div className="boc-loi-overlay">
        <div style={{ textAlign: 'center', color: '#fff' }}>
          <div className="spinner" style={{ margin: '0 auto 16px' }} />
          <p style={{ fontSize: '1.1rem', fontWeight: 'bold' }}>Chờ đối thủ chọn lõi...</p>
        </div>
      </div>
    );
  }

  if (!hasOffering) return null;

  return (
    <div className="boc-loi-overlay">
      <div style={{ width: '100%', maxWidth: 420, padding: '0 12px' }}>
        {/* Title with decorative line */}
        <div style={{ textAlign: 'center', marginBottom: 8 }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
          }}>
            <span style={{
              width: 30, height: 2,
              background: 'linear-gradient(90deg, transparent, #FFD700)',
              display: 'inline-block',
            }}/>
            <h2 style={{
              color: '#FFD700',
              fontFamily: 'var(--font-heading)', fontSize: '1.6rem',
              textShadow: '0 2px 12px rgba(255,215,0,0.4), 0 0 30px rgba(255,215,0,0.15)',
              margin: 0,
            }}>
              Bốc Lõi!
            </h2>
            <span style={{
              width: 30, height: 2,
              background: 'linear-gradient(90deg, #FFD700, transparent)',
              display: 'inline-block',
            }}/>
          </div>
          <p style={{
            color: 'rgba(255,255,255,0.7)', fontSize: '0.82rem',
            marginTop: 4,
          }}>
            Chọn 1 trong 3 lá bài
          </p>
        </div>

        {/* Timer */}
        <div style={{
          textAlign: 'center', marginBottom: 14,
        }}>
          <span style={{
            display: 'inline-block',
            padding: '2px 14px',
            borderRadius: 20,
            background: timeLeft <= 5 ? 'rgba(244, 67, 54, 0.2)' : 'rgba(255,215,0,0.1)',
            color: timeLeft <= 5 ? '#F44336' : '#FFD700',
            fontSize: '1.1rem', fontWeight: 'bold',
            border: `1px solid ${timeLeft <= 5 ? 'rgba(244,67,54,0.3)' : 'rgba(255,215,0,0.2)'}`,
            transition: 'all 0.3s',
          }}>
            {timeLeft}s
          </span>
        </div>

        {/* Cards */}
        <div style={{
          display: 'flex', gap: 10, justifyContent: 'center',
          marginBottom: 18,
        }}>
          {bocLoiOffering.augments.map((aug, i) => (
            <AugmentCard
              key={`${aug.id}-${i}`}
              augment={aug}
              revealed={revealedCards[i]}
              selected={selectedId === aug.id}
              disabled={!!selectedId}
              onSelect={() => handleSelect(aug)}
            />
          ))}
        </div>

        {/* Reroll button */}
        {bocLoiOffering.rerollsLeft > 0 && !selectedId && (
          <div style={{ textAlign: 'center' }}>
            <button
              className="btn btn-outline"
              onPointerDown={handleReroll}
              style={{
                color: '#FFD700', borderColor: 'rgba(255,215,0,0.5)',
                fontSize: '0.85rem', padding: '6px 20px',
                background: 'rgba(255,215,0,0.08)',
              }}
            >
              Đổi lại ({bocLoiOffering.rerollsLeft} lần)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function AugmentCard({
  augment, revealed, selected, disabled, onSelect,
}: {
  augment: AugmentDefinition;
  revealed: boolean;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const rarityStyle = RARITY_STYLES[augment.rarity];
  const cardRef = useRef<HTMLDivElement>(null);
  const [showParticles, setShowParticles] = useState(false);
  const prevRevealed = useRef(false);

  // Trigger particle burst when card flips
  useEffect(() => {
    if (revealed && !prevRevealed.current) {
      setShowParticles(true);
      const timer = setTimeout(() => setShowParticles(false), 700);
      prevRevealed.current = true;
      return () => clearTimeout(timer);
    }
    if (!revealed) {
      prevRevealed.current = false;
    }
  }, [revealed]);

  const isPrismatic = augment.rarity === 'prismatic';
  const isRareOrHigher = augment.rarity === 'rare' || isPrismatic;

  return (
    <div
      ref={cardRef}
      className="augment-card"
      style={{
        perspective: 600,
        width: 120,
        height: 180,
        cursor: disabled ? 'default' : 'pointer',
        position: 'relative',
      }}
      onPointerDown={disabled ? undefined : onSelect}
    >
      {/* Flip container */}
      <div style={{
        width: '100%', height: '100%',
        transition: 'transform 0.6s ease',
        transformStyle: 'preserve-3d',
        transform: revealed ? 'rotateY(0deg)' : 'rotateY(180deg)',
      }}>
        {/* Front face */}
        <div style={{
          position: 'absolute', inset: 0,
          backfaceVisibility: 'hidden',
          borderRadius: 14,
          border: `2.5px solid ${selected ? '#4CAF50' : rarityStyle.border}`,
          background: rarityStyle.bg,
          boxShadow: selected ? 'none' : rarityStyle.glow,
          display: 'flex', flexDirection: 'column',
          alignItems: 'center',
          padding: '0 8px 8px',
          transform: selected ? 'scale(1.05)' : 'scale(1)',
          transition: 'transform 0.2s, box-shadow 0.2s',
          animation: selected ? 'selectedPulse 1.5s ease-in-out infinite' : 'none',
          overflow: 'hidden',
        }}>
          {/* Prismatic shimmer overlay */}
          {isPrismatic && (
            <div style={{
              position: 'absolute', inset: 0, borderRadius: 12,
              background: 'linear-gradient(105deg, transparent 30%, rgba(255,215,0,0.15) 45%, rgba(196,30,58,0.1) 55%, transparent 70%)',
              backgroundSize: '200% 100%',
              animation: 'cardShimmer 3s ease-in-out infinite',
              pointerEvents: 'none',
            }}/>
          )}

          {/* Rarity header strip */}
          <div style={{
            width: 'calc(100% + 16px)',
            margin: '0 -8px',
            padding: '4px 0',
            background: rarityStyle.headerBg,
            textAlign: 'center',
            borderRadius: '11px 11px 0 0',
            marginBottom: 6,
          }}>
            <span style={{
              fontSize: '0.58rem', fontWeight: 'bold',
              color: isPrismatic ? '#fff' : (augment.rarity === 'rare' ? '#5A3A00' : '#666'),
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
            }}>
              {rarityStyle.label}
            </span>
          </div>

          {/* Corner ornaments for rare+ */}
          {isRareOrHigher && (
            <CornerOrnament color={rarityStyle.border} />
          )}

          {/* Augment Icon */}
          <div style={{
            marginTop: 2, marginBottom: 4,
            filter: isPrismatic ? 'drop-shadow(0 0 4px rgba(196,30,58,0.3))' : 'none',
          }}>
            <AugmentIcon id={augment.id as AugmentId} size={36} />
          </div>

          {/* Name */}
          <p style={{
            fontSize: '0.85rem', fontWeight: 'bold',
            color: '#2D1B0E', marginBottom: 3,
            textAlign: 'center', lineHeight: 1.2,
          }}>
            {augment.name}
          </p>

          {/* Description */}
          <p style={{
            fontSize: '0.65rem', color: '#666',
            textAlign: 'center', lineHeight: 1.25,
            flex: 1,
          }}>
            {augment.description}
          </p>
        </div>

        {/* Back face */}
        <div style={{
          position: 'absolute', inset: 0,
          backfaceVisibility: 'hidden',
          transform: 'rotateY(180deg)',
          borderRadius: 14,
          background: 'linear-gradient(135deg, #6A0020 0%, #8B0000 30%, #C41E3A 60%, #8B0000 100%)',
          border: '2.5px solid #DAA520',
          overflow: 'hidden',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <CardBackPattern />
          <span style={{
            fontSize: '2.2rem', color: '#FFD700',
            textShadow: '0 2px 8px rgba(0,0,0,0.5)',
            position: 'relative', zIndex: 1,
          }}>?</span>
        </div>
      </div>

      {/* Particle burst on flip */}
      {showParticles && (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 10 }}>
          {Array.from({ length: 8 }).map((_, i) => {
            const angle = (i / 8) * Math.PI * 2;
            const dist = 25 + Math.random() * 15;
            return (
              <div
                key={i}
                className="card-particle"
                style={{
                  left: '50%', top: '50%',
                  background: ['#FFD700', '#C41E3A', '#DAA520', '#fff'][i % 4],
                  '--px': `${Math.cos(angle) * dist}px`,
                  '--py': `${Math.sin(angle) * dist}px`,
                } as React.CSSProperties}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
