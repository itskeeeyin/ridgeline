# Ridgeline

A third-person wingsuit chase. A red parachute pack slips from an open plane door. Catch it in the air, put it on, and open as low as you dare.

Play `index.html` or `wingsuit.html` from a local server (Jolt needs HTTP). Hardware acceleration helps.

## How to play

- **A / D** or **Left / Right** bank
- **S / Down** dive, **W / Up** flare
- **Space** rolls, **B** reaches, **E** opens the parachute
- Gamepad: left stick banks and pitches, **A** rolls, **B** reaches, **X/Y** opens
- Phone: left thumb flies, right thumb taps roll / reach / chute

The start screen is the living jump. After the catch, one falling number shows metres above the ground. Lower is better. Records and gear stay in the browser. Nothing is for sale.

## Rebuild

Node.js 22+. `npm install`, `npm test`, `npm run build`. Serve with `npm run serve` and open http://127.0.0.1:8765/.

Source lives in `src/`. Places are listed in `src/places.js` so later jumps can be added without rewriting flight, catch, or score.
