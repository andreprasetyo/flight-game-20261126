const UP = new Set(['KeyW', 'ArrowUp']);
const DOWN = new Set(['KeyS', 'ArrowDown']);
const LEFT = new Set(['KeyA', 'ArrowLeft']);
const RIGHT = new Set(['KeyD', 'ArrowRight']);
const RESTART = new Set(['KeyR']);
const HANDLED = new Set([...UP, ...DOWN, ...LEFT, ...RIGHT, ...RESTART]);

export function createInput() {
  const held = new Set();
  let restartQueued = false;

  window.addEventListener('keydown', (event) => {
    if (!HANDLED.has(event.code)) return;
    if (RESTART.has(event.code)) {
      if (!event.repeat) restartQueued = true;
    } else {
      held.add(event.code);
    }
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (!HANDLED.has(event.code)) return;
    if (!RESTART.has(event.code)) held.delete(event.code);
    event.preventDefault();
  });

  window.addEventListener('blur', () => {
    held.clear();
    restartQueued = false;
  });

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
    consumeRestart() {
      const pressed = restartQueued;
      restartQueued = false;
      return pressed;
    },
  };
}
