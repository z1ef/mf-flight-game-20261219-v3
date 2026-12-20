// Keyboard + mouse input: arrows/WASD bank and pitch, Space boosts,
// hold the mouse to steer toward the pointer, P pauses, Enter confirms.
// Also exposes one-shot key presses for menu navigation.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { down: false, x: 0, y: 0 };

  function onKeyDown(e) {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  }
  function onKeyUp(e) {
    keys.delete(e.key.toLowerCase());
  }
  function onPointerDown(e) {
    mouse.down = true;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  }
  function onPointerMove(e) {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  }
  function onPointerUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  return {
    read(width, height) {
      let bank = 0;
      let pitch = 0;
      if (keys.has('arrowleft') || keys.has('a')) bank -= 1;
      if (keys.has('arrowright') || keys.has('d')) bank += 1;
      if (keys.has('arrowup') || keys.has('w')) pitch += 1; // pull up = climb
      if (keys.has('arrowdown') || keys.has('s')) pitch -= 1;
      if (mouse.down && width > 0) {
        bank += (mouse.x / width - 0.5) * 2.2;
        pitch += (0.5 - mouse.y / height) * 2.0;
      }
      return {
        bank: Math.max(-1, Math.min(1, bank)),
        pitch: Math.max(-1, Math.min(1, pitch)),
        boost: keys.has(' ') || keys.has('shift'),
      };
    },
    wasPressed(k) {
      return pressed.has(k);
    },
    anyPressed() {
      return pressed.size > 0;
    },
    endFrame() {
      pressed.clear();
    },
    mouseClicked: () => mouse.down,
    mousePos: () => ({ x: mouse.x, y: mouse.y }),
  };
}
