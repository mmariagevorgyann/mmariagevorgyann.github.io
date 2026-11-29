# Nova Drift — HTML5 canvas arcade game

An original arcade game: pilot a ship through an asteroid field, collect energy cells, and survive as the difficulty ramps up. It runs in any modern browser, on desktop and on touch devices.

## Features
- Smooth 60 fps canvas rendering with a parallax starfield, particles and screen flash on hits
- Keyboard (arrows / WASD), mouse drag and touch controls
- Difficulty curve, lives with invulnerability frames, pause on P or when the tab loses focus
- High score saved in `localStorage`

## Architecture
The game is split into two modules:

- `src/logic.js` holds **pure game logic**: state, movement, spawning, collisions, scoring. It has no DOM, no canvas and no clock; everything goes through `step(state, dt, input)` with a **seeded random generator**.
- `src/main.js` handles input, rendering and the game loop.

Because the logic is pure and seeded, the same seed plus the same inputs always gives the same game. That makes it fully unit-testable and replayable.

## Testing
12 unit tests with **100% line and branch coverage** of the game logic: collisions, screen bounds, diagonal speed normalisation, lives and invulnerability, game over, scoring, the difficulty cap, frame-time clamping (no tunnelling after a tab switch), and deterministic replays.

```bash
npm test     # tests + coverage
npm start    # serves the game at http://localhost:5173
```
