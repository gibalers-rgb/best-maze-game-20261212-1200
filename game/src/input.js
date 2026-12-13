// Lantern Depths — keyboard, mouse and touch input.
//
// WASD / arrows give a smooth axis, Shift dashes, a click (or tap) asks
// the keeper to pathfind-walk to that cell, and a swipe nudges movement
// in that direction for touch screens. One-shot keys (Enter, P, M, R)
// are queued in `pressed` for the main loop to consume.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    axis: { x: 0, y: 0 },
    dash: false,
    pressed: [],
    clicked: null,
  };

  function refreshAxis() {
    input.axis.x = (keys.has('d') || keys.has('arrowright') ? 1 : 0)
      - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    input.axis.y = (keys.has('s') || keys.has('arrowdown') ? 1 : 0)
      - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    input.dash = keys.has('shift');
  }

  window.addEventListener('keydown', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!e.repeat) input.pressed.push(e.key);
    keys.add(k.toLowerCase());
    refreshAxis();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.toLowerCase());
    refreshAxis();
  });
  window.addEventListener('blur', () => { keys.clear(); refreshAxis(); });

  function toStage(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  let downAt = null;
  canvas.addEventListener('pointerdown', (e) => { downAt = { ...toStage(e), t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    const up = toStage(e);
    if (downAt) {
      const dx = up.x - downAt.x, dy = up.y - downAt.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 46) {
        // Swipe: hold a virtual direction briefly.
        const k = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'd' : 'a') : (dy > 0 ? 's' : 'w');
        keys.add(k); refreshAxis();
        setTimeout(() => { keys.delete(k); refreshAxis(); }, 420);
        downAt = null;
        return;
      }
    }
    downAt = null;
    input.clicked = up;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}
