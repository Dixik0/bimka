# BIMKA

A small browser-based 3D driving and physics playground.

## Play locally
Because the game uses JavaScript modules, open it through a local web server rather than double-clicking `index.html`.

For example, with Python installed:
```bash
python -m http.server 8000
```
Then visit http://localhost:8000.

## Play online
Enable **Settings → Pages → Deploy from a branch → main → /(root)**.
Once GitHub Pages finishes deploying, the game will be available at:
https://dixik0.github.io/bimka/

## Controls
- **W / S** or **Up / Down**: accelerate / reverse
- **A / D** or **Left / Right**: steer
- **Space**: handbrake
- **Shift**: extra acceleration
- **R**: reset the car
- **C**: switch camera

## Technology
- Three.js for 3D rendering
- Rapier for rigid-body physics and collisions
- Browser ES modules loaded from jsDelivr CDN

This is an early prototype. It currently uses a single rigid-body vehicle with arcade-style traction, not a full wheel-by-wheel suspension simulation.
