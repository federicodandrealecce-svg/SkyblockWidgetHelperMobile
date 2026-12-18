(function () {
  const DISPLAY_PREFS_KEY = "hypixel_sb_display_v1";
  const VALID_THEMES = ["gold", "crimson", "hollows", "void"];
  const VALID_MENU_VARIANTS = ["persona3", "persona5"];
  let toastTimer = null;

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function stripMcColors(str) {
    return String(str || "").replace(/§[0-9a-fk-or]/gi, "");
  }

  function fmtDurationShort(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return "READY";
    const totalSec = Math.floor(ms / 1000);
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }

  function fmtCoins(n) {
    if (n === null || n === undefined || isNaN(n)) return "—";
    const a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (a >= 1e3) return (n / 1e3).toFixed(1) + "K";
    return Math.round(n).toLocaleString();
  }

  function parseCoinInput(str) {
    const s = String(str || "").trim().toLowerCase().replace(/,/g, "");
    if (!s) return null;
    const m = s.match(/^(\d+(?:\.\d+)?)\s*([kmb])?$/);
    if (!m) return null;
    const v = parseFloat(m[1]);
    if (!Number.isFinite(v)) return null;
    const mult = m[2] === "b" ? 1e9 : m[2] === "m" ? 1e6 : m[2] === "k" ? 1e3 : 1;
    return v * mult;
  }

  function debounce(fn, ms) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }

  async function copyCommand(text, btn) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      if (btn) {
        const orig = btn.textContent;
        btn.classList.add("copied");
        btn.textContent = "Copied ✓";
        setTimeout(() => {
          btn.classList.remove("copied");
          btn.textContent = orig;
        }, 1200);
      }
      playSound("copy");
      showToast(`Copied: ${text}`);
    } catch (_) {
      showToast("Copy failed — select manually.");
    }
  }

  // ---- Display & Audio Preferences (Themes, Font Scale, Compact, Reduce Motion, Sound) ----
  const prefersReducedMotion = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  let displayPrefs = {
    theme: "gold",
    menuVariant: "persona3",
    fontScale: 100,
    compact: false,
    reduceMotion: prefersReducedMotion,
    soundMuted: false,
    soundVolume: 60
  };

  // ---- Zero-Dependency Web Audio Chime Engine ----
  let audioCtx = null;
  const lastSoundAt = {};

  function getAudioContext() {
    if (audioCtx) return audioCtx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtx = new Ctx();
    } catch (_) {
      audioCtx = null;
    }
    return audioCtx;
  }

  function unlockAudioContext() {
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  }

  function scheduleTone(ctx, dest, freq, startOffset, duration, peakGain, type = "sine", endFreq = null) {
    const t0 = ctx.currentTime + Math.max(0, startOffset);
    const t1 = t0 + Math.max(0.02, duration);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t1);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), t0 + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t0);
    osc.stop(t1 + 0.015);
  }

  function playSound(kind = "check", opts = {}) {
    if (!opts.force && displayPrefs.soundMuted) return false;
    const volPct = Math.max(0, Math.min(100, Number(displayPrefs.soundVolume ?? 60)));
    if (volPct <= 0) return false;

    const now = Date.now();
    const minGap = (kind === "p3Hover" || kind === "p5Hover") ? 40 : (kind === "copy" ? 60 : 120);
    if (!opts.force && lastSoundAt[kind] && (now - lastSoundAt[kind]) < minGap) return false;
    lastSoundAt[kind] = now;

    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const masterVol = (volPct / 100) * 0.24;
    const master = ctx.createGain();
    master.gain.setValueAtTime(masterVol, ctx.currentTime);
    master.connect(ctx.destination);

    try {
      if (kind === "check") {
        // Crisp two-tone pop (C6 -> E6)
        scheduleTone(ctx, master, 1046.5, 0.0, 0.065, 0.55, "sine");
        scheduleTone(ctx, master, 1318.5, 0.032, 0.085, 0.45, "triangle");
      } else if (kind === "uncheck") {
        // Soft descending tick (G5 -> E5)
        scheduleTone(ctx, master, 784.0, 0.0, 0.055, 0.32, "sine", 659.25);
      } else if (kind === "autoComplete") {
        // Uplifting Minecraft-XP-style chime (E6 -> A6 with shimmer harmonic)
        scheduleTone(ctx, master, 1318.5, 0.0, 0.13, 0.55, "sine");
        scheduleTone(ctx, master, 1760.0, 0.075, 0.22, 0.62, "sine");
        scheduleTone(ctx, master, 3520.0, 0.075, 0.16, 0.14, "triangle");
      } else if (kind === "allDone") {
        // Celebratory 4-note major arpeggio (C5 -> E5 -> G5 -> C6)
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, idx) => {
          const off = idx * 0.072;
          const dur = idx === notes.length - 1 ? 0.38 : 0.16;
          scheduleTone(ctx, master, f, off, dur, 0.55, "sine");
          scheduleTone(ctx, master, f * 2, off, dur * 0.75, 0.12, "triangle");
        });
      } else if (kind === "forgeReady") {
        // Metallic anvil/bell chime (warm fundamental + crystalline overtone)
        scheduleTone(ctx, master, 880.0, 0.0, 0.38, 0.58, "sine");
        scheduleTone(ctx, master, 440.0, 0.0, 0.34, 0.32, "triangle");
        scheduleTone(ctx, master, 2217.46, 0.0, 0.24, 0.22, "sine");
        scheduleTone(ctx, master, 1318.5, 0.11, 0.32, 0.45, "sine");
      } else if (kind === "alert") {
        // Crisp two-pulse notification ping (G5 -> B5)
        scheduleTone(ctx, master, 783.99, 0.0, 0.11, 0.52, "sine");
        scheduleTone(ctx, master, 987.77, 0.095, 0.19, 0.58, "sine");
        scheduleTone(ctx, master, 1975.53, 0.095, 0.12, 0.12, "triangle");
      } else if (kind === "copy") {
        // Ultra-subtle tactile tick
        scheduleTone(ctx, master, 920.0, 0.0, 0.04, 0.22, "sine", 1180.0);
      } else if (kind === "p3Open") {
        // Persona 3 Reload underwater plunge & crystalline cyan swell
        scheduleTone(ctx, master, 329.63, 0.0, 0.24, 0.42, "sine", 659.25);
        scheduleTone(ctx, master, 493.88, 0.04, 0.28, 0.36, "triangle", 987.77);
        scheduleTone(ctx, master, 1318.51, 0.09, 0.34, 0.40, "sine");
        scheduleTone(ctx, master, 1661.22, 0.14, 0.36, 0.30, "sine");
        scheduleTone(ctx, master, 2637.02, 0.16, 0.26, 0.14, "triangle");
      } else if (kind === "p3Hover") {
        // Snappy P3R kinetic menu cursor flick
        scheduleTone(ctx, master, 1180.0, 0.0, 0.038, 0.30, "triangle", 1560.0);
        scheduleTone(ctx, master, 2360.0, 0.008, 0.032, 0.12, "sine");
      } else if (kind === "p3Select") {
        // Crisp P3R confirmation slash + aquatic harmonic ring
        scheduleTone(ctx, master, 880.0, 0.0, 0.10, 0.50, "triangle", 1318.51);
        scheduleTone(ctx, master, 1318.51, 0.045, 0.19, 0.52, "sine");
        scheduleTone(ctx, master, 1760.0, 0.085, 0.28, 0.46, "sine");
        scheduleTone(ctx, master, 3520.0, 0.085, 0.18, 0.14, "triangle");
      } else if (kind === "p3Back") {
        // Smooth descending underwater return glide
        scheduleTone(ctx, master, 1318.51, 0.0, 0.085, 0.40, "sine", 987.77);
        scheduleTone(ctx, master, 987.77, 0.045, 0.15, 0.36, "triangle", 659.25);
        scheduleTone(ctx, master, 493.88, 0.085, 0.18, 0.22, "sine");
      } else if (kind === "p5Open") {
        // Persona 5 Royal calling-card drop: punchy low hit + crisp jazz-minor slash stab
        scheduleTone(ctx, master, 146.83, 0.0, 0.14, 0.62, "triangle", 73.42);
        scheduleTone(ctx, master, 293.66, 0.015, 0.12, 0.34, "sawtooth", 349.23);
        scheduleTone(ctx, master, 440.0, 0.042, 0.14, 0.30, "sawtooth", 523.25);
        scheduleTone(ctx, master, 587.33, 0.068, 0.19, 0.36, "triangle", 659.25);
        scheduleTone(ctx, master, 1174.66, 0.082, 0.16, 0.22, "square", 1318.51);
      } else if (kind === "p5Hover") {
        // Snappy P5R dry comic-card ratchet / crisp mechanical flick
        scheduleTone(ctx, master, 640.0, 0.0, 0.028, 0.26, "square", 980.0);
        scheduleTone(ctx, master, 1480.0, 0.006, 0.026, 0.18, "triangle", 1920.0);
        scheduleTone(ctx, master, 220.0, 0.0, 0.024, 0.22, "triangle", 140.0);
      } else if (kind === "p5Select") {
        // Bold P5R confirmation stamp: sharp percussive slap + syncopated crimson sting
        scheduleTone(ctx, master, 196.0, 0.0, 0.09, 0.58, "triangle", 98.0);
        scheduleTone(ctx, master, 587.33, 0.0, 0.075, 0.36, "sawtooth", 880.0);
        scheduleTone(ctx, master, 880.0, 0.048, 0.15, 0.42, "square", 1174.66);
        scheduleTone(ctx, master, 1318.51, 0.072, 0.20, 0.34, "triangle");
        scheduleTone(ctx, master, 1760.0, 0.072, 0.14, 0.16, "sine");
      } else if (kind === "p5Back") {
        // Fast P5R reverse-whip snap + low comic thud
        scheduleTone(ctx, master, 920.0, 0.0, 0.065, 0.30, "sawtooth", 310.0);
        scheduleTone(ctx, master, 440.0, 0.032, 0.09, 0.28, "square", 185.0);
        scheduleTone(ctx, master, 165.0, 0.04, 0.11, 0.45, "triangle", 82.41);
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadDisplayPrefs() {
    try {
      const raw = localStorage.getItem(DISPLAY_PREFS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === "object") {
          if (VALID_THEMES.includes(p.theme)) displayPrefs.theme = p.theme;
          if (VALID_MENU_VARIANTS.includes(p.menuVariant)) displayPrefs.menuVariant = p.menuVariant;
          const sc = Number(p.fontScale);
          if (Number.isFinite(sc) && sc >= 85 && sc <= 115) displayPrefs.fontScale = sc;
          displayPrefs.compact = Boolean(p.compact);
          if (typeof p.reduceMotion === "boolean") displayPrefs.reduceMotion = p.reduceMotion;
          if (typeof p.soundMuted === "boolean") displayPrefs.soundMuted = p.soundMuted;
          const sv = Number(p.soundVolume);
          if (Number.isFinite(sv) && sv >= 0 && sv <= 100) displayPrefs.soundVolume = sv;
        }
      }
    } catch (_) {}
  }

  function applyDisplayPrefs() {
    const theme = VALID_THEMES.includes(displayPrefs.theme) ? displayPrefs.theme : "gold";
    const menuVariant = VALID_MENU_VARIANTS.includes(displayPrefs.menuVariant) ? displayPrefs.menuVariant : "persona3";
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-menu-variant", menuVariant);
    document.documentElement.style.fontSize = displayPrefs.fontScale + "%";
    document.body.classList.toggle("density-compact", Boolean(displayPrefs.compact));
    document.body.classList.toggle("reduce-motion", Boolean(displayPrefs.reduceMotion));
    document.body.classList.toggle("p5-dropmenu-variant", menuVariant === "persona5");

    const dmRoot = document.getElementById("p3DropMenu");
    if (dmRoot) {
      dmRoot.classList.toggle("variant-p5", menuVariant === "persona5");
      dmRoot.setAttribute("data-variant", menuVariant);
    }

    const pills = document.querySelectorAll("#themePills [data-theme-val]");
    pills.forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-theme-val") === theme);
    });
    const variantPills = document.querySelectorAll("#menuVariantPills [data-menu-variant]");
    variantPills.forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-menu-variant") === menuVariant);
    });
    if (window.__sbDropMenu && typeof window.__sbDropMenu.onVariantChange === "function") {
      try { window.__sbDropMenu.onVariantChange(menuVariant); } catch (_) {}
    }
    const slider = document.getElementById("fontScaleSlider");
    const valEl = document.getElementById("fontScaleValue");
    const cmpEl = document.getElementById("compactDensityToggle");
    const rmEl = document.getElementById("reduceMotionToggle");
    const sndSlider = document.getElementById("soundVolumeSlider");
    const sndVal = document.getElementById("soundVolumeValue");
    const sndMute = document.getElementById("soundMuteToggle");
    if (slider) slider.value = String(displayPrefs.fontScale);
    if (valEl) valEl.textContent = displayPrefs.fontScale + "%";
    if (cmpEl) cmpEl.checked = Boolean(displayPrefs.compact);
    if (rmEl) rmEl.checked = Boolean(displayPrefs.reduceMotion);
    if (sndSlider) {
      sndSlider.value = String(displayPrefs.soundVolume);
      sndSlider.classList.toggle("sound-muted-slider", Boolean(displayPrefs.soundMuted));
    }
    if (sndVal) sndVal.textContent = displayPrefs.soundMuted ? "Muted" : `${displayPrefs.soundVolume}%`;
    if (sndMute) sndMute.checked = Boolean(displayPrefs.soundMuted);
  }

  function animateNumber(el, targetVal, formatter, durationMs = 450) {
    if (!el) return;
    const fmt = typeof formatter === "function" ? formatter : (v) => String(Math.round(v));
    const end = Number(targetVal);
    if (!Number.isFinite(end)) {
      el.textContent = fmt(targetVal);
      return;
    }
    if (el.__sbAnimRaf) {
      cancelAnimationFrame(el.__sbAnimRaf);
      el.__sbAnimRaf = null;
    }
    const prevRaw = el.dataset.animPrev;
    const start = prevRaw !== undefined && Number.isFinite(Number(prevRaw)) ? Number(prevRaw) : 0;
    el.dataset.animPrev = String(end);

    if (displayPrefs.reduceMotion || durationMs <= 0 || start === end) {
      el.textContent = fmt(end);
      return;
    }

    const t0 = performance.now();
    function step(now) {
      const elapsed = now - t0;
      const p = Math.min(1, Math.max(0, elapsed / durationMs));
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = start + (end - start) * eased;
      el.textContent = fmt(p >= 1 ? end : cur);
      if (p < 1) {
        el.__sbAnimRaf = requestAnimationFrame(step);
      } else {
        el.__sbAnimRaf = null;
      }
    }
    el.__sbAnimRaf = requestAnimationFrame(step);
  }

  function renderSkeleton(variant = "profile", count = 4) {
    const n = Math.max(1, Math.min(12, Number(count) || 4));
    if (variant === "profile") {
      return `<div class="sb-skeleton-grid" aria-hidden="true">${'<div class="sb-skeleton-card"></div>'.repeat(n)}</div>`;
    }
    return `<div class="sb-skeleton-list" aria-hidden="true">${'<div class="sb-skeleton-row"></div>'.repeat(n)}</div>`;
  }

  function saveDisplayPrefs(syncDisk = true) {
    try { localStorage.setItem(DISPLAY_PREFS_KEY, JSON.stringify(displayPrefs)); } catch (_) {}
    applyDisplayPrefs();
    if (syncDisk && window.__sbDiskState && window.__sbDiskState.sync) {
      window.__sbDiskState.sync();
    }
  }

  function wireDisplayAndShortcuts() {
    loadDisplayPrefs();
    applyDisplayPrefs();

    const btn = document.getElementById("displaySettingsBtn");
    const pop = document.getElementById("displayPopover");
    if (btn && pop) {
      btn.addEventListener("click", () => {
        pop.classList.toggle("open");
      });
    }

    document.querySelectorAll("#themePills [data-theme-val]").forEach((p) => {
      p.addEventListener("click", () => {
        const val = p.getAttribute("data-theme-val");
        if (!VALID_THEMES.includes(val)) return;
        displayPrefs.theme = val;
        saveDisplayPrefs(true);
        showToast(`Theme: ${p.textContent.trim()}`);
      });
    });

    document.querySelectorAll("#menuVariantPills [data-menu-variant]").forEach((p) => {
      p.addEventListener("click", () => {
        const val = p.getAttribute("data-menu-variant");
        if (!VALID_MENU_VARIANTS.includes(val)) return;
        displayPrefs.menuVariant = val;
        saveDisplayPrefs(true);
        showToast(`Menu Variant: ${p.textContent.trim()}`);
      });
    });

    const slider = document.getElementById("fontScaleSlider");
    if (slider) {
      slider.addEventListener("input", () => {
        const v = Number(slider.value);
        if (Number.isFinite(v) && v >= 85 && v <= 115) {
          displayPrefs.fontScale = v;
          saveDisplayPrefs(true);
        }
      });
    }

    const cmpEl = document.getElementById("compactDensityToggle");
    if (cmpEl) {
      cmpEl.addEventListener("change", () => {
        displayPrefs.compact = Boolean(cmpEl.checked);
        saveDisplayPrefs(true);
        showToast(displayPrefs.compact ? "Compact density enabled" : "Standard density enabled");
      });
    }

    const rmEl = document.getElementById("reduceMotionToggle");
    if (rmEl) {
      rmEl.addEventListener("change", () => {
        displayPrefs.reduceMotion = Boolean(rmEl.checked);
        saveDisplayPrefs(true);
        showToast(displayPrefs.reduceMotion ? "Reduce Motion enabled" : "UI Animations enabled");
      });
    }

    const sndSlider = document.getElementById("soundVolumeSlider");
    if (sndSlider) {
      sndSlider.addEventListener("input", () => {
        const v = Number(sndSlider.value);
        if (Number.isFinite(v) && v >= 0 && v <= 100) {
          displayPrefs.soundVolume = v;
          if (v > 0 && displayPrefs.soundMuted) displayPrefs.soundMuted = false;
          saveDisplayPrefs(true);
        }
      });
      sndSlider.addEventListener("change", () => {
        if (!displayPrefs.soundMuted && displayPrefs.soundVolume > 0) {
          playSound("check");
        }
      });
    }

    const sndMute = document.getElementById("soundMuteToggle");
    if (sndMute) {
      sndMute.addEventListener("change", () => {
        displayPrefs.soundMuted = Boolean(sndMute.checked);
        saveDisplayPrefs(true);
        if (!displayPrefs.soundMuted) playSound("check");
        showToast(displayPrefs.soundMuted ? "Sound effects muted" : "Sound effects enabled");
      });
    }

    const sndTestBtn = document.getElementById("soundTestBtn");
    if (sndTestBtn) {
      sndTestBtn.addEventListener("click", () => {
        if (displayPrefs.soundMuted || displayPrefs.soundVolume <= 0) {
          showToast("Sound is muted — unmute or raise volume to preview");
          return;
        }
        playSound("autoComplete", { force: true });
      });
    }

    // Unlock Web Audio context on earliest user interaction so background chimes play smoothly
    document.addEventListener("pointerdown", unlockAudioContext, { passive: true });
    document.addEventListener("keydown", unlockAudioContext, { passive: true });

    window.addEventListener("sb-state-hydrated", () => {
      loadDisplayPrefs();
      applyDisplayPrefs();
    });

    // Global In-App Keyboard Shortcuts (1-4 tabs, / search, R refresh, Esc close, ? display/help)
    document.addEventListener("keydown", (e) => {
      const target = e.target;
      const isTyping = target && (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
      );

      // Ctrl+Shift+F ONLY works in Full Screen Drop Menu Overlay Mode (never in Classic Mode)
      if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && (e.key === "F" || e.key === "f")) {
        if (window.__sbDropMenu && typeof window.__sbDropMenu.isOverlayMode === "function" && window.__sbDropMenu.isOverlayMode()) {
          e.preventDefault();
          window.__sbDropMenu.toggle(true);
        }
        return;
      }

      if (e.key === "Escape") {
        let closedSomething = false;
        ["activityModal", "importModal"].forEach((id) => {
          const m = document.getElementById(id);
          if (m && m.classList.contains("open")) { m.classList.remove("open"); closedSomething = true; }
        });
        ["displayPopover", "streakDrawer", "mayorPerksDrawer"].forEach((id) => {
          const d = document.getElementById(id);
          if (d && d.classList.contains("open")) { d.classList.remove("open"); closedSomething = true; }
        });
        const loreTip = document.getElementById("mcLoreTooltip");
        if (loreTip && loreTip.classList.contains("visible")) {
          loreTip.classList.remove("visible", "pinned");
          loreTip.setAttribute("aria-hidden", "true");
          closedSomething = true;
        }
        if (closedSomething) {
          e.__sbModalClosed = true;
          return;
        }
        if (isTyping) {
          target.blur();
          e.__sbModalClosed = true;
          return;
        }
        return;
      }

      if (isTyping || e.ctrlKey || e.altKey || e.metaKey) return;

      // While Fullscreen Drop Menu is active, let dropmenu.js handle navigation keys cleanly
      if (document.body.classList.contains("dropmenu-active")) {
        return;
      }

      const tabMap = { "1": "dailies", "2": "ah", "3": "bazaar", "4": "progression" };
      if (tabMap[e.key]) {
        const tabBtn = document.querySelector(`.main-tab-btn[data-main-tab="${tabMap[e.key]}"]`);
        if (tabBtn) {
          e.preventDefault();
          tabBtn.click();
        }
        return;
      }

      if (e.key === "/") {
        const activeBtn = document.querySelector(".main-tab-btn.active");
        const tab = activeBtn ? activeBtn.getAttribute("data-main-tab") : "dailies";
        const searchId = tab === "ah" ? "ahSearchInput"
                       : tab === "bazaar" ? "bzSearchInput"
                       : tab === "dailies" ? "activitySearchInput"
                       : null;
        if (searchId) {
          const inp = document.getElementById(searchId);
          if (inp) {
            e.preventDefault();
            inp.focus();
            inp.select();
          }
        }
        return;
      }

      if (e.key === "r" || e.key === "R") {
        const activeBtn = document.querySelector(".main-tab-btn.active");
        const tab = activeBtn ? activeBtn.getAttribute("data-main-tab") : "dailies";
        if (tab === "ah") {
          document.getElementById("ahRefreshBtn")?.click();
          showToast("Refreshing Auction House...");
        } else if (tab === "bazaar") {
          document.getElementById("bzRefreshBtn")?.click();
          showToast("Refreshing Bazaar...");
        } else if (tab === "dailies") {
          const refStats = document.getElementById("refreshStatsBtn");
          if (refStats && !refStats.disabled) refStats.click();
          document.getElementById("refreshMayorBtn")?.click();
        } else if (tab === "progression" && window.__renderProgressionGuide) {
          window.__renderProgressionGuide();
          showToast("Refreshed Progression Guide");
        }
        return;
      }

      if (e.key === "?") {
        const dp = document.getElementById("displayPopover");
        if (dp) {
          e.preventDefault();
          dp.classList.toggle("open");
        }
      }
    });
  }


  // ============================================================================
  // Shared Compact Item Catalog & Bazaar Lite Store (v4.3 RAM Optimization)
  // Deduplicates /api/items and /api/bazaar across market, profile & progression
  // ============================================================================
  let _sharedItemCatalog = null;
  let _sharedItemCatalogPromise = null;
  let _sharedBazaarLite = null;
  let _sharedBazaarLiteTs = 0;
  let _sharedBazaarLitePromise = null;

  function _extractSkinHashShared(b64Val) {
    if (!b64Val || typeof b64Val !== "string") return "";
    try {
      const decoded = atob(b64Val.trim());
      const m = decoded.match(/textures\.minecraft\.net\/texture\/([a-f0-9]+)/i);
      return m ? m[1] : "";
    } catch (_) {
      return "";
    }
  }

  function _normalizeItemKeyShared(str) {
    return String(str || "")
      .replace(/§[0-9a-fk-or]/gi, "")
      .replace(/[✪✦⚚◆◇✿❁✎✧⬟⚶❤❈❂⚔⸕☘✎♣★☆]/g, " ")
      .replace(/^\[lvl\s*\d+\]\s*/i, "")
      .replace(/['’]s\b/gi, "")
      .replace(/['’]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  async function ensureSharedItemCatalog() {
    if (_sharedItemCatalog) return _sharedItemCatalog;
    if (_sharedItemCatalogPromise) return _sharedItemCatalogPromise;
    _sharedItemCatalogPromise = (async () => {
      try {
        let itemsData = null;
        try {
          const r = await fetch("/api/items");
          if (r.ok) itemsData = await r.json();
        } catch (_) {}
        if (!itemsData?.items) {
          const r2 = await fetch("https://api.hypixel.net/v2/resources/skyblock/items");
          if (r2.ok) itemsData = await r2.json();
        }
        if (itemsData && Array.isArray(itemsData.items)) {
          const byId = Object.create(null);
          const byNormName = Object.create(null);
          const accessories = [];
          for (const it of itemsData.items) {
            if (!it?.id) continue;
            const cat = (it.category || "").toLowerCase();
            const entry = {
              id: it.id,
              name: it.name || it.id,
              tier: it.tier || "COMMON",
              material: it.material || "",
              durability: Number(it.durability || 0),
              skinHash: _extractSkinHashShared(it.skin?.value),
              glowing: Boolean(it.glowing),
              category: cat,
              npcSell: Number(it.npc_sell_price || 0),
              soulbound: Boolean(it.soulbound)
            };
            if (Array.isArray(it.upgrade_costs) && it.upgrade_costs.length) {
              entry.upgradeCosts = it.upgrade_costs;
            }
            if (Array.isArray(it.gemstone_slots) && it.gemstone_slots.length) {
              entry.gemstoneSlots = it.gemstone_slots;
            }
            if (it.prestige && it.prestige.item_id) {
              entry.prestige = it.prestige;
            }
            byId[it.id] = entry;
            const nk = _normalizeItemKeyShared(entry.name);
            if (nk && !byNormName[nk]) byNormName[nk] = entry;
            if (cat === "accessory" && !entry.soulbound && entry.name) {
              accessories.push({ id: entry.id, name: entry.name, tier: entry.tier });
            }
          }
          _sharedItemCatalog = { byId, byNormName, accessories };
        }
      } catch (_) {}
      _sharedItemCatalogPromise = null;
      return _sharedItemCatalog;
    })();
    return _sharedItemCatalogPromise;
  }

  function updateSharedBazaarLite(productsObj) {
    if (!productsObj || typeof productsObj !== "object") return _sharedBazaarLite;
    const map = Object.create(null);
    for (const [k, v] of Object.entries(productsObj)) {
      const qs = v?.quick_status;
      if (!qs) continue;
      map[k] = {
        buy: Number(qs.buyPrice || 0),
        sell: Number(qs.sellPrice || 0)
      };
    }
    _sharedBazaarLite = map;
    _sharedBazaarLiteTs = Date.now();
    try {
      if (window.SBWidget && window.SBWidget.shards && typeof window.SBWidget.shards.ingestSharedBazaarLite === "function") {
        window.SBWidget.shards.ingestSharedBazaarLite(_sharedBazaarLite, true);
      }
    } catch (_) {}
    return _sharedBazaarLite;
  }

  async function ensureSharedBazaarLite(force = false) {
    if (_sharedBazaarLite && !force && (Date.now() - _sharedBazaarLiteTs) < 120000) {
      return _sharedBazaarLite;
    }
    if (_sharedBazaarLitePromise && !force) return _sharedBazaarLitePromise;
    _sharedBazaarLitePromise = (async () => {
      try {
        let bzData = null;
        try {
          const r = await fetch(force ? "/api/bazaar?refresh=1" : "/api/bazaar");
          if (r.ok) bzData = await r.json();
        } catch (_) {}
        if (!bzData?.products) {
          const r2 = await fetch("https://api.hypixel.net/v2/skyblock/bazaar");
          if (r2.ok) bzData = await r2.json();
        }
        if (bzData?.products) updateSharedBazaarLite(bzData.products);
      } catch (_) {}
      _sharedBazaarLitePromise = null;
      return _sharedBazaarLite || Object.create(null);
    })();
    return _sharedBazaarLitePromise;
  }

  let _sharedSkyHelperPrices = null;
  let _sharedSkyHelperPricesTs = 0;
  let _sharedSkyHelperPricesPromise = null;

  async function ensureSharedSkyHelperPrices(force = false) {
    if (_sharedSkyHelperPrices && !force && (Date.now() - _sharedSkyHelperPricesTs) < 300000) {
      return _sharedSkyHelperPrices;
    }
    if (_sharedSkyHelperPricesPromise && !force) return _sharedSkyHelperPricesPromise;
    _sharedSkyHelperPricesPromise = (async () => {
      try {
        const r = await fetch(force ? "/api/prices?refresh=1" : "/api/prices");
        if (r.ok) {
          const data = await r.json();
          if (data && typeof data === "object" && !data.error) {
            _sharedSkyHelperPrices = data;
            _sharedSkyHelperPricesTs = Date.now();
          }
        }
      } catch (_) {}
      _sharedSkyHelperPricesPromise = null;
      return _sharedSkyHelperPrices || Object.create(null);
    })();
    return _sharedSkyHelperPricesPromise;
  }

  const RNG_CHAT_ITEM_ALIASES = Object.freeze({
    judgement_core: "JUDGEMENT_CORE",
    overflux_capacitor: "OVERFLUX_CAPACITOR",
    warden_heart: "WARDEN_HEART",
    scythe_blade: "SCYTHE_BLADE",
    shard_of_the_shredded: "SHARD_OF_THE_SHREDDED",
    digested_mosquito: "DIGESTED_MOSQUITO",
    fly_swatter: "FLY_SWATTER",
    tarantula_talisman: "TARANTULA_TALISMAN",
    beheaded_horror: "BEHEADED_HORROR",
    smite_vii: "ENCHANTMENT_SMITE_7",
    smite_vi: "ENCHANTMENT_SMITE_6",
    bane_of_arthropods_vii: "ENCHANTMENT_BANE_OF_ARTHROPODS_7",
    bane_of_arthropods_vi: "ENCHANTMENT_BANE_OF_ARTHROPODS_6",
    critical_vi: "ENCHANTMENT_CRITICAL_6",
    ender_slayer_vii: "ENCHANTMENT_ENDER_SLAYER_7",
    ender_slayer_vi: "ENCHANTMENT_ENDER_SLAYER_6",
    sharpness_vii: "ENCHANTMENT_SHARPNESS_7",
    sharpness_vi: "ENCHANTMENT_SHARPNESS_6",
    giant_killer_vii: "ENCHANTMENT_GIANT_KILLER_7",
    power_vii: "ENCHANTMENT_POWER_7",
    power_vi: "ENCHANTMENT_POWER_6",
    chimera_i: "ENCHANTMENT_CHIMERA_1",
    chimera: "ENCHANTMENT_CHIMERA_1",
    fatal_tempo_i: "ENCHANTMENT_FATAL_TEMPO_1",
    inferno_i: "ENCHANTMENT_INFERNO_1",
    duplex_i: "ENCHANTMENT_DUPLEX_1",
    flash_i: "ENCHANTMENT_FLASH_1",
    necron_handle: "NECRON_HANDLE",
    necrons_handle: "NECRON_HANDLE",
    shadow_warp: "SHADOW_WARP_SCROLL",
    implosion: "IMPLOSION_SCROLL",
    wither_shield: "WITHER_SHIELD_SCROLL",
    first_master_star: "FIRST_MASTER_STAR",
    second_master_star: "SECOND_MASTER_STAR",
    third_master_star: "THIRD_MASTER_STAR",
    fourth_master_star: "FOURTH_MASTER_STAR",
    fifth_master_star: "FIFTH_MASTER_STAR",
    divan_alloy: "DIVAN_ALLOY",
    divans_alloy: "DIVAN_ALLOY",
    quick_claw: "QUICK_CLAW",
    jaderald: "JADERALD",
    precious_pearl: "PRECIOUS_PEARL",
    shattered_locket: "SHATTERED_LOCKET",
    daedalus_stick: "DAEDALUS_STICK",
    minos_relic: "MINOS_RELIC",
    griffin_feather: "GRIFFIN_FEATHER",
    radioactive_vial: "RADIOACTIVE_VIAL",
    giant_tooth: "GIANT_TOOTH",
    giant_sword: "GIANTS_SWORD",
    giants_sword: "GIANTS_SWORD",
    dark_claymore: "DARK_CLAYMORE",
    scatha: "SCATHA;4",
    bal: "BAL;4",
    phoenix: "PHOENIX;4",
    baby_yeti: "BABY_YETI;4",
    ender_dragon: "ENDER_DRAGON;4"
  });

  const ROMAN_TO_INT_SHARED = Object.freeze({
    I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10
  });

  async function resolveLiveItemPrice(rawName, qty = 1) {
    const clean = stripMcColors(String(rawName || "")).trim();
    const safeQty = Math.max(1, Math.floor(Number(qty) || 1));
    if (!clean) {
      return { itemId: "", unitPrice: 0, totalPrice: 0, source: "unknown", tier: "COMMON" };
    }

    const [catalog, bz, prices] = await Promise.all([
      ensureSharedItemCatalog().catch(() => null),
      ensureSharedBazaarLite(false).catch(() => null),
      ensureSharedSkyHelperPrices(false).catch(() => null)
    ]);

    let candidateId = "";
    let tier = "RARE";
    let npcSell = 0;

    // 1. Enchanted Book (<Name> <Roman>) pattern
    const bookMatch = clean.match(/^Enchanted Book\s*\((.+?)\s+(I|II|III|IV|V|VI|VII|VIII|IX|X)\)$/i);
    if (bookMatch) {
      const enchBase = _normalizeItemKeyShared(bookMatch[1]).toUpperCase();
      const lvl = ROMAN_TO_INT_SHARED[bookMatch[2].toUpperCase()] || 1;
      candidateId = `ENCHANTMENT_${enchBase}_${lvl}`;
      tier = lvl >= 6 ? "EPIC" : "RARE";
    }

    // 2. Curated RNG alias table
    const norm = _normalizeItemKeyShared(clean);
    if (!candidateId && norm && RNG_CHAT_ITEM_ALIASES[norm]) {
      candidateId = RNG_CHAT_ITEM_ALIASES[norm];
    }

    // 3. Catalog lookup by normalized name or exact uppercase ID
    if (catalog) {
      const upperGuess = norm.toUpperCase();
      const catHit = (candidateId && catalog.byId[candidateId])
        || (norm && catalog.byNormName[norm])
        || (upperGuess && catalog.byId[upperGuess])
        || null;
      if (catHit) {
        if (!candidateId) candidateId = catHit.id;
        tier = catHit.tier || tier;
        npcSell = Number(catHit.npcSell || 0);
      }
    }

    if (!candidateId && norm) {
      candidateId = norm.toUpperCase();
    }

    // 4. Price lookup priority: SkyHelper LBIN/Prices -> Bazaar -> NPC sell
    let unitPrice = 0;
    let source = "unknown";
    if (prices && candidateId) {
      const pVal = Number(prices[candidateId] ?? prices[candidateId.toLowerCase()] ?? 0);
      if (pVal > 0) {
        unitPrice = pVal;
        source = "lbin";
      }
    }
    if (unitPrice <= 0 && bz && candidateId && bz[candidateId]) {
      const bzVal = Number(bz[candidateId].sell || bz[candidateId].buy || 0);
      if (bzVal > 0) {
        unitPrice = bzVal;
        source = "bazaar";
      }
    }
    if (unitPrice <= 0 && npcSell > 0) {
      unitPrice = npcSell;
      source = "npc";
    }

    return {
      itemId: candidateId,
      unitPrice,
      totalPrice: unitPrice * safeQty,
      source,
      tier
    };
  }

  window.SBWidget = {
    DISPLAY_PREFS_KEY,
    escapeHtml,
    showToast,
    stripMcColors,
    fmtDurationShort,
    fmtCoins,
    parseCoinInput,
    debounce,
    copyCommand,
    animateNumber,
    renderSkeleton,
    playSound,
    isDropMenuActive: () => document.body.classList.contains("dropmenu-active"),
    toggleDropMenu: (notifyHost = true) => {
      if (window.__sbDropMenu && typeof window.__sbDropMenu.toggle === "function") {
        window.__sbDropMenu.toggle(notifyHost);
      }
    },
    getDisplayPrefs: () => ({ ...displayPrefs }),
    getMenuVariant: () => (VALID_MENU_VARIANTS.includes(displayPrefs.menuVariant) ? displayPrefs.menuVariant : "persona3"),
    applyDisplayPrefsFromDisk: (prefs) => {
      if (!prefs || typeof prefs !== "object") return;
      if (VALID_THEMES.includes(prefs.theme)) displayPrefs.theme = prefs.theme;
      if (VALID_MENU_VARIANTS.includes(prefs.menuVariant)) displayPrefs.menuVariant = prefs.menuVariant;
      const sc = Number(prefs.fontScale);
      if (Number.isFinite(sc) && sc >= 85 && sc <= 115) displayPrefs.fontScale = sc;
      if (typeof prefs.compact === "boolean") displayPrefs.compact = prefs.compact;
      if (typeof prefs.reduceMotion === "boolean") displayPrefs.reduceMotion = prefs.reduceMotion;
      if (typeof prefs.soundMuted === "boolean") displayPrefs.soundMuted = prefs.soundMuted;
      const sv = Number(prefs.soundVolume);
      if (Number.isFinite(sv) && sv >= 0 && sv <= 100) displayPrefs.soundVolume = sv;
      try { localStorage.setItem(DISPLAY_PREFS_KEY, JSON.stringify(displayPrefs)); } catch (_) {}
      applyDisplayPrefs();
    },
    ensureSharedItemCatalog,
    updateSharedBazaarLite,
    ensureSharedBazaarLite,
    ensureSharedSkyHelperPrices,
    resolveLiveItemPrice,
    bridge: {}
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireDisplayAndShortcuts);
  } else {
    wireDisplayAndShortcuts();
  }
})();
