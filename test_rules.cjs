const assert = require('node:assert/strict');
const {FORWARD_SPEED, COIN_INTERVAL, COIN_SPACING, MIN_ENEMY_SIZE, MAX_ENEMY_SIZE,
  enemyTraits, coinRowCount, score, difficulty} = require('./static/game-rules.js');
assert.equal(FORWARD_SPEED,5);
assert(COIN_INTERVAL<3.5);
assert(COIN_SPACING>=4);
assert.equal(coinRowCount(0),3);
assert.equal(coinRowCount(.5),4);
assert.equal(coinRowCount(.999),5);
assert.equal(MIN_ENEMY_SIZE,.5);
assert.equal(MAX_ENEMY_SIZE,1.3);
const small=enemyTraits(.5), big=enemyTraits(1.3);
assert(small.speedMultiplier>big.speedMultiplier);
assert(small.jellyAmplitude<big.jellyAmplitude);
assert.equal(enemyTraits(0).size,.5);
assert.equal(enemyTraits(2).size,1.3);
assert.equal(score(0.99,0),0);
assert.equal(score(1,0),100);
assert.equal(score(2.9,3),1100);
let last=difficulty(0);
for(let t=.25;t<=600;t+=.25){const d=difficulty(t);assert(d.interval<=last.interval);assert(d.maxSharks>=last.maxSharks);assert(d.maxSharks<=8);assert(d.sharkSpeed<=37);assert(d.jellyInterval<=last.jellyInterval);assert(d.jellySpeed>=last.jellySpeed);assert(d.maxJellyfish>=last.maxJellyfish);assert(d.jellySpeed<=31);assert(d.maxJellyfish<=4);last=d;}
assert.equal(difficulty(30).maxSharks,3);assert.equal(difficulty(60).maxSharks,4);
assert.equal(difficulty(90).maxSharks,5);assert.equal(difficulty(210).maxSharks,8);
// Simulate crossings with immortal fish: density must rise, not just arrivals.
let sharks=[],due=2, sums=[0,0,0],counts=[0,0,0];
for(let t=0;t<150;t+=.02){const d=difficulty(t);due-=.02;sharks=sharks.map(x=>x-(d.sharkSpeed+FORWARD_SPEED)*.02).filter(x=>x>-12);if(due<=0&&sharks.length<d.maxSharks){sharks.push(110);due=d.interval;}const bucket=t<30?0:t<60?1:2;sums[bucket]+=sharks.length;counts[bucket]++;}
const density=sums.map((v,i)=>v/counts[i]);assert(density[1]>density[0]);assert(density[2]>density[1]);
assert(density[2]<8);
console.log('PASS: fixed forward speed; monotonic, bounded difficulty; average sharks by stage:',density.map(v=>v.toFixed(2)).join(', '));
