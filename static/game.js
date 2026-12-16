/* World coordinates use a fixed-size ocean; window resizing never changes gameplay. */
(() => {
  const $ = id => document.getElementById(id);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const FISH_START_X = 13;
  const keys = new Set(), pairs = [['w','s'],['r','f'],['i','k'],['ArrowUp','ArrowDown']];
  let roster = null, fish = [], sharks = [], jellyfish = [], coins = [], phase = 'ready', elapsed = 0, spawnIn = 2, jellyIn = 7, coinIn = 2;
  let lastFrame = 0;
  const angles = [null,null,null,null], lastReading = [0,0,0,0];
  let cameraX = 0, musicEnabled = true;
  const music = $('ocean-music'); music.volume = .22;
  const heaven = createFishHeaven($('heaven-lanes'));
  let pendingScores = null;

  async function saveLeaderboard() {
    if (!pendingScores) return true;
    const round = pendingScores;
    // Reuse the request when someone clicks a round action while scores are saving.
    round.request ??= api(`/api/game/${round.id}/results`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({scores: round.scores}),
      keepalive: true,
      signal: AbortSignal.timeout(6000)
    }).then(() => {
      if (pendingScores === round) {
        pendingScores = null;
        $('leaderboard-save-status').hidden = true;
      }
      return true;
    }).catch(() => {
      round.request = null;
      if (pendingScores === round) {
        const status = $('leaderboard-save-status');
        status.textContent = 'Scores could not be saved. Reconnecting to the leaderboard…';
        status.hidden = false;
      }
      return false;
    });
    return round.request;
  }
  function syncMusic(rewind = false) {
    if (rewind) music.currentTime = 0;
    if (phase === 'playing' && musicEnabled) {
      music.play().catch(error => {
        if (error.name !== 'AbortError') {
          $('music-btn').textContent = 'Retry music ♪';
          $('music-btn').title = 'Audio could not start. Click to retry.';
        }
      });
    } else music.pause();
  }
  $('music-btn').onclick = () => {
    if ($('music-btn').textContent.startsWith('Retry')) musicEnabled = true;
    else musicEnabled = !musicEnabled;
    $('music-btn').textContent = musicEnabled ? 'Music on ♪' : 'Music off';
    $('music-btn').setAttribute('aria-pressed', String(musicEnabled)); $('music-btn').title = ''; syncMusic();
  };
  const bubbles = Array.from({length: 24}, (_, i) => {
    const el = document.createElement('i'); el.className = 'ocean-bubble';
    const size = 7 + (i * 11 % 23); el.style.width = size + 'px'; el.style.height = size + 'px';
    $('ocean-bubbles').append(el); return {el, x: (i * 37) % 100, y: (i * 29) % 110, speed: 2 + i % 4};
  });
  function drawScenery() {
    // ABAB mirrored tiles meet exactly at their edges, without a scrolling seam.
    $('reef-strip').style.transform = 'translateX(' + (-(elapsed * OceanRules.FORWARD_SPEED * .6) % 200) / 4 + '%)';
    $('light-rays').style.transform = 'translateX(' + Math.sin(elapsed * .12) * 4 + '%)';
    bubbles.forEach(b => {
      b.el.style.left = ((b.x - elapsed * 1.7) % 110 + 110) % 110 - 5 + '%';
      b.el.style.top = ((b.y - elapsed * b.speed) % 115 + 115) % 115 - 8 + '%';
    });
    $('sea').classList.toggle('is-playing', phase === 'playing');
  }
  const motorMode = () => $('control-mode').value === 'motor';
  const hubReady = i => hubControls.ready(roster?.players[i]?.id);
  const hardwareReady = () => !!roster && roster.players.every((_,i) => hubReady(i));
  function showOverlay(title, copy, action) {
    syncMusic(); drawScenery();
    $('game-overlay').hidden = false;
    $('overlay-title').textContent = title; $('overlay-copy').textContent = copy;
    $('play-btn').hidden = !['ready','paused'].includes(action);
    $('play-btn').textContent = action === 'paused' ? 'Keep swimming →' : 'Let’s swim →';
    $('heaven-btn').hidden = action !== 'over';
    $('again-btn').hidden = action !== 'heaven'; $('group-btn').hidden = action !== 'heaven';
    $('camera-btn').hidden = action !== 'heaven';
    $('leaderboard-link').hidden = action !== 'heaven';
    $('final-scores').hidden = action !== 'over';
    $('pause-btn').disabled = action !== 'paused';
  }
  function reset() {
    heaven.clear();
    $('overlay-kicker').textContent='LET’S MAKE A SPLASH';
    elapsed = 0; cameraX = 0; spawnIn = 2; jellyIn = 7; coinIn = 2;
    sharks = []; jellyfish = []; coins = [];
    $('sharks').replaceChildren(); $('jellyfish').replaceChildren(); $('coins').replaceChildren();
    $('swimmers').replaceChildren(); $('sea').classList.remove('heaven');
    fish = roster.players.map((p,i) => {
      const el = document.createElement('div'); el.className = 'swimmer';
      const name = p.name || 'Fish '+(i+1);
      const label = document.createElement('span'); label.textContent = `${i+1} · ${name} · 0`;
      const img = document.createElement('img'); img.src = p.image; img.alt = p.name || `Player ${i+1}'s fish`;
      el.append(label,img); $('swimmers').append(el);
      const y = 47 + (i - (roster.players.length - 1) / 2) * 16;
      return {el, label, name, x: FISH_START_X, y, alive:true, secondsAlive:0, coins:0, score:0};
    });
    phase = 'ready'; syncMusic(true); keys.clear(); draw();
    showOverlay('Your ocean adventure awaits!', 'Your fish swim forward automatically. Swim up and down to dodge sharks and jellyfish and collect coins!', 'ready');
  }
  function draw() {
    drawScenery();
    fish.forEach(f => { f.el.style.left=(f.x-cameraX)+'%'; f.el.style.top=f.y+'%'; f.el.hidden=!f.alive; });
    sharks.forEach(s => { s.el.style.left=(s.x-cameraX)+'%'; s.el.style.top=s.y+'%'; });
    jellyfish.forEach(j => { j.el.style.left=(j.x-cameraX)+'%'; j.el.style.top=j.y+'%'; });
    coins.forEach(c => { c.el.style.left=(c.x-cameraX)+'%'; c.el.style.top=c.y+'%'; });
    fish.forEach((f,i) => { f.label.textContent=`${i+1} · ${f.name} · ${f.score.toLocaleString()}`; });
    $('scoreboard').replaceChildren(...fish.map((f,i)=>{
      const row=document.createElement('span'); row.textContent=`${i+1} · ${f.name}: ${f.score.toLocaleString()}`;
      row.className=f.alive?'':'caught'; return row;
    }));
    $('survivors').textContent = `${fish.filter(f=>f.alive).length} / ${fish.length} fish swimming`;
    $('distance').textContent = `${Math.floor(elapsed*OceanRules.FORWARD_SPEED)} meters`;
    $('level').textContent = elapsed < 30 ? 'Gentle waters' : elapsed < 60 ? 'More fins ahead!' : 'Shark rush!';
  }
  function pause(reason='Take a breath. Your fish will wait for you.') {
    if(phase !== 'playing') return;
    phase='paused'; keys.clear(); showOverlay('A little ocean break',reason,'paused');
  }
  function spawn() {
    const alive=fish.filter(f=>f.alive);
    const target=alive[Math.floor(Math.random()*alive.length)];
    const traits=OceanRules.enemyTraits(OceanRules.MIN_ENEMY_SIZE+
      Math.random()*(OceanRules.MAX_ENEMY_SIZE-OceanRules.MIN_ENEMY_SIZE));
    const el=document.createElement('img'); el.src='/static/shark-glossy.png'; el.alt='Approaching shark'; el.className='shark';
    el.style.width=144*traits.size+'px'; el.style.height=90*traits.size+'px';
    $('sharks').append(el);
    sharks.push({el,x:cameraX+110,y:clamp(target.y+(Math.random()-.5)*24,20,78),traits});
  }
  function spawnJelly() {
    const alive=fish.filter(f=>f.alive); if(!alive.length)return;
    const target=alive[Math.floor(Math.random()*alive.length)];
    const traits=OceanRules.enemyTraits(OceanRules.MIN_ENEMY_SIZE+
      Math.random()*(OceanRules.MAX_ENEMY_SIZE-OceanRules.MIN_ENEMY_SIZE));
    const el=document.createElement('img'); el.src='/static/jellyfish.png'; el.alt='Approaching jellyfish'; el.className='jellyfish';
    el.style.width=82*traits.size+'px'; el.style.height=92*traits.size+'px';
    $('jellyfish').append(el);
    const baseY=clamp(target.y+(Math.random()-.5)*8,27,71);
    jellyfish.push({el,x:cameraX+108,y:baseY,baseY,age:0,phase:Math.random()*Math.PI*2,traits});
  }
  function spawnCoins() {
    const alive=fish.filter(f=>f.alive); if(!alive.length)return;
    const target=alive[Math.floor(Math.random()*alive.length)];
    const y=clamp(target.y+(Math.random()-.5)*12,20,78);
    const count=OceanRules.coinRowCount(Math.random());
    for(let i=0;i<count;i++) {
      const el=document.createElement('img'); el.src='/static/coin.png'; el.alt='Collectible coin'; el.className='coin';
      $('coins').append(el);
      coins.push({el,x:cameraX+96+i*OceanRules.COIN_SPACING,y});
    }
  }
  function showFinalScores() {
    $('final-scores').replaceChildren(...fish.map((f,i)=>{
      const row=document.createElement('span');
      row.textContent=`${i+1} · ${f.name}: ${f.score.toLocaleString()} points (${f.coins} coins)`;
      return row;
    }));
  }
  function frame(now) {
    const dt=Math.min((now-lastFrame)/1000 || 0,.05); lastFrame=now;
    hubControls.update();
    if(roster) {
      const count = roster.players.length;
      const status = motorMode()
        ? `${hubControls.connectedCount()}/${count} hubs connected · ${roster.players.filter((_, i) => hubReady(i)).length}/${count} motors ready`
        : 'Keyboard ready';
      if ($('hub-status').textContent !== status) $('hub-status').textContent = status;
    }
    if(phase==='playing') {
      if(motorMode() && !hardwareReady()) pause('Motor readings stopped. Check the hub and motors, then press Keep swimming.');
      else {
        elapsed+=dt; spawnIn-=dt; jellyIn-=dt; coinIn-=dt;
        const settings = OceanRules.difficulty(elapsed);
        // Motors and keys change only y. Every live fish advances at 5 world units/s.
        fish.forEach(f => {
          f.previousX = f.x;
          if (f.alive) {
            f.x += OceanRules.FORWARD_SPEED * dt;
            f.secondsAlive+=dt;
            f.score=OceanRules.score(f.secondsAlive,f.coins);
          }
        });
        // Let the team glide into the scene, then follow it through an endless reef.
        cameraX = Math.max(0, elapsed * OceanRules.FORWARD_SPEED - 10);
        if(!motorMode()) fish.forEach((f,i)=>{ if(f.alive) f.y=clamp(f.y+((keys.has(pairs[i][1])?1:0)-(keys.has(pairs[i][0])?1:0))*35*dt,20,78); });
        if(spawnIn<=0 && sharks.length < settings.maxSharks) { spawn(); spawnIn=settings.interval; }
        if(jellyIn<=0 && jellyfish.length < settings.maxJellyfish) { spawnJelly(); jellyIn=settings.jellyInterval; }
        if(coinIn<=0) { spawnCoins(); coinIn=OceanRules.COIN_INTERVAL; }
        // Every shark accelerates gradually, capped to keep the round playable.
        sharks.forEach(s=>{
          const oldX=s.x; s.x-=settings.sharkSpeed*s.traits.speedMultiplier*dt;
          const radiusX=4*s.traits.size, radiusY=5*s.traits.size;
          fish.forEach(f=>{ if(f.alive && s.x-radiusX<f.x+3 && oldX+radiusX>f.previousX-3 && Math.abs(s.y-f.y)<radiusY) {f.alive=false; f.el.hidden=true;} });
        });
        sharks=sharks.filter(s=>{if(s.x-cameraX < -12){s.el.remove();return false;}return true;});
        jellyfish.forEach(j=>{
          const oldX=j.x, oldY=j.y;
          j.age+=dt; j.x-=settings.jellySpeed*j.traits.speedMultiplier*dt;
          j.y=j.baseY+j.traits.jellyAmplitude*Math.sin(j.age*OceanRules.JELLY_FREQUENCY+j.phase);
          const radiusX=3*j.traits.size, radiusY=7*j.traits.size;
          fish.forEach(f=>{
            if(f.alive && j.x-radiusX<f.x+3 && oldX+radiusX>f.previousX-3 &&
              Math.min(Math.abs(j.y-f.y),Math.abs(oldY-f.y))<radiusY) {f.alive=false;f.el.hidden=true;}
          });
        });
        jellyfish=jellyfish.filter(j=>{if(j.x-cameraX < -9){j.el.remove();return false;}return true;});
        coins.forEach(c=>{
          const oldX=c.x; c.x-=OceanRules.COIN_SPEED*dt;
          fish.forEach(f=>{
            if(!c.collected && f.alive && c.x-2<f.x+3 && oldX+2>f.previousX-3 && Math.abs(c.y-f.y)<5){
              c.collected=true; f.coins++; f.score=OceanRules.score(f.secondsAlive,f.coins); c.el.remove();
            }
          });
        });
        coins=coins.filter(c=>{if(c.collected)return false;if(c.x-cameraX < -5){c.el.remove();return false;}return true;});
        if(fish.every(f=>!f.alive)) {
          phase='over'; showFinalScores(); showOverlay('Game over',`You explored ${Math.floor(elapsed*OceanRules.FORWARD_SPEED)} meters. Let’s go to Fish Heaven!`, 'over');
          pendingScores = {id: roster.id, scores: fish.map(f => f.score)};
          void saveLeaderboard();
          $('heaven-btn').focus();
        }
        draw();
      }
    }
    requestAnimationFrame(frame);
  }
  $('play-btn').onclick=()=>{
    if(motorMode() && !hardwareReady()) { $('overlay-copy').textContent='Connect a hub for each player and run hub_controls.py with a motor in port F on each, or choose Keyboard practice.'; return; }
    phase='playing'; keys.clear(); $('game-overlay').hidden=true; $('pause-btn').disabled=false; syncMusic(); drawScenery();
  };
  $('pause-btn').onclick=()=>pause();
  $('heaven-btn').onclick=()=>{
    if(phase !== 'over') return;
    phase='heaven'; $('sea').classList.add('heaven');
    const message = heaven.show(fish.map((f, i) => ({
      name: f.name, score: f.score, image: roster.players[i].image
    })));
    showOverlay('Welcome to Fish Heaven', message, 'heaven');
    $('again-btn').focus();
  };
  $('again-btn').onclick=async()=>{
    if(await saveLeaderboard() && phase === 'heaven') reset();
  };
  $('group-btn').onclick=async()=>{
    if(await saveLeaderboard() && phase === 'heaven') await changeQueue('/api/game/new-round', 'POST');
  };
  $('camera-btn').onclick=async()=>{
    $('camera-btn').disabled=true;
    try {
      if(!await saveLeaderboard() || phase !== 'heaven') return;
      await api('/api/game/new-round', {method:'POST'});
      music.pause(); music.currentTime=0;
      heaven.clear();
      roster=null; fish=[]; sharks=[]; jellyfish=[]; coins=[]; phase='ready';
      $('adventure').hidden=true; document.querySelector('main').hidden=false; document.querySelector('header').hidden=false;
      await refreshQueue();
      statusText.textContent='Ready for a new fish! Hold a drawing up to the camera.';
    } catch (err) {
      $('overlay-copy').textContent=err.message;
    } finally { $('camera-btn').disabled=false; }
  };
  $('control-mode').onchange=()=>{pause('Controls changed. Get ready, then keep swimming.'); angles.fill(null);};
  const hubControls = createFishHubs({
    onConnect(id) {
      const i = roster?.players.findIndex(p => p.id === id) ?? -1;
      if (i >= 0) angles[i] = null;
      $('control-mode').value = 'motor';
      pause('Hub connected. Check the remaining hubs before continuing.');
    },
    onDisconnect(id) {
      const i = roster?.players.findIndex(p => p.id === id) ?? -1;
      if (i < 0) return;
      angles[i] = null; lastReading[i] = 0;
      pause('Player ' + (i+1) + ' hub disconnected. Reconnect it, or select Keyboard practice.');
    },
    onReading(id, next, present, sign) {
      const i = roster?.players.findIndex(p => p.id === id) ?? -1;
      if (i < 0) return;
      const now = performance.now();
      // First reading after activation/reconnection establishes a baseline.
      if(angles[i]!==null && now-lastReading[i]<1200 && present===1 && phase==='playing' && motorMode()) {
        const delta=next-angles[i], f=fish[i];
        if(f?.alive && Math.abs(delta)<180) f.y=clamp(f.y-delta*sign*.12,20,78);
      }
      angles[i]=next; lastReading[i]=now;
    }
  });
  window.addEventListener('keydown',e=>{
    if(phase!=='playing' || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const key=e.key.length===1?e.key.toLowerCase():e.key;
    if(pairs.flat().includes(key)){e.preventDefault();keys.add(key);}
    if(e.key==='Escape')pause();
  });
  window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));
  window.addEventListener('blur',()=>{keys.clear();pause();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.aquarium={syncQueue(players) {
    hubControls.sync(players);
    if (!players.length) $('control-mode').value = 'keyboard';
  }, mountHub: (root, id) => hubControls.mount(root, id), sync(game){
    if(game?.id===roster?.id){
      if(pendingScores) void saveLeaderboard();
      return;
    }
    pendingScores = null;
    $('leaderboard-save-status').hidden = true;
    roster=game; $('adventure').hidden=!game;
    document.querySelector('main').hidden=!!game; document.querySelector('header').hidden=!!game;
    if(!game){phase='ready'; heaven.clear(); syncMusic(true); fish=[]; sharks=[]; jellyfish=[]; coins=[]; drawScenery(); return;}
    angles.fill(null); lastReading.fill(0);
    $('player-controls').replaceChildren();
    game.players.forEach((p,i)=>{
      const card=document.createElement('div'); card.className='motor-card';
      const name=document.createElement('strong'); name.textContent=(i+1)+' · '+(p.name || 'Fish '+(i+1))+' · Port F';
      card.append(name); $('player-controls').append(card);
      hubControls.mount(card, p.id, {reverse:true});
    }); reset();
  }};
  requestAnimationFrame(frame);
})();
