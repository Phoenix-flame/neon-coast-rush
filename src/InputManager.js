export class InputManager {
  constructor() {
    this.keys = new Set();
    this.touch = new Set();
    this.justPressed = new Set();
    this.enabled = true;
    this.bindings = {
      throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'],
      left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
      handbrake: ['Space'], nitro: ['ShiftLeft', 'ShiftRight']
    };
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
  }

  initialize() {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp, { passive: false });
    window.addEventListener('blur', () => this.clear());
    document.querySelectorAll('#touch-controls [data-control]').forEach((button) => {
      const action = button.dataset.control;
      const down = (event) => { event.preventDefault(); this.touch.add(action); button.classList.add('pressed'); };
      const up = (event) => { event.preventDefault(); this.touch.delete(action); button.classList.remove('pressed'); };
      button.addEventListener('pointerdown', down);
      button.addEventListener('pointerup', up);
      button.addEventListener('pointercancel', up);
      button.addEventListener('pointerleave', up);
    });
  }

  onKeyDown(event) {
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(event.code)) event.preventDefault();
    if (!this.keys.has(event.code)) this.justPressed.add(event.code);
    this.keys.add(event.code);
  }

  onKeyUp(event) { this.keys.delete(event.code); }
  isDown(action) { return this.enabled && (this.touch.has(action) || this.bindings[action]?.some((key) => this.keys.has(key))); }
  consume(code) { const value = this.justPressed.has(code); this.justPressed.delete(code); return value; }
  endFrame() { this.justPressed.clear(); }
  clear() { this.keys.clear(); this.touch.clear(); this.justPressed.clear(); }

  getControls() {
    return {
      throttle: this.isDown('throttle') ? 1 : 0,
      brake: this.isDown('brake') ? 1 : 0,
      // Positive yaw turns the car left in the chase-camera view.
      steer: (this.isDown('left') ? 1 : 0) - (this.isDown('right') ? 1 : 0),
      handbrake: this.isDown('handbrake'), nitro: this.isDown('nitro')
    };
  }
}
