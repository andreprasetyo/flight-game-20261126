const UP = new Set(['KeyW', 'ArrowUp']);
const DOWN = new Set(['KeyS', 'ArrowDown']);
const LEFT = new Set(['KeyA', 'ArrowLeft']);
const RIGHT = new Set(['KeyD', 'ArrowRight']);
const HANDLED = new Set([...UP, ...DOWN, ...LEFT, ...RIGHT]);

export function createInput() {
  const held = new Set();

  window.addEventListener('keydown', (event) => {
    if (!HANDLED.has(event.code)) return;
    held.add(event.code);
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (!HANDLED.has(event.code)) return;
    held.delete(event.code);
    event.preventDefault();
  });

  window.addEventListener('blur', () => held.clear());

  function any(codes) {
    for (const code of codes) if (held.has(code)) return true;
    return false;
  }

  return {
    throttle() {
      return (any(UP) ? 1 : 0) - (any(DOWN) ? 1 : 0);
    },
    turn() {
      return (any(RIGHT) ? 1 : 0) - (any(LEFT) ? 1 : 0);
    },
  };
}
