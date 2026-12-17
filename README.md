# NEON RAIL RUSH — Kestrel Run

An original 3-lane 3D endless runner for desktop and mobile browsers.
Built with HTML5, CSS3, JavaScript and Three.js r160 (WebGL). No build step, no server needed.

## Run it
Open `index.html` in a modern browser (Chrome, Edge, Firefox, Safari) and press PLAY.
Three.js is bundled in `lib/`, so it works offline from a plain file or any static host.

## Controls
| Action | Keyboard | Mobile |
|---|---|---|
| Lane left / right | ← → or A D | swipe left / right |
| Jump | ↑, W or Space | swipe up |
| Slide (also fast-fall in the air) | ↓ or S | swipe down |
| Pause | P or Esc | ❚❚ button |
Optional on-screen touch buttons: Settings → Touch buttons.

## Gameplay
- Run the neon rail network as **Kestrel**; the world is generated forever and speeds up with distance.
- Obstacles: stationary trains, oncoming moving trains, low barriers, crates, cones (jump), tall barricades (dodge), overhead signs (slide).
- Coins appear in lines and arcs over low obstacles. Coins buy suits.
- Power-ups (floating orbs): **Grapple Glide** (fly over everything), **Pulse Dash** (invulnerable burst of speed), **Shield** (absorbs one hit), **Magnet**, **Overdrive** (faster, +1 score multiplier).
- Score multiplier grows with distance. Missions (tiered, with rewards), daily rewards, best-score tracking.
- Five suits in the shop/character screen: Pulse (free), Nightfall, Solar, Phantom, Quantum.
- Biomes cycle as you run: city canyon → station → tunnel → bridge → rooftops.

## Technical notes
- Procedural segment recycling (6 pooled 70 m segments), pooled obstacles, coins, pickups and particles.
- AABB collision, fixed-feel physics (jump/slide/fast-fall), speed-based FOV and camera shake, cinematic game-over orbit.
- All 3D models are built procedurally from primitives (hero, trains, props), so there are no external model files to load.
- All audio (SFX and the music loop) is synthesized with the Web Audio API, so there are no sound files and no licensing issues.
- Progress (coins, best, suits, missions, settings, daily streak) is stored in `localStorage`.
- Settings: graphics quality (Low/Medium/High), SFX, music, touch buttons, reset progress.

## Files
```
index.html   page + UI markup
styles.css   UI styling (responsive)
game.js      game, rendering, audio, UI logic
lib/three.min.js   Three.js r160 (MIT licence)
```
