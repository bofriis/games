# Gameplay / Level / UX Specification — Original DOOM-inspired HTML FPS

## Status and constraints

- `Confirmed`: This is a design-only run log. No game file was edited.
- `Confirmed`: Target is one standalone HTML file that opens from `file://`, with inline HTML/CSS/JavaScript, no external assets, libraries, server, build step, or network requirement.
- `Confirmed`: Use an original title, enemy silhouettes, textures, weapon art, sounds, UI, and level layout. Evoke an early-1990s industrial horror FPS without copying DOOM code, maps, logos, sprites, music, or audio.
- `Hypothesis`: Desktop keyboard/mouse is primary; touch and keyboard-only input must remain genuinely playable.
- `Hypothesis`: A focused 6–10 minute mission will feel more complete and test more reliably than a broad but shallow multi-level game.

## Approaches considered

| Direction | Correctness / simplicity | Maintainability | Performance | Effort / risk | Flexibility |
|---|---|---|---|---|---|
| Conservative corridor gauntlet | Very high | High | Excellent | Low | Low; little exploration |
| Practical key-door loop with final arena | High | High | Excellent | Moderate | High; supports authored pacing |
| Single-room survival waves | Very high | High | Excellent | Low | Medium; repetitive and weak level identity |
| Scalable procedural maze | Medium | Medium | Good | High; generation and reachability risk | Very high |
| Creative stealth/light-reactive hunt | Medium | Low | Medium | High; more AI/state edge cases | Medium |

`Confirmed`: Choose the practical key-door loop. It combines a readable objective, a small amount of backtracking, one scripted ambush, and a final arena. It is more recognizably a classic FPS level than a wave mode while staying bounded.

## Player contract and hard scope

- Working title inside the game: **IRON CITADEL: REACTOR ZERO**. The requested file name can remain `doom-openai-5.6-sol-ultra.html`.
- Mission: enter the foundry, recover the blue access key, unlock the reactor wing, kill the Warden, then activate the extraction switch.
- Expected first-clear time: 6–10 minutes; experienced replay: 3–5 minutes.
- One handcrafted orthogonal grid map, ideally 28×28 to 34×34 cells; one floor height; no jumping, crouching, vertical aim, stairs, lifts, or stacked rooms.
- Maximum active population: 16 enemies, 10 enemy projectiles, and 64 short-lived particles.
- One player weapon, three normal enemy roles, one boss variant, four pickup types, one key, one locked-door color, and one exit switch.
- Hard cuts: multiplayer, saving, campaigns, procedural maps, reload/inventory systems, destructible geometry, physics props, ragdolls, dialogue, external assets, and online scoreboards.

## Level flow

Use 2-cell-wide main routes and arenas at least 6×6 cells so circle collision and projectile dodging never feel cramped. Never place the player, enemies, or pickups closer than 0.35 cell to a solid tile. Doors slide fully into their frame and become non-solid once at least 80% open.

1. **Entry airlock — learn and arm (30–45 seconds)**
   - Player starts facing a lit ordinary door, with the scattergun already equipped, 100 health, 0 armor, and 18 shells.
   - A compact control card fades after movement or firing; it remains available from pause.
   - One shell box sits in sight. Two Husks are separated by cover beyond the first door.
   - Initial objective: `Find a route to Reactor Zero`.

2. **Foundry hub — expose the gate (1–2 minutes)**
   - Hub shows the blue-locked reactor door immediately so the later return has meaning.
   - Three enemies: two Husks at different depths and one Reaver in a side lane.
   - Blue door use feedback: low error tone, blue pulse, and `BLUE ACCESS KEY REQUIRED`; do not rely on color alone.
   - Objective becomes `Recover the blue access key in Cooling`.

3. **Cooling annex — earn the key (1–2 minutes)**
   - A looping side route gives two approaches and avoids a dead-end corridor fight.
   - Enemies: one Husk, one Cinder, one Reaver. Place a medkit before the harder sightline.
   - The key is visible through a window or grate before it is reachable. Pickup triggers a short sting and objective change.

4. **Return ambush — reuse space (30–60 seconds)**
   - Taking the key opens two pre-existing wall alcoves behind the return route; enemies never visibly spawn from nothing.
   - Two Husks activate with a 300 ms door-opening warning. This is the only mandatory scripted ambush.
   - The blue door changes from a flat warning light to a slow pulse when it can be opened.

5. **Reactor approach — recovery beat (30 seconds)**
   - Behind the key door: one armor plate, one medkit, and one shell box, spaced so capped resources remain in the world rather than being wasted.
   - One Cinder guards the arena threshold. A view into the chamber previews the Warden.

6. **Reactor arena — finale and exit (2–3 minutes)**
   - Arena is 8×8 cells or larger with four solid pillars, a perimeter loop, and no unavoidable dead ends.
   - Encounter: Warden plus one Reaver and two Husks, all authored in the room. Add no respawning waves.
   - Exit switch remains red/inert while the Warden lives and responds with `WARDEN LOCK ACTIVE`.
   - Warden death stops combat music/ambience for 400 ms, turns the exit green with a text/icon change, and sets `Activate extraction`.
   - Using the enabled switch wins immediately; enemies need not all be dead, but kill statistics reveal missed foes.

Total authored population: 15 enemies including the Warden. Keep enemy count and pickup coordinates declarative so tuning does not touch AI/rendering code.

## Player and combat tuning

### Movement

- Player collision radius: 0.22 cell.
- Walk: 2.35 cells/second; sprint: 3.45 cells/second; strafe at 90% of forward speed; backwards at 78%.
- Acceleration to target speed: 16 cells/s²; ground deceleration: 20 cells/s². This keeps response immediate without camera jitter.
- No stamina meter. Sprint is unrestricted because the short mission and projectile combat already provide pressure.
- Mouse yaw is direct and frame-rate independent; keyboard turn rate is 125°/second. Clamp a single simulation delta to 50 ms and use fixed or subdivided updates after longer stalls.
- Armor absorbs 40% of incoming damage until depleted. Player receives at most one damage event from the same projectile.

### Weapon: R-12 riot scattergun

- One shell per trigger; no reload. Start 18, cap 50.
- Eight instant-hit pellets, each 6–9 damage, ±4.5° horizontal spread, maximum range 16 cells, and 0.72 second cycle time.
- Each pellet stops at the nearest enemy or wall. Pellet hit testing must use the same wall distance as rendering so shots cannot pass through corners.
- Hold-to-fire is allowed but respects the cycle timer. Firing with zero ammo gives a dry click no more than once every 300 ms.
- Feedback sequence: input-to-shot in the same update, 55 ms muzzle flash, brief viewmodel kick, 420 ms pump stroke, ejected casing particle, hit marker for confirmed damage, enemy pain flash, and optional 1.5 px camera impulse.
- Reduced-motion mode removes camera impulse and weapon sway but keeps muzzle brightness, pump movement, sound, and hit marker.
- Ammo placement must provide at least 42 additional shells. Balance around roughly 60% pellet efficiency so a first-time player can miss and still finish.

### Enemies

| Enemy | Role | HP | Speed | Attack | Telegraph / cooldown |
|---|---|---:|---:|---|---|
| Husk | Basic ranged pressure | 42 | 1.05 cells/s | 7–10 damage bolt at 4.2 cells/s | 280 ms glow; 1.35 s cooldown |
| Reaver | Fast melee flanker | 72 | 1.55 cells/s | 12–17 damage within 0.72 cell | 180 ms lunge; 1.05 s cooldown |
| Cinder | Durable ranged anchor | 96 | 0.82 cells/s | 12–16 damage orb at 3.3 cells/s | 420 ms wind-up; 1.8 s cooldown |
| Warden | Reactor boss | 330 | 0.68 cells/s | Three 7–9 damage bolts with 120 ms spacing | 550 ms core flare; 2.1 s cooldown |

- Warden enters phase two below 50% HP: speed +15% and cooldown 1.65 seconds; damage does not increase.
- No enemy attack is hitscan. Every damaging ranged attack is visible and dodgeable.
- State machine: `idle → alerted → pursue → windup → recover`, plus `pain`, `dead`. Pain never stun-locks a boss.
- Alert on line of sight, taking damage, or a shot within 7 cells. Newly alerted enemies play a distinct cue.
- For robust navigation, recalculate one grid distance field from the player's tile when the player changes tile or a door changes solidity. Enemies choose a lower-distance neighbor, then steer locally with circle separation. This is simpler and more reliable than independent A* per enemy.
- Enemies do not open the blue door, damage one another, fire through doors/walls, overlap the player, or attack while off the reachable side of a closed door.
- Corpses become non-solid after the death animation but remain visible; cap persistent corpses at 16.

## Pickups and interaction

| Pickup | Effect | Rule |
|---|---|---|
| Medkit | +25 health | Cap 100; do not consume at 100 |
| Armor plate | +30 armor | Cap 100; do not consume at 100 |
| Shell box | +8 shells | Cap 50; do not consume at 50 |
| Blue access key | Unlocks blue reactor door | Persistent HUD icon and objective update |

- Pickups bob by at most 3 px and cast a restrained ground glow; reduced-motion mode removes bobbing.
- On pickup: immediate state change, unique synthesized cue, 500 ms label (`MEDKIT +25`), and HUD number pulse. Do not pause play.
- `Use` selects the nearest interactable within 1.25 cells and within 35° of view center. Show a small `E / USE` prompt only when a valid target exists.
- Closed ordinary doors can be used from either side. A locked door never consumes the key; possessing the key permanently authorizes it.

## Controls

### Desktop / keyboard-only

| Action | Input |
|---|---|
| Move | `WASD`; arrow up/down move, arrow left/right turn |
| Look | Pointer-lock mouse; click-drag fallback when lock is unavailable |
| Fire | Left mouse or `Space` |
| Use / open | `E` |
| Sprint | `Shift` |
| Automap | Hold `Tab` |
| Pause | `P` or pointer-lock loss / `Escape` |
| Mute | `M` |
| Resume | Click `Resume` or press `Enter` from the pause overlay |
| Restart | `R` or `Enter` only on win/lose; pause overlay also has a clearly labeled restart button |

- The start overlay must explain that click starts sound and mouse capture. If pointer lock is denied, keyboard turning and click-drag looking continue to work.
- Prevent page scroll/context menu only while game input is active. Clear all held-key and pointer state on blur, pause, visibility loss, and restart.

### Touch

- Show touch UI only for a coarse pointer or after a touch event.
- Left 38% of screen: floating movement/strafe stick. Right empty area: drag to turn. Right edge: 68 px `FIRE` button above a 54 px `USE` button.
- Movement stick magnitude above 0.88 enables sprint; no separate sprint button. Fire may be held.
- Buttons use text plus shape, have at least 48 CSS px targets, and do not overlap the bottom HUD or browser safe areas.
- Use `touch-action: none`; track pointer IDs independently so moving, looking, and firing can occur together.
- Landscape is recommended with a dismissible hint, not required. Portrait remains functional with a compressed HUD and larger play canvas than controls.

## HUD, screens, and state transitions

- Use DOM HUD elements over the canvas for crisp scaling and accessibility; decorative visor/frame elements may be canvas-rendered.
- Bottom bar: large `HEALTH`, `ARMOR`, and `SHELLS` values; blue key slot; small original helmet/visor portrait that changes for hurt/low-health states. Never require the portrait to convey state alone.
- Top-left objective is one short line. Center has a high-contrast 4-line crosshair; hide it on the automap. A directional red/orange edge wedge indicates recent damage direction without a full-screen flash.
- `Tab` automap draws discovered solid tiles, opened doors, player heading, and the current objective marker. It does not show living enemies. Releasing `Tab` returns instantly to play.
- State machine: `TITLE → PLAYING ↔ PAUSED → WON | LOST → PLAYING`.
- `PAUSED`: simulation clock, enemies, projectiles, animation timers, statistics timer, and audio all freeze. Resume reacquires pointer lock from an explicit user gesture.
- Pointer-lock loss and `document.visibilitychange` automatically pause. Audio context is suspended while paused/hidden.
- `LOST`: at 0 health, stop input/damage, lower camera slightly over 550 ms (or instant in reduced-motion), then show `SYSTEM FAILURE`, kills, accuracy, time, and `Restart`.
- `WON`: show `REACTOR ZERO SECURED`, kills/total, accuracy (pellets hit / pellets fired), damage taken, completion time, and `Play again`.
- Restart must recreate player, enemies, projectiles, pickups, doors, triggers, objective, statistics, timers, particles, key state, and audio state from immutable initial data. It must not reload the page.

## Accessibility and settings

- Title/pause overlays expose focusable `Start`, `Resume`, `Restart`, `Mute`, and settings controls with visible focus rings and meaningful ARIA labels.
- Announce objective changes and key pickup through a polite `aria-live` region. Do not announce per-shot or rapidly changing health.
- Honor `prefers-reduced-motion` by default; provide an in-game Reduced Motion toggle. It disables head bob, camera shake, pickup bob, and death fall.
- Provide master volume (0–100), mute, mouse sensitivity (three steps is sufficient), and high-contrast crosshair toggles. Persist only these preferences in `localStorage`; failure to access storage must be harmless.
- Never communicate lock, pickup, or damage state by color alone. Pair color with icon, label, sound, or motion.
- No flash should cover the screen or exceed three flashes per second. Damage tint opacity stays below 0.28.
- Canvas/DOM scale from 320×568 through desktop sizes without clipping. Respect `env(safe-area-inset-*)` for touch controls and overlays.

## Visual and audio direction

### Visual

- Original industrial-horror palette: near-black blue steel, oxidized orange, warning cream, toxic cyan, and restrained crimson.
- Generate and cache procedural 64×64 wall textures once: ribbed steel, riveted bulkhead, scorched masonry, coolant grate, blue door, and reactor trim. Use seeded noise so restart does not visually reshuffle the level.
- Billboards use original silhouettes with 4–6 procedural animation states rather than copied sprite sheets. Strong rim light and distinct profiles keep the four enemy roles readable at low resolution.
- Render at a capped logical resolution around 640×360 (lower dynamically to 480×270 on sustained slow frames), upscale with nearest-neighbor sampling, and cap effective DPR. Distance fog and per-side wall shading provide depth cheaply.
- Priority polish: muzzle light, weapon recoil/pump, projectile glow, enemy pain/death frames, door motion, pickup glow, damage wedge, restrained particles, and reactor light pulse. Decorative particles must never obscure projectiles.

### Audio

- Create audio only after Start/Resume gesture using Web Audio; synthesize all cues from oscillators, filtered noise, and short generated buffers.
- Required cues: scattergun blast/pump, dry fire, enemy alert, three distinct attacks, player hurt, enemy pain/death, pickup, locked door, door motion, key sting, Warden death, win, and lose.
- Low filtered machinery hum forms ambience; use a separate master gain so `M` is immediate. Keep ambience at least 12 dB below weapon peaks.
- Pan enemy/projectile cues left/right by relative bearing when `StereoPannerNode` exists; gracefully fall back to mono.
- Do not autoplay and do not treat a suspended/unsupported AudioContext as a game failure.

## Implementation priority and cut line

### P0 — required for a complete game

Movement/collision, wall/sprite rendering, complete map, weapon/hit logic, all enemies, key and doors, pickups, objectives, HUD, pause, win/lose/restart, desktop and keyboard-only controls, basic synthesized cues.

### P1 — required before calling it “ultra”

Touch controls, reduced motion, automap, spatial cue panning, procedural texture/sprite polish, particles, directional damage feedback, responsive overlays, performance adaptation.

### P2 — only if P0/P1 are verified

One optional supply alcove, helmet portrait animation, richer ambient light flicker, best-time preference, and subtle screen-space grime. Cut these first if they destabilize the core loop.

## Acceptance checks

1. Open directly via `file://` with network disabled; title renders and Start begins play without console errors.
2. Complete the exact objective path: key → blue door → Warden → exit; no gate can become permanently unreachable.
3. Verify every enemy projectile stops at walls/closed doors, every pellet stops at its first obstruction, and no enemy damages through a wall.
4. Verify capped pickups remain when full, apply once when useful, and disappear only when consumed.
5. Pause through `P`, pointer-lock loss, window blur, and hidden tab; world/time/audio stay frozen and held inputs do not stick after resume.
6. Restart from both death and victory twice without duplicate listeners, stale entities, retained key, or changed enemy counts.
7. Force pointer-lock rejection and finish the first encounter using keyboard turn/fire/use controls.
8. Test touch at 844×390 and 390×844: simultaneous move/look/fire works, buttons remain in bounds, and the page does not scroll.
9. Test `prefers-reduced-motion`, mute, focus navigation, and 200% browser zoom on menus.
10. Performance target: near 60 FPS on an ordinary desktop and at least 30 FPS on a typical mobile browser, with no unbounded arrays and no more than the declared active caps.
11. Validate inline JavaScript syntax separately, then browser-smoke title, play, pause/resume, key pickup, victory, death, and restart transitions.

## Think-out-of-the-box alternative

`Hypothesis`: A **helmet sonar pulse** could replace a conventional minimap: pressing/holding `Tab` briefly outlines discovered geometry and the objective in-world with a synthesized ping. It would strengthen the fiction and accessibility while keeping navigation clear. Do not choose it for the first implementation because occlusion-aware projection and timing add risk; retain the conventional discovered-tile automap as the robust baseline.

## Confidence and caveats

- Confidence: high that this feature budget is implementable robustly in a dependency-free single HTML file.
- Main tuning caveat: final ammo sufficiency and boss health must be validated by playing, not inferred solely from nominal pellet damage.
- Main UX caveat: browsers vary in pointer-lock and AudioContext behavior; keyboard-turn and silent fallbacks are mandatory, not optional polish.
