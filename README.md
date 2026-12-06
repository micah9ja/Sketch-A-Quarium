# Sketch A Quarium 🐟

Color a fish, capture it with the webcam, give it your name, and join a four-player
shark-dodging adventure. Turn a LEGO SPIKE Prime medium motor clockwise to swim up
and counterclockwise to swim down. The fish swim forward automatically at a fixed speed; children control only height.
Sharks start slowly, then grow faster and more numerous.
When every fish has been eaten, **Go to Fish Heaven** reunites the named crew above
the clouds. Replay with the same fish or start a new group.

## How it works

This is a browser + Python back-end project (architecture rung 3). Flask keeps the
OpenAI key private, removes drawing backgrounds, and holds a shared four-fish
queue. The browser runs the game and receives motor positions over Bluetooth.

```
Camera → Flask → OpenAI cutout (or local mock cutout) → named queue
Four SPIKE hubs / one motor each → Bluetooth → browser game → Fish Heaven
```

The ocean and sharks use glossy cartoon PNG artwork inspired by `ref3.jpeg` and
`ref4.jpeg`, with a scrolling coral reef, drifting light rays, and rising bubbles.
The captured drawings stay as the children made them. An original instrumental
track, **Coral Cruise**, plays during the adventure. All runtime assets are local;
playing needs no build step, CDN, or music service.

## What you need

- Make sure Python 3 is installed (3.10+); use a webcam and Chrome or Edge.
- For motor control: four SPIKE Prime hubs with SPIKE 3 firmware, one medium motor
  in port F of each, and a computer supporting four Web Bluetooth connections.
  Keyboard practice works without hardware.
- Plain white paper with a dark, colorful fish drawing works best in mock mode.

## Secret key for AI cutouts

Reach out to your instructor for access. The instructor can issue an OpenAI API
key for course projects. Copy `.env.example` to `.env`, then put the key in
`OPENAI_API_KEY`. Never share or commit `.env`, or put the key in browser code.
AI captures cost money. Without a key, or with `MOCK_MODE=true`, Pillow removes
plain light paper locally instead. The existing image-model setting in `app.py`
has been retained; its availability has **not** been verified with a live API.

## Run the project

Open a terminal inside this folder:

| Step | macOS / Linux | Windows PowerShell |
|---|---|---|
| Create environment | `python3 -m venv .venv` | `python -m venv .venv` |
| Activate | `source .venv/bin/activate` | `.venv\Scripts\Activate.ps1` |
| Install | `pip install -r requirements.txt` | `pip install -r requirements.txt` |
| Optional key file | `cp .env.example .env` | `Copy-Item .env.example .env` |
| Run | `python app.py` | `python app.py` |
| Deactivate later | `deactivate` | `deactivate` |

Open [localhost:8000](http://localhost:8000), allow the camera, and scan four fish.
Do not double-click the HTML file. Stop the server with Ctrl+C.

1. Type above each preview under **Put your name here!**. Use **Save name** or
   Enter to save. **Activate game** also saves any unsaved names in that tab.
   Names allow up to 24 characters; blank names become Fish 1–4 during play.
2. Remove and replace fish before activation if needed. Processing captures
   reserve their slots so the queue cannot exceed four fish.
3. Activate the team, choose controls, then press **Let’s swim**.
4. Dodge sharks and the wave-swimming jellyfish, and collect gold fish coins. All fish travel forward at the same fixed speed. The camera
   follows the team after a short glide into the scene. Clockwise moves up;
   counterclockwise moves down. A stopped motor holds height while the fish
   keeps swimming forward. Children cannot change forward speed.
5. Each fish earns 100 points for every full second alive and 300 points per coin. Scores appear beside names during play and on the Game over screen. Once all four fish are caught, visit **Fish Heaven**. **Swim again** replays
   with the same team, **New group of fish** clears the queue, and **Back to
   camera** returns to the capture screen with a fresh queue.

### SPIKE setup

Load the same `hub_controls.py` into a program slot on each of the four hubs using
the SPIKE App. Connect one medium motor to port F on each hub. Run the program,
then close/disconnect the SPIKE App so the browser can connect. If necessary,
start each saved program again using the hub's buttons. Click **Connect hub 1**
through **Connect hub 4** in the corresponding fish cards, selecting a different
physical hub each time. Wait for **All four motors ready**.
The program only reads hand-turned motors; it never powers them.

Before playing, confirm that turning each motor clockwise, looking at the axle
end, moves the corresponding fish up. Use that player's **Reverse direction**
checkbox if the mounting reverses the apparent direction. Rotation sensitivity
is `.12` ocean-height percentage points per degree in `static/game.js`.

Each hub prints `<F,angle,present>` every 50 ms. `angle` is its port F motor's
cumulative rotation; `present` is 1 when that motor is connected. The first reading sets a
baseline. Large jumps and stale readings are ignored. Lost readings or a Bluetooth
disconnection pause the game; reconnect and resume, or switch to keyboard practice.
The copied `spikeble.js` helper handles fragmented Bluetooth messages.

The hubs do not need to talk directly to one another. The game browser connects
to each as a separate Bluetooth peripheral and assigns it to one fish. A positive
angle change moves that fish up by 0.12% of the ocean height per degree; a negative
change moves it down. The fish's height is clamped between 20% and 78%. This is
screen motion, so no physical crank or linear linkage is needed. The motor is a
hand-turned input; the program does not power it.

Hub API references: [SPIKE 3 documentation](https://tuftsceeo.github.io/SPIKEPythonDocs/SPIKE3.html)
and the included `static/HUB_API.md` / `static/PROTOCOL.md`, from this repository's
[web-bt project](https://github.com/edanahy/EN1-Fall-2026-Final-Project-Help/tree/main/web-bt).
This game's hardware integration still needs a physical hub test.

### Keyboard practice

The gameplay ocean stays at 1200 × 600 pixels on every window size. Smaller browser windows can scroll horizontally; the artwork and collision positions do not resize.

| Player | Up | Down |
|---|---|---|
| 1 | W | S |
| 2 | R | F |
| 3 | I | K |
| 4 | ↑ | ↓ |

Press Pause or Escape for a break. Switching tabs or leaving the browser window
also pauses play, background motion, and music. Time and difficulty do not
advance while paused. Fish advance at 5 world units per second (one world unit
is 1% of the fixed ocean width). The camera follows them through an endless reef.

Shark numbers now rise gradually: the encounter budget starts at 2, reaches 3
around 45 seconds, 5 around 90 seconds, and caps at 8 after 210 seconds. Actual
visible counts vary as sharks enter and leave the screen. Each shark and jellyfish
spawns at 50–130% of its normal size. Smaller enemies move faster; larger ones
move slower. Smaller jellyfish also have a shallower wave than larger ones.
Adjust these rules in `static/game-rules.js`.

Jellyfish approach from the right on a sinusoidal path aimed around a live fish's height. They begin appearing less often than sharks, then accelerate and spawn more frequently. Coins arrive in horizontal rows of 3–5 every 2.5 seconds and can be collected by any surviving fish.

### Background music

**Coral Cruise** is an original 40-second, 96-BPM instrumental loop with synthesized
marimba, bells, warm chords, bass, and soft percussion. It starts when a player
presses **Let’s swim**, at a quiet default volume. **Music on ♪ / Music off**
toggles it. Pausing holds its place; game over and Fish Heaven stop playback;
replay rewinds it. No internet, account, or audio API is used.

The WAV is included at `static/ocean-adventure.wav`. The optional developer command
`node tools/compose-music.cjs` rebuilds it from the original composition. Node is
only needed to regenerate the music or run the rules checks, never to play.
Browser audio must be permitted; if it cannot start, use **Retry music ♪**.
Reduced-motion preferences hide decorative bubbles/rays and the fin animation;
the scrolling world remains part of gameplay.

## Files to explore

| File | Purpose |
|---|---|
| `app.py` | Existing camera cutout, shared queue, validated name updates |
| `index.html` | Camera capture, editable queue, game and control panels |
| `static/game.js` | World movement, scrolling, collisions, music, game states, Bluetooth |
| `static/game-rules.js` | Fixed forward speed and staged shark population curve |
| `static/game.css` | Responsive queue and ocean layout |
| `static/reef-glossy.png`, `shark-glossy.png` | Generated glossy game artwork |
| `static/heaven.svg` | Fish Heaven clouds; original ocean/shark SVGs retained as older assets |
| `static/ocean-adventure.wav`, `tools/compose-music.cjs` | Local music loop and its original score/synthesizer |
| `test_rules.cjs` | Difficulty and density checks; run `node test_rules.cjs` |
| `hub_controls.py` | SPIKE 3 motor-reading program |
| `static/spikeble.js` | Copied web-bt v1.1.0 Bluetooth client |
| `test_game.py` | Mock Flask checks; run `python -m unittest test_game.py` |

## Queue API and state

- `GET /api/queue`: fish, pending scans, capacity, ready flag, active game.
- `POST /api/make-fish`: capture input, cutout output, and queue insertion.
- `PATCH /api/queue/<id>` with `{"name":"Bubbles"}`: save a name before activation.
- `DELETE /api/queue/<id>`: remove a fish before activation.
- `POST /api/game/activate`: lock and return a stable roster, including names.
- `POST /api/game/new-round`: clear the activated roster and queue.
- `window.sketchAQuariumGame`: latest activated roster.

The queue and names are shared across tabs, polling every 1.5 seconds. They live
in one server process and disappear when Python restarts. Use one server worker.
Names are displayed as text, never interpreted as HTML. Use first names or
nicknames; all tabs connected to this local classroom server can manage the queue.

Gameplay runs locally in the display browser: tabs share the roster, **not** live
positions or scores. Use one game tab for the class. Refreshing returns the same
team to the ready screen and resets the adventure. There are no accounts or
persistent records. Fish preserve the direction they were drawn; draw them facing
right to face the approaching sharks. Collision boxes approximate their bodies.

## Troubleshooting

- Camera denied: allow access at localhost, close other camera apps, then reload.
- Missing Python modules: activate `.venv` and install requirements again.
- PowerShell activation blocked: `Set-ExecutionPolicy -Scope Process RemoteSigned`,
  then activate. Command Prompt uses `.venv\Scripts\activate.bat`.
- Hub not appearing: use Chrome/Edge, turn on Bluetooth, close the SPIKE App and
  other hub connections. Make sure the saved program is running on every hub and
  each motor is plugged into port F. Select a different physical hub for each fish.
- AI errors: verify your key and model access with the instructor; use mock mode
  for local testing. A real OpenAI call and physical webcam remain unverified here.

## Verification and future work

Mock Flask checks cover naming validation, missing fish, activation gating,
capacity, roster names, locked edits, repeat activation, new rounds, and assets.
Updated Edge checks passed for fixed forward motion, y-only keyboard and simulated
motor input, scrolling, music playback/mute/pause/replay, collisions, heaven,
naming, and 390px layout. Rule simulations verified bounded increasing difficulty
and increasing shark density. See PROJECT_CONTEXT.md for details. The glossy
assets were made with the built-in image generator; no live fish-cutout API calls
or real LEGO hardware were used.

Possible extensions: add sound effects, tune difficulty with your class, or support
multiple hubs. Keep the current four-player control mapping clear for children.
