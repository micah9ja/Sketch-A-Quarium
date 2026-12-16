# Sketch A Quarium
## Shout out to Khang, Michael, Jack, and Dr.E for help on this project! ##

Turn a fish drawing into a playable character in an ocean adventure. Photograph a drawing with your webcam, give the fish a name, and swim solo or with up to three friends while collecting coins and dodging sharks and jellyfish.

## Features

- Webcam capture and transparent fish cutouts.
- One to four players with keyboard controls or individual LEGO SPIKE Prime hub controllers.
- Increasing difficulty, music, scoring, and a live Fish Heaven leaderboard.
- Local background removal in mock mode, with optional OpenAI image editing.

## How it works

A browser interface handles the camera and game. A Python Flask server prepares fish images, manages the shared player queue, and stores scores in memory. This uses a browser plus Python back end (architecture rung 3): image processing runs on the server, and any API key stays out of the browser.

## Run locally

Make sure Python 3 is installed. You also need a webcam and a modern browser. Use Chrome or Edge for optional Bluetooth controllers. No API key or hardware is needed for keyboard play in mock mode.

From the project folder:

| Step | macOS / Linux | Windows (PowerShell) |
| --- | --- | --- |
| Create environment | `python3 -m venv .venv` | `python -m venv .venv` |
| Activate | `source .venv/bin/activate` | `.venv\Scripts\Activate.ps1` |
| Install | `pip install -r requirements.txt` | `pip install -r requirements.txt` |
| Copy settings | `cp .env.example .env` | `Copy-Item .env.example .env` |

Set `MOCK_MODE=true` in `.env`, then run inside the activated environment:

```sh
python app.py
```

Open http://localhost:8000 and allow camera access. Draw a dark, colorful fish on plain white paper, take its photo, name it, and activate the game. Add fish slots for additional players. Open http://localhost:8000/leaderboard to view scores.

Keyboard controls (up / down):

| Player | Keys |
| --- | --- |
| 1 | W / S |
| 2 | R / F |
| 3 | I / K |
| 4 | Up / Down arrows |

Stop the server with Ctrl+C. Run `deactivate` to leave the virtual environment.

## Optional SPIKE Prime controllers

Run `hub_controls.py` on each LEGO SPIKE Prime hub with SPIKE 3 firmware and a hand-turned motor connected to port F. Pair a different hub with each fish using the on-screen controls in Chrome or Edge. Turn the motor to move vertically; the interface also offers a reverse-direction option.

The Bluetooth implementation and hub API notes are in `static/spikeble.js`, `static/PROTOCOL.md`, and `static/HUB_API.md`. Physical hub operation has not been verified as part of publishing this repository.

## Optional AI cutouts: secret key needed

Mock mode removes the paper background locally and makes no paid API calls. For AI cutouts, put your own `OPENAI_API_KEY` in the local `.env` file and set `MOCK_MODE=false`. This mode sends captured photos to OpenAI and may incur API charges. Never commit or share `.env` or your key. For course projects, reach out to your instructor for access; the instructor can issue a ChatGPT/OpenAI API key.

The image model is configured by `IMAGE_MODEL` near the top of `app.py`. Availability of the configured model and paid image generation have not been verified for this publication; choose a model supported by your account before enabling AI mode.

## Project files

- `app.py`: Flask routes, image preparation, queue, and leaderboard.
- `index.html` and `static/game.js`: capture interface and ocean gameplay.
- `static/game-rules.js`: scoring and difficulty settings.
- `static/fish-hubs.js` and `hub_controls.py`: optional motor controls.
- `leaderboard.html` and `static/leaderboard.js`: live score display.
- `test_game.py` and `test_rules.cjs`: local regression checks.
- `tools/compose-music.cjs`: music generation utility.

## Checks

With the virtual environment activated:

```sh
python -m unittest test_game.py
```

If Node.js is installed, run the game-rule checks:

```sh
node test_rules.cjs
```

## Limitations and ideas

The player queue, fish images, and leaderboard live in memory and reset when the server restarts. This is a local prototype with a Flask development server, not a hosted service. GitHub Pages cannot run its Python back end. Mock cutouts work best with clear drawings on a plain background.

To extend the project, try new ocean artwork, adjust scoring in `static/game-rules.js`, or add persistent score storage.

## Troubleshooting

- Camera unavailable: allow camera access and use `localhost`; close other apps using the webcam.
- PowerShell blocks activation: run `Set-ExecutionPolicy -Scope Process RemoteSigned`, then activate again. In Command Prompt, use `.venv\Scripts\activate.bat` instead.
- Port 8000 is busy: stop the other server or change `PORT` in `app.py`.
- Bluetooth pairing fails: use Chrome or Edge, start the hub program, check the port F motor, and disconnect the hub from other apps.
