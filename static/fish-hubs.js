/* Bluetooth assignments belong to fish IDs, so removing a queue slot cannot
 * silently give another child that slot's controller. Kept in this browser tab. */
function createFishHubs({onReading, onDisconnect, onConnect}) {
  const assignments = new Map();
  let players = [], connecting = null;
  const cards = new Set();
  const name = entry => entry.hub.device?.name || 'Unnamed SPIKE hub';
  const fishName = entry => entry.fish.name || `Fish ${entry.fish.player ?? (players.findIndex(p => p.id === entry.fish.id) + 1)}`;
  const ready = id => {
    const entry = assignments.get(id);
    return !!entry && entry.hub.connected && entry.present && performance.now() - entry.lastReading < 1200;
  };
  function update() {
    for (const card of cards) {
      if (!card.root.isConnected) { cards.delete(card); continue; }
      const entry = assignments.get(card.id); if (!entry) continue;
      const connected = entry.hub.connected;
      const text = `${fishName(entry)} · ` + (entry.error || (connecting === entry ? 'Connecting…' : connected
        ? `${name(entry)} connected · ${ready(card.id) ? 'Motor ready' : 'Waiting for port F motor…'}`
        : entry.hub.device ? `${name(entry)} disconnected` : 'No hub connected'));
      if (card.status.textContent !== text) card.status.textContent = text;
      card.connect.textContent = connected ? 'Hub connected' : 'Connect hub';
      card.connect.disabled = connected || !!connecting;
      card.disconnect.hidden = !entry.hub.device;
      card.disconnect.textContent = connected ? 'Disconnect hub' : 'Release hub';
      card.disconnect.disabled = !!connecting;
    }
  }
  function sync(next) {
    players = next;
    for (const [id, entry] of assignments) {
      if (!next.some(p => p.id === id)) {
        assignments.delete(id);
        entry.hub.disconnect();
      }
    }
    for (const fish of next) {
      if (assignments.has(fish.id)) { assignments.get(fish.id).fish = fish; continue; }
      const hub = new SpikeBLE.SpikeHub();
      const entry = {fish, hub, present:false, lastReading:0, sign:1, error:''};
      assignments.set(fish.id, entry);
      hub.on('disconnect', () => {
        entry.present = false; entry.lastReading = 0;
        onDisconnect(fish.id); update();
      });
      hub.onReading(/<F,(-?\d+),(\d+)>/, ([angle, present]) => {
        if (assignments.get(fish.id) !== entry) return;
        entry.present = present === 1; entry.lastReading = performance.now();
        onReading(fish.id, angle, present, entry.sign); update();
      });
    }
    update();
  }
  async function connect(id) {
    const entry = assignments.get(id);
    if (!entry || entry.hub.connected || connecting) return;
    connecting = entry; entry.error = ''; update();
    try {
      await entry.hub.connect({acceptDevice(device) {
        if (assignments.get(id) !== entry) throw new Error('This fish was removed. Connect a hub to a current fish.');
        const owner = [...assignments.values()].find(other => other !== entry && other.hub.device?.id === device.id);
        if (owner) throw new Error(`${device.name || 'This hub'} is already assigned to ${fishName(owner)}. Disconnect it there first.`);
      }});
      if (assignments.get(id) !== entry) { entry.hub.disconnect(); return; }
      onConnect(id);
    } catch (error) {
      entry.hub.disconnect();
      // Failed or cancelled attempts must not reserve a new device.
      entry.hub.device = null;
      entry.error = error.name === 'NotFoundError' ? 'No hub selected. Try Connect hub again.' : error.message;
    } finally { connecting = null; update(); }
  }
  function mount(root, id, {reverse = false} = {}) {
    const connectButton = document.createElement('button'); connectButton.type = 'button';
    connectButton.dataset.hubConnect = id; connectButton.onclick = () => connect(id);
    const disconnect = document.createElement('button'); disconnect.type = 'button'; disconnect.textContent = 'Disconnect hub';
    disconnect.onclick = () => {
      const entry = assignments.get(id);
      entry.hub.disconnect(); entry.hub.device = null; entry.error = ''; update();
    };
    const status = document.createElement('span'); status.className = 'fish-hub-status'; status.setAttribute('role', 'status');
    root.append(connectButton, disconnect, status);
    cards.add({root, id, connect:connectButton, disconnect, status});
    if (reverse) {
      const label = document.createElement('label');
      const input = document.createElement('input'); input.type = 'checkbox'; input.checked = assignments.get(id).sign === -1;
      input.onchange = () => { assignments.get(id).sign = input.checked ? -1 : 1; };
      label.append(input, document.createTextNode(' Reverse direction')); root.append(label);
    }
    update();
  }
  return {sync, mount, update, ready, connectedCount: () => [...assignments.values()].filter(e => e.hub.connected).length};
}
