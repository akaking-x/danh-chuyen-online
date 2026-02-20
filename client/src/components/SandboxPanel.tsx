import React, { useState } from 'react';
import { useGameStore } from '../stores/gameStore';
import { AUGMENT_DEFINITIONS } from '@shared/constants';
import { AugmentIcon } from './AugmentIcons';
import type { AugmentId, AugmentRarity } from '@shared/types';

const RARITY_ORDER: AugmentRarity[] = ['common', 'rare', 'prismatic'];
const RARITY_LABELS: Record<AugmentRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  prismatic: 'Prismatic',
};
const RARITY_COLORS: Record<AugmentRarity, string> = {
  common: '#888',
  rare: '#DAA520',
  prismatic: '#C41E3A',
};

const grouped = RARITY_ORDER.map(rarity => ({
  rarity,
  augments: AUGMENT_DEFINITIONS.filter(a => a.rarity === rarity),
}));

export default function SandboxPanel() {
  const [open, setOpen] = useState(false);
  const activeDebuffs = useGameStore(s => s.augment.activeDebuffs);
  const sandboxToggleAugment = useGameStore(s => s.sandboxToggleAugment);

  const activeCount = activeDebuffs.length;

  return (
    <>
      {/* Toggle button */}
      <button
        onPointerDown={(e) => { e.stopPropagation(); setOpen(v => !v); }}
        style={{
          position: 'absolute', bottom: 52, left: 8, zIndex: 25,
          width: 44, height: 44, borderRadius: 12,
          border: open ? '2px solid var(--c-primary)' : '1px solid rgba(255,255,255,0.4)',
          background: open ? 'rgba(196,30,58,0.9)' : 'rgba(0,0,0,0.45)',
          backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)',
          color: '#fff', fontSize: '0.75rem', fontWeight: 'bold',
          cursor: 'pointer', display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 1,
        }}
      >
        <svg width="18" height="18" viewBox="0 0 18 18">
          <circle cx="9" cy="9" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5"/>
          <circle cx="9" cy="9" r="2" fill="currentColor"/>
          <line x1="9" y1="2.5" x2="9" y2="5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          <line x1="9" y1="13" x2="9" y2="15.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          <line x1="2.5" y1="9" x2="5" y2="9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          <line x1="13" y1="9" x2="15.5" y2="9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
        {activeCount > 0 && (
          <span style={{
            position: 'absolute', top: -4, right: -4,
            background: '#C41E3A', color: '#fff',
            fontSize: '0.6rem', fontWeight: 'bold',
            width: 18, height: 18, borderRadius: '50%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '2px solid #fff',
          }}>
            {activeCount}
          </span>
        )}
      </button>

      {/* Panel */}
      {open && (
        <div
          onPointerDown={e => e.stopPropagation()}
          onPointerMove={e => e.stopPropagation()}
          onPointerUp={e => e.stopPropagation()}
          style={{
            position: 'absolute', left: 8, top: 8, bottom: 100,
            width: 240, zIndex: 24,
            background: 'rgba(255,255,255,0.95)',
            backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
            borderRadius: 12,
            border: '1px solid rgba(0,0,0,0.15)',
            boxShadow: '0 4px 20px rgba(0,0,0,0.2)',
            display: 'flex', flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Header */}
          <div style={{
            padding: '10px 12px', borderBottom: '1px solid rgba(0,0,0,0.1)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            flexShrink: 0,
          }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#333' }}>
              Sandbox Augments
            </span>
            <span style={{ fontSize: '0.7rem', color: '#666' }}>
              {activeCount} active
            </span>
          </div>

          {/* Scrollable list */}
          <div style={{
            flex: 1, overflowY: 'auto', overflowX: 'hidden',
            padding: '4px 0',
            WebkitOverflowScrolling: 'touch',
          }}>
            {grouped.map(({ rarity, augments }) => (
              <div key={rarity}>
                {/* Rarity header */}
                <div style={{
                  padding: '6px 12px 4px',
                  fontSize: '0.68rem', fontWeight: 'bold',
                  textTransform: 'uppercase', letterSpacing: '0.05em',
                  color: RARITY_COLORS[rarity],
                  borderBottom: `1px solid ${RARITY_COLORS[rarity]}33`,
                  position: 'sticky', top: 0,
                  background: 'rgba(255,255,255,0.95)',
                  zIndex: 1,
                }}>
                  {RARITY_LABELS[rarity]} ({augments.length})
                </div>

                {augments.map(aug => {
                  const isActive = activeDebuffs.includes(aug.id);
                  return (
                    <div
                      key={aug.id}
                      onPointerDown={() => sandboxToggleAugment(aug.id)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        padding: '6px 12px',
                        cursor: 'pointer',
                        background: isActive ? `${RARITY_COLORS[rarity]}15` : 'transparent',
                        borderLeft: isActive ? `3px solid ${RARITY_COLORS[rarity]}` : '3px solid transparent',
                        transition: 'background 0.15s',
                      }}
                    >
                      <AugmentIcon id={aug.id as AugmentId} size={18} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontSize: '0.75rem', fontWeight: isActive ? 'bold' : 'normal',
                          color: isActive ? '#222' : '#555',
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        }}>
                          {aug.name}
                        </div>
                      </div>
                      {/* Toggle indicator */}
                      <div style={{
                        width: 32, height: 18, borderRadius: 9, flexShrink: 0,
                        background: isActive ? '#4CAF50' : '#ccc',
                        position: 'relative', transition: 'background 0.2s',
                      }}>
                        <div style={{
                          width: 14, height: 14, borderRadius: '50%',
                          background: '#fff', position: 'absolute', top: 2,
                          left: isActive ? 16 : 2,
                          transition: 'left 0.2s',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                        }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
