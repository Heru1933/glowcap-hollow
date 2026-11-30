// Keyboard and mouse state for Glowcap Hollow.
//
// The world reads this object once per fixed step. `pressed` holds the keys
// that went down since the last step (edge triggered: gather, attack, craft,
// eat), while `down` holds the keys currently held (movement). The loop clears
// `pressed` after every step, so a single key press never fires twice.

export function createInput() {
  return {
    down: new Set(),
    pressed: new Set(),
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
  };
}

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      event.preventDefault();
    }
    if (!event.repeat) input.pressed.add(code);
    input.down.add(code);
  });
  window.addEventListener('keyup', (event) => {
    input.down.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.down.clear();
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    input.mouse.x = (event.clientX - rect.left) * scaleX;
    input.mouse.y = (event.clientY - rect.top) * scaleY;
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    input.mouse.clicked = true;
    input.mouse.clickX = (event.clientX - rect.left) * scaleX;
    input.mouse.clickY = (event.clientY - rect.top) * scaleY;
  });
}

export function clearPressed(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}

// Movement vector from held keys, normalised. Returns {x, y} in world units.
export function moveVector(input) {
  let x = 0;
  let y = 0;
  const d = input.down;
  if (d.has('KeyA') || d.has('ArrowLeft')) x -= 1;
  if (d.has('KeyD') || d.has('ArrowRight')) x += 1;
  if (d.has('KeyW') || d.has('ArrowUp')) y -= 1;
  if (d.has('KeyS') || d.has('ArrowDown')) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.hypot(x, y);
    x *= inv;
    y *= inv;
  }
  return { x, y };
}
