// Immediate keyboard input manager for NEON DRIFT.

export function createInputHandler(onAction) {
  const held = new Set();

  const PREVENT_KEYS = new Set([
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
  ]);

  function onKeyDown(e) {
    if (PREVENT_KEYS.has(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (e.code === 'KeyP' || e.code === 'Escape') onAction('pause');
      else if (e.code === 'KeyM') onAction('mute');
      else if (e.code === 'KeyR') onAction('restart');
      else if (e.code === 'Enter' || e.code === 'Space') onAction('confirm');
    }
    held.add(e.code);
  }

  function onKeyUp(e) {
    held.delete(e.code);
  }

  function onBlur() {
    held.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    read() {
      return {
        up: held.has('ArrowUp') || held.has('KeyW'),
        down: held.has('ArrowDown') || held.has('KeyS'),
        left: held.has('ArrowLeft') || held.has('KeyA'),
        right: held.has('ArrowRight') || held.has('KeyD'),
        drift: held.has('Space') || held.has('ShiftLeft') || held.has('ShiftRight'),
      };
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
