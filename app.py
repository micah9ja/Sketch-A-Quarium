"""
Fish Aquarium: Python back-end.

What this server does:
  1. Serves the web page (index.html) at http://localhost:8000
  2. Receives a photo of a fish drawing from the browser (POST /api/make-fish)
  3. Turns the photo into a fish PNG with a TRANSPARENT background
       - REAL mode: asks OpenAI's image model to do it
       - MOCK mode: no key needed, a simple "make the white paper transparent" trick
  4. Publishes the PNG in the shared fish queue

Why do we need a back-end at all?  Your OpenAI API key is a secret. If it were in
the browser's JavaScript, anyone could open "View Source" and steal it.
So the browser talks to THIS server, and only this server knows the key.
"""

import base64
import io
import os
import time
from threading import Lock, Thread
from uuid import uuid4

from dotenv import load_dotenv          # reads the .env file (where your secret key lives)
from flask import Flask, abort, jsonify, request, send_file, send_from_directory
from PIL import Image, ImageDraw, ImageFilter

# ---------------------------------------------------------------------------
# SETTINGS: change these to experiment
# ---------------------------------------------------------------------------
IMAGE_MODEL = "gpt-image-2.5-sunburst"   # OpenAI image model. Students can change this.
IMAGE_QUALITY = "medium"                 # "low" is cheaper/faster, "high" is nicer
IMAGE_SIZE = "1024x1024"                 # size of the picture OpenAI sends back

# The instruction we give the AI. Try rewording it! (e.g. "keep the pencil texture")
PROMPT = (
    "This is a photo of an aquatic animal drawing on paper. Cut out ONLY the aquatic animal, exactly as drawn "
    "(keep its shape, colors and details), and remove the paper, table, shadows and "
    "anything else. The result must have a fully transparent background."
)

# Mock-mode cutout: how different from the corner color a pixel can be and still
# count as "background". Raise it if paper shadows are left behind.
MOCK_TOLERANCE = 60

PORT = 8000   # the page is at http://localhost:8000
# ---------------------------------------------------------------------------

load_dotenv()  # loads OPENAI_API_KEY from the .env file, if there is one
API_KEY = os.getenv("OPENAI_API_KEY", "")
# Use mock mode if the student asked for it, OR if there is no real key yet.
MOCK_MODE = os.getenv("MOCK_MODE", "").lower() in ("1", "true", "yes") or API_KEY in (
    "",
    "your-key-here",
)

app = Flask(__name__)

# One classroom queue, shared by all tabs connected to this server process.
QUEUE_SIZE = 4
queue_lock = Lock()
queue_slots = []
scan_error = ""
active_game = None
# Keep a fish's best completed score until this server process stops.
leaderboard = {}


def queue_state():
    """Call while holding queue_lock so the snapshot stays consistent."""
    fish = [slot.copy() for slot in queue_slots if "image" in slot]
    pending = len(queue_slots) - len(fish)
    return dict(fish=fish, pending=pending, slot_ids=[slot["id"] for slot in queue_slots],
                scan_error=scan_error,
                capacity=QUEUE_SIZE, game=active_game,
                ready=bool(fish) and pending == 0 and active_game is None)


@app.get("/api/queue")
def get_queue():
    with queue_lock:
        return jsonify(queue_state())


@app.delete("/api/queue/<fish_id>")
def remove_queued_fish(fish_id):
    with queue_lock:
        if active_game:
            return jsonify(error="Start a new round before changing players."), 409
        for fish in queue_slots:
            if fish["id"] == fish_id and "image" in fish:
                queue_slots.remove(fish)
                return jsonify(queue_state())
        return jsonify(error="That fish is no longer in the queue."), 404


@app.patch("/api/queue/<fish_id>")
def name_queued_fish(fish_id):
    data = request.get_json(silent=True)
    name = data.get("name") if isinstance(data, dict) else None
    if not isinstance(name, str) or len(name.strip()) > 24 or any(ord(c) < 32 for c in name):
        return jsonify(error="Use a name of up to 24 characters."), 400
    with queue_lock:
        if active_game:
            return jsonify(error="Names are locked for this adventure."), 409
        for fish in queue_slots:
            if fish["id"] == fish_id and "image" in fish:
                fish["name"] = name.strip()
                return jsonify(queue_state())
        return jsonify(error="That fish is no longer in the queue."), 404


@app.post("/api/game/activate")
def activate_game():
    global active_game
    with queue_lock:
        # Repeated activation returns the same roster, never a second game.
        if not active_game:
            if not queue_state()["ready"]:
                return jsonify(error="Scan at least one fish and wait for photos to finish before activating."), 409
            active_game = {"id": uuid4().hex, "players": [
                dict(fish, player=index + 1) for index, fish in enumerate(queue_slots)
            ]}
        return jsonify(queue_state())


@app.post("/api/game/new-round")
def new_round():
    global active_game, scan_error
    with queue_lock:
        if not active_game:
            return jsonify(error="Activate this round before starting another."), 409
        queue_slots.clear()
        scan_error = ""
        active_game = None
        return jsonify(queue_state())


@app.post("/api/game/<game_id>/results")
def record_results(game_id):
    data = request.get_json(silent=True)
    scores = data.get("scores") if isinstance(data, dict) else None
    if (not isinstance(scores, list)
            or any(type(score) is not int or not 0 <= score <= 2**53 - 1
                   for score in scores)):
        return jsonify(error="Send one nonnegative whole-number score per player."), 400

    with queue_lock:
        if not active_game or active_game["id"] != game_id:
            return jsonify(error="This group is no longer active."), 409
        if len(scores) != len(active_game["players"]):
            return jsonify(error="Send one nonnegative whole-number score per player."), 400
        for player, score in zip(active_game["players"], scores):
            fish_id = player["id"]
            if fish_id not in leaderboard:
                leaderboard[fish_id] = {
                    "id": fish_id,
                    "name": player["name"] or f'Fish {player["player"]}',
                    "image": player["image"],
                    "score": score,
                }
            else:
                entry = leaderboard[fish_id]
                entry["score"] = max(entry["score"], score)
    return jsonify(saved=True)


@app.get("/api/leaderboard")
def get_leaderboard():
    with queue_lock:
        # Stable sort keeps tied fish in first-finish order, then in player order.
        fish = sorted(leaderboard.values(), key=lambda entry: -entry["score"])
        return jsonify(fish=[
            {"id": entry["id"], "name": entry["name"], "score": entry["score"]}
            for entry in fish
        ])


@app.get("/api/leaderboard/fish/<fish_id>.png")
def leaderboard_image(fish_id):
    with queue_lock:
        fish = leaderboard.get(fish_id)
        if fish is None:
            abort(404)
        image = fish["image"]
    png = base64.b64decode(image.split(",", 1)[1])
    return send_file(io.BytesIO(png), mimetype="image/png", max_age=3600)


# ---------------------------------------------------------------------------
# Console messages: print what the back-end is doing, with the time of day.
# (Never log the API key. Add more log("...") lines anywhere you are curious.)
# ---------------------------------------------------------------------------
def log(message):
    print(f"[{time.strftime('%H:%M:%S')}] {message}", flush=True)


# ---------------------------------------------------------------------------
# Image helpers (these use the Pillow library, imported as PIL)
# ---------------------------------------------------------------------------
def has_transparency(img):
    """True if at least some pixels of the image are see-through."""
    alpha = img.convert("RGBA").getchannel("A")   # "alpha" = the see-through channel
    return alpha.getextrema()[0] < 255            # smallest alpha value < 255


def remove_background(img):
    """
    Simple cutout WITHOUT AI: flood-fill the background from each corner, like the
    paint-bucket tool, but painting with "transparent". Works best on a drawing
    on plain white paper.
    """
    img = img.convert("RGBA")
    w, h = img.size
    for corner in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        ImageDraw.floodfill(img, corner, (255, 255, 255, 0), thresh=MOCK_TOLERANCE)
    return img


def crop_to_fish(img):
    """Trim the empty transparent border so the fish image is only as big as the fish."""
    alpha = img.getchannel("A")
    # A median filter wipes out tiny stray specks, so they don't stretch the crop box.
    # (We only use it to find the box; the fish itself is not changed.)
    box = alpha.filter(ImageFilter.MedianFilter(5)).getbbox()   # box around non-transparent pixels
    return img.crop(box) if box else img


def to_png_data_url(img):
    """Turn a Pillow image into text the browser can use as <img src="...">."""
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


# ---------------------------------------------------------------------------
# The OpenAI call
# ---------------------------------------------------------------------------
def make_fish_with_openai(photo_bytes):
    """Send the photo to OpenAI and return the result as a Pillow image."""
    from openai import OpenAI              # imported here so mock mode works without a key

    client = OpenAI(api_key=API_KEY)       # (it would also find OPENAI_API_KEY by itself)

    # The "files" for the API are (filename, bytes, mime-type) tuples.
    photo_file = ("fish.jpg", photo_bytes, "image/jpeg")

    log(f"Sending photo to OpenAI (model={IMAGE_MODEL}, quality={IMAGE_QUALITY}, size={IMAGE_SIZE})")
    log("Waiting for OpenAI to answer... (this is the slow part, often 10-60 seconds)")
    started = time.perf_counter()
    result = client.images.edit(
        model=IMAGE_MODEL,
        image=photo_file,
        prompt=PROMPT,
        background="transparent",   # ask for see-through pixels...
        output_format="png",        # ...which needs PNG (JPEG can't be transparent)
        quality=IMAGE_QUALITY,
        size=IMAGE_SIZE,
    )

    # OpenAI sends the picture back as base64 text. Decode it into real image bytes.
    png_bytes = base64.b64decode(result.data[0].b64_json)
    log(f"OpenAI answered in {time.perf_counter() - started:.1f}s ({len(png_bytes) // 1024} KB image)")
    return Image.open(io.BytesIO(png_bytes))


# ---------------------------------------------------------------------------
# Web routes
# ---------------------------------------------------------------------------
@app.get("/")
def home():
    """Serve the web page."""
    return send_from_directory(app.root_path, "index.html")


@app.get("/leaderboard")
def leaderboard_page():
    return send_from_directory(app.root_path, "leaderboard.html")


@app.get("/api/status")
def status():
    """Lets the page show whether we are in mock mode."""
    return jsonify(mock=MOCK_MODE, model=None if MOCK_MODE else IMAGE_MODEL)


def process_scan(slot, photo_bytes):
    """Finish a reserved slot in place, or release it if processing fails."""
    global scan_error
    started = time.perf_counter()
    error = "A fish couldn’t be prepared. Take another photo to try again."
    try:
        if MOCK_MODE:
            log("MOCK mode: removing the white background locally (no OpenAI call)")
            fish = remove_background(Image.open(io.BytesIO(photo_bytes)))
        else:
            fish = make_fish_with_openai(photo_bytes)
            # Safety net: not every model honors "transparent". If the AI gave us
            # an opaque picture, fall back to the simple cutout above.
            if has_transparency(fish):
                log("Result has a transparent background, using it as is")
            else:
                log("Result has NO transparency, using the simple cutout instead")
                fish = remove_background(fish)
        fish = crop_to_fish(fish.convert("RGBA"))
        if not fish.getchannel("A").getbbox():
            error = "No fish found. Try a darker drawing on white paper."
            raise ValueError(error)
        reply = to_png_data_url(fish)
    except Exception as err:
        log(f"ERROR ({type(err).__name__}): {err}")
        with queue_lock:
            queue_slots.remove(slot)
            scan_error = error
        return None, error
    with queue_lock:
        slot.update(image=reply, name="")
    log(f"Fish queued in {time.perf_counter() - started:.1f}s")
    return reply, None


@app.post("/api/make-fish")
def make_fish():
    """Accept a standalone photo, with opt-in background processing."""
    global scan_error
    data = request.get_json(silent=True)
    photo_url = data.get("image") if isinstance(data, dict) else None
    try:
        if not isinstance(photo_url, str) or not photo_url.startswith("data:image/"):
            raise ValueError("Expected an image data URL")
        photo_bytes = base64.b64decode(photo_url.split(",", 1)[1], validate=True)
        with Image.open(io.BytesIO(photo_bytes)) as photo:
            photo.verify()
    except Exception:
        return jsonify(error="Please capture a valid photo."), 400

    background = request.headers.get("Prefer") == "respond-async"
    with queue_lock:
        if active_game or len(queue_slots) >= QUEUE_SIZE:
            return jsonify(error="This round is full. Activate it or start a new round."), 409
        slot = {"id": uuid4().hex}
        queue_slots.append(slot)
        scan_error = ""
        if background:
            try:
                Thread(target=process_scan, args=(slot, photo_bytes), daemon=True).start()
            except RuntimeError:
                queue_slots.remove(slot)
                return jsonify(error="Could not start the scan. Try again."), 503
            return jsonify(queue_state()), 202, {"Preference-Applied": "respond-async"}

    image, error = process_scan(slot, photo_bytes)
    if error:
        return jsonify(error=error), 500
    return jsonify(image=image)


if __name__ == "__main__":
    print("MOCK mode (no OpenAI)" if MOCK_MODE else f"REAL mode, model: {IMAGE_MODEL}")
    # Port 8000, not Flask's default 5000: macOS uses 5000 for AirPlay.
    # After editing app.py, stop the server (Ctrl+C) and run it again.
    app.run(port=PORT)
