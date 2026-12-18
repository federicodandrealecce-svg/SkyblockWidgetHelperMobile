(function () {
  "use strict";

  const W = window.SBWidget || {};
  const escapeHtml = W.escapeHtml || ((s) => String(s == null ? "" : s));

  function isPersona5() {
    if (window.SBWidget && typeof window.SBWidget.getMenuVariant === "function") {
      return window.SBWidget.getMenuVariant() === "persona5";
    }
    return !!(rootEl && rootEl.classList.contains("variant-p5"));
  }

  function playSfx(kind) {
    if (window.SBWidget && typeof window.SBWidget.playSound === "function") {
      let resolvedKind = kind;
      if (isPersona5() && typeof kind === "string" && kind.startsWith("p3")) {
        resolvedKind = "p5" + kind.slice(2);
      }
      window.SBWidget.playSound(resolvedKind);
    }
  }

  function isReducedMotion() {
    return document.body.classList.contains("reduce-motion");
  }

  // ==========================================================================
  // Section Registry (7 Live Widget Sections)
  // ==========================================================================
  const SECTIONS = [
    {
      key: "dailies",
      num: "01",
      label: "DAILY QUESTS",
      shortLabel: "Dailies",
      wmTop: "SKYBLOCK",
      wmBot: "DAILIES",
      p5Sub: "DAILY TRACKER // v4.10",
      p5CardTitle: "SKYBLOCK DAILIES",
      p5Banner: "DAILIES",
      desc: "Live checklist, island filters, progress bar & one-click /warp commands."
    },
    {
      key: "profile",
      num: "02",
      label: "PLAYER PROFILE",
      shortLabel: "Profile",
      wmTop: "PLAYER",
      wmBot: "PROFILE",
      p5Sub: "HYPIXEL API v2 // v4.10",
      p5CardTitle: "PLAYER PROFILE",
      p5Banner: "PROFILE",
      desc: "Hypixel API v2 Stats, Skills, Networth, HOTM/HOTF, Slayers, Dungeons, Accessories & Attribute Shards."
    },
    {
      key: "ah",
      num: "03",
      label: "AUCTION HOUSE",
      shortLabel: "Auctions",
      wmTop: "AUCTION",
      wmBot: "HOUSE",
      p5Sub: "LBIN & LORE // v4.10",
      p5CardTitle: "AUCTION HOUSE",
      p5Banner: "AUCTIONS",
      desc: "Live Auction House search, LBIN tracking, Minecraft item lore tooltips & Watchlist."
    },
    {
      key: "bazaar",
      num: "04",
      label: "BAZAAR",
      shortLabel: "Bazaar",
      wmTop: "MARKET",
      wmBot: "BAZAAR",
      p5Sub: "INSTA SPREADS // v4.10",
      p5CardTitle: "BAZAAR MARKET",
      p5Banner: "BAZAAR",
      desc: "Live Bazaar spreads, Insta-Buy/Sell margins, order volumes & Watchlist."
    },
    {
      key: "misc",
      num: "05",
      label: "MISC",
      shortLabel: "Misc",
      wmTop: "TOOLS &",
      wmBot: "MISC",
      p5Sub: "EVENTS & SHARDS // v4.10",
      p5CardTitle: "MISC & EVENTS",
      p5Banner: "MISC",
      desc: "Active Mayor & SkyBlock Events, Session Grind & RNG Tracker, and Attribute Shard Search & Fusion Finder."
    },
    {
      key: "progression",
      num: "06",
      label: "PROGRESSION",
      shortLabel: "Progress",
      wmTop: "STAGE",
      wmBot: "GUIDE",
      p5Sub: "STAGE ROADMAP // v4.10",
      p5CardTitle: "STAGE GUIDE",
      p5Banner: "PROGRESS",
      desc: "SkyBlock Stage Tracker, personalized milestone checklist & market quick-jumps."
    },
    {
      key: "settings",
      num: "07",
      label: "AUTOMATION & SETTINGS",
      shortLabel: "System",
      wmTop: "WIDGET",
      wmBot: "SYSTEM",
      p5Sub: "AUTO & AUDIO // v4.10",
      p5CardTitle: "WIDGET SYSTEM",
      p5Banner: "SYSTEM",
      desc: "Daily streak heatmap, Minecraft latest.log watcher, Profile API sync, Display & Sound."
    }
  ];

  const SECTION_MAP = {};
  SECTIONS.forEach((s, i) => { SECTION_MAP[s.key] = { ...s, index: i }; });

  // ==========================================================================
  // Runtime State
  // ==========================================================================
  let isOpen = false;
  let isClosing = false;
  let overlayMode = false;
  let activeIndex = 0;
  let activeSection = null;
  let rafId = null;
  let lastFrameMs = 0;
  let openAnimStart = 0;
  let closeAnimStart = 0;
  let closeTimer = null;
  let mouseNormX = 0;
  let mouseNormY = 0;
  let hudInterval = null;
  let portaledRecords = [];

  // Cached DOM references (populated on init)
  let rootEl, bgCanvas, bgCtx, charCanvas, charCtx, rippleEl;
  let wmTopEl, wmBotEl, menuListEl, menuTrackEl, cursorEl;
  let descTitleEl, descTextEl, sectionViewEl, sectionHostEl;
  let sectionTitleEl, sectionSubEl, sectionQuickNavEl;
  let playerTagEl, charNameEl, charMetaEl;
  let charStageEl, charCaptionEl;
  let prevProfileBtnEl, nextProfileBtnEl, presetPillEl;
  let isSwitchingPreset = false;
  let charSlideSeq = 0;
  let activeCharGhostEl = null;
  let charGhostTimer = null;
  let charEnterTimer = null;
  let hudSbDateEl, hudMayorEl, hudClockEl, hudResetEl, hudStreakEl, hudProgressEl;
  let p5BigIndexEl, p5BottomStatEl, p5TopRightSubEl, p5TopRightTitleEl, p5CommandBannerEl, p5CmdShadowEl, p5CmdTextEl;

  // ==========================================================================
  // Procedural P3R Underwater Canvas Engine
  // ==========================================================================
  const bgState = {
    w: 1280,
    h: 720,
    bubbles: [],
    shards: [],
    p5RedParticles: [],
    p5Stars: [],
    ripples: [],
    time: 0
  };

  function seedBgParticles() {
    bgState.bubbles = [];
    for (let i = 0; i < 42; i++) {
      bgState.bubbles.push({
        x: Math.random(),
        y: Math.random(),
        r: 2 + Math.random() * 11,
        vy: 0.015 + Math.random() * 0.045,
        wobbleAmp: 0.004 + Math.random() * 0.012,
        wobbleFreq: 0.8 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.14 + Math.random() * 0.34
      });
    }
    bgState.shards = [];
    for (let i = 0; i < 24; i++) {
      bgState.shards.push({
        x: Math.random(),
        y: Math.random(),
        size: 10 + Math.random() * 32,
        vx: -0.008 + Math.random() * 0.016,
        vy: -0.012 - Math.random() * 0.025,
        rot: Math.random() * Math.PI * 2,
        vrot: (-0.4 + Math.random() * 0.8),
        kind: i % 3,
        alpha: 0.08 + Math.random() * 0.2
      });
    }
    // Persona 5 left crimson field: abstract floating particles (diamonds, shards, soft crimson motes)
    bgState.p5RedParticles = [];
    for (let i = 0; i < 46; i++) {
      bgState.p5RedParticles.push({
        x: Math.random() * 0.48,
        y: Math.random(),
        size: 3.5 + Math.random() * 14,
        vx: -0.004 + Math.random() * 0.011,
        vy: -0.010 - Math.random() * 0.024,
        rot: Math.random() * Math.PI * 2,
        vrot: -0.45 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        wobbleAmp: 0.004 + Math.random() * 0.012,
        wobbleFreq: 0.6 + Math.random() * 1.4,
        kind: i % 4, // 0=soft bokeh glow, 1=tilted diamond, 2=razor slash shard, 3=ring dot
        alpha: 0.14 + Math.random() * 0.34
      });
    }
    // Persona 5 right B&W starburst field: soft-animated iconic Persona 5 styled 5-point stars
    bgState.p5Stars = [];
    for (let i = 0; i < 28; i++) {
      const layer = i % 3; // 0=large bold hero star, 1=medium star, 2=small crisp accent star
      const baseSize = layer === 0 ? (26 + Math.random() * 24) : layer === 1 ? (14 + Math.random() * 14) : (7 + Math.random() * 8);
      bgState.p5Stars.push({
        x: 0.32 + Math.random() * 0.67,
        y: 0.04 + Math.random() * 0.92,
        size: baseSize,
        vx: -0.003 + Math.random() * 0.006,
        vy: -0.006 - Math.random() * 0.011,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.28),
        phase: Math.random() * Math.PI * 2,
        driftAmpX: 0.005 + Math.random() * 0.010,
        driftAmpY: 0.006 + Math.random() * 0.012,
        driftFreq: 0.45 + Math.random() * 0.75,
        pulseFreq: 0.9 + Math.random() * 1.4,
        style: i % 4, // 0=white fill + thick black ink border, 1=black fill + crisp white border, 2=double crimson/white P5 star, 3=hollow graphic star
        alpha: layer === 0 ? (0.72 + Math.random() * 0.22) : (0.58 + Math.random() * 0.34)
      });
    }
  }

  function spawnCanvasRipple(nx = 0.32, ny = 0.44, strong = false) {
    bgState.ripples.push({
      x: nx,
      y: ny,
      r: 12,
      maxR: Math.max(bgState.w, bgState.h) * (strong ? 0.85 : 0.48),
      speed: strong ? 760 : 480,
      alpha: strong ? 0.55 : 0.32,
      double: strong
    });
    if (bgState.ripples.length > 8) bgState.ripples.shift();
  }

  function triggerWaterRippleOverlay() {
    if (!rippleEl || isReducedMotion()) return;
    rippleEl.classList.remove("pulse");
    void rippleEl.offsetWidth;
    rippleEl.classList.add("pulse");
  }

  function resizeCanvases() {
    if (!bgCanvas || !charCanvas) return;
    const rawDpr = window.devicePixelRatio || 1;
    const bgDpr = Math.min(rawDpr, 1.25);
    const charDpr = Math.min(rawDpr, 1.5);
    bgState.w = window.innerWidth || 1280;
    bgState.h = window.innerHeight || 720;
    bgCanvas.width = Math.round(bgState.w * bgDpr);
    bgCanvas.height = Math.round(bgState.h * bgDpr);
    bgCtx.setTransform(bgDpr, 0, 0, bgDpr, 0, 0);

    const rect = charCanvas.getBoundingClientRect();
    const cw = Math.max(200, Math.round(rect.width || window.innerWidth * 0.43));
    const ch = Math.max(200, Math.round(rect.height || window.innerHeight * 0.80));
    charCanvas.width = Math.round(cw * charDpr);
    charCanvas.height = Math.round(ch * charDpr);
    charCtx.setTransform(charDpr, 0, 0, charDpr, 0, 0);
  }

  function releaseCanvases() {
    if (bgCanvas && (bgCanvas.width !== 1 || bgCanvas.height !== 1)) {
      bgCanvas.width = 1;
      bgCanvas.height = 1;
    }
    if (charCanvas && (charCanvas.width !== 1 || charCanvas.height !== 1)) {
      charCanvas.width = 1;
      charCanvas.height = 1;
    }
  }

  function drawUnderwaterBg(dt) {
    if (!bgCtx) return;
    const w = bgState.w;
    const h = bgState.h;
    const motion = !isReducedMotion();
    if (motion) bgState.time += dt;
    const t = bgState.time;

    bgCtx.clearRect(0, 0, w, h);

    // 1. Diagonal P3R underwater light shafts from top-left
    bgCtx.save();
    for (let i = 0; i < 5; i++) {
      const baseX = w * (0.08 + i * 0.19) + Math.sin(t * 0.45 + i * 1.4) * 28;
      const shaftW = 90 + (i % 2) * 75;
      const grad = bgCtx.createLinearGradient(baseX, 0, baseX + 180, h * 0.92);
      grad.addColorStop(0, "rgba(119, 254, 252, 0.12)");
      grad.addColorStop(0.45, "rgba(22, 207, 251, 0.05)");
      grad.addColorStop(1, "rgba(22, 207, 251, 0)");
      bgCtx.fillStyle = grad;
      bgCtx.beginPath();
      bgCtx.moveTo(baseX, -20);
      bgCtx.lineTo(baseX + shaftW, -20);
      bgCtx.lineTo(baseX + shaftW + 240, h + 20);
      bgCtx.lineTo(baseX + 130, h + 20);
      bgCtx.closePath();
      bgCtx.fill();
    }
    bgCtx.restore();

    // 2. Subtle animated caustic wave ribbons
    bgCtx.save();
    bgCtx.lineWidth = 2;
    for (let band = 0; band < 3; band++) {
      const baseY = h * (0.22 + band * 0.28);
      bgCtx.strokeStyle = band === 1 ? "rgba(119, 254, 252, 0.09)" : "rgba(22, 207, 251, 0.07)";
      bgCtx.beginPath();
      for (let x = 0; x <= w; x += 36) {
        const y = baseY
          + Math.sin(x * 0.0055 + t * (0.9 + band * 0.25) + band * 2) * 22
          + Math.cos(x * 0.011 - t * 0.65) * 10;
        if (x === 0) bgCtx.moveTo(x, y);
        else bgCtx.lineTo(x, y);
      }
      bgCtx.stroke();
    }
    bgCtx.restore();

    // 3. Geometric cyan/magenta/white P3R shards
    bgCtx.save();
    for (const s of bgState.shards) {
      if (motion) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.rot += s.vrot * dt;
        if (s.y < -0.08) { s.y = 1.08; s.x = Math.random(); }
        if (s.x < -0.08) s.x = 1.08;
        if (s.x > 1.08) s.x = -0.08;
      }
      const px = s.x * w + mouseNormX * -14;
      const py = s.y * h + mouseNormY * -10;
      bgCtx.save();
      bgCtx.translate(px, py);
      bgCtx.rotate(s.rot);
      bgCtx.fillStyle = s.kind === 0
        ? `rgba(119, 254, 252, ${s.alpha})`
        : s.kind === 1
          ? `rgba(22, 207, 251, ${s.alpha * 0.9})`
          : `rgba(255, 255, 255, ${s.alpha * 0.75})`;
      bgCtx.beginPath();
      if (s.kind === 0) {
        bgCtx.moveTo(0, -s.size * 0.6);
        bgCtx.lineTo(s.size * 0.55, s.size * 0.45);
        bgCtx.lineTo(-s.size * 0.45, s.size * 0.25);
      } else {
        bgCtx.moveTo(-s.size * 0.5, -s.size * 0.22);
        bgCtx.lineTo(s.size * 0.5, -s.size * 0.35);
        bgCtx.lineTo(s.size * 0.35, s.size * 0.25);
        bgCtx.lineTo(-s.size * 0.65, s.size * 0.35);
      }
      bgCtx.closePath();
      bgCtx.fill();
      bgCtx.restore();
    }
    bgCtx.restore();

    // 4. Rising bubbles with crisp highlight rim
    bgCtx.save();
    for (const b of bgState.bubbles) {
      if (motion) {
        b.y -= b.vy * dt;
        if (b.y < -0.06) {
          b.y = 1.06;
          b.x = Math.random();
        }
      }
      const bx = (b.x + Math.sin(t * b.wobbleFreq + b.phase) * b.wobbleAmp) * w + mouseNormX * 10;
      const by = b.y * h;
      bgCtx.strokeStyle = `rgba(186, 230, 253, ${b.alpha})`;
      bgCtx.fillStyle = `rgba(119, 254, 252, ${b.alpha * 0.18})`;
      bgCtx.lineWidth = 1.25;
      bgCtx.beginPath();
      bgCtx.arc(bx, by, b.r, 0, Math.PI * 2);
      bgCtx.fill();
      bgCtx.stroke();

      if (b.r > 4.5) {
        bgCtx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, b.alpha * 1.4)})`;
        bgCtx.beginPath();
        bgCtx.arc(bx - b.r * 0.34, by - b.r * 0.34, b.r * 0.22, 0, Math.PI * 2);
        bgCtx.fill();
      }
    }
    bgCtx.restore();

    // 5. Expanding double-circle water ripples
    bgCtx.save();
    for (let i = bgState.ripples.length - 1; i >= 0; i--) {
      const rp = bgState.ripples[i];
      if (motion) rp.r += rp.speed * dt;
      const progress = rp.r / rp.maxR;
      if (progress >= 1) {
        bgState.ripples.splice(i, 1);
        continue;
      }
      const a = rp.alpha * (1 - progress);
      const cx = rp.x * w;
      const cy = rp.y * h;
      bgCtx.strokeStyle = `rgba(119, 254, 252, ${a})`;
      bgCtx.lineWidth = 3 * (1 - progress * 0.5);
      bgCtx.beginPath();
      bgCtx.arc(cx, cy, rp.r, 0, Math.PI * 2);
      bgCtx.stroke();

      if (rp.double && rp.r > 32) {
        bgCtx.strokeStyle = `rgba(255, 255, 255, ${a * 0.7})`;
        bgCtx.lineWidth = 1.8;
        bgCtx.beginPath();
        bgCtx.arc(cx, cy, rp.r * 0.76, 0, Math.PI * 2);
        bgCtx.stroke();
      }
    }
    bgCtx.restore();
  }

  // ==========================================================================
  // Procedural Persona 5 Royal Split Canvas Engine (v4.2)
  // - Left crimson field: soft floating abstract geometric particles (no glove)
  // - Right B&W starburst field: gently animated Persona 5 styled 5-point stars
  // - Zero mouse-pointer parallax in Persona 5 mode
  // ==========================================================================
  function traceP5Star(ctx, outerR, innerR) {
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const ang = -Math.PI / 2 + (k * Math.PI) / 5;
      // Slight P5 comic asymmetry on tips for authentic hand-cut silhouette
      const asym = k % 2 === 0 ? (k === 0 || k === 4 ? 1.07 : 0.96) : 1.0;
      const rad = (k % 2 === 0 ? outerR : innerR) * asym;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawPersona5Bg(dt) {
    if (!bgCtx) return;
    const w = bgState.w;
    const h = bgState.h;
    const motion = !isReducedMotion();
    if (motion) bgState.time += dt;
    const t = bgState.time;

    bgCtx.clearRect(0, 0, w, h);

    // Diagonal split boundary matching .p5-starburst-field clip-path: (46% top -> 24% bottom)
    const topSplitX = w * 0.46;
    const botSplitX = w * 0.24;

    // ------------------------------------------------------------------
    // 1. LEFT CRIMSON FIELD: Abstract Floating Particles & Soft Depth
    // ------------------------------------------------------------------
    bgCtx.save();
    bgCtx.beginPath();
    bgCtx.moveTo(0, 0);
    bgCtx.lineTo(topSplitX, 0);
    bgCtx.lineTo(botSplitX, h);
    bgCtx.lineTo(0, h);
    bgCtx.closePath();
    bgCtx.clip();

    // Subtle animated crimson light bands for gradient depth
    for (let i = 0; i < 3; i++) {
      const sway = Math.sin(t * (0.32 + i * 0.09) + i * 2.1) * 26;
      const bx = w * (0.04 + i * 0.14) + sway;
      const rw = 52 + i * 28;
      const skew = 210 + i * 40;
      bgCtx.fillStyle = i % 2 === 0 ? "rgba(255, 92, 102, 0.11)" : "rgba(54, 0, 6, 0.22)";
      bgCtx.beginPath();
      bgCtx.moveTo(bx, -20);
      bgCtx.lineTo(bx + rw, -20);
      bgCtx.lineTo(bx + rw - skew, h + 20);
      bgCtx.lineTo(bx - skew, h + 20);
      bgCtx.closePath();
      bgCtx.fill();
    }

    // Floating abstract particles (soft motes, angled diamonds, razor ink/white shards, subtle rings)
    for (const p of bgState.p5RedParticles) {
      if (motion) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        if (p.y < -0.06) { p.y = 1.06; p.x = Math.random() * 0.46; }
        if (p.x < -0.05) p.x = 0.46;
        if (p.x > 0.50) p.x = -0.03;
      }
      const driftX = Math.sin(t * p.wobbleFreq + p.phase) * p.wobbleAmp * w;
      const px = p.x * w + driftX;
      const py = p.y * h;
      const pulse = 0.72 + 0.28 * Math.sin(t * 1.6 + p.phase);
      const a = Math.min(0.85, p.alpha * pulse);

      bgCtx.save();
      bgCtx.translate(px, py);
      bgCtx.rotate(p.rot);

      if (p.kind === 0) {
        // Soft glowing abstract crimson-rose orb
        const r = p.size * 1.45;
        const grd = bgCtx.createRadialGradient(0, 0, 0, 0, 0, r);
        grd.addColorStop(0, `rgba(255, 224, 228, ${a * 0.85})`);
        grd.addColorStop(0.42, `rgba(255, 86, 98, ${a * 0.42})`);
        grd.addColorStop(1, "rgba(230, 0, 18, 0)");
        bgCtx.fillStyle = grd;
        bgCtx.beginPath();
        bgCtx.arc(0, 0, r, 0, Math.PI * 2);
        bgCtx.fill();
      } else if (p.kind === 1) {
        // Tilted translucent diamond
        const sz = p.size * 0.88;
        bgCtx.fillStyle = `rgba(255, 255, 255, ${a * 0.48})`;
        bgCtx.strokeStyle = `rgba(12, 2, 4, ${a * 0.45})`;
        bgCtx.lineWidth = 1.2;
        bgCtx.beginPath();
        bgCtx.moveTo(0, -sz);
        bgCtx.lineTo(sz * 0.68, 0);
        bgCtx.lineTo(0, sz);
        bgCtx.lineTo(-sz * 0.68, 0);
        bgCtx.closePath();
        bgCtx.fill();
        bgCtx.stroke();
      } else if (p.kind === 2) {
        // Sleek dark obsidian / white-edged floating shard
        const sz = p.size * 1.05;
        bgCtx.fillStyle = `rgba(12, 2, 4, ${a * 0.56})`;
        bgCtx.strokeStyle = `rgba(255, 210, 214, ${a * 0.45})`;
        bgCtx.lineWidth = 1.1;
        bgCtx.beginPath();
        bgCtx.moveTo(-sz * 0.72, -sz * 0.16);
        bgCtx.lineTo(sz * 0.66, -sz * 0.36);
        bgCtx.lineTo(sz * 0.28, sz * 0.30);
        bgCtx.lineTo(-sz * 0.54, sz * 0.18);
        bgCtx.closePath();
        bgCtx.fill();
        bgCtx.stroke();
      } else {
        // Crisp floating geometric ring
        const r = p.size * 0.62;
        bgCtx.strokeStyle = `rgba(255, 240, 242, ${a * 0.58})`;
        bgCtx.lineWidth = 1.6;
        bgCtx.beginPath();
        bgCtx.arc(0, 0, r, 0, Math.PI * 2);
        bgCtx.stroke();
      }
      bgCtx.restore();
    }
    bgCtx.restore();

    // ------------------------------------------------------------------
    // 2. RIGHT B&W STARBURST FIELD: Softly Animated Persona 5 Stars
    // ------------------------------------------------------------------
    bgCtx.save();
    bgCtx.beginPath();
    bgCtx.moveTo(topSplitX, 0);
    bgCtx.lineTo(w, 0);
    bgCtx.lineTo(w, h);
    bgCtx.lineTo(botSplitX, h);
    bgCtx.closePath();
    bgCtx.clip();

    for (const st of bgState.p5Stars) {
      if (motion) {
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        st.rot += st.vrot * dt;
        if (st.y < -0.08) { st.y = 1.08; st.x = 0.28 + Math.random() * 0.70; }
        if (st.x < 0.20) st.x = 1.02;
        if (st.x > 1.06) st.x = 0.26;
      }
      const bobX = motion ? Math.sin(t * st.driftFreq + st.phase) * st.driftAmpX * w : 0;
      const bobY = motion ? Math.cos(t * (st.driftFreq * 0.85) + st.phase * 1.3) * st.driftAmpY * h : 0;
      const sx = st.x * w + bobX;
      const sy = st.y * h + bobY;
      const breathe = motion ? (0.90 + 0.12 * Math.sin(t * st.pulseFreq + st.phase)) : 1;
      const outerR = st.size * breathe;
      const innerR = outerR * 0.43;
      const a = Math.min(0.96, st.alpha * (0.86 + 0.14 * Math.sin(t * st.pulseFreq + st.phase * 0.7)));

      bgCtx.save();
      bgCtx.translate(sx, sy);
      bgCtx.rotate(st.rot);
      bgCtx.globalAlpha = a;

      if (st.style === 0) {
        // Stark white Persona 5 star with thick black ink drop shadow & outline
        bgCtx.save();
        bgCtx.translate(outerR * 0.14, outerR * 0.16);
        traceP5Star(bgCtx, outerR, innerR);
        bgCtx.fillStyle = "rgba(9, 9, 11, 0.78)";
        bgCtx.fill();
        bgCtx.restore();

        traceP5Star(bgCtx, outerR, innerR);
        bgCtx.fillStyle = "#ffffff";
        bgCtx.strokeStyle = "#09090b";
        bgCtx.lineWidth = Math.max(2, outerR * 0.12);
        bgCtx.lineJoin = "miter";
        bgCtx.fill();
        bgCtx.stroke();
      } else if (st.style === 1) {
        // Stark black Persona 5 star with bold white comic border
        traceP5Star(bgCtx, outerR, innerR);
        bgCtx.fillStyle = "#09090b";
        bgCtx.strokeStyle = "#ffffff";
        bgCtx.lineWidth = Math.max(1.8, outerR * 0.11);
        bgCtx.lineJoin = "miter";
        bgCtx.fill();
        bgCtx.stroke();
      } else if (st.style === 2) {
        // Iconic double-layered Persona 5 crimson/black/white nested cutout star
        traceP5Star(bgCtx, outerR * 1.06, innerR * 1.06);
        bgCtx.fillStyle = "#e60012";
        bgCtx.strokeStyle = "#09090b";
        bgCtx.lineWidth = Math.max(1.8, outerR * 0.09);
        bgCtx.fill();
        bgCtx.stroke();

        bgCtx.rotate(0.18);
        traceP5Star(bgCtx, outerR * 0.58, innerR * 0.58);
        bgCtx.fillStyle = "#ffffff";
        bgCtx.strokeStyle = "#09090b";
        bgCtx.lineWidth = Math.max(1.2, outerR * 0.07);
        bgCtx.fill();
        bgCtx.stroke();
      } else {
        // Crisp graphic outline star with subtle inner accent
        traceP5Star(bgCtx, outerR, innerR);
        bgCtx.strokeStyle = "#ffffff";
        bgCtx.lineWidth = Math.max(2, outerR * 0.10);
        bgCtx.stroke();
        traceP5Star(bgCtx, outerR * 0.72, innerR * 0.72);
        bgCtx.strokeStyle = "#09090b";
        bgCtx.lineWidth = Math.max(1.4, outerR * 0.08);
        bgCtx.stroke();
      }
      bgCtx.restore();
    }
    bgCtx.restore();

    // ------------------------------------------------------------------
    // 3. Sharp Diagonal Graphic Seam Separating Crimson & B&W Fields
    // ------------------------------------------------------------------
    bgCtx.save();
    bgCtx.strokeStyle = "#09090b";
    bgCtx.lineWidth = 6;
    bgCtx.beginPath();
    bgCtx.moveTo(topSplitX, -10);
    bgCtx.lineTo(botSplitX, h + 10);
    bgCtx.stroke();

    bgCtx.strokeStyle = "rgba(255, 255, 255, 0.88)";
    bgCtx.lineWidth = 2;
    bgCtx.beginPath();
    bgCtx.moveTo(topSplitX + 4, -10);
    bgCtx.lineTo(botSplitX + 4, h + 10);
    bgCtx.stroke();
    bgCtx.restore();

    // ------------------------------------------------------------------
    // 4. Expanding Jagged Crimson & Stark-White Comic Starburst Shockwaves
    // ------------------------------------------------------------------
    bgCtx.save();
    for (let i = bgState.ripples.length - 1; i >= 0; i--) {
      const rp = bgState.ripples[i];
      if (motion) rp.r += rp.speed * 1.18 * dt;
      const progress = rp.r / rp.maxR;
      if (progress >= 1) {
        bgState.ripples.splice(i, 1);
        continue;
      }
      const a = rp.alpha * (1 - progress);
      const cx = rp.x * w;
      const cy = rp.y * h;
      const spikes = rp.double ? 12 : 8;
      const outerR = rp.r;
      const innerR = rp.r * 0.72;
      const rotOffset = progress * 0.55;

      bgCtx.strokeStyle = `rgba(255, 24, 46, ${Math.min(0.9, a * 1.35)})`;
      bgCtx.lineWidth = (rp.double ? 4.2 : 2.8) * (1 - progress * 0.45);
      bgCtx.beginPath();
      for (let k = 0; k <= spikes * 2; k++) {
        const ang = rotOffset + (k * Math.PI) / spikes;
        const rad = k % 2 === 0 ? outerR : innerR;
        const x = cx + Math.cos(ang) * rad;
        const y = cy + Math.sin(ang) * rad;
        if (k === 0) bgCtx.moveTo(x, y);
        else bgCtx.lineTo(x, y);
      }
      bgCtx.closePath();
      bgCtx.stroke();

      if (rp.double && rp.r > 26) {
        bgCtx.strokeStyle = `rgba(255, 255, 255, ${a * 0.88})`;
        bgCtx.lineWidth = 2;
        bgCtx.beginPath();
        for (let k = 0; k <= spikes * 2; k++) {
          const ang = -rotOffset * 0.8 + (k * Math.PI) / spikes;
          const rad = (k % 2 === 0 ? outerR : innerR) * 0.74;
          const x = cx + Math.cos(ang) * rad;
          const y = cy + Math.sin(ang) * rad;
          if (k === 0) bgCtx.moveTo(x, y);
          else bgCtx.lineTo(x, y);
        }
        bgCtx.closePath();
        bgCtx.stroke();
      }
    }
    bgCtx.restore();
  }

  // ==========================================================================
  // Live 3D Articulated Minecraft Character Renderer (Pure Canvas 2D Software 3D)
  // ==========================================================================
  const skinState = {
    img: null,
    isSlim: false,
    isLegacy64x32: false,
    loadedKey: "",
    sourceLabel: "Demo Skin",
    fetchSeq: 0,
    pendingPromise: null
  };

  // Crisp procedural 64x64 fallback Minecraft skin (P3R Gekkoukan / SkyBlock cyan-cobalt style)
  function createFallbackSkinCanvas() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    const fill = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };

    // Head base (skin tone + dark blue P3R-inspired hair)
    fill(0, 0, 32, 16, "#14264e");          // hair wrap
    fill(8, 8, 8, 8, "#f2c6a0");            // face
    fill(8, 8, 8, 2, "#14264e");            // bangs top
    fill(8, 10, 2, 2, "#1c3870");           // bangs left
    fill(14, 10, 2, 1, "#1c3870");          // bangs right
    fill(9, 12, 2, 1, "#ffffff");           // left eye sclera
    fill(10, 12, 1, 1, "#16cffb");          // left eye cyan iris
    fill(13, 12, 2, 1, "#ffffff");          // right eye sclera
    fill(13, 12, 1, 1, "#16cffb");          // right eye cyan iris
    fill(11, 14, 2, 1, "#d99b78");          // subtle mouth

    // Head overlay (hat / cyan visor & headphones)
    fill(32, 8, 8, 8, "rgba(0,0,0,0)");
    fill(32, 11, 2, 3, "#38bdf8");          // right headphone
    fill(48, 11, 2, 3, "#38bdf8");          // left headphone
    fill(40, 8, 8, 2, "#1e3a8a");           // front hair fringe

    // Torso (dark navy blazer + crisp white shirt + cyan/gold tie)
    fill(16, 16, 24, 16, "#13203d");
    fill(20, 20, 8, 12, "#16264a");         // front blazer
    fill(22, 20, 4, 5, "#f1f5f9");          // white shirt V
    fill(23, 21, 2, 6, "#16cffb");          // cyan tie
    fill(20, 30, 8, 2, "#f59e0b");          // SkyBlock gold belt accent

    // Jacket overlay (armband / trim)
    fill(20, 36, 8, 12, "rgba(0,0,0,0)");
    fill(20, 36, 1, 12, "#38bdf8");
    fill(27, 36, 1, 12, "#38bdf8");

    // Right Arm (40,16) & Left Arm (32,48)
    fill(40, 16, 16, 16, "#13203d");
    fill(44, 29, 4, 3, "#f2c6a0");          // right hand
    fill(40, 29, 4, 3, "#f2c6a0");
    fill(48, 29, 4, 3, "#f2c6a0");
    fill(52, 29, 4, 3, "#f2c6a0");
    fill(44, 24, 4, 2, "#ff2e88");          // S.E.E.S.-inspired armband

    fill(32, 48, 16, 16, "#13203d");
    fill(36, 61, 4, 3, "#f2c6a0");          // left hand
    fill(32, 61, 4, 3, "#f2c6a0");
    fill(40, 61, 4, 3, "#f2c6a0");
    fill(44, 61, 4, 3, "#f2c6a0");

    // Right Leg (0,16) & Left Leg (16,48)
    fill(0, 16, 16, 16, "#1e293b");
    fill(0, 29, 16, 3, "#0f172a");          // boots
    fill(4, 30, 4, 1, "#38bdf8");           // cyan sole trim

    fill(16, 48, 16, 16, "#1e293b");
    fill(16, 61, 16, 3, "#0f172a");
    fill(20, 62, 4, 1, "#38bdf8");

    return c;
  }

  const FALLBACK_SKIN = createFallbackSkinCanvas();
  skinState.img = FALLBACK_SKIN;

  // Build Minecraft UV-mapped box face definitions (texW=64, texH=64 or 32)
  function makeBoxFaces(sx, sy, sz, ox, oy, oz, uvX, uvY, uW, uH, uD) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const p = [
      [ox - hx, oy - hy, oz + hz], // 0: L B F
      [ox + hx, oy - hy, oz + hz], // 1: R B F
      [ox + hx, oy + hy, oz + hz], // 2: R T F
      [ox - hx, oy + hy, oz + hz], // 3: L T F
      [ox - hx, oy - hy, oz - hz], // 4: L B K
      [ox + hx, oy - hy, oz - hz], // 5: R B K
      [ox + hx, oy + hy, oz - hz], // 6: R T K
      [ox - hx, oy + hy, oz - hz]  // 7: L T K
    ];
    // Minecraft skin UV layout:
    // Front:  (uvX + uD,          uvY + uD, uW, uH)
    // Back:   (uvX + uD + uW + uD, uvY + uD, uW, uH)
    // Right:  (uvX,               uvY + uD, uD, uH)
    // Left:   (uvX + uD + uW,     uvY + uD, uD, uH)
    // Top:    (uvX + uD,          uvY,      uW, uD)
    // Bottom: (uvX + uD + uW,     uvY,      uW, uD)
    return [
      { verts: [p[3], p[2], p[1], p[0]], uv: [uvX + uD, uvY + uD, uW, uH], shade: 1.00 },            // Front (+Z)
      { verts: [p[6], p[7], p[4], p[5]], uv: [uvX + uD + uW + uD, uvY + uD, uW, uH], shade: 0.78 },  // Back (-Z)
      { verts: [p[7], p[3], p[0], p[4]], uv: [uvX, uvY + uD, uD, uH], shade: 0.86 },                 // Right (-X)
      { verts: [p[2], p[6], p[5], p[1]], uv: [uvX + uD + uW, uvY + uD, uD, uH], shade: 0.90 },       // Left (+X)
      { verts: [p[7], p[6], p[2], p[3]], uv: [uvX + uD, uvY, uW, uD], shade: 1.08 },                 // Top (+Y)
      { verts: [p[0], p[1], p[5], p[4]], uv: [uvX + uD + uW, uvY, uW, uD], shade: 0.68 }             // Bottom (-Y)
    ];
  }

  // Offscreen face-texture cache per skin image so rendering is super fast & pixel-crisp
  let faceTexCache = new Map();

  function getFaceTile(img, u, v, w, h) {
    const key = `${u},${v},${w},${h}`;
    if (faceTexCache.has(key)) return faceTexCache.get(key);
    const tile = document.createElement("canvas");
    tile.width = Math.max(1, w);
    tile.height = Math.max(1, h);
    const tctx = tile.getContext("2d");
    tctx.imageSmoothingEnabled = false;
    tctx.drawImage(img, u, v, w, h, 0, 0, w, h);
    // Check if fully transparent (skip overlay faces that have no pixels)
    const data = tctx.getImageData(0, 0, tile.width, tile.height).data;
    let hasOpaque = false;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 10) { hasOpaque = true; break; }
    }
    const res = hasOpaque ? tile : null;
    faceTexCache.set(key, res);
    return res;
  }

  function rotX(v, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
  }
  function rotY(v, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
  }
  function rotZ(v, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
  }

  // Affine-textured triangle draw (split each quad into 2 crisp pixel-art triangles)
  function drawTexturedTriangle(ctx, img, x0, y0, u0, v0, x1, y1, u1, v1, x2, y2, u2, v2) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.closePath();
    ctx.clip();

    const denom = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1);
    if (Math.abs(denom) > 1e-6) {
      const m11 = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / denom;
      const m12 = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / denom;
      const m21 = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / denom;
      const m22 = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / denom;
      const dx = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / denom;
      const dy = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / denom;
      ctx.transform(m11, m21, m12, m22, dx, dy);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0);
    }
    ctx.restore();
  }

  function drawMinecraftCharacter(nowMs) {
    if (!charCtx || !charCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = charCanvas.width / dpr;
    const ch = charCanvas.height / dpr;
    charCtx.clearRect(0, 0, cw, ch);

    const img = skinState.img || FALLBACK_SKIN;
    const t = bgState.time;
    const motion = !isReducedMotion();

    const p5 = isPersona5();
    const armW = skinState.isSlim ? 3 : 4;
    const elapsedOpen = Math.max(0, (nowMs - openAnimStart) / 1000);

    let dropYOffset = 0;
    let ascendYOffset = 0;
    let bobY = 0;
    let rootYaw = 0;
    let rootPitch = 0;
    let rootRoll = 0;
    let headRot = [0, 0, 0];
    let torsoRot = [0, 0, 0];
    let rArmRot = [0, 0, 0];
    let lArmRot = [0, 0, 0];
    let rLegRot = [0, 0, 0];
    let lLegRot = [0, 0, 0];

    if (p5) {
      // Persona 5 Royal Upper-Body Close-Up Choreography (v4.2):
      // Smooth slide-up arrival from below, torso-up framing, pointing confidently toward camera
      // with face 100% unobstructed, subtle organic breathing/sway, and ZERO mouse-pointer motion.
      const dropProgress = motion ? Math.min(1, elapsedOpen / 0.52) : 1;
      const dropEase = 1 - Math.pow(1 - dropProgress, 3.1);
      dropYOffset = (1 - dropEase) * 46;

      let exitTilt = 0;
      if (isClosing) {
        const elapsedClose = Math.max(0, (nowMs - closeAnimStart) / 1000);
        const closeProgress = motion ? Math.min(1, elapsedClose / 0.36) : 1;
        const closeEase = Math.pow(closeProgress, 2.2);
        ascendYOffset = -closeEase * 54;
        exitTilt = closeEase * 0.12;
      }

      // Subtle organic Persona 5 breathing & confident micro-sway (no mouse parallax)
      const breathe = motion ? Math.sin(t * 1.65) : 0;
      const sway = motion ? Math.sin(t * 0.92) : 0;
      const pointPulse = motion ? Math.sin(t * 1.45) * 0.055 : 0;

      bobY = breathe * 0.42;
      rootYaw = -0.18 + sway * 0.05 + (1 - dropEase) * -0.28;
      rootPitch = -0.04 + breathe * 0.018;
      rootRoll = 0.025 + sway * 0.018 + exitTilt;

      // Confident cool gaze straight toward camera (cancels rootYaw so eyes meet viewer cleanly)
      headRot = [
        -0.04 + (motion ? Math.sin(t * 1.18) * 0.03 : 0),
        0.19 + (motion ? Math.cos(t * 0.85) * 0.045 : 0),
        -0.025 + sway * 0.015
      ];
      // Subtle heroic chest angle
      torsoRot = [0.02 + breathe * 0.012, 0.04 + sway * 0.02, 0];
      // Right Arm (-X, viewer's left): Pointing boldly straight toward the camera below chin level —
      // mathematically verified zero overlap with the face!
      rArmRot = [
        -1.28 + pointPulse,
        0.04 + (motion ? Math.cos(t * 1.1) * 0.035 : 0),
        -0.14 + (motion ? Math.sin(t * 0.95) * 0.03 : 0)
      ];
      // Left Arm (+X, viewer's right): Relaxed confident swept-back Joker stance
      lArmRot = [
        0.24 - pointPulse * 0.6,
        -0.08,
        0.24 + (motion ? Math.sin(t * 1.15) * 0.035 : 0)
      ];
      // Natural lower-hip alignment (cropped cleanly at lower canvas edge for torso-up close-up)
      rLegRot = [-0.06, -0.04, -0.04];
      lLegRot = [0.08, 0.04, 0.04];
    } else {
      // P3R Drop-In / Ascend-Out Choreography: plunges from above top edge on open, ascends back up on close
      const dropProgress = motion ? Math.min(1, elapsedOpen / 0.78) : 1;
      const dropEase = 1 - Math.pow(1 - dropProgress, 3);
      dropYOffset = (1 - dropEase) * -96;

      let ascendRollBias = 0;
      if (isClosing) {
        const elapsedClose = Math.max(0, (nowMs - closeAnimStart) / 1000);
        const closeProgress = motion ? Math.min(1, elapsedClose / 0.46) : 1;
        const closeEase = Math.pow(closeProgress, 2.35);
        ascendYOffset = closeEase * 108;
        ascendRollBias = -closeEase * 0.34;
      }

      // Gentle underwater zero-gravity floating pose (Makoto Yuki inspired upside-down drift)
      bobY = motion ? Math.sin(t * 1.45) * 1.4 : 0;
      const selYawBias = (activeIndex - 3) * 0.08;
      rootYaw = -0.34 + selYawBias + mouseNormX * 0.28 + (motion ? Math.sin(t * 0.72) * 0.16 : 0);
      rootPitch = 0.18 + mouseNormY * 0.14 + (motion ? Math.cos(t * 0.65) * 0.08 : 0);
      // Upside-down tilted plunge angle (near PI, gently drifting diagonally like P3R pause menu)
      rootRoll = Math.PI - 0.24 + (1 - dropEase) * 0.42 + ascendRollBias + (motion ? Math.sin(t * 0.58) * 0.07 : 0);

      const legSwing = motion ? Math.sin(t * 1.35) * 0.22 : 0.12;
      const armSwing = motion ? Math.cos(t * 1.15) * 0.24 : 0.15;
      const headNod = motion ? Math.sin(t * 0.95) * 0.09 : 0;
      const headTurn = motion ? Math.cos(t * 0.8) * 0.14 : 0;

      headRot = [0.16 + headNod, headTurn, 0.04];
      torsoRot = [0, 0, 0];
      rArmRot = [0.32 + armSwing, 0, -0.34 - (motion ? Math.sin(t * 1.1) * 0.08 : 0)];
      lArmRot = [-0.26 - armSwing * 0.85, 0, 0.42 + (motion ? Math.cos(t * 1.05) * 0.08 : 0)];
      rLegRot = [0.34 + legSwing, 0, -0.10];
      lLegRot = [-0.18 - legSwing * 0.9, 0, 0.14];
    }

    // Build articulated body parts (Minecraft unit = 1 pixel, body center around y=0)
    const parts = [
      // Head + Hat layer
      {
        pivot: [0, 6, 0],
        rot: headRot,
        boxes: [
          makeBoxFaces(8, 8, 8, 0, 4, 0, 0, 0, 8, 8, 8),
          makeBoxFaces(8.8, 8.8, 8.8, 0, 4, 0, 32, 0, 8, 8, 8)
        ]
      },
      // Torso + Jacket
      {
        pivot: [0, 0, 0],
        rot: torsoRot,
        boxes: [
          makeBoxFaces(8, 12, 4, 0, 0, 0, 16, 16, 8, 12, 4),
          skinState.isLegacy64x32 ? [] : makeBoxFaces(8.5, 12.5, 4.5, 0, 0, 0, 16, 32, 8, 12, 4)
        ]
      },
      // Right Arm (-X side) + Sleeve
      {
        pivot: [-(4 + armW / 2), 4, 0],
        rot: rArmRot,
        boxes: [
          makeBoxFaces(armW, 12, 4, 0, -4, 0, 40, 16, armW, 12, 4),
          skinState.isLegacy64x32 ? [] : makeBoxFaces(armW + 0.45, 12.45, 4.45, 0, -4, 0, 40, 32, armW, 12, 4)
        ]
      },
      // Left Arm (+X side) + Sleeve
      {
        pivot: [4 + armW / 2, 4, 0],
        rot: lArmRot,
        boxes: [
          skinState.isLegacy64x32
            ? makeBoxFaces(armW, 12, 4, 0, -4, 0, 40, 16, armW, 12, 4)
            : makeBoxFaces(armW, 12, 4, 0, -4, 0, 32, 48, armW, 12, 4),
          skinState.isLegacy64x32 ? [] : makeBoxFaces(armW + 0.45, 12.45, 4.45, 0, -4, 0, 48, 48, armW, 12, 4)
        ]
      },
      // Right Leg (-X) + Pants
      {
        pivot: [-2, -6, 0],
        rot: rLegRot,
        boxes: [
          makeBoxFaces(4, 12, 4, 0, -6, 0, 0, 16, 4, 12, 4),
          skinState.isLegacy64x32 ? [] : makeBoxFaces(4.45, 12.45, 4.45, 0, -6, 0, 0, 32, 4, 12, 4)
        ]
      },
      // Left Leg (+X) + Pants
      {
        pivot: [2, -6, 0],
        rot: lLegRot,
        boxes: [
          skinState.isLegacy64x32
            ? makeBoxFaces(4, 12, 4, 0, -6, 0, 0, 16, 4, 12, 4)
            : makeBoxFaces(4, 12, 4, 0, -6, 0, 16, 48, 4, 12, 4),
          skinState.isLegacy64x32 ? [] : makeBoxFaces(4.45, 12.45, 4.45, 0, -6, 0, 0, 48, 4, 12, 4)
        ]
      }
    ];

    const scale = p5 ? Math.min(cw * 0.050, ch * 0.041) : Math.min(cw * 0.035, ch * 0.0262);
    const camDist = 66;
    const fov = 56;
    const centerX = p5 ? cw * 0.50 : cw * 0.50;
    const centerY = p5 ? ch * 0.59 : ch * 0.49;

    const renderQueue = [];

    for (const part of parts) {
      const [px, py, pz] = part.pivot;
      const [rx, ry, rz] = part.rot;
      for (const box of part.boxes) {
        for (const face of box) {
          const tile = getFaceTile(img, face.uv[0], face.uv[1], face.uv[2], face.uv[3]);
          if (!tile) continue;

          // Transform all 4 vertices
          const world = [];
          const proj = [];
          let avgZ = 0;

          for (let i = 0; i < 4; i++) {
            let v = face.verts[i];
            // Local part rotation
            v = rotX(v, rx);
            v = rotY(v, ry);
            v = rotZ(v, rz);
            // Translate by part pivot
            v = [v[0] + px, v[1] + py, v[2] + pz];
            // Global character pose rotation (upside-down P3R float)
            v = rotZ(v, rootRoll);
            v = rotX(v, rootPitch);
            v = rotY(v, rootYaw);
            // Global float, descend-in & ascend-out offset
            v = [v[0], v[1] + bobY - dropYOffset + ascendYOffset, v[2]];

            world.push(v);
            avgZ += v[2];

            const zCam = camDist - v[2];
            const persp = fov / Math.max(10, zCam);
            proj.push([
              centerX + v[0] * scale * persp,
              centerY - v[1] * scale * persp
            ]);
          }

          // Screen-space backface culling (clockwise check in Y-down canvas coords)
          const ax = proj[1][0] - proj[0][0];
          const ay = proj[1][1] - proj[0][1];
          const bx = proj[2][0] - proj[0][0];
          const by = proj[2][1] - proj[0][1];
          const cross = ax * by - ay * bx;
          if (cross <= 0.1) continue;

          renderQueue.push({
            tile,
            proj,
            z: avgZ * 0.25,
            shade: face.shade
          });
        }
      }
    }

    // Painter's depth sort (back to front)
    renderQueue.sort((a, b) => a.z - b.z);

    // Draw theme-matched halo behind character (P3R cyan aura vs P5R crimson starburst & obsidian slash)
    charCtx.save();
    const haloRad = Math.min(cw, ch) * 0.44;
    if (p5) {
      const haloCenterY = ch * 0.42;
      const halo = charCtx.createRadialGradient(centerX, haloCenterY, 12, centerX, haloCenterY, haloRad * 1.05);
      halo.addColorStop(0, "rgba(230, 0, 18, 0.42)");
      halo.addColorStop(0.50, "rgba(145, 0, 16, 0.18)");
      halo.addColorStop(1, "rgba(10, 0, 4, 0)");
      charCtx.fillStyle = halo;
      charCtx.beginPath();
      charCtx.arc(centerX, haloCenterY, haloRad * 1.05, 0, Math.PI * 2);
      charCtx.fill();

      // Slowly rotating jagged P5R comic starburst silhouette behind upper-body hero
      const starSpin = motion ? t * 0.18 : 0.18;
      charCtx.save();
      charCtx.translate(centerX, haloCenterY);
      charCtx.rotate(starSpin);
      charCtx.fillStyle = "rgba(8, 2, 4, 0.44)";
      charCtx.strokeStyle = "rgba(255, 36, 56, 0.42)";
      charCtx.lineWidth = 2.2;
      charCtx.beginPath();
      const rays = 10;
      for (let k = 0; k <= rays * 2; k++) {
        const ang = (k * Math.PI) / rays;
        const rad = k % 2 === 0 ? haloRad * 0.86 : haloRad * 0.46;
        const rx = Math.cos(ang) * rad;
        const ry = Math.sin(ang) * rad;
        if (k === 0) charCtx.moveTo(rx, ry);
        else charCtx.lineTo(rx, ry);
      }
      charCtx.closePath();
      charCtx.fill();
      charCtx.stroke();
      charCtx.restore();
    } else {
      const halo = charCtx.createRadialGradient(centerX, centerY, 12, centerX, centerY, Math.min(cw, ch) * 0.42);
      halo.addColorStop(0, "rgba(119, 254, 252, 0.22)");
      halo.addColorStop(0.55, "rgba(22, 207, 251, 0.08)");
      halo.addColorStop(1, "rgba(22, 207, 251, 0)");
      charCtx.fillStyle = halo;
      charCtx.beginPath();
      charCtx.arc(centerX, centerY, Math.min(cw, ch) * 0.42, 0, Math.PI * 2);
      charCtx.fill();
    }
    charCtx.restore();

    for (const q of renderQueue) {
      const tw = q.tile.width;
      const th = q.tile.height;
      const [p0, p1, p2, p3] = q.proj;

      // Split quad into 2 textured triangles
      drawTexturedTriangle(charCtx, q.tile, p0[0], p0[1], 0, 0, p1[0], p1[1], tw, 0, p2[0], p2[1], tw, th);
      drawTexturedTriangle(charCtx, q.tile, p0[0], p0[1], 0, 0, p2[0], p2[1], tw, th, p3[0], p3[1], 0, th);

      // Variant-specific atmospheric shading (P3R deep underwater blue vs P5R high-contrast crimson/obsidian)
      if (p5) {
        charCtx.save();
        charCtx.beginPath();
        charCtx.moveTo(p0[0], p0[1]);
        charCtx.lineTo(p1[0], p1[1]);
        charCtx.lineTo(p2[0], p2[1]);
        charCtx.lineTo(p3[0], p3[1]);
        charCtx.closePath();
        if (q.shade < 0.96) {
          const darkAlpha = Math.max(0, (1 - q.shade) * 0.78);
          charCtx.fillStyle = `rgba(22, 2, 6, ${darkAlpha.toFixed(3)})`;
          charCtx.fill();
        } else {
          // Subtle crimson rim-light sheen on lit faces
          charCtx.fillStyle = "rgba(230, 0, 24, 0.075)";
          charCtx.fill();
        }
        charCtx.restore();
      } else if (q.shade < 0.98) {
        charCtx.save();
        charCtx.beginPath();
        charCtx.moveTo(p0[0], p0[1]);
        charCtx.lineTo(p1[0], p1[1]);
        charCtx.lineTo(p2[0], p2[1]);
        charCtx.lineTo(p3[0], p3[1]);
        charCtx.closePath();
        const darkAlpha = Math.max(0, (1 - q.shade) * 0.65);
        charCtx.fillStyle = `rgba(3, 18, 52, ${darkAlpha.toFixed(3)})`;
        charCtx.fill();
        charCtx.restore();
      }
    }
  }

  // ==========================================================================
  // Skin Loader (/api/skin?uuid=... or ?user=...)
  // ==========================================================================
  function getCurrentStatState() {
    return (window.SBWidget && window.SBWidget.bridge && window.SBWidget.bridge.statState) || null;
  }

  async function refreshSkin(statOverride) {
    const st = statOverride || getCurrentStatState() || {};
    const uuid = String(st.uuid || "").replace(/-/g, "").trim().toLowerCase();
    const user = String(st.username || "").trim();
    const isDemo = Boolean(st.isDemo);

    updatePlayerLabels(st);

    if (isDemo || (!uuid && !user)) {
      skinState.fetchSeq++;
      skinState.pendingPromise = null;
      skinState.img = FALLBACK_SKIN;
      skinState.isSlim = false;
      skinState.isLegacy64x32 = false;
      skinState.loadedKey = "demo";
      skinState.sourceLabel = isDemo ? "Demo Adventurer Skin" : "Default SkyBlock Skin";
      faceTexCache = new Map();
      updatePlayerLabels(st);
      return;
    }

    const skinKey = uuid || ("user:" + user.toLowerCase());
    if (skinState.loadedKey === skinKey && skinState.img && skinState.img !== FALLBACK_SKIN) {
      skinState.pendingPromise = null;
      return;
    }

    const seq = ++skinState.fetchSeq;
    const qs = /^[a-f0-9]{32}$/.test(uuid)
      ? `uuid=${encodeURIComponent(uuid)}`
      : `user=${encodeURIComponent(user)}`;

    const loadTask = (async () => {
      try {
        const resp = await fetch(`/api/skin?${qs}`, { cache: "force-cache" });
        if (seq !== skinState.fetchSeq) return;
        if (!resp.ok) throw new Error("Skin HTTP " + resp.status);
        const modelHdr = (resp.headers.get("X-Skin-Model") || "classic").toLowerCase();
        const blob = await resp.blob();
        if (seq !== skinState.fetchSeq) return;

        await new Promise((resolve) => {
          const objUrl = URL.createObjectURL(blob);
          const img = new Image();
          img.decoding = "async";
          img.onload = () => {
            URL.revokeObjectURL(objUrl);
            if (seq === skinState.fetchSeq) {
              skinState.img = img;
              skinState.isSlim = modelHdr === "slim";
              skinState.isLegacy64x32 = img.height <= 32;
              skinState.loadedKey = skinKey;
              skinState.sourceLabel = `Live Mojang Skin (${skinState.isSlim ? "Slim" : "Classic"})`;
              faceTexCache = new Map();
              updatePlayerLabels(st);
            }
            resolve();
          };
          img.onerror = () => {
            URL.revokeObjectURL(objUrl);
            resolve();
          };
          img.src = objUrl;
        });
      } catch (_) {
        if (seq !== skinState.fetchSeq) return;
        if (skinState.img === null) {
          skinState.img = FALLBACK_SKIN;
          faceTexCache = new Map();
        }
        skinState.sourceLabel = "Offline Fallback Skin";
        updatePlayerLabels(st);
      } finally {
        if (seq === skinState.fetchSeq) {
          skinState.pendingPromise = null;
        }
      }
    })();

    skinState.pendingPromise = loadTask;
    return loadTask;
  }

  function updatePlayerLabels(st) {
    const s = st || getCurrentStatState() || {};
    const uname = String(s.username || "").trim();
    const activeProf = (s.profiles || []).find((p) => p.profileId === s.selectedProfileId) || (s.profiles || [])[0];
    const profName = activeProf && activeProf.profileName ? activeProf.profileName : "";

    if (playerTagEl) {
      playerTagEl.textContent = uname
        ? (profName ? `${uname} · ${profName}` : uname)
        : "GUEST ADVENTURER";
    }
    if (charNameEl) {
      charNameEl.textContent = uname || "SkyBlock Adventurer";
    }
    if (charMetaEl) {
      const parts = [];
      if (profName) parts.push(`Profile: ${profName}`);
      parts.push(skinState.sourceLabel || "Default Skin");
      charMetaEl.textContent = parts.join(" · ");
    }
    updateDropMenuProfileSwitcher();
  }

  // ==========================================================================
  // Dynamic Saved Profile Switcher (v3.2)
  // ==========================================================================
  function getSavedProfilesList() {
    const fn = window.SBWidget && window.SBWidget.bridge && window.SBWidget.bridge.getSavedProfiles;
    return typeof fn === "function" ? fn() : [];
  }

  function updateDropMenuProfileSwitcher() {
    const list = getSavedProfilesList();
    const getKey = window.SBWidget && window.SBWidget.bridge && window.SBWidget.bridge.getActivePresetKey;
    const activeKey = typeof getKey === "function" ? getKey() : "";
    const idx = list.findIndex((p) => p.key === activeKey);
    const showArrows = list.length > 0;
    const canSwitch = list.length > 1 || (list.length === 1 && idx === -1);

    if (prevProfileBtnEl) {
      prevProfileBtnEl.classList.toggle("hidden", !showArrows);
      prevProfileBtnEl.disabled = !canSwitch || isSwitchingPreset;
    }
    if (nextProfileBtnEl) {
      nextProfileBtnEl.classList.toggle("hidden", !showArrows);
      nextProfileBtnEl.disabled = !canSwitch || isSwitchingPreset;
    }
    if (presetPillEl) {
      if (list.length > 0) {
        presetPillEl.style.display = "inline-block";
        presetPillEl.textContent = idx >= 0
          ? `SAVED ${idx + 1} / ${list.length}`
          : `${list.length} SAVED PRESET${list.length === 1 ? "" : "S"}`;
      } else {
        presetPillEl.style.display = "none";
      }
    }
  }

  function cleanupCharSlide() {
    if (charGhostTimer) {
      clearTimeout(charGhostTimer);
      charGhostTimer = null;
    }
    if (charEnterTimer) {
      clearTimeout(charEnterTimer);
      charEnterTimer = null;
    }
    if (activeCharGhostEl) {
      activeCharGhostEl.width = 0;
      activeCharGhostEl.height = 0;
      if (activeCharGhostEl.parentNode) {
        activeCharGhostEl.parentNode.removeChild(activeCharGhostEl);
      }
    }
    activeCharGhostEl = null;
    if (charCanvas) {
      charCanvas.style.transition = "";
      charCanvas.style.transform = "";
      charCanvas.style.opacity = "";
    }
    if (charCaptionEl) {
      charCaptionEl.style.transition = "";
      charCaptionEl.style.transform = "";
      charCaptionEl.style.opacity = "";
    }
  }

  function beginCharSlideOut(_dir) {
    cleanupCharSlide();
    const seq = ++charSlideSeq;
    if (isReducedMotion() || !charStageEl || !charCanvas || !charCanvas.width || !charCanvas.height) {
      return seq;
    }

    // Snapshot the outgoing 3D character frame
    const ghost = document.createElement("canvas");
    ghost.className = "p3-char-canvas-ghost";
    ghost.width = charCanvas.width;
    ghost.height = charCanvas.height;
    const gctx = ghost.getContext("2d");
    if (gctx) {
      gctx.drawImage(charCanvas, 0, 0);
    }
    charStageEl.appendChild(ghost);
    activeCharGhostEl = ghost;

    // Stage live canvas off-screen above the top edge
    charCanvas.style.transition = "none";
    charCanvas.style.transform = "translate3d(0, -115%, 0) scale(0.94)";
    charCanvas.style.opacity = "0";

    if (charCaptionEl) {
      charCaptionEl.style.transition = "transform 220ms cubic-bezier(0.4, 0, 0.75, 0.35), opacity 180ms ease-out";
      charCaptionEl.style.transform = "translate(-50%, 10px) skewX(-12deg)";
      charCaptionEl.style.opacity = "0.72";
    }

    // Descend outgoing ghost toward the bottom
    void ghost.offsetWidth;
    ghost.style.transition = "transform 380ms cubic-bezier(0.4, 0, 0.75, 0.35), opacity 320ms ease-in";
    ghost.style.transform = "translate3d(0, 115%, 0) scale(0.94)";
    ghost.style.opacity = "0";

    charGhostTimer = setTimeout(() => {
      ghost.width = 0;
      ghost.height = 0;
      if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
      if (activeCharGhostEl === ghost) activeCharGhostEl = null;
      charGhostTimer = null;
    }, 420);

    return seq;
  }

  function finishCharSlideIn(seq) {
    if (seq !== charSlideSeq) return;
    if (isReducedMotion() || !charCanvas) {
      cleanupCharSlide();
      return;
    }

    // Render one frame with the newly loaded skin before descending in
    if (!activeSection) {
      drawMinecraftCharacter(performance.now());
    }

    // Stage caption slightly above center so it settles downward with the new model
    if (charCaptionEl) {
      charCaptionEl.style.transition = "none";
      charCaptionEl.style.transform = "translate(-50%, -10px) skewX(-12deg)";
      charCaptionEl.style.opacity = "0";
    }

    void charCanvas.offsetWidth;
    charCanvas.style.transition = "transform 440ms cubic-bezier(0.22, 1, 0.36, 1), opacity 360ms ease-out";
    charCanvas.style.transform = "translate3d(0, 0, 0) scale(1)";
    charCanvas.style.opacity = "1";

    if (charCaptionEl) {
      charCaptionEl.style.transition = "transform 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease-out";
      charCaptionEl.style.transform = "translate(-50%, 0) skewX(-12deg)";
      charCaptionEl.style.opacity = "1";
    }

    charEnterTimer = setTimeout(() => {
      if (seq !== charSlideSeq) return;
      if (charCanvas) {
        charCanvas.style.transition = "";
        charCanvas.style.transform = "";
        charCanvas.style.opacity = "";
      }
      if (charCaptionEl) {
        charCaptionEl.style.transition = "";
        charCaptionEl.style.transform = "";
        charCaptionEl.style.opacity = "";
      }
      charEnterTimer = null;
    }, 470);
  }

  async function cycleDropMenuSavedProfile(delta) {
    if (isSwitchingPreset) return;
    const list = getSavedProfilesList();
    if (!list.length) return;

    const getKey = window.SBWidget && window.SBWidget.bridge && window.SBWidget.bridge.getActivePresetKey;
    const activeKey = typeof getKey === "function" ? getKey() : "";
    const curIdx = list.findIndex((p) => p.key === activeKey);

    if (list.length === 1 && curIdx === 0) return;

    const nextIdx = curIdx === -1
      ? (delta > 0 ? 0 : list.length - 1)
      : (curIdx + delta + list.length) % list.length;

    const target = list[nextIdx];
    if (!target) return;

    const slideDir = delta >= 0 ? 1 : -1;
    const slideSeq = beginCharSlideOut(slideDir);

    isSwitchingPreset = true;
    updateDropMenuProfileSwitcher();
    playSfx("p3Hover");
    spawnCanvasRipple(0.24, 0.52, false);

    if (charNameEl) charNameEl.textContent = target.ign;
    if (charMetaEl) charMetaEl.textContent = `${target.cuteName} · Loading...`;

    try {
      const loader = window.SBWidget && window.SBWidget.bridge && window.SBWidget.bridge.loadSavedProfilePreset;
      if (typeof loader === "function") {
        await loader(target);
      }
      if (skinState.pendingPromise) {
        await Promise.race([
          skinState.pendingPromise,
          new Promise((resolve) => setTimeout(resolve, 420))
        ]);
      }
    } finally {
      isSwitchingPreset = false;
      updatePlayerLabels();
      updateDropMenuProfileSwitcher();
      finishCharSlideIn(slideSeq);
    }
  }

  // ==========================================================================
  // Animation Loop (0% CPU when Drop Menu is closed)
  // ==========================================================================
  function tickFrame(nowMs) {
    if (!isOpen && !isClosing) {
      rafId = null;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - (lastFrameMs || nowMs)) / 1000));
    lastFrameMs = nowMs;

    if (isPersona5()) {
      drawPersona5Bg(dt);
    } else {
      drawUnderwaterBg(dt);
    }
    if (!activeSection) {
      drawMinecraftCharacter(nowMs);
    }

    rafId = requestAnimationFrame(tickFrame);
  }

  function startLoop() {
    if (rafId != null) return;
    lastFrameMs = performance.now();
    rafId = requestAnimationFrame(tickFrame);
  }

  function stopLoop() {
    if (rafId != null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopLoop();
      if (!isOpen && !isClosing) releaseCanvases();
    } else if (isOpen || isClosing) {
      resizeCanvases();
      startLoop();
    }
  });

  // ==========================================================================
  // HUD Sync (Reads SBWidget.bridge.getDropMenuHudState)
  // ==========================================================================
  function refreshHud() {
    const B = window.SBWidget && window.SBWidget.bridge;
    const hud = B && typeof B.getDropMenuHudState === "function" ? B.getDropMenuHudState() : null;

    if (hud) {
      if (hudSbDateEl) hudSbDateEl.textContent = (hud.sbDate || "SKYBLOCK YEAR --").toUpperCase();
      if (hudMayorEl) hudMayorEl.textContent = hud.mayorName ? `MAYOR: ${hud.mayorName.toUpperCase()}` : "MAYOR: --";
      if (hudClockEl) hudClockEl.textContent = hud.utcText || "--:--";
      if (hudResetEl) hudResetEl.textContent = hud.resetText || "--h --m";
      if (hudStreakEl) hudStreakEl.textContent = String(hud.streak || 0);
      if (hudProgressEl) hudProgressEl.textContent = `${hud.done}/${hud.total} (${hud.pct}%)`;

      // Sync daily portal toolbar progress bar if currently open
      const tbFill = document.getElementById("p3DailiesBarFill");
      const tbText = document.getElementById("p3DailiesBarText");
      if (tbFill) tbFill.style.width = `${hud.pct}%`;
      if (tbText) tbText.textContent = `${hud.done}/${hud.total} (${hud.pct}%)`;
    } else {
      const utcEl = document.getElementById("utcClock");
      const rstEl = document.getElementById("resetCountdown");
      const strEl = document.getElementById("streakCount");
      const prgEl = document.getElementById("progressText");
      if (hudClockEl && utcEl) hudClockEl.textContent = utcEl.textContent;
      if (hudResetEl && rstEl) hudResetEl.textContent = rstEl.textContent;
      if (hudStreakEl && strEl) hudStreakEl.textContent = strEl.textContent;
      if (hudProgressEl && prgEl) hudProgressEl.textContent = prgEl.textContent;
    }

    updatePlayerLabels();
    syncP5BottomStat();
  }

  // ==========================================================================
  // Menu Cursor & Selection Choreography
  // ==========================================================================
  function syncP5Index(idx) {
    const sec = SECTIONS[idx] || SECTIONS[0];
    if (p5BigIndexEl) {
      const nextNum = String(idx + 1).padStart(2, "0");
      if (p5BigIndexEl.textContent !== nextNum) {
        p5BigIndexEl.textContent = nextNum;
        p5BigIndexEl.classList.remove("p5-idx-bump");
        void p5BigIndexEl.offsetWidth;
        p5BigIndexEl.classList.add("p5-idx-bump");
      }
    }
    if (sec) {
      if (p5TopRightSubEl && sec.p5Sub) {
        p5TopRightSubEl.textContent = sec.p5Sub;
      }
      if (p5TopRightTitleEl && sec.p5CardTitle) {
        if (p5TopRightTitleEl.textContent !== sec.p5CardTitle) {
          p5TopRightTitleEl.textContent = sec.p5CardTitle;
          p5TopRightTitleEl.classList.remove("p5-title-bump");
          void p5TopRightTitleEl.offsetWidth;
          p5TopRightTitleEl.classList.add("p5-title-bump");
        }
      }
      if (p5CmdTextEl && p5CmdShadowEl && sec.p5Banner) {
        if (p5CmdTextEl.textContent !== sec.p5Banner) {
          p5CmdTextEl.textContent = sec.p5Banner;
          p5CmdShadowEl.textContent = sec.p5Banner;
          if (p5CommandBannerEl) {
            p5CommandBannerEl.classList.remove("p5-cmd-bump");
            void p5CommandBannerEl.offsetWidth;
            p5CommandBannerEl.classList.add("p5-cmd-bump");
          }
        }
      }
    }
  }

  function syncP5BottomStat() {
    if (!p5BottomStatEl) return;
    const progTxt = hudProgressEl ? hudProgressEl.textContent.trim() : "";
    const strkTxt = hudStreakEl ? hudStreakEl.textContent.trim() : "0";
    if (progTxt && progTxt !== "0/0 (0%)") {
      p5BottomStatEl.textContent = `DAILIES ${progTxt} · 🔥 ${strkTxt}D`;
    } else {
      p5BottomStatEl.textContent = "PHANTOM THIEF · READY";
    }
  }

  function positionCursor(idx) {
    if (!menuListEl || !cursorEl || !menuTrackEl) return;
    const items = menuListEl.querySelectorAll(".p3-menu-item");
    const target = items[idx];
    if (!target) return;

    const p5 = isPersona5();
    // Use layout offsetTop so entrance/exit animations never distort cursor Y
    let relTop = 0;
    let node = target;
    while (node && node !== menuTrackEl) {
      relTop += node.offsetTop || 0;
      node = node.offsetParent;
    }
    const minH = Math.round(window.innerHeight * 0.045);
    const h = Math.max(minH, (target.offsetHeight || minH) + 2);

    if (p5) {
      const btn = target.querySelector(".p3-menu-btn") || target;
      const itemLeft = target.offsetLeft || 0;
      const itemW = Math.max(120, (btn.offsetWidth || target.offsetWidth || 200) + 18);
      const p5Tilts = [-3.2, 1.4, -2.5, 2.0, -3.0, 1.6, -2.2];
      const tilt = p5Tilts[idx % p5Tilts.length];

      cursorEl.style.width = `${itemW}px`;
      cursorEl.style.height = `${h}px`;
      cursorEl.style.setProperty("--p3-cursor-x", `${Math.max(0, itemLeft - 8)}px`);
      cursorEl.style.setProperty("--p3-cursor-y", `${relTop}px`);
      cursorEl.style.setProperty("--p3-cursor-tilt", `${tilt}deg`);
    } else {
      const tilt = idx % 2 === 0 ? -2.2 : -1.2;
      cursorEl.style.width = "";
      cursorEl.style.height = `${h}px`;
      cursorEl.style.setProperty("--p3-cursor-x", "0px");
      cursorEl.style.setProperty("--p3-cursor-y", `${relTop}px`);
      cursorEl.style.setProperty("--p3-cursor-tilt", `${tilt}deg`);
    }
  }

  function selectIndex(idx, playHoverSound = false) {
    const count = SECTIONS.length;
    const nextIdx = ((idx % count) + count) % count;
    const changed = nextIdx !== activeIndex;
    activeIndex = nextIdx;

    if (menuListEl) {
      const items = menuListEl.querySelectorAll(".p3-menu-item");
      items.forEach((li, i) => {
        const isAct = i === activeIndex;
        li.classList.toggle("active", isAct);
        li.setAttribute("aria-selected", isAct ? "true" : "false");
      });
    }

    const sec = SECTIONS[activeIndex];
    if (sec) {
      if (descTitleEl) descTitleEl.textContent = sec.label;
      if (descTextEl) descTextEl.textContent = sec.desc;
      if (!activeSection) {
        if (wmTopEl) wmTopEl.textContent = sec.wmTop;
        if (wmBotEl) wmBotEl.textContent = sec.wmBot;
      }
    }

    positionCursor(activeIndex);
    syncP5Index(activeIndex);
    if (changed && playHoverSound) {
      playSfx("p3Hover");
      spawnCanvasRipple(0.62, 0.25 + (activeIndex / count) * 0.5, false);
    }
  }

  // ==========================================================================
  // Lossless DOM Portaling Engine
  // ==========================================================================
  function portalNode(el, destParent, opts = {}) {
    if (!el || !destParent || !el.parentNode) return;
    const placeholder = document.createComment("p3-portal:" + (el.id || el.className || "node"));
    const prevDisplay = el.style.display;
    const prevOpenClass = el.classList.contains("open");
    el.parentNode.insertBefore(placeholder, el);
    destParent.appendChild(el);

    const record = {
      el,
      placeholder,
      prevDisplay,
      prevOpenClass,
      restoreBodyEl: null,
      prevBodyCollapsed: false,
      restoreToggleBtnId: opts.toggleBtnId || null
    };

    if (opts.forceShow) {
      el.style.display = "block";
    }
    if (opts.forceOpenClass) {
      el.classList.add("open");
    }
    if (opts.expandBodyId) {
      const bodyEl = document.getElementById(opts.expandBodyId);
      if (bodyEl) {
        record.restoreBodyEl = bodyEl;
        record.prevBodyCollapsed = bodyEl.classList.contains("collapsed");
        bodyEl.style.display = "";
        bodyEl.classList.remove("collapsed");
        if (opts.toggleBtnId) {
          const tBtn = document.getElementById(opts.toggleBtnId);
          if (tBtn) tBtn.textContent = "Hide";
        }
      }
    }

    portaledRecords.push(record);
  }

  function restorePortaledNodes() {
    while (portaledRecords.length > 0) {
      const rec = portaledRecords.pop();
      if (rec.restoreBodyEl) {
        rec.restoreBodyEl.classList.toggle("collapsed", Boolean(rec.prevBodyCollapsed));
        if (rec.restoreToggleBtnId) {
          const tBtn = document.getElementById(rec.restoreToggleBtnId);
          if (tBtn) tBtn.textContent = rec.prevBodyCollapsed ? "Show" : "Hide";
        }
      }
      rec.el.style.display = rec.prevDisplay;
      if (rec.prevOpenClass) rec.el.classList.add("open");
      else rec.el.classList.remove("open");

      if (rec.placeholder && rec.placeholder.parentNode) {
        rec.placeholder.parentNode.insertBefore(rec.el, rec.placeholder);
        rec.placeholder.parentNode.removeChild(rec.placeholder);
      }
    }
    if (sectionHostEl) sectionHostEl.innerHTML = "";
  }

  function buildDailiesToolbar() {
    const wrap = document.createElement("div");
    wrap.className = "p3-dailies-toolbar";
    wrap.innerHTML = `
      <div class="p3-dailies-toolbar-actions">
        <button type="button" class="btn-gold btn-xs" data-p3-proxy="openAddModalBtn">+ Add Quest</button>
        <button type="button" class="btn-xs" data-p3-proxy="resetDayBtn">Reset Day</button>
        <button type="button" class="btn-xs" data-p3-proxy="collapseAllBtn">Collapse All</button>
        <button type="button" class="btn-xs" data-p3-proxy="exportBtn">Export JSON</button>
        <button type="button" class="btn-xs" data-p3-proxy="openImportModalBtn">Import JSON</button>
      </div>
      <div class="p3-dailies-toolbar-prog">
        <div class="p3-dailies-bar-track"><div class="p3-dailies-bar-fill" id="p3DailiesBarFill"></div></div>
        <strong id="p3DailiesBarText" style="color:#77fefc; font-size:0.78rem; white-space:nowrap;">0/0 (0%)</strong>
      </div>
    `;
    wrap.querySelectorAll("[data-p3-proxy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-p3-proxy");
        const orig = document.getElementById(targetId);
        if (orig) orig.click();
      });
    });
    return wrap;
  }

  function renderQuickSectionNav() {
    if (!sectionQuickNavEl) return;
    sectionQuickNavEl.innerHTML = SECTIONS.map((s) => `
      <button type="button" class="p3-qnav-btn ${s.key === activeSection ? "active" : ""}" data-p3-qnav="${escapeHtml(s.key)}">
        <span>${escapeHtml(s.shortLabel)}</span>
      </button>
    `).join("");
    sectionQuickNavEl.querySelectorAll("[data-p3-qnav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.getAttribute("data-p3-qnav");
        if (k && k !== activeSection) openSection(k);
      });
    });
  }

  function openSection(rawKey) {
    const rawLow = String(rawKey || "").toLowerCase();
    const key = rawLow === "bz" ? "bazaar" : (rawLow === "events" ? "misc" : rawLow);
    const sec = SECTION_MAP[key];
    if (!sec) return;

    if (!isOpen) {
      open(true);
    }

    restorePortaledNodes();
    activeSection = sec.key;
    selectIndex(sec.index, false);

    if (sectionTitleEl) sectionTitleEl.textContent = sec.label;
    if (sectionSubEl) sectionSubEl.textContent = sec.desc;
    if (wmTopEl) wmTopEl.textContent = sec.wmTop;
    if (wmBotEl) wmBotEl.textContent = sec.wmBot;

    const B = window.SBWidget && window.SBWidget.bridge;

    if (sec.key === "dailies") {
      sectionHostEl.appendChild(buildDailiesToolbar());
      portalNode(document.getElementById("dailiesFilterPanel"), sectionHostEl, { forceShow: true });
      portalNode(document.getElementById("sectionsContainer"), sectionHostEl);
    } else if (sec.key === "profile") {
      portalNode(document.getElementById("statTrackerPanel"), sectionHostEl, {
        forceShow: true,
        expandBodyId: "statPanelBody"
      });
      if (B && typeof B.renderStats === "function") B.renderStats();
    } else if (sec.key === "misc") {
      portalNode(document.getElementById("mayorEventsPanel"), sectionHostEl, {
        forceShow: true,
        expandBodyId: "eventsPanelBody",
        toggleBtnId: "toggleEventsBtn"
      });
      portalNode(document.getElementById("sessionGrindPanel"), sectionHostEl, {
        forceShow: true,
        expandBodyId: "grindPanelBody",
        toggleBtnId: "toggleGrindPanelBtn"
      });
      portalNode(document.getElementById("shardSearchPanel"), sectionHostEl, {
        forceShow: true,
        expandBodyId: "shardSearchBody",
        toggleBtnId: "toggleShardSearchBtn"
      });
      if (B && typeof B.refreshShardSearchOwned === "function") B.refreshShardSearchOwned();
    } else if (sec.key === "ah") {
      portalNode(document.getElementById("view-ah"), sectionHostEl, { forceShow: true });
      if (B && typeof B.ensureAhLoaded === "function") B.ensureAhLoaded();
      else if (B && typeof B.loadAuctionHouse === "function") B.loadAuctionHouse(false);
    } else if (sec.key === "bazaar") {
      portalNode(document.getElementById("view-bazaar"), sectionHostEl, { forceShow: true });
      if (B && typeof B.ensureBazaarLoaded === "function") B.ensureBazaarLoaded();
      else if (B && typeof B.loadBazaar === "function") B.loadBazaar(false);
    } else if (sec.key === "progression") {
      portalNode(document.getElementById("view-progression"), sectionHostEl, { forceShow: true });
      if (B && typeof B.renderProgressionGuide === "function") B.renderProgressionGuide();
      else if (typeof window.__renderProgressionGuide === "function") window.__renderProgressionGuide();
    } else if (sec.key === "settings") {
      const grid = document.createElement("div");
      grid.className = "p3-settings-grid";

      const makeCard = (title) => {
        const card = document.createElement("div");
        card.className = "p3-settings-card";
        card.innerHTML = `<div class="p3-settings-card-title">${escapeHtml(title)}</div>`;
        grid.appendChild(card);
        return card;
      };

      const autoCard = makeCard("⚡ Minecraft latest.log Watcher & Auto-Sync");
      portalNode(document.getElementById("automationDrawer"), autoCard, { forceOpenClass: true });

      const dispCard = makeCard("⚙ Display, Audio & Hotkeys");
      portalNode(document.getElementById("displayPopover"), dispCard, { forceOpenClass: true });

      const streakCard = makeCard("🔥 Daily Streak & UTC Auto-Reset");
      portalNode(document.getElementById("streakDrawer"), streakCard, { forceOpenClass: true });

      sectionHostEl.appendChild(grid);
    }

    renderQuickSectionNav();
    sectionHostEl.scrollTop = 0;

    rootEl.classList.add("is-section-open");
    if (sectionViewEl) sectionViewEl.setAttribute("aria-hidden", "false");
    playSfx("p3Select");
    spawnCanvasRipple(0.5, 0.45, true);
    triggerWaterRippleOverlay();
    refreshHud();
  }

  function closeSection(playBackSound = true) {
    if (!activeSection) return;
    restorePortaledNodes();
    activeSection = null;
    rootEl.classList.remove("is-section-open");
    if (sectionViewEl) sectionViewEl.setAttribute("aria-hidden", "true");

    const sec = SECTIONS[activeIndex];
    if (sec) {
      if (wmTopEl) wmTopEl.textContent = sec.wmTop;
      if (wmBotEl) wmBotEl.textContent = sec.wmBot;
    }

    if (playBackSound) playSfx("p3Back");
    spawnCanvasRipple(0.36, 0.48, true);
    triggerWaterRippleOverlay();
    requestAnimationFrame(() => positionCursor(activeIndex));
  }

  // ==========================================================================
  // Open / Close / Host Fullscreen Sync
  // ==========================================================================
  function notifyHostFullscreen(enabled) {
    try {
      fetch("/api/window", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "fullscreen", enabled: Boolean(enabled) })
      }).catch(() => {});
    } catch (_) {}
  }

  function notifyHostOverlayMode(enabled, openNow = false) {
    try {
      fetch("/api/window", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "overlaymode",
          enabled: Boolean(enabled),
          open: Boolean(openNow)
        })
      }).catch(() => {});
    } catch (_) {}
  }

  function syncModeButtons() {
    const toggleBtn = document.getElementById("toggleDropMenuBtn");
    if (toggleBtn) {
      if (overlayMode) {
        toggleBtn.textContent = "Classic Mode";
        toggleBtn.title = "Switch back to Classic Floating Window Mode";
        toggleBtn.classList.add("active");
      } else {
        toggleBtn.textContent = "✦ Drop Menu";
        toggleBtn.title = "Switch to Full Screen Drop Menu Overlay Mode";
        toggleBtn.classList.remove("active");
      }
    }
    const classicBtn = document.getElementById("p3ClassicModeBtn");
    if (classicBtn) {
      classicBtn.style.display = overlayMode ? "inline-flex" : "none";
    }
  }

  function setOverlayMode(enabled) {
    overlayMode = Boolean(enabled);
    document.body.classList.toggle("overlay-mode", overlayMode);
    syncModeButtons();
    if (!rootEl) return;
    if (overlayMode) {
      rootEl.classList.add("is-mounted");
    } else if (!isOpen && !isClosing) {
      rootEl.classList.remove("is-mounted");
    }
  }

  function enterOverlayMode() {
    setOverlayMode(true);
    open(false);
    notifyHostOverlayMode(true, true);
  }

  function exitToClassicMode() {
    cleanupCharSlide();
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    if (hudInterval) {
      clearInterval(hudInterval);
      hudInterval = null;
    }
    if (activeSection) {
      restorePortaledNodes();
      activeSection = null;
      if (rootEl) rootEl.classList.remove("is-section-open");
      if (sectionViewEl) sectionViewEl.setAttribute("aria-hidden", "true");
    }
    isOpen = false;
    isClosing = false;
    setOverlayMode(false);
    if (rootEl) {
      rootEl.classList.remove("is-open", "is-closing", "is-mounted");
      rootEl.setAttribute("aria-hidden", "true");
    }
    document.body.classList.remove("dropmenu-active");
    stopLoop();
    playSfx("p3Back");
    notifyHostOverlayMode(false, false);
  }

  function open(notifyHost = true) {
    if (!rootEl) return;
    if (isOpen && !isClosing) {
      if (notifyHost) notifyHostFullscreen(true);
      return;
    }

    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }

    // Close normal-mode popovers before taking over viewport
    ["displayPopover", "streakDrawer", "automationDrawer", "mayorPerksDrawer"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove("open");
    });

    isClosing = false;
    isOpen = true;
    openAnimStart = performance.now();
    closeAnimStart = 0;

    document.body.classList.add("dropmenu-active");
    rootEl.classList.remove("is-closing", "is-open");
    rootEl.classList.add("is-mounted");
    rootEl.setAttribute("aria-hidden", "false");

    if (notifyHost) notifyHostFullscreen(true);

    resizeCanvases();
    refreshHud();
    refreshSkin();
    updateDropMenuProfileSwitcher();
    selectIndex(activeIndex, false);
    positionCursor(activeIndex);

    // Force style flush so descend-from-top transition triggers cleanly even when always mounted
    void rootEl.offsetWidth;

    requestAnimationFrame(() => {
      if (!isOpen) return;
      rootEl.classList.add("is-open");
      positionCursor(activeIndex);
    });

    playSfx("p3Open");
    spawnCanvasRipple(0.34, 0.36, true);
    triggerWaterRippleOverlay();
    startLoop();

    if (!hudInterval) {
      hudInterval = setInterval(refreshHud, 1000);
    }
  }

  function close(notifyHost = true) {
    if (!rootEl) return;
    if (!isOpen && !isClosing) {
      if (notifyHost) notifyHostFullscreen(false);
      return;
    }
    if (isClosing) {
      if (notifyHost) notifyHostFullscreen(false);
      return;
    }

    cleanupCharSlide();
    isOpen = false;
    isClosing = true;
    closeAnimStart = performance.now();

    rootEl.classList.remove("is-open");
    rootEl.classList.add("is-closing");
    rootEl.setAttribute("aria-hidden", "true");

    playSfx("p3Back");
    startLoop();

    if (hudInterval) {
      clearInterval(hudInterval);
      hudInterval = null;
    }

    if (notifyHost) notifyHostFullscreen(false);

    if (closeTimer) clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      closeTimer = null;
      if (isOpen) return;
      isClosing = false;
      if (activeSection) {
        restorePortaledNodes();
        activeSection = null;
        if (rootEl) rootEl.classList.remove("is-section-open");
        if (sectionViewEl) sectionViewEl.setAttribute("aria-hidden", "true");
      }
      if (rootEl) {
        rootEl.classList.remove("is-closing");
        if (!overlayMode) {
          rootEl.classList.remove("is-mounted");
        }
      }
      document.body.classList.remove("dropmenu-active");
      stopLoop();
      releaseCanvases();
    }, 480);
  }

  function toggle(notifyHost = true) {
    if (isOpen) close(notifyHost);
    else open(notifyHost);
  }

  function setFullscreenState(enabled, notifyHost = false) {
    if (enabled) open(notifyHost);
    else close(notifyHost);
  }

  // ==========================================================================
  // Input & Event Wiring
  // ==========================================================================
  function hasBlockingOverlayOpen() {
    const m1 = document.getElementById("activityModal");
    const m2 = document.getElementById("importModal");
    const lore = document.getElementById("mcLoreTooltip");
    return Boolean(
      (m1 && m1.classList.contains("open")) ||
      (m2 && m2.classList.contains("open")) ||
      (lore && lore.classList.contains("visible"))
    );
  }

  function isTypingTarget(el) {
    return Boolean(el && (
      el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA" ||
      el.tagName === "SELECT" ||
      el.isContentEditable
    ));
  }

  function wireEvents() {
    const toggleBtn = document.getElementById("toggleDropMenuBtn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        if (overlayMode) exitToClassicMode();
        else enterOverlayMode();
      });
    }

    const classicBtn = document.getElementById("p3ClassicModeBtn");
    if (classicBtn) {
      classicBtn.addEventListener("click", () => exitToClassicMode());
    }

    const exitBtn = document.getElementById("p3ExitBtn");
    if (exitBtn) {
      exitBtn.addEventListener("click", () => {
        if (overlayMode) close(true);
        else exitToClassicMode();
      });
    }

    const backBtn = document.getElementById("p3BackBtn");
    if (backBtn) {
      backBtn.addEventListener("click", () => closeSection(true));
    }

    if (prevProfileBtnEl) {
      prevProfileBtnEl.addEventListener("mousedown", (e) => e.stopPropagation());
      prevProfileBtnEl.addEventListener("click", (e) => {
        e.stopPropagation();
        cycleDropMenuSavedProfile(-1);
      });
    }
    if (nextProfileBtnEl) {
      nextProfileBtnEl.addEventListener("mousedown", (e) => e.stopPropagation());
      nextProfileBtnEl.addEventListener("click", (e) => {
        e.stopPropagation();
        cycleDropMenuSavedProfile(1);
      });
    }

    if (menuListEl) {
      menuListEl.querySelectorAll(".p3-menu-item").forEach((li) => {
        const idx = Number(li.getAttribute("data-p3-index")) || 0;
        const secKey = li.getAttribute("data-p3-section");
        li.addEventListener("mouseenter", () => {
          if (!isOpen || activeSection) return;
          selectIndex(idx, true);
        });
        li.addEventListener("click", () => {
          if (!isOpen) return;
          selectIndex(idx, false);
          openSection(secKey);
        });
      });
    }

    rootEl.addEventListener("mousemove", (e) => {
      if (!isOpen) return;
      if (isPersona5()) {
        mouseNormX = 0;
        mouseNormY = 0;
        return;
      }
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      mouseNormX = (e.clientX / w - 0.5) * 2;
      mouseNormY = (e.clientY / h - 0.5) * 2;
    });

    window.addEventListener("resize", () => {
      if (!isOpen) return;
      resizeCanvases();
      positionCursor(activeIndex);
    });

    // Keyboard navigation while Fullscreen Drop Menu is active
    document.addEventListener("keydown", (e) => {
      if (!isOpen) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const typing = isTypingTarget(e.target);

      if (e.key === "Escape") {
        // Let core.js close open modals or pinned lore tooltips first
        if (hasBlockingOverlayOpen()) return;
        if (typing) {
          e.target.blur();
          return;
        }
        e.preventDefault();
        if (activeSection) closeSection(true);
        else close(true);
        return;
      }

      if (typing || hasBlockingOverlayOpen()) return;

      if (activeSection) {
        if (e.key === "Backspace") {
          e.preventDefault();
          closeSection(true);
        } else if (e.key === "/") {
          const searchId = activeSection === "ah" ? "ahSearchInput"
                         : activeSection === "bazaar" ? "bzSearchInput"
                         : activeSection === "dailies" ? "activitySearchInput"
                         : activeSection === "profile" ? "ignInput"
                         : null;
          if (searchId) {
            const inp = document.getElementById(searchId);
            if (inp) {
              e.preventDefault();
              inp.focus();
              inp.select();
            }
          }
        }
        return;
      }

      // Main Drop Menu keyboard navigation
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        e.preventDefault();
        selectIndex(activeIndex + 1, true);
      } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        selectIndex(activeIndex - 1, true);
      } else if (e.key === "ArrowLeft") {
        if (getSavedProfilesList().length > 0) {
          e.preventDefault();
          cycleDropMenuSavedProfile(-1);
        }
      } else if (e.key === "ArrowRight") {
        if (getSavedProfilesList().length > 0) {
          e.preventDefault();
          cycleDropMenuSavedProfile(1);
        }
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const sec = SECTIONS[activeIndex];
        if (sec) openSection(sec.key);
      } else if (e.key >= "1" && e.key <= "7") {
        const idx = Number(e.key) - 1;
        if (SECTIONS[idx]) {
          e.preventDefault();
          selectIndex(idx, false);
          openSection(SECTIONS[idx].key);
        }
      }
    });

    window.addEventListener("sb-state-hydrated", () => {
      refreshHud();
      refreshSkin();
      updateDropMenuProfileSwitcher();
    });

    window.addEventListener("sb-saved-profiles-changed", () => {
      updateDropMenuProfileSwitcher();
    });
  }

  // ==========================================================================
  // Init & Global API Export
  // ==========================================================================
  function init() {
    rootEl = document.getElementById("p3DropMenu");
    if (!rootEl) return;
    const initP5 = isPersona5();
    rootEl.classList.toggle("variant-p5", initP5);
    rootEl.setAttribute("data-variant", initP5 ? "persona5" : "persona3");

    bgCanvas = document.getElementById("p3BgCanvas");
    bgCtx = bgCanvas ? bgCanvas.getContext("2d") : null;
    charStageEl = document.getElementById("p3CharStage");
    charCaptionEl = charStageEl ? charStageEl.querySelector(".p3-char-caption") : null;
    charCanvas = document.getElementById("p3CharCanvas");
    charCtx = charCanvas ? charCanvas.getContext("2d") : null;
    rippleEl = document.getElementById("p3WaterRipple");

    wmTopEl = document.getElementById("p3WmTop");
    wmBotEl = document.getElementById("p3WmBot");
    menuListEl = document.getElementById("p3MenuList");
    menuTrackEl = document.getElementById("p3MenuTrack");
    cursorEl = document.getElementById("p3Cursor");
    descTitleEl = document.getElementById("p3DescTitle");
    descTextEl = document.getElementById("p3DescText");

    sectionViewEl = document.getElementById("p3SectionView");
    sectionHostEl = document.getElementById("p3SectionHost");
    sectionTitleEl = document.getElementById("p3SectionTitle");
    sectionSubEl = document.getElementById("p3SectionSub");
    sectionQuickNavEl = document.getElementById("p3SectionQuickNav");

    playerTagEl = document.getElementById("p3PlayerTag");
    charNameEl = document.getElementById("p3CharName");
    charMetaEl = document.getElementById("p3CharMeta");
    prevProfileBtnEl = document.getElementById("p3PrevProfileBtn");
    nextProfileBtnEl = document.getElementById("p3NextProfileBtn");
    presetPillEl = document.getElementById("p3CharPresetPill");

    hudSbDateEl = document.getElementById("p3HudSbDate");
    hudMayorEl = document.getElementById("p3HudMayor");
    hudClockEl = document.getElementById("p3HudClock");
    hudResetEl = document.getElementById("p3HudReset");
    hudStreakEl = document.getElementById("p3HudStreak");
    hudProgressEl = document.getElementById("p3HudProgress");
    p5BigIndexEl = document.getElementById("p5BigIndex");
    p5BottomStatEl = document.getElementById("p5BottomStat");
    p5TopRightSubEl = document.getElementById("p5TopRightSub");
    p5TopRightTitleEl = document.getElementById("p5TopRightTitle");
    p5CommandBannerEl = document.getElementById("p5CommandBanner");
    p5CmdShadowEl = document.getElementById("p5CmdShadow");
    p5CmdTextEl = document.getElementById("p5CmdText");

    releaseCanvases();
    seedBgParticles();
    wireEvents();
    refreshHud();
    refreshSkin();
    syncP5Index(activeIndex);
    updateDropMenuProfileSwitcher();
    setOverlayMode(overlayMode);
  }

  window.__sbDropMenu = {
    open,
    close,
    toggle,
    setFullscreenState,
    setOverlayMode,
    enterOverlayMode,
    exitToClassicMode,
    openSection,
    closeSection,
    refreshHud,
    refreshSkin,
    onProfileChange: (st) => {
      refreshSkin(st);
      refreshHud();
      updateDropMenuProfileSwitcher();
    },
    onVariantChange: (variant) => {
      const p5 = variant === "persona5";
      if (rootEl) {
        rootEl.classList.toggle("variant-p5", p5);
        rootEl.setAttribute("data-variant", p5 ? "persona5" : "persona3");
      }
      if (p5) {
        mouseNormX = 0;
        mouseNormY = 0;
      }
      bgState.ripples = [];
      syncP5Index(activeIndex);
      syncP5BottomStat();
      if (isOpen) {
        spawnCanvasRipple(0.45, 0.45, true);
        triggerWaterRippleOverlay();
        positionCursor(activeIndex);
        if (p5) drawPersona5Bg(0.016);
        else drawUnderwaterBg(0.016);
        if (!activeSection) drawMinecraftCharacter(performance.now());
      }
    },
    isOpen: () => isOpen,
    isClosing: () => isClosing,
    isOverlayMode: () => overlayMode,
    getActiveSection: () => activeSection
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
