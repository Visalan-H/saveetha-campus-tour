// Keeps the tour in landscape on phones. A browser that can lock the rotation does so in full
// screen. Anywhere else an upright phone gets the page drawn on its side, a quarter turn
// clockwise. "View" coordinates below are those of the landscape picture.
const PHONE_WIDTH = 600;
const root = () => document.documentElement;
let sideways = false;

export const viewSize = () => (sideways
  ? { width: window.innerHeight, height: window.innerWidth }
  : { width: window.innerWidth, height: window.innerHeight });

export const toView = (x, y) => (sideways ? { x: y, y: window.innerWidth - x } : { x, y });

// The box of an element in view coordinates.
export function viewBox(element) {
  const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
  if (!sideways) return { left, right, top, bottom, width, height };
  return { left: top, right: bottom, top: window.innerWidth - right, bottom: window.innerWidth - left, width: height, height: width };
}

// The camera controls read these fields, so they receive view coordinates too.
function turnPointer(e) {
  if (!sideways) return;
  const { x, y } = toView(e.clientX, e.clientY);
  for (const [key, value] of Object.entries({ clientX: x, clientY: y, pageX: x, pageY: y })) Object.defineProperty(e, key, { value });
}

// Buttons that a thumb holds down, one at a time. The last press wins. With `slide` the thumb
// can move onto the next button. The pedals go without, or a drifting thumb would brake.
export function holdButtons(buttons, { slide, onPress }) {
  let thumb = null;
  const press = (index) => {
    buttons.forEach((button, i) => button.classList.toggle('down', i === index));
    onPress(index);
  };
  const isOver = (button, x) => {
    const { left, right } = viewBox(button);
    return x >= left && x <= right;
  };
  buttons.forEach((button, index) => {
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      thumb = e.pointerId;
      press(index);
      button.setPointerCapture(e.pointerId);
    });
    if (slide) button.addEventListener('pointermove', (e) => {
      if (e.pointerId !== thumb) return;
      const over = buttons.findIndex((other) => isOver(other, e.clientX));
      if (over >= 0) press(over);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, (e) => {
      if (e.pointerId !== thumb) return;
      thumb = null;
      press(-1);
    });
  });
}

export function createPhoneView({ touch, onChange }) {
  const phone = touch && Math.min(window.screen.width, window.screen.height) < PHONE_WIDTH;
  const installed = navigator.standalone === true || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  let started = false;

  function update() {
    sideways = phone && started && window.innerHeight > window.innerWidth;
    root().classList.toggle('sideways', sideways);
    const { width, height } = viewSize();
    root().style.setProperty('--w', `${width}px`);
    root().style.setProperty('--h', `${height}px`);
    onChange(sideways);
  }

  async function lock() {
    try {
      await window.screen.orientation.lock('landscape');
      // The new window size can follow a little later.
      if (window.innerHeight > window.innerWidth) await new Promise((done) => {
        window.addEventListener('resize', done, { once: true });
        setTimeout(done, 600);
      });
    } catch { /* The page is drawn on its side instead. */ }
  }

  async function fillScreen() {
    if (!phone || !document.fullscreenEnabled) return;
    try {
      await root().requestFullscreen({ navigationUI: 'hide' });
    } catch { return; }
    await lock();
  }

  root().classList.toggle('touch', touch);
  window.addEventListener('resize', update);
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'dblclick']) window.addEventListener(type, turnPointer, true);
  update();

  return {
    canFill: phone && !installed && Boolean(document.fullscreenEnabled),
    // Safari on an iPhone cannot fill the screen. A page opened from the Home Screen can.
    needsHomeScreen: phone && !installed && /iPhone.*Version\/.*Safari/.test(navigator.userAgent),
    fillScreen,
    async start(full) {
      if (full) await fillScreen();
      started = true;
      // Whatever measures the window has to measure again.
      window.dispatchEvent(new Event('resize'));
    },
    // People type in the report form, so it may stand upright.
    allowUpright() { if (document.fullscreenElement) window.screen.orientation?.unlock?.(); },
    keepLandscape() { if (phone && document.fullscreenElement) lock(); },
  };
}
