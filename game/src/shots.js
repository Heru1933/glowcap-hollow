// Glowcap Hollow — deterministic screenshot staging.
//
// stageShot(name, seed) plays a fresh world with a simple autopilot for a
// fixed number of 1/60 s steps, so the same name + seed always produces the
// same frame. No randomness enters after the world is created: the autopilot
// only steers toward the nearest node or wraith and presses the same keys a
// player would.

import { CFG, RECIPES } from './config.js';
import { createWorld, updateWorld, nearestNode, nearestCampfire, startGame } from './world.js';

const DT = 1 / 60;

function fakeInput() {
  return {
    down: new Set(),
    pressed: new Set(),
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
  };
}

function steer(input, w, tx, ty) {
  const dx = tx - w.player.x;
  const dy = ty - w.player.y;
  input.down.clear();
  if (dx < -10) input.down.add('KeyA');
  if (dx > 10) input.down.add('KeyD');
  if (dy < -10) input.down.add('KeyW');
  if (dy > 10) input.down.add('KeyS');
}

function step(w, input) {
  updateWorld(w, input, DT);
  input.pressed.clear();
  input.mouse.clicked = false;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function gatherKind(w, input, kind, want) {
  const have = { tree: 'wood', rock: 'stone', glowcap: 'glowcap', shrub: 'fiber' }[kind];
  if (w.inv[have] >= want) return true;
  const found = nearestNode(w, kind);
  if (!found) return true;
  if (found.dist <= CFG.gatherRange - 6) {
    input.down.clear();
    if (w.player.gatherTimer <= 0) input.pressed.add('KeyE');
  } else {
    steer(input, w, found.node.x, found.node.y);
  }
  return false;
}

function craft(w, input, recipeId) {
  const idx = RECIPES.findIndex((r) => r.id === recipeId);
  if (idx === -1) return false;
  input.pressed.add('Digit' + (idx + 1));
  input.pressed.add('KeyQ');
  return true;
}

function hasCampfire(w) {
  return w.buildings.some((b) => b.kind === 'campfire');
}

function runSteps(w, input, seconds, drive) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    if (drive) drive(w, input);
    step(w, input);
    if (w.mode === 'over') break;
  }
}

// Daytime autopilot: gather the materials a campfire needs, in order.
function gatherPhase(w, input) {
  if (w.inv.wood < 6) return gatherKind(w, input, 'tree', 6);
  if (w.inv.stone < 3) return gatherKind(w, input, 'rock', 3);
  if (w.inv.glowcap < 2) return gatherKind(w, input, 'glowcap', 2);
  if (w.inv.fiber < 2) return gatherKind(w, input, 'shrub', 2);
  return true;
}

export function stageShot(name, seed) {
  const w = createWorld(seed);
  const input = fakeInput();
  startGame(w);

  if (name === 'start') {
    // Dawn of day 1: let the forest settle for three seconds, then show the
    // title screen over it.
    runSteps(w, input, 3, null);
    w.mode = 'title';
    return w;
  }

  if (name === 'gather') {
    // Midday: gather wood, stone and glowcaps until the satchel is full,
    // then walk to another tree and start gathering it for the frame.
    runSteps(w, input, 45, (ww, ii) => { gatherPhase(ww, ii); });
    const found = nearestNode(w, 'tree');
    if (found) {
      runSteps(w, input, 2, (ww, ii) => {
        const now = nearestNode(ww, 'tree');
        if (!now) return;
        if (now.dist <= CFG.gatherRange - 6) {
          ii.down.clear();
          if (ww.player.gatherTimer <= 0) ii.pressed.add('KeyE');
        } else {
          steer(ii, ww, now.node.x, now.node.y);
        }
      });
      // Stop partway through the gather channel so the progress ring shows.
      w.player.gatherTimer = Math.max(w.player.gatherTimer, 0.22);
    }
    return w;
  }

  if (name === 'build') {
    // Gather through the day, build a campfire and a palisade before dusk,
    // then open the crafting menu on the torch recipe as the light fades.
    runSteps(w, input, 78, (ww, ii) => { gatherPhase(ww, ii); });
    runSteps(w, input, 4, (ww, ii) => {
      if (!hasCampfire(ww)) craft(ww, ii, 'campfire');
      else if (ww.inv.wood >= 4) craft(ww, ii, 'palisade');
      else gatherKind(ww, ii, 'tree', 4);
    });
    runSteps(w, input, 4, (ww, ii) => {
      if (!hasCampfire(ww)) craft(ww, ii, 'campfire');
      else if (!ww.buildings.some((b) => b.kind === 'palisade') && ww.inv.wood >= 4) craft(ww, ii, 'palisade');
      else gatherKind(ww, ii, 'tree', 4);
    });
    // Wait for dusk, then open the menu on the torch recipe.
    while (w.phase !== 'dusk' && w.mode === 'play') step(w, input);
    runSteps(w, input, 4, null);
    input.pressed.add('Digit2');
    step(w, input);
    w.menuOpen = true;
    w.selected = 1;
    return w;
  }

  if (name === 'night') {
    // Same build as the dusk shot, plus a torch, then hold by the campfire
    // through the first twenty seconds of night while wraiths close in.
    runSteps(w, input, 78, (ww, ii) => { gatherPhase(ww, ii); });
    runSteps(w, input, 8, (ww, ii) => {
      if (!hasCampfire(ww)) craft(ww, ii, 'campfire');
      else if (!ww.player.hasTorch && ww.inv.wood >= 2 && ww.inv.fiber >= 1) craft(ww, ii, 'torch');
      else if (!ww.buildings.some((b) => b.kind === 'palisade') && ww.inv.wood >= 4) craft(ww, ii, 'palisade');
      else gatherKind(ww, ii, 'tree', 4);
    });
    while (w.phase !== 'night' && w.mode === 'play') step(w, input);
    // Eight seconds into the night: wraiths are still closing in from the
    // dark (later they reach the fire and burn), so the threat stays visible.
    // The player holds a spot just outside the campfire glow, unlit enough
    // to read, and does not attack — the wraiths must be on screen.
    runSteps(w, input, 8, (ww, ii) => {
      const fire = nearestCampfire(ww);
      if (fire) {
        const holdX = fire.fire.x - 110;
        const holdY = fire.fire.y + 30;
        if (dist(ww.player.x, ww.player.y, holdX, holdY) > 24) {
          steer(ii, ww, holdX, holdY);
        } else {
          ii.down.clear();
          ww.player.facing = Math.atan2(ww.player.y - fire.fire.y, ww.player.x - fire.fire.x);
        }
      }
    });
    return w;
  }

  // Unknown shot name: return the fresh dawn world.
  return w;
}
