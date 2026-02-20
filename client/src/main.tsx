import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/global.css';

// Prevent context menu (long-press popup) globally
document.addEventListener('contextmenu', e => e.preventDefault());

// Prevent iOS swipe-back/forward gestures at screen edges
document.addEventListener('touchstart', (e) => {
  const touch = e.touches[0];
  if (touch && (touch.clientX < 20 || touch.clientX > window.innerWidth - 20)) {
    e.preventDefault();
  }
}, { passive: false });

// Prevent double-tap zoom
let lastTap = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  if (now - lastTap < 300) {
    e.preventDefault();
  }
  lastTap = now;
}, { passive: false });

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
