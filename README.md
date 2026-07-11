# Neon Coast Rush

Neon Coast Rush is an original, asset-free 3D arcade racing game built with Three.js and browser-native JavaScript. It features a procedural sunset coastal-city circuit, six racers, three laps, drifting, nitro, jumps, checkpoints, multiple cameras, touch controls, synthesized audio, and a responsive arcade HUD.

No copyrighted cars, tracks, branding, sound, or art assets are included.

## Run locally

The project uses ES modules, so open it through a local HTTP server rather than by double-clicking `index.html`.

```bash
npx serve .
```

Open the URL printed by `serve` (normally `http://localhost:3000`). Other static servers work too:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

For development, the included no-cache server prevents stale JavaScript modules:

```bash
python3 server.py
```

## Controls

| Action | Keyboard |
| --- | --- |
| Accelerate | W / Arrow Up |
| Brake / reverse | S / Arrow Down |
| Steer | A/D / Left/Right |
| Drift / handbrake | Space |
| Nitro | Shift |
| Camera | C |
| Reset | R |
| Pause | Escape |

Touch controls appear automatically on touch-oriented or narrow displays.

## Architecture

- `src/main.js` boots the application and connects menu controls.
- `src/Game.js` owns the render loop, race rules, HUD, settings, scoring, and game states.
- `src/Car.js` contains the custom arcade vehicle physics and procedural car model.
- `src/AICar.js` extends the car with waypoint following, corner braking, overtaking offsets, avoidance, and recovery.
- `src/Track.js` generates the racing surface, barriers, scenery, ramps, pickups, checkpoints, minimap path, and animated environment.
- `src/InputManager.js` unifies keyboard and touch input.
- `src/CameraController.js` implements damped close, far, and hood cameras with speed FOV and shake.
- `src/AudioManager.js` uses layered filtered engine synthesis, continuous drift/nitro noise and softened Web Audio effects.
- `src/EffectsManager.js` pools smoke, dust, sparks, exhaust, and speed streak particles.

## Important tuning values

The main handling values are in `Car.update()`:

- Normal / nitro top speed: `60 / 82` world units per second
- Acceleration: `25`, plus `35` during nitro
- Road grip: `7.6`; handbrake grip: `1.15`
- Gravity: `21`
- Road half-width: `9.5` in `Track.js`
- Circuit length: approximately `1,635` world units, sampled at `720` points
- AI skill and personality are configured when cars are created in `Game.js`
- AI difficulty defaults to Hard and can be changed to Normal or Extreme in Settings
- Race length and checkpoint count are `3` laps and `12` checkpoints

Graphics quality changes pixel ratio and real-time shadows. Particle systems use fixed pools, the circuit uses a single generated ribbon mesh, and repeated barriers/buildings use instancing.

## Browser limitations

- A current desktop build of Chrome, Edge, Firefox, or Safari with WebGL enabled is required.
- Three.js is loaded from jsDelivr, so the first launch requires internet access unless the dependency is downloaded and served locally.
- Browsers require a click/tap before Web Audio can begin; audio starts when **Start Race** is pressed.
- Mobile performance depends heavily on GPU and thermal limits. Use **Low** quality if frame rate is unstable.
- Fullscreen support and keyboard key handling vary slightly by browser and operating system.
