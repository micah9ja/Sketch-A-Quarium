/* Original 40-second instrumental: "Coral Cruise".
   Run node tools/compose-music.cjs to rebuild the local PCM WAV. No packages.
   C major / A minor / F major / G major, 96 BPM, marimba, bells, bass and brushes.
   Notes and echoes wrap into the next cycle for a continuous musical loop. */
const fs = require('fs');
const RATE = 22050, BEAT = 60 / 96, BARS = 16;
const LENGTH = Math.round(BARS * 4 * BEAT * RATE);
const left = new Float64Array(LENGTH), right = new Float64Array(LENGTH);
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
function note(start, beats, midi, gain, voice, pan=0) {
  const n = Math.floor(beats * BEAT * RATE), offset = Math.round(start * BEAT * RATE), freq = hz(midi);
  for(let j=0; j<n; j++) {
    const t=j/RATE, x=j/n, attack=Math.min(1,t/.012);
    let wave, envelope;
    if(voice==='pad') {wave=Math.sin(2*Math.PI*freq*t)+.22*Math.sin(4*Math.PI*freq*t);envelope=Math.sin(Math.PI*x)**2*.4;}
    else if(voice==='bass') {wave=Math.sin(2*Math.PI*freq*t)+.16*Math.sin(4*Math.PI*freq*t);envelope=attack*(1-x)**2;}
    else {wave=Math.sin(2*Math.PI*freq*t)+.28*Math.sin(2*Math.PI*freq*2*t)*Math.exp(-t*8)+.12*Math.sin(2*Math.PI*freq*3*t)*Math.exp(-t*12);envelope=attack*Math.exp(-t*(voice==='bell'?3:7))*(1-x);}
    const sample=wave*envelope*gain;
    const index=(offset+j)%LENGTH;
    left[index]+=sample*(1-pan*.5); right[index]+=sample*(1+pan*.5);
    if(voice==='bell'||voice==='marimba') {const echo=(index+Math.round(BEAT*.75*RATE))%LENGTH;left[echo]+=sample*.13*(1+pan);right[echo]+=sample*.13*(1-pan);}
  }
}
const chords=[[48,52,55],[45,48,52],[41,45,48],[43,47,50]];
const melodies=[
 [72,76,79,76,74,72,67,69], [72,76,81,79,76,72,71,69],
 [69,72,77,76,72,69,67,65], [67,71,74,79,77,74,71,67],
 [76,79,84,79,76,74,72,76], [76,81,84,83,81,79,76,72],
 [77,81,84,81,79,77,76,72], [74,79,83,81,79,74,71,72]
];
let random=773;
function brush(start,gain){const n=Math.floor(.09*RATE),offset=Math.round(start*BEAT*RATE);let last=0;for(let j=0;j<n;j++){random=(1664525*random+1013904223)>>>0;const noise=random/2147483648-1;const v=(noise-last)*Math.exp(-j/(RATE*.018))*gain;last=noise;left[(offset+j)%LENGTH]+=v;right[(offset+j)%LENGTH]+=v;}}
for(let bar=0;bar<BARS;bar++){
 const chord=chords[bar%4], start=bar*4, melody=melodies[bar%8];
 chord.forEach((n,i)=>note(start,4,n+12,.055,'pad',(i-1)*.5));
 note(start,1.5,chord[0]-12,.16,'bass');note(start+2,1.5,chord[0]-5,.12,'bass');
 for(let i=0;i<8;i++){
  if(i!==7||bar%2===0)note(start+i*.5,.85,melody[i],.105,'marimba',i%2?.25:-.25);
  brush(start+i*.5,i%2?.014:.008);
 }
 if(bar%2===0)note(start+3,1.4,melody[6]+12,.045,'bell',.5);
}
let peak=0;for(let i=0;i<LENGTH;i++)peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
const pcm=Buffer.alloc(44+LENGTH*4);pcm.write('RIFF');pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(2,22);pcm.writeUInt32LE(RATE,24);pcm.writeUInt32LE(RATE*4,28);pcm.writeUInt16LE(4,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(LENGTH*4,40);
for(let i=0;i<LENGTH;i++){pcm.writeInt16LE(Math.round(left[i]/peak*24500),44+i*4);pcm.writeInt16LE(Math.round(right[i]/peak*24500),46+i*4);}
fs.writeFileSync('static/ocean-adventure.wav',pcm);
console.log('Coral Cruise: '+LENGTH/RATE+'s stereo, peak normalized to -2.5 dB, '+pcm.length+' bytes');
