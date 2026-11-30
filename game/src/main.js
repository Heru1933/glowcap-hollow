// Glowcap Hollow — entry point and game loop.
//
// Opens the canvas, runs the world on a fixed 1/60 s step, and draws every
// frame. With ?shot=<name>&seed=<n> in the URL it instead stages that
// screenshot deterministically (see shots.js) and draws exactly one frame —
// that is how the four screenshots in shots.json are produced.

import { CFG } from './config.js';
import { createWorld, updateWorld, startGame } from './world.js';
import { render } from './render.js';
import { createInput, attachInput, clearPressed } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CFG.worldW;
canvas.height = CFG.worldH;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const input = createInput();
attachInput(input, canvas);

// Tiny WebAudio blips, no audio files. The context starts on the first key
// press (browsers require a gesture); silence before that is fine.
let audio = null;
function blip(freq, dur) {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') void audio.resume();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + dur);
  } catch {
    // Audio is decoration; a failure here must never break the game.
  }
}

if (shotName) {
  // Screenshot mode: stage once, draw once, stop.
  const world = stageShot(shotName, seed);
  render(ctx, world);
  document.title = 'Glowcap Hollow — shot ' + shotName;
} else {
  const world = createWorld(seed);
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;
  let lastKills = 0;
  let lastWood = 0;

  function frame(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += elapsed;
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      if (world.mode === 'title' && input.pressed.has('Enter')) {
        startGame(world);
        blip(520, 0.15);
      } else if (world.mode === 'over' && input.pressed.has('KeyR')) {
        const fresh = createWorld(seed);
        Object.keys(world).forEach((k) => delete world[k]);
        Object.assign(world, fresh);
      }
      updateWorld(world, input, STEP);
      clearPressed(input);
      acc -= STEP;
      steps++;
    }
    if (world.kills !== lastKills) {
      lastKills = world.kills;
      blip(220, 0.12);
    }
    if (world.inv.wood !== lastWood) {
      lastWood = world.inv.wood;
      blip(660, 0.08);
    }
    render(ctx, world);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
