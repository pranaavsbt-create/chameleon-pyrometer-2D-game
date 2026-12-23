(() => {
  "use strict";

  /* =========================================================================
   * CONSTANTS, PIGMENTS & LEVEL DEFINITIONS
   * ========================================================================= */
  const LOGICAL_W = 1100;
  const LOGICAL_H = 620;
  const SAVE_KEY = "chameleon_pyrometer_save_v1";

  const PIGMENTS = [
    { name: "Cryo Teal",   short: "Cryo",   color: "#2dd4bf", glow: "rgba(45, 212, 191, 0.55)",  rate: -36, label: "-36°/s" },
    { name: "Moss Mint",   short: "Moss",   color: "#4ade80", glow: "rgba(74, 222, 128, 0.55)",  rate: -15, label: "-15°/s" },
    { name: "Amber Gold",  short: "Amber",  color: "#facc15", glow: "rgba(250, 204, 21, 0.55)",  rate: 0,   label: "0°/s"   },
    { name: "Solar Coral", short: "Solar",  color: "#fb923c", glow: "rgba(251, 146, 60, 0.55)",  rate: +18, label: "+18°/s" },
    { name: "Magma Ruby",  short: "Magma",  color: "#f43f5e", glow: "rgba(244, 63, 94, 0.55)",   rate: +38, label: "+38°/s" }
  ];

  const LEVELS = [
    {
      id: 1,
      name: "Jungle Warm-up",
      subtitle: "Guided tutorial with 1 kiln zone, 1 fragile core, and a calm timer.",
      totalTime: 90,
      shiftTimeCost: 1.0,
      holdDuration: 2.0,
      hasBeam: false,
      predatorCurve: 1.0,
      tempSpeed: 0.9,
      zones: [
        {
          label: "Center Hearth",
          x: 550,
          startTemp: 400,
          safeMin: 280,
          safeMax: 340,
          startPigment: 3, // Solar Coral (+18)
          ambientDrift: 12,
          surgeAmp: 0,
          surgeFreq: 0
        }
      ],
      cores: [
        { name: "Spore Pod", zoneIndex: 0, offsetX: 0, startTemp: 335, meltTemp: 435, heatRate: 0.85 }
      ]
    },
    {
      id: 2,
      name: "Split-Vine Challenge",
      subtitle: "2 separate kiln lanes, 3 fragile cores, tighter timer, and the Crystal Balance Beam.",
      totalTime: 70,
      shiftTimeCost: 1.5,
      holdDuration: 2.4,
      hasBeam: true,
      beamWobble: 0.22,
      beamGravity: 1.38,
      predatorCurve: 1.15,
      tempSpeed: 1.05,
      zones: [
        {
          label: "West Vine Lane",
          x: 320,
          startTemp: 205,
          safeMin: 270,
          safeMax: 330,
          startPigment: 0, // Cryo Teal
          ambientDrift: -10,
          surgeAmp: 3,
          surgeFreq: 0.35
        },
        {
          label: "East Kiln Lane",
          x: 780,
          startTemp: 365,
          safeMin: 310,
          safeMax: 370,
          startPigment: 3, // Solar Coral
          ambientDrift: 15,
          surgeAmp: 4,
          surgeFreq: 0.42
        }
      ],
      cores: [
        { name: "Alpha Pod", zoneIndex: 0, offsetX: -52, startTemp: 265, meltTemp: 390, heatRate: 0.95 },
        { name: "Beta Pod",  zoneIndex: 0, offsetX: 52,  startTemp: 270, meltTemp: 415, heatRate: 0.82 },
        { name: "Gamma Pod", zoneIndex: 1, offsetX: 0,   startTemp: 315, meltTemp: 420, heatRate: 0.92 }
      ]
    },
    {
      id: 3,
      name: "Predator's Kiln",
      subtitle: "3 kiln zones, 5 fragile cores, faster thermal surges, rapid predators, and crystal balancing.",
      totalTime: 60,
      shiftTimeCost: 1.5,
      holdDuration: 2.7,
      hasBeam: true,
      beamWobble: 0.34,
      beamGravity: 1.62,
      predatorCurve: 1.38,
      tempSpeed: 1.25,
      zones: [
        {
          label: "Left Hearth",
          x: 230,
          startTemp: 360,
          safeMin: 255,
          safeMax: 310,
          startPigment: 3,
          ambientDrift: 14,
          surgeAmp: 3.5,
          surgeFreq: 0.55
        },
        {
          label: "Center Hearth",
          x: 550,
          startTemp: 215,
          safeMin: 305,
          safeMax: 360,
          startPigment: 1,
          ambientDrift: -15,
          surgeAmp: 3.5,
          surgeFreq: 0.45
        },
        {
          label: "Right Hearth",
          x: 870,
          startTemp: 352,
          safeMin: 275,
          safeMax: 330,
          startPigment: 3,
          ambientDrift: 15,
          surgeAmp: 4,
          surgeFreq: 0.62
        }
      ],
      cores: [
        { name: "Fern Core",   zoneIndex: 0, offsetX: -48, startTemp: 315, meltTemp: 385, heatRate: 0.95 },
        { name: "Moss Core",   zoneIndex: 0, offsetX: 48,  startTemp: 310, meltTemp: 402, heatRate: 0.88 },
        { name: "Prism Core",  zoneIndex: 1, offsetX: 0,   startTemp: 260, meltTemp: 405, heatRate: 0.95 },
        { name: "Ember Core",  zoneIndex: 2, offsetX: -48, startTemp: 310, meltTemp: 395, heatRate: 0.98 },
        { name: "Cinder Core", zoneIndex: 2, offsetX: 48,  startTemp: 305, meltTemp: 410, heatRate: 0.9 }
      ]
    }
  ];

  /* =========================================================================
   * SOUND ENGINE (Web Audio API - procedural, zero external files)
   * ========================================================================= */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastWarnTime = 0;
      this.lastDangerPulse = 0;
      this.lastBalanceChime = 0;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playTone(freq, duration, type = "sine", volume = 0.12, slideTo = null) {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playPigmentShift(pigmentIndex) {
      const freqs = [520, 440, 392, 330, 277];
      const f = freqs[pigmentIndex] || 400;
      this.playTone(f, 0.14, "triangle", 0.13, f * 1.18);
    }

    playZoneSelect() {
      this.playTone(620, 0.07, "sine", 0.07, 740);
    }

    playSafeLockTick(progress) {
      this.playTone(440 + progress * 340, 0.09, "sine", 0.08);
    }

    playBalanceCenter() {
      const now = performance.now();
      if (now - this.lastBalanceChime < 900) return;
      this.lastBalanceChime = now;
      this.playTone(660, 0.11, "sine", 0.07, 880);
    }

    playOverheatWarn() {
      const now = performance.now();
      if (now - this.lastWarnTime < 700) return;
      this.lastWarnTime = now;
      this.playTone(880, 0.09, "sawtooth", 0.06, 680);
    }

    playPredatorPulse() {
      const now = performance.now();
      if (now - this.lastDangerPulse < 950) return;
      this.lastDangerPulse = now;
      this.playTone(115, 0.16, "triangle", 0.11, 72);
    }

    playVictory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        setTimeout(() => this.playTone(n, 0.24, "triangle", 0.12), i * 90);
      });
    }

    playDefeat() {
      this.playTone(260, 0.22, "sawtooth", 0.12, 130);
      setTimeout(() => this.playTone(145, 0.34, "sawtooth", 0.12, 65), 110);
    }
  }

  /* =========================================================================
   * PERSISTENCE (localStorage)
   * ========================================================================= */
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return { unlockedLevel: 1, bestTimes: {}, muted: false };
      const parsed = JSON.parse(raw);
      return {
        unlockedLevel: Math.min(3, Math.max(1, Number(parsed.unlockedLevel) || 1)),
        bestTimes: parsed.bestTimes && typeof parsed.bestTimes === "object" ? parsed.bestTimes : {},
        muted: Boolean(parsed.muted)
      };
    } catch {
      return { unlockedLevel: 1, bestTimes: {}, muted: false };
    }
  }

  function writeSave(data) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage restrictions
    }
  }

  /* =========================================================================
   * DOM REFERENCES & INPUT STATE
   * ========================================================================= */
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hudLevelPill = document.getElementById("hudLevelPill");
  const hudTime = document.getElementById("hudTime");
  const hudZones = document.getElementById("hudZones");
  const hudCores = document.getElementById("hudCores");
  const hudBalanceFill = document.getElementById("hudBalanceFill");
  const hudBalanceText = document.getElementById("hudBalanceText");
  const hudDangerFill = document.getElementById("hudDangerFill");
  const hudDangerText = document.getElementById("hudDangerText");

  const titleOverlay = document.getElementById("titleOverlay");
  const resultOverlay = document.getElementById("resultOverlay");
  const levelCardsContainer = document.getElementById("levelCardsContainer");

  const resultBadge = document.getElementById("resultBadge");
  const resultTitle = document.getElementById("resultTitle");
  const resultMsg = document.getElementById("resultMsg");
  const resultStats = document.getElementById("resultStats");
  const btnResultNext = document.getElementById("btnResultNext");
  const btnResultRetry = document.getElementById("btnResultRetry");
  const btnResultMenu = document.getElementById("btnResultMenu");

  const btnMute = document.getElementById("btnMute");
  const btnTitleMute = document.getElementById("btnTitleMute");
  const btnRestart = document.getElementById("btnRestart");
  const btnMenu = document.getElementById("btnMenu");
  const btnResetSave = document.getElementById("btnResetSave");

  const zoneButtons = Array.from(document.querySelectorAll(".zone-btn"));
  const pigmentSwatchesEl = document.getElementById("pigmentSwatches");
  const btnCooler = document.getElementById("btnCooler");
  const btnWarmer = document.getElementById("btnWarmer");
  const btnTiltLeft = document.getElementById("btnTiltLeft");
  const btnTiltRight = document.getElementById("btnTiltRight");

  const sound = new SoundEngine();
  let saveData = loadSave();
  sound.muted = saveData.muted;

  const input = {
    tiltLeft: false,
    tiltRight: false,
    pointerTilt: 0 // -1 left, +1 right when dragging/holding on beam
  };

  /* =========================================================================
   * GAME STATE
   * ========================================================================= */
  const state = {
    screen: "title", // "title" | "playing" | "victory" | "defeat"
    levelIndex: 0,
    elapsed: 0,
    timeRemaining: 90,
    totalTime: 90,
    selectedZone: 0,
    holdProgress: 0,
    lastLockTickStep: 0,
    predatorDanger: 0,
    tutorialFlags: {
      selectedZone: false,
      shiftedPigment: false
    },
    zones: [],
    cores: [],
    vehicle: {
      x: 550,
      y: 528,
      wheelAngle: 0,
      turretAngle: -Math.PI / 2,
      recoil: 0,
      pigmentColor: PIGMENTS[2].color
    },
    beam: {
      enabled: false,
      cx: 550,
      cy: 112,
      halfLen: 185,
      angle: 0,
      angVel: 0,
      crystalPos: 0, // normalized [-1..1] along beam
      crystalVel: 0,
      wasTilted: false,
      falling: false,
      fallX: 550,
      fallY: 112,
      fallVy: 0
    },
    projectiles: [],
    particles: [],
    floatingTexts: [],
    bgLeaves: [],
    bgEmbers: [],
    defeatReason: ""
  };

  // Initialize decorative jungle backdrop elements
  for (let i = 0; i < 16; i++) {
    state.bgLeaves.push({
      x: (i / 15) * LOGICAL_W,
      y: 25 + (i % 3) * 28,
      len: 55 + (i % 4) * 22,
      phase: i * 0.85,
      side: i < 8 ? -1 : 1
    });
  }
  for (let i = 0; i < 28; i++) {
    state.bgEmbers.push({
      x: Math.random() * LOGICAL_W,
      y: Math.random() * LOGICAL_H,
      r: 1.5 + Math.random() * 2.5,
      vy: 14 + Math.random() * 24,
      phase: Math.random() * Math.PI * 2,
      hue: Math.random() > 0.4 ? "#facc15" : "#2dd4bf"
    });
  }

  /* =========================================================================
   * UI BUILDING & SYNC
   * ========================================================================= */
  function buildPigmentButtons() {
    pigmentSwatchesEl.innerHTML = "";
    PIGMENTS.forEach((p, idx) => {
      const btn = document.createElement("button");
      btn.className = "pigment-btn";
      btn.style.background = p.color;
      btn.dataset.pigment = String(idx);
      btn.title = `${p.name} (${p.label})`;
      btn.innerHTML = `<span>${p.short}</span><span class="pigment-rate">${p.label}</span>`;
      btn.addEventListener("click", () => applyPigmentToSelected(idx));
      pigmentSwatchesEl.appendChild(btn);
    });
  }

  function renderLevelCards() {
    levelCardsContainer.innerHTML = "";
    LEVELS.forEach((lvl, idx) => {
      const unlocked = lvl.id <= saveData.unlockedLevel;
      const best = saveData.bestTimes[lvl.id];
      const card = document.createElement("div");
      card.className = "level-card" + (unlocked ? "" : " locked");
      card.innerHTML = `
        <div>
          <h3>
            <span>${lvl.id}. ${lvl.name}</span>
            <span>${unlocked ? "🔓" : "🔒"}</span>
          </h3>
          <p>${lvl.subtitle}</p>
        </div>
        <div class="level-meta">
          <span>${lvl.zones.length} Zone${lvl.zones.length > 1 ? "s" : ""} &bull; ${lvl.cores.length} Core${lvl.cores.length > 1 ? "s" : ""}</span>
          <span>${best != null ? `Best: ${best.toFixed(1)}s` : "No clear yet"}</span>
        </div>
        <button class="primary-btn" ${unlocked ? "" : "disabled"} data-start-level="${idx}">
          ${unlocked ? `Play Level ${lvl.id}` : `Complete Lv ${lvl.id - 1} to Unlock`}
        </button>
      `;
      const playBtn = card.querySelector("[data-start-level]");
      if (unlocked) {
        playBtn.addEventListener("click", () => startLevel(idx));
      }
      levelCardsContainer.appendChild(card);
    });
  }

  function updateMuteUI() {
    const label = sound.muted ? "🔇 Muted" : "🔊 Sound";
    btnMute.textContent = label;
    btnTitleMute.textContent = sound.muted ? "🔇 Sound Off" : "🔊 Sound On";
  }

  function toggleMute() {
    sound.muted = !sound.muted;
    saveData.muted = sound.muted;
    writeSave(saveData);
    updateMuteUI();
  }

  function syncControlDock() {
    const lvl = LEVELS[state.levelIndex];
    zoneButtons.forEach((btn, idx) => {
      const exists = idx < state.zones.length;
      btn.disabled = !exists || state.screen !== "playing";
      btn.style.display = exists ? "inline-flex" : "none";
      btn.classList.toggle("active", idx === state.selectedZone && exists);
      if (exists) {
        const dot = btn.querySelector(".zone-dot");
        dot.style.background = PIGMENTS[state.zones[idx].pigmentIndex].color;
      }
    });

    const activeZone = state.zones[state.selectedZone];
    const pigmentBtns = pigmentSwatchesEl.querySelectorAll(".pigment-btn");
    pigmentBtns.forEach((btn, idx) => {
      btn.classList.toggle("active", Boolean(activeZone && activeZone.pigmentIndex === idx));
    });

    const beamReady = Boolean(lvl && lvl.hasBeam && state.screen === "playing");
    btnRestart.disabled = state.screen === "title";
    btnTiltLeft.disabled = !beamReady;
    btnTiltRight.disabled = !beamReady;
    btnTiltLeft.classList.toggle("pressed", beamReady && (input.tiltLeft || input.pointerTilt < 0));
    btnTiltRight.classList.toggle("pressed", beamReady && (input.tiltRight || input.pointerTilt > 0));
  }

  function updateHUD() {
    const lvl = LEVELS[state.levelIndex];
    hudLevelPill.textContent = `Lv ${lvl.id}: ${lvl.name}`;

    const timeRatio = Math.max(0, state.timeRemaining / state.totalTime);
    hudTime.textContent = `${Math.max(0, state.timeRemaining).toFixed(1)}s`;
    hudTime.className = "metric-val " + (timeRatio > 0.45 ? "ok" : timeRatio > 0.22 ? "warn" : "danger");

    const safeZones = state.zones.filter((z) => z.isSafe).length;
    const zoneTempsText = state.zones.map((z) => `${Math.round(z.temp)}°`).join(" / ");
    hudZones.textContent = `${zoneTempsText} (${safeZones}/${state.zones.length})`;
    hudZones.className = "metric-val " + (safeZones === state.zones.length ? "ok" : "warn");

    const maxCoreRatio = state.cores.reduce((m, c) => Math.max(m, c.temp / c.meltTemp), 0);
    const safeCores = state.cores.filter((c) => c.temp < c.meltTemp).length;
    hudCores.textContent = `${safeCores}/${state.cores.length} ${maxCoreRatio > 0.85 ? "Hot!" : "Safe"}`;
    hudCores.className = "metric-val " + (maxCoreRatio > 0.88 ? "danger" : maxCoreRatio > 0.75 ? "warn" : "ok");

    if (!state.beam.enabled) {
      hudBalanceFill.style.width = "100%";
      hudBalanceFill.style.backgroundColor = "#475569";
      hudBalanceText.textContent = "Locked";
      hudBalanceText.className = "metric-val";
    } else {
      const stability = Math.max(0, 1 - Math.abs(state.beam.crystalPos));
      hudBalanceFill.style.width = `${Math.round(stability * 100)}%`;
      hudBalanceFill.style.backgroundColor = stability > 0.45 ? "#4ade80" : stability > 0.22 ? "#facc15" : "#f43f5e";
      hudBalanceText.textContent = `${Math.round(stability * 100)}%`;
      hudBalanceText.className = "metric-val " + (stability > 0.45 ? "ok" : stability > 0.22 ? "warn" : "danger");
    }

    const dangerPct = Math.round(state.predatorDanger * 100);
    hudDangerFill.style.width = `${dangerPct}%`;
    hudDangerFill.style.backgroundColor = dangerPct < 45 ? "#4ade80" : dangerPct < 75 ? "#facc15" : "#f43f5e";
    hudDangerText.textContent = `${dangerPct}%`;
    hudDangerText.className = "metric-val " + (dangerPct < 45 ? "ok" : dangerPct < 75 ? "warn" : "danger");
  }

  /* =========================================================================
   * LEVEL START, ACTIONS & END STATES
   * ========================================================================= */
  function startLevel(index) {
    const lvl = LEVELS[index];
    state.levelIndex = index;
    state.screen = "playing";
    state.elapsed = 0;
    state.totalTime = lvl.totalTime;
    state.timeRemaining = lvl.totalTime;
    state.selectedZone = 0;
    state.holdProgress = 0;
    state.lastLockTickStep = 0;
    state.predatorDanger = 0;
    state.defeatReason = "";
    state.tutorialFlags = { selectedZone: false, shiftedPigment: false };

    state.zones = lvl.zones.map((z, i) => ({
      index: i,
      label: z.label,
      x: z.x,
      y: 350,
      w: lvl.zones.length === 1 ? 260 : lvl.zones.length === 2 ? 230 : 205,
      h: 175,
      temp: z.startTemp,
      safeMin: z.safeMin,
      safeMax: z.safeMax,
      pigmentIndex: z.startPigment,
      ambientDrift: z.ambientDrift,
      surgeAmp: z.surgeAmp,
      surgeFreq: z.surgeFreq,
      isSafe: z.startTemp >= z.safeMin && z.startTemp <= z.safeMax,
      flash: 0
    }));

    state.cores = lvl.cores.map((c) => ({
      name: c.name,
      zoneIndex: c.zoneIndex,
      x: lvl.zones[c.zoneIndex].x + c.offsetX,
      y: 232,
      r: 22,
      temp: c.startTemp,
      meltTemp: c.meltTemp,
      heatRate: c.heatRate,
      jitter: 0
    }));

    state.vehicle = {
      x: state.zones[0].x,
      y: 536,
      wheelAngle: 0,
      turretAngle: -Math.PI / 2,
      recoil: 0,
      pigmentColor: PIGMENTS[state.zones[0].pigmentIndex].color
    };

    state.beam = {
      enabled: lvl.hasBeam,
      cx: LOGICAL_W / 2,
      cy: 110,
      halfLen: 185,
      angle: lvl.hasBeam ? (lvl.id === 2 ? 0.04 : -0.05) : 0,
      angVel: 0,
      crystalPos: lvl.hasBeam ? (lvl.id === 2 ? 0.12 : -0.14) : 0,
      crystalVel: 0,
      wasTilted: false,
      falling: false,
      fallX: LOGICAL_W / 2,
      fallY: 110,
      fallVy: 0
    };

    state.projectiles = [];
    state.particles = [];
    state.floatingTexts = [];

    titleOverlay.classList.add("hidden");
    resultOverlay.classList.add("hidden");
    syncControlDock();
    updateHUD();
    sound.ensureContext();
  }

  function showTitleScreen() {
    state.screen = "title";
    resultOverlay.classList.add("hidden");
    titleOverlay.classList.remove("hidden");
    renderLevelCards();
    syncControlDock();
  }

  function selectZone(zoneIdx) {
    if (state.screen !== "playing") return;
    if (zoneIdx < 0 || zoneIdx >= state.zones.length) return;
    state.selectedZone = zoneIdx;
    state.tutorialFlags.selectedZone = true;
    sound.playZoneSelect();
    syncControlDock();
  }

  function applyPigmentToSelected(pigmentIdx) {
    if (state.screen !== "playing") return;
    const zone = state.zones[state.selectedZone];
    if (!zone) return;
    const clamped = Math.max(0, Math.min(PIGMENTS.length - 1, pigmentIdx));
    if (zone.pigmentIndex === clamped) {
      // Still give subtle tactile feedback without wasting extra time
      zone.flash = 0.4;
      return;
    }

    const lvl = LEVELS[state.levelIndex];
    zone.pigmentIndex = clamped;
    state.tutorialFlags.shiftedPigment = true;
    state.vehicle.pigmentColor = PIGMENTS[clamped].color;
    state.vehicle.recoil = 1;

    // Adjustments consume time!
    state.timeRemaining = Math.max(0, state.timeRemaining - lvl.shiftTimeCost);
    state.floatingTexts.push({
      x: zone.x,
      y: zone.y - 45,
      text: `${PIGMENTS[clamped].short} (-${lvl.shiftTimeCost.toFixed(1)}s)`,
      color: PIGMENTS[clamped].color,
      life: 1.0
    });

    // Launch pigment orb projectile from pyrometer turret to kiln zone (collision-checked!)
    state.projectiles.push({
      x: state.vehicle.x,
      y: state.vehicle.y - 34,
      targetZone: zone.index,
      color: PIGMENTS[clamped].color,
      speed: 780,
      radius: 10
    });

    sound.playPigmentShift(clamped);
    syncControlDock();
  }

  function shiftSelectedPigment(delta) {
    if (state.screen !== "playing") return;
    const zone = state.zones[state.selectedZone];
    if (!zone) return;
    const next = Math.max(0, Math.min(PIGMENTS.length - 1, zone.pigmentIndex + delta));
    applyPigmentToSelected(next);
  }

  function spawnBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 45 + Math.random() * 140;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 25,
        r: 2.5 + Math.random() * 3.5,
        color,
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.9
      });
    }
  }

  function triggerVictory() {
    state.screen = "victory";
    sound.playVictory();
    const lvl = LEVELS[state.levelIndex];
    const clearTime = state.elapsed;

    let isNewBest = false;
    if (saveData.bestTimes[lvl.id] == null || clearTime < saveData.bestTimes[lvl.id]) {
      saveData.bestTimes[lvl.id] = Number(clearTime.toFixed(2));
      isNewBest = true;
    }
    if (lvl.id < LEVELS.length && saveData.unlockedLevel < lvl.id + 1) {
      saveData.unlockedLevel = lvl.id + 1;
    }
    writeSave(saveData);

    resultBadge.className = "result-badge win";
    resultBadge.textContent = isNewBest ? "★ New Best Time!" : "Kiln Stabilized";
    resultTitle.textContent = `${lvl.name} Complete!`;
    resultMsg.textContent =
      lvl.id < LEVELS.length
        ? `All kiln zones calibrated and every fragile core protected! Level ${lvl.id + 1} is now unlocked.`
        : "Master Pyrometer! You tamed Predator's Kiln, protected all five cores, and kept the crystal steady.";

    resultStats.innerHTML = `
      <div class="stat-pill">Clear Time: <b>${clearTime.toFixed(1)}s</b></div>
      <div class="stat-pill">Time Left: <b>${state.timeRemaining.toFixed(1)}s</b></div>
      <div class="stat-pill">Cores Saved: <b>${state.cores.length}/${state.cores.length}</b></div>
    `;

    if (lvl.id < LEVELS.length) {
      btnResultNext.style.display = "inline-flex";
      btnResultNext.textContent = `Next: Level ${lvl.id + 1} →`;
    } else {
      btnResultNext.style.display = "none";
    }

    resultOverlay.classList.remove("hidden");
    syncControlDock();
  }

  function triggerDefeat(reason) {
    state.screen = "defeat";
    state.defeatReason = reason;
    sound.playDefeat();

    const lvl = LEVELS[state.levelIndex];
    resultBadge.className = "result-badge lose";
    resultBadge.textContent = "Kiln Emergency";
    resultTitle.textContent = `${lvl.name} Failed`;
    resultMsg.textContent = reason;

    const safeCount = state.zones.filter((z) => z.isSafe).length;
    resultStats.innerHTML = `
      <div class="stat-pill">Zones Safe: <b>${safeCount}/${state.zones.length}</b></div>
      <div class="stat-pill">Time Elapsed: <b>${state.elapsed.toFixed(1)}s</b></div>
    `;
    btnResultNext.style.display = "none";
    resultOverlay.classList.remove("hidden");
    syncControlDock();
  }

  /* =========================================================================
   * SIMULATION & COLLISION UPDATES
   * ========================================================================= */
  function updateSimulation(dt) {
    // Always animate background embers gently
    for (const e of state.bgEmbers) {
      e.y -= e.vy * dt;
      e.x += Math.sin(performance.now() * 0.001 + e.phase) * 10 * dt;
      if (e.y < -10) {
        e.y = LOGICAL_H + 10;
        e.x = Math.random() * LOGICAL_W;
      }
    }

    if (state.screen !== "playing") return;

    const lvl = LEVELS[state.levelIndex];
    state.elapsed += dt;
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);

    // Predator visibility & danger curve
    const timeUsedRatio = 1 - state.timeRemaining / state.totalTime;
    state.predatorDanger = Math.min(1, Math.max(0, Math.pow(timeUsedRatio, 1 / lvl.predatorCurve)));
    if (state.predatorDanger > 0.76) {
      sound.playPredatorPulse();
    }
    if (state.timeRemaining <= 0) {
      triggerDefeat("Camouflage predators fully emerged from the jungle canopy before you stabilized the kiln!");
      return;
    }

    // Move Chameleon Pyrometer vehicle smoothly toward selected zone
    const targetZone = state.zones[state.selectedZone];
    if (targetZone) {
      const dx = targetZone.x - state.vehicle.x;
      const step = dx * Math.min(1, dt * 8.5);
      state.vehicle.x += step;
      state.vehicle.wheelAngle += step * 0.06;
      const aimDx = targetZone.x - state.vehicle.x;
      const aimDy = targetZone.y - (state.vehicle.y - 30);
      state.vehicle.turretAngle = Math.atan2(aimDy, aimDx);
    }
    state.vehicle.recoil = Math.max(0, state.vehicle.recoil - dt * 5);

    // Update Projectile collisions with Kiln Zones
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      const z = state.zones[p.targetZone];
      const tx = z.x;
      const ty = z.y + 10;
      const dx = tx - p.x;
      const dy = ty - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= p.radius + 36) {
        // Collision with Kiln Zone chamber!
        z.flash = 1.0;
        spawnBurst(tx, ty, p.color, 16);
        state.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * p.speed * dt;
        p.y += (dy / dist) * p.speed * dt;
      }
    }

    // Update Kiln Zone temperatures & particles
    let allSafe = true;
    for (const z of state.zones) {
      const pigment = PIGMENTS[z.pigmentIndex];
      const surge = z.surgeAmp * Math.sin(state.elapsed * z.surgeFreq + z.index * 1.7);
      const netRate = (z.ambientDrift + pigment.rate + surge) * lvl.tempSpeed;
      z.temp = Math.max(90, Math.min(620, z.temp + netRate * dt));
      z.isSafe = z.temp >= z.safeMin && z.temp <= z.safeMax;
      z.flash = Math.max(0, z.flash - dt * 2.5);
      if (!z.isSafe) allSafe = false;

      // Emit rising thermal sparks / frost motes
      if (Math.random() < dt * 7) {
        state.particles.push({
          x: z.x + (Math.random() - 0.5) * (z.w * 0.55),
          y: z.y + 42,
          vx: (Math.random() - 0.5) * 18,
          vy: -38 - Math.random() * 45,
          r: 2 + Math.random() * 2.4,
          color: pigment.color,
          life: 0.75,
          maxLife: 0.75
        });
      }
    }

    // Update Fragile Cores & check heat/meltdown
    for (const c of state.cores) {
      const z = state.zones[c.zoneIndex];
      const targetCoreTemp = z.temp;
      const rate = (targetCoreTemp > c.temp ? 0.52 : 0.42) * c.heatRate;
      c.temp += (targetCoreTemp - c.temp) * rate * dt;

      const meltRatio = c.temp / c.meltTemp;
      c.jitter = meltRatio > 0.78 ? (meltRatio - 0.78) * 14 : 0;

      if (meltRatio > 0.84) {
        sound.playOverheatWarn();
      }
      if (c.temp >= c.meltTemp) {
        spawnBurst(c.x, c.y, "#f43f5e", 26);
        triggerDefeat(`${c.name} overheated past ${c.meltTemp}°C and melted!`);
        return;
      }
    }

    // Update Balance Beam & Crystal Payload collision physics
    if (state.beam.enabled) {
      const b = state.beam;
      const tiltInput =
        (input.tiltRight || input.pointerTilt > 0 ? 1 : 0) -
        (input.tiltLeft || input.pointerTilt < 0 ? 1 : 0);

      // Kiln thermal wobble + crystal's own leverage torque
      const overheatTorque = state.zones.reduce((acc, z) => {
        const side = z.x < b.cx ? -1 : z.x > b.cx ? 1 : 0;
        const excess = Math.max(0, z.temp - z.safeMax) / 140;
        return acc + side * excess * 0.38;
      }, 0);

      const ambientWobble =
        lvl.beamWobble * Math.sin(state.elapsed * 1.45) +
        lvl.beamWobble * 0.55 * Math.cos(state.elapsed * 2.7);

      const targetTorque = tiltInput * 1.65 + b.crystalPos * 0.52 + ambientWobble + overheatTorque;
      b.angVel += targetTorque * dt;
      b.angVel *= Math.pow(0.08, dt); // smooth angular damping
      b.angle = Math.max(-0.38, Math.min(0.38, b.angle + b.angVel * dt));

      // Crystal rolls along the tilted plank
      const slideAccel = Math.sin(b.angle) * lvl.beamGravity;
      b.crystalVel += slideAccel * dt;
      b.crystalVel *= Math.pow(0.45, dt); // surface friction
      b.crystalPos += b.crystalVel * dt;

      if (Math.abs(b.crystalPos) > 0.55) {
        b.wasTilted = true;
      } else if (b.wasTilted && Math.abs(b.crystalPos) < 0.14 && Math.abs(b.crystalVel) < 0.25) {
        b.wasTilted = false;
        sound.playBalanceCenter();
        spawnBurst(b.cx, b.cy - 18, "#5eead4", 10);
      }

      // Collision check with beam end boundaries!
      if (Math.abs(b.crystalPos) >= 1.0) {
        const sideText = b.crystalPos < 0 ? "left" : "right";
        const edgeX = b.cx + Math.cos(b.angle) * (b.halfLen * Math.sign(b.crystalPos));
        const edgeY = b.cy + Math.sin(b.angle) * (b.halfLen * Math.sign(b.crystalPos));
        spawnBurst(edgeX, edgeY, "#f43f5e", 24);
        triggerDefeat(`The Crystal Payload slid off the ${sideText} edge of the balance beam!`);
        return;
      }
    }

    // Calibration hold progress when all zones are simultaneously safe
    if (allSafe) {
      state.holdProgress = Math.min(lvl.holdDuration, state.holdProgress + dt);
      const step = Math.floor((state.holdProgress / lvl.holdDuration) * 5);
      if (step > state.lastLockTickStep && step < 5) {
        state.lastLockTickStep = step;
        sound.playSafeLockTick(state.holdProgress / lvl.holdDuration);
      }
      if (state.holdProgress >= lvl.holdDuration) {
        triggerVictory();
        return;
      }
    } else {
      state.holdProgress = Math.max(0, state.holdProgress - dt * 0.65);
      state.lastLockTickStep = Math.floor((state.holdProgress / lvl.holdDuration) * 5);
    }

    // Particles & Floating Texts
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.y -= 28 * dt;
      ft.life -= dt;
      if (ft.life <= 0) state.floatingTexts.splice(i, 1);
    }

    syncControlDock();
  }

  /* =========================================================================
   * CANVAS RENDERING (Original vector shapes & gradients)
   * ========================================================================= */
  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const rad = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawBackdrop(nowSec) {
    // Jungle night-kiln gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    bgGrad.addColorStop(0, "#05140f");
    bgGrad.addColorStop(0.55, "#0b261c");
    bgGrad.addColorStop(1, "#121a14");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Ambient kiln glow near floor
    const floorGlow = ctx.createRadialGradient(550, 470, 40, 550, 470, 520);
    floorGlow.addColorStop(0, "rgba(251, 146, 60, 0.14)");
    floorGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = floorGlow;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Floating embers
    for (const e of state.bgEmbers) {
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(nowSec * 3 + e.phase);
      ctx.fillStyle = e.hue;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Canopy leaves & hanging vines
    for (const leaf of state.bgLeaves) {
      const sway = Math.sin(nowSec * 1.2 + leaf.phase) * 6;
      ctx.save();
      ctx.translate(leaf.x, 0);
      ctx.fillStyle = "rgba(13, 47, 33, 0.9)";
      ctx.beginPath();
      ctx.moveTo(-28, 0);
      ctx.quadraticCurveTo(sway, leaf.len * 0.7, sway * 1.3, leaf.len);
      ctx.quadraticCurveTo(26 + sway * 0.5, leaf.len * 0.5, 28, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Stone kiln floor & rail track
    const floorGrad = ctx.createLinearGradient(0, 520, 0, LOGICAL_H);
    floorGrad.addColorStop(0, "#1c2d24");
    floorGrad.addColorStop(1, "#0b1410");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 535, LOGICAL_W, 85);

    ctx.strokeStyle = "#8a6728";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(60, 556);
    ctx.lineTo(LOGICAL_W - 60, 556);
    ctx.stroke();

    ctx.strokeStyle = "rgba(250, 204, 21, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(60, 562);
    ctx.lineTo(LOGICAL_W - 60, 562);
    ctx.stroke();
  }

  function drawPredatorEyes(nowSec) {
    const danger = state.predatorDanger;
    const eyeClusters = [
      { x: 64, y: 66, scale: 1.0 },
      { x: 1036, y: 66, scale: 1.0 },
      { x: 52, y: 205, scale: 0.85 },
      { x: 1048, y: 205, scale: 0.85 }
    ];

    const baseVis = 0.08 + danger * 0.92;
    const openness = 0.18 + danger * 0.82;

    for (let i = 0; i < eyeClusters.length; i++) {
      const ec = eyeClusters[i];
      const blink = Math.sin(nowSec * (1.8 + danger * 2) + i * 2.1) > 0.96 ? 0.15 : 1;
      const h = 11 * openness * blink * ec.scale;
      const w = 15 * ec.scale;

      ctx.save();
      ctx.translate(ec.x, ec.y);
      ctx.globalAlpha = baseVis;

      // Subtle camouflaged head silhouette appears as danger rises
      if (danger > 0.35) {
        ctx.fillStyle = `rgba(10, 28, 20, ${(danger - 0.35) * 0.85})`;
        ctx.beginPath();
        ctx.ellipse(0, 2, 34 * ec.scale, 22 * ec.scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const eyeColor = danger > 0.72 ? "#f43f5e" : danger > 0.4 ? "#fb923c" : "#facc15";
      ctx.shadowColor = eyeColor;
      ctx.shadowBlur = 8 + danger * 18;
      ctx.fillStyle = eyeColor;

      // Left & right glowing eyes
      [-16 * ec.scale, 16 * ec.scale].forEach((ex) => {
        ctx.beginPath();
        ctx.ellipse(ex, 0, w * 0.55, Math.max(1.5, h * 0.55), 0, 0, Math.PI * 2);
        ctx.fill();

        // Slit pupil
        ctx.fillStyle = "#070909";
        ctx.beginPath();
        ctx.ellipse(ex, 0, Math.max(1.2, 2.5 * (1 - danger * 0.35)), Math.max(1.2, h * 0.45), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = eyeColor;
      });
      ctx.restore();
    }
  }

  function drawKilnZones(nowSec) {
    for (const z of state.zones) {
      const pigment = PIGMENTS[z.pigmentIndex];
      const selected = z.index === state.selectedZone;
      const x0 = z.x - z.w / 2;
      const y0 = z.y - z.h / 2;

      // Outer stone kiln arch
      ctx.save();
      const archGrad = ctx.createLinearGradient(x0, y0, x0, y0 + z.h);
      archGrad.addColorStop(0, "#243a31");
      archGrad.addColorStop(1, "#121f1a");
      ctx.fillStyle = archGrad;
      drawRoundedRect(x0, y0, z.w, z.h, 24);
      ctx.fill();

      // Selection highlight border
      ctx.lineWidth = selected ? 3.5 : 1.5;
      ctx.strokeStyle = selected ? "#facc15" : z.isSafe ? "#4ade80" : "rgba(154, 219, 179, 0.32)";
      if (selected) {
        ctx.shadowColor = "rgba(250, 204, 21, 0.45)";
        ctx.shadowBlur = 16;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Inner glowing hearth window
      const innerW = z.w - 64;
      const innerH = z.h - 54;
      const innerX = x0 + 16;
      const innerY = y0 + 36;

      const glowGrad = ctx.createRadialGradient(
        innerX + innerW / 2,
        innerY + innerH * 0.65,
        8,
        innerX + innerW / 2,
        innerY + innerH * 0.55,
        innerW * 0.72
      );
      glowGrad.addColorStop(0, pigment.color);
      glowGrad.addColorStop(0.55, pigment.glow);
      glowGrad.addColorStop(1, "rgba(6, 18, 14, 0.92)");
      ctx.fillStyle = glowGrad;
      drawRoundedRect(innerX, innerY, innerW, innerH, 16);
      ctx.fill();

      if (z.flash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${z.flash * 0.35})`;
        drawRoundedRect(innerX, innerY, innerW, innerH, 16);
        ctx.fill();
      }

      // Animated flame/frost plumes inside hearth
      for (let f = 0; f < 3; f++) {
        const fx = innerX + innerW * (0.25 + f * 0.25);
        const wave = Math.sin(nowSec * 5 + f * 1.4 + z.index) * 5;
        const flameH = 26 + z.pigmentIndex * 7;
        ctx.fillStyle = "rgba(255, 255, 255, 0.26)";
        ctx.beginPath();
        ctx.moveTo(fx - 12, innerY + innerH - 6);
        ctx.quadraticCurveTo(fx + wave, innerY + innerH - flameH, fx + 12, innerY + innerH - 6);
        ctx.fill();
      }

      // Zone header & pigment tag
      ctx.fillStyle = "#eefbf3";
      ctx.font = "bold 13px Segoe UI, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`${z.index + 1}. ${z.label}`, x0 + 14, y0 + 22);

      // Active pigment pill inside chamber
      ctx.fillStyle = "rgba(5, 16, 12, 0.72)";
      drawRoundedRect(innerX + 8, innerY + 8, innerW - 16, 26, 8);
      ctx.fill();
      ctx.fillStyle = pigment.color;
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${pigment.name} (${pigment.label})`, innerX + innerW / 2, innerY + 25);

      // Temperature & safe status pill
      const statusColor = z.isSafe ? "#4ade80" : z.temp > z.safeMax ? "#fb923c" : "#38bdf8";
      ctx.fillStyle = "rgba(5, 16, 12, 0.84)";
      drawRoundedRect(innerX + 8, innerY + innerH - 42, innerW - 16, 34, 8);
      ctx.fill();

      ctx.fillStyle = statusColor;
      ctx.font = "bold 15px Segoe UI, sans-serif";
      ctx.fillText(`${Math.round(z.temp)}°C`, innerX + innerW / 2, innerY + innerH - 23);

      ctx.fillStyle = "#9cc4ae";
      ctx.font = "600 10.5px Segoe UI, sans-serif";
      ctx.fillText(`Safe: ${z.safeMin}–${z.safeMax}°C`, innerX + innerW / 2, innerY + innerH - 11);

      // Right-side Vertical Thermometer Gauge
      const barX = x0 + z.w - 34;
      const barY = y0 + 36;
      const barW = 18;
      const barH = innerH;
      const minScale = 120;
      const maxScale = 520;

      ctx.fillStyle = "#081410";
      drawRoundedRect(barX, barY, barW, barH, 9);
      ctx.fill();

      // Safe target band highlight on thermometer
      const safeTopRatio = 1 - Math.min(1, Math.max(0, (z.safeMax - minScale) / (maxScale - minScale)));
      const safeBotRatio = 1 - Math.min(1, Math.max(0, (z.safeMin - minScale) / (maxScale - minScale)));
      const bandY = barY + safeTopRatio * barH;
      const bandH = Math.max(8, (safeBotRatio - safeTopRatio) * barH);
      ctx.fillStyle = "rgba(74, 222, 128, 0.35)";
      ctx.fillRect(barX + 2, bandY, barW - 4, bandH);
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(barX + 1, bandY, barW - 2, bandH);

      // Current mercury fill
      const tempRatio = Math.min(1, Math.max(0, (z.temp - minScale) / (maxScale - minScale)));
      const fillH = tempRatio * (barH - 4);
      ctx.fillStyle = statusColor;
      drawRoundedRect(barX + 4, barY + barH - 2 - fillH, barW - 8, fillH, 5);
      ctx.fill();

      // Indicator needle tick
      const needleY = barY + (1 - tempRatio) * barH;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(barX - 3, needleY - 1.5, barW + 6, 3);

      // Selection badge
      if (selected) {
        ctx.fillStyle = "#facc15";
        drawRoundedRect(z.x - 42, y0 - 12, 84, 20, 999);
        ctx.fill();
        ctx.fillStyle = "#07140f";
        ctx.font = "800 10.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("SELECTED", z.x, y0 + 1.5);
      }

      ctx.restore();
    }
  }

  function drawFragileCores() {
    for (const c of state.cores) {
      const z = state.zones[c.zoneIndex];
      const jx = c.jitter ? (Math.random() - 0.5) * c.jitter : 0;
      const jy = c.jitter ? (Math.random() - 0.5) * c.jitter : 0;
      const cx = c.x + jx;
      const cy = c.y + jy;

      // Heat tether line from kiln chamber to fragile core
      ctx.strokeStyle = z.temp > z.safeMax ? "rgba(251, 146, 60, 0.48)" : "rgba(154, 219, 179, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(c.x, z.y - z.h / 2 + 4);
      ctx.lineTo(c.x, c.y + c.r + 4);
      ctx.stroke();
      ctx.setLineDash([]);

      const ratio = Math.min(1, Math.max(0, c.temp / c.meltTemp));
      const coreColor = ratio > 0.85 ? "#f43f5e" : ratio > 0.7 ? "#fb923c" : "#38bdf8";

      ctx.save();
      // Outer cradle ring
      ctx.strokeStyle = "#c9973b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, c.r + 5, 0, Math.PI * 2);
      ctx.stroke();

      // Core sphere gradient
      const grad = ctx.createRadialGradient(cx - 5, cy - 6, 3, cx, cy, c.r);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.45, coreColor);
      grad.addColorStop(1, "#1e293b");
      ctx.fillStyle = grad;
      if (ratio > 0.78) {
        ctx.shadowColor = coreColor;
        ctx.shadowBlur = 16;
      }
      ctx.beginPath();
      ctx.arc(cx, cy, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Warning cracks if close to melting
      if (ratio > 0.68) {
        ctx.strokeStyle = "#fff1f2";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy - 8);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + 9, cy - 4);
        if (ratio > 0.84) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx - 5, cy + 12);
        }
        ctx.stroke();
      }

      // Core label & melt temp
      ctx.fillStyle = "rgba(5, 16, 12, 0.84)";
      drawRoundedRect(c.x - 45, c.y - c.r - 28, 90, 20, 7);
      ctx.fill();
      ctx.fillStyle = ratio > 0.85 ? "#fda4af" : "#eefbf3";
      ctx.font = "bold 10.5px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${Math.round(c.temp)}° / ${c.meltTemp}°`, c.x, c.y - c.r - 14);

      ctx.fillStyle = "#9cc4ae";
      ctx.font = "600 10px Segoe UI, sans-serif";
      ctx.fillText(c.name, c.x, c.y + c.r + 17);
      ctx.restore();
    }
  }

  function drawBalanceBeam(nowSec) {
    const b = state.beam;
    if (!b.enabled) {
      // Subtle parked banner in Tutorial Level 1
      ctx.save();
      ctx.fillStyle = "rgba(11, 31, 24, 0.72)";
      ctx.strokeStyle = "rgba(154, 219, 179, 0.2)";
      ctx.lineWidth = 1.5;
      drawRoundedRect(b.cx - 150, b.cy - 22, 300, 34, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#9cc4ae";
      ctx.font = "600 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Crystal Balance Beam unlocks in Level 2", b.cx, b.cy - 1);
      ctx.restore();
      return;
    }

    ctx.save();
    // Central brass fulcrum stand
    ctx.fillStyle = "#8a6728";
    ctx.beginPath();
    ctx.moveTo(b.cx - 22, b.cy + 34);
    ctx.lineTo(b.cx, b.cy + 4);
    ctx.lineTo(b.cx + 22, b.cy + 34);
    ctx.closePath();
    ctx.fill();

    // Tilting Beam
    ctx.translate(b.cx, b.cy);
    ctx.rotate(b.angle);

    const beamGrad = ctx.createLinearGradient(-b.halfLen, -7, b.halfLen, 7);
    beamGrad.addColorStop(0, "#a16207");
    beamGrad.addColorStop(0.5, "#facc15");
    beamGrad.addColorStop(1, "#a16207");
    ctx.fillStyle = beamGrad;
    drawRoundedRect(-b.halfLen, -7, b.halfLen * 2, 14, 7);
    ctx.fill();

    // Center sweet-spot marker
    ctx.fillStyle = "rgba(74, 222, 128, 0.48)";
    ctx.fillRect(-26, -7, 52, 14);

    // Danger edge markers
    ctx.fillStyle = "rgba(244, 63, 94, 0.75)";
    ctx.fillRect(-b.halfLen, -7, 16, 14);
    ctx.fillRect(b.halfLen - 16, -7, 16, 14);

    // Crystal Payload sliding on beam
    const crystalX = b.crystalPos * (b.halfLen - 16);
    const crystalDanger = Math.abs(b.crystalPos) > 0.72;
    ctx.save();
    ctx.translate(crystalX, -22);
    ctx.rotate(Math.sin(nowSec * 3) * 0.08);
    ctx.shadowColor = crystalDanger ? "#f43f5e" : "#2dd4bf";
    ctx.shadowBlur = crystalDanger ? 20 : 14;

    const cGrad = ctx.createLinearGradient(-14, -18, 14, 18);
    cGrad.addColorStop(0, "#ffffff");
    cGrad.addColorStop(0.45, crystalDanger ? "#fb7185" : "#5eead4");
    cGrad.addColorStop(1, "#8b5cf6");
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(15, 0);
    ctx.lineTo(0, 16);
    ctx.lineTo(-15, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Beam helper label
    ctx.fillStyle = Math.abs(b.crystalPos) > 0.72 ? "#fda4af" : "#9cc4ae";
    ctx.font = "700 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      Math.abs(b.crystalPos) > 0.72 ? "⚠ TILT! Balance with A/D or ◀/▶" : "Crystal Beam: Balance with A / D (◀ / ▶)",
      b.cx,
      b.cy + 50
    );
  }

  function drawChameleonVehicle() {
    const v = state.vehicle;
    const pColor = v.pigmentColor;

    ctx.save();
    ctx.translate(v.x, v.y);

    // Coiled Chameleon Tail
    ctx.strokeStyle = pColor;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(-34, -12, 12, Math.PI * 0.3, Math.PI * 2.1);
    ctx.stroke();

    // Chameleon Rover Body
    const bodyGrad = ctx.createLinearGradient(-32, -32, 32, 0);
    bodyGrad.addColorStop(0, "#134e4a");
    bodyGrad.addColorStop(0.55, pColor);
    bodyGrad.addColorStop(1, "#c9973b");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, -14, 34, 17, 0, Math.PI, 0);
    ctx.lineTo(34, -4);
    ctx.lineTo(-34, -4);
    ctx.closePath();
    ctx.fill();

    // Brass chassis frame
    ctx.fillStyle = "#b4832c";
    drawRoundedRect(-36, -6, 72, 10, 5);
    ctx.fill();

    // Rotating Pyrometer Prism Turret
    ctx.save();
    ctx.translate(4, -26);
    ctx.rotate(v.turretAngle + Math.PI / 2);
    const kick = v.recoil * 5;
    ctx.fillStyle = "#e2e8f0";
    drawRoundedRect(-5, -18 + kick, 10, 18, 4);
    ctx.fill();
    ctx.fillStyle = pColor;
    ctx.beginPath();
    ctx.arc(0, -18 + kick, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Chameleon Eye Dome
    ctx.fillStyle = "#eefbf3";
    ctx.beginPath();
    ctx.arc(20, -17, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#07140f";
    ctx.beginPath();
    ctx.arc(22, -17, 3, 0, Math.PI * 2);
    ctx.fill();

    // Treaded Wheels
    [-22, 0, 22].forEach((wx) => {
      ctx.save();
      ctx.translate(wx, 6);
      ctx.rotate(v.wheelAngle);
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#c9973b";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
      ctx.stroke();
      ctx.restore();
    });

    ctx.restore();
  }

  function drawProjectilesAndEffects() {
    // Pigment orb projectiles
    for (const p of state.projectiles) {
      ctx.save();
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 16;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Burst & thermal particles
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating time/pigment popups
    for (const ft of state.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.fillStyle = ft.color;
      ctx.font = "bold 14px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function drawCalibrationAndTutorial() {
    const lvl = LEVELS[state.levelIndex];

    // Calibration lock progress bar (bottom-center above vehicle rail)
    if (state.holdProgress > 0) {
      const pct = Math.min(1, state.holdProgress / lvl.holdDuration);
      ctx.save();
      ctx.fillStyle = "rgba(5, 16, 12, 0.86)";
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 2;
      drawRoundedRect(LOGICAL_W / 2 - 160, 456, 320, 26, 13);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#4ade80";
      drawRoundedRect(LOGICAL_W / 2 - 156, 460, Math.max(12, 312 * pct), 18, 9);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`CALIBRATING KILN: ${Math.round(pct * 100)}%`, LOGICAL_W / 2, 473);
      ctx.restore();
    }

    // Guided tutorial banner in Level 1
    if (lvl.id === 1 && state.screen === "playing") {
      let tip = "";
      if (!state.tutorialFlags.selectedZone) {
        tip = "Step 1: Click the Center Hearth (or press 1) to focus your pyrometer.";
      } else if (!state.tutorialFlags.shiftedPigment) {
        tip = "Step 2: Shift to Cryo Teal or Moss Mint (click below or press S / ↓) to cool the kiln!";
      } else if (!state.zones[0].isSafe) {
        tip = "Step 3: Bring the temperature into 280–340°C while keeping Spore Pod below 435°C. (R restarts anytime)";
      } else {
        tip = "Great! Hold inside the green Safe Zone for 2 seconds to finish calibration!";
      }

      ctx.save();
      ctx.fillStyle = "rgba(7, 23, 18, 0.86)";
      ctx.strokeStyle = "rgba(45, 212, 191, 0.65)";
      ctx.lineWidth = 1.5;
      drawRoundedRect(LOGICAL_W / 2 - 330, 14, 660, 34, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#5eead4";
      ctx.font = "700 13px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(tip, LOGICAL_W / 2, 35);
      ctx.restore();
    }
  }

  function renderScene() {
    const nowSec = performance.now() * 0.001;
    drawBackdrop(nowSec);
    drawPredatorEyes(nowSec);
    drawKilnZones(nowSec);
    drawFragileCores();
    drawBalanceBeam(nowSec);
    drawChameleonVehicle();
    drawProjectilesAndEffects();
    drawCalibrationAndTutorial();
  }

  /* =========================================================================
   * POINTER HIT-TESTING & RESPONSIVE CANVAS SCALING
   * ========================================================================= */
  function resizeCanvas() {
    const wrap = canvas.parentElement;
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const aspect = LOGICAL_W / LOGICAL_H;

    let drawW = rect.width;
    let drawH = rect.width / aspect;
    if (drawH > rect.height) {
      drawH = rect.height;
      drawW = drawH * aspect;
    }

    canvas.style.width = `${Math.floor(drawW)}px`;
    canvas.style.height = `${Math.floor(drawH)}px`;
    canvas.width = Math.floor(LOGICAL_W * dpr);
    canvas.height = Math.floor(LOGICAL_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function clientToLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((clientY - rect.top) / rect.height) * LOGICAL_H
    };
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (state.screen !== "playing") return;
    const pt = clientToLogical(e.clientX, e.clientY);

    // Hit-test balance beam area if active (allows direct touch/mouse tilting!)
    if (state.beam.enabled && pt.y < 165 && Math.abs(pt.x - state.beam.cx) < 250) {
      input.pointerTilt = pt.x < state.beam.cx ? -1 : 1;
      syncControlDock();
      return;
    }

    // Hit-test kiln zones
    for (const z of state.zones) {
      if (
        pt.x >= z.x - z.w / 2 &&
        pt.x <= z.x + z.w / 2 &&
        pt.y >= z.y - z.h / 2 &&
        pt.y <= z.y + z.h / 2
      ) {
        selectZone(z.index);
        return;
      }
    }
  });

  window.addEventListener("pointerup", () => {
    if (input.pointerTilt !== 0) {
      input.pointerTilt = 0;
      syncControlDock();
    }
  });

  /* =========================================================================
   * KEYBOARD & BUTTON EVENT BINDINGS
   * ========================================================================= */
  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      e.preventDefault();
    }

    if (key === "m") {
      toggleMute();
      return;
    }
    if (key === "r" && state.screen !== "title") {
      startLevel(state.levelIndex);
      return;
    }
    if (key === "escape" && state.screen !== "title") {
      showTitleScreen();
      return;
    }

    if (state.screen === "victory" && (key === "enter" || key === " ")) {
      if (state.levelIndex + 1 < LEVELS.length) {
        startLevel(state.levelIndex + 1);
      } else {
        showTitleScreen();
      }
      return;
    }
    if (state.screen === "defeat" && (key === "enter" || key === " ")) {
      startLevel(state.levelIndex);
      return;
    }

    if (state.screen !== "playing") return;

    if (key === "1") selectZone(0);
    else if (key === "2") selectZone(1);
    else if (key === "3") selectZone(2);
    else if (key === "tab") {
      e.preventDefault();
      selectZone((state.selectedZone + 1) % state.zones.length);
    } else if (key === "w" || key === "arrowup" || key === "e") {
      shiftSelectedPigment(1);
    } else if (key === "s" || key === "arrowdown" || key === "q") {
      shiftSelectedPigment(-1);
    } else if (key === "a" || key === "arrowleft") {
      input.tiltLeft = true;
      syncControlDock();
    } else if (key === "d" || key === "arrowright") {
      input.tiltRight = true;
      syncControlDock();
    }
  });

  window.addEventListener("keyup", (e) => {
    const key = e.key.toLowerCase();
    if (key === "a" || key === "arrowleft") {
      input.tiltLeft = false;
      syncControlDock();
    } else if (key === "d" || key === "arrowright") {
      input.tiltRight = false;
      syncControlDock();
    }
  });

  zoneButtons.forEach((btn) => {
    btn.addEventListener("click", () => selectZone(Number(btn.dataset.zone)));
  });

  btnCooler.addEventListener("click", () => shiftSelectedPigment(-1));
  btnWarmer.addEventListener("click", () => shiftSelectedPigment(1));

  function bindHoldTilt(btn, dir) {
    const start = (e) => {
      e.preventDefault();
      input.pointerTilt = dir;
      syncControlDock();
    };
    const end = () => {
      if (input.pointerTilt === dir) {
        input.pointerTilt = 0;
        syncControlDock();
      }
    };
    btn.addEventListener("pointerdown", start);
    btn.addEventListener("pointerup", end);
    btn.addEventListener("pointerleave", end);
    btn.addEventListener("pointercancel", end);
  }

  bindHoldTilt(btnTiltLeft, -1);
  bindHoldTilt(btnTiltRight, 1);

  btnMute.addEventListener("click", toggleMute);
  btnTitleMute.addEventListener("click", toggleMute);
  btnRestart.addEventListener("click", () => {
    if (state.screen !== "title") startLevel(state.levelIndex);
  });
  btnMenu.addEventListener("click", showTitleScreen);

  btnResultNext.addEventListener("click", () => {
    if (state.levelIndex + 1 < LEVELS.length) {
      startLevel(state.levelIndex + 1);
    }
  });
  btnResultRetry.addEventListener("click", () => startLevel(state.levelIndex));
  btnResultMenu.addEventListener("click", showTitleScreen);

  btnResetSave.addEventListener("click", () => {
    saveData = { unlockedLevel: 1, bestTimes: {}, muted: sound.muted };
    writeSave(saveData);
    renderLevelCards();
  });

  window.addEventListener("resize", resizeCanvas);

  /* =========================================================================
   * MAIN LOOP
   * ========================================================================= */
  let lastFrame = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    updateSimulation(dt);
    if (state.screen === "playing") updateHUD();
    renderScene();
    requestAnimationFrame(frame);
  }

  // Boot
  buildPigmentButtons();
  updateMuteUI();
  renderLevelCards();
  syncControlDock();
  resizeCanvas();
  // Initialize preview state behind title screen
  state.zones = LEVELS[0].zones.map((z, i) => ({
    index: i,
    label: z.label,
    x: z.x,
    y: 350,
    w: 260,
    h: 175,
    temp: z.startTemp,
    safeMin: z.safeMin,
    safeMax: z.safeMax,
    pigmentIndex: z.startPigment,
    isSafe: false,
    flash: 0
  }));
  requestAnimationFrame(frame);
})();
