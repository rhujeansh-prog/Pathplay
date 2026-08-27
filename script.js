/* =======================================================================
   Bunny Burrow Rush — a Zuma-inspired catcher game
   Bunny sits at the center of a spiraling burrow tunnel. Foods and random
   junk items crawl along the spiral toward the burrow hole at the center.
   Aim the bunny and shoot food items to match 3-in-a-row of the same food
   before the chain reaches the hole.
   ======================================================================= */

(() => {
  "use strict";

  // ---------- Config ----------
  const FOOD_POOL = ["🥕", "🍎", "🍇", "🍌", "🍓"];
  const JUNK_POOL = ["🪨", "🗑️", "🦴"];
  const ACTIVE_FOOD_COUNT = 4;
  const MIN_SPACING = 0.024;     // spacing between chain items, in path-s units
  const ITEM_RADIUS = 20;        // px, for drawing + collision
  const TARGET_CHAIN_LEN = 16;
  const JUNK_CHANCE = 0.14;
  const PROJECTILE_SPEED = 780;  // px/sec
  const LEADERBOARD_KEY = "bunnyBurrowRushLeaderboard";
  const BEST_KEY = "bunnyBurrowRushBest";
  const MAX_LEADERBOARD = 10;

  // ---------- Canvas setup ----------
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const CW = canvas.width;
  const CH = canvas.height;
  const CENTER = { x: CW / 2, y: CH / 2 };

  // ---------- Spiral path ----------
  // s in [0,1]; s=0 is the outer spawn end, s=1 is the burrow hole (center).
  const SPIRAL_TURNS = 3.1;
  const MAX_RADIUS = 270;
  const MIN_RADIUS = 26;
  const ASPECT = 0.62; // vertical squish for a nicer oval spiral
  let thetaOffset = 0;

  function pointAtS(s) {
    const clamped = Math.max(-0.15, Math.min(1.05, s));
    const theta = clamped * SPIRAL_TURNS * Math.PI * 2 + thetaOffset;
    const r = MAX_RADIUS + (MIN_RADIUS - MAX_RADIUS) * clamp01(clamped);
    return {
      x: CENTER.x + r * Math.cos(theta),
      y: CENTER.y + r * Math.sin(theta) * ASPECT,
    };
  }

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }

  // ---------- Game state ----------
  let state = "start"; // start | playing | gameover | leaderboard
  let score = 0;
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  let chain = [];       // { s, type, isJunk, id }
  let idCounter = 1;
  let speed = 0.028;     // s-units per second, ramps up over time
  let elapsed = 0;
  let activeFoods = [];
  let currentShot = null;
  let nextShot = null;
  let projectile = null; // { x, y, vx, vy, type }
  let aimAngle = -Math.PI / 2;
  let lastTime = null;
  let comboStreak = 0;

  document.getElementById("bestVal").textContent = best;

  // ---------- DOM refs ----------
  const scoreValEl = document.getElementById("scoreVal");
  const bestValEl = document.getElementById("bestVal");
  const startScreen = document.getElementById("startScreen");
  const gameOverScreen = document.getElementById("gameOverScreen");
  const leaderboardScreen = document.getElementById("leaderboardScreen");
  const finalScoreVal = document.getElementById("finalScoreVal");
  const comboLayer = document.getElementById("comboPopupLayer");

  // ---------- Leaderboard ----------
  function loadLeaderboard() {
    try {
      return JSON.parse(localStorage.getItem(LEADERBOARD_KEY) || "[]");
    } catch (e) {
      return [];
    }
  }
  function saveLeaderboardEntry(name, sc) {
    const list = loadLeaderboard();
    list.push({ name: name || "Kelinci Misterius", score: sc, date: Date.now() });
    list.sort((a, b) => b.score - a.score);
    const trimmed = list.slice(0, MAX_LEADERBOARD);
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(trimmed));
    return trimmed;
  }
  function renderLeaderboard() {
    const list = loadLeaderboard();
    const ol = document.getElementById("leaderboardList");
    const emptyNote = document.getElementById("emptyLbNote");
    ol.innerHTML = "";
    if (list.length === 0) {
      emptyNote.style.display = "block";
      return;
    }
    emptyNote.style.display = "none";
    list.forEach((entry) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="lb-name">${escapeHtml(entry.name)}</span><span class="lb-score">${entry.score}</span>`;
      ol.appendChild(li);
    });
  }
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  // ---------- Setup / reset ----------
  function pickActiveFoods() {
    const pool = [...FOOD_POOL];
    const picked = [];
    while (picked.length < ACTIVE_FOOD_COUNT && pool.length) {
      const i = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(i, 1)[0]);
    }
    return picked;
  }

  function randomItemType() {
    if (Math.random() < JUNK_CHANCE) {
      return { type: JUNK_POOL[Math.floor(Math.random() * JUNK_POOL.length)], isJunk: true };
    }
    return { type: activeFoods[Math.floor(Math.random() * activeFoods.length)], isJunk: false };
  }

  function makeItem(s) {
    const { type, isJunk } = randomItemType();
    return { id: idCounter++, s, type, isJunk };
  }

  function resetGame() {
    thetaOffset = Math.random() * Math.PI * 2;
    activeFoods = pickActiveFoods();
    chain = [];
    let s = -0.02;
    for (let i = 0; i < 9; i++) {
      chain.push(makeItem(s));
      s -= MIN_SPACING;
    }
    score = 0;
    speed = 0.028;
    elapsed = 0;
    comboStreak = 0;
    currentShot = activeFoods[Math.floor(Math.random() * activeFoods.length)];
    nextShot = activeFoods[Math.floor(Math.random() * activeFoods.length)];
    projectile = null;
    updateScoreUI();
  }

  function updateScoreUI() {
    scoreValEl.textContent = score;
    bestValEl.textContent = best;
  }

  // ---------- Chain physics ----------
  function updateChain(dt) {
    if (chain.length === 0) return;
    chain[0].s += speed * dt;
    for (let i = 1; i < chain.length; i++) {
      const prev = chain[i - 1];
      const item = chain[i];
      const gap = prev.s - item.s;
      let extra = 0;
      if (gap > MIN_SPACING) {
        extra = Math.min((gap - MIN_SPACING) * 4, speed * dt * 3);
      }
      item.s += speed * dt + extra;
      const maxAllowed = prev.s - MIN_SPACING;
      if (item.s > maxAllowed) item.s = maxAllowed;
    }

    // Replenish the tail so the chain never runs out
    while (chain.length < TARGET_CHAIN_LEN) {
      const tail = chain[chain.length - 1];
      chain.push(makeItem(tail.s - MIN_SPACING));
    }

    // Lose condition: head reached the burrow
    if (chain[0].s >= 1) {
      triggerGameOver();
    }
  }

  // ---------- Shooting ----------
  function shoot() {
    if (state !== "playing" || projectile) return;
    const dx = Math.cos(aimAngle);
    const dy = Math.sin(aimAngle);
    projectile = {
      x: CENTER.x, y: CENTER.y,
      vx: dx * PROJECTILE_SPEED, vy: dy * PROJECTILE_SPEED,
      type: currentShot,
    };
    currentShot = nextShot;
    nextShot = activeFoods[Math.floor(Math.random() * activeFoods.length)];
  }

  function updateProjectile(dt) {
    if (!projectile) return;
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;

    // Off-screen: discard
    if (projectile.x < -40 || projectile.x > CW + 40 || projectile.y < -40 || projectile.y > CH + 40) {
      projectile = null;
      return;
    }

    // Collision test against chain items
    for (let i = 0; i < chain.length; i++) {
      const item = chain[i];
      if (item.s < -0.05 || item.s > 1.02) continue;
      const p = pointAtS(item.s);
      const dx = p.x - projectile.x;
      const dy = p.y - projectile.y;
      if (dx * dx + dy * dy <= (ITEM_RADIUS + 12) * (ITEM_RADIUS + 12)) {
        insertShotItem(i, projectile.type);
        projectile = null;
        return;
      }
    }
  }

  function insertShotItem(hitIndex, type) {
    const hit = chain[hitIndex];
    const newItem = { id: idCounter++, s: hit.s - MIN_SPACING * 0.4, type, isJunk: false };
    chain.splice(hitIndex + 1, 0, newItem);

    // Enforce spacing so trailing items get pushed back (classic Zuma feel)
    for (let i = hitIndex + 2; i < chain.length; i++) {
      const maxAllowed = chain[i - 1].s - MIN_SPACING;
      if (chain[i].s > maxAllowed) chain[i].s = maxAllowed;
      else break;
    }

    resolveMatches(hitIndex + 1);
  }

  function resolveMatches(fromIndex) {
    let index = fromIndex;
    let anyMatch = false;
    while (true) {
      const item = chain[index];
      if (!item || item.isJunk) break;
      let start = index, end = index;
      while (start > 0 && !chain[start - 1].isJunk && chain[start - 1].type === item.type) start--;
      while (end < chain.length - 1 && !chain[end + 1].isJunk && chain[end + 1].type === item.type) end++;

      const runLength = end - start + 1;
      if (runLength < 3) break;

      anyMatch = true;
      comboStreak++;
      const gained = runLength * 15 * comboStreak;
      score += gained;
      if (score > best) { best = score; localStorage.setItem(BEST_KEY, String(best)); }
      updateScoreUI();

      const midS = chain[start].s;
      const midPoint = pointAtS(midS);
      spawnComboPopup(midPoint.x, midPoint.y, `+${gained}${comboStreak > 1 ? "  x" + comboStreak : ""}`);

      chain.splice(start, runLength);

      // After removal, the items before/after the gap may now be adjacent
      // and same-typed — check again around the closing point.
      index = Math.max(0, start - 1);
      if (chain.length === 0) break;
      if (!chain[index] || chain[index].isJunk) break;
      if (index + 1 >= chain.length) break;
      if (chain[index].type !== chain[index + 1]?.type) break;
    }
    if (!anyMatch) comboStreak = 0;
    else setTimeout(() => { comboStreak = 0; }, 900);
  }

  function spawnComboPopup(x, y, text) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / CW;
    const scaleY = rect.height / CH;
    const el = document.createElement("div");
    el.className = "combo-pop";
    el.textContent = text;
    el.style.left = `${x * scaleX}px`;
    el.style.top = `${y * scaleY}px`;
    comboLayer.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  // ---------- Game over ----------
  function triggerGameOver() {
    if (state !== "playing") return;
    state = "gameover";
    finalScoreVal.textContent = score;
    document.getElementById("nameInput").value = "";
    gameOverScreen.classList.remove("hidden");
  }

  // ---------- Rendering ----------
  function drawBackground() {
    ctx.clearRect(0, 0, CW, CH);
  }

  function drawSpiralTrack() {
    ctx.save();
    ctx.lineWidth = ITEM_RADIUS * 2 + 10;
    ctx.strokeStyle = "rgba(74,50,33,0.28)";
    ctx.lineCap = "round";
    ctx.beginPath();
    const STEPS = 260;
    for (let i = 0; i <= STEPS; i++) {
      const s = -0.06 + (1.1 * i) / STEPS;
      const p = pointAtS(s);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // inner lighter track
    ctx.lineWidth = ITEM_RADIUS * 2;
    ctx.strokeStyle = "rgba(217,196,148,0.55)";
    ctx.stroke();
    ctx.restore();
  }

  function drawHole() {
    const p = pointAtS(1.0);
    const danger = chain.length && chain[0].s > 0.82;
    ctx.save();
    const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 46);
    grad.addColorStop(0, danger ? "#7a1f2b" : "#2b1c12");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = danger ? "#3a0e14" : "#1c130c";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 30, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawChain() {
    for (let i = chain.length - 1; i >= 0; i--) {
      const item = chain[i];
      if (item.s < -0.08 || item.s > 1.05) continue;
      const p = pointAtS(item.s);
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, ITEM_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = item.isJunk ? "rgba(74,50,33,0.9)" : "rgba(255,255,255,0.92)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = item.isJunk ? "#2b1c12" : "#4A3221";
      ctx.stroke();
      ctx.font = "22px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(item.type, p.x, p.y + 1);
      ctx.restore();
    }
  }

  function drawBunny() {
    ctx.save();
    ctx.translate(CENTER.x, CENTER.y);

    // burrow mound
    ctx.beginPath();
    ctx.fillStyle = "#8a6a45";
    ctx.ellipse(0, 14, 46, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    // body
    ctx.fillStyle = "#FBF3DD";
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#4A3221";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // ears
    ctx.save();
    ctx.rotate(-0.35);
    ctx.fillStyle = "#FBF3DD";
    ctx.beginPath();
    ctx.ellipse(-14, -34, 7, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#E8637A";
    ctx.beginPath();
    ctx.ellipse(-14, -32, 3.4, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.rotate(0.35);
    ctx.fillStyle = "#FBF3DD";
    ctx.beginPath();
    ctx.ellipse(14, -34, 7, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#E8637A";
    ctx.beginPath();
    ctx.ellipse(14, -32, 3.4, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // face
    ctx.fillStyle = "#2B2116";
    ctx.beginPath(); ctx.arc(-8, -4, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(8, -4, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#F4B942";
    ctx.beginPath();
    ctx.moveTo(0, 2); ctx.lineTo(-5, 8); ctx.lineTo(5, 8); ctx.closePath();
    ctx.fill();

    ctx.restore();

    // aim indicator + loaded food
    const aimDist = 46;
    const ax = CENTER.x + Math.cos(aimAngle) * aimDist;
    const ay = CENTER.y + Math.sin(aimAngle) * aimDist;
    ctx.save();
    ctx.strokeStyle = "rgba(232,99,122,0.85)";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 7]);
    ctx.beginPath();
    ctx.moveTo(CENTER.x + Math.cos(aimAngle) * 30, CENTER.y + Math.sin(aimAngle) * 30);
    ctx.lineTo(CENTER.x + Math.cos(aimAngle) * 130, CENTER.y + Math.sin(aimAngle) * 130);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // current loaded food bubble
    ctx.save();
    ctx.beginPath();
    ctx.arc(ax, ay, 16, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#4A3221";
    ctx.stroke();
    ctx.font = "18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(currentShot, ax, ay + 1);
    ctx.restore();

    // next food preview, top-left corner of stage
    ctx.save();
    ctx.font = "12px 'Nunito', sans-serif";
    ctx.fillStyle = "#2B2116";
    ctx.textAlign = "left";
    ctx.fillText("Berikutnya", 16, 26);
    ctx.beginPath();
    ctx.arc(30, 44, 14, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#4A3221";
    ctx.stroke();
    ctx.font = "16px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(nextShot, 30, 45);
    ctx.restore();
  }

  function drawProjectile() {
    if (!projectile) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(projectile.x, projectile.y, 15, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#4A3221";
    ctx.stroke();
    ctx.font = "16px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(projectile.type, projectile.x, projectile.y + 1);
    ctx.restore();
  }

  function render() {
    drawBackground();
    drawSpiralTrack();
    drawHole();
    drawChain();
    drawProjectile();
    drawBunny();
  }

  // ---------- Main loop ----------
  function loop(ts) {
    if (lastTime === null) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;

    if (state === "playing") {
      elapsed += dt;
      speed = 0.028 + Math.min(0.045, elapsed * 0.0016);
      updateChain(dt);
      updateProjectile(dt);
    }
    render();
    requestAnimationFrame(loop);
  }

  // ---------- Input ----------
  function pointerToAim(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * CW;
    const y = ((clientY - rect.top) / rect.height) * CH;
    aimAngle = Math.atan2(y - CENTER.y, x - CENTER.x);
  }

  canvas.addEventListener("mousemove", (e) => pointerToAim(e.clientX, e.clientY));
  canvas.addEventListener("touchmove", (e) => {
    if (e.touches[0]) pointerToAim(e.touches[0].clientX, e.touches[0].clientY);
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener("mousedown", shoot);
  canvas.addEventListener("touchstart", (e) => {
    if (e.touches[0]) pointerToAim(e.touches[0].clientX, e.touches[0].clientY);
    shoot();
    e.preventDefault();
  }, { passive: false });
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") { e.preventDefault(); shoot(); }
  });

  // ---------- Screen flow ----------
  function showScreen(el) { el.classList.remove("hidden"); }
  function hideScreen(el) { el.classList.add("hidden"); }

  document.getElementById("startBtn").addEventListener("click", () => {
    hideScreen(startScreen);
    resetGame();
    state = "playing";
  });

  document.getElementById("retryBtn").addEventListener("click", () => {
    hideScreen(gameOverScreen);
    resetGame();
    state = "playing";
  });

  document.getElementById("showLeaderboardBtn").addEventListener("click", () => {
    renderLeaderboard();
    showScreen(leaderboardScreen);
  });
  document.getElementById("toLeaderboardBtn").addEventListener("click", () => {
    renderLeaderboard();
    showScreen(leaderboardScreen);
  });
  document.getElementById("closeLeaderboardBtn").addEventListener("click", () => {
    hideScreen(leaderboardScreen);
    if (state === "gameover") showScreen(gameOverScreen);
    else if (state !== "playing") showScreen(startScreen);
  });
  document.getElementById("clearLeaderboardBtn").addEventListener("click", () => {
    if (confirm("Hapus semua skor di papan skor?")) {
      localStorage.removeItem(LEADERBOARD_KEY);
      renderLeaderboard();
    }
  });

  document.getElementById("saveScoreForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("nameInput").value.trim();
    saveLeaderboardEntry(name, score);
    hideScreen(gameOverScreen);
    renderLeaderboard();
    showScreen(leaderboardScreen);
  });

  // ---------- Boot ----------
  updateScoreUI();
  requestAnimationFrame(loop);
})();
