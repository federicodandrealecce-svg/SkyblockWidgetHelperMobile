
    (function () {
      const STORAGE_KEY = "hypixel_sb_dailies_v3";
      const MIGRATION_KEY = "hypixel_sb_foraging_migrated_v1";
      const COLLAPSE_KEY = "hypixel_sb_widget_collapse_v1";
      const STATS_KEY = "hypixel_sb_hypixel_v2_stats_v1";
      const STREAK_KEY = "hypixel_sb_streak_v2";
      const PG_CHECKS_SHARED_KEY = "hypixel_sb_prog_checks_v1";
      const WATCHLIST_SHARED_KEY = "hypixel_sb_watchlists_v1";
      const MARKET_PREFS_SHARED_KEY = "hypixel_sb_market_prefs_v1";
      const PRICE_HIST_SHARED_KEY = "hypixel_sb_price_hist_v1";
      const NW_HIST_SHARED_KEY = "hypixel_sb_nw_history_v1";
      const GRIND_KEY = "hypixel_sb_grind_session_v1";

      const FORAGING_QUESTS = [
        {
          id: "for-1",
          title: "Galatea Daily Tree Gift & Whispers",
          island: "Galatea",
          notes: "Claim daily Heart of the Forest whispers and tree-cutting bonuses in Galatea.",
          commands: ["/warp galatea", "/hotf"],
          urgent: true,
          completed: false,
          completedAt: null
        },
        {
          id: "for-2",
          title: "Galatea Agathas Contest & Fig / Mangrove Grind",
          island: "Galatea",
          notes: "Participate in Agatha's Foraging Contest for Starlyn Prizes and Forest Essence.",
          commands: ["/warp galatea"],
          urgent: false,
          completed: false,
          completedAt: null
        },
        {
          id: "for-3",
          title: "Galatea Hunting & Attribute Shards",
          island: "Galatea",
          notes: "Hunt Galatea wildlife and fuse daily Attribute Shards at the Hunting Box.",
          commands: ["/warp galatea", "/hb"],
          urgent: false,
          completed: false,
          completedAt: null
        },
        {
          id: "for-4",
          title: "Galatea Moonglade & Sea Lumies Check",
          island: "Galatea",
          notes: "Harvest glowing Sea Lumies and check Moonglade Beacon buffs.",
          commands: ["/warp galatea"],
          urgent: false,
          completed: false,
          completedAt: null
        },
        {
          id: "for-5",
          title: "Thorrus Daily Foraging Commissions",
          island: "Thorrus",
          notes: "Complete Thorrus's daily Foraging contracts for bonus HOTF XP and Forest Whispers.",
          commands: ["/warp galatea", "/hotf"],
          urgent: true,
          completed: false,
          completedAt: null
        },
        {
          id: "for-6",
          title: "Thorrus Timber & Sapling Delivery",
          island: "Thorrus",
          notes: "Deliver requested enchanted logs and rare saplings to Thorrus for reputation & coins.",
          commands: ["/warp galatea"],
          urgent: false,
          completed: false,
          completedAt: null
        },
        {
          id: "for-7",
          title: "Thorrus Heart of the Forest Token Check",
          island: "Thorrus",
          notes: "Spend accumulated Forest Whispers and check Peak of the Forest upgrades.",
          commands: ["/hotf"],
          urgent: false,
          completed: false,
          completedAt: null
        }
      ];

      const DEFAULT_ACTIVITIES = [
        {
          id: "def-1",
          title: "Experimentation Table (Superpairs)",
          island: "Private Island",
          notes: "Daily Chronomatron, Ultrasequencer & Superpairs for Enchanting XP and T7 books.",
          commands: ["/et", "/warp home"],
          urgent: true,
          completed: false,
          completedAt: null
        },
        {
          id: "def-2",
          title: "Dwarven Mines Daily Commissions (4x Bonus)",
          island: "Dwarven Mines",
          notes: "First 4 commissions of the day give +900 HOTM XP each.",
          commands: ["/warp dwarves", "/commissions"],
          urgent: true,
          completed: false,
          completedAt: null
        },
        {
          id: "def-3",
          title: "Fetchur & Puzzler Daily Quests",
          island: "Dwarven Mines",
          notes: "Bring Fetchur's daily item and solve Puzzler for Mithril Powder & coins.",
          commands: ["/warp dwarves"],
          urgent: false,
          completed: false,
          completedAt: null
        },
        {
          id: "def-4",
          title: "Collect & Refill Forge Slots",
          island: "Dwarven Mines",
          notes: "Claim finished Forge crafts and queue new refined materials.",
          commands: ["/warp forge"],
          urgent: true,
          completed: false,
          completedAt: null
        },
        ...FORAGING_QUESTS,
        {
          id: "def-5",
          title: "Garden Visitors & Composter",
          island: "Garden",
          notes: "Serve Visitors for Copper & Farming XP; refill Organic Matter and Fuel.",
          commands: ["/warp garden", "/desk"],
          urgent: false,
          completed: false,
          completedAt: null
        },
        {
          id: "def-6",
          title: "Heavy Pearls (Matriarch)",
          island: "Crimson Isle",
          notes: "Harvest 3 daily Heavy Pearls inside the Belly of the Beast.",
          commands: ["/warp crimson"],
          urgent: true,
          completed: false,
          completedAt: null
        },
        {
          id: "def-7",
          title: "Crimson Isle Faction Daily Quests",
          island: "Crimson Isle",
          notes: "Complete your 5 Barbarian or Mage board quests for Reputation.",
          commands: ["/warp crimson"],
          urgent: false,
          completed: false,
          completedAt: null
        },
        {
          id: "def-8",
          title: "Crystal Hollows Nucleus / Commissions",
          island: "Crystal Hollows",
          notes: "Check pass timer and run Crystal Hollows commissions or Nucleus.",
          commands: ["/warp hollows"],
          urgent: false,
          completed: false,
          completedAt: null
        },
        {
          id: "def-9",
          title: "Rift Timecharms & Caducous Feeder",
          island: "The Rift",
          notes: "Use daily free Rift infusion and check Motes / Agaricus farming.",
          commands: ["/warp rift"],
          urgent: false,
          completed: false,
          completedAt: null
        },
        {
          id: "def-10",
          title: "Daily Dungeon Runs (First 5 S+ Bonus)",
          island: "Dungeon Hub",
          notes: "First 5 runs grant bonus Catacombs & Class XP.",
          commands: ["/warp dhub", "/dn"],
          urgent: false,
          completed: false,
          completedAt: null
        },
        {
          id: "def-11",
          title: "NPC Buy Limits (Ice, Quartz, Dandelion)",
          island: "Hub",
          notes: "Buy daily 640 stack limit items from Builder and flip on Bazaar.",
          commands: ["/hub", "/bz"],
          urgent: false,
          completed: false,
          completedAt: null
        },
        {
          id: "def-12",
          title: "Collect Minions & Kat Pet Upgrade",
          island: "Private Island",
          notes: "Empty minions, collect enchanted hoppers, check Kat.",
          commands: ["/is", "/pets"],
          urgent: false,
          completed: false,
          completedAt: null
        }
      ];

      // Section definitions with inline SVG icons & themes
      const ICONS = {
        urgent: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c.5 4-3 6-3 10a5 5 0 0 0 10 0c0-3-2-5-2-8-1.5 1.5-2.5 2-3.5 1.5C13 4.5 12.8 3 12 2z"/></svg>`,
        mining: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.5 19 10l-9 9-4.5-4.5 9-9z"/><path d="M3 21l4-4"/><path d="M16 4l4 4"/></svg>`,
        foraging: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-7"/><path d="M12 2 5 11h4l-3 6h12l-3-6h4L12 2z"/></svg>`,
        garden: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22V12"/><path d="M12 12C12 7 7 4 3 5c0 4 3 8 9 7z"/><path d="M12 12c0-5 5-8 9-7 0 4-3 8-9 7z"/></svg>`,
        crimson: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`,
        dungeon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><path d="M8 20v2h8v-2"/><path d="m12.5 17-.5-1-.5 1h1z"/><path d="M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20"/></svg>`,
        rift: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
        hub: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v10"/><path d="M9 10h6"/></svg>`,
        island: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>`,
        end: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
        completed: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
      };

      const CATEGORY_SECTIONS = [
        {
          id: "mining",
          title: "Mining",
          subtitle: "Dwarven & Hollows",
          islands: ["Dwarven Mines", "Crystal Hollows"],
          defaultIsland: "Dwarven Mines",
          defaultCmd: "/warp dwarves",
          accent: "var(--sb-aqua)",
          dim: "var(--sb-aqua-dim)",
          icon: ICONS.mining,
          hasSubtabs: true
        },
        {
          id: "foraging",
          title: "Foraging",
          subtitle: "Galatea & Thorrus",
          islands: ["Galatea", "Thorrus"],
          defaultIsland: "Galatea",
          defaultCmd: "/warp galatea",
          accent: "var(--sb-forest)",
          dim: "var(--sb-forest-dim)",
          icon: ICONS.foraging,
          hasSubtabs: true
        },
        {
          id: "garden",
          title: "Garden",
          islands: ["Garden"],
          defaultIsland: "Garden",
          defaultCmd: "/warp garden",
          accent: "var(--sb-lime)",
          dim: "var(--sb-lime-dim)",
          icon: ICONS.garden
        },
        {
          id: "crimson",
          title: "Crimson Isle",
          islands: ["Crimson Isle"],
          defaultIsland: "Crimson Isle",
          defaultCmd: "/warp crimson",
          accent: "var(--sb-orange)",
          dim: "var(--sb-orange-dim)",
          icon: ICONS.crimson
        },
        {
          id: "dungeon",
          title: "Dungeon Hub",
          islands: ["Dungeon Hub"],
          defaultIsland: "Dungeon Hub",
          defaultCmd: "/warp dhub",
          accent: "var(--sb-rose)",
          dim: "var(--sb-rose-dim)",
          icon: ICONS.dungeon
        },
        {
          id: "rift",
          title: "The Rift",
          islands: ["The Rift"],
          defaultIsland: "The Rift",
          defaultCmd: "/warp rift",
          accent: "var(--sb-violet)",
          dim: "var(--sb-violet-dim)",
          icon: ICONS.rift
        },
        {
          id: "hub",
          title: "Hub",
          islands: ["Hub"],
          defaultIsland: "Hub",
          defaultCmd: "/hub",
          accent: "var(--sb-gold)",
          dim: "var(--sb-gold-dim)",
          icon: ICONS.hub
        },
        {
          id: "island",
          title: "Private Island",
          islands: ["Private Island"],
          defaultIsland: "Private Island",
          defaultCmd: "/is",
          accent: "var(--sb-indigo)",
          dim: "var(--sb-indigo-dim)",
          icon: ICONS.island
        },
        {
          id: "other",
          title: "The End & Other",
          islands: ["The End", "Other"],
          defaultIsland: "The End",
          defaultCmd: "/warp end",
          accent: "var(--sb-fuchsia)",
          dim: "var(--sb-fuchsia-dim)",
          icon: ICONS.end,
          hideWhenEmpty: true
        }
      ];

      let activities = [];
      let selectedIsland = "All";
      let searchQuery = "";
      let collapsedMap = {};
      let subtabState = { mining: "All", foraging: "All" };
      let parsedImportData = null;

      let statState = {
        username: "",
        uuid: "",
        profiles: [],
        selectedProfileId: "",
        preferredSkill: "",
        lastFetched: "",
        panelCollapsed: false,
        isDemo: false
      };

      function loadState() {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) activities = parsed;
          }
        } catch (_) {}

        if (activities.length === 0) {
          activities = JSON.parse(JSON.stringify(DEFAULT_ACTIVITIES));
          localStorage.setItem(MIGRATION_KEY, "1");
          saveActivities();
        } else if (!localStorage.getItem(MIGRATION_KEY)) {
          // Non-destructive migration of Galatea & Thorrus Foraging quests
          const existingTitles = new Set(activities.map((a) => (a.title || "").trim().toLowerCase()));
          FORAGING_QUESTS.forEach((fq) => {
            if (!existingTitles.has(fq.title.toLowerCase())) {
              activities.push(JSON.parse(JSON.stringify(fq)));
            }
          });
          localStorage.setItem(MIGRATION_KEY, "1");
          saveActivities();
        }

        try {
          collapsedMap = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || "{}") || {};
        } catch (_) { collapsedMap = {}; }

        try {
          const st = JSON.parse(localStorage.getItem(STATS_KEY) || "null");
          if (st && typeof st === "object") statState = { ...statState, ...st };
        } catch (_) {}

        try {
          const sr = JSON.parse(localStorage.getItem(STREAK_KEY) || "null");
          if (sr && typeof sr === "object") streakState = { ...streakState, ...sr };
        } catch (_) {}

        try {
          const gs = JSON.parse(localStorage.getItem(GRIND_KEY) || "null");
          if (gs && typeof gs === "object") grindSession = normalizeGrindSession(gs);
        } catch (_) {}
      }

      let streakState = {
        autoResetEnabled: true,
        threshold: "any",
        lastUtcDate: "",
        currentStreak: 0,
        bestStreak: 0,
        history: [],
        eventsCollapsed: false,
        showAllEvents: false,
        desktopAlerts: true,
        miniHud: false,
        miniHudHideDone: false,
        miniHudAutoNext: true,
        lastUtcWeek: "",
        autoSyncEt: true,
        autoSyncForgeUrgent: true,
        filterByProfile: true,
        autoRngAlert: true,
        logProgress: { date: "", commissions: 0, heavyPearls: 0, factionQuests: 0 }
      };

      let grindSession = {
        running: false,
        startedAt: null,
        accumulatedMs: 0,
        collapsed: false,
        drops: []
      };

      function normalizeGrindSession(raw) {
        const src = raw && typeof raw === "object" ? raw : {};
        const acc = Number(src.accumulatedMs);
        const started = Number(src.startedAt);
        const drops = Array.isArray(src.drops)
          ? src.drops.slice(0, 100).map((d) => ({
              id: String(d?.id || ("rng-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6))),
              item: String(d?.item || "Unknown Drop").slice(0, 120),
              itemId: String(d?.itemId || ""),
              tier: String(d?.tier || "rare"),
              qty: Math.max(1, Math.floor(Number(d?.qty) || 1)),
              mf: Math.max(0, Math.floor(Number(d?.mf) || 0)),
              unitPrice: Math.max(0, Number(d?.unitPrice) || 0),
              totalPrice: Math.max(0, Number(d?.totalPrice) || 0),
              source: String(d?.source || "unknown"),
              ts: Number(d?.ts) || Date.now(),
              manual: Boolean(d?.manual),
              test: Boolean(d?.test)
            }))
          : [];
        return {
          running: Boolean(src.running && Number.isFinite(started) && started > 0),
          startedAt: Boolean(src.running && Number.isFinite(started) && started > 0) ? started : null,
          accumulatedMs: Number.isFinite(acc) && acc >= 0 ? acc : 0,
          collapsed: Boolean(src.collapsed),
          drops
        };
      }

      const firedTrayAlerts = new Set();
      async function sendDesktopNotification(dedupeKey, title, message, soundKind = "alert") {
        if (streakState.desktopAlerts === false) return;
        if (dedupeKey && firedTrayAlerts.has(dedupeKey)) return;
        if (dedupeKey) firedTrayAlerts.add(dedupeKey);
        if (soundKind && window.SBWidget && window.SBWidget.playSound) {
          window.SBWidget.playSound(soundKind);
        }
        try {
          await fetch("/api/notify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title, message })
          });
        } catch (_) {}
      }
      window.__sbSendTrayAlert = sendDesktopNotification;

      let diskSyncTimer = null;
      let diskAvailable = false;

      function buildDiskStatePayload() {
        let pgChecks = {};
        let watchlists = { ah: [], bz: [] };
        let marketPrefs = null;
        let priceHistory = null;
        let nwHistory = null;
        try { pgChecks = JSON.parse(localStorage.getItem(PG_CHECKS_SHARED_KEY) || "{}") || {}; } catch (_) {}
        try { watchlists = JSON.parse(localStorage.getItem(WATCHLIST_SHARED_KEY) || '{"ah":[],"bz":[]}') || { ah: [], bz: [] }; } catch (_) {}
        try { marketPrefs = JSON.parse(localStorage.getItem(MARKET_PREFS_SHARED_KEY) || "null"); } catch (_) {}
        try { priceHistory = JSON.parse(localStorage.getItem(PRICE_HIST_SHARED_KEY) || "null"); } catch (_) {}
        try { nwHistory = JSON.parse(localStorage.getItem(NW_HIST_SHARED_KEY) || "null"); } catch (_) {}
        let savedProfiles = [];
        if (window.SBWidget && window.SBWidget.bridge && typeof window.SBWidget.bridge.getSavedProfiles === "function") {
          savedProfiles = window.SBWidget.bridge.getSavedProfiles();
        } else {
          try { savedProfiles = JSON.parse(localStorage.getItem("hypixel_sb_saved_profiles_v1") || "[]") || []; } catch (_) {}
        }
        const displayPrefs = window.SBWidget ? window.SBWidget.getDisplayPrefs() : null;
        return {
          schemaVersion: 29,
          updatedAt: new Date().toISOString(),
          activities,
          collapsedMap,
          statState,
          streakState,
          grindSession,
          pgChecks,
          watchlists,
          marketPrefs,
          priceHistory,
          nwHistory,
          savedProfiles,
          displayPrefs
        };
      }

      async function pushStateToDiskNow() {
        const badge = document.getElementById("diskSyncBadge");
        try {
          const body = JSON.stringify(buildDiskStatePayload());
          const r = await fetch("/api/state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body
          });
          if (r.ok) {
            diskAvailable = true;
            if (badge) { badge.textContent = "● Disk Synced"; badge.style.color = "var(--sb-green)"; }
          }
        } catch (_) {
          if (badge) { badge.textContent = "○ Browser Storage"; badge.style.color = "var(--text-muted)"; }
        }
      }

      function scheduleDiskSync() {
        clearTimeout(diskSyncTimer);
        diskSyncTimer = setTimeout(pushStateToDiskNow, 400);
      }

      window.__sbDiskState = {
        sync: scheduleDiskSync,
        pushNow: pushStateToDiskNow
      };

      window.addEventListener("beforeunload", () => {
        if (!diskAvailable || !navigator.sendBeacon) return;
        try {
          const blob = new Blob([JSON.stringify(buildDiskStatePayload())], { type: "application/json" });
          navigator.sendBeacon("/api/state", blob);
        } catch (_) {}
      });

      async function hydrateStateFromDisk() {
        const badge = document.getElementById("diskSyncBadge");
        try {
          const r = await fetch("/api/state");
          if (!r.ok) return false;
          const data = await r.json();
          diskAvailable = true;
          if (badge) { badge.textContent = "● Disk Synced"; badge.style.color = "var(--sb-green)"; }
          if (data && typeof data === "object" && Object.keys(data).length > 0) {
            if (Array.isArray(data.activities) && data.activities.length > 0) {
              activities = data.activities;
              try { localStorage.setItem(STORAGE_KEY, JSON.stringify(activities)); } catch (_) {}
              try { localStorage.setItem(MIGRATION_KEY, "1"); } catch (_) {}
            }
            if (data.collapsedMap && typeof data.collapsedMap === "object") {
              collapsedMap = data.collapsedMap;
              try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify(collapsedMap)); } catch (_) {}
            }
            if (data.statState && typeof data.statState === "object") {
              statState = { ...statState, ...data.statState };
              try { localStorage.setItem(STATS_KEY, JSON.stringify(statState)); } catch (_) {}
            }
            if (data.streakState && typeof data.streakState === "object") {
              streakState = { ...streakState, ...data.streakState };
              try { localStorage.setItem(STREAK_KEY, JSON.stringify(streakState)); } catch (_) {}
            }
            if (data.grindSession && typeof data.grindSession === "object") {
              grindSession = normalizeGrindSession(data.grindSession);
              try { localStorage.setItem(GRIND_KEY, JSON.stringify(grindSession)); } catch (_) {}
            }
            if (data.pgChecks && typeof data.pgChecks === "object") {
              try { localStorage.setItem(PG_CHECKS_SHARED_KEY, JSON.stringify(data.pgChecks)); } catch (_) {}
            }
            if (data.watchlists && typeof data.watchlists === "object") {
              try { localStorage.setItem(WATCHLIST_SHARED_KEY, JSON.stringify(data.watchlists)); } catch (_) {}
            }
            if (data.marketPrefs && typeof data.marketPrefs === "object") {
              try { localStorage.setItem(MARKET_PREFS_SHARED_KEY, JSON.stringify(data.marketPrefs)); } catch (_) {}
            }
            if (data.priceHistory && typeof data.priceHistory === "object") {
              try { localStorage.setItem(PRICE_HIST_SHARED_KEY, JSON.stringify(data.priceHistory)); } catch (_) {}
            }
            if (data.nwHistory && typeof data.nwHistory === "object") {
              try { localStorage.setItem(NW_HIST_SHARED_KEY, JSON.stringify(data.nwHistory)); } catch (_) {}
            }
            if (Array.isArray(data.savedProfiles)) {
              if (window.SBWidget && window.SBWidget.bridge && typeof window.SBWidget.bridge.setSavedProfilesFromDisk === "function") {
                window.SBWidget.bridge.setSavedProfilesFromDisk(data.savedProfiles);
              } else {
                try { localStorage.setItem("hypixel_sb_saved_profiles_v1", JSON.stringify(data.savedProfiles)); } catch (_) {}
              }
            }
            if (data.displayPrefs && typeof data.displayPrefs === "object" && window.SBWidget) {
              window.SBWidget.applyDisplayPrefsFromDisk(data.displayPrefs);
            }
            window.dispatchEvent(new Event("sb-state-hydrated"));
            return true;
          } else {
            scheduleDiskSync();
            return false;
          }
        } catch (_) {
          if (badge) { badge.textContent = "○ Browser Storage"; badge.style.color = "var(--text-muted)"; }
          return false;
        }
      }

      function saveActivities() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(activities)); } catch (_) {}
        renderStreakUI();
        scheduleDiskSync();
      }
      function saveCollapse() {
        try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify(collapsedMap)); } catch (_) {}
        scheduleDiskSync();
      }
      function saveStats() {
        try { localStorage.setItem(STATS_KEY, JSON.stringify(statState)); } catch (_) {}
        scheduleDiskSync();
      }
      function saveStreak() {
        try { localStorage.setItem(STREAK_KEY, JSON.stringify(streakState)); } catch (_) {}
        scheduleDiskSync();
      }
      function saveGrindSession() {
        try { localStorage.setItem(GRIND_KEY, JSON.stringify(grindSession)); } catch (_) {}
        scheduleDiskSync();
      }

      const showToast = (msg) => window.SBWidget.showToast(msg);
      const escapeHtml = (str) => window.SBWidget.escapeHtml(str);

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
            const prev = btn.textContent;
            btn.textContent = "✓";
            btn.classList.add("copied");
            setTimeout(() => { btn.textContent = prev; btn.classList.remove("copied"); }, 1200);
          }
          showToast(`Copied ${text}`);
        } catch (_) {
          showToast("Copy failed");
        }
      }

      // ==========================================
      // v2.6.1 SMART DAILIES, FETCHUR SOLVER, JACOB'S CROPS & LOG AUTOMATION
      // ==========================================
      const FETCHUR_ITEMS = [
        { item: "20x Yellow Stained Glass", hint: "yellow and see through" },
        { item: "1x Compass", hint: "circular and sometimes moves" },
        { item: "20x Mithril", hint: "expensive minerals" },
        { item: "1x Firework Rocket", hint: "useful during celebrations" },
        { item: "1x Cheap / Decent / Black Coffee", hint: "hot and gives energy" },
        { item: "1x Iron or Wood Door", hint: "tall and can be opened" },
        { item: "3x Rabbit's Foot", hint: "brown and fluffy" },
        { item: "1x Superboom TNT", hint: "explosive but more than usual" },
        { item: "1x Pumpkin", hint: "wearable and grows" },
        { item: "1x Flint and Steel", hint: "shiny and makes sparks" },
        { item: "50x Emerald", hint: "green and some dudes trade stuff for it" },
        { item: "50x Red Wool", hint: "red and soft" }
      ];

      function getFetchurDailyItem(dateObj = new Date()) {
        try {
          const dayStr = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", day: "numeric" }).format(dateObj);
          const dayNum = Math.max(1, Math.min(31, parseInt(dayStr, 10) || dateObj.getUTCDate()));
          return FETCHUR_ITEMS[(dayNum - 1) % FETCHUR_ITEMS.length];
        } catch (_) {
          const d = new Date(dateObj.getTime() - 5 * 3600000);
          const dayNum = d.getUTCDate();
          return FETCHUR_ITEMS[(dayNum - 1) % FETCHUR_ITEMS.length];
        }
      }

      const CROP_ICONS = {
        "wheat": "🌾", "carrot": "🥕", "potato": "🥔", "pumpkin": "🎃",
        "melon": "🍉", "mushroom": "🍄", "cactus": "🌵", "sugar cane": "🎋",
        "nether wart": "👹", "cocoa beans": "🍫"
      };
      let jacobsSchedule = []; // [{ startMs, crops: [] }]

      async function loadJacobsSchedule(forceRefresh = false) {
        try {
          const r = await fetch(`/api/jacobs${forceRefresh ? "?refresh=1" : ""}`);
          if (!r.ok) return;
          const data = await r.json();
          const parsed = [];
          if (data && typeof data === "object" && data.contests && typeof data.contests === "object") {
            for (const [tsStr, crops] of Object.entries(data.contests)) {
              const sec = Number(tsStr);
              if (Number.isFinite(sec) && Array.isArray(crops) && crops.length) {
                parsed.push({ startMs: sec > 1e12 ? sec : sec * 1000, crops: crops.map(String) });
              }
            }
          } else if (Array.isArray(data)) {
            for (const row of data) {
              if (!row) continue;
              const t = Number(row.time || row.timestamp || 0);
              const crops = Array.isArray(row.crops) ? row.crops.map(String) : [];
              if (t > 0 && crops.length) {
                parsed.push({ startMs: t > 1e12 ? t : t * 1000, crops });
              }
            }
          }
          parsed.sort((a, b) => a.startMs - b.startMs);
          if (parsed.length) {
            jacobsSchedule = parsed;
            renderSbEventsTick();
          }
        } catch (_) {}
      }

      function getJacobsCropsForTarget(targetStartMs) {
        if (!jacobsSchedule.length || !targetStartMs) return null;
        let best = null;
        let bestDiff = Infinity;
        for (const c of jacobsSchedule) {
          const diff = Math.abs(c.startMs - targetStartMs);
          if (diff < bestDiff) {
            bestDiff = diff;
            best = c;
          }
        }
        return (best && bestDiff <= 600000) ? best.crops : null;
      }

      function formatCropsLine(crops) {
        if (!Array.isArray(crops) || !crops.length) return "";
        return crops.map((c) => {
          const key = String(c).toLowerCase().trim();
          const ico = CROP_ICONS[key] || "🌱";
          return `${ico} ${c}`;
        }).join(" · ");
      }

      function getUtcWeekKey(dateObj = new Date()) {
        // ISO-like Monday 00:00 UTC week key (YYYY-MM-DD of Monday)
        const d = new Date(Date.UTC(dateObj.getUTCFullYear(), dateObj.getUTCMonth(), dateObj.getUTCDate()));
        const dow = (d.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
        d.setUTCDate(d.getUTCDate() - dow);
        return getUtcDateStr(d);
      }

      function getActiveProfileObj() {
        const list = Array.isArray(statState?.profiles) ? statState.profiles : [];
        if (!list.length) return null;
        return list.find((p) => p.profileId === statState.selectedProfileId) || list[0];
      }

      function isActivityVisibleForActiveProfile(act) {
        if (!act) return false;
        const scope = act.profileScope || "all";
        if (scope === "all" || streakState.filterByProfile === false) return true;
        const activeProf = getActiveProfileObj();
        if (!activeProf) return true;
        return scope === activeProf.profileId || scope.toLowerCase() === String(activeProf.profileName || "").toLowerCase();
      }

      function ensureDailyLogProgress() {
        const today = getUtcDateStr();
        if (!streakState.logProgress || streakState.logProgress.date !== today) {
          streakState.logProgress = { date: today, commissions: 0, heavyPearls: 0, factionQuests: 0 };
        }
        return streakState.logProgress;
      }

      function checkCooldownExpirations() {
        const now = Date.now();
        let changed = false;
        for (const act of activities) {
          if (act.frequency === "cooldown" && act.completed && act.cooldownEndsAt && now >= act.cooldownEndsAt) {
            act.completed = false;
            act.completedAt = null;
            const prevEnd = act.cooldownEndsAt;
            act.cooldownEndsAt = null;
            changed = true;
            if (window.SBWidget && window.SBWidget.playSound) window.SBWidget.playSound("forgeReady");
            sendDesktopNotification(
              `cd_${act.id}_${prevEnd}`,
              `Cooldown Ready: ${act.title}`,
              `Your custom timer for "${act.title}" has finished and is ready again.`,
              null
            );
            showToast(`⏱ Cooldown ready: ${act.title}`);
          }
        }
        if (changed) {
          saveActivities();
          renderAll();
        }
      }

      function syncProfileToDailies(silent = true) {
        const prof = getActiveProfileObj();
        if (!prof) return;
        let changed = false;

        // 1. Auto-check Experimentation Table if Profile API confirms /et done today
        if (streakState.autoSyncEt !== false && prof.experimentation && prof.experimentation.doneToday) {
          const etQuest = activities.find((a) =>
            isActivityVisibleForActiveProfile(a) &&
            /experiment|superpairs|\/et/i.test((a.title || "") + " " + (a.commands || []).join(" "))
          );
          if (etQuest && !etQuest.completed) {
            const visBefore = activities.filter(isActivityVisibleForActiveProfile);
            const wasAllDone = visBefore.length > 0 && visBefore.every((a) => a.completed);
            etQuest.completed = true;
            etQuest.completedAt = "API ✓";
            changed = true;
            const isNowAllDone = visBefore.length > 0 && visBefore.every((a) => a.completed);
            if (window.SBWidget && window.SBWidget.playSound) {
              window.SBWidget.playSound(!wasAllDone && isNowAllDone ? "allDone" : "autoComplete");
            }
            if (!silent) showToast(`Profile API synced: "${etQuest.title}" marked done!`);
          }
        }

        // 2. Auto-flag Forge quest as Urgent when any Forge slot is ready
        if (streakState.autoSyncForgeUrgent !== false && Array.isArray(prof.forgeSlots)) {
          const readyCount = prof.forgeSlots.filter((f) => f.endTime > 0 && f.endTime <= Date.now()).length;
          if (readyCount > 0) {
            const forgeQuest = activities.find((a) =>
              isActivityVisibleForActiveProfile(a) &&
              /forge/i.test((a.title || "") + " " + (a.commands || []).join(" "))
            );
            if (forgeQuest && !forgeQuest.completed && !forgeQuest.urgent) {
              forgeQuest.urgent = true;
              changed = true;
            }
          }
        }

        if (changed) saveActivities();
        renderAll();
      }

      function handleLogWatchMatch(ev) {
        if (!ev || !ev.trigger) return;
        const prog = ensureDailyLogProgress();
        const trig = String(ev.trigger).toLowerCase();
        const isTest = Boolean(ev.test);
        const forceDone = Boolean(ev.complete);

        let matcher = null;
        let label = trig;
        let shouldComplete = forceDone;

        if (trig === "experimentation") {
          matcher = (a) => /experiment|superpairs|\/et/i.test((a.title || "") + " " + (a.commands || []).join(" "));
          label = "Experimentation Table";
          shouldComplete = true;
        } else if (trig === "fetchur") {
          matcher = (a) => /fetchur/i.test(a.title || "");
          label = "Fetchur";
          shouldComplete = true;
        } else if (trig === "puzzler") {
          matcher = (a) => /puzzler/i.test(a.title || "");
          label = "Puzzler";
          shouldComplete = true;
        } else if (trig === "commissions") {
          matcher = (a) => /commission/i.test(a.title || "") && !/foraging|thorrus/i.test(a.title || "");
          label = "Daily Commissions";
          prog.commissions = forceDone ? 4 : Math.min(4, (prog.commissions || 0) + 1);
          shouldComplete = prog.commissions >= 4;
          saveStreak();
        } else if (trig === "heavy_pearls") {
          matcher = (a) => /heavy pearl|matriarch/i.test(a.title || "");
          label = "Heavy Pearls";
          prog.heavyPearls = forceDone ? 3 : Math.min(3, (prog.heavyPearls || 0) + 1);
          shouldComplete = prog.heavyPearls >= 3;
          saveStreak();
        } else if (trig === "faction_quests") {
          matcher = (a) => /faction|barbarian|mage/i.test(a.title || "");
          label = "Crimson Faction Quests";
          prog.factionQuests = forceDone ? 5 : Math.min(5, (prog.factionQuests || 0) + 1);
          shouldComplete = prog.factionQuests >= 5;
          saveStreak();
        } else if (trig === "foraging_commissions") {
          matcher = (a) => /thorrus|galatea.*tree gift|agatha/i.test(a.title || "");
          label = "Foraging Daily";
          shouldComplete = true;
        }

        if (!matcher) return;
        const match = activities.find((a) => isActivityVisibleForActiveProfile(a) && matcher(a));
        if (!match) {
          showToast(`⚡ Log matched ${label} (no matching quest found)`);
          return;
        }

        if (shouldComplete) {
          if (!match.completed) {
            toggleQuestCompletion(match, true, { source: "log" });
            match.completedAt = isTest ? "Test ✓" : "Log ✓";
            saveActivities();
            renderAll();
            showToast(`⚡ Auto-checked: ${match.title}`);
            sendDesktopNotification(
              `logcheck_${match.id}_${getUtcDateStr()}_${isTest ? Date.now() : "1"}`,
              "Quest Auto-Completed (latest.log)",
              `${match.title} was automatically checked off from Minecraft chat.`,
              null
            );
          } else if (isTest) {
            if (window.SBWidget && window.SBWidget.playSound) window.SBWidget.playSound("autoComplete");
            showToast(`⚡ Test OK — "${match.title}" is already checked!`);
          }
        } else {
          if (window.SBWidget && window.SBWidget.playSound) window.SBWidget.playSound("check");
          renderAll();
          if (trig === "commissions") showToast(`⚡ Log: Daily Commissions ${prog.commissions}/4`);
          else if (trig === "heavy_pearls") showToast(`⚡ Log: Heavy Pearls ${prog.heavyPearls}/3`);
          else if (trig === "faction_quests") showToast(`⚡ Log: Faction Quests ${prog.factionQuests}/5`);
        }
        refreshLogWatchStatus();
      }

      async function refreshLogWatchStatus(force = false) {
        if (!force && document.hidden) return;
        try {
          const r = await fetch("/api/logwatch");
          if (!r.ok) return;
          const st = await r.json();
          const pill = document.getElementById("logWatchStatusPill");
          const tog = document.getElementById("logWatchToggle");
          const inp = document.getElementById("logWatchPathInput");
          const meta = document.getElementById("logWatchMetaLine");
          const btn = document.getElementById("automationBtn");

          if (tog) tog.checked = Boolean(st.enabled);
          if (pill) {
            const code = st.status || "off";
            pill.className = `log-status-pill ${code}`;
            pill.textContent = code === "watching" ? "Watching" : code === "missing" ? "Not Found" : code === "idle" ? "Idle" : "Off";
          }
          if (btn) btn.classList.toggle("log-active", Boolean(st.enabled) && st.status === "watching");
          if (inp && document.activeElement !== inp) {
            inp.value = st.customPath || "";
            if (st.detectedPath) inp.placeholder = `Auto: ${st.detectedPath}`;
          }
          if (meta) {
            if (st.enabled && st.activePath) {
              const matchTxt = st.matchCount > 0 ? ` · ${st.matchCount} auto-check${st.matchCount === 1 ? "" : "s"} (last: ${st.lastMatch} @ ${st.lastMatchTime})` : "";
              meta.textContent = `Tailing: ${st.activePath}${matchTxt}`;
            } else if (st.enabled && st.status === "missing") {
              meta.textContent = "Custom log path not found. Click Detect or verify your latest.log path.";
            } else if (st.detectedPath) {
              meta.textContent = `Detected: ${st.detectedPath} — toggle Enable to start read-only tailing.`;
            } else {
              meta.textContent = "Read-only tailer (no mods required). Auto-checks /et, Fetchur, Puzzler, Commissions, Heavy Pearls & Faction quests live from chat.";
            }
          }
        } catch (_) {}
      }

      async function pushLogWatchConfig(enabled, customPath) {
        try {
          const r = await fetch("/api/logwatch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "config", enabled: Boolean(enabled), customPath: String(customPath || "").trim() })
          });
          if (r.ok) {
            await refreshLogWatchStatus();
            showToast(enabled ? "Minecraft latest.log watcher enabled" : "Log watcher disabled");
          }
        } catch (_) {
          showToast("Launch via Launch-SkyBlock-Widget.vbs to use Log Watcher.");
        }
      }

      function getUtcDateStr(dateObj = new Date()) {
        const y = dateObj.getUTCFullYear();
        const m = String(dateObj.getUTCMonth() + 1).padStart(2, "0");
        const d = String(dateObj.getUTCDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
      }

      function utcDayDiff(d1Str, d2Str) {
        if (!d1Str || !d2Str) return 0;
        const t1 = Date.parse(d1Str + "T00:00:00Z");
        const t2 = Date.parse(d2Str + "T00:00:00Z");
        if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 0;
        return Math.round((t2 - t1) / 86400000);
      }

      function checkUtcRollover(isLiveTick = false) {
        const today = getUtcDateStr();
        if (!streakState.lastUtcDate) {
          streakState.lastUtcDate = today;
          streakState.lastUtcWeek = getUtcWeekKey();
          saveStreak();
          renderStreakUI();
          return false;
        }
        if (!streakState.lastUtcWeek) {
          streakState.lastUtcWeek = getUtcWeekKey();
        }
        if (streakState.lastUtcDate === today) return false;

        const prevDate = streakState.lastUtcDate;
        const diffDays = utcDayDiff(prevDate, today);
        const total = activities.length;
        const completed = activities.filter((a) => a.completed).length;
        const pct = total ? Math.round((completed / total) * 100) : 0;

        const hist = Array.isArray(streakState.history) ? streakState.history.filter((h) => h && h.date !== prevDate) : [];
        hist.push({ date: prevDate, completed, total, pct });
        hist.sort((a, b) => a.date.localeCompare(b.date));
        streakState.history = hist.slice(-14);

        const metThreshold = streakState.threshold === "half" ? (total > 0 && pct >= 50) : completed >= 1;
        if (diffDays === 1 && metThreshold) {
          streakState.currentStreak = (Number(streakState.currentStreak) || 0) + 1;
          if (streakState.currentStreak > (Number(streakState.bestStreak) || 0)) {
            streakState.bestStreak = streakState.currentStreak;
          }
        } else if (diffDays > 1 || !metThreshold) {
          streakState.currentStreak = 0;
        }

        const curWeek = getUtcWeekKey();
        const isNewWeek = Boolean(streakState.lastUtcWeek && streakState.lastUtcWeek !== curWeek);
        streakState.lastUtcDate = today;
        streakState.lastUtcWeek = curWeek;
        streakState.logProgress = { date: today, commissions: 0, heavyPearls: 0, factionQuests: 0 };
        let didReset = false;
        if (streakState.autoResetEnabled) {
          activities.forEach((a) => {
            const freq = a.frequency || "daily";
            if (freq === "cooldown") return; // Cooldown tasks reset on their own timer
            if (freq === "weekly" && !isNewWeek) return; // Weekly tasks persist until Monday 00:00 UTC
            a.completed = false;
            a.completedAt = null;
          });
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(activities)); } catch (_) {}
          didReset = true;
        }
        saveStreak();
        renderAll();
        renderStreakUI();
        if (didReset) {
          showToast(isLiveTick ? "00:00 UTC — New SkyBlock day! Dailies reset." : "New UTC day detected — dailies auto-reset!");
        }
        return didReset;
      }

      function renderStreakUI() {
        const today = getUtcDateStr();
        const total = activities.length;
        const completed = activities.filter((a) => a.completed).length;
        const pct = total ? Math.round((completed / total) * 100) : 0;
        const metToday = streakState.threshold === "half" ? (total > 0 && pct >= 50) : completed >= 1;
        const displayStreak = (Number(streakState.currentStreak) || 0) + (metToday ? 1 : 0);
        const displayBest = Math.max(Number(streakState.bestStreak) || 0, displayStreak);

        const cEl = document.getElementById("streakCount");
        const dCur = document.getElementById("streakDrawerCur");
        const dBest = document.getElementById("streakDrawerBest");
        const arToggle = document.getElementById("autoResetToggle");
        const thSel = document.getElementById("streakThreshSelect");
        const lastLbl = document.getElementById("streakLastDateLabel");
        const mapEl = document.getElementById("streakHeatmap");

        if (cEl) cEl.textContent = String(displayStreak);
        document.getElementById("streakPillBtn")?.classList.toggle("has-streak", displayStreak > 0);
        if (dCur) dCur.textContent = String(displayStreak);
        if (dBest) dBest.textContent = String(displayBest);
        if (arToggle) arToggle.checked = !!streakState.autoResetEnabled;
        if (thSel) thSel.value = streakState.threshold || "any";
        if (lastLbl) lastLbl.textContent = `UTC: ${today}`;
        if (window.__sbDropMenu && typeof window.__sbDropMenu.refreshHud === "function") window.__sbDropMenu.refreshHud();

        if (mapEl) {
          const histMap = {};
          (streakState.history || []).forEach((h) => { if (h && h.date) histMap[h.date] = h; });
          histMap[today] = { date: today, completed, total, pct };

          const cells = [];
          const nowMs = Date.now();
          for (let offset = 13; offset >= 0; offset--) {
            const dStr = getUtcDateStr(new Date(nowMs - offset * 86400000));
            const rec = histMap[dStr];
            let cls = "streak-cell";
            let tip = `${dStr}: No activity`;
            if (rec && rec.completed > 0) {
              if (rec.pct >= 90) cls += " lvl-3";
              else if (rec.pct >= 45) cls += " lvl-2";
              else cls += " lvl-1";
              tip = `${dStr}: ${rec.completed}/${rec.total} (${rec.pct}%)`;
            }
            if (offset === 0) cls += " is-today";
            cells.push(`<div class="${cls}" title="${escapeHtml(tip)}"></div>`);
          }
          mapEl.innerHTML = cells.join("");
        }
      }

      // ==========================================
      // SKYBLOCK CALENDAR & MAYOR MODULE
      // ==========================================
      const SB_EPOCH_MS = 1560275700000;
      const SB_DAY_MS = 1200000;
      const SB_MONTH_MS = SB_DAY_MS * 31;
      const SB_YEAR_MS = SB_MONTH_MS * 12;
      const SB_MONTHS = [
        "Early Spring", "Spring", "Late Spring",
        "Early Summer", "Summer", "Late Summer",
        "Early Autumn", "Autumn", "Late Autumn",
        "Early Winter", "Winter", "Late Winter"
      ];

      let mayorData = null;
      let mayorLoading = false;

      function stripMcColors(str) {
        return String(str || "").replace(/§[0-9a-fk-or]/gi, "");
      }

      function fmtDurationShort(ms) {
        const sec = Math.max(0, Math.floor(ms / 1000));
        const d = Math.floor(sec / 86400);
        const h = Math.floor((sec % 86400) / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        if (d > 0) return `${d}d ${h}h`;
        if (h > 0) return `${h}h ${m}m`;
        if (m > 0) return `${m}m ${String(s).padStart(2, "0")}s`;
        return `${s}s`;
      }

      function getSkyBlockDateInfo(nowMs) {
        const elapsed = Math.max(0, nowMs - SB_EPOCH_MS);
        const year = Math.floor(elapsed / SB_YEAR_MS) + 1;
        const inYear = elapsed % SB_YEAR_MS;
        const monthIdx = Math.floor(inYear / SB_MONTH_MS);
        const day = Math.floor((inYear % SB_MONTH_MS) / SB_DAY_MS) + 1;
        return { year, monthIdx, monthName: SB_MONTHS[monthIdx] || "Spring", day, inYear };
      }

      function computeSbEvents(nowMs) {
        const info = getSkyBlockDateInfo(nowMs);
        const events = [];

        function addYearlyEvent(name, monthIdx, startDay, durationDays) {
          const startOffset = monthIdx * SB_MONTH_MS + (startDay - 1) * SB_DAY_MS;
          const endOffset = startOffset + durationDays * SB_DAY_MS;
          if (info.inYear >= startOffset && info.inYear < endOffset) {
            events.push({ name, live: true, remainingMs: endOffset - info.inYear, sortMs: 0 });
          } else {
            let until = startOffset - info.inYear;
            if (until < 0) until += SB_YEAR_MS;
            events.push({ name, live: false, remainingMs: until, sortMs: until });
          }
        }

        const nowDate = new Date(nowMs);
        const minsPastHour = nowDate.getUTCMinutes() * 60000 + nowDate.getUTCSeconds() * 1000 + nowDate.getUTCMilliseconds();
        const daStart = 55 * 60000;
        if (minsPastHour >= daStart) {
          events.push({ name: "Dark Auction", live: true, remainingMs: 3600000 - minsPastHour, sortMs: 0 });
        } else {
          const untilDa = daStart - minsPastHour;
          events.push({ name: "Dark Auction", live: false, remainingMs: untilDa, sortMs: untilDa });
        }

        const jacStart = 15 * 60000;
        const jacEnd = 35 * 60000;
        const hourFloorMs = nowMs - minsPastHour;
        if (minsPastHour >= jacStart && minsPastHour < jacEnd) {
          const crops = getJacobsCropsForTarget(hourFloorMs + jacStart);
          events.push({ name: "Jacob's Contest", live: true, remainingMs: jacEnd - minsPastHour, sortMs: 0, sub: crops ? formatCropsLine(crops) : "" });
        } else {
          let untilJac = jacStart - minsPastHour;
          if (untilJac < 0) untilJac += 3600000;
          const nextJacStartMs = nowMs + untilJac;
          const crops = getJacobsCropsForTarget(nextJacStartMs);
          events.push({ name: "Jacob's Contest", live: false, remainingMs: untilJac, sortMs: untilJac, sub: crops ? formatCropsLine(crops) : "" });
        }

        // Bank Interest (every 3 SkyBlock months = 31 real hours, starts Early Spring/Summer/Autumn/Winter Day 1)
        const bankCycleMs = 3 * SB_MONTH_MS;
        const untilBank = bankCycleMs - (info.inYear % bankCycleMs);
        events.push({ name: "Bank Interest", live: false, remainingMs: untilBank, sortMs: untilBank });

        // Shen's Auction (closes at end of each SkyBlock Year / Early Spring 1)
        const untilShen = SB_YEAR_MS - info.inYear;
        events.push({ name: "Shen's Auction", live: false, remainingMs: untilShen, sortMs: untilShen });

        const zooStarts = [3 * SB_MONTH_MS, 9 * SB_MONTH_MS];
        const zooDur = 3 * SB_DAY_MS;
        let zooLive = false, zooRem = Infinity;
        for (const zs of zooStarts) {
          if (info.inYear >= zs && info.inYear < zs + zooDur) {
            zooLive = true;
            zooRem = zs + zooDur - info.inYear;
            break;
          }
          let u = zs - info.inYear;
          if (u < 0) u += SB_YEAR_MS;
          if (u < zooRem) zooRem = u;
        }
        events.push({ name: "Traveling Zoo", live: zooLive, remainingMs: zooRem, sortMs: zooLive ? 0 : zooRem });

        addYearlyEvent("Spooky Festival", 7, 29, 3);
        addYearlyEvent("Season of Jerry", 11, 24, 3);
        addYearlyEvent("New Year Cake", 11, 29, 3);
        addYearlyEvent("Hoppity's Hunt", 0, 1, 93);

        events.sort((a, b) => (a.live === b.live ? a.sortMs - b.sortMs : a.live ? -1 : 1));
        return { info, events };
      }

      function renderSbEventsTick() {
        const nowMs = Date.now();
        const { info, events } = computeSbEvents(nowMs);
        const datePill = document.getElementById("sbDatePill");
        if (datePill) datePill.textContent = `${info.monthName} ${info.day}, Yr ${info.year}`;

        const body = document.getElementById("eventsPanelBody");
        const togBtn = document.getElementById("toggleEventsBtn");
        const allBtn = document.getElementById("toggleAllEventsBtn");
        const alertBtn = document.getElementById("toggleAlertsBtn");
        const alertsOn = streakState.desktopAlerts !== false;
        if (alertBtn) {
          alertBtn.textContent = alertsOn ? "🔔 Alerts: ON" : "🔕 Alerts: OFF";
          alertBtn.style.color = alertsOn ? "var(--sb-gold)" : "var(--text-muted)";
        }
        if (body) body.classList.toggle("collapsed", !!streakState.eventsCollapsed);
        if (togBtn) togBtn.textContent = streakState.eventsCollapsed ? "Show" : "Hide";
        if (allBtn) allBtn.textContent = streakState.showAllEvents ? "Top 4" : "All";

        if (alertsOn) {
          for (const ev of events) {
            if (!ev.live && ev.remainingMs > 0 && ev.remainingMs <= 300000) {
              const bucket = Math.floor((nowMs + ev.remainingMs) / 300000);
              sendDesktopNotification(
                `ev_${ev.name}_${bucket}`,
                `SkyBlock Event Soon: ${ev.name}`,
                `${ev.name} starts in ${fmtDurationShort(ev.remainingMs)} (${info.monthName} ${info.day}, Yr ${info.year}).`,
                "alert"
              );
            }
          }
          const selProf = (statState.profiles || []).find((p) => p.profileId === statState.selectedProfileId) || (statState.profiles || [])[0];
          if (selProf && Array.isArray(selProf.forgeSlots)) {
            for (const sl of selProf.forgeSlots) {
              if (sl.endTime > 0 && sl.endTime <= nowMs) {
                sendDesktopNotification(
                  `forge_${selProf.profileId}_${sl.slot}_${sl.id}_${sl.endTime}`,
                  `Dwarven Forge Slot ${sl.slot} Ready!`,
                  `${sl.name} has finished forging on ${selProf.profileName}.`,
                  "forgeReady"
                );
              }
            }
          }
        }

        const isMini = document.body.classList.contains("mini-hud");
        const grid = document.getElementById("sbEventsGrid");
        if (grid && (!streakState.eventsCollapsed || isMini)) {
          const shown = isMini ? events.slice(0, 2) : (streakState.showAllEvents ? events : events.slice(0, 4));
          let cardsHtml = shown.map((ev) => {
            const soon = !ev.live && ev.remainingMs > 0 && ev.remainingMs <= 15 * 60 * 1000;
            return `
            <div class="event-pill ${ev.live ? "live" : ""} ${soon ? "starting-soon" : ""}">
              <span class="ev-name">${escapeHtml(ev.name)}</span>
              <span class="ev-time">${ev.live ? "LIVE " + fmtDurationShort(ev.remainingMs) : fmtDurationShort(ev.remainingMs)}</span>
              ${ev.sub ? `<span class="ev-sub" title="${escapeHtml(ev.sub)}">${escapeHtml(ev.sub)}</span>` : ""}
            </div>`;
          }).join("");
          if (isMini) {
            const selProf = (statState.profiles || []).find((p) => p.profileId === statState.selectedProfileId) || (statState.profiles || [])[0];
            const firstSlot = selProf?.forgeSlots?.[0];
            if (firstSlot) {
              const fRem = firstSlot.endTime > 0 ? firstSlot.endTime - nowMs : 0;
              cardsHtml += `
                <div class="event-pill ${fRem <= 0 ? "live" : ""}" style="grid-column: span 2;">
                  <span class="ev-name">🔥 Forge #${escapeHtml(String(firstSlot.slot))}: ${escapeHtml(firstSlot.name)}</span>
                  <span class="ev-time">${fRem <= 0 ? "READY" : fmtDurationShort(fRem)}</span>
                </div>`;
            }
          }
          grid.innerHTML = cardsHtml;
        }

        document.querySelectorAll("[data-cd-end]").forEach((el) => {
          const endMs = Number(el.getAttribute("data-cd-end"));
          if (!endMs) return;
          const rem = endMs - nowMs;
          const row = el.closest(".forge-row");
          if (rem <= 0) {
            el.textContent = "READY";
            if (row) row.classList.add("ready");
          } else {
            el.textContent = fmtDurationShort(rem);
            if (row) row.classList.remove("ready");
          }
        });
      }

      function renderMayorUI() {
        const nameEl = document.getElementById("mayorNameSpan");
        const minChip = document.getElementById("ministerChip");
        const minName = document.getElementById("ministerNameSpan");
        const metaEl = document.getElementById("mayorYearMeta");
        const drawer = document.getElementById("mayorPerksDrawer");
        if (!mayorData || !mayorData.mayor) return;

        const m = mayorData.mayor;
        if (nameEl) nameEl.textContent = m.name || "Unknown";
        if (m.minister && m.minister.name) {
          if (minChip) minChip.style.display = "inline-flex";
          if (minName) minName.textContent = m.minister.name;
        } else if (minChip) {
          minChip.style.display = "none";
        }
        if (metaEl) metaEl.textContent = m.key ? `${m.key.charAt(0).toUpperCase() + m.key.slice(1)} Mayor` : "";

        if (drawer) {
          const perks = Array.isArray(m.perks) ? m.perks : [];
          let htmlOut = `<div style="font-weight:700; color:var(--sb-gold); margin-bottom:4px;">Active Mayor Perks (${escapeHtml(m.name)})</div>`;
          htmlOut += perks.map((pk) => `
            <div class="mayor-perk-item">
              <strong style="color:var(--text-primary);">${escapeHtml(pk.name)}</strong>:
              <span style="color:var(--text-secondary);">${escapeHtml(stripMcColors(pk.description))}</span>
            </div>
          `).join("") || `<div style="color:var(--text-muted);">No active perks listed.</div>`;

          if (m.minister && m.minister.perk) {
            htmlOut += `<div style="margin-top:6px; padding-top:5px; border-top:1px dashed var(--border);">
              <strong style="color:var(--sb-aqua);">Minister ${escapeHtml(m.minister.name)} — ${escapeHtml(m.minister.perk.name)}:</strong>
              <span style="color:var(--text-secondary);">${escapeHtml(stripMcColors(m.minister.perk.description))}</span>
            </div>`;
          }

          const cands = mayorData.current?.candidates;
          if (Array.isArray(cands) && cands.length) {
            const totalVotes = cands.reduce((s, c) => s + Number(c.votes || 0), 0);
            const sorted = [...cands].sort((a, b) => Number(b.votes || 0) - Number(a.votes || 0)).slice(0, 3);
            htmlOut += `<div style="margin-top:6px; padding-top:5px; border-top:1px dashed var(--border);">
              <div style="font-weight:700; color:var(--text-secondary); margin-bottom:3px;">Live Election Leaders (Yr ${mayorData.current.year || ""})</div>
              ${sorted.map((c) => {
                const pct = totalVotes > 0 ? ((Number(c.votes || 0) / totalVotes) * 100).toFixed(1) : "0.0";
                return `<div style="display:flex; justify-content:space-between; color:var(--text-secondary);"><span>${escapeHtml(c.name)} (${(c.perks || []).length} perks)</span><strong>${pct}%</strong></div>`;
              }).join("")}
            </div>`;
          }
          drawer.innerHTML = htmlOut;
        }
      }

      async function loadMayorData(forceRefresh = false) {
        if (mayorLoading) return;
        mayorLoading = true;
        const nameEl = document.getElementById("mayorNameSpan");
        try {
          let data = null;
          try {
            const r = await fetch(`/api/election${forceRefresh ? "?refresh=1" : ""}`);
            if (r.ok) data = await r.json();
          } catch (_) {}
          if (!data) {
            const r2 = await fetch("https://api.hypixel.net/v2/resources/skyblock/election");
            if (r2.ok) data = await r2.json();
          }
          if (data && data.success && data.mayor) {
            mayorData = data;
            renderMayorUI();
          } else if (nameEl) {
            nameEl.textContent = "Unavailable";
          }
        } catch (_) {
          if (nameEl) nameEl.textContent = "Offline";
        } finally {
          mayorLoading = false;
        }
      }

      let hiddenClockTicks = 0;
      function updateClocks() {
        if (document.hidden) {
          hiddenClockTicks++;
          if (hiddenClockTicks % 5 === 0) {
            checkUtcRollover(true);
            checkCooldownExpirations();
          }
          return;
        }
        hiddenClockTicks = 0;
        const now = new Date();
        const hh = String(now.getUTCHours()).padStart(2, "0");
        const mm = String(now.getUTCMinutes()).padStart(2, "0");
        const ss = String(now.getUTCSeconds()).padStart(2, "0");
        document.getElementById("utcClock").textContent = `${hh}:${mm}:${ss}`;

        const nextReset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
        const diff = Math.max(0, Math.floor((nextReset - now.getTime()) / 1000));
        const rh = String(Math.floor(diff / 3600)).padStart(2, "0");
        const rm = String(Math.floor((diff % 3600) / 60)).padStart(2, "0");
        const rs = String(diff % 60).padStart(2, "0");
        document.getElementById("resetCountdown").textContent = `${rh}h ${rm}m ${rs}s`;

        checkUtcRollover(true);
        checkCooldownExpirations();
        renderSbEventsTick();
        updateGrindTimerDisplay();
        const nowTick = Date.now();
        document.querySelectorAll("[data-task-cd-end]").forEach((el) => {
          const endMs = Number(el.getAttribute("data-task-cd-end"));
          if (!endMs) return;
          const rem = endMs - nowTick;
          el.textContent = rem <= 0 ? "⏱ Ready!" : `⏱ ${fmtDurationShort(rem)}`;
        });
      }

      function renderProfileScopeBar() {
        const bar = document.getElementById("profileScopeBar");
        if (!bar) return;
        const activeProf = getActiveProfileObj();
        const scopedCount = activities.filter((a) => a.profileScope && a.profileScope !== "all").length;
        if (!activeProf && scopedCount === 0) {
          bar.style.display = "none";
          return;
        }
        bar.style.display = "flex";
        const profLabel = activeProf ? `${activeProf.profileName}${activeProf.gameMode && activeProf.gameMode !== "normal" ? " (" + activeProf.gameMode + ")" : ""}` : "None loaded";
        const filtering = streakState.filterByProfile !== false;
        bar.innerHTML = `
          <span>Active Profile: <strong style="color:var(--sb-aqua);">${escapeHtml(profLabel)}</strong>${scopedCount ? ` · ${scopedCount} profile-scoped` : ""}</span>
          <button type="button" class="btn-xs" id="quickToggleProfFilterBtn">${filtering ? "Showing: Active + Shared" : "Showing: All Profiles"}</button>
        `;
        const qBtn = document.getElementById("quickToggleProfFilterBtn");
        if (qBtn) {
          qBtn.addEventListener("click", () => {
            streakState.filterByProfile = !filtering;
            const cb = document.getElementById("profileFilterToggle");
            if (cb) cb.checked = streakState.filterByProfile;
            saveStreak();
            renderAll();
          });
        }
      }

      function renderIslandPills() {
        renderProfileScopeBar();
        const visibleActs = activities.filter(isActivityVisibleForActiveProfile);
        const counts = { All: visibleActs.length };
        visibleActs.forEach((a) => {
          const isl = a.island || "Other";
          counts[isl] = (counts[isl] || 0) + 1;
        });
        const pills = ["All", ...Object.keys(counts).filter((k) => k !== "All").sort()];
        if (!counts[selectedIsland]) selectedIsland = "All";

        const wrap = document.getElementById("islandPills");
        wrap.innerHTML = "";
        pills.forEach((isl) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "pill" + (selectedIsland === isl ? " active" : "");
          b.textContent = `${isl} (${counts[isl]})`;
          b.addEventListener("click", () => { selectedIsland = isl; renderAll(); });
          wrap.appendChild(b);
        });
      }

      let draggedActivityId = null;

      function reorderActivitiesById(sourceId, targetId, insertAfter) {
        if (!sourceId || !targetId || sourceId === targetId) return;
        const fromIdx = activities.findIndex((a) => a.id === sourceId);
        if (fromIdx < 0) return;
        const [moved] = activities.splice(fromIdx, 1);
        const toIdx = activities.findIndex((a) => a.id === targetId);
        if (toIdx < 0) {
          activities.push(moved);
        } else {
          activities.splice(insertAfter ? toIdx + 1 : toIdx, 0, moved);
        }
        saveActivities();
        renderAll();
      }

      function buildSmartBadgesHtml(act) {
        const badges = [];
        const titleAndCmd = (act.title || "") + " " + (act.commands || []).join(" ");
        const freq = act.frequency || "daily";

        // 1. Frequency / Cooldown Badge
        if (freq === "weekly") {
          badges.push(`<span class="smart-badge freq-weekly" title="Resets every Monday 00:00 UTC">📅 WEEKLY</span>`);
        } else if (freq === "cooldown") {
          const cdMs = Number(act.cooldownMs) || 7200000;
          if (act.completed && act.cooldownEndsAt && act.cooldownEndsAt > Date.now()) {
            const rem = act.cooldownEndsAt - Date.now();
            badges.push(`<span class="smart-badge freq-cooldown" data-task-cd-end="${act.cooldownEndsAt}" title="Auto-unchecks when timer hits 0">⏱ ${fmtDurationShort(rem)}</span>`);
          } else {
            badges.push(`<span class="smart-badge freq-cooldown" title="Custom cooldown timer (${fmtDurationShort(cdMs)})">⏱ CD ${fmtDurationShort(cdMs)}</span>`);
          }
        }

        // 2. Profile Scope Badge
        if (act.profileScope && act.profileScope !== "all") {
          const prof = (statState?.profiles || []).find((p) => p.profileId === act.profileScope);
          const pName = prof ? prof.profileName : (act.profileScopeLabel || act.profileScope);
          badges.push(`<span class="smart-badge profile-tag" title="Bound to SkyBlock profile: ${escapeHtml(pName)}">👤 ${escapeHtml(pName)}</span>`);
        }

        // 3. Fetchur Daily Item Solver
        if (/fetchur/i.test(act.title || "")) {
          const f = getFetchurDailyItem();
          badges.push(`<span class="smart-badge fetchur" title="Fetchur hint: &quot;${escapeHtml(f.hint)}&quot; (resets 00:00 EST)">🎁 Fetchur Today: ${escapeHtml(f.item)}</span>`);
        }

        // 4. Live Dwarven Forge Status from Profile API
        if (/forge/i.test(titleAndCmd)) {
          const prof = getActiveProfileObj();
          if (prof && Array.isArray(prof.forgeSlots) && prof.forgeSlots.length > 0) {
            const nowMs = Date.now();
            const readyCount = prof.forgeSlots.filter((s) => s.endTime > 0 && s.endTime <= nowMs).length;
            if (readyCount > 0) {
              badges.push(`<span class="smart-badge forge-ready">🔥 ${readyCount} Forge Ready!</span>`);
            } else {
              const upcoming = prof.forgeSlots.filter((s) => s.endTime > nowMs).sort((a, b) => a.endTime - b.endTime)[0];
              if (upcoming) {
                badges.push(`<span class="smart-badge forge-active">🔥 Next Forge: <span data-cd-end="${upcoming.endTime}">${fmtDurationShort(upcoming.endTime - nowMs)}</span></span>`);
              }
            }
          }
        }

        // 5. Log Watcher partial progress badges (Commissions / Heavy Pearls / Faction)
        const lp = ensureDailyLogProgress();
        if (!act.completed) {
          if (/commission/i.test(act.title || "") && !/foraging|thorrus/i.test(act.title || "") && lp.commissions > 0 && lp.commissions < 4) {
            badges.push(`<span class="smart-badge log-prog">⚡ Log: ${lp.commissions}/4 Bonus</span>`);
          }
          if (/heavy pearl|matriarch/i.test(act.title || "") && lp.heavyPearls > 0 && lp.heavyPearls < 3) {
            badges.push(`<span class="smart-badge log-prog">⚡ Log: ${lp.heavyPearls}/3 Pearls</span>`);
          }
          if (/faction|barbarian|mage/i.test(act.title || "") && lp.factionQuests > 0 && lp.factionQuests < 5) {
            badges.push(`<span class="smart-badge log-prog">⚡ Log: ${lp.factionQuests}/5 Quests</span>`);
          }
        }

        return badges.length ? `<div class="smart-badge-row">${badges.join("")}</div>` : "";
      }

      function createCard(act, accentColor, allowDrag = true) {
        const card = document.createElement("div");
        card.className = "activity-card" + (act.completed ? " completed" : act.urgent ? " urgent" : "");
        card.dataset.actId = act.id;
        if (!act.completed && !act.urgent && accentColor) {
          card.style.setProperty("--card-accent", accentColor);
        }

        if (allowDrag) {
          card.draggable = true;
          card.addEventListener("dragstart", (e) => {
            draggedActivityId = act.id;
            card.classList.add("dragging");
            try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", act.id); } catch (_) {}
          });
          card.addEventListener("dragend", () => {
            draggedActivityId = null;
            card.classList.remove("dragging");
            document.querySelectorAll(".drag-over-top, .drag-over-bottom").forEach((el) => {
              el.classList.remove("drag-over-top", "drag-over-bottom");
            });
          });
          card.addEventListener("dragover", (e) => {
            if (!draggedActivityId || draggedActivityId === act.id) return;
            e.preventDefault();
            const rect = card.getBoundingClientRect();
            const after = (e.clientY - rect.top) > rect.height / 2;
            card.classList.toggle("drag-over-top", !after);
            card.classList.toggle("drag-over-bottom", after);
          });
          card.addEventListener("dragleave", () => {
            card.classList.remove("drag-over-top", "drag-over-bottom");
          });
          card.addEventListener("drop", (e) => {
            e.preventDefault();
            const srcId = draggedActivityId || (e.dataTransfer ? e.dataTransfer.getData("text/plain") : "");
            const rect = card.getBoundingClientRect();
            const after = (e.clientY - rect.top) > rect.height / 2;
            card.classList.remove("drag-over-top", "drag-over-bottom");
            if (srcId && srcId !== act.id) {
              reorderActivitiesById(srcId, act.id, after);
            }
          });
        }

        const cmdsHtml = (act.commands || []).filter((c) => c && c.trim()).map((c) => `
          <div class="cmd-box">
            <span class="cmd-text">${escapeHtml(c)}</span>
            <button type="button" class="cmd-copy" data-cmd="${escapeHtml(c)}">Copy</button>
          </div>
        `).join("");
        const smartHtml = buildSmartBadgesHtml(act);

        card.innerHTML = `
          ${allowDrag ? `<span class="drag-handle" title="Drag to reorder (also sets Mini-HUD order)">⋮⋮</span>` : ""}
          <label class="cb-wrap" title="${act.completed ? "Uncheck" : "Complete"}">
            <input type="checkbox" ${act.completed ? "checked" : ""} />
            <span class="cb-box"><svg viewBox="0 0 24 24" fill="none"><polyline points="20 6 9 17 4 12"></polyline></svg></span>
          </label>
          <div class="act-main">
            <div class="act-top">
              <span class="activity-title">${escapeHtml(act.title)}</span>
              <span class="tag">${escapeHtml(act.island || "Other")}</span>
              ${act.urgent && !act.completed ? `<span class="tag urgent-tag">URGENT</span>` : ""}
              ${act.completed && act.completedAt ? `<span class="tag time-tag">${escapeHtml(act.completedAt)}</span>` : ""}
            </div>
            ${smartHtml}
            ${act.notes ? `<div class="act-notes">${escapeHtml(act.notes)}</div>` : ""}
            ${cmdsHtml ? `<div class="cmd-list">${cmdsHtml}</div>` : ""}
          </div>
          <div class="act-actions">
            <button type="button" class="icon-btn ${act.urgent ? "urgent-active" : ""}" data-act="urgent" title="Toggle Urgent">${act.urgent ? "★" : "☆"}</button>
            <button type="button" class="icon-btn" data-act="edit" title="Edit">✎</button>
            <button type="button" class="icon-btn" data-act="delete" title="Delete">🗑</button>
          </div>
        `;

        card.querySelector('input[type="checkbox"]').addEventListener("change", (e) => {
          toggleQuestCompletion(act, e.target.checked);
        });
        card.querySelectorAll(".cmd-copy").forEach((btn) => {
          btn.addEventListener("click", () => copyCommand(btn.getAttribute("data-cmd"), btn));
        });
        card.querySelector('[data-act="urgent"]').addEventListener("click", () => {
          act.urgent = !act.urgent;
          saveActivities();
          renderAll();
        });
        card.querySelector('[data-act="edit"]').addEventListener("click", () => openActivityModal(act));
        card.querySelector('[data-act="delete"]').addEventListener("click", () => {
          if (confirm(`Delete "${act.title}"?`)) {
            activities = activities.filter((x) => x.id !== act.id);
            saveActivities();
            renderAll();
          }
        });
        return card;
      }

      function renderAll() {
        renderIslandPills();

        const profileActs = activities.filter(isActivityVisibleForActiveProfile);
        const total = profileActs.length;
        const done = profileActs.filter((a) => a.completed).length;
        const pct = total ? Math.round((done / total) * 100) : 0;
        document.getElementById("progressText").textContent = `${done}/${total} (${pct}%)`;
        const pBarEl = document.getElementById("progressBar");
        pBarEl.style.width = `${pct}%`;
        pBarEl.classList.toggle("all-done", total > 0 && pct >= 100);
        if (window.__sbDropMenu && typeof window.__sbDropMenu.refreshHud === "function") window.__sbDropMenu.refreshHud();

        const q = searchQuery.trim().toLowerCase();
        const filtered = profileActs.filter((a) => {
          const isl = a.island || "Other";
          if (selectedIsland !== "All" && isl !== selectedIsland) return false;
          if (!q) return true;
          return (a.title || "").toLowerCase().includes(q)
            || (a.notes || "").toLowerCase().includes(q)
            || isl.toLowerCase().includes(q)
            || (a.commands || []).some((c) => c.toLowerCase().includes(q));
        });

        const container = document.getElementById("sectionsContainer");
        container.innerHTML = "";

        // 1. Urgent Activities Section
        const urgentItems = filtered.filter((a) => !a.completed && a.urgent);
        container.appendChild(buildSection({
          id: "urgent",
          title: "Urgent Activities",
          icon: ICONS.urgent,
          accent: "var(--sb-crimson)",
          dim: "var(--sb-crimson-dim)",
          items: urgentItems,
          spanFull: true,
          emptyText: "No urgent quests pending."
        }));

        // 2. Category Sections
        CATEGORY_SECTIONS.forEach((cat) => {
          const catAll = filtered.filter((a) => {
            const isl = a.island || "Other";
            if (cat.id === "other") {
              const known = new Set(CATEGORY_SECTIONS.filter((c) => c.id !== "other").flatMap((c) => c.islands));
              return !known.has(isl);
            }
            return cat.islands.includes(isl);
          });

          const urgentInCat = catAll.filter((a) => !a.completed && a.urgent).length;
          let pendingInCat = catAll.filter((a) => !a.completed && !a.urgent);

          if (cat.hideWhenEmpty && pendingInCat.length === 0 && urgentInCat === 0) return;
          if (selectedIsland !== "All" && !cat.islands.includes(selectedIsland) && cat.id !== "other") return;
          if (selectedIsland !== "All" && cat.id === "other" && catAll.length === 0) return;

          const activeSub = subtabState[cat.id] || "All";
          const visibleItems = (cat.hasSubtabs && activeSub !== "All")
            ? pendingInCat.filter((a) => a.island === activeSub)
            : pendingInCat;

          container.appendChild(buildSection({
            id: cat.id,
            title: cat.subtitle ? `${cat.title} (${cat.subtitle})` : cat.title,
            icon: cat.icon,
            accent: cat.accent,
            dim: cat.dim,
            items: visibleItems,
            urgentCount: urgentInCat,
            subtabs: cat.hasSubtabs ? ["All", ...cat.islands].map((tab) => ({
              label: tab,
              count: tab === "All" ? pendingInCat.length : pendingInCat.filter((a) => a.island === tab).length
            })) : null,
            activeSub,
            onSubtab: (tab) => { subtabState[cat.id] = tab; renderAll(); },
            onQuickAdd: () => openActivityModal(null, cat.defaultIsland, cat.defaultCmd),
            emptyText: urgentInCat > 0 ? "All pending quests are in Urgent above." : "No pending quests here."
          }));
        });

        // 3. Completed Section
        const completedItems = filtered.filter((a) => a.completed);
        container.appendChild(buildSection({
          id: "completed",
          title: "Completed Activities",
          icon: ICONS.completed,
          accent: "var(--sb-emerald)",
          dim: "var(--sb-emerald-dim)",
          items: completedItems,
          spanFull: true,
          emptyText: "No quests completed yet today."
        }));

        // Update Collapse All button label
        const allIds = ["urgent", ...CATEGORY_SECTIONS.map((c) => c.id), "completed"];
        const allCollapsed = allIds.every((id) => collapsedMap[id]);
        document.getElementById("collapseAllBtn").textContent = allCollapsed ? "Expand All" : "Collapse All";

        renderMiniHudQuest();
      }

      function buildSection(cfg) {
        const sec = document.createElement("section");
        sec.className = "cat-section" + (cfg.spanFull ? " span-full" : "");
        sec.id = `section-${cfg.id}`;
        sec.style.setProperty("--sec-accent", cfg.accent);
        sec.style.setProperty("--sec-dim", cfg.dim);

        const isCollapsed = !!collapsedMap[cfg.id];

        const head = document.createElement("div");
        head.className = "cat-header";
        head.innerHTML = `
          <div class="cat-title-wrap">
            <span class="cat-icon">${cfg.icon}</span>
            <span class="cat-title">${escapeHtml(cfg.title)}</span>
            <span class="count-badge">${cfg.items.length}</span>
            ${cfg.urgentCount ? `<button type="button" class="urgent-jump-pill" title="Jump to Urgent">+${cfg.urgentCount} Urgent</button>` : ""}
          </div>
          <div class="cat-controls">
            ${cfg.onQuickAdd ? `<button type="button" class="btn-xs" data-role="quickadd" title="Add quest to this section">+</button>` : ""}
            <button type="button" class="btn-xs" data-role="toggle">${isCollapsed ? "▸" : "▾"}</button>
          </div>
        `;

        const jumpBtn = head.querySelector(".urgent-jump-pill");
        if (jumpBtn) {
          jumpBtn.addEventListener("click", () => {
            collapsedMap["urgent"] = false;
            saveCollapse();
            renderAll();
            document.getElementById("section-urgent")?.scrollIntoView({ behavior: "smooth", block: "start" });
          });
        }
        const qaBtn = head.querySelector('[data-role="quickadd"]');
        if (qaBtn) qaBtn.addEventListener("click", cfg.onQuickAdd);
        head.querySelector('[data-role="toggle"]').addEventListener("click", () => {
          collapsedMap[cfg.id] = !collapsedMap[cfg.id];
          saveCollapse();
          renderAll();
        });

        sec.appendChild(head);

        if (cfg.subtabs && !isCollapsed) {
          const stWrap = document.createElement("div");
          stWrap.className = "subtabs";
          cfg.subtabs.forEach((st) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "subtab" + (cfg.activeSub === st.label ? " active" : "");
            b.textContent = `${st.label} (${st.count})`;
            b.addEventListener("click", () => cfg.onSubtab(st.label));
            stWrap.appendChild(b);
          });
          sec.appendChild(stWrap);
        }

        const body = document.createElement("div");
        body.className = "cat-body" + (isCollapsed ? " collapsed" : "");
        if (cfg.items.length === 0) {
          body.innerHTML = `<div class="empty-state">${escapeHtml(cfg.emptyText)}</div>`;
        } else {
          cfg.items.forEach((item) => body.appendChild(createCard(item, cfg.accent)));
        }
        sec.appendChild(body);
        return sec;
      }


      // ==========================================
      // MODALS & BACKUP IMPORT/EXPORT
      // ==========================================
      const activityModal = document.getElementById("activityModal");
      const modalCmdWrap = document.getElementById("modalCommandsContainer");

      function addCmdRow(val = "") {
        const row = document.createElement("div");
        row.className = "cmd-input-row";
        row.innerHTML = `<input type="text" class="input-field modal-cmd-input" placeholder="/warp galatea" value="${escapeHtml(val)}" /><button type="button" class="btn-danger btn-xs">✕</button>`;
        row.querySelector("button").addEventListener("click", () => {
          if (modalCmdWrap.children.length > 1) row.remove();
          else row.querySelector("input").value = "";
        });
        modalCmdWrap.appendChild(row);
      }

      function populateModalProfileOptions(selectedScope = "all", selectedLabel = "") {
        const sel = document.getElementById("actProfileScope");
        if (!sel) return;
        const profs = Array.isArray(statState?.profiles) ? statState.profiles : [];
        let opts = `<option value="all">All Profiles</option>`;
        let foundSelected = (selectedScope === "all");
        profs.forEach((p) => {
          const modeTxt = p.gameMode && p.gameMode !== "normal" ? ` (${p.gameMode})` : "";
          const label = `${p.profileName}${modeTxt}`;
          if (p.profileId === selectedScope) foundSelected = true;
          opts += `<option value="${escapeHtml(p.profileId)}" data-label="${escapeHtml(p.profileName)}">${escapeHtml(label)}</option>`;
        });
        if (!foundSelected && selectedScope) {
          opts += `<option value="${escapeHtml(selectedScope)}" data-label="${escapeHtml(selectedLabel || selectedScope)}">${escapeHtml(selectedLabel || selectedScope)} (saved)</option>`;
        }
        sel.innerHTML = opts;
        sel.value = selectedScope || "all";
      }

      function syncModalCooldownVisibility() {
        const freqEl = document.getElementById("actFreq");
        const cdWrap = document.getElementById("actCooldownWrap");
        if (freqEl && cdWrap) {
          cdWrap.style.display = freqEl.value === "cooldown" ? "block" : "none";
        }
      }

      document.getElementById("actFreq")?.addEventListener("change", syncModalCooldownVisibility);
      document.querySelectorAll(".cd-preset-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const h = document.getElementById("actCdHours");
          const m = document.getElementById("actCdMins");
          if (h) h.value = btn.getAttribute("data-cd-h") || "2";
          if (m) m.value = btn.getAttribute("data-cd-m") || "0";
        });
      });

      function openActivityModal(act = null, presetIsland = null, presetCmd = null) {
        document.getElementById("modalTitle").textContent = act ? "Edit Activity" : "Add Daily Activity";
        document.getElementById("editActivityId").value = act ? act.id : "";
        document.getElementById("actTitle").value = act ? act.title : "";
        document.getElementById("actIsland").value = act ? (act.island || "Other") : (presetIsland || "Galatea");
        document.getElementById("actNotes").value = act ? (act.notes || "") : "";
        document.getElementById("actUrgent").checked = act ? !!act.urgent : false;

        const freq = act ? (act.frequency || "daily") : "daily";
        const freqEl = document.getElementById("actFreq");
        if (freqEl) freqEl.value = freq;
        const cdMs = act && act.cooldownMs ? Number(act.cooldownMs) : 7200000;
        const cdTotalMins = Math.max(1, Math.round(cdMs / 60000));
        const hEl = document.getElementById("actCdHours");
        const mEl = document.getElementById("actCdMins");
        if (hEl) hEl.value = String(Math.floor(cdTotalMins / 60));
        if (mEl) mEl.value = String(cdTotalMins % 60);
        syncModalCooldownVisibility();

        populateModalProfileOptions(act ? (act.profileScope || "all") : "all", act ? (act.profileScopeLabel || "") : "");

        modalCmdWrap.innerHTML = "";
        const cmds = act && act.commands?.length ? act.commands : [presetCmd || ""];
        cmds.forEach((c) => addCmdRow(c));

        activityModal.classList.add("open");
        document.getElementById("actTitle").focus();
      }

      document.getElementById("activityForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const id = document.getElementById("editActivityId").value;
        const title = document.getElementById("actTitle").value.trim();
        if (!title) return;
        const island = document.getElementById("actIsland").value;
        const notes = document.getElementById("actNotes").value.trim();
        const urgent = document.getElementById("actUrgent").checked;
        const frequency = document.getElementById("actFreq")?.value || "daily";
        const cdHrs = Math.max(0, Math.min(168, parseInt(document.getElementById("actCdHours")?.value || "0", 10) || 0));
        const cdMins = Math.max(0, Math.min(59, parseInt(document.getElementById("actCdMins")?.value || "0", 10) || 0));
        const cooldownMs = frequency === "cooldown" ? Math.max(60000, (cdHrs * 60 + cdMins) * 60000) : null;
        const scopeSel = document.getElementById("actProfileScope");
        const profileScope = scopeSel ? (scopeSel.value || "all") : "all";
        const selOpt = scopeSel && scopeSel.selectedIndex >= 0 ? scopeSel.options[scopeSel.selectedIndex] : null;
        const profileScopeLabel = profileScope === "all" ? "" : (selOpt?.getAttribute("data-label") || selOpt?.textContent || profileScope);
        const commands = Array.from(document.querySelectorAll(".modal-cmd-input")).map((i) => i.value.trim()).filter(Boolean);

        if (id) {
          const item = activities.find((a) => a.id === id);
          if (item) {
            Object.assign(item, { title, island, notes, urgent, commands, frequency, cooldownMs, profileScope, profileScopeLabel });
            if (frequency !== "cooldown") item.cooldownEndsAt = null;
          }
          showToast("Updated!");
        } else {
          activities.unshift({
            id: "act-" + Date.now(),
            title, island, notes, commands, urgent,
            frequency, cooldownMs, cooldownEndsAt: null,
            profileScope, profileScopeLabel,
            completed: false, completedAt: null
          });
          showToast("Added!");
        }
        saveActivities();
        renderAll();
        activityModal.classList.remove("open");
      });

      function exportJson() {
        const d = new Date().toISOString().slice(0, 10);
        let pgChecks = {};
        let watchlists = { ah: [], bz: [] };
        try { pgChecks = JSON.parse(localStorage.getItem(PG_CHECKS_SHARED_KEY) || "{}") || {}; } catch (_) {}
        try { watchlists = JSON.parse(localStorage.getItem(WATCHLIST_SHARED_KEY) || '{"ah":[],"bz":[]}') || { ah: [], bz: [] }; } catch (_) {}
        let marketPrefs = null;
        let priceHistory = null;
        let nwHistory = null;
        try { marketPrefs = JSON.parse(localStorage.getItem(MARKET_PREFS_SHARED_KEY) || "null"); } catch (_) {}
        try { priceHistory = JSON.parse(localStorage.getItem(PRICE_HIST_SHARED_KEY) || "null"); } catch (_) {}
        try { nwHistory = JSON.parse(localStorage.getItem(NW_HIST_SHARED_KEY) || "null"); } catch (_) {}
        const displayPrefs = window.SBWidget ? window.SBWidget.getDisplayPrefs() : null;
        const payload = {
          app: "Hypixel SkyBlock Daily Tracker",
          version: 7,
          exportedAt: new Date().toISOString(),
          activities,
          collapsedMap,
          streakState,
          watchlists,
          pgChecks,
          marketPrefs,
          priceHistory,
          nwHistory,
          displayPrefs,
          statState: {
            ign: statState.ign || "",
            profileName: statState.profileName || ""
          }
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `skyblock-backup-${d}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast("Full backup exported!");
      }

      const importModal = document.getElementById("importModal");
      const importFileInput = document.getElementById("importFileInput");
      const importPreview = document.getElementById("importPreviewBox");
      const importFullStateWrap = document.getElementById("importFullStateWrap");
      const importFullStateCheck = document.getElementById("importFullStateCheck");
      const importMergeBtn = document.getElementById("importMergeBtn");
      const importReplaceBtn = document.getElementById("importReplaceBtn");
      let parsedImportExtras = null;

      function applyImportedExtras(extras, isMerge) {
        if (!extras || !importFullStateCheck || !importFullStateCheck.checked) return false;
        let restoredAny = false;
        if (extras.collapsedMap && typeof extras.collapsedMap === "object") {
          collapsedMap = isMerge ? { ...collapsedMap, ...extras.collapsedMap } : { ...extras.collapsedMap };
          try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify(collapsedMap)); } catch (_) {}
          restoredAny = true;
        }
        if (extras.streakState && typeof extras.streakState === "object") {
          streakState = { ...streakState, ...extras.streakState };
          try { localStorage.setItem(STREAK_KEY, JSON.stringify(streakState)); } catch (_) {}
          restoredAny = true;
        }
        if (extras.watchlists && typeof extras.watchlists === "object") {
          const inAh = Array.isArray(extras.watchlists.ah) ? extras.watchlists.ah : [];
          const inBz = Array.isArray(extras.watchlists.bz) ? extras.watchlists.bz : [];
          let nextWl = { ah: inAh, bz: inBz };
          if (isMerge) {
            let cur = { ah: [], bz: [] };
            try { cur = JSON.parse(localStorage.getItem(WATCHLIST_SHARED_KEY) || '{"ah":[],"bz":[]}') || cur; } catch (_) {}
            const ahKeys = new Set((cur.ah || []).map((x) => (x.query || x.name || "").toLowerCase()));
            const bzKeys = new Set((cur.bz || []).map((x) => (x.id || x.name || "").toLowerCase()));
            nextWl = {
              ah: [...(cur.ah || []), ...inAh.filter((x) => !ahKeys.has((x.query || x.name || "").toLowerCase()))],
              bz: [...(cur.bz || []), ...inBz.filter((x) => !bzKeys.has((x.id || x.name || "").toLowerCase()))]
            };
          }
          try { localStorage.setItem(WATCHLIST_SHARED_KEY, JSON.stringify(nextWl)); } catch (_) {}
          restoredAny = true;
        }
        if (extras.pgChecks && typeof extras.pgChecks === "object") {
          let nextPg = extras.pgChecks;
          if (isMerge) {
            let curPg = {};
            try { curPg = JSON.parse(localStorage.getItem(PG_CHECKS_SHARED_KEY) || "{}") || {}; } catch (_) {}
            nextPg = { ...curPg, ...extras.pgChecks };
          }
          try { localStorage.setItem(PG_CHECKS_SHARED_KEY, JSON.stringify(nextPg)); } catch (_) {}
          restoredAny = true;
        }
        if (extras.marketPrefs && typeof extras.marketPrefs === "object") {
          try { localStorage.setItem(MARKET_PREFS_SHARED_KEY, JSON.stringify(extras.marketPrefs)); } catch (_) {}
          restoredAny = true;
        }
        if (extras.priceHistory && typeof extras.priceHistory === "object") {
          try { localStorage.setItem(PRICE_HIST_SHARED_KEY, JSON.stringify(extras.priceHistory)); } catch (_) {}
          restoredAny = true;
        }
        if (extras.nwHistory && typeof extras.nwHistory === "object") {
          try { localStorage.setItem(NW_HIST_SHARED_KEY, JSON.stringify(extras.nwHistory)); } catch (_) {}
          restoredAny = true;
        }
        if (extras.displayPrefs && typeof extras.displayPrefs === "object" && window.SBWidget) {
          window.SBWidget.applyDisplayPrefsFromDisk(extras.displayPrefs);
          restoredAny = true;
        }
        if (extras.statState && typeof extras.statState === "object") {
          if (extras.statState.ign && (!isMerge || !statState.ign)) statState.ign = String(extras.statState.ign);
          if (extras.statState.profileName && (!isMerge || !statState.profileName)) statState.profileName = String(extras.statState.profileName);
          try { localStorage.setItem(STATS_KEY, JSON.stringify(statState)); } catch (_) {}
          restoredAny = true;
        }
        if (restoredAny) {
          window.dispatchEvent(new Event("sb-state-hydrated"));
          renderStreakUI();
          renderSbEventsTick();
          if (window.SBWidget && window.SBWidget.bridge && window.SBWidget.bridge.renderStats) {
            window.SBWidget.bridge.renderStats();
          }
        }
        return restoredAny;
      }

      importFileInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        parsedImportData = null;
        parsedImportExtras = null;
        importMergeBtn.disabled = true;
        importReplaceBtn.disabled = true;
        if (importFullStateWrap) importFullStateWrap.style.display = "none";
        if (!file) { importPreview.style.display = "none"; return; }
        const r = new FileReader();
        r.onload = (ev) => {
          try {
            const raw = JSON.parse(ev.target.result);
            const arr = Array.isArray(raw) ? raw : raw.activities;
            if (!Array.isArray(arr)) throw new Error("Expected an activities array.");
            const valid = arr.filter((x) => x && typeof x.title === "string" && x.title.trim()).map((x, idx) => ({
              id: x.id || `imp-${Date.now()}-${idx}`,
              title: x.title.trim(),
              island: x.island || "Other",
              notes: x.notes || "",
              commands: Array.isArray(x.commands) ? x.commands.map(String) : [],
              urgent: Boolean(x.urgent),
              completed: Boolean(x.completed),
              completedAt: x.completedAt || null,
              frequency: (x.frequency === "weekly" || x.frequency === "cooldown") ? x.frequency : "daily",
              cooldownMs: x.cooldownMs ? Number(x.cooldownMs) : null,
              cooldownEndsAt: x.cooldownEndsAt ? Number(x.cooldownEndsAt) : null,
              profileScope: x.profileScope || "all",
              profileScopeLabel: x.profileScopeLabel || ""
            }));
            if (!valid.length) throw new Error("No valid activities found.");
            parsedImportData = valid;

            const parts = [`${valid.length} quests`];
            if (!Array.isArray(raw) && raw && typeof raw === "object") {
              const hasExtras = Boolean(raw.streakState || raw.watchlists || raw.pgChecks || raw.displayPrefs || raw.collapsedMap || raw.statState);
              if (hasExtras) {
                parsedImportExtras = {
                  collapsedMap: raw.collapsedMap,
                  streakState: raw.streakState,
                  watchlists: raw.watchlists,
                  pgChecks: raw.pgChecks,
                  displayPrefs: raw.displayPrefs,
                  statState: raw.statState
                };
                if (raw.streakState) parts.push(`${(raw.streakState.history || []).length}d streak history`);
                if (raw.watchlists) {
                  const wlCount = ((raw.watchlists.ah || []).length) + ((raw.watchlists.bz || []).length);
                  if (wlCount > 0) parts.push(`${wlCount} watchlisted`);
                }
                if (raw.pgChecks && Object.keys(raw.pgChecks).length) parts.push(`${Object.keys(raw.pgChecks).length} progression checks`);
                if (raw.displayPrefs && raw.displayPrefs.theme) parts.push(`theme: ${raw.displayPrefs.theme}`);
                if (importFullStateWrap) importFullStateWrap.style.display = "block";
              }
            }

            importPreview.style.display = "block";
            importPreview.innerHTML = `<strong style="color:var(--sb-green);">✓ Ready:</strong> ${escapeHtml(parts.join(" · "))}`;
            importMergeBtn.disabled = false;
            importReplaceBtn.disabled = false;
          } catch (err) {
            importPreview.style.display = "block";
            importPreview.innerHTML = `<strong style="color:var(--sb-crimson);">✕</strong> ${escapeHtml(err.message)}`;
          }
        };
        r.readAsText(file);
      });

      importMergeBtn.addEventListener("click", () => {
        if (!parsedImportData) return;
        const set = new Set(activities.map((a) => a.title.toLowerCase()));
        let added = 0;
        parsedImportData.forEach((x) => {
          if (!set.has(x.title.toLowerCase())) {
            activities.push({ ...x, id: "act-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5) });
            set.add(x.title.toLowerCase());
            added++;
          }
        });
        const extrasRestored = applyImportedExtras(parsedImportExtras, true);
        saveActivities();
        renderAll();
        importModal.classList.remove("open");
        showToast(extrasRestored ? `Merged ${added} quests + settings` : `Merged ${added} quests`);
      });

      importReplaceBtn.addEventListener("click", () => {
        if (!parsedImportData) return;
        activities = parsedImportData;
        const extrasRestored = applyImportedExtras(parsedImportExtras, false);
        saveActivities();
        renderAll();
        importModal.classList.remove("open");
        showToast(extrasRestored ? `Restored ${activities.length} quests + full state` : `Imported ${activities.length} quests`);
      });

      // Wire Controls
      document.getElementById("openAddModalBtn").addEventListener("click", () => openActivityModal());
      document.getElementById("closeActivityModalBtn").addEventListener("click", () => activityModal.classList.remove("open"));
      document.getElementById("cancelActivityModalBtn").addEventListener("click", () => activityModal.classList.remove("open"));
      document.getElementById("addCommandRowBtn").addEventListener("click", () => addCmdRow(""));
      document.getElementById("exportBtn").addEventListener("click", exportJson);
      document.getElementById("openImportModalBtn").addEventListener("click", () => {
        parsedImportData = null;
        parsedImportExtras = null;
        importFileInput.value = "";
        importPreview.style.display = "none";
        if (importFullStateWrap) importFullStateWrap.style.display = "none";
        if (importFullStateCheck) importFullStateCheck.checked = true;
        importMergeBtn.disabled = true;
        importReplaceBtn.disabled = true;
        importModal.classList.add("open");
      });
      document.getElementById("closeImportModalBtn").addEventListener("click", () => importModal.classList.remove("open"));
      document.getElementById("cancelImportModalBtn").addEventListener("click", () => importModal.classList.remove("open"));

      document.getElementById("resetDayBtn").addEventListener("click", () => {
        if (confirm("Reset all completed tasks for the new day?")) {
          activities.forEach((a) => { a.completed = false; a.completedAt = null; });
          saveActivities();
          renderAll();
          showToast("Day reset!");
        }
      });

      document.getElementById("restoreDefaultsBtn").addEventListener("click", () => {
        if (confirm("Restore all 19 default SkyBlock quests (including Galatea & Thorrus)?")) {
          activities = JSON.parse(JSON.stringify(DEFAULT_ACTIVITIES));
          saveActivities();
          renderAll();
          showToast("Defaults restored!");
        }
      });

      document.getElementById("collapseAllBtn").addEventListener("click", () => {
        const allIds = ["urgent", ...CATEGORY_SECTIONS.map((c) => c.id), "completed"];
        const allCollapsed = allIds.every((id) => collapsedMap[id]);
        allIds.forEach((id) => { collapsedMap[id] = !allCollapsed; });
        saveCollapse();
        renderAll();
      });

      document.getElementById("activitySearchInput").addEventListener("input", (e) => {
        searchQuery = e.target.value;
        renderAll();
      });

      [activityModal, importModal].forEach((m) => {
        m.addEventListener("click", (e) => { if (e.target === m) m.classList.remove("open"); });
      });

      // Wire Streak, Auto-Reset, and Mayor/Events Controls (v2.2)
      document.getElementById("streakPillBtn").addEventListener("click", () => {
        document.getElementById("streakDrawer").classList.toggle("open");
      });
      document.getElementById("autoResetToggle").addEventListener("change", (e) => {
        streakState.autoResetEnabled = !!e.target.checked;
        saveStreak();
        showToast(streakState.autoResetEnabled ? "00:00 UTC auto-reset enabled" : "Auto-reset paused");
      });
      document.getElementById("streakThreshSelect").addEventListener("change", (e) => {
        streakState.threshold = e.target.value;
        saveStreak();
        renderStreakUI();
      });
      document.getElementById("mayorChipBtn").addEventListener("click", () => {
        document.getElementById("mayorPerksDrawer").classList.toggle("open");
      });
      document.getElementById("refreshMayorBtn").addEventListener("click", () => {
        loadMayorData(true);
        showToast("Refreshing active Mayor...");
      });
      document.getElementById("toggleEventsBtn").addEventListener("click", () => {
        streakState.eventsCollapsed = !streakState.eventsCollapsed;
        saveStreak();
        renderSbEventsTick();
      });
      document.getElementById("toggleAllEventsBtn").addEventListener("click", () => {
        streakState.showAllEvents = !streakState.showAllEvents;
        saveStreak();
        renderSbEventsTick();
      });
      document.getElementById("toggleAlertsBtn").addEventListener("click", () => {
        streakState.desktopAlerts = streakState.desktopAlerts === false ? true : false;
        saveStreak();
        renderSbEventsTick();
        showToast(streakState.desktopAlerts ? "Windows tray alerts enabled" : "Windows tray alerts muted");
      });

      let miniHudIndex = 0;
      let lastSyncedActiveQuestKey = "";

      function syncActiveQuestToHost(act) {
        const firstCmd = act && Array.isArray(act.commands)
          ? (act.commands.find((c) => c && String(c).trim()) || "")
          : "";
        const title = act && act.title ? String(act.title) : "";
        const key = `${firstCmd}||${title}`;
        if (key === lastSyncedActiveQuestKey) return;
        lastSyncedActiveQuestKey = key;
        fetch("/api/window", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "activeQuest", cmd: firstCmd, title })
        }).catch(() => {});
      }

      function getMiniHudQuestList() {
        const scoped = activities.filter(isActivityVisibleForActiveProfile);
        const urgent = scoped.filter((a) => !a.completed && a.urgent);
        const pending = scoped.filter((a) => !a.completed && !a.urgent);
        if (streakState.miniHudHideDone) {
          return [...urgent, ...pending];
        }
        const done = scoped.filter((a) => a.completed);
        return [...urgent, ...pending, ...done];
      }

      function toggleQuestCompletion(act, isDone, opts = {}) {
        if (!act) return;
        const wasMini = document.body.classList.contains("mini-hud");
        const autoNext = streakState.miniHudAutoNext !== false;
        const visScoped = activities.filter(isActivityVisibleForActiveProfile);
        const wasAllDone = visScoped.length > 0 && visScoped.every((a) => a.completed);
        const prevCompleted = Boolean(act.completed);
        act.completed = Boolean(isDone);
        act.completedAt = act.completed ? new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;
        if (act.frequency === "cooldown") {
          const cdMs = Math.max(60000, Number(act.cooldownMs) || 7200000);
          act.cooldownEndsAt = act.completed ? (Date.now() + cdMs) : null;
        } else {
          act.cooldownEndsAt = null;
        }
        if (wasMini && act.completed && autoNext) {
          const nextList = getMiniHudQuestList();
          if (nextList.length > 0) {
            const nextPendingIdx = nextList.findIndex((x) => !x.completed);
            if (nextPendingIdx >= 0) {
              miniHudIndex = nextPendingIdx;
            } else {
              miniHudIndex = Math.min(miniHudIndex, nextList.length - 1);
            }
          } else {
            miniHudIndex = 0;
          }
        }
        const isNowAllDone = visScoped.length > 0 && visScoped.every((a) => a.completed);
        if (!opts.silentSound && prevCompleted !== act.completed && window.SBWidget && window.SBWidget.playSound) {
          if (act.completed && !wasAllDone && isNowAllDone) {
            window.SBWidget.playSound("allDone");
          } else if (act.completed && (opts.source === "log" || opts.source === "api")) {
            window.SBWidget.playSound("autoComplete");
          } else if (act.completed) {
            window.SBWidget.playSound("check");
          } else {
            window.SBWidget.playSound("uncheck");
          }
        }
        saveActivities();
        renderAll();
      }

      function syncMiniHudTogglePills() {
        const hideBtn = document.getElementById("miniHudHideDoneBtn");
        const autoBtn = document.getElementById("miniHudAutoNextBtn");
        if (hideBtn) hideBtn.classList.toggle("active", Boolean(streakState.miniHudHideDone));
        if (autoBtn) autoBtn.classList.toggle("active", streakState.miniHudAutoNext !== false);
      }

      function renderMiniHudQuest() {
        const slot = document.getElementById("miniHudQuestSlot");
        const counter = document.getElementById("miniHudCounter");
        const prevBtn = document.getElementById("miniHudPrevBtn");
        const nextBtn = document.getElementById("miniHudNextBtn");
        syncMiniHudTogglePills();
        if (!slot || !counter) return;

        const list = getMiniHudQuestList();
        if (!list.length) {
          miniHudIndex = 0;
          counter.textContent = "0 / 0";
          if (prevBtn) prevBtn.disabled = true;
          if (nextBtn) nextBtn.disabled = true;
          const emptyMsg = streakState.miniHudHideDone && activities.length > 0
            ? "All daily quests completed!"
            : "No daily quests found.";
          slot.innerHTML = `<div class="empty-state">${emptyMsg}</div>`;
          syncActiveQuestToHost(null);
          return;
        }

        miniHudIndex = ((miniHudIndex % list.length) + list.length) % list.length;
        const act = list[miniHudIndex];
        counter.textContent = `${miniHudIndex + 1} / ${list.length}`;
        if (prevBtn) prevBtn.disabled = list.length <= 1;
        if (nextBtn) nextBtn.disabled = list.length <= 1;

        slot.innerHTML = "";
        slot.appendChild(createCard(act, null, false));
        syncActiveQuestToHost(act);
        renderMiniHudGrindBar();
      }

      function stepMiniHudQuest(delta) {
        const list = getMiniHudQuestList();
        if (list.length <= 1) return;
        miniHudIndex = (miniHudIndex + delta + list.length) % list.length;
        const slot = document.getElementById("miniHudQuestSlot");
        if (slot) {
          slot.classList.remove("slide-next", "slide-prev");
          void slot.offsetWidth;
          slot.classList.add(delta >= 0 ? "slide-next" : "slide-prev");
        }
        renderMiniHudQuest();
      }

      document.getElementById("miniHudPrevBtn").addEventListener("click", () => stepMiniHudQuest(-1));
      document.getElementById("miniHudNextBtn").addEventListener("click", () => stepMiniHudQuest(1));
      const miniHudHideDoneBtn = document.getElementById("miniHudHideDoneBtn");
      if (miniHudHideDoneBtn) {
        miniHudHideDoneBtn.addEventListener("click", () => {
          streakState.miniHudHideDone = !streakState.miniHudHideDone;
          miniHudIndex = 0;
          saveStreak();
          renderMiniHudQuest();
          showToast(streakState.miniHudHideDone ? "Mini-HUD: Pending only" : "Mini-HUD: Showing all quests");
        });
      }
      const miniHudAutoNextBtn = document.getElementById("miniHudAutoNextBtn");
      if (miniHudAutoNextBtn) {
        miniHudAutoNextBtn.addEventListener("click", () => {
          streakState.miniHudAutoNext = streakState.miniHudAutoNext === false ? true : false;
          saveStreak();
          syncMiniHudTogglePills();
          showToast(streakState.miniHudAutoNext ? "Mini-HUD Auto-Next enabled" : "Mini-HUD Auto-Next off");
        });
      }

      window.addEventListener("wheel", (e) => {
        if (!document.body.classList.contains("mini-hud")) return;
        if (document.querySelector(".modal-backdrop.open")) return;
        if (Math.abs(e.deltaY) < 2) return;
        e.preventDefault();
        stepMiniHudQuest(e.deltaY > 0 ? 1 : -1);
      }, { passive: false });

      document.addEventListener("keydown", (e) => {
        if (document.body.classList.contains("dropmenu-active")) return;
        if (!document.body.classList.contains("mini-hud")) return;
        if (document.querySelector(".modal-backdrop.open")) return;
        const target = e.target;
        const isTyping = target && (
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable
        );
        if (isTyping || e.ctrlKey || e.altKey || e.metaKey) return;

        if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
          e.preventDefault();
          stepMiniHudQuest(-1);
        } else if (e.key === "ArrowDown" || e.key === "ArrowRight") {
          e.preventDefault();
          stepMiniHudQuest(1);
        } else if (e.key === " " || e.code === "Space") {
          const list = getMiniHudQuestList();
          if (!list.length) return;
          e.preventDefault();
          const idx = ((miniHudIndex % list.length) + list.length) % list.length;
          const act = list[idx];
          toggleQuestCompletion(act, !act.completed);
        }
      });

      function applyClickThroughUi(enabled) {
        document.body.classList.toggle("click-through-active", Boolean(enabled));
        const banner = document.getElementById("clickThroughBanner");
        if (banner) banner.style.display = enabled ? "block" : "none";
      }

      function setMiniHudMode(enabled, notifyHost = false) {
        if (enabled && document.body.classList.contains("dropmenu-active") && window.__sbDropMenu && typeof window.__sbDropMenu.close === "function") {
          window.__sbDropMenu.close(false);
        }
        streakState.miniHud = !!enabled;
        document.body.classList.toggle("mini-hud", !!enabled);
        saveStreak();
        renderSbEventsTick();
        if (enabled) renderMiniHudQuest();
        if (notifyHost) {
          fetch("/api/window", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "minihud", enabled: !!enabled })
          }).catch(() => {
            try {
              if (enabled) window.resizeTo(366, 301);
              else window.resizeTo(430, 780);
            } catch (_) {}
          });
        }
      }

      let hostPollInFlight = false;
      let hostStateSeq = -1;
      let hostEventLoopActive = false;
      async function pollHostWindowEvents(useLongPoll = false) {
        if (hostPollInFlight) return true;
        hostPollInFlight = true;
        try {
          const url = useLongPoll && hostStateSeq >= 0
            ? `/api/window?wait=1&since=${hostStateSeq}`
            : "/api/window";
          const r = await fetch(url, { cache: "no-store" });
          if (!r.ok) return false;
          const data = await r.json();
          if (typeof data.seq === "number") {
            hostStateSeq = data.seq;
          }
          if (typeof data.clickThrough === "boolean") {
            applyClickThroughUi(data.clickThrough);
          }
          let sawFullscreenEvent = false;
          let sawOverlayModeEvent = false;
          if (Array.isArray(data.events) && data.events.length) {
            data.events.forEach((ev) => {
              if (!ev || typeof ev !== "object") return;
              if (ev.type === "minihud") {
                setMiniHudMode(Boolean(ev.enabled), false);
              } else if (ev.type === "clickthrough") {
                applyClickThroughUi(Boolean(ev.enabled));
              } else if (ev.type === "logmatch") {
                handleLogWatchMatch(ev);
              } else if (ev.type === "rngdrop") {
                handleRngDropEvent(ev);
              } else if (ev.type === "logwatch") {
                refreshLogWatchStatus();
              } else if (ev.type === "overlaymode") {
                sawOverlayModeEvent = true;
                const dm = window.__sbDropMenu;
                if (dm && typeof dm.setOverlayMode === "function") {
                  dm.setOverlayMode(Boolean(ev.enabled));
                } else {
                  document.body.classList.toggle("overlay-mode", Boolean(ev.enabled));
                }
              } else if (ev.type === "fullscreen") {
                sawFullscreenEvent = true;
                const dm = window.__sbDropMenu;
                if (dm) {
                  if (typeof dm.setFullscreenState === "function") {
                    dm.setFullscreenState(Boolean(ev.enabled), false);
                  } else if (ev.enabled && typeof dm.open === "function") {
                    dm.open(false);
                  } else if (!ev.enabled && typeof dm.close === "function") {
                    dm.close(false);
                  }
                }
              }
            });
          }
          if (!sawOverlayModeEvent && typeof data.overlayMode === "boolean") {
            const dm = window.__sbDropMenu;
            if (dm && typeof dm.setOverlayMode === "function") {
              dm.setOverlayMode(data.overlayMode);
            } else {
              document.body.classList.toggle("overlay-mode", data.overlayMode);
            }
          }
          if (!sawFullscreenEvent && typeof data.fullscreen === "boolean") {
            const dm = window.__sbDropMenu;
            const isUiFs = dm && typeof dm.isOpen === "function"
              ? dm.isOpen()
              : document.body.classList.contains("dropmenu-active");
            if (data.fullscreen !== isUiFs && dm) {
              if (typeof dm.setFullscreenState === "function") {
                dm.setFullscreenState(data.fullscreen, false);
              } else if (data.fullscreen && typeof dm.open === "function") {
                dm.open(false);
              } else if (!data.fullscreen && typeof dm.close === "function") {
                dm.close(false);
              }
            }
          }
          return true;
        } catch (_) {
          return false;
        } finally {
          hostPollInFlight = false;
        }
      }

      async function startHostWindowEventLoop() {
        if (hostEventLoopActive) return;
        hostEventLoopActive = true;
        await pollHostWindowEvents(false);
        while (hostEventLoopActive) {
          const ok = await pollHostWindowEvents(true);
          await new Promise((resolve) => setTimeout(resolve, ok ? 15 : 500));
        }
      }

      document.getElementById("toggleMiniHudBtn").addEventListener("click", () => {
        setMiniHudMode(true, true);
      });
      document.getElementById("miniHudRestoreBtn").addEventListener("click", () => {
        setMiniHudMode(false, true);
      });
      window.addEventListener("resize", () => {
        if (document.body.classList.contains("dropmenu-active")) return;
        if (window.innerHeight > 0 && window.innerHeight <= 310 && !document.body.classList.contains("mini-hud")) {
          document.body.classList.add("mini-hud");
          renderSbEventsTick();
          renderMiniHudQuest();
        } else if (window.innerHeight >= 380 && document.body.classList.contains("mini-hud") && !streakState.miniHud) {
          document.body.classList.remove("mini-hud");
          renderSbEventsTick();
        }
      });

      // =====================================================================
      // v4.3.6 LIVE SESSION GRIND & RNG DROP TRACKER
      // =====================================================================
      function getGrindElapsedMs() {
        let ms = Number(grindSession.accumulatedMs) || 0;
        if (grindSession.running && grindSession.startedAt) {
          ms += Math.max(0, Date.now() - grindSession.startedAt);
        }
        return ms;
      }

      function fmtGrindHms(ms) {
        const totalSec = Math.max(0, Math.floor(ms / 1000));
        const h = String(Math.floor(totalSec / 3600)).padStart(2, "0");
        const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
        const s = String(totalSec % 60).padStart(2, "0");
        return `${h}:${m}:${s}`;
      }

      function fmtGrindCompactTime(ms) {
        const totalSec = Math.max(0, Math.floor(ms / 1000));
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        if (h > 0) return `${h}h${String(m).padStart(2, "0")}m`;
        return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      }

      function getGrindTotals() {
        const elapsedMs = getGrindElapsedMs();
        const totalCoins = grindSession.drops.reduce((acc, d) => acc + (Number(d.totalPrice) || 0), 0);
        const dropCount = grindSession.drops.length;
        const hrs = elapsedMs / 3600000;
        const coinsPerHr = hrs >= (1 / 120) ? (totalCoins / hrs) : (totalCoins > 0 && elapsedMs > 0 ? totalCoins * (3600000 / Math.max(elapsedMs, 30000)) : 0);
        return { elapsedMs, totalCoins, dropCount, coinsPerHr };
      }

      function fmtGrindCoins(n) {
        if (window.SBWidget && typeof window.SBWidget.fmtCoins === "function") {
          return window.SBWidget.fmtCoins(n);
        }
        const v = Number(n) || 0;
        if (v >= 1e9) return (v / 1e9).toFixed(2) + "B";
        if (v >= 1e6) return (v / 1e6).toFixed(2) + "M";
        if (v >= 1e3) return (v / 1e3).toFixed(1) + "K";
        return String(Math.round(v));
      }

      function formatGrindTierLabel(tier) {
        switch (String(tier || "rare").toLowerCase()) {
          case "incarnate": return "INCARNATE";
          case "rngesus": return "RNGESUS";
          case "crazy": return "CRAZY RARE";
          case "insane": return "INSANE";
          case "very_rare": return "VERY RARE";
          default: return "RARE";
        }
      }

      function renderMiniHudGrindBar() {
        const bar = document.getElementById("miniHudGrindBar");
        const statsEl = document.getElementById("miniHudGrindStats");
        const lastEl = document.getElementById("miniHudGrindLast");
        if (!bar || !statsEl || !lastEl) return;
        const { elapsedMs, totalCoins, dropCount, coinsPerHr } = getGrindTotals();
        const active = grindSession.running || elapsedMs > 0 || dropCount > 0;
        if (!active) {
          bar.style.display = "none";
          return;
        }
        bar.style.display = "flex";
        const icon = grindSession.running ? "⏱" : "⏸";
        statsEl.textContent = `${icon} ${fmtGrindCompactTime(elapsedMs)} · +${fmtGrindCoins(totalCoins)} (${fmtGrindCoins(coinsPerHr)}/hr)`;
        if (dropCount > 0) {
          const latest = grindSession.drops[0];
          const qtyPrefix = latest.qty > 1 ? `${latest.qty}x ` : "";
          lastEl.textContent = `★ ${qtyPrefix}${latest.item}`;
          lastEl.title = `${qtyPrefix}${latest.item} (${fmtGrindCoins(latest.totalPrice)})`;
        } else {
          lastEl.textContent = "0 RNG";
          lastEl.title = "";
        }
      }

      function updateGrindTimerDisplay() {
        const elapsedEl = document.getElementById("grindElapsedVal");
        const cphEl = document.getElementById("grindCoinsPerHrVal");
        if (!grindSession.running && (!elapsedEl || elapsedEl.textContent !== "00:00:00")) {
          return;
        }
        const { elapsedMs, coinsPerHr } = getGrindTotals();
        if (elapsedEl) elapsedEl.textContent = fmtGrindHms(elapsedMs);
        if (cphEl) cphEl.textContent = `${fmtGrindCoins(coinsPerHr)}/hr`;
        renderMiniHudGrindBar();
      }

      function renderGrindPanel() {
        const body = document.getElementById("grindPanelBody");
        const hideBtn = document.getElementById("toggleGrindPanelBtn");
        const pill = document.getElementById("grindSessionStatePill");
        const startBtn = document.getElementById("grindTimerToggleBtn");
        const elapsedEl = document.getElementById("grindElapsedVal");
        const totalEl = document.getElementById("grindTotalCoinsVal");
        const cphEl = document.getElementById("grindCoinsPerHrVal");
        const countEl = document.getElementById("grindDropCountVal");
        const listEl = document.getElementById("grindDropsList");

        const { elapsedMs, totalCoins, dropCount, coinsPerHr } = getGrindTotals();

        const inDropMenu = Boolean(body && body.closest && body.closest("#p3SectionHost"));
        if (body) {
          body.style.display = "";
          if (!inDropMenu) {
            body.classList.toggle("collapsed", Boolean(grindSession.collapsed));
          }
        }
        const isCollapsedNow = body ? body.classList.contains("collapsed") : Boolean(grindSession.collapsed);
        if (hideBtn) hideBtn.textContent = isCollapsedNow ? "Show" : "Hide";

        if (pill) {
          pill.classList.remove("idle", "live", "paused");
          if (grindSession.running) {
            pill.classList.add("live");
            pill.textContent = "LIVE";
          } else if (elapsedMs > 0 || dropCount > 0) {
            pill.classList.add("paused");
            pill.textContent = "PAUSED";
          } else {
            pill.classList.add("idle");
            pill.textContent = "IDLE";
          }
        }

        if (startBtn) {
          startBtn.textContent = grindSession.running ? "⏸ Pause" : (elapsedMs > 0 ? "▶ Resume" : "▶ Start");
        }

        if (elapsedEl) elapsedEl.textContent = fmtGrindHms(elapsedMs);
        if (totalEl) totalEl.textContent = fmtGrindCoins(totalCoins);
        if (cphEl) cphEl.textContent = `${fmtGrindCoins(coinsPerHr)}/hr`;
        if (countEl) countEl.textContent = String(dropCount);

        if (listEl) {
          if (!dropCount) {
            listEl.innerHTML = `<div class="grind-empty-hint">Enable <strong>⚡ Automation → Minecraft latest.log Watcher</strong> to auto-capture <code>RARE DROP!</code> / <code>CRAZY RARE DROP!</code> / <code>PRAY TO RNGESUS</code> lines with live SkyHelper/Bazaar pricing, or log chest loot above.</div>`;
          } else {
            listEl.innerHTML = grindSession.drops.map((d) => {
              const tierCls = ["rare", "very_rare", "crazy", "insane", "rngesus", "incarnate"].includes(d.tier) ? d.tier : "rare";
              const tierLbl = formatGrindTierLabel(tierCls);
              const qtyHtml = d.qty > 1 ? `<span style="color:var(--sb-aqua); font-weight:700;">${d.qty}x</span> ` : "";
              const mfHtml = d.mf > 0 ? `<span class="grind-mf-pill" title="Magic Find / Pet Luck">+${d.mf}% ✯</span>` : "";
              const srcTag = d.source === "manual" ? "Manual override"
                : d.source === "lbin" ? "SkyHelper LBIN"
                : d.source === "bazaar" ? "Bazaar"
                : d.source === "npc" ? "NPC"
                : "Click to set coin value";
              const dt = new Date(d.ts || Date.now());
              const hhmm = `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
              const priceText = d.totalPrice > 0 ? fmtGrindCoins(d.totalPrice) : "Set price";
              return `<div class="grind-drop-row" data-drop-id="${escapeHtml(d.id)}">
                <div class="grind-drop-left">
                  <span class="grind-tier-badge ${tierCls}">${tierLbl}</span>
                  <span class="grind-drop-name" title="${escapeHtml(d.item)}${d.test ? " (Test)" : ""}">${qtyHtml}${escapeHtml(d.item)}</span>
                  ${mfHtml}
                </div>
                <div class="grind-drop-right">
                  <span class="grind-drop-coins" data-action="edit-price" title="${escapeHtml(srcTag)} — click to edit">${escapeHtml(priceText)}</span>
                  <span class="grind-drop-time">${hhmm}</span>
                  <button type="button" class="grind-drop-del" data-action="del-drop" title="Remove drop">×</button>
                </div>
              </div>`;
            }).join("");
          }
        }
        renderMiniHudGrindBar();
      }

      function toggleGrindTimer() {
        if (grindSession.running) {
          grindSession.accumulatedMs = getGrindElapsedMs();
          grindSession.running = false;
          grindSession.startedAt = null;
          showToast("Grind timer paused");
        } else {
          grindSession.running = true;
          grindSession.startedAt = Date.now();
          showToast("Grind session timer started!");
        }
        saveGrindSession();
        renderGrindPanel();
      }

      function resetGrindSession() {
        grindSession.running = false;
        grindSession.startedAt = null;
        grindSession.accumulatedMs = 0;
        grindSession.drops = [];
        saveGrindSession();
        renderGrindPanel();
        showToast("Grind session reset");
      }

      async function recordGrindDrop(opts) {
        const item = String(opts?.item || "").trim();
        if (!item) return;
        const qty = Math.max(1, Math.floor(Number(opts?.qty) || 1));
        const mf = Math.max(0, Math.floor(Number(opts?.mf) || 0));
        const tier = String(opts?.tier || "rare").toLowerCase();
        const isManual = Boolean(opts?.manual);
        const isTest = Boolean(opts?.test);

        // Auto-start session timer on first live drop if idle
        if (!grindSession.running && grindSession.accumulatedMs === 0) {
          grindSession.running = true;
          grindSession.startedAt = Date.now();
        }

        let unitPrice = 0;
        let totalPrice = 0;
        let source = "unknown";
        let itemId = "";

        if (opts?.manualCoins != null && Number.isFinite(opts.manualCoins) && opts.manualCoins >= 0) {
          totalPrice = opts.manualCoins;
          unitPrice = qty > 0 ? totalPrice / qty : totalPrice;
          source = "manual";
        } else if (window.SBWidget && typeof window.SBWidget.resolveLiveItemPrice === "function") {
          try {
            const priced = await window.SBWidget.resolveLiveItemPrice(item, qty);
            if (priced) {
              itemId = priced.itemId || "";
              unitPrice = Number(priced.unitPrice) || 0;
              totalPrice = Number(priced.totalPrice) || 0;
              source = priced.source || "unknown";
            }
          } catch (_) {}
        }

        const entry = {
          id: "rng-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
          item,
          itemId,
          tier,
          qty,
          mf,
          unitPrice,
          totalPrice,
          source,
          ts: Date.now(),
          manual: isManual,
          test: isTest
        };

        grindSession.drops.unshift(entry);
        if (grindSession.drops.length > 100) grindSession.drops.length = 100;
        saveGrindSession();
        renderGrindPanel();

        const priceLabel = totalPrice > 0 ? ` (~${fmtGrindCoins(totalPrice)})` : "";
        const qtyLabel = qty > 1 ? `${qty}x ` : "";
        const mfLabel = mf > 0 ? ` [+${mf}% MF]` : "";
        showToast(`🎲 ${formatGrindTierLabel(tier)}: ${qtyLabel}${item}${priceLabel}${mfLabel}`);

        if (!isManual && streakState.autoRngAlert !== false) {
          const dedupeKey = isTest ? "" : `rng-${item}-${Math.floor(Date.now() / 5000)}`;
          sendDesktopNotification(
            dedupeKey,
            `${formatGrindTierLabel(tier)} DROP!${isTest ? " (Test)" : ""}`,
            `${qtyLabel}${item}${priceLabel}${mfLabel}`,
            "alert"
          );
        } else if (window.SBWidget && window.SBWidget.playSound) {
          window.SBWidget.playSound("complete");
        }
      }

      function handleRngDropEvent(ev) {
        if (!ev || !ev.item) return;
        recordGrindDrop({
          item: ev.item,
          tier: ev.tier || "rare",
          qty: ev.qty || 1,
          mf: ev.mf || 0,
          test: Boolean(ev.test),
          snippet: ev.snippet || ""
        });
      }

      // Wire v2.6.1 Automation Drawer Controls
      function syncAutoTogglesUI() {
        const etCb = document.getElementById("autoSyncEtToggle");
        const fgCb = document.getElementById("autoSyncForgeUrgentToggle");
        const pfCb = document.getElementById("profileFilterToggle");
        const rngCb = document.getElementById("autoRngAlertToggle");
        if (etCb) etCb.checked = streakState.autoSyncEt !== false;
        if (fgCb) fgCb.checked = streakState.autoSyncForgeUrgent !== false;
        if (pfCb) pfCb.checked = streakState.filterByProfile !== false;
        if (rngCb) rngCb.checked = streakState.autoRngAlert !== false;
      }

      document.getElementById("automationBtn")?.addEventListener("click", () => {
        const dr = document.getElementById("automationDrawer");
        if (!dr) return;
        dr.classList.toggle("open");
        if (dr.classList.contains("open")) {
          syncAutoTogglesUI();
          refreshLogWatchStatus();
        }
      });
      document.getElementById("logWatchToggle")?.addEventListener("change", (e) => {
        const inp = document.getElementById("logWatchPathInput");
        pushLogWatchConfig(e.target.checked, inp ? inp.value : "");
      });
      document.getElementById("logWatchSaveBtn")?.addEventListener("click", () => {
        const tog = document.getElementById("logWatchToggle");
        const inp = document.getElementById("logWatchPathInput");
        pushLogWatchConfig(tog ? tog.checked : true, inp ? inp.value : "");
      });
      document.getElementById("logWatchDetectBtn")?.addEventListener("click", async () => {
        try {
          const inp = document.getElementById("logWatchPathInput");
          if (inp) inp.value = "";
          const r = await fetch("/api/logwatch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "detect" })
          });
          if (r.ok) {
            const st = await r.json();
            await refreshLogWatchStatus();
            showToast(st.detectedPath ? "Detected latest.log!" : "No latest.log found — paste path manually.");
          }
        } catch (_) {
          showToast("Start via Launch-SkyBlock-Widget.vbs to auto-detect.");
        }
      });
      document.getElementById("logWatchTestBtn")?.addEventListener("click", async () => {
        try {
          await fetch("/api/logwatch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "test", trigger: "fetchur" })
          });
        } catch (_) {
          handleLogWatchMatch({ trigger: "fetchur", complete: true, test: true });
        }
      });
      document.getElementById("logWatchTestRngBtn")?.addEventListener("click", async () => {
        try {
          const r = await fetch("/api/logwatch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "test_rng" })
          });
          if (!r.ok) throw new Error("not ok");
        } catch (_) {
          handleRngDropEvent({ item: "Necron's Handle", tier: "rngesus", qty: 1, mf: 214, test: true });
        }
      });
      document.getElementById("autoRngAlertToggle")?.addEventListener("change", (e) => {
        streakState.autoRngAlert = !!e.target.checked;
        saveStreak();
      });
      document.getElementById("grindTimerToggleBtn")?.addEventListener("click", toggleGrindTimer);
      document.getElementById("grindResetBtn")?.addEventListener("click", resetGrindSession);
      document.getElementById("toggleGrindPanelBtn")?.addEventListener("click", () => {
        const body = document.getElementById("grindPanelBody");
        const inDropMenu = Boolean(body && body.closest && body.closest("#p3SectionHost"));
        if (inDropMenu && body) {
          const nextCollapsed = !body.classList.contains("collapsed");
          body.classList.toggle("collapsed", nextCollapsed);
          const hideBtn = document.getElementById("toggleGrindPanelBtn");
          if (hideBtn) hideBtn.textContent = nextCollapsed ? "Show" : "Hide";
          return;
        }
        grindSession.collapsed = !grindSession.collapsed;
        saveGrindSession();
        renderGrindPanel();
      });
      document.getElementById("grindManualForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const nameInp = document.getElementById("grindManualNameInput");
        const qtyInp = document.getElementById("grindManualQtyInput");
        const coinsInp = document.getElementById("grindManualCoinsInput");
        const name = (nameInp?.value || "").trim();
        if (!name) {
          showToast("Enter an item name to log a drop.");
          return;
        }
        const qty = Math.max(1, Math.floor(Number(qtyInp?.value) || 1));
        const rawCoins = (coinsInp?.value || "").trim();
        let manualCoins = null;
        if (rawCoins) {
          const parsed = window.SBWidget && typeof window.SBWidget.parseCoinInput === "function"
            ? window.SBWidget.parseCoinInput(rawCoins)
            : Number(rawCoins.replace(/,/g, ""));
          if (Number.isFinite(parsed) && parsed >= 0) {
            manualCoins = parsed;
          }
        }
        if (nameInp) nameInp.value = "";
        if (qtyInp) qtyInp.value = "1";
        if (coinsInp) coinsInp.value = "";
        await recordGrindDrop({ item: name, tier: "rare", qty, mf: 0, manualCoins, manual: true });
      });
      document.getElementById("grindDropsList")?.addEventListener("click", (e) => {
        const row = e.target.closest(".grind-drop-row");
        if (!row) return;
        const dropId = row.getAttribute("data-drop-id");
        const idx = grindSession.drops.findIndex((d) => d.id === dropId);
        if (idx < 0) return;
        if (e.target.closest("[data-action='del-drop']")) {
          grindSession.drops.splice(idx, 1);
          saveGrindSession();
          renderGrindPanel();
          return;
        }
        if (e.target.closest("[data-action='edit-price']")) {
          const drop = grindSession.drops[idx];
          const val = window.prompt(`Override total coin value for "${drop.item}" (e.g. 12.5m, 450k):`, drop.totalPrice > 0 ? String(Math.round(drop.totalPrice)) : "");
          if (val === null) return;
          const parsed = window.SBWidget && typeof window.SBWidget.parseCoinInput === "function"
            ? window.SBWidget.parseCoinInput(val)
            : Number(String(val).replace(/,/g, ""));
          if (Number.isFinite(parsed) && parsed >= 0) {
            drop.totalPrice = parsed;
            drop.unitPrice = drop.qty > 0 ? parsed / drop.qty : parsed;
            drop.source = "manual";
            saveGrindSession();
            renderGrindPanel();
          }
        }
      });
      document.getElementById("autoSyncEtToggle")?.addEventListener("change", (e) => {
        streakState.autoSyncEt = !!e.target.checked;
        saveStreak();
        if (streakState.autoSyncEt) syncProfileToDailies(false);
      });
      document.getElementById("autoSyncForgeUrgentToggle")?.addEventListener("change", (e) => {
        streakState.autoSyncForgeUrgent = !!e.target.checked;
        saveStreak();
        if (streakState.autoSyncForgeUrgent) syncProfileToDailies(true);
      });
      document.getElementById("profileFilterToggle")?.addEventListener("change", (e) => {
        streakState.filterByProfile = !!e.target.checked;
        saveStreak();
        renderAll();
      });

      // Register Dailies bridge on window.SBWidget.bridge for js/profile.js
      const B = window.SBWidget.bridge;
      Object.defineProperty(B, "activities", {
        get: () => activities,
        set: (v) => { activities = v; }
      });
      Object.defineProperty(B, "statState", {
        get: () => statState,
        set: (v) => { statState = v; }
      });
      B.saveActivities = saveActivities;
      B.saveStats = saveStats;
      B.renderAll = renderAll;
      B.fmtDurationShort = fmtDurationShort;
      B.syncProfileToDailies = syncProfileToDailies;
      B.getDropMenuHudState = function () {
        const profileActs = activities.filter(isActivityVisibleForActiveProfile);
        const total = profileActs.length;
        const done = profileActs.filter((a) => a.completed).length;
        const pct = total ? Math.round((done / total) * 100) : 0;
        const metToday = streakState.threshold === "half" ? (total > 0 && pct >= 50) : done >= 1;
        const streak = (Number(streakState.currentStreak) || 0) + (metToday ? 1 : 0);
        const bestStreak = Math.max(Number(streakState.bestStreak) || 0, streak);
        const activeProf = (statState.profiles || []).find((p) => p.profileId === statState.selectedProfileId) || (statState.profiles || [])[0] || null;
        return {
          done,
          total,
          pct,
          streak,
          bestStreak,
          sbDate: (document.getElementById("sbDatePill")?.textContent || "").trim(),
          utcText: (document.getElementById("utcClock")?.textContent || "--:--").trim(),
          resetText: (document.getElementById("resetCountdown")?.textContent || "--h --m").trim(),
          mayorName: (document.getElementById("mayorNameSpan")?.textContent || "").trim(),
          username: statState.username || "",
          uuid: statState.uuid || "",
          isDemo: Boolean(statState.isDemo),
          activeProfileName: activeProf ? activeProf.profileName : ""
        };
      };
      B.hasDailyTitle = function (title) {
        const norm = String(title || "").trim().toLowerCase();
        if (!norm) return false;
        return activities.some((a) => String(a.title || "").trim().toLowerCase() === norm);
      };
      B.addProgressionDaily = function (opts) {
        const title = String(opts?.title || "").trim();
        if (!title) return { added: false, reason: "empty" };
        if (B.hasDailyTitle(title)) {
          showToast("Already pinned in your Daily checklist!");
          return { added: false, reason: "duplicate" };
        }
        const commands = Array.isArray(opts?.commands) ? opts.commands.filter(Boolean).slice(0, 4) : [];
        const cmdStr = commands.join(" ").toLowerCase();
        const catStr = String(opts?.cat || "").toLowerCase();
        let island = String(opts?.island || "");
        if (!island) {
          if (cmdStr.includes("garden") || catStr.includes("garden") || catStr.includes("farming")) island = "Garden";
          else if (cmdStr.includes("mines") || cmdStr.includes("forge") || catStr.includes("mining") || catStr.includes("hotm")) island = "Dwarven Mines";
          else if (cmdStr.includes("isle") || catStr.includes("crimson") || catStr.includes("kuudra")) island = "Crimson Isle";
          else if (cmdStr.includes("galatea") || cmdStr.includes("hotf") || catStr.includes("foraging")) island = "Galatea";
          else if (cmdStr.includes("/warp dh") || catStr.includes("dungeon") || catStr.includes("cata")) island = "Dungeon Hub";
          else if (cmdStr.includes("rift") || cmdStr.includes("wizard") || catStr.includes("rift")) island = "Rift";
          else if (cmdStr.includes("/is") || catStr.includes("minion") || catStr.includes("collection")) island = "Private Island";
          else island = "Hub";
        }
        const activeProf = (statState.profiles || []).find((p) => p.profileId === statState.selectedProfileId);
        activities.unshift({
          id: "pg-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5),
          title,
          island,
          notes: String(opts?.notes || "").trim(),
          commands,
          urgent: Boolean(opts?.urgent),
          frequency: "daily",
          cooldownMs: 0,
          cooldownEndsAt: null,
          profileScope: "all",
          profileScopeLabel: activeProf ? activeProf.profileName : "All Profiles",
          completed: false,
          completedAt: null
        });
        saveActivities();
        renderAll();
        showToast(`Pinned "${title.slice(0, 42)}" to Dailies!`);
        return { added: true };
      };

      function restoreSavedMiniHudOnStartup() {
        if (streakState.miniHud) {
          const needsWinResize = window.innerHeight > 320;
          setMiniHudMode(true, needsWinResize);
        } else {
          syncMiniHudTogglePills();
        }
      }

      function bootWidget() {
        loadState();
        updateClocks();
        renderAll();
        restoreSavedMiniHudOnStartup();
        if (B.renderStats) B.renderStats();
        renderStreakUI();
        renderGrindPanel();
        setInterval(updateClocks, 1000);
        document.addEventListener("visibilitychange", () => {
          if (!document.hidden) {
            updateClocks();
            refreshLogWatchStatus(true);
          }
        });
        startHostWindowEventLoop();
        if (B.checkKeyStatus) B.checkKeyStatus();
        syncAutoTogglesUI();
        refreshLogWatchStatus();
        setInterval(refreshLogWatchStatus, 10000);
        loadMayorData(false);
        setInterval(() => loadMayorData(false), 300000);
        loadJacobsSchedule(false);
        setInterval(() => loadJacobsSchedule(false), 900000);
        hydrateStateFromDisk().then((hydrated) => {
          if (hydrated) {
            checkUtcRollover(false);
            renderAll();
            restoreSavedMiniHudOnStartup();
            if (B.renderStats) B.renderStats();
            syncAutoTogglesUI();
            syncProfileToDailies(true);
            renderStreakUI();
            renderGrindPanel();
            renderSbEventsTick();
          } else {
            checkUtcRollover(false);
          }
        });
      }

      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", bootWidget);
      } else {
        setTimeout(bootWidget, 0);
      }
    })();
  