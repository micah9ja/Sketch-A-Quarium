(() => {
  const list = document.getElementById('leaderboard-fish');
  const status = document.getElementById('leaderboard-status');
  const tank = document.getElementById('leaderboard-tank');
  const effects = document.getElementById('leaderboard-effects');
  const feed = document.getElementById('feed-fish');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const swimmers = new Map();
  const deliveries = [];
  const pellets = [];
  const MAX_PELLETS = 24;
  const LOOP_TIME = .85;
  let lastSnapshot = '';
  let lastFrame;

  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  const mix = (from, to, amount) => from + (to - from) * amount;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function swimBounds() {
    const left = Math.min(112, tank.clientWidth / 2);
    return {
      left, right: tank.clientWidth - left,
      top: 66, bottom: Math.max(66, tank.clientHeight - 36)
    };
  }

  function randomPoint(bounds) {
    return {
      x: mix(bounds.left, bounds.right, Math.random()),
      y: mix(bounds.top, bounds.bottom, Math.random())
    };
  }

  function place(element, x, y) {
    element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }

  function createSwimmer(fish) {
    const element = document.createElement('li');
    const tag = document.createElement('div');
    tag.className = 'fish-score-tag';

    const image = document.createElement('img');
    image.src = `/api/leaderboard/fish/${encodeURIComponent(fish.id)}.png`;
    image.alt = '';
    element.append(tag, image);
    const bounds = swimBounds();
    return {
      ...randomPoint(bounds), target: randomPoint(bounds),
      element, tag, image, speed: 55 + Math.random() * 34,
      facing: 1, vx: 0, vy: 0, arrival: null, loop: null
    };
  }

  function beginArrival(swimmer) {
    const bird = document.createElement('img');
    bird.src = '/static/sea-hawk.svg';
    bird.alt = '';
    bird.className = 'leaderboard-hawk';
    swimmer.element.classList.add('is-arriving');
    swimmer.element.hidden = false;
    swimmer.arrival = {bird, time: 0, x: swimmer.x, y: swimmer.y};
    effects.append(bird);
  }

  function finishArrival(swimmer) {
    swimmer.arrival.bird.remove();
    swimmer.arrival = null;
    swimmer.element.hidden = false;
    swimmer.element.classList.remove('is-arriving', 'is-released');
  }

  function updateArrival(swimmer, dt, bounds) {
    const arrival = swimmer.arrival;
    arrival.time += dt;

    const x = clamp(arrival.x, bounds.left, bounds.right);
    const y = clamp(arrival.y, Math.min(110, bounds.bottom), bounds.bottom);
    const release = 1.05;
    const approach = 1 - (1 - Math.min(arrival.time / release, 1)) ** 2;
    const departure = Math.max(0, arrival.time - release);
    place(arrival.bird, mix(x - 110, x, approach) + departure * 220,
      mix(-90, y - 70, approach) - departure ** 2 * 350);
    swimmer.x = mix(x - 110, x, approach);
    const settle = Math.min(1, departure / .32);
    swimmer.y = mix(-48, y - 28, approach) + settle * settle * (3 - 2 * settle) * 28;
    if (settle === 1 && !swimmer.element.classList.contains('is-released')) {
      swimmer.element.classList.remove('is-arriving');
      swimmer.element.classList.add('is-released');
    }
    if (departure >= 1.45) {
      finishArrival(swimmer);
      deliveries.shift();
    }
  }

  function updateLoop(swimmer, dt) {
    const loop = swimmer.loop;
    loop.elapsed += dt;
    const angle = Math.min(loop.elapsed / LOOP_TIME, 1) * Math.PI * 2;
    // Keep the tag upright while the fish itself follows the loop's tangent.
    swimmer.x = loop.x + swimmer.facing * Math.sin(angle) * loop.radius;
    swimmer.y = loop.y - loop.vertical * (1 - Math.cos(angle)) * loop.radius;
    swimmer.image.style.transform = `rotate(${-angle * swimmer.facing * loop.vertical}rad) scaleX(${swimmer.facing})`;
    if (loop.elapsed >= LOOP_TIME) swimmer.loop = null;
  }

  function swim(swimmer, dt, bounds) {
    let food;
    let nearest = Infinity;
    for (const pellet of pellets) {
      if (pellet.eaten) continue;
      const gap = distance(swimmer, pellet);
      if (gap < nearest) {
        food = pellet;
        nearest = gap;
      }
    }

    swimmer.target.x = clamp(swimmer.target.x, bounds.left, bounds.right);
    swimmer.target.y = clamp(swimmer.target.y, bounds.top, bounds.bottom);
    if (!food && distance(swimmer, swimmer.target) < 20) swimmer.target = randomPoint(bounds);
    const target = food || swimmer.target;
    const speed = swimmer.speed * (food ? 1.45 : 1);
    const gap = Math.max(1, distance(swimmer, target));
    const turn = Math.min(1, dt * 4);
    swimmer.vx = mix(swimmer.vx, (target.x - swimmer.x) / gap * speed, turn);
    swimmer.vy = mix(swimmer.vy, (target.y - swimmer.y) / gap * speed, turn);
    swimmer.x = clamp(swimmer.x + swimmer.vx * dt, bounds.left, bounds.right);
    swimmer.y = clamp(swimmer.y + swimmer.vy * dt, bounds.top, bounds.bottom);
    if (Math.abs(swimmer.vx) > 7) swimmer.facing = Math.sign(swimmer.vx);
    swimmer.image.style.transform = `scaleX(${swimmer.facing})`;

    // The sprite's oval body reaches farther horizontally than vertically.
    if (food && Math.hypot((swimmer.x - food.x) / 38, (swimmer.y - food.y) / 24) < 1) {
      food.eaten = true;
      swimmer.loop = {
        x: swimmer.x, y: swimmer.y, elapsed: 0, radius: 22,
        vertical: swimmer.y > tank.clientHeight / 2 ? 1 : -1
      };
    }
  }

  function updateTank(now) {
    const dt = Math.min(.05, (now - (lastFrame ?? now)) / 1000);
    lastFrame = now;
    if (!reducedMotion.matches && swimmers.size) {
      const bounds = swimBounds();
      const next = deliveries[0];
      if (next && !next.arrival && next.image.complete) beginArrival(next);
      for (const pellet of pellets) {
        pellet.life -= dt;
        pellet.x = clamp(pellet.x + pellet.drift * dt, bounds.left, bounds.right);
        pellet.y = Math.min(pellet.y + dt * 40, bounds.bottom);
        place(pellet.element, pellet.x, pellet.y);
      }
      for (const swimmer of swimmers.values()) {
        if (swimmer.element.hidden) continue;
        if (swimmer.arrival) updateArrival(swimmer, dt, bounds);
        else if (swimmer.loop) updateLoop(swimmer, dt);
        else swim(swimmer, dt, bounds);
        place(swimmer.element, swimmer.x, swimmer.y);
      }
      for (let i = pellets.length - 1; i >= 0; i--) {
        if (!pellets[i].eaten && pellets[i].life > 0) continue;
        pellets[i].element.remove();
        pellets.splice(i, 1);
      }
    }
    requestAnimationFrame(updateTank);
  }

  feed.addEventListener('click', () => {
    if (reducedMotion.matches) {
      const fish = [...swimmers.values()];
      if (!fish.length) return;
      const swimmer = fish[Math.floor(Math.random() * fish.length)];
      swimmer.element.classList.add('is-fed');
      clearTimeout(swimmer.feedFeedback);
      swimmer.feedFeedback = setTimeout(() => swimmer.element.classList.remove('is-fed'), 800);
      return;
    }

    const bounds = swimBounds();
    const count = Math.min(10, Math.max(3, swimmers.size), MAX_PELLETS - pellets.length);
    for (let i = 0; i < count; i++) {
      const element = document.createElement('i');
      element.className = 'leaderboard-pellet';
      const x = mix(bounds.left, bounds.right, (i + Math.random()) / count);
      const y = 24 + Math.random() * 29;
      pellets.push({element, x, y, drift: Math.random() * 16 - 8, life: 10, eaten: false});
      place(element, x, y);
      effects.append(element);
    }
  });

  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) return;
    deliveries.length = 0;
    for (const fish of swimmers.values()) {
      if (fish.arrival) finishArrival(fish);
      fish.element.hidden = false;
      fish.loop = null;
      fish.image.style.transform = '';
    }
    for (const pellet of pellets.splice(0)) pellet.element.remove();
  });

  function syncFish(fish) {
    const ids = new Set(fish.map(entry => entry.id));
    for (const [id, swimmer] of swimmers) {
      if (ids.has(id)) continue;
      if (swimmer.arrival) finishArrival(swimmer);
      const queued = deliveries.indexOf(swimmer);
      if (queued !== -1) deliveries.splice(queued, 1);
      clearTimeout(swimmer.bestFeedback);
      swimmer.element.remove();
      swimmers.delete(id);
    }
    if (!swimmers.size) {
      for (const pellet of pellets.splice(0)) pellet.element.remove();
    }

    for (const [index, entry] of fish.entries()) {
      let swimmer = swimmers.get(entry.id);
      if (!swimmer) {
        swimmer = createSwimmer(entry);
        swimmers.set(entry.id, swimmer);
        if (!reducedMotion.matches) {
          swimmer.element.hidden = true;
          deliveries.push(swimmer);
        }
      } else if (entry.score > swimmer.score) {
        swimmer.element.classList.add('new-best');
        clearTimeout(swimmer.bestFeedback);
        swimmer.bestFeedback = setTimeout(() => swimmer.element.classList.remove('new-best'), 1600);
      }
      swimmer.score = entry.score;
      swimmer.tag.textContent = `#${index + 1} · ${entry.name} · ${entry.score.toLocaleString()} pts`;
      list.append(swimmer.element);
    }
    feed.disabled = fish.length === 0;
  }

  function setStatus(message) {
    if (status.textContent !== message) status.textContent = message;
  }

  async function poll() {
    try {
      const response = await fetch('/api/leaderboard', {
        cache: 'no-store',
        signal: AbortSignal.timeout(6000)
      });
      if (!response.ok) throw new Error('Could not load the leaderboard');
      const {fish} = await response.json();
      const snapshot = JSON.stringify(fish);
      if (snapshot !== lastSnapshot) {
        syncFish(fish);
        lastSnapshot = snapshot;
      }
      setStatus(fish.length
        ? `${fish.length} fish in the aquarium`
        : 'Finish a round to send the first fish here.');
    } catch {
      setStatus('The leaderboard is offline. Reconnecting…');
    } finally {
      setTimeout(poll, 2000);
    }
  }

  requestAnimationFrame(updateTank);
  poll();
})();
