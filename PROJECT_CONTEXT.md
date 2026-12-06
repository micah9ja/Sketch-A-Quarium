# Sketch A Quarium — project context

Current state (2026-12-02): the camera capture and shared four-fish queue now feed
a playable shark-dodging game. Kids can name their queued fish, control them with
four SPIKE Prime medium motors on one hub (A–D), or use keyboard practice.
Sharks speed up, caught fish leave the ocean, and the last catch opens Game over
and a Go to Fish Heaven button. All four named fish reunite there.

The earlier implementation notes below are historical; the newest changelog at
the end describes the current game and supersedes earlier future-game limitations.

## Existing work (README summary)

- Flask (`app.py`) serves `index.html` on localhost:8000. The browser captures a
  webcam frame as base64 JSON and posts it to `/api/make-fish`.
- OpenAI image editing removes the background; Pillow crops the transparent PNG.
  The API key stays in the server's `.env`, never in browser code.
- Without a key (or with MOCK_MODE enabled), corner flood-fill removes plain
  light paper. Opaque AI output also falls back to that cutout method.
- The original page immediately added each fish to a swimming aquarium demo.
  Camera capture, image conversion, and swimming already existed; do not rebuild
  those integrations unnecessarily.
- Run with Python 3.10+, install requirements.txt in a virtual environment, and
  start `python app.py`. Use localhost or HTTPS and allow camera access.
- README reports mock and fake-OpenAI testing, but no live API validation.
  Its model identifier has not been verified with a real key.
- No game, SPIKE controls, accounts, or durable fish storage existed. README's
  right-facing default differs from the actual original code's `false` setting.

## Original queue implementation decisions (historical)

Use one shared four-slot queue per running Python server. Reserve slots while
processing so simultaneous scans cannot overfill it. Activation records the four
players for a future game integration; it does not implement gameplay. Refreshes
recover server state; restarting the server clears it. A new-round action clears
the activated roster so another group can scan.

## Changelog

Line references below describe the final files (2026-12-02).

- `app.py:21–22,59–115`: added lock-protected shared state, a four-slot limit,
  queue snapshots, removal, activation with stable player numbers, and new rounds.
- `app.py:211–262`: kept the existing cutout pipeline, added input validation,
  slot reservation before AI work, queue insertion, empty-cutout rejection, and
  guaranteed reservation release after errors.
- `index.html:1–44`: renamed the page and replaced the swimming-demo view with
  a responsive camera panel, four preview slots, status messages, activation,
  and a new-round button. No gameplay was added.
- `index.html:46–206`: retained camera capture, added queue rendering, server
  polling/reconnection, scan gating, removal, activation, and the future-game
  handoff `window.sketchAQuariumGame`. Removed demo swimming code.
- `README.md:1–107,117–151`: updated the flow and limitations, documented the
  queue lifecycle and API integration points, and recorded validation results.
- `.env.example:3`: replaced an existing apparent real API key with a safe
  placeholder. The exposed key should be revoked/rotated; `.env` was untouched.
- `PROJECT_CONTEXT.md:1–35`: captured user context, existing README behavior,
  boundaries, and the server-memory storage decision before implementation.

Verification: mock-mode Flask checks passed for invalid uploads, failed scan
recovery, concurrent fifth-scan rejection, four-fish gating, removal/replacement,
idempotent activation, persisted state across requests, and new rounds. No paid
API calls or LEGO hardware were used. The existing virtual environment works
outside the execution sandbox. This downloaded folder has no Git metadata;
the parent `.gitignore` excludes `.env`, and edited shareable files were checked
for key patterns. The parent project index was left outside this folder's scope.

Browser verification: headless Edge with a fake camera passed four captures,
full-queue scan disabling, activation, refresh restoration, and new-round reset.
A blank fake-camera frame was correctly rejected; a fixed sample drawing then
passed scan/removal checks. The 390px layout had no horizontal overflow and no
JavaScript page errors were observed. A physical webcam remains untested.


## Game and naming update — 2026-12-02

### Features and implementation

- Read README.md and this file before changing the project. Inspected both ref1.PNG
  and ref2.PNG: turquoise water, diagonal light rays, bubbles, sea grass, sandy
  floor, fish at the left, friendly blue sharks at the right, and a centered
  end-screen message with a yellow button.
- Added optional 24-character names above every queued fish with the exact label
  “Put your name here!”. Save name / Enter saves to the server; activation also
  saves drafts in that tab. Names survive queue refresh and enter the locked
  player roster. Empty names display as Fish 1–4. The PATCH endpoint rejects
  non-strings, control characters, overlong names, missing fish, and active edits.
  Browser names are assigned with textContent, never HTML.
- Retained the webcam capture, OpenAI cutout and Pillow mock pipeline. Existing
  IMAGE_MODEL was left unchanged and is not newly verified against a paid API.
- Added static/game.js and game.css. Game coordinates use ocean percentages;
  delta-time animation moves sharks right to left. Keyboard or motor deltas move
  fish vertically with bounds. Sharks target the surviving fish's vicinity, gain
  speed over elapsed play time, and spawn more frequently, with caps. Collision
  boxes approximate bodies; caught fish disappear without gore.
- Added explicit ready, playing, paused, game-over and heaven states. The last
  catch opens Game over and “Go to Fish Heaven”. Heaven shows all four original
  names and fish with halos, clouds, replay and new-group controls. Replay resets
  positions, survival state, distance and difficulty; new group clears the server.
- Created local editable SVG artwork: static/ocean.svg, shark.svg, heaven.svg.
  These are code-authored vector assets matched to the references; no remote
  image-generation requests or asset purchases were made.
- Added hub_controls.py for SPIKE 3, reading relative motor positions on A–D
  every 50 ms and printing <F,a,b,c,d,mask>. It never drives a motor. Browser
  deltas map increasing rotation to up and decreasing rotation to down, with a
  per-player Reverse direction checkbox for opposite mounting/viewpoint.
- The downloaded project omitted web-bt, so copied its public spikeble.js v1.1.0,
  PROTOCOL.md and HUB_API.md into static after reading the protocol/API docs.
  This is a self-contained copy, not a runtime dependency on the parent project.
  The helper's reported prior hardware verification does not constitute hardware
  verification of this game's integration.
- Motor mode requires all four fresh readings to start; stale readings, missing
  motors and hub disconnects pause the game. The first reading establishes a
  baseline; jumps >=180 degrees per sample are discarded. Keyboard controls are
  W/S, R/F, I/K and Up/Down. Escape, tab hiding and window blur pause play.
- Rewrote README.md with the complete classroom flow, SPIKE setup, keyboard
  mapping, endpoint list, editable files, limitations and run instructions.
  Restored the missing .env.example with placeholder values; .env was untouched.

### State and scope decisions

The queue, names and activated roster are shared in server memory. Live gameplay
is local to one display browser. Refresh restarts that roster at the ready screen;
other tabs do not synchronize positions or scores. Restarting Python clears the
queue. One hub with four motors is the supported arrangement; multi-hub control
is a future extension. Fish artwork keeps its original orientation. Use a
right-facing drawing for the reference composition. The parent project index
was not edited because this request and writable workspace cover fish-aquarium.

### Verification

- Mock-mode Flask test_game.py passed: invalid names, trimmed Unicode names,
  missing fish, four-player activation gating, fifth capture rejection, locked
  name/removal changes, idempotent activation, named roster, new round, and asset
  serving. All image operations used Pillow locally; no paid API calls.
- Isolated headless Edge checks passed: four mock cutouts, draft-name activation,
  named fish labels, keyboard movement, pause/resume, natural shark collisions
  through all four eliminations, game over, heaven reunion, replay reset, empty
  new group, no horizontal overflow at 390 px, and no JavaScript exceptions.
- Browser-injected simulated SPIKE readings passed: start gated before readings,
  clockwise/increasing angle moves up, counterclockwise/decreasing angle moves
  down, missing motor pauses and disconnect pauses. This tests the integration
  logic, not Bluetooth radio transport or physical direction conventions.
- Inspected ocean and heaven browser screenshots; increased heaven's minimum
  height to keep the replay controls clear of the reunited fish.
- Physical camera, a live OpenAI call, actual hub firmware/motor disconnection
  behavior and four-motor Bluetooth play remain untested. Confirm physical motor
  direction with the checkbox before classroom use.

Final cleanup: removed temporary browser harnesses, mock-server launcher and screenshots. Kept test_game.py for repeatable server checks. Scanned shareable project files for API-key patterns (none found); parent .gitignore excludes .env. Final browser rerun passed after layout and movement-bound changes.

## Glossy ocean, automatic swimming and music — 2026-12-02

Read README.md and PROJECT_CONTEXT.md before work, then inspected ref3.jpeg and
ref4.jpeg. This update supersedes the flat artwork and original spawn schedule.

### Visuals and assets

- Generated static/reef-glossy.png and static/shark-glossy.png with the built-in
  imagegen tool, using ref4 and ref3 respectively as style references. Images are
  copied into this project; the game never depends on the generator's cache.
  The shark has verified RGBA transparency. The older SVGs remain available.
- The reef includes shiny coral, seaweed, shells, rocks, starfish and golden sand.
  Four alternating normal/mirrored tiles scroll as ABAB, joining matching image
  edges and looping without an abrupt jump. Light rays drift separately; 24
  glossy bubbles rise and drift. All motion uses elapsed play time and freezes
  while paused. Decorative fin movement changes scale only, not fish height.
- Updated name badges, buttons and HUD with glossy highlights. Children's
  captured fish images remain unchanged. Reduced-motion preferences hide the
  decorative rays, bubbles and fin animation; core world scrolling remains.

### Movement and shark progression

- Added static/game-rules.js with FORWARD_SPEED=5 world units per second (one
  unit is 1% of ocean width). Every live fish's world x advances linearly at that
  same speed. Neither motor input nor keyboard input can change x or its speed.
  Both inputs adjust only y. The camera begins following after a 10-unit lead-in,
  keeping the crew visible while the reef passes behind them. A stopped motor
  holds height, not forward progress. Collision checks use world coordinates
  and both fish/shark horizontal movement during the frame.
- Added a population curve: target 2→3 sharks during 0–30 seconds; a smooth ramp
  from 3→8 between 30–60 seconds; then gradual growth to a maximum of 12 at 120
  seconds. The active count is capped using this budget. Spawn interval is
  122 / (closing speed * target count), so faster crossings do not reduce density.
  Shark world speed rises from 4 to 37; combined with fish forward speed, closing
  speed rises from 9 to 42. Counts visible on screen vary during entry/exit.
- Game over, Fish Heaven, replay, queue naming, camera capture and SPIKE mapping
  continue working. Replay resets elapsed time, camera, scenery and difficulty.

### Original background music

- Composed “Coral Cruise”, a 40-second, 96-BPM instrumental with synthesized
  marimba, bells, warm chord pads, bass and brush-like percussion. It is original
  procedural music, not a track downloaded from a music library or an external
  audio-generation service. Its score and renderer are tools/compose-music.cjs.
- static/ocean-adventure.wav is a locally served 22,050-Hz stereo PCM loop. Notes
  and echoes wrap across the cycle. Default playback volume is 22%; Music on/off
  provides a mute toggle. Playback starts on the play-button gesture, pauses with
  the game, stops at game over/heaven, and rewinds for replay or a new group.
  Failed playback exposes a retry button; failure never stops the game.
- Node is only an optional developer tool for rebuilding the music and running
  test_rules.cjs. No new runtime dependency or Python package was introduced.

### Verification

- Flask test_game.py passed for the original naming/queue lifecycle and updated
  PNG, WAV, CSS and JS asset routes. No live fish-cutout API calls were made.
- test_rules.cjs passed monotonic difficulty, speed/count caps, fixed speed and
  an actual simulated crossing-density check. Mean active shark counts were
  1.88 during 0–30 seconds, 4.82 during 30–60 seconds and 10.22 during 60–150
  seconds (immortal-fish simulation, so the full difficulty curve can be checked).
- Isolated Edge browser checks passed named activation, fixed x movement under
  keyboard and simulated motor control, independent y movement, scenery motion,
  paused scenery/time, music starting with advancing playback time, mute/resume,
  pause/end/replay audio behavior, collisions through game over, Fish Heaven,
  replay reset, no horizontal overflow at 390px, and no JS exceptions.
- Inspected a 1280px gameplay screenshot with the generated reef and transparent
  shark. Audio data checked: 40 seconds, stereo, peak 24,500/32,767 (no clipping),
  adjacent loop-boundary delta 65/32,767. Playback was verified in the browser;
  listening on the classroom speakers and physical LEGO hardware remain untested.
- README.md updated with music controls, world/camera movement, staged difficulty,
  new assets, optional regeneration commands and verification results.

### Final generation prompts (built-in imagegen)

**reef-glossy.png:** Create a polished 2D side-scrolling children's underwater game
BACKGROUND asset, landscape 1536x1024. Match the reference's glossy cartoon style:
luminous saturated turquoise water, soft navy outlines, rounded shiny candy-like
coral and seaweed with bright specular highlights, golden sand. Beautiful detailed
reef along BOTTOM 22 percent only: clusters of pink/purple coral, lime and teal
ribbon seaweed, pearly shells, smooth blue rocks, small starfish. Background dark
turquoise distant rolling reef silhouettes. Upper 75 percent open calm aqua blue
water with faint soft light rays, uncluttered for four player fish and enemies to
be overlaid by code. Rich depth, cheerful warm tropical lighting. Side-on
orthographic scene, not perspective floor. Left and right edges must visually
connect for horizontal scrolling, matching colors and sand heights at both edges;
keep large objects away from edges. No fish, no sharks, no bubbles, no text, no UI,
no border. Ref4 is the style guide only; make an original richer reef landscape.

**shark-glossy.png:** Create ONE isolated left-facing shark sprite for a children's
side-scrolling ocean game. Glossy cartoon sticker illustration matching the
provided ref3: plump rounded cobalt-blue shark, pale ice-blue belly, strong clean
navy outlines, shiny cyan highlights, mischievous friendly grin with small
triangular white teeth, expressive eye, cute rounded fins. Full side profile
facing LEFT, horizontal swimming pose, tail at right. Entire silhouette visible
with modest 3% padding, fill canvas closely, wide landscape composition.
Transparent background, no gray backdrop, no floor, no shadow outside silhouette,
no sparkle decorations, no words. Slim white sticker rim allowed but not large
white border. Original character matching the glossy illustrated look, not
photorealistic.

## Fish Heaven camera return — 2026-12-02

Added a **Back to camera** button to the Fish Heaven screen. It starts a new
server round, clears the completed roster, stops and rewinds music, restores the
camera/queue screen, and refreshes the empty queue so the next group can capture
four new fish. The existing **Swim again** and **New group of fish** choices are
unchanged.
