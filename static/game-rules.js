/* Shared world units: one unit is 1% of the ocean viewport width. */
const OceanRules = (() => {
  const FORWARD_SPEED = 5; // Fixed for every fish, regardless of motor/key input.
  const COIN_SPEED = 12, COIN_INTERVAL = 2.5, COIN_SPACING = 6;
  const JELLY_AMPLITUDE = 9, JELLY_FREQUENCY = 3.2;
  const MIN_ENEMY_SIZE = .5, MAX_ENEMY_SIZE = 1.3;
  const score = (secondsAlive, coins) => Math.floor(secondsAlive) * 100 + coins * 300;
  const coinRowCount = random => 3 + Math.floor(random * 3);
  function enemyTraits(size) {
    const scale = Math.max(MIN_ENEMY_SIZE, Math.min(MAX_ENEMY_SIZE, size));
    return {size:scale, speedMultiplier:1.6-.6*scale, jellyAmplitude:JELLY_AMPLITUDE*scale};
  }
  function difficulty(seconds) {
    const t = Math.max(0, seconds);
    // Build the shark population gradually: 2 initially, 3 at 45s, 5 at 90s,
    // 7 at 150s, and no more than 8 after 210s.
    const targetCount = 2 + Math.min(t,45)/45 + Math.min(Math.max(t-45,0),45)/22.5
      + Math.min(Math.max(t-90,0),60)/30 + Math.min(Math.max(t-150,0),60)/60;
    const sharkSpeed = Math.min(37, 4 + t * .24);
    // Account for faster crossings so increasing speed cannot reduce shark density.
    const interval = 122 / ((sharkSpeed + FORWARD_SPEED) * targetCount);
    const jellySpeed = Math.min(31, 9 + t * .14);
    const jellyInterval = Math.max(2.8, 12 - t * .06);
    const maxJellyfish = Math.min(4, 1 + Math.floor(t / 35));
    return {sharkSpeed, interval, maxSharks: Math.round(targetCount), jellySpeed, jellyInterval, maxJellyfish};
  }
  return {FORWARD_SPEED, COIN_SPEED, COIN_INTERVAL, COIN_SPACING, JELLY_AMPLITUDE, JELLY_FREQUENCY,
    MIN_ENEMY_SIZE, MAX_ENEMY_SIZE, enemyTraits, coinRowCount, score, difficulty};
})();
if (typeof module !== 'undefined') module.exports = OceanRules;
