// Glowcap Hollow — world state and simulation rules.
//
// One fixed step (1/60 s) advances everything: the day/dusk/night clock,
// gathering, crafting, wraith hunting, hunger and health. The renderer only
// reads this state; it never mutates it. A fresh world from createWorld(seed)
// is fully deterministic: same seed, same forest, same spawns.

import { CFG, RECIPES } from './config.js';
import { makeRng } from './random.js';

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function createWorld(seed) {
  const rng = makeRng(seed);
  const w = {
    seed,
    rng,
    day: 1,
    phase: 'day',
    phaseT: 0,
    time: 0,
    light: 1,
    player: {
      x: CFG.worldW / 2,
      y: CFG.worldH / 2,
      hp: CFG.playerHp,
      hunger: CFG.hungerMax,
      facing: -Math.PI / 2,
      spear: 1,
      hasTorch: false,
      attackTimer: 0,
      invuln: 0,
      gatherTimer: 0,
      gatherTarget: null,
    },
    inv: { wood: 0, stone: 0, glowcap: 0, fiber: 0, cooked: 0 },
    nodes: [],
    buildings: [],
    wraiths: [],
    fireflies: [],
    particles: [],
    kills: 0,
    score: 0,
    selected: 0,
    menuOpen: false,
    mode: 'title',
    message: 'Gather by day. Build at dusk. Survive the night.',
    messageT: 6,
    nightSpawned: false,
    bossSpawned: false,
  };
  scatterNodes(w);
  for (let i = 0; i < CFG.fireflyCount; i++) {
    w.fireflies.push({
      x: rng.range(40, CFG.worldW - 40),
      y: rng.range(40, CFG.worldH - 40),
      phase: rng.range(0, Math.PI * 2),
      speed: rng.range(0.4, 1.1),
    });
  }
  return w;
}

function scatterNodes(w) {
  const rng = w.rng;
  const kinds = [
    ['tree', CFG.treeCount],
    ['rock', CFG.rockCount],
    ['glowcap', CFG.glowcapCount],
    ['shrub', CFG.shrubCount],
  ];
  for (const [kind, count] of kinds) {
    for (let i = 0; i < count; i++) {
      let x = 0;
      let y = 0;
      let tries = 0;
      do {
        x = rng.range(60, CFG.worldW - 60);
        y = rng.range(60, CFG.worldH - 60);
        tries++;
      } while (dist(x, y, CFG.worldW / 2, CFG.worldH / 2) < 120 && tries < 20);
      w.nodes.push({ kind, x, y, amount: kind === 'tree' || kind === 'rock' ? 3 : 2 });
    }
  }
}

export function nearestNode(w, kind) {
  const p = w.player;
  let best = null;
  let bestD = Infinity;
  for (const n of w.nodes) {
    if (kind && n.kind !== kind) continue;
    const d = dist(p.x, p.y, n.x, n.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best ? { node: best, dist: bestD } : null;
}

export function nearestCampfire(w) {
  const p = w.player;
  let best = null;
  let bestD = Infinity;
  for (const b of w.buildings) {
    if (b.kind !== 'campfire') continue;
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best ? { fire: best, dist: bestD } : null;
}

function say(w, text, seconds) {
  w.message = text;
  w.messageT = seconds || 3;
}

function burst(w, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = w.rng.next() * Math.PI * 2;
    const s = speed * (0.4 + w.rng.next() * 0.8);
    w.particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.5 + w.rng.next() * 0.4,
      maxLife: 0.9,
      color,
      size: 2 + w.rng.next() * 3,
    });
  }
}

function canAfford(w, recipe) {
  for (const key of Object.keys(recipe.cost)) {
    if (w.inv[key] < recipe.cost[key]) return false;
  }
  return true;
}

function payCost(w, recipe) {
  for (const key of Object.keys(recipe.cost)) {
    w.inv[key] -= recipe.cost[key];
  }
}

function spawnWraith(w, boss) {
  const rng = w.rng;
  const edge = rng.int(0, 3);
  let x = 0;
  let y = 0;
  if (edge === 0) { x = rng.range(0, CFG.worldW); y = 20; }
  else if (edge === 1) { x = rng.range(0, CFG.worldW); y = CFG.worldH - 20; }
  else if (edge === 2) { x = 20; y = rng.range(0, CFG.worldH); }
  else { x = CFG.worldW - 20; y = rng.range(0, CFG.worldH); }
  const speed = boss
    ? CFG.matriarchSpeed
    : CFG.wraithSpeed + CFG.wraithSpeedPerDay * (w.day - 1) + rng.range(-6, 10);
  w.wraiths.push({
    kind: boss ? 'matriarch' : 'wraith',
    x, y,
    hp: boss ? CFG.matriarchHp : CFG.wraithHp,
    maxHp: boss ? CFG.matriarchHp : CFG.wraithHp,
    speed,
    damage: boss ? CFG.matriarchDamage : CFG.wraithDamage,
    attackTimer: 0,
    wobble: rng.range(0, Math.PI * 2),
  });
}

function startNight(w) {
  const count = CFG.wraithsBaseCount + CFG.wraithsPerNight * (w.day - 1);
  for (let i = 0; i < count; i++) spawnWraith(w, false);
  if (w.day % 3 === 0) {
    spawnWraith(w, true);
    say(w, 'Night ' + w.day + ' — the Wraith Matriarch hunts!', 4);
  } else {
    say(w, 'Night ' + w.day + ' — wraiths approach from the dark!', 4);
  }
}

function updatePhase(w, dt) {
  w.phaseT += dt;
  if (w.phase === 'day') {
    w.light = 1 - 0.25 * (w.phaseT / CFG.dayLen);
    if (w.phaseT >= CFG.dayLen) {
      w.phase = 'dusk';
      w.phaseT = 0;
      say(w, 'Dusk — craft at the campfire before dark.', 4);
    }
  } else if (w.phase === 'dusk') {
    const t = w.phaseT / CFG.duskLen;
    w.light = 0.75 - 0.6 * t;
    if (w.phaseT >= CFG.duskLen) {
      w.phase = 'night';
      w.phaseT = 0;
      w.light = 0.15;
      startNight(w);
    }
  } else {
    w.light = 0.13;
    if (w.phaseT >= CFG.nightLen) {
      w.day += 1;
      w.phase = 'day';
      w.phaseT = 0;
      w.light = 1;
      w.wraiths.length = 0;
      say(w, 'Dawn of day ' + w.day + ' — you survived the night!', 4);
    }
  }
}

function updatePlayer(w, input, dt) {
  const p = w.player;
  if (p.attackTimer > 0) p.attackTimer -= dt;
  if (p.invuln > 0) p.invuln -= dt;
  let mx = 0;
  let my = 0;
  const d = input.down;
  if (d.has('KeyA') || d.has('ArrowLeft')) mx -= 1;
  if (d.has('KeyD') || d.has('ArrowRight')) mx += 1;
  if (d.has('KeyW') || d.has('ArrowUp')) my -= 1;
  if (d.has('KeyS') || d.has('ArrowDown')) my += 1;
  if (mx !== 0 || my !== 0) {
    const inv = 1 / Math.hypot(mx, my);
    mx *= inv;
    my *= inv;
    p.x = clamp(p.x + mx * CFG.playerSpeed * dt, 24, CFG.worldW - 24);
    p.y = clamp(p.y + my * CFG.playerSpeed * dt, 24, CFG.worldH - 24);
    p.facing = Math.atan2(my, mx);
  }

  // Gathering: E starts a short channel on the nearest node in range.
  if (p.gatherTimer > 0) {
    p.gatherTimer -= dt;
    if (p.gatherTimer <= 0 && p.gatherTarget) {
      const n = p.gatherTarget;
      const yieldMap = { tree: ['wood', 2], rock: ['stone', 2], glowcap: ['glowcap', 2], shrub: ['fiber', 2] };
      const [key, amount] = yieldMap[n.kind];
      w.inv[key] += amount;
      n.amount -= 1;
      burst(w, n.x, n.y, '#37f2d6', 8, 60);
      say(w, '+' + amount + ' ' + key, 1.2);
      if (n.amount <= 0) {
        const idx = w.nodes.indexOf(n);
        if (idx !== -1) w.nodes.splice(idx, 1);
      }
      p.gatherTarget = null;
    }
  } else if (input.pressed.has('KeyE')) {
    const found = nearestNode(w, null);
    if (found && found.dist <= CFG.gatherRange) {
      p.gatherTarget = found.node;
      p.gatherTimer = CFG.gatherTime;
    } else {
      say(w, 'Nothing to gather here — get closer.', 1.5);
    }
  }

  // Attack: Space swings the spear in the facing direction.
  if (input.pressed.has('Space') && p.attackTimer <= 0) {
    p.attackTimer = CFG.attackCooldown;
    const damage = CFG.spearBaseDamage * p.spear;
    let hit = false;
    for (let i = w.wraiths.length - 1; i >= 0; i--) {
      const wr = w.wraiths[i];
      const dd = dist(p.x, p.y, wr.x, wr.y);
      if (dd > CFG.attackRange + 14) continue;
      let ang = Math.atan2(wr.y - p.y, wr.x - p.x) - p.facing;
      while (ang > Math.PI) ang -= Math.PI * 2;
      while (ang < -Math.PI) ang += Math.PI * 2;
      if (Math.abs(ang) > CFG.attackArc / 2) continue;
      wr.hp -= damage;
      hit = true;
      burst(w, wr.x, wr.y, '#b678f0', 10, 90);
      if (wr.hp <= 0) {
        if (wr.kind === 'matriarch') {
          say(w, 'The Matriarch falls! Two wraiths burst out!', 3);
          spawnWraith(w, false);
          spawnWraith(w, false);
        }
        w.wraiths.splice(i, 1);
        w.kills += 1;
      }
    }
    if (!hit) burst(w, p.x + Math.cos(p.facing) * 40, p.y + Math.sin(p.facing) * 40, '#f4e3c1', 4, 50);
  }

  // Recipe selection and placement.
  const digitKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
  for (let i = 0; i < digitKeys.length; i++) {
    if (input.pressed.has(digitKeys[i])) {
      w.selected = i;
      w.menuOpen = true;
    }
  }
  if (input.pressed.has('KeyM')) w.menuOpen = !w.menuOpen;
  if (input.pressed.has('Escape')) w.menuOpen = false;
  if (input.pressed.has('KeyQ')) {
    const recipe = RECIPES[w.selected];
    if (!recipe) return;
    if (!canAfford(w, recipe)) {
      say(w, 'Not enough materials for ' + recipe.name + '.', 2);
      return;
    }
    payCost(w, recipe);
    if (recipe.id === 'campfire') {
      const bx = clamp(p.x + Math.cos(p.facing) * 56, 40, CFG.worldW - 40);
      const by = clamp(p.y + Math.sin(p.facing) * 56, 40, CFG.worldH - 40);
      w.buildings.push({ kind: 'campfire', x: bx, y: by, hp: 60, fuel: 3 });
      say(w, 'Campfire built — its light burns wraiths.', 3);
      burst(w, bx, by, '#ff9a3c', 12, 70);
    } else if (recipe.id === 'palisade') {
      const bx = clamp(p.x + Math.cos(p.facing) * 52, 40, CFG.worldW - 40);
      const by = clamp(p.y + Math.sin(p.facing) * 52, 40, CFG.worldH - 40);
      w.buildings.push({ kind: 'palisade', x: bx, y: by, hp: 45, fuel: 0 });
      say(w, 'Palisade raised — it blocks wraiths.', 3);
    } else if (recipe.id === 'torch') {
      p.hasTorch = true;
      say(w, 'Torch lit — light follows you now.', 3);
    } else if (recipe.id === 'spear') {
      p.spear += 1;
      say(w, 'Spear sharpened — attacks hit harder.', 3);
    }
    w.menuOpen = false;
  }

  // Eat / cook: F near a campfire cooks a glowcap; otherwise eats what is held.
  if (input.pressed.has('KeyF')) {
    const fire = nearestCampfire(w);
    if (fire && fire.dist <= 110 && w.inv.glowcap > 0) {
      w.inv.glowcap -= 1;
      w.inv.cooked += 1;
      say(w, 'Cooked glowcap — much more filling.', 2.5);
      burst(w, fire.fire.x, fire.fire.y, '#ffd166', 8, 60);
    } else if (w.inv.cooked > 0) {
      w.inv.cooked -= 1;
      p.hunger = clamp(p.hunger + CFG.cookedGlowcapHunger, 0, CFG.hungerMax);
      say(w, 'Ate cooked glowcap. Hunger restored.', 2);
    } else if (w.inv.glowcap > 0) {
      w.inv.glowcap -= 1;
      p.hunger = clamp(p.hunger + CFG.rawGlowcapHunger, 0, CFG.hungerMax);
      say(w, 'Ate raw glowcap.', 2);
    } else {
      say(w, 'Nothing to eat — gather glowcaps.', 2);
    }
  }

  // Mouse click places the selected building where clicked (campfire/palisade).
  if (input.mouse.clicked) {
    const recipe = RECIPES[w.selected];
    if (recipe && (recipe.id === 'campfire' || recipe.id === 'palisade') && canAfford(w, recipe)) {
      payCost(w, recipe);
      const bx = clamp(input.mouse.clickX, 40, CFG.worldW - 40);
      const by = clamp(input.mouse.clickY, 40, CFG.worldH - 40);
      w.buildings.push({ kind: recipe.id, x: bx, y: by, hp: recipe.id === 'campfire' ? 60 : 45, fuel: recipe.id === 'campfire' ? 3 : 0 });
      say(w, recipe.name + ' placed.', 2);
    }
  }
}

function updateWraiths(w, dt) {
  const p = w.player;
  for (let i = w.wraiths.length - 1; i >= 0; i--) {
    const wr = w.wraiths[i];
    if (wr.attackTimer > 0) wr.attackTimer -= dt;
    wr.wobble += dt * 3;
    // Campfire light burns and slows wraiths inside its radius.
    let slowed = false;
    for (const b of w.buildings) {
      if (b.kind !== 'campfire') continue;
      const r = CFG.campfireRadius + (b.fuel > 0 ? CFG.campfireFuelRadius : 0);
      if (dist(wr.x, wr.y, b.x, b.y) < r) {
        wr.hp -= CFG.campfireDps * dt;
        slowed = true;
        if (w.rng.next() < dt * 6) {
          w.particles.push({ x: wr.x, y: wr.y - 10, vx: 0, vy: -30, life: 0.4, maxLife: 0.4, color: '#ff9a3c', size: 3 });
        }
      }
    }
    if (wr.hp <= 0) {
      w.wraiths.splice(i, 1);
      w.kills += 1;
      continue;
    }
    // A palisade in the way gets attacked instead of the player.
    let blocked = null;
    for (const b of w.buildings) {
      if (b.kind !== 'palisade') continue;
      if (dist(wr.x, wr.y, b.x, b.y) < 42) { blocked = b; break; }
    }
    if (blocked) {
      if (wr.attackTimer <= 0) {
        wr.attackTimer = CFG.wraithAttackCooldown;
        blocked.hp -= wr.damage;
        burst(w, blocked.x, blocked.y, '#8b5a2b', 6, 50);
        if (blocked.hp <= 0) {
          const bi = w.buildings.indexOf(blocked);
          if (bi !== -1) w.buildings.splice(bi, 1);
          say(w, 'A palisade was smashed!', 2.5);
        }
      }
      continue;
    }
    const dx = p.x - wr.x;
    const dy = p.y - wr.y;
    const d = Math.hypot(dx, dy) || 1;
    const wob = Math.sin(wr.wobble) * 0.35;
    const nx = dx / d;
    const ny = dy / d;
    const speed = wr.speed * (slowed ? 0.5 : 1);
    wr.x += (nx * Math.cos(wob) - ny * Math.sin(wob)) * speed * dt;
    wr.y += (nx * Math.sin(wob) + ny * Math.cos(wob)) * speed * dt;
    if (d < CFG.wraithTouchRadius && wr.attackTimer <= 0 && p.invuln <= 0) {
      wr.attackTimer = CFG.wraithAttackCooldown;
      p.hp -= wr.damage;
      p.invuln = 0.8;
      const kb = 26;
      p.x = clamp(p.x + (dx / d) * kb, 24, CFG.worldW - 24);
      p.y = clamp(p.y + (dy / d) * kb, 24, CFG.worldH - 24);
      burst(w, p.x, p.y, '#ff5d5d', 10, 80);
      say(w, 'A wraith struck you!', 1.5);
    }
  }
}

function updateAmbient(w, dt) {
  for (const f of w.fireflies) {
    f.phase += dt * f.speed;
    f.x += Math.sin(f.phase) * 12 * dt;
    f.y += Math.cos(f.phase * 0.7) * 9 * dt;
    if (f.x < 20) f.x = CFG.worldW - 20;
    if (f.x > CFG.worldW - 20) f.x = 20;
    if (f.y < 20) f.y = CFG.worldH - 20;
    if (f.y > CFG.worldH - 20) f.y = 20;
  }
  // Campfire embers rise.
  for (const b of w.buildings) {
    if (b.kind !== 'campfire') continue;
    if (w.rng.next() < dt * 8) {
      w.particles.push({
        x: b.x + w.rng.range(-8, 8),
        y: b.y - 6,
        vx: w.rng.range(-6, 6),
        vy: w.rng.range(-46, -26),
        life: 0.8 + w.rng.next() * 0.5,
        maxLife: 1.3,
        color: w.rng.next() < 0.5 ? '#ff9a3c' : '#ffd166',
        size: 2 + w.rng.next() * 2,
      });
    }
  }
  for (let i = w.particles.length - 1; i >= 0; i--) {
    const pt = w.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.life <= 0) w.particles.splice(i, 1);
  }
  if (w.messageT > 0) w.messageT -= dt;
}

export function updateWorld(w, input, dt) {
  if (w.mode !== 'play') return;
  w.time += dt;
  updatePhase(w, dt);
  updatePlayer(w, input, dt);
  updateWraiths(w, dt);
  updateAmbient(w, dt);
  // Hunger always drains; empty hunger eats health.
  const p = w.player;
  p.hunger = Math.max(0, p.hunger - CFG.hungerDrainPerSec * dt);
  if (p.hunger <= 0) {
    p.hp -= CFG.hungerStarveDps * dt;
    if (Math.floor(w.time * 2) !== Math.floor((w.time - dt) * 2)) say(w, 'Starving! Eat something (F).', 1.5);
  }
  w.score = (w.day - 1) * CFG.scorePerDay + w.kills * CFG.scorePerKill;
  if (p.hp <= 0) {
    p.hp = 0;
    w.mode = 'over';
    say(w, 'You did not survive the Hollow.', 99);
  }
}

export function startGame(w) {
  w.mode = 'play';
  say(w, 'Day 1 — gather wood, stone, glowcaps and fiber.', 5);
}
