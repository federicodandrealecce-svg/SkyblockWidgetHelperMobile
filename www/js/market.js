    (function () {
      const SB = window.SBWidget || {};
      const B = SB.bridge || (SB.bridge = {});
      const WATCHLIST_KEY = "hypixel_sb_watchlists_v1";
      const MARKET_PREFS_KEY = "hypixel_sb_market_prefs_v1";
      const PRICE_HIST_KEY = "hypixel_sb_price_hist_v1";
      const PRICE_HIST_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
      const PRICE_HIST_MAX_POINTS = 96;

      let watchlists = { ah: [], bz: [], ahTargets: {}, bzTargets: {} };
      let marketPrefs = { bzTaxPct: 1.25, pollMinutes: 0 };
      let priceHistory = { bz: {}, ah: {} };
      let mktPollTimer = null;
      let mktLastPollAt = 0;
      let mktBgBusy = false;
      let ahWatchOnly = false;
      let ahLbinOnly = false;
      const ahShownMap = new Map();

      function loadMarketPrefs() {
        try {
          const p = JSON.parse(localStorage.getItem(MARKET_PREFS_KEY) || "null");
          if (p && typeof p === "object") {
            const tax = Number(p.bzTaxPct);
            const poll = Number(p.pollMinutes);
            marketPrefs = {
              bzTaxPct: [1.25, 1.125, 1.0].includes(tax) ? tax : 1.25,
              pollMinutes: [0, 2, 5, 10].includes(poll) ? poll : 0
            };
          }
        } catch (_) { marketPrefs = { bzTaxPct: 1.25, pollMinutes: 0 }; }
      }

      function saveMarketPrefs() {
        try { localStorage.setItem(MARKET_PREFS_KEY, JSON.stringify(marketPrefs)); } catch (_) {}
        if (window.__sbDiskState && window.__sbDiskState.sync) window.__sbDiskState.sync();
      }

      function loadPriceHistory() {
        try {
          const h = JSON.parse(localStorage.getItem(PRICE_HIST_KEY) || "null");
          if (h && typeof h === "object") {
            priceHistory = {
              bz: (h.bz && typeof h.bz === "object") ? h.bz : {},
              ah: (h.ah && typeof h.ah === "object") ? h.ah : {}
            };
          }
        } catch (_) { priceHistory = { bz: {}, ah: {} }; }
      }

      function savePriceHistory() {
        try { localStorage.setItem(PRICE_HIST_KEY, JSON.stringify(priceHistory)); } catch (_) {}
        if (window.__sbDiskState && window.__sbDiskState.sync) window.__sbDiskState.sync();
      }

      function appendPricePoint(bucket, key, price) {
        if (!key || !Number.isFinite(price) || price <= 0) return false;
        const now = Date.now();
        const cutoff = now - PRICE_HIST_MAX_AGE_MS;
        let arr = Array.isArray(priceHistory[bucket][key]) ? priceHistory[bucket][key] : [];
        arr = arr.filter((pt) => Array.isArray(pt) && pt[0] >= cutoff && pt[1] > 0);
        const last = arr[arr.length - 1];
        const minGap = 10 * 60 * 1000;
        if (last) {
          const relMove = Math.abs(price - last[1]) / Math.max(1, last[1]);
          if ((now - last[0]) < minGap && relMove < 0.005) {
            priceHistory[bucket][key] = arr;
            return false;
          }
        }
        arr.push([now, Math.round(price * 10) / 10]);
        if (arr.length > PRICE_HIST_MAX_POINTS) arr = arr.slice(arr.length - PRICE_HIST_MAX_POINTS);
        priceHistory[bucket][key] = arr;
        return true;
      }

      function recordBzWatchlistHistory() {
        if (!bzLoaded || !watchlists.bz.length) return;
        let changed = false;
        const prodMap = new Map(bzProducts.map((p) => [p.id, p]));
        for (const id of watchlists.bz) {
          const p = prodMap.get(id);
          if (p && p.buy > 0) {
            if (appendPricePoint("bz", id, p.buy)) changed = true;
          }
        }
        if (changed) savePriceHistory();
      }

      function recordAhWatchlistHistory() {
        if (!ahLoaded || !watchlists.ah.length) return;
        let changed = false;
        const now = Date.now();
        for (const name of watchlists.ah) {
          let lbin = Infinity;
          for (const it of ahItems) {
            if (!it.b || (it.end && it.end < now)) continue;
            if (normalizeAhWatchName(it.n) === name && it.p < lbin) lbin = it.p;
          }
          if (Number.isFinite(lbin) && lbin > 0) {
            if (appendPricePoint("ah", name, lbin)) changed = true;
          }
        }
        if (changed) savePriceHistory();
      }

      function renderSparklineSvg(points, opts = {}) {
        if (!Array.isArray(points) || points.length < 2) return "";
        const w = opts.width || 62;
        const h = opts.height || 18;
        const vals = points.map((p) => p[1]);
        const minV = Math.min(...vals);
        const maxV = Math.max(...vals);
        const span = Math.max(1e-6, maxV - minV);
        const first = vals[0];
        const last = vals[vals.length - 1];
        const pct = first > 0 ? ((last - first) / first) * 100 : 0;
        const cls = pct > 0.25 ? "up" : pct < -0.25 ? "down" : "flat";
        const stroke = cls === "up" ? "#4ade80" : cls === "down" ? "#f87171" : "#94a3b8";
        const pad = 2;
        const coords = vals.map((v, idx) => {
          const x = pad + (idx / (vals.length - 1)) * (w - pad * 2);
          const y = h - pad - ((v - minV) / span) * (h - pad * 2);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(" ");
        const windowHrs = Math.max(1, Math.round((points[points.length - 1][0] - points[0][0]) / 3600000));
        const spanLbl = windowHrs >= 48 ? `${Math.round(windowHrs / 24)}d` : `${windowHrs}h`;
        const deltaTxt = `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
        return `<span class="sparkline-wrap" title="Logged ${points.length} pts over ${spanLbl}: ${fmtCoins(minV)}–${fmtCoins(maxV)}">
          <svg class="sparkline-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
            <polyline fill="none" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" points="${coords}" />
          </svg>
          <span class="sparkline-delta ${cls}">${deltaTxt}</span>
        </span>`;
      }

      function evaluateWatchlistAlertsBackground() {
        if (bzLoaded && watchlists.bz.length && window.__sbSendTrayAlert) {
          const prodMap = new Map(bzProducts.map((p) => [p.id, p]));
          for (const id of watchlists.bz) {
            const tgt = Number(watchlists.bzTargets?.[id] || 0);
            const p = prodMap.get(id);
            if (tgt > 0 && p && p.buy > 0 && p.buy <= tgt) {
              window.__sbSendTrayAlert(
                `bz_alert_${p.id}_${tgt}`,
                `Bazaar Price Alert: ${p.name}`,
                `Insta-Buy ${fmtCoins(p.buy)} hit your ≤ ${fmtCoins(tgt)} target!`,
                "alert"
              );
            }
          }
        }
        if (ahLoaded && watchlists.ah.length && window.__sbSendTrayAlert) {
          const now = Date.now();
          for (const name of watchlists.ah) {
            const tgt = Number(watchlists.ahTargets?.[name] || 0);
            if (tgt <= 0) continue;
            let lbin = Infinity;
            for (const it of ahItems) {
              if (!it.b || (it.end && it.end < now)) continue;
              if (normalizeAhWatchName(it.n) === name && it.p < lbin) lbin = it.p;
            }
            if (Number.isFinite(lbin) && lbin <= tgt) {
              window.__sbSendTrayAlert(
                `ah_alert_${name}_${tgt}`,
                `AH Price Alert: ${name}`,
                `Lowest BIN ${fmtCoins(lbin)} hit your ≤ ${fmtCoins(tgt)} target!`,
                "alert"
              );
            }
          }
        }
      }

      function loadWatchlists() {
        try {
          const w = JSON.parse(localStorage.getItem(WATCHLIST_KEY) || "null");
          if (w && typeof w === "object") {
            watchlists = {
              ah: Array.isArray(w.ah) ? w.ah : [],
              bz: Array.isArray(w.bz) ? w.bz : [],
              ahTargets: (w.ahTargets && typeof w.ahTargets === "object") ? w.ahTargets : {},
              bzTargets: (w.bzTargets && typeof w.bzTargets === "object") ? w.bzTargets : {}
            };
          }
        } catch (_) { watchlists = { ah: [], bz: [], ahTargets: {}, bzTargets: {} }; }
      }

      function saveWatchlists() {
        try { localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlists)); } catch (_) {}
        if (window.__sbDiskState && window.__sbDiskState.sync) window.__sbDiskState.sync();
        renderWatchChips();
      }

      function parseCoinInput(str) {
        const s = String(str || "").trim().toLowerCase().replace(/,/g, "");
        if (!s) return null;
        const m = s.match(/^([0-9]+(?:\.[0-9]+)?)\s*([kmb])?$/);
        if (!m) return null;
        const val = parseFloat(m[1]);
        if (!Number.isFinite(val)) return null;
        const mult = m[2] === "b" ? 1e9 : m[2] === "m" ? 1e6 : m[2] === "k" ? 1e3 : 1;
        return val * mult;
      }

      function normalizeAhWatchName(name) {
        return String(name || "").replace(/[✪✦⚚◆✿⬟]+/g, "").replace(/\s+/g, " ").trim();
      }

      function renderWatchChips() {
        const ahCnt = document.getElementById("ahWatchCount");
        if (ahCnt) ahCnt.textContent = String(watchlists.ah.length);

        const ahChips = document.getElementById("ahWatchChips");
        if (ahChips) {
          if (watchlists.ah.length) {
            ahChips.style.display = "flex";
            ahChips.innerHTML = watchlists.ah.map((name) => {
              const tgt = Number(watchlists.ahTargets?.[name] || 0);
              const lbin = ahLoaded ? ahItems.filter((it) => it.b && normalizeAhWatchName(it.n) === name).reduce((m, it) => Math.min(m, it.p), Infinity) : Infinity;
              const hit = tgt > 0 && lbin <= tgt;
              return `
              <span class="watch-chip ${hit ? "alert-hit" : ""}" data-ah-wchip="${esc(name)}">
                ★ ${esc(name)}${tgt > 0 ? ` ≤ ${fmtCoins(tgt)}` : ""}${hit ? " 🎯" : ""}${renderSparklineSvg(priceHistory.ah?.[name], { width: 44, height: 14 })}
                <button type="button" data-ah-wtarget="${esc(name)}" title="Set max BIN alert price (e.g. 50m)">🎯</button>
                <button type="button" data-ah-wdel="${esc(name)}" title="Remove from watchlist">✕</button>
              </span>`;
            }).join("");
            ahChips.querySelectorAll("[data-ah-wchip]").forEach((el) => {
              el.addEventListener("click", (e) => {
                if (e.target.closest("[data-ah-wdel]") || e.target.closest("[data-ah-wtarget]")) return;
                document.getElementById("ahSearchInput").value = el.getAttribute("data-ah-wchip");
                ahLimit = 50;
                renderAh();
              });
            });
            ahChips.querySelectorAll("[data-ah-wtarget]").forEach((btn) => {
              btn.addEventListener("click", (e) => {
                e.stopPropagation();
                const nm = btn.getAttribute("data-ah-wtarget");
                const cur = watchlists.ahTargets?.[nm] ? fmtCoins(watchlists.ahTargets[nm]) : "";
                const raw = window.prompt(`Alert when Lowest BIN for "${nm}" is at or below (e.g. 25m, 1.5b, or blank to clear):`, cur);
                if (raw === null) return;
                const parsed = parseCoinInput(raw);
                if (!watchlists.ahTargets) watchlists.ahTargets = {};
                if (parsed && parsed > 0) watchlists.ahTargets[nm] = parsed;
                else delete watchlists.ahTargets[nm];
                saveWatchlists();
                if (ahLoaded) renderAh();
              });
            });
            ahChips.querySelectorAll("[data-ah-wdel]").forEach((btn) => {
              btn.addEventListener("click", (e) => {
                e.stopPropagation();
                const nm = btn.getAttribute("data-ah-wdel");
                watchlists.ah = watchlists.ah.filter((x) => x !== nm);
                if (watchlists.ahTargets) delete watchlists.ahTargets[nm];
                saveWatchlists();
                if (ahLoaded) renderAh();
              });
            });
          } else {
            ahChips.style.display = "none";
            ahChips.innerHTML = "";
          }
        }

        const bzChips = document.getElementById("bzWatchChips");
        if (bzChips) {
          if (watchlists.bz.length) {
            bzChips.style.display = "flex";
            bzChips.innerHTML = watchlists.bz.map((id) => {
              const label = itemNamesMap?.[id]?.name || prettifyBzId(id);
              const tgt = Number(watchlists.bzTargets?.[id] || 0);
              const prod = bzLoaded ? bzProducts.find((p) => p.id === id) : null;
              const hit = tgt > 0 && prod && prod.buy > 0 && prod.buy <= tgt;
              return `
                <span class="watch-chip ${hit ? "alert-hit" : ""}" data-bz-wchip="${esc(id)}">
                  ★ ${esc(label)}${tgt > 0 ? ` ≤ ${fmtCoins(tgt)}` : ""}${hit ? " 🎯" : ""}${renderSparklineSvg(priceHistory.bz?.[id], { width: 44, height: 14 })}
                  <button type="button" data-bz-wtarget="${esc(id)}" title="Set max Insta-Buy alert price (e.g. 500k)">🎯</button>
                  <button type="button" data-bz-wdel="${esc(id)}" title="Remove from watchlist">✕</button>
                </span>`;
            }).join("");
            bzChips.querySelectorAll("[data-bz-wchip]").forEach((el) => {
              el.addEventListener("click", (e) => {
                if (e.target.closest("[data-bz-wdel]") || e.target.closest("[data-bz-wtarget]")) return;
                const id = el.getAttribute("data-bz-wchip");
                document.getElementById("bzSearchInput").value = itemNamesMap?.[id]?.name || id;
                bzLimit = 50;
                renderBazaar();
              });
            });
            bzChips.querySelectorAll("[data-bz-wtarget]").forEach((btn) => {
              btn.addEventListener("click", (e) => {
                e.stopPropagation();
                const id = btn.getAttribute("data-bz-wtarget");
                const label = itemNamesMap?.[id]?.name || prettifyBzId(id);
                const cur = watchlists.bzTargets?.[id] ? fmtCoins(watchlists.bzTargets[id]) : "";
                const raw = window.prompt(`Alert when Insta-Buy for "${label}" is at or below (e.g. 250k, 12m, or blank to clear):`, cur);
                if (raw === null) return;
                const parsed = parseCoinInput(raw);
                if (!watchlists.bzTargets) watchlists.bzTargets = {};
                if (parsed && parsed > 0) watchlists.bzTargets[id] = parsed;
                else delete watchlists.bzTargets[id];
                saveWatchlists();
                if (bzLoaded) renderBazaar();
              });
            });
            bzChips.querySelectorAll("[data-bz-wdel]").forEach((btn) => {
              btn.addEventListener("click", (e) => {
                e.stopPropagation();
                const id = btn.getAttribute("data-bz-wdel");
                watchlists.bz = watchlists.bz.filter((x) => x !== id);
                if (watchlists.bzTargets) delete watchlists.bzTargets[id];
                saveWatchlists();
                if (bzLoaded) renderBazaar();
              });
            });
          } else {
            bzChips.style.display = "none";
            bzChips.innerHTML = "";
          }
        }
      }

      loadWatchlists();
      loadMarketPrefs();
      loadPriceHistory();
      window.addEventListener("sb-state-hydrated", () => {
        loadWatchlists();
        loadMarketPrefs();
        loadPriceHistory();
        syncMarketEngineUI();
        renderWatchChips();
        if (ahLoaded) renderAh();
        if (bzLoaded) renderBazaar();
      });

      const TIER_COLORS = {
        COMMON: "#e2e8f0",
        UNCOMMON: "#4ade80",
        RARE: "#60a5fa",
        EPIC: "#c084fc",
        LEGENDARY: "#ffaa00",
        MYTHIC: "#f472b6",
        DIVINE: "#38bdf8",
        SPECIAL: "#fb7185",
        VERY_SPECIAL: "#ef4444"
      };

      const esc = (s) => String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

      const fmtCoins = (n) => {
        if (n == null || isNaN(n)) return "N/A";
        const a = Math.abs(n);
        if (a >= 1e9) return (n / 1e9).toFixed(2) + "B";
        if (a >= 1e6) return (n / 1e6).toFixed(2) + "M";
        if (a >= 1e3) return (n / 1e3).toFixed(1) + "K";
        return a >= 100 ? Math.round(n).toLocaleString() : Number(n).toFixed(1);
      };

      const fmtTimeLeft = (endMs) => {
        const sec = Math.floor((endMs - Date.now()) / 1000);
        if (sec <= 0) return "Ended";
        const d = Math.floor(sec / 86400);
        const h = Math.floor((sec % 86400) / 3600);
        const m = Math.floor((sec % 3600) / 60);
        if (d > 0) return `${d}d ${h}h`;
        if (h > 0) return `${h}h ${m}m`;
        return `${m}m ${sec % 60}s`;
      };

      const copyCmd = async (txt, btn) => {
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(txt);
          } else {
            const ta = document.createElement("textarea");
            ta.value = txt;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
          }
          if (btn) {
            const prev = btn.textContent;
            btn.textContent = "✓ Copied";
            setTimeout(() => { btn.textContent = prev; }, 1100);
          }
        } catch (_) {}
      };

      const debounce = (fn, ms) => {
        let t = null;
        return (...args) => {
          clearTimeout(t);
          t = setTimeout(() => fn(...args), ms);
        };
      };

      // Shared tab & load state
      let ahItems = [], ahLoaded = false, ahLoading = false, ahLimit = 50;
      let bzProducts = [], bzLoaded = false, bzLoading = false, bzLimit = 50, itemNamesMap = null;
      const expandedOb = new Set();

      const views = {
        dailies: document.getElementById("view-dailies"),
        ah: document.getElementById("view-ah"),
        bazaar: document.getElementById("view-bazaar"),
        progression: document.getElementById("view-progression")
      };

      document.querySelectorAll("[data-main-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-main-tab");
          document.querySelectorAll("[data-main-tab]").forEach((b) => b.classList.toggle("active", b === btn));
          Object.entries(views).forEach(([k, el]) => {
            if (k === id) {
              el.style.display = "";
              el.classList.remove("view-entering");
              void el.offsetWidth;
              el.classList.add("view-entering");
            } else {
              el.style.display = "none";
            }
          });
          if (id === "ah" && !ahLoaded && !ahLoading) loadAuctionHouse();
          if (id === "bazaar" && !bzLoaded && !bzLoading) loadBazaar(false);
          if (id === "progression" && typeof window.__renderProgressionGuide === "function") window.__renderProgressionGuide();
        });
      });

      // ============================
      // FURFSKY REBORN ITEM ICONS (AH & BAZAAR)
      // ============================
      const FURFSKY_CACHE_KEY = "sb_furfsky_idx_v2";
      const FURFSKY_CACHE_TTL = 24 * 60 * 60 * 1000;
      let furfSkyIndex = null;       // { baseUrl, byName: Map, byCompact: Map }
      let furfSkyPromise = null;
      let itemNameLookup = null;     // normalized display name -> catalog entry
      let itemCatalogPromise = null;

      const FURFSKY_REFORGES = new Set([
        "gentle","odd","fast","fair","epic","sharp","heroic","spicy","legendary","dirty","fabled","suspicious",
        "gilded","warped","withered","bulky","jerry's","salty","treacherous","stiff","lucky","deadly","fine",
        "grand","hasty","neat","rapid","unreal","awkward","rich","precise","spiritual","headstrong","clean",
        "fierce","heavy","light","mythic","pure","smart","titanic","wise","perfect","necrotic","ancient",
        "spiked","renowned","cubic","reinforced","loving","ridiculous","empowered","giant","submerged","jaded",
        "undead","hyper","dimensional","festive","mossy","bustling","blooming","rooted","moil","toil","blessed",
        "bountiful","magnetic","fruitful","refined","stellar","mithraic","auspicious","fleet","heated","ambered",
        "glacial","lustrous","scraped","glistening","strengthened","waxed","fortified","rooted","snowy","candied",
        "chomp","pitchin'","bizarre","itchy","ominous","pleasant","pretty","shiny","simple","strange","vivid",
        "godly","demonic","forceful","hurtful","keen","strong","superior","unpleasant","zealous","silky","bloody",
        "shaded","sweet","sighted","blazing","frozen","crude","chomp","great","rugged","lush","lumberjack's",
        "double-bit","peasant's","green thumb","robust","zooming","undeath"
      ]);

      const LEGACY_MATERIAL_MAP = {
        "SKULL_ITEM": null,
        "INK_SACK:0": "ink_sac", "INK_SACK:1": "red_dye", "INK_SACK:2": "green_dye", "INK_SACK:3": "cocoa_beans",
        "INK_SACK:4": "lapis_lazuli", "INK_SACK:5": "purple_dye", "INK_SACK:6": "cyan_dye", "INK_SACK:7": "light_gray_dye",
        "INK_SACK:8": "gray_dye", "INK_SACK:9": "pink_dye", "INK_SACK:10": "lime_dye", "INK_SACK:11": "yellow_dye",
        "INK_SACK:12": "light_blue_dye", "INK_SACK:13": "magenta_dye", "INK_SACK:14": "orange_dye", "INK_SACK:15": "bone_meal",
        "RAW_FISH:0": "cod", "RAW_FISH:1": "salmon", "RAW_FISH:2": "tropical_fish", "RAW_FISH:3": "pufferfish",
        "LOG:0": "oak_log", "LOG:1": "spruce_log", "LOG:2": "birch_log", "LOG:3": "jungle_log",
        "LOG_2:0": "acacia_log", "LOG_2:1": "dark_oak_log",
        "WOOD": "oak_planks", "COBBLESTONE": "cobblestone", "STONE": "stone", "SMOOTH_BRICK": "stone_bricks",
        "NETHER_STALK": "nether_wart", "NETHER_WARTS": "nether_wart", "SULPHUR": "gunpowder",
        "SPECKLED_MELON": "glistering_melon_slice", "MELON": "melon_slice", "PORK": "porkchop",
        "GRILLED_PORK": "cooked_porkchop", "RAW_BEEF": "beef", "RAW_CHICKEN": "chicken",
        "CARROT_ITEM": "carrot", "POTATO_ITEM": "potato", "SUGAR_CANE": "sugar_cane",
        "GOLD_INGOT": "gold_ingot", "IRON_INGOT": "iron_ingot", "DIAMOND": "diamond", "EMERALD": "emerald",
        "GOLD_SWORD": "golden_sword", "GOLD_PICKAXE": "golden_pickaxe", "GOLD_AXE": "golden_axe",
        "GOLD_SPADE": "golden_shovel", "GOLD_HOE": "golden_hoe", "GOLD_HELMET": "golden_helmet",
        "GOLD_CHESTPLATE": "golden_chestplate", "GOLD_LEGGINGS": "golden_leggings", "GOLD_BOOTS": "golden_boots",
        "WOOD_SWORD": "wooden_sword", "WOOD_PICKAXE": "wooden_pickaxe", "WOOD_AXE": "wooden_axe",
        "WOOD_SPADE": "wooden_shovel", "WOOD_HOE": "wooden_hoe",
        "IRON_SPADE": "iron_shovel", "STONE_SPADE": "stone_shovel", "DIAMOND_SPADE": "diamond_shovel",
        "IRON_BARDING": "iron_horse_armor", "GOLD_BARDING": "golden_horse_armor", "DIAMOND_BARDING": "diamond_horse_armor",
        "WATCH": "clock", "DIODE": "repeater", "REDSTONE_COMPARATOR": "comparator",
        "EMPTY_MAP": "map", "MAP": "filled_map", "RECORD_11": "music_disc_11", "GREEN_RECORD": "music_disc_cat",
        "GOLD_RECORD": "music_disc_13", "NETHER_STAR": "nether_star", "PRISMARINE_SHARD": "prismarine_shard",
        "PRISMARINE_CRYSTALS": "prismarine_crystals", "ENCHANTED_BOOK": "enchanted_book", "BOOK_AND_QUILL": "writable_book",
        "EYE_OF_ENDER": "ender_eye", "ENDER_PEARL": "ender_pearl", "SLIME_BALL": "slime_ball",
        "MAGMA_CREAM": "magma_cream", "BLAZE_ROD": "blaze_rod", "BLAZE_POWDER": "blaze_powder",
        "GHAST_TEAR": "ghast_tear", "EXP_BOTTLE": "experience_bottle", "FIREBALL": "fire_charge",
        "STAINED_GLASS": "white_stained_glass", "STAINED_GLASS_PANE": "white_stained_glass_pane",
        "WOOL": "white_wool", "HARD_CLAY": "terracotta", "STAINED_CLAY": "white_terracotta",
        "QUARTZ": "quartz", "QUARTZ_BLOCK": "quartz_block", "MYCEL": "mycelium", "ENDER_STONE": "end_stone",
        "SNOW_BALL": "snowball", "WATER_LILY": "lily_pad", "RED_ROSE": "poppy", "YELLOW_FLOWER": "dandelion",
        "MUSHROOM_SOUP": "mushroom_stew", "RAW_MUTTON": "mutton", "COOKED_MUTTON": "cooked_mutton",
        "RABBIT_FOOT": "rabbit_foot", "RABBIT_HIDE": "rabbit_hide", "LEASH": "lead", "NAME_TAG": "name_tag",
        "MONSTER_EGG": "spawn_egg", "POTION": "potion", "GLASS_BOTTLE": "glass_bottle", "BREWING_STAND_ITEM": "brewing_stand",
        "CAULDRON_ITEM": "cauldron", "FLOWER_POT_ITEM": "flower_pot", "SIGN": "oak_sign", "CHEST": "chest",
        "ENDER_CHEST": "ender_chest", "ANVIL": "anvil", "ENCHANTMENT_TABLE": "enchanting_table", "WORKBENCH": "crafting_table",
        "FURNACE": "furnace", "BEACON": "beacon", "HOPPER": "hopper", "SPONGE": "sponge", "PACKED_ICE": "packed_ice",
        "ICE": "ice", "OBSIDIAN": "obsidian", "GLOWSTONE": "glowstone", "GLOWSTONE_DUST": "glowstone_dust",
        "REDSTONE": "redstone", "REDSTONE_BLOCK": "redstone_block", "COAL": "coal", "COAL_BLOCK": "coal_block",
        "IRON_BLOCK": "iron_block", "GOLD_BLOCK": "gold_block", "DIAMOND_BLOCK": "diamond_block", "EMERALD_BLOCK": "emerald_block",
        "LAPIS_BLOCK": "lapis_block", "HAY_BLOCK": "hay_block", "MELON_BLOCK": "melon", "PUMPKIN": "carved_pumpkin",
        "JACK_O_LANTERN": "jack_o_lantern", "CACTUS": "cactus", "SAND": "sand", "GRAVEL": "gravel", "FLINT": "flint",
        "CLAY_BALL": "clay_ball", "BRICK": "brick", "NETHER_BRICK_ITEM": "nether_brick", "SOUL_SAND": "soul_sand",
        "NETHERRACK": "netherrack", "DIRT": "dirt", "GRASS": "grass_block", "WHEAT": "wheat", "SEEDS": "wheat_seeds",
        "PUMPKIN_SEEDS": "pumpkin_seeds", "MELON_SEEDS": "melon_seeds", "BREAD": "bread", "COOKIE": "cookie",
        "CAKE": "cake", "APPLE": "apple", "GOLDEN_APPLE": "golden_apple", "GOLDEN_CARROT": "golden_carrot",
        "SUGAR": "sugar", "EGG": "egg", "MILK_BUCKET": "milk_bucket", "WATER_BUCKET": "water_bucket",
        "LAVA_BUCKET": "lava_bucket", "BUCKET": "bucket", "STRING": "string", "FEATHER": "feather",
        "LEATHER": "leather", "BONE": "bone", "ROTTEN_FLESH": "rotten_flesh", "SPIDER_EYE": "spider_eye",
        "FERMENTED_SPIDER_EYE": "fermented_spider_eye", "ARROW": "arrow", "BOW": "bow", "FISHING_ROD": "fishing_rod",
        "SHEARS": "shears", "FLINT_AND_STEEL": "flint_and_steel", "COMPASS": "compass", "STICK": "stick",
        "TORCH": "torch", "PAPER": "paper", "BOOK": "book", "WRITTEN_BOOK": "written_book", "ITEM_FRAME": "item_frame",
        "PAINTING": "painting", "ARMOR_STAND": "armor_stand", "MINECART": "minecart", "BOAT": "oak_boat",
        "SADDLE": "saddle", "LEAD": "lead", "FIREWORK": "firework_rocket", "FIREWORK_CHARGE": "firework_star"
      };

      const LEGACY_NUM_TO_MAT = {
        1:"STONE", 2:"GRASS", 3:"DIRT", 4:"COBBLESTONE", 5:"WOOD", 12:"SAND", 13:"GRAVEL",
        14:"GOLD_ORE", 15:"IRON_ORE", 16:"COAL_ORE", 17:"LOG", 19:"SPONGE", 20:"GLASS",
        21:"LAPIS_ORE", 22:"LAPIS_BLOCK", 35:"WOOL", 41:"GOLD_BLOCK", 42:"IRON_BLOCK",
        45:"BRICK", 46:"TNT", 47:"BOOKSHELF", 49:"OBSIDIAN", 54:"CHEST", 56:"DIAMOND_ORE",
        57:"DIAMOND_BLOCK", 73:"REDSTONE_ORE", 79:"ICE", 80:"SNOW_BLOCK", 81:"CACTUS",
        86:"PUMPKIN", 87:"NETHERRACK", 88:"SOUL_SAND", 89:"GLOWSTONE", 95:"STAINED_GLASS",
        103:"MELON_BLOCK", 116:"ENCHANTMENT_TABLE", 121:"ENDER_STONE", 129:"EMERALD_ORE",
        130:"ENDER_CHEST", 133:"EMERALD_BLOCK", 138:"BEACON", 145:"ANVIL", 152:"REDSTONE_BLOCK",
        155:"QUARTZ_BLOCK", 160:"STAINED_GLASS_PANE", 162:"LOG_2", 168:"PRISMARINE", 169:"SEA_LANTERN",
        170:"HAY_BLOCK", 173:"COAL_BLOCK", 174:"PACKED_ICE",
        256:"IRON_SPADE", 257:"IRON_PICKAXE", 258:"IRON_AXE", 259:"FLINT_AND_STEEL", 260:"APPLE",
        261:"BOW", 262:"ARROW", 263:"COAL", 264:"DIAMOND", 265:"IRON_INGOT", 266:"GOLD_INGOT",
        267:"IRON_SWORD", 268:"WOOD_SWORD", 269:"WOOD_SPADE", 270:"WOOD_PICKAXE", 271:"WOOD_AXE",
        272:"STONE_SWORD", 273:"STONE_SPADE", 274:"STONE_PICKAXE", 275:"STONE_AXE",
        276:"DIAMOND_SWORD", 277:"DIAMOND_SPADE", 278:"DIAMOND_PICKAXE", 279:"DIAMOND_AXE",
        280:"STICK", 283:"GOLD_SWORD", 284:"GOLD_SPADE", 285:"GOLD_PICKAXE", 286:"GOLD_AXE",
        287:"STRING", 288:"FEATHER", 289:"SULPHUR", 290:"WOOD_HOE", 291:"STONE_HOE",
        292:"IRON_HOE", 293:"DIAMOND_HOE", 294:"GOLD_HOE", 295:"SEEDS", 296:"WHEAT",
        298:"LEATHER_HELMET", 299:"LEATHER_CHESTPLATE", 300:"LEATHER_LEGGINGS", 301:"LEATHER_BOOTS",
        302:"CHAINMAIL_HELMET", 303:"CHAINMAIL_CHESTPLATE", 304:"CHAINMAIL_LEGGINGS", 305:"CHAINMAIL_BOOTS",
        306:"IRON_HELMET", 307:"IRON_CHESTPLATE", 308:"IRON_LEGGINGS", 309:"IRON_BOOTS",
        310:"DIAMOND_HELMET", 311:"DIAMOND_CHESTPLATE", 312:"DIAMOND_LEGGINGS", 313:"DIAMOND_BOOTS",
        314:"GOLD_HELMET", 315:"GOLD_CHESTPLATE", 316:"GOLD_LEGGINGS", 317:"GOLD_BOOTS",
        318:"FLINT", 322:"GOLDEN_APPLE", 325:"BUCKET", 326:"WATER_BUCKET", 327:"LAVA_BUCKET",
        331:"REDSTONE", 332:"SNOW_BALL", 334:"LEATHER", 336:"CLAY_BRICK", 337:"CLAY_BALL",
        338:"SUGAR_CANE", 339:"PAPER", 340:"BOOK", 341:"SLIME_BALL", 345:"COMPASS",
        346:"FISHING_ROD", 347:"WATCH", 348:"GLOWSTONE_DUST", 349:"RAW_FISH", 351:"INK_SACK",
        352:"BONE", 353:"SUGAR", 357:"COOKIE", 359:"SHEARS", 360:"MELON", 367:"ROTTEN_FLESH",
        368:"ENDER_PEARL", 369:"BLAZE_ROD", 370:"GHAST_TEAR", 371:"GOLD_NUGGET", 372:"NETHER_STALK",
        373:"POTION", 374:"GLASS_BOTTLE", 375:"SPIDER_EYE", 376:"FERMENTED_SPIDER_EYE",
        377:"BLAZE_POWDER", 378:"MAGMA_CREAM", 381:"EYE_OF_ENDER", 382:"SPECKLED_MELON",
        384:"EXP_BOTTLE", 385:"FIREBALL", 388:"EMERALD", 391:"CARROT_ITEM", 392:"POTATO_ITEM",
        396:"GOLDEN_CARROT", 397:"SKULL_ITEM", 399:"NETHER_STAR", 403:"ENCHANTED_BOOK",
        406:"QUARTZ", 409:"PRISMARINE_SHARD", 410:"PRISMARINE_CRYSTALS", 414:"RABBIT_FOOT",
        417:"IRON_BARDING", 418:"GOLD_BARDING", 419:"DIAMOND_BARDING", 420:"LEASH", 421:"NAME_TAG"
      };

      const BLOCK_MATS = new Set([
        "stone","cobblestone","oak_planks","oak_log","spruce_log","birch_log","jungle_log","acacia_log","dark_oak_log",
        "sand","gravel","gold_ore","iron_ore","coal_ore","lapis_ore","diamond_ore","redstone_ore","emerald_ore",
        "sponge","glass","lapis_block","gold_block","iron_block","diamond_block","emerald_block","redstone_block",
        "coal_block","quartz_block","hay_block","obsidian","ice","packed_ice","snow_block","cactus","carved_pumpkin",
        "jack_o_lantern","netherrack","soul_sand","glowstone","melon","end_stone","prismarine","sea_lantern",
        "white_wool","white_stained_glass","white_terracotta","terracotta","dirt","grass_block","mycelium",
        "stone_bricks","bookshelf","tnt","chest","ender_chest","anvil","enchanting_table","crafting_table","furnace","beacon"
      ]);

      function extractSkinHashFromValue(b64Val) {
        if (!b64Val || typeof b64Val !== "string") return "";
        try {
          const decoded = atob(b64Val.trim());
          const m = decoded.match(/textures\.minecraft\.net\/texture\/([a-f0-9]+)/i);
          return m ? m[1] : "";
        } catch (_) {
          return "";
        }
      }

      function normalizeItemKey(str) {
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

      function stripReforgeFromName(rawName) {
        const clean = String(rawName || "")
          .replace(/§[0-9a-fk-or]/gi, "")
          .replace(/[✪✦⚚◆◇✿❁✎✧⬟⚶❤❈❂⚔⸕☘✎♣★☆]/g, " ")
          .replace(/^\[lvl\s*\d+\]\s*/i, "")
          .trim();
        const words = clean.split(/\s+/).filter(Boolean);
        if (words.length >= 2 && FURFSKY_REFORGES.has(words[0].toLowerCase())) {
          return words.slice(1).join(" ");
        }
        return clean;
      }

      function buildFurfSkyLookup(baseUrl, pngPaths) {
        const byExact = new Map();
        const byVariant = new Map();
        const byCompact = new Map();

        function scorePath(p) {
          const low = p.toLowerCase();
          let s = 0;
          if (low.includes("/textures/item/") || low.includes("/textures/items/")) s += 60;
          else if (low.includes("/item/") || low.includes("/items/")) s += 45;
          if (low.includes("/cit/")) s += 35;
          if (low.startsWith("catharsis/")) s += 20;
          if (low.includes("/textures/gui/") || low.includes("/gui/") || low.includes("/font/") || low.includes("/colormap/")) s -= 200;
          if (low.includes("/entity/") || low.includes("/models/armor/") || low.includes("/equipment/") || low.includes("/environment/")) s -= 150;
          if (low.includes("/textures/block/") || low.includes("/blocks/")) s -= 90;
          if (low.includes("layer_1") || low.includes("layer_2")) s -= 160;
          if (low.includes("_pulling_") || low.includes("_cast") || low.includes("_overlay") || low.includes("_emissive") || /_e\.png$/.test(low)) s -= 80;
          if (low.includes("_legacy") || low.includes("/legacy/")) s -= 15;
          if (low.includes("_icon")) s += 12;
          return s;
        }

        function setBest(map, key, relPath, score) {
          if (!key || key.length < 2) return;
          const prev = map.get(key);
          if (!prev || score > prev.s) map.set(key, { p: relPath, s: score });
        }

        const genericParents = new Set([
          "items", "item", "cit", "textures", "assets", "minecraft", "furfsky", "catharsis",
          "weapons", "armor", "tools", "accessories", "misc", "materials", "pets", "skulls",
          "blocks", "block", "ui", "custom", "skyblock"
        ]);

        for (const relPath of pngPaths) {
          if (!relPath || !relPath.toLowerCase().endsWith(".png")) continue;
          const score = scorePath(relPath);
          if (score < -70) continue;

          const parts = relPath.split("/");
          const file = parts[parts.length - 1].slice(0, -4).toLowerCase();
          const parent = parts.length >= 2 ? parts[parts.length - 2].toLowerCase() : "";

          setBest(byExact, file, relPath, score + 20);
          const cmp = file.replace(/[^a-z0-9]/g, "");
          if (cmp.length >= 3) setBest(byCompact, cmp, relPath, score + 10);

          // Index variant-stripped base IDs (e.g. hyperion_icon -> hyperion, foo_0 -> foo) at lower priority
          const baseStripped = file.replace(/(?:_icon|_anim|_animated|_alt|_full|_default|_[0-9]+)$/i, "");
          if (baseStripped && baseStripped !== file && baseStripped.length >= 3) {
            setBest(byVariant, baseStripped, relPath, score + 5);
          }

          if (parent && !genericParents.has(parent) && !file.startsWith(parent)) {
            const combo = `${parent}_${file}`;
            setBest(byVariant, combo, relPath, score + 6);
            const comboCmp = combo.replace(/[^a-z0-9]/g, "");
            if (comboCmp.length >= 4) setBest(byCompact, comboCmp, relPath, score + 4);
          }
        }
        return { baseUrl, byExact, byVariant, byCompact };
      }

      async function ensureFurfSkyIndex() {
        if (furfSkyIndex) return furfSkyIndex;
        if (furfSkyPromise) return furfSkyPromise;

        furfSkyPromise = (async () => {
          try {
            localStorage.removeItem("sb_furfsky_idx_v1");
            const cached = JSON.parse(localStorage.getItem(FURFSKY_CACHE_KEY) || "null");
            if (cached && cached.baseUrl && Array.isArray(cached.paths) && cached.paths.length > 100 && (Date.now() - cached.ts) < FURFSKY_CACHE_TTL) {
              furfSkyIndex = buildFurfSkyLookup(cached.baseUrl, cached.paths);
              return furfSkyIndex;
            }
          } catch (_) {}

          const sources = [
            {
              // Non-submodule FurfSky Reborn 2.0 repo via jsDelivr flat index (main branch, no GitHub 60/hr limit)
              kind: "jsdelivr_flat",
              url: "https://data.jsdelivr.com/v1/packages/gh/furfsky/reborn@main/flat",
              prefix: "/",
              filterPath: (p) => /\.png$/i.test(p),
              baseUrl: "https://cdn.jsdelivr.net/gh/furfsky/reborn@main/"
            },
            {
              // Non-submodule FurfSky Reborn 2.0 repo via jsDelivr flat index (master branch fallback)
              kind: "jsdelivr_flat",
              url: "https://data.jsdelivr.com/v1/packages/gh/furfsky/reborn@master/flat",
              prefix: "/",
              filterPath: (p) => /\.png$/i.test(p),
              baseUrl: "https://cdn.jsdelivr.net/gh/furfsky/reborn@master/"
            },
            {
              // Direct GitHub recursive tree on furfsky/reborn default branch (HEAD)
              kind: "gh_tree",
              url: "https://api.github.com/repos/furfsky/reborn/git/trees/HEAD?recursive=1",
              filterPath: (p) => /\.png$/i.test(p),
              baseUrl: "https://raw.githubusercontent.com/furfsky/reborn/HEAD/"
            },
            {
              // Legacy CIT fallback via jsDelivr flat index
              kind: "jsdelivr_flat",
              url: "https://data.jsdelivr.com/v1/packages/gh/SkyCryptWebsite/SkyCrypt@master/flat",
              prefix: "/public/resourcepacks/FurfSky_Reborn/",
              filterPath: (p) => /\.png$/i.test(p),
              baseUrl: "https://cdn.jsdelivr.net/gh/SkyCryptWebsite/SkyCrypt@master/public/resourcepacks/FurfSky_Reborn/"
            },
            {
              // Legacy CIT fallback via GitHub tree
              kind: "gh_tree",
              url: "https://api.github.com/repos/SkyCryptWebsite/SkyCrypt/git/trees/master:public/resourcepacks/FurfSky_Reborn?recursive=1",
              filterPath: (p) => /\.png$/i.test(p),
              baseUrl: "https://cdn.jsdelivr.net/gh/SkyCryptWebsite/SkyCrypt@master/public/resourcepacks/FurfSky_Reborn/"
            }
          ];

          for (const src of sources) {
            try {
              const r = await fetch(src.url);
              if (!r.ok) continue;
              const data = await r.json();
              let paths = [];
              if (src.kind === "gh_tree" && Array.isArray(data?.tree)) {
                paths = data.tree
                  .filter((n) => n.type === "blob" && src.filterPath(n.path))
                  .map((n) => n.path);
              } else if (src.kind === "jsdelivr_flat" && Array.isArray(data?.files)) {
                paths = data.files
                  .map((f) => f.name || "")
                  .filter((n) => n.startsWith(src.prefix))
                  .map((n) => n.slice(src.prefix.length))
                  .filter((p) => src.filterPath(p));
              }
              if (paths.length > 100) {
                furfSkyIndex = buildFurfSkyLookup(src.baseUrl, paths);
                try {
                  localStorage.setItem(FURFSKY_CACHE_KEY, JSON.stringify({ ts: Date.now(), baseUrl: src.baseUrl, paths }));
                } catch (_) {}
                if (ahLoaded) renderAh();
                if (bzLoaded) renderBazaar();
                return furfSkyIndex;
              }
            } catch (_) {}
          }
          furfSkyPromise = null;
          return null;
        })();

        return furfSkyPromise;
      }

      async function ensureItemCatalog() {
        if (itemNamesMap) return itemNamesMap;
        if (itemCatalogPromise) return itemCatalogPromise;
        itemCatalogPromise = (async () => {
          try {
            const shared = SB && typeof SB.ensureSharedItemCatalog === "function"
              ? await SB.ensureSharedItemCatalog()
              : null;
            if (shared && shared.byId) {
              itemNamesMap = shared.byId;
              itemNameLookup = shared.byNormName || {};
            }
          } catch (_) {}
          itemCatalogPromise = null;
          return itemNamesMap;
        })();
        return itemCatalogPromise;
      }

      function lookupFurfSkyUrl(itemId, displayName, extra) {
        if (!furfSkyIndex) return "";
        const primary = [];
        const secondary = [];

        const pushKey = (arr, k) => {
          if (!k) return;
          const clean = String(k).toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
          if (clean && !primary.includes(clean) && !secondary.includes(clean)) arr.push(clean);
        };

        // 1. Highest priority: explicit item/pet skin ID from NBT
        const skinId = String(extra?.skinId || "").toLowerCase();
        if (skinId) {
          pushKey(primary, skinId);
          pushKey(primary, skinId.replace(/^pet_skin_/, ""));
        }

        // 2. Pet type from NBT petInfo (since AH pets all share ExtraAttributes.id === "PET")
        const petType = String(extra?.petType || "").toLowerCase();
        if (petType) {
          pushKey(primary, `pet_${petType}`);
          pushKey(primary, `${petType}_pet`);
          pushKey(secondary, petType);
        }

        // 3. Exact SkyBlock ExtraAttributes.id / Bazaar product_id
        const idLow = String(itemId || "").toLowerCase();
        if (idLow && idLow !== "pet") {
          pushKey(primary, idLow);

          if (idLow.includes(":")) {
            pushKey(primary, idLow.replace(/:/g, "_"));
            pushKey(secondary, idLow.split(":")[0]);
          }
          if (idLow.startsWith("enchantment_")) {
            const isUlt = idLow.startsWith("enchantment_ultimate_");
            const eCore = idLow.replace(/^enchantment_(ultimate_)?/, "").replace(/_\d+$/, "");
            pushKey(primary, idLow.replace(/_\d+$/, ""));
            if (isUlt) pushKey(primary, `ultimate_${eCore}`);
            pushKey(primary, `enchanted_book_${eCore}`);
            pushKey(primary, `book_${eCore}`);
            pushKey(secondary, eCore);
          } else if (idLow.startsWith("essence_")) {
            const es = idLow.slice(8);
            pushKey(primary, `essence_${es}`);
            pushKey(primary, `${es}_essence`);
          } else if (idLow.startsWith("shard_")) {
            const sh = idLow.slice(6);
            pushKey(primary, `attribute_shard_${sh}`);
            pushKey(primary, `${sh}_shard`);
            pushKey(secondary, "attribute_shard");
          } else if (idLow.startsWith("starred_")) {
            pushKey(primary, idLow.slice(8));
          } else if (idLow.endsWith("_gem")) {
            const parts = idLow.slice(0, -4).split("_");
            if (parts.length >= 2) {
              const tier = parts[0];
              const gem = parts.slice(1).join("_");
              pushKey(primary, `${tier}_${gem}_gemstone`);
              pushKey(primary, `${gem}_${tier}_gemstone`);
              pushKey(primary, `${tier}_${gem}`);
              pushKey(secondary, `${gem}_gemstone`);
            }
          } else if (idLow.startsWith("enchanted_")) {
            // Keep exact enchanted_<item> in primary; only fall back to base item in secondary
            pushKey(secondary, idLow.slice(10));
          }
        }

        // 4. Display-name matching (reforge stripped + possessive preserved)
        if (displayName) {
          const stripped = stripReforgeFromName(displayName);
          const cleanDisp = String(displayName).replace(/§[0-9a-fk-or]/gi, "").trim();
          const isPetName = /^\[lvl\s*\d+\]/i.test(cleanDisp);
          if (isPetName) {
            const petKey = normalizeItemKey(stripped);
            pushKey(primary, `pet_${petKey}`);
            pushKey(primary, `${petKey}_pet`);
            pushKey(secondary, petKey);
          } else {
            const rawPoss = String(stripped).replace(/['’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
            pushKey(primary, normalizeItemKey(stripped));
            pushKey(primary, rawPoss);
            pushKey(secondary, normalizeItemKey(displayName));
          }
        }

        const toUrl = (hit) => furfSkyIndex.baseUrl + hit.p.split("/").map(encodeURIComponent).join("/");

        // Tiered resolution: exact primary -> variant primary -> compact primary -> exact/variant secondary
        for (const k of primary) {
          const hit = furfSkyIndex.byExact.get(k);
          if (hit) return toUrl(hit);
        }
        for (const k of primary) {
          const hit = furfSkyIndex.byVariant.get(k);
          if (hit) return toUrl(hit);
        }
        for (const k of primary) {
          const hit = furfSkyIndex.byCompact.get(k.replace(/[^a-z0-9]/g, ""));
          if (hit) return toUrl(hit);
        }
        for (const k of secondary) {
          const hit = furfSkyIndex.byExact.get(k) || furfSkyIndex.byVariant.get(k);
          if (hit) return toUrl(hit);
        }
        return "";
      }

      function resolveVanillaUrls(material, durability, itemId) {
        const urls = [];
        let mat = String(material || "").toUpperCase();
        const idUp = String(itemId || "").toUpperCase();
        if (!mat && idUp.startsWith("ENCHANTMENT_")) mat = "ENCHANTED_BOOK";
        if (!mat) return urls;
        if (mat === "SKULL_ITEM") return urls;

        const keyWithDur = `${mat}:${Number(durability || 0)}`;
        let tex = LEGACY_MATERIAL_MAP[keyWithDur] !== undefined
          ? LEGACY_MATERIAL_MAP[keyWithDur]
          : (LEGACY_MATERIAL_MAP[mat] !== undefined ? LEGACY_MATERIAL_MAP[mat] : mat.toLowerCase());
        if (!tex) return urls;

        const isBlock = BLOCK_MATS.has(tex);
        const primaryFolder = isBlock ? "blocks" : "items";
        const secondaryFolder = isBlock ? "items" : "blocks";
        urls.push(`https://cdn.jsdelivr.net/gh/PrismarineJS/minecraft-assets@master/data/1.19.1/${primaryFolder}/${tex}.png`);
        urls.push(`https://cdn.jsdelivr.net/gh/PrismarineJS/minecraft-assets@master/data/1.19.1/${secondaryFolder}/${tex}.png`);
        return urls;
      }

      function buildIconUrls(opts) {
        const urls = [];
        const pushUnique = (u) => { if (u && !urls.includes(u)) urls.push(u); };

        // 1. FurfSky Reborn custom sprite (by exact skin/pet/SkyBlock ID)
        pushUnique(lookupFurfSkyUrl(opts.id, opts.name, { skinId: opts.skinId, petType: opts.petType }));

        // 2. Custom Player Head (SkyBlock heads: pets, talismans, helmets, gemstones, etc.)
        if (opts.skinHash) {
          pushUnique(`https://mc-heads.net/head/${opts.skinHash}/64`);
        }

        // 3. Vanilla Minecraft item/block texture (last-resort fallback)
        const vUrls = resolveVanillaUrls(opts.material, opts.durability, opts.id);
        for (const u of vUrls) pushUnique(u);

        return urls;
      }

      function getMktFallbackSvg(cat) {
        const c = String(cat || "").toLowerCase();
        if (c === "weapon") return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/></svg>`;
        if (c === "armor") return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`;
        if (c === "accessories") return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`;
      }

      window.__mktImgLoad = function(img) {
        img.style.imageRendering = "pixelated";
        if (img.naturalHeight > img.naturalWidth * 1.15) {
          img.style.objectFit = "cover";
          img.style.objectPosition = "50% 0%";
        } else {
          img.style.objectFit = "contain";
          img.style.objectPosition = "50% 50%";
        }
      };

      window.__mktImgErr = function(img) {
        const list = (img.dataset.fallbacks || "").split("|").filter(Boolean);
        const idx = Number(img.dataset.fbIdx || "0");
        if (idx < list.length) {
          img.dataset.fbIdx = String(idx + 1);
          img.src = list[idx];
        } else {
          img.style.display = "none";
          const fb = img.nextElementSibling;
          if (fb) fb.style.display = "flex";
        }
      };

      function renderMktIconHtml(urls, opts) {
        const enchanted = Boolean(opts?.enchanted);
        const cat = opts?.category || "";
        const dataAttr = opts?.ahUid ? ` data-ah-icon="${esc(opts.ahUid)}"` : "";
        const svg = getMktFallbackSvg(cat);
        if (!urls || !urls.length) {
          return `<div class="mkt-icon-slot has-tier${enchanted ? " is-enchanted" : ""}"${dataAttr}><span class="mkt-icon-fallback">${svg}</span></div>`;
        }
        const first = urls[0];
        const rest = urls.slice(1).join("|");
        return `<div class="mkt-icon-slot has-tier${enchanted ? " is-enchanted" : ""}"${dataAttr}><img class="mkt-icon-img" src="${esc(first)}" data-fallbacks="${esc(rest)}" data-fb-idx="0" loading="lazy" decoding="async" alt="" onload="window.__mktImgLoad(this)" onerror="window.__mktImgErr(this)" /><span class="mkt-icon-fallback" style="display:none;">${svg}</span></div>`;
      }

      function getAhInitialIconOpts(it) {
        const meta = it._iconMeta;
        if (meta) {
          const catEntry = meta.id && itemNamesMap ? itemNamesMap[meta.id] : null;
          return {
            id: meta.id || catEntry?.id || "",
            name: it.n,
            skinId: meta.skinId || "",
            petType: meta.petType || "",
            material: meta.material || catEntry?.material || "",
            durability: meta.durability ?? catEntry?.durability ?? 0,
            skinHash: meta.skinHash || catEntry?.skinHash || "",
            enchanted: meta.enchanted || Boolean(it.e && it.e.length) || Boolean(catEntry?.glowing),
            category: it.c
          };
        }
        const strippedKey = normalizeItemKey(stripReforgeFromName(it.n));
        const rawKey = normalizeItemKey(it.n);
        const catEntry = itemNameLookup ? (itemNameLookup[strippedKey] || itemNameLookup[rawKey]) : null;
        return {
          id: catEntry?.id || "",
          name: it.n,
          skinId: "",
          petType: "",
          material: catEntry?.material || "",
          durability: catEntry?.durability || 0,
          skinHash: catEntry?.skinHash || "",
          enchanted: Boolean(it.e && it.e.length) || Boolean(catEntry?.glowing),
          category: it.c
        };
      }

      async function hydrateAhIcons(shownItems) {
        const pending = shownItems.filter((it) => !it._iconMeta && it.ib);
        if (!pending.length) return;
        await Promise.all(pending.map(async (it) => {
          try {
            const nbtFn = typeof window.decodeNbtBase64 === "function" ? window.decodeNbtBase64 : decodeNbtBase64;
            const decoded = await nbtFn(it.ib);
            const item = decoded[0];
            if (!item) { it._iconMeta = { id: "" }; it.ib = ""; return; }
            const ea = item.tag?.ExtraAttributes || {};
            const id = String(ea.id || "");
            let skinId = String(ea.skin || "");
            let petType = "";
            if (typeof ea.petInfo === "string" && ea.petInfo.trim().startsWith("{")) {
              try {
                const pi = JSON.parse(ea.petInfo);
                if (pi?.type) petType = String(pi.type);
                if (pi?.skin && !skinId) skinId = `PET_SKIN_${pi.skin}`;
              } catch (_) {}
            }
            const numId = Number(item.id || 0);
            const mat = LEGACY_NUM_TO_MAT[numId] || "";
            const durability = Number(item.Damage || 0);
            const textures = item.tag?.SkullOwner?.Properties?.textures;
            const rawSkin = Array.isArray(textures) && textures[0]?.Value ? textures[0].Value : "";
            const skinHash = extractSkinHashFromValue(rawSkin);
            const enchanted = Boolean(Array.isArray(item.tag?.ench) && item.tag.ench.length > 0) || Boolean(it.e && it.e.length);
            if (Number(ea.rarity_upgrades || 0) > 0) it.rc = true;
            if (skinId) it.sk = true;
            if (ea.dye_item) it.dy = true;
            it._iconMeta = { id, skinId, petType, material: mat, durability, skinHash, enchanted };
            it.ib = "";

            const slot = document.querySelector(`[data-ah-icon="${CSS.escape(it.u)}"]`);
            if (!slot) return;
            const opts = getAhInitialIconOpts(it);
            const urls = buildIconUrls(opts);
            slot.classList.toggle("is-enchanted", Boolean(opts.enchanted));
            if (urls.length) {
              const existingImg = slot.querySelector("img");
              if (!existingImg || existingImg.getAttribute("src") !== urls[0] || existingImg.style.display === "none") {
                const rest = urls.slice(1).join("|");
                const svg = getMktFallbackSvg(it.c);
                slot.innerHTML = `<img class="mkt-icon-img" src="${esc(urls[0])}" data-fallbacks="${esc(rest)}" data-fb-idx="0" loading="lazy" decoding="async" alt="" onload="window.__mktImgLoad(this)" onerror="window.__mktImgErr(this)" /><span class="mkt-icon-fallback" style="display:none;">${svg}</span>`;
              }
            }
          } catch (_) {
            it._iconMeta = { id: "" };
            it.ib = "";
          }
        }));
      }

      // ============================
      // AUCTION HOUSE MODULE
      // ============================
      async function fetchAhPage(page) {
        try {
          const r = await fetch(`/api/auctions?page=${page}`);
          if (r.ok) return await r.json();
        } catch (_) {}
        const direct = await fetch(`https://api.hypixel.net/v2/skyblock/auctions?page=${page}`);
        if (!direct.ok) throw new Error(`Auctions page ${page} failed (${direct.status})`);
        return await direct.json();
      }

      const expandedAhEnch = new Set();

      function isWeaponListing(cat, lore) {
        if (cat === "weapon") return true;
        if (!lore || typeof lore !== "string") return false;
        const lines = lore.split(/\r?\n/);
        for (let i = lines.length - 1; i >= Math.max(0, lines.length - 3); i--) {
          const plain = lines[i].replace(/§[0-9a-fk-or]/gi, "").trim();
          if (!plain) continue;
          return /\b(SWORD|BOW|SHORTBOW|LONGBOW|LONGSWORD|WAND|FISHING WEAPON|WEAPON|GAUNTLET|CLAYMORE)\b/.test(plain);
        }
        return false;
      }

      function extractWeaponEnchants(lore) {
        if (!lore || typeof lore !== "string") return [];
        const enchants = [];
        const seen = new Set();
        const lines = lore.split(/\r?\n/);
        const tokenRe = /^([A-Za-z][A-Za-z' -]{1,30})\s+(X|IX|VIII|VII|VI|V|IV|III|II|I|10|[1-9])$/;
        const skipPrefixes = /^(Ability|Item Ability|Bonus|Full Set|Piece Bonus|Tiered Bonus|Passive|Scroll|Requires|Gear Score|Damage|Strength|Crit|Dungeon|Kills|Obtained|This item)/i;

        for (const rawLine of lines) {
          if (!/§(?:9|6|d)/i.test(rawLine) || /§k/i.test(rawLine)) continue;
          const plainLine = rawLine.replace(/§[0-9a-fk-or]/gi, "").trim();
          if (!plainLine || /[:+%]/.test(plainLine) || skipPrefixes.test(plainLine)) continue;

          const parts = rawLine.split(/,\s*/);
          let curColor = "";
          let curBold = false;
          let curItalic = false;

          for (const part of parts) {
            const trimmed = part.trim();
            if (!trimmed) continue;

            const leadMatch = trimmed.match(/^((?:§[0-9a-fk-or])+)/i);
            if (leadMatch) {
              const codes = leadMatch[1].match(/§[0-9a-fk-or]/gi) || [];
              for (const code of codes) {
                const c = code[1].toLowerCase();
                if (/[0-9a-f]/.test(c)) { curColor = c; curBold = false; curItalic = false; }
                else if (c === "l") curBold = true;
                else if (c === "o") curItalic = true;
                else if (c === "r") { curColor = ""; curBold = false; curItalic = false; }
              }
            }

            const tokenColor = curColor;
            const tokenBold = curBold;
            const tokenItalic = curItalic;

            const rest = leadMatch ? trimmed.slice(leadMatch[0].length) : trimmed;
            const restCodes = rest.match(/§[0-9a-fk-or]/gi) || [];
            for (const code of restCodes) {
              const c = code[1].toLowerCase();
              if (/[0-9a-f]/.test(c)) { curColor = c; curBold = false; curItalic = false; }
              else if (c === "l") curBold = true;
              else if (c === "o") curItalic = true;
              else if (c === "r") { curColor = ""; curBold = false; curItalic = false; }
            }

            if (tokenItalic) continue;
            const isUlt = tokenColor === "d" && tokenBold;
            const isMax = tokenColor === "6";
            const isNormal = tokenColor === "9";
            if (!isUlt && !isMax && !isNormal) continue;

            const plainToken = trimmed.replace(/§[0-9a-fk-or]/gi, "").trim();
            const m = plainToken.match(tokenRe);
            if (!m) continue;
            const eName = m[1].trim();
            if (/^[A-Z0-9\s'-]+$/.test(eName)) continue;

            const label = `${eName} ${m[2]}`;
            if (seen.has(label)) continue;
            seen.add(label);
            enchants.push({ name: label, ult: isUlt, max: isMax });
          }
        }
        return enchants;
      }


      // ---- Tier 4 (v2.4): Stars, Attributes, LBIN Key & Minecraft Lore Tooltip ----
      const ROMAN_VAL = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };
      const KNOWN_ATTRIBUTES = [
        "Arachno Resistance", "Blazing Resistance", "Undead Resistance", "Ender Resistance",
        "Blazing Fortune", "Fishing Experience", "Fishing Speed", "Double Hook",
        "Mana Regeneration", "Life Regeneration", "Life Recovery", "Magic Find",
        "Mana Pool", "Attack Speed", "Midas Touch", "Trophy Hunter",
        "Veteran", "Vitality", "Breeze", "Dominance", "Lifeline", "Speed",
        "Experience", "Fortitude", "Hunter", "Ignition", "Infection",
        "Arachno", "Blazing", "Combo", "Deadeye", "Elite", "Ender", "Undead", "Warrior"
      ];
      const ATTR_LINE_RE = new RegExp(
        "^(" + KNOWN_ATTRIBUTES.map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\s+(X|IX|VIII|VII|VI|V|IV|III|II|I)$",
        "i"
      );

      function parseAhStars(name) {
        const s = String(name || "");
        const regular = (s.match(/✪/g) || []).length;
        const masterMap = { "➊": 1, "➋": 2, "➌": 3, "➍": 4, "➎": 5 };
        let master = 0;
        for (const ch of s) {
          if (masterMap[ch] && masterMap[ch] > master) master = masterMap[ch];
        }
        if (master > 0) return Math.min(10, (regular >= 5 ? regular : 5) + master);
        return Math.min(5, regular);
      }

      function parseAhAttributes(lore) {
        if (!lore) return null;
        const clean = String(lore).replace(/§[0-9a-fk-or]/gi, "");
        const found = [];
        for (const rawLine of clean.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line || line.length > 34) continue;
          const m = line.match(ATTR_LINE_RE);
          if (m) {
            const canon = KNOWN_ATTRIBUTES.find((k) => k.toLowerCase() === m[1].toLowerCase()) || m[1];
            const lvl = ROMAN_VAL[m[2].toUpperCase()] || 1;
            if (!found.some((x) => x.name === canon)) {
              found.push({ name: canon, level: lvl, roman: m[2].toUpperCase() });
            }
          }
        }
        return found.length ? found : null;
      }

      function getAhLbinKey(it) {
        const clean = normalizeAhWatchName(it.n)
          .replace(/\s+/g, " ")
          .trim()
          .toLowerCase();
        return clean + "|" + (it.t || "COMMON");
      }

      const MC_COLOR_MAP = {
        "0": "#1f2937", "1": "#3b82f6", "2": "#16a34a", "3": "#06b6d4",
        "4": "#dc2626", "5": "#a855f7", "6": "#ffaa00", "7": "#aaaaaa",
        "8": "#6b7280", "9": "#60a5fa", "a": "#4ade80", "b": "#38bdf8",
        "c": "#f87171", "d": "#f472b6", "e": "#fde047", "f": "#f8fafc"
      };

      function renderMcFormattedLine(line) {
        const str = String(line || "");
        let color = "#aaaaaa";
        let bold = false, italic = false, under = false, strike = false, obf = false;
        let buf = "";
        let out = "";

        const flush = () => {
          if (!buf) return;
          const styles = [`color:${color}`];
          if (bold) styles.push("font-weight:700");
          if (italic) styles.push("font-style:italic");
          const decos = [];
          if (under) decos.push("underline");
          if (strike) decos.push("line-through");
          if (decos.length) styles.push(`text-decoration:${decos.join(" ")}`);
          const cls = obf ? ' class="mc-obf"' : "";
          out += `<span${cls} style="${styles.join(";")}">${esc(buf)}</span>`;
          buf = "";
        };

        for (let i = 0; i < str.length; i++) {
          if (str[i] === "§" && i + 1 < str.length) {
            const code = str[i + 1].toLowerCase();
            if (MC_COLOR_MAP[code] || "klmnor".includes(code)) {
              flush();
              if (MC_COLOR_MAP[code]) {
                color = MC_COLOR_MAP[code];
                bold = italic = under = strike = obf = false;
              } else if (code === "l") bold = true;
              else if (code === "o") italic = true;
              else if (code === "n") under = true;
              else if (code === "m") strike = true;
              else if (code === "k") obf = true;
              else if (code === "r") { color = "#aaaaaa"; bold = italic = under = strike = obf = false; }
              i++;
              continue;
            }
          }
          buf += str[i];
        }
        flush();
        return out || "&nbsp;";
      }

      const loreTooltipEl = document.getElementById("mcLoreTooltip");
      let loreTooltipPinned = false;

      function positionLoreTooltip(clientX, clientY) {
        if (!loreTooltipEl || !loreTooltipEl.classList.contains("visible")) return;
        const pad = 12;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rect = loreTooltipEl.getBoundingClientRect();
        let left = clientX + 16;
        let top = clientY + 12;
        if (left + rect.width + pad > vw) left = Math.max(pad, clientX - rect.width - 14);
        if (top + rect.height + pad > vh) top = Math.max(pad, vh - rect.height - pad);
        loreTooltipEl.style.left = left + "px";
        loreTooltipEl.style.top = top + "px";
      }

      function showLoreTooltip(it, clientX, clientY, pin = false) {
        if (!loreTooltipEl || !it) return;
        const col = TIER_COLORS[it.t] || "#eef2f9";
        const lines = String(it.lore || "").split(/\r?\n/);
        const closeBtnHtml = pin ? `<button type="button" id="closePinnedLoreBtn" class="btn-xs" style="padding:1px 5px; font-size:0.65rem;">✕</button>` : "";
        loreTooltipEl.innerHTML = `
          <div class="mc-lore-title" style="color:${col};">
            <span>${esc(it.n)}</span>
            ${closeBtnHtml}
          </div>
          ${lines.map((ln) => `<div class="mc-lore-line">${renderMcFormattedLine(ln)}</div>`).join("")}
        `;
        loreTooltipPinned = Boolean(pin);
        loreTooltipEl.classList.add("visible");
        loreTooltipEl.classList.toggle("pinned", loreTooltipPinned);
        loreTooltipEl.setAttribute("aria-hidden", "false");
        if (pin) {
          const cb = document.getElementById("closePinnedLoreBtn");
          if (cb) cb.addEventListener("click", hideLoreTooltip);
        }
        positionLoreTooltip(clientX, clientY);
      }

      function hideLoreTooltip() {
        if (!loreTooltipEl) return;
        loreTooltipPinned = false;
        loreTooltipEl.classList.remove("visible", "pinned");
        loreTooltipEl.setAttribute("aria-hidden", "true");
      }

      document.addEventListener("click", (e) => {
        if (loreTooltipPinned && loreTooltipEl && !loreTooltipEl.contains(e.target) && !e.target.closest("[data-ah-lore-btn]")) {
          hideLoreTooltip();
        }
      });

      function parseAhMetaV27(name, lore) {
        const rawName = String(name || "");
        const rawLore = String(lore || "");
        const plainLore = rawLore.replace(/§[0-9a-fk-or]/gi, "");
        const rc = /§k[^\s§]/i.test(rawLore);
        const petM = rawName.match(/^\[Lvl\s+(\d+)\]/i);
        const pl = petM ? Number(petM[1]) : 0;
        let pc = -1;
        let pi = "";
        if (pl > 0) {
          const candyM = plainLore.match(/\((\d+)\/10\)\s*Pet Candy Used/i);
          pc = candyM ? Number(candyM[1]) : 0;
          const heldM = plainLore.match(/Held Item:\s*([^\n\r]+)/i);
          if (heldM) pi = heldM[1].trim();
        }
        const sk = rawName.includes("✦") || /\bApplied Skin\b/i.test(plainLore) || /\bPet Skin\b/i.test(plainLore) || /Skin\s*$/i.test(rawName.trim());
        const dy = /(?:^|\n)\s*(?:✿\s*)?Dyed\b/i.test(plainLore) || /§[0-9a-f]✿\s*[A-Za-z ]+Dye/i.test(rawLore);
        return { rc, pl, pc, pi, sk, dy };
      }

      function stripAuction(a) {
        const isBin = Boolean(a.bin);
        const price = isBin
          ? Number(a.starting_bid || 0)
          : Math.max(Number(a.starting_bid || 0), Number(a.highest_bid_amount || 0));
        const cat = (a.category || "misc").toLowerCase();
        const isWeapon = isWeaponListing(cat, a.item_lore);
        const meta27 = parseAhMetaV27(a.item_name, a.item_lore);
        return {
          u: a.uuid,
          n: a.item_name || "Unknown Item",
          s: ((a.item_name || "") + " " + (a.extra || "") + (meta27.pi ? " " + meta27.pi : "")).toLowerCase(),
          t: a.tier || "COMMON",
          c: cat,
          b: isBin,
          p: price,
          bc: Array.isArray(a.bids) ? a.bids.length : 0,
          end: Number(a.end || 0),
          w: isWeapon,
          e: isWeapon ? extractWeaponEnchants(a.item_lore) : null,
          st: parseAhStars(a.item_name),
          at: parseAhAttributes(a.item_lore),
          rc: meta27.rc,
          pl: meta27.pl,
          pc: meta27.pc,
          pi: meta27.pi,
          sk: meta27.sk,
          dy: meta27.dy,
          lore: a.item_lore || "",
          ib: a.item_bytes || ""
        };
      }

      async function loadAuctionHouse() {
        if (ahLoading) return;
        ahLoading = true;
        const btn = document.getElementById("ahRefreshBtn");
        const pWrap = document.getElementById("ahProgressWrap");
        const pBar = document.getElementById("ahProgressBar");
        const pLbl = document.getElementById("ahProgressLabel");
        const pPct = document.getElementById("ahProgressPct");
        const errBox = document.getElementById("ahErrorBox");
        btn.disabled = true;
        errBox.style.display = "none";
        pWrap.style.display = "block";
        pBar.style.width = "0%";
        pLbl.textContent = "Fetching page 1...";
        pPct.textContent = "0%";
        if (!ahLoaded && window.SBWidget && window.SBWidget.renderSkeleton) {
          const ahResEl = document.getElementById("ahResults");
          if (ahResEl) ahResEl.innerHTML = window.SBWidget.renderSkeleton("ah", 6);
        }

        try {
          ensureFurfSkyIndex();
          ensureItemCatalog();
          const first = await fetchAhPage(0);
          if (!first.success) throw new Error(first.cause || "Hypixel Auctions API error");
          const totalPages = Number(first.totalPages || 1);
          const collected = (first.auctions || []).filter((a) => !a.claimed).map(stripAuction);
          let done = 1;
          const updateProg = () => {
            const pct = Math.round((done / totalPages) * 100);
            pBar.style.width = pct + "%";
            pLbl.textContent = `Scanning Auction House: ${done} / ${totalPages} pages...`;
            pPct.textContent = pct + "%";
          };
          updateProg();

          const batchSize = 4;
          for (let start = 1; start < totalPages; start += batchSize) {
            const batch = [];
            for (let p = start; p < Math.min(totalPages, start + batchSize); p++) batch.push(fetchAhPage(p));
            const results = await Promise.allSettled(batch);
            for (const res of results) {
              done++;
              if (res.status === "fulfilled" && Array.isArray(res.value?.auctions)) {
                for (const a of res.value.auctions) {
                  if (!a.claimed) collected.push(stripAuction(a));
                }
              }
            }
            updateProg();
          }

          ahItems = collected;
          ahLoaded = true;
          recordAhWatchlistHistory();
          evaluateWatchlistAlertsBackground();
          renderWatchChips();
          const ts = new Date(first.lastUpdated || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          document.getElementById("ahStatusText").textContent = `${ahItems.length.toLocaleString()} listings • ${ts}`;
          ahLimit = 50;
          renderAh();
        } catch (err) {
          errBox.style.display = "flex";
          errBox.textContent = err.message || "Failed to load Auction House.";
          if (!ahLoaded) {
            const ahResEl = document.getElementById("ahResults");
            if (ahResEl) ahResEl.innerHTML = "";
          }
        } finally {
          ahLoading = false;
          btn.disabled = false;
          pWrap.style.display = "none";
        }
      }

      function matchesSpecificEnchant(enchants, rawQuery) {
        const arabicToRoman = { "1": "i", "2": "ii", "3": "iii", "4": "iv", "5": "v", "6": "vi", "7": "vii", "8": "viii", "9": "ix", "10": "x" };
        const norm = rawQuery.trim().toLowerCase().replace(/\s+/g, " ");
        if (!norm) return true;

        const qParts = norm.match(/^(.*?)\s+(x|ix|viii|vii|vi|v|iv|iii|ii|i|10|[1-9])$/);
        const qBase = qParts ? qParts[1].trim() : norm;
        const qLvl = qParts ? (arabicToRoman[qParts[2]] || qParts[2]) : null;

        return enchants.some((en) => {
          const eNorm = String(en.name || "").trim().toLowerCase().replace(/\s+/g, " ");
          const eParts = eNorm.match(/^(.*?)\s+(x|ix|viii|vii|vi|v|iv|iii|ii|i|10|[1-9])$/);
          const eBase = eParts ? eParts[1].trim() : eNorm;
          const eLvl = eParts ? (arabicToRoman[eParts[2]] || eParts[2]) : null;

          if (qLvl) return eLvl === qLvl && (!qBase || eBase.includes(qBase));
          return eBase.includes(qBase) || eNorm.includes(norm);
        });
      }

      function renderAh() {
        const resEl = document.getElementById("ahResults");
        const sumEl = document.getElementById("ahSummary");
        const moreBtn = document.getElementById("ahShowMoreBtn");
        if (!ahLoaded) return;

        const q = document.getElementById("ahSearchInput").value.trim().toLowerCase();
        const type = document.getElementById("ahTypeFilter").value;
        const tier = document.getElementById("ahTierFilter").value;
        const cat = document.getElementById("ahCatFilter").value;
        const enchFilter = document.getElementById("ahEnchFilter").value;
        const specificEnchQ = document.getElementById("ahSpecificEnchInput").value.trim();
        const sort = document.getElementById("ahSortSelect").value;
        const minP = parseCoinInput(document.getElementById("ahMinPriceInput").value);
        const maxP = parseCoinInput(document.getElementById("ahMaxPriceInput").value);
        const minStars = Number(document.getElementById("ahStarFilter")?.value || 0);
        const attrFilter = document.getElementById("ahAttrFilter")?.value || "ALL";
        const attrTierMin = Number(document.getElementById("ahAttrTierMin")?.value || 1);
        const recombFilter = document.getElementById("ahRecombFilter")?.value || "ALL";
        const petLvlFilter = document.getElementById("ahPetLvlFilter")?.value || "ALL";
        const petMetaFilter = document.getElementById("ahPetMetaFilter")?.value || "ALL";
        const cosmeticFilter = document.getElementById("ahCosmeticFilter")?.value || "ALL";
        const clearBtn = document.getElementById("ahClearPriceBtn");
        if (clearBtn) {
          const anyExtra = minP != null || maxP != null || ahWatchOnly || ahLbinOnly || minStars > 0 || attrFilter !== "ALL"
            || recombFilter !== "ALL" || petLvlFilter !== "ALL" || petMetaFilter !== "ALL" || cosmeticFilter !== "ALL";
          clearBtn.style.display = anyExtra ? "inline-flex" : "none";
        }
        const watchAhLower = watchlists.ah.map((w) => w.toLowerCase());
        const now = Date.now();
        const terms = q ? q.split(/\s+/).filter(Boolean) : [];

        const lbinMap = new Map();
        for (const it of ahItems) {
          if (!it.b || (it.end && it.end < now)) continue;
          const k = getAhLbinKey(it);
          const prev = lbinMap.get(k);
          if (prev === undefined || it.p < prev) lbinMap.set(k, it.p);
        }

        const matchedAll = [];
        for (const it of ahItems) {
          if (it.end && it.end < now) continue;
          if (tier !== "ALL") {
            if (tier === "SPECIAL") {
              if (it.t !== "SPECIAL" && it.t !== "VERY_SPECIAL") continue;
            } else if (it.t !== tier) {
              continue;
            }
          }
          if (cat !== "ALL" && it.c !== cat) continue;
          if (enchFilter === "ENCH" && (!it.w || !it.e || !it.e.length)) continue;
          if (enchFilter === "CLEAN" && (!it.w || (it.e && it.e.length))) continue;
          if (enchFilter === "SPECIFIC") {
            if (!it.w || !it.e || !it.e.length) continue;
            if (specificEnchQ && !matchesSpecificEnchant(it.e, specificEnchQ)) continue;
          }
          if (minStars > 0 && (it.st || 0) < minStars) continue;
          if (attrFilter !== "ALL") {
            if (!it.at || !it.at.length) continue;
            if (attrFilter === "ANY_ATTR") {
              if (!it.at.some((a) => a.level >= attrTierMin)) continue;
            } else {
              if (!it.at.some((a) => a.name === attrFilter && a.level >= attrTierMin)) continue;
            }
          }
          if (recombFilter === "YES" && !it.rc) continue;
          if (recombFilter === "NO" && it.rc) continue;
          if (petLvlFilter === "PETS" && !(it.pl > 0)) continue;
          else if (petLvlFilter !== "ALL" && (it.pl || 0) < Number(petLvlFilter)) continue;
          if (petMetaFilter === "CLEAN" && !(it.pl > 0 && it.pc === 0)) continue;
          if (petMetaFilter === "CANDIED" && !(it.pl > 0 && it.pc > 0)) continue;
          if (petMetaFilter === "ITEM" && !(it.pl > 0 && it.pi)) continue;
          if (cosmeticFilter === "SKIN" && !it.sk) continue;
          if (cosmeticFilter === "DYE" && !it.dy) continue;
          if (cosmeticFilter === "ANY" && !(it.sk || it.dy)) continue;
          if (minP != null && it.p < minP) continue;
          if (maxP != null && it.p > maxP) continue;
          if (ahWatchOnly) {
            if (!watchAhLower.length) continue;
            const cleanLow = normalizeAhWatchName(it.n).toLowerCase();
            if (!watchAhLower.some((w) => cleanLow.includes(w))) continue;
          }
          if (terms.length && !terms.every((t) => it.s.includes(t))) continue;
          matchedAll.push(it);
        }

        const binPrices = matchedAll.filter((x) => x.b).map((x) => x.p).sort((a, b) => a - b);
        const aucPrices = matchedAll.filter((x) => !x.b).map((x) => x.p).sort((a, b) => a - b);
        const medianBin = binPrices.length ? binPrices[Math.floor(binPrices.length / 2)] : null;

        sumEl.style.display = "grid";
        sumEl.innerHTML = `
          <div class="stat-card"><span class="stat-label">Availability</span><span class="stat-val" style="color:var(--sb-aqua);">${matchedAll.length.toLocaleString()}</span><span class="stat-sub">${binPrices.length} BIN • ${aucPrices.length} Auc</span></div>
          <div class="stat-card"><span class="stat-label">Lowest BIN</span><span class="stat-val" style="color:var(--sb-gold);">${binPrices.length ? fmtCoins(binPrices[0]) : "None"}</span><span class="stat-sub">${binPrices.length ? binPrices[0].toLocaleString() + " coins" : "No active BIN"}</span></div>
          <div class="stat-card"><span class="stat-label">Median BIN</span><span class="stat-val" style="color:var(--sb-green);">${medianBin != null ? fmtCoins(medianBin) : "None"}</span><span class="stat-sub">Market midpoint</span></div>
          <div class="stat-card"><span class="stat-label">Lowest Auction</span><span class="stat-val" style="color:var(--sb-violet);">${aucPrices.length ? fmtCoins(aucPrices[0]) : "None"}</span><span class="stat-sub">${aucPrices.length ? aucPrices.length + " open bids" : "No open auctions"}</span></div>
        `;

        let list = matchedAll.filter((x) => (type === "all" ? true : type === "bin" ? x.b : !x.b));
        if (ahLbinOnly) {
          const bestByKey = new Map();
          for (const x of list) {
            if (!x.b) continue;
            const k = getAhLbinKey(x);
            const cur = bestByKey.get(k);
            if (!cur || x.p < cur.p) bestByKey.set(k, x);
          }
          list = Array.from(bestByKey.values());
        }
        if (sort === "price_asc") list.sort((a, b) => a.p - b.p);
        else if (sort === "price_desc") list.sort((a, b) => b.p - a.p);
        else if (sort === "ending_asc") list.sort((a, b) => a.end - b.end);
        else if (sort === "bids_desc") list.sort((a, b) => b.bc - a.bc || a.p - b.p);

        if (!list.length) {
          resEl.innerHTML = `<div class="empty-state">No active auctions match your search &amp; filters.</div>`;
          moreBtn.style.display = "none";
          return;
        }

        const shown = list.slice(0, ahLimit);
        ahShownMap.clear();
        resEl.innerHTML = shown.map((it) => {
          const col = TIER_COLORS[it.t] || "#eef2f9";
          const cmd = `/viewauction ${it.u}`;
          const hasEnch = it.w && Array.isArray(it.e) && it.e.length > 0;
          const isOpen = hasEnch && expandedAhEnch.has(it.u);
          const enchBadge = it.w
            ? hasEnch
              ? `<button type="button" class="btn-xs" data-ah-ench="${esc(it.u)}" style="color:var(--sb-violet); border-color:rgba(167,139,250,0.45);">✦ Enchanted (${it.e.length}) ${isOpen ? "▴" : "▾"}</button>`
              : `<span class="tag" style="color:var(--text-muted);">Clean (No Enchants)</span>`
            : "";
          const enchPanel = hasEnch && isOpen
            ? `<div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:6px; padding-top:6px; border-top:1px solid var(--border);">
                ${it.e.map((en) => {
                  const eCol = en.ult ? "#f472b6" : en.max ? "var(--sb-gold)" : "var(--sb-aqua)";
                  const eWt = en.ult ? "700" : "500";
                  return `<span class="tag" style="color:${eCol}; font-weight:${eWt};">${esc(en.name)}</span>`;
                }).join("")}
              </div>`
            : "";
          const watchNorm = normalizeAhWatchName(it.n);
          const ahTgt = Number(watchlists.ahTargets?.[watchNorm] || 0);
          const isAlertHit = it.b && ahTgt > 0 && it.p <= ahTgt;
          if (isAlertHit && window.__sbSendTrayAlert) {
            window.__sbSendTrayAlert(`ah_alert_${watchNorm}_${ahTgt}`, `AH Price Alert: ${watchNorm}`, `BIN ${fmtCoins(it.p)} is at or below your ${fmtCoins(ahTgt)} target!`);
          }
          ahShownMap.set(it.u, it);
          const lbinVal = it.b ? lbinMap.get(getAhLbinKey(it)) : null;
          let lbinBadgeHtml = "";
          if (it.b && lbinVal != null && lbinVal > 0) {
            if (it.p <= lbinVal) {
              lbinBadgeHtml = `<span class="lbin-badge is-lbin" title="Lowest BIN for this item &amp; rarity">LBIN</span>`;
            } else {
              const pctAbove = ((it.p - lbinVal) / lbinVal) * 100;
              const cls = pctAbove >= 15 ? "high-lbin" : "above-lbin";
              const pctTxt = pctAbove >= 100 ? `+${Math.round(pctAbove)}%` : `+${pctAbove.toFixed(1)}%`;
              lbinBadgeHtml = `<span class="lbin-badge ${cls}" title="Lowest BIN is ${fmtCoins(lbinVal)} (${lbinVal.toLocaleString()} coins)">${pctTxt} vs LBIN</span>`;
            }
          }
          const starBadgeHtml = it.st > 0
            ? `<span class="tag star-tag ${it.st > 5 ? "master" : ""}">✪${it.st}</span>`
            : "";
          const attrBadgesHtml = it.at && it.at.length
            ? it.at.map((a) => `<span class="tag attr-tag">${esc(a.name)} ${esc(a.roman)}</span>`).join("")
            : "";
          const recombBadgeHtml = it.rc ? `<span class="tag ah-badge-recomb" title="Recombobulated">⚡ Recomb</span>` : "";
          const petCandyBadgeHtml = it.pl > 0
            ? `<span class="tag ah-badge-candy ${it.pc > 0 ? "candied" : "clean"}" title="Pet Candy Used">${it.pc > 0 ? `🍬 ${it.pc}/10` : "✓ 0/10 Candy"}</span>`
            : "";
          const petItemBadgeHtml = it.pi ? `<span class="tag ah-badge-pet" title="Held Pet Item">🐾 ${esc(it.pi)}</span>` : "";
          const skinBadgeHtml = it.sk ? `<span class="tag ah-badge-cosmetic" title="Applied Skin">🎨 Skinned</span>` : "";
          const dyeBadgeHtml = it.dy ? `<span class="tag ah-badge-cosmetic" title="Dyed Armor">🖌️ Dyed</span>` : "";
          const ahSparkHtml = watchlists.ah.includes(watchNorm)
            ? renderSparklineSvg(priceHistory.ah?.[watchNorm], { width: 58, height: 16 })
            : "";
          const loreBtnHtml = it.lore
            ? `<button type="button" class="btn-xs lore-btn" data-ah-lore-btn="${esc(it.u)}" title="Click to view Minecraft item lore">📜 Lore</button>`
            : "";
          const iconOpts = getAhInitialIconOpts(it);
          const iconHtml = renderMktIconHtml(buildIconUrls(iconOpts), { enchanted: iconOpts.enchanted, category: it.c, ahUid: it.u });
          return `
            <div class="mkt-card ${isAlertHit ? "alert-hit" : ""}" style="--tier-color:${col};">
              <div class="mkt-card-main">
                ${iconHtml}
                <div class="mkt-card-body">
                  <div class="mkt-card-top">
                    <div style="display:flex; align-items:center; gap:5px; min-width:0; flex-wrap:wrap;">
                      <button type="button" class="watch-star-btn ${watchlists.ah.includes(watchNorm) ? "pinned" : ""}" data-ah-watch="${esc(watchNorm)}" title="Pin item to AH Watchlist">${watchlists.ah.includes(watchNorm) ? "★" : "☆"}</button>
                      <span class="mkt-name">${esc(it.n)}</span>
                      ${lbinBadgeHtml}
                      ${ahSparkHtml}
                      ${isAlertHit ? `<span class="alert-pill-tag">🎯 ≤ ${fmtCoins(ahTgt)}</span>` : ""}
                    </div>
                    <span class="mkt-price">${fmtCoins(it.p)} <span style="font-size:0.68rem; color:var(--text-muted);">(${it.p.toLocaleString()})</span></span>
                  </div>
                  <div class="mkt-meta">
                    <span class="tag" style="color:${it.b ? "var(--sb-green)" : "var(--sb-orange)"};">${it.b ? "BIN" : `AUCTION (${it.bc} bids)`}</span>
                    <span class="tag" style="color:${col};">${esc(it.t.replace(/_/g, " "))}</span>
                    <span class="tag">${esc(it.c)}</span>
                    ${starBadgeHtml}
                    ${recombBadgeHtml}
                    ${petCandyBadgeHtml}
                    ${petItemBadgeHtml}
                    ${skinBadgeHtml}
                    ${dyeBadgeHtml}
                    ${attrBadgesHtml}
                    ${enchBadge}
                    ${loreBtnHtml}
                    <span>Ends: ${fmtTimeLeft(it.end)}</span>
                    <button type="button" class="btn-xs" style="margin-left:auto;" data-copy-cmd="${esc(cmd)}">Copy /viewauction</button>
                  </div>
                  ${enchPanel}
                </div>
              </div>
            </div>`;
        }).join("");
        hydrateAhIcons(shown);

        resEl.querySelectorAll("[data-copy-cmd]").forEach((b) => {
          b.addEventListener("click", () => copyCmd(b.getAttribute("data-copy-cmd"), b));
        });
        resEl.querySelectorAll("[data-ah-ench]").forEach((b) => {
          b.addEventListener("click", () => {
            const uid = b.getAttribute("data-ah-ench");
            if (expandedAhEnch.has(uid)) expandedAhEnch.delete(uid);
            else expandedAhEnch.add(uid);
            renderAh();
          });
        });
        resEl.querySelectorAll("[data-ah-watch]").forEach((b) => {
          b.addEventListener("click", () => {
            const nm = b.getAttribute("data-ah-watch");
            if (!nm) return;
            if (watchlists.ah.includes(nm)) watchlists.ah = watchlists.ah.filter((x) => x !== nm);
            else watchlists.ah.push(nm);
            saveWatchlists();
            renderAh();
          });
        });
        resEl.querySelectorAll("[data-ah-lore-btn]").forEach((b) => {
          b.addEventListener("click", (e) => {
            e.stopPropagation();
            const uid = b.getAttribute("data-ah-lore-btn");
            const item = ahShownMap.get(uid);
            if (!item || !item.lore) return;
            const rect = b.getBoundingClientRect();
            showLoreTooltip(item, rect.left, rect.bottom + 4, true);
          });
        });
        moreBtn.style.display = list.length > ahLimit ? "inline-flex" : "none";
        moreBtn.textContent = `Show More (${shown.length} / ${list.length.toLocaleString()})`;
      }

      document.getElementById("ahRefreshBtn").addEventListener("click", loadAuctionHouse);
      const debouncedRenderAh = debounce(() => { ahLimit = 50; renderAh(); }, 120);
      document.getElementById("ahSearchInput").addEventListener("input", debouncedRenderAh);
      document.getElementById("ahSpecificEnchInput").addEventListener("input", debouncedRenderAh);
      ["ahTypeFilter", "ahTierFilter", "ahCatFilter", "ahEnchFilter", "ahSortSelect"].forEach((id) => {
        document.getElementById(id).addEventListener("change", () => {
          if (id === "ahEnchFilter") {
            const isSpec = document.getElementById("ahEnchFilter").value === "SPECIFIC";
            const wrap = document.getElementById("ahSpecificEnchWrap");
            wrap.style.display = isSpec ? "block" : "none";
            if (isSpec) document.getElementById("ahSpecificEnchInput").focus();
          }
          ahLimit = 50;
          renderAh();
        });
      });
      document.getElementById("ahShowMoreBtn").addEventListener("click", () => { ahLimit += 50; renderAh(); });
      document.getElementById("ahMinPriceInput").addEventListener("input", debouncedRenderAh);
      document.getElementById("ahMaxPriceInput").addEventListener("input", debouncedRenderAh);
      document.getElementById("ahWatchOnlyBtn").addEventListener("click", () => {
        ahWatchOnly = !ahWatchOnly;
        document.getElementById("ahWatchOnlyBtn").classList.toggle("active", ahWatchOnly);
        ahLimit = 50;
        renderAh();
      });
      ["ahRecombFilter", "ahPetLvlFilter", "ahPetMetaFilter", "ahCosmeticFilter"].forEach((fid) => {
        document.getElementById(fid)?.addEventListener("change", () => { ahLimit = 50; renderAh(); });
      });
      document.getElementById("ahStarFilter")?.addEventListener("change", () => {
        ahLimit = 50;
        renderAh();
      });
      document.getElementById("ahAttrFilter")?.addEventListener("change", () => {
        const val = document.getElementById("ahAttrFilter").value;
        const tierSel = document.getElementById("ahAttrTierMin");
        if (tierSel) tierSel.style.display = val === "ALL" ? "none" : "inline-block";
        ahLimit = 50;
        renderAh();
      });
      document.getElementById("ahAttrTierMin")?.addEventListener("change", () => {
        ahLimit = 50;
        renderAh();
      });
      document.getElementById("ahLbinOnlyBtn")?.addEventListener("click", () => {
        ahLbinOnly = !ahLbinOnly;
        document.getElementById("ahLbinOnlyBtn").classList.toggle("active", ahLbinOnly);
        ahLimit = 50;
        renderAh();
      });
      document.getElementById("ahClearPriceBtn").addEventListener("click", () => {
        document.getElementById("ahMinPriceInput").value = "";
        document.getElementById("ahMaxPriceInput").value = "";
        const stEl = document.getElementById("ahStarFilter");
        const atEl = document.getElementById("ahAttrFilter");
        const atMinEl = document.getElementById("ahAttrTierMin");
        if (stEl) stEl.value = "0";
        if (atEl) atEl.value = "ALL";
        if (atMinEl) { atMinEl.value = "1"; atMinEl.style.display = "none"; }
        ["ahRecombFilter", "ahPetLvlFilter", "ahPetMetaFilter", "ahCosmeticFilter"].forEach((fid) => {
          const fel = document.getElementById(fid);
          if (fel) fel.value = "ALL";
        });
        ahWatchOnly = false;
        ahLbinOnly = false;
        document.getElementById("ahWatchOnlyBtn").classList.remove("active");
        document.getElementById("ahLbinOnlyBtn")?.classList.remove("active");
        ahLimit = 50;
        renderAh();
      });

      // ============================
      // BAZAAR MODULE
      // ============================
      function prettifyBzId(id) {
        return id.replace(/^ENCHANTMENT_/, "").replace(/:/g, " ").toLowerCase()
          .split("_").map((w) => (w ? w[0].toUpperCase() + w.slice(1) : "")).join(" ");
      }

      async function fetchJsonWithFallback(localUrl, directUrl) {
        try {
          const r = await fetch(localUrl);
          if (r.ok) return await r.json();
        } catch (_) {}
        const d = await fetch(directUrl);
        if (!d.ok) throw new Error(`Request failed (${d.status})`);
        return await d.json();
      }

      const CURATED_CRAFT_RECIPES = [
        { out: "ENCHANTED_GOLD", inp: "GOLD_INGOT", qty: 160 },
        { out: "ENCHANTED_GOLD_BLOCK", inp: "ENCHANTED_GOLD", qty: 160 },
        { out: "ENCHANTED_IRON", inp: "IRON_INGOT", qty: 160 },
        { out: "ENCHANTED_IRON_BLOCK", inp: "ENCHANTED_IRON", qty: 160 },
        { out: "ENCHANTED_LAPIS_LAZULI", inp: "INK_SACK:4", qty: 160 },
        { out: "ENCHANTED_LAPIS_LAZULI_BLOCK", inp: "ENCHANTED_LAPIS_LAZULI", qty: 160 },
        { out: "ENCHANTED_COCOA", inp: "INK_SACK:3", qty: 160 },
        { out: "ENCHANTED_INK_SACK", inp: "INK_SACK", qty: 80 },
        { out: "ENCHANTED_OAK_LOG", inp: "LOG", qty: 160 },
        { out: "ENCHANTED_SPRUCE_LOG", inp: "LOG:1", qty: 160 },
        { out: "ENCHANTED_BIRCH_LOG", inp: "LOG:2", qty: 160 },
        { out: "ENCHANTED_JUNGLE_LOG", inp: "LOG:3", qty: 160 },
        { out: "ENCHANTED_ACACIA_LOG", inp: "LOG_2", qty: 160 },
        { out: "ENCHANTED_DARK_OAK_LOG", inp: "LOG_2:1", qty: 160 },
        { out: "ENCHANTED_RAW_FISH", inp: "RAW_FISH", qty: 160 },
        { out: "ENCHANTED_COOKED_FISH", inp: "ENCHANTED_RAW_FISH", qty: 160 },
        { out: "ENCHANTED_RAW_SALMON", inp: "RAW_FISH:1", qty: 160 },
        { out: "ENCHANTED_COOKED_SALMON", inp: "ENCHANTED_RAW_SALMON", qty: 160 },
        { out: "ENCHANTED_CLOWNFISH", inp: "RAW_FISH:2", qty: 160 },
        { out: "ENCHANTED_PUFFERFISH", inp: "RAW_FISH:3", qty: 160 },
        { out: "ENCHANTED_MITHRIL", inp: "MITHRIL_ORE", qty: 160 },
        { out: "REFINED_MITHRIL", inp: "ENCHANTED_MITHRIL", qty: 160 },
        { out: "ENCHANTED_TITANIUM", inp: "TITANIUM_ORE", qty: 160 },
        { out: "REFINED_TITANIUM", inp: "ENCHANTED_TITANIUM", qty: 160 },
        { out: "ENCHANTED_SULPHUR", inp: "SULPHUR_ORE", qty: 160 },
        { out: "ENCHANTED_SULPHUR_CUBE", inp: "ENCHANTED_SULPHUR", qty: 160 },
        { out: "ENCHANTED_HARD_STONE", inp: "HARD_STONE", qty: 576 },
        { out: "CONCENTRATED_STONE", inp: "ENCHANTED_HARD_STONE", qty: 576 },
        { out: "ENCHANTED_BAKED_POTATO", inp: "ENCHANTED_POTATO", qty: 160 },
        { out: "ENCHANTED_HAY_BALE", inp: "WHEAT", qty: 144 },
        { out: "TIGHTLY_TIED_HAY_BALE", inp: "ENCHANTED_HAY_BALE", qty: 144 },
        { out: "ENCHANTED_GOLDEN_CARROT", inp: "ENCHANTED_CARROT", qty: 128 },
        { out: "ENCHANTED_MELON_BLOCK", inp: "ENCHANTED_MELON", qty: 160 },
        { out: "POLISHED_PUMPKIN", inp: "ENCHANTED_PUMPKIN", qty: 160 },
        { out: "ENCHANTED_SUGAR_CANE", inp: "ENCHANTED_SUGAR", qty: 160 },
        { out: "MUTANT_NETHER_STALK", inp: "ENCHANTED_NETHER_STALK", qty: 160 },
        { out: "ENCHANTED_RED_MUSHROOM_BLOCK", inp: "HUGE_MUSHROOM_2", qty: 160 },
        { out: "ENCHANTED_BROWN_MUSHROOM_BLOCK", inp: "HUGE_MUSHROOM_1", qty: 160 },
        { out: "ENCHANTED_CACTUS", inp: "ENCHANTED_CACTUS_GREEN", qty: 160 },
        { out: "ENCHANTED_GRILLED_PORK", inp: "ENCHANTED_PORK", qty: 160 },
        { out: "ENCHANTED_COOKED_MUTTON", inp: "ENCHANTED_MUTTON", qty: 160 },
        { out: "ENCHANTED_COOKED_BEEF", inp: "ENCHANTED_RAW_BEEF", qty: 160 },
        { out: "ENCHANTED_FERMENTED_SPIDER_EYE", inp: "ENCHANTED_SPIDER_EYE", qty: 64 },
        { out: "ENCHANTED_GLOWSTONE", inp: "ENCHANTED_GLOWSTONE_DUST", qty: 192 },
        { out: "ENCHANTED_QUARTZ_BLOCK", inp: "ENCHANTED_QUARTZ", qty: 160 },
        { out: "ENCHANTED_MAGMA_CREAM", inp: "MAGMA_CREAM", qty: 160 },
        { out: "WHIPPED_MAGMA_CREAM", inp: "ENCHANTED_MAGMA_CREAM", qty: 160 },
        { out: "ENCHANTED_BLAZE_ROD", inp: "ENCHANTED_BLAZE_POWDER", qty: 160 },
        { out: "ENCHANTED_PACKED_ICE", inp: "ENCHANTED_ICE", qty: 160 },
        { out: "ENCHANTED_SLIME_BLOCK", inp: "ENCHANTED_SLIME_BALL", qty: 160 },
        { out: "ENCHANTED_MYCELIUM_CUBE", inp: "ENCHANTED_MYCELIUM", qty: 160 },
        { out: "ENCHANTED_RED_SAND_CUBE", inp: "ENCHANTED_RED_SAND", qty: 160 }
      ];

      function computeBzDerivedMetrics() {
        const taxRate = (Number(marketPrefs.bzTaxPct) || 1.25) / 100;
        const byId = new Map();
        for (const p of bzProducts) byId.set(p.id, p);

        const recipeByOut = new Map();
        for (const r of CURATED_CRAFT_RECIPES) {
          if (byId.has(r.out) && byId.has(r.inp)) recipeByOut.set(r.out, r);
        }
        for (const p of bzProducts) {
          if (recipeByOut.has(p.id)) continue;
          if (p.id.startsWith("ENCHANTED_") && p.id.endsWith("_BLOCK")) {
            const baseEnch = p.id.slice(0, -6);
            if (byId.has(baseEnch)) {
              recipeByOut.set(p.id, { out: p.id, inp: baseEnch, qty: 160 });
              continue;
            }
          }
          if (p.id.startsWith("ENCHANTED_")) {
            const rawId = p.id.slice("ENCHANTED_".length);
            if (byId.has(rawId)) {
              recipeByOut.set(p.id, { out: p.id, inp: rawId, qty: 160 });
              continue;
            }
          }
          if (p.id.startsWith("FLAWED_") && p.id.endsWith("_GEM")) {
            const rawGem = "ROUGH_" + p.id.slice("FLAWED_".length);
            if (byId.has(rawGem)) recipeByOut.set(p.id, { out: p.id, inp: rawGem, qty: 80 });
          } else if (p.id.startsWith("FINE_") && p.id.endsWith("_GEM")) {
            const flawedGem = "FLAWED_" + p.id.slice("FINE_".length);
            if (byId.has(flawedGem)) recipeByOut.set(p.id, { out: p.id, inp: flawedGem, qty: 80 });
          } else if (p.id.startsWith("FLAWLESS_") && p.id.endsWith("_GEM")) {
            const fineGem = "FINE_" + p.id.slice("FLAWLESS_".length);
            if (byId.has(fineGem)) recipeByOut.set(p.id, { out: p.id, inp: fineGem, qty: 80 });
          }
        }

        for (const p of bzProducts) {
          const netSellOffer = p.buy > 0 ? p.buy * (1 - taxRate) : 0;
          p.netSpread = (p.buy > 0 && p.sell > 0) ? (netSellOffer - p.sell) : 0;
          p.netSpreadPct = (p.buy > 0 && p.sell > 0) ? (p.netSpread / p.sell) * 100 : 0;

          const npcSell = Number(itemNamesMap?.[p.id]?.npcSell || 0);
          p.npcSell = npcSell;
          p.npcInstaProfit = (npcSell > 0 && p.buy > 0) ? (npcSell - p.buy) : 0;
          p.npcOrderProfit = (npcSell > 0 && p.sell > 0) ? (npcSell - p.sell) : 0;
          p.npcBestProfit = Math.max(p.npcInstaProfit, p.npcOrderProfit);

          p.craft = null;
          const rec = recipeByOut.get(p.id);
          if (rec) {
            const inp = byId.get(rec.inp);
            if (inp && inp.buy > 0 && p.buy > 0) {
              const costInsta = inp.buy * rec.qty;
              const costOrder = inp.sell > 0 ? inp.sell * rec.qty : costInsta;
              const revSellOffer = p.buy * (1 - taxRate);
              const revInstaSell = p.sell > 0 ? p.sell * (1 - taxRate) : 0;
              const profitInstaToOffer = revSellOffer - costInsta;
              const profitOrderToOffer = revSellOffer - costOrder;
              const profitInstaToInsta = revInstaSell > 0 ? (revInstaSell - costInsta) : -Infinity;
              p.craft = {
                inpId: inp.id,
                inpName: inp.name,
                qty: rec.qty,
                costInsta,
                costOrder,
                profitInstaToOffer,
                profitOrderToOffer,
                profitInstaToInsta,
                bestProfit: Math.max(profitInstaToOffer, profitInstaToInsta)
              };
            }
          }
        }
      }

      async function loadBazaar(forceRefresh, silent = false) {
        if (bzLoading) return;
        bzLoading = true;
        const btn = document.getElementById("bzRefreshBtn");
        const errBox = document.getElementById("bzErrorBox");
        if (!silent && btn) btn.disabled = true;
        if (!silent && errBox) errBox.style.display = "none";
        if (!silent && !bzLoaded && window.SBWidget && window.SBWidget.renderSkeleton) {
          const bzResEl = document.getElementById("bzResults");
          if (bzResEl) bzResEl.innerHTML = window.SBWidget.renderSkeleton("bazaar", 6);
        }

        try {
          ensureFurfSkyIndex();
          const [bzData] = await Promise.all([
            fetchJsonWithFallback(`/api/bazaar${forceRefresh ? "?refresh=1" : ""}`, "https://api.hypixel.net/v2/skyblock/bazaar"),
            ensureItemCatalog()
          ]);
          if (!bzData.success || !bzData.products) throw new Error(bzData.cause || "Hypixel Bazaar API error");
          if (SB && typeof SB.updateSharedBazaarLite === "function") SB.updateSharedBazaarLite(bzData.products);

          bzProducts = Object.values(bzData.products).map((p) => {
            const qs = p.quick_status || {};
            const meta = itemNamesMap?.[p.product_id];
            const name = meta?.name || prettifyBzId(p.product_id);
            const tier = meta?.tier || "COMMON";
            const buy = Number(qs.buyPrice || 0);
            const sell = Number(qs.sellPrice || 0);
            const spread = buy > 0 && sell > 0 ? buy - sell : 0;
            const spreadPct = buy > 0 && sell > 0 ? ((buy - sell) / sell) * 100 : 0;
            return {
              id: p.product_id,
              name,
              search: (name + " " + p.product_id).toLowerCase(),
              tier,
              buy,
              sell,
              buyVol: Number(qs.buyVolume || 0),
              sellVol: Number(qs.sellVolume || 0),
              buyOrders: Number(qs.buyOrders || 0),
              sellOrders: Number(qs.sellOrders || 0),
              weekVol: Number(qs.buyMovingWeek || 0) + Number(qs.sellMovingWeek || 0),
              spread,
              spreadPct,
              netSpread: 0,
              netSpreadPct: 0,
              npcSell: 0,
              npcInstaProfit: 0,
              npcOrderProfit: 0,
              npcBestProfit: 0,
              craft: null,
              buySum: (p.buy_summary || []).slice(0, 6),
              sellSum: (p.sell_summary || []).slice(0, 6)
            };
          });

          computeBzDerivedMetrics();
          bzLoaded = true;
          recordBzWatchlistHistory();
          evaluateWatchlistAlertsBackground();
          renderWatchChips();

          const ts = new Date(bzData.lastUpdated || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          const stEl = document.getElementById("bzStatusText");
          if (stEl) stEl.textContent = `${bzProducts.length.toLocaleString()} items • ${ts}`;
          if (!silent) bzLimit = 50;
          renderBazaar();
        } catch (err) {
          if (!silent && errBox) {
            errBox.style.display = "flex";
            errBox.textContent = err.message || "Failed to load Bazaar.";
          }
          if (!silent && !bzLoaded) {
            const bzResEl = document.getElementById("bzResults");
            if (bzResEl) bzResEl.innerHTML = "";
          }
        } finally {
          bzLoading = false;
          if (!silent && btn) btn.disabled = false;
        }
      }

      async function runBackgroundWatchlistPoll() {
        if (mktBgBusy) return;
        const hasBzWatch = watchlists.bz.length > 0;
        const hasAhWatch = watchlists.ah.length > 0;
        if (!hasBzWatch && !hasAhWatch && !bzLoaded) {
          updatePollStatusPill();
          return;
        }
        mktBgBusy = true;
        const pill = document.getElementById("mktPollStatus");
        if (pill) { pill.textContent = "Polling..."; pill.classList.add("active"); }
        try {
          if (hasBzWatch || bzLoaded) {
            await loadBazaar(true, true);
          }
          if (hasAhWatch && !ahLoading) {
            const first = await fetchAhPage(0);
            if (first?.success) {
              const totalPages = Number(first.totalPages || 1);
              const collected = (first.auctions || []).filter((a) => !a.claimed).map(stripAuction);
              const batchSize = 3;
              for (let start = 1; start < totalPages; start += batchSize) {
                const batch = [];
                for (let p = start; p < Math.min(totalPages, start + batchSize); p++) batch.push(fetchAhPage(p));
                const results = await Promise.allSettled(batch);
                for (const res of results) {
                  if (res.status === "fulfilled" && Array.isArray(res.value?.auctions)) {
                    for (const a of res.value.auctions) {
                      if (!a.claimed) collected.push(stripAuction(a));
                    }
                  }
                }
              }
              ahItems = collected;
              ahLoaded = true;
              recordAhWatchlistHistory();
              evaluateWatchlistAlertsBackground();
              renderWatchChips();
              const ts = new Date(first.lastUpdated || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
              const ahSt = document.getElementById("ahStatusText");
              if (ahSt) ahSt.textContent = `${ahItems.length.toLocaleString()} listings • ${ts}`;
              const ahView = document.getElementById("view-ah");
              if (ahView && ahView.style.display !== "none") renderAh();
            }
          }
          mktLastPollAt = Date.now();
        } catch (_) {
        } finally {
          mktBgBusy = false;
          updatePollStatusPill();
        }
      }

      function updatePollStatusPill() {
        const pill = document.getElementById("mktPollStatus");
        if (!pill) return;
        const mins = Number(marketPrefs.pollMinutes || 0);
        if (mins <= 0) {
          pill.textContent = "Poll: Off";
          pill.classList.remove("active");
          return;
        }
        pill.classList.add("active");
        const wCount = watchlists.bz.length + watchlists.ah.length;
        const tsStr = mktLastPollAt
          ? ` • ${new Date(mktLastPollAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
          : "";
        pill.textContent = `● ${mins}m (${wCount}★)${tsStr}`;
      }

      function configureMarketPoller() {
        if (mktPollTimer) {
          clearInterval(mktPollTimer);
          mktPollTimer = null;
        }
        const mins = Number(marketPrefs.pollMinutes || 0);
        if (mins > 0) {
          mktPollTimer = setInterval(runBackgroundWatchlistPoll, mins * 60 * 1000);
        }
        updatePollStatusPill();
      }

      function syncMarketEngineUI() {
        const taxSel = document.getElementById("bzTaxSelect");
        const pollSel = document.getElementById("mktPollSelect");
        if (taxSel) taxSel.value = String(marketPrefs.bzTaxPct);
        if (pollSel) pollSel.value = String(marketPrefs.pollMinutes);
        configureMarketPoller();
      }

      function renderBazaar() {
        const resEl = document.getElementById("bzResults");
        const sumEl = document.getElementById("bzSummary");
        const moreBtn = document.getElementById("bzShowMoreBtn");
        if (!bzLoaded) return;

        computeBzDerivedMetrics();
        const q = document.getElementById("bzSearchInput").value.trim().toLowerCase();
        const avail = document.getElementById("bzAvailFilter").value;
        const sort = document.getElementById("bzSortSelect").value;
        const terms = q ? q.split(/\s+/).filter(Boolean) : [];
        const taxPctLabel = Number(marketPrefs.bzTaxPct || 1.25).toString();

        const watchBzSet = new Set(watchlists.bz);
        let list = bzProducts.filter((p) => {
          if (avail === "instock" && !(p.buyVol > 0 && p.sellVol > 0)) return false;
          if (avail === "highvol" && p.weekVol < 10000) return false;
          if (avail === "watchlist" && !watchBzSet.has(p.id)) return false;
          if (avail === "npc_arb" && !(p.npcBestProfit > 0.5 && p.buyVol > 0)) return false;
          if (avail === "craft_flip" && !(p.craft && p.craft.bestProfit > 50 && p.buyVol > 0)) return false;
          if (sort === "margin_highvol" && (p.weekVol < 50000 || p.buyVol <= 0 || p.sellVol <= 0 || p.netSpread <= 0)) return false;
          if (sort === "npc_profit" && !(p.npcBestProfit > 0)) return false;
          if (sort === "craft_profit" && !(p.craft && p.craft.bestProfit > 0)) return false;
          if (terms.length && !terms.every((t) => p.search.includes(t))) return false;
          return true;
        });

        if (sort === "vol_desc") list.sort((a, b) => b.weekVol - a.weekVol);
        else if (sort === "margin_highvol") list.sort((a, b) => b.netSpread - a.netSpread);
        else if (sort === "net_margin_coins") list.sort((a, b) => b.netSpread - a.netSpread);
        else if (sort === "net_margin_pct") list.sort((a, b) => (b.buyVol > 0 && b.sellVol > 0 ? b.netSpreadPct : -999) - (a.buyVol > 0 && a.sellVol > 0 ? a.netSpreadPct : -999));
        else if (sort === "npc_profit") list.sort((a, b) => (b.npcInstaProfit > 0 ? b.npcInstaProfit : b.npcOrderProfit * 0.5) - (a.npcInstaProfit > 0 ? a.npcInstaProfit : a.npcOrderProfit * 0.5));
        else if (sort === "craft_profit") list.sort((a, b) => (b.craft?.bestProfit || -Infinity) - (a.craft?.bestProfit || -Infinity));
        else if (sort === "buy_desc") list.sort((a, b) => b.buy - a.buy);
        else if (sort === "buy_asc") list.sort((a, b) => (a.buy || Infinity) - (b.buy || Infinity));
        else if (sort === "name_asc") list.sort((a, b) => a.name.localeCompare(b.name));

        const inStockCount = list.filter((x) => x.buyVol > 0).length;
        const npcArbCount = bzProducts.filter((x) => x.npcInstaProfit > 0.5 && x.buyVol > 0).length;
        const craftFlipCount = bzProducts.filter((x) => x.craft && x.craft.bestProfit > 100 && x.buyVol > 0).length;
        sumEl.style.display = "grid";
        sumEl.innerHTML = `
          <div class="stat-card"><span class="stat-label">Matching</span><span class="stat-val" style="color:var(--sb-forest);">${list.length.toLocaleString()}</span><span class="stat-sub">${inStockCount.toLocaleString()} in stock</span></div>
          <div class="stat-card"><span class="stat-label">NPC Arbitrage</span><span class="stat-val" style="color:var(--sb-gold);">${npcArbCount}</span><span class="stat-sub">Insta-buy &lt; NPC</span></div>
          <div class="stat-card"><span class="stat-label">Craft Flips</span><span class="stat-val" style="color:var(--sb-aqua);">${craftFlipCount}</span><span class="stat-sub">After ${taxPctLabel}% tax</span></div>
        `;

        if (!list.length) {
          resEl.innerHTML = `<div class="empty-state">No Bazaar products match your search &amp; filter.</div>`;
          moreBtn.style.display = "none";
          return;
        }

        const shown = list.slice(0, bzLimit);
        resEl.innerHTML = shown.map((p) => {
          const col = TIER_COLORS[p.tier] || "#4ade80";
          const status = p.buyVol > 0 && p.sellVol > 0 ? ["In Stock", "var(--sb-green)"]
            : p.buyVol > 0 ? ["No Buy Orders", "var(--sb-orange)"]
            : p.sellVol > 0 ? ["Out of Supply", "var(--sb-crimson)"]
            : ["No Orders", "var(--text-muted)"];
          const isOpen = expandedOb.has(p.id);
          const obHtml = isOpen ? `
            <div class="ob-wrap">
              <div>
                <div style="font-weight:700; color:var(--sb-gold); margin-bottom:3px;">Top Sell Offers (Insta-Buy)</div>
                ${p.buySum.length ? p.buySum.map((o) => `<div class="ob-row"><span>${fmtCoins(o.pricePerUnit)}</span><span>${o.amount.toLocaleString()}x (${o.orders})</span></div>`).join("") : "<div>None</div>"}
              </div>
              <div>
                <div style="font-weight:700; color:var(--sb-aqua); margin-bottom:3px;">Top Buy Orders (Insta-Sell)</div>
                ${p.sellSum.length ? p.sellSum.map((o) => `<div class="ob-row"><span>${fmtCoins(o.pricePerUnit)}</span><span>${o.amount.toLocaleString()}x (${o.orders})</span></div>`).join("") : "<div>None</div>"}
              </div>
            </div>` : "";

          const bzMeta = itemNamesMap?.[p.id];
          const bzEnch = Boolean(bzMeta?.glowing) || p.id.startsWith("ENCHANTMENT_") || p.id.startsWith("ENCHANTED_");
          const bzIconUrls = buildIconUrls({
            id: p.id,
            name: p.name,
            material: bzMeta?.material || "",
            durability: bzMeta?.durability || 0,
            skinHash: bzMeta?.skinHash || "",
            enchanted: bzEnch,
            category: bzMeta?.category || ""
          });
          const bzTgt = Number(watchlists.bzTargets?.[p.id] || 0);
          const isBzAlertHit = bzTgt > 0 && p.buy > 0 && p.buy <= bzTgt;
          const bzSparkHtml = watchBzSet.has(p.id)
            ? renderSparklineSvg(priceHistory.bz?.[p.id], { width: 58, height: 16 })
            : "";

          let npcBadgeHtml = "";
          if (p.npcInstaProfit > 0.5) {
            npcBadgeHtml = `<span class="bz-arb-badge instant" title="NPC Sell: ${fmtCoins(p.npcSell)} vs Insta-Buy ${fmtCoins(p.buy)} (+${fmtCoins(p.npcInstaProfit * 64)}/stack)">💰 NPC +${fmtCoins(p.npcInstaProfit)}/ea</span>`;
          } else if (p.npcOrderProfit > 0.5) {
            npcBadgeHtml = `<span class="bz-arb-badge order" title="NPC Sell: ${fmtCoins(p.npcSell)} vs Buy Order ${fmtCoins(p.sell)}">💰 Order→NPC +${fmtCoins(p.npcOrderProfit)}/ea</span>`;
          }

          let craftBarHtml = "";
          if (p.craft && (p.craft.bestProfit > 10 || avail === "craft_flip" || sort === "craft_profit")) {
            const c = p.craft;
            const pos = c.bestProfit > 0;
            craftBarHtml = `
              <div class="bz-craft-bar ${pos ? "profitable" : "loss"}">
                <span>⚒️ Craft from <strong>${c.qty}× ${esc(c.inpName)}</strong> (${fmtCoins(c.costInsta)})</span>
                <span class="bz-craft-profit">${pos ? "+" : ""}${fmtCoins(c.profitInstaToOffer)}/ea (Offer)${Number.isFinite(c.profitInstaToInsta) && c.profitInstaToInsta > 0 ? ` • +${fmtCoins(c.profitInstaToInsta)} Insta` : ""}</span>
              </div>`;
          }

          const netCol = p.netSpread > 0 ? "var(--sb-green)" : p.netSpread < 0 ? "var(--sb-crimson)" : "var(--text-muted)";
          const bzIconHtml = renderMktIconHtml(bzIconUrls, { enchanted: bzEnch, category: bzMeta?.category || "" });
          return `
            <div class="mkt-card ${isBzAlertHit ? "alert-hit" : ""}" style="--tier-color:${col};">
              <div class="mkt-card-main">
                ${bzIconHtml}
                <div class="mkt-card-body">
                  <div class="mkt-card-top">
                    <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                      <button type="button" class="watch-star-btn ${watchBzSet.has(p.id) ? "pinned" : ""}" data-bz-watch="${esc(p.id)}" title="Pin product to Bazaar Watchlist">${watchBzSet.has(p.id) ? "★" : "☆"}</button>
                      <span class="mkt-name">${esc(p.name)}</span>
                      <span style="font-size:0.66rem; color:var(--text-muted);">${esc(p.id)}</span>
                      ${bzSparkHtml}
                      ${npcBadgeHtml}
                      ${isBzAlertHit ? `<span class="alert-pill-tag">🎯 ≤ ${fmtCoins(bzTgt)}</span>` : ""}
                    </div>
                    <div style="display:flex; gap:5px; align-items:center;">
                      <span class="tag" style="color:${status[1]};">${status[0]}</span>
                      <button type="button" class="btn-xs" data-bz-ob="${esc(p.id)}">${isOpen ? "Hide Book" : "Order Book"}</button>
                      <button type="button" class="btn-xs" data-copy-cmd="${esc("/bz " + p.name)}">Copy /bz</button>
                    </div>
                  </div>
                  <div class="bz-metrics">
                    <div class="bz-box"><small>Insta-Buy</small><strong style="color:var(--sb-gold);">${p.buy > 0 ? fmtCoins(p.buy) : "N/A"}</strong><span>Supply: ${fmtCoins(p.buyVol)} (${p.buyOrders})</span></div>
                    <div class="bz-box"><small>Insta-Sell</small><strong style="color:var(--sb-aqua);">${p.sell > 0 ? fmtCoins(p.sell) : "N/A"}</strong><span>Demand: ${fmtCoins(p.sellVol)} (${p.sellOrders})</span></div>
                    <div class="bz-box" title="Gross spread: ${fmtCoins(p.spread)} (${p.spreadPct.toFixed(1)}%). Net after ${taxPctLabel}% Bazaar tax."><small>Net Margin (-${taxPctLabel}%)</small><strong style="color:${netCol};">${p.netSpread > 0 ? "+" : ""}${fmtCoins(p.netSpread)}</strong><span>${p.buy > 0 && p.sell > 0 ? p.netSpreadPct.toFixed(1) + "% net" : "—"}</span></div>
                    <div class="bz-box"><small>7d Volume</small><strong>${fmtCoins(p.weekVol)}</strong><span>${p.npcSell > 0 ? "NPC: " + fmtCoins(p.npcSell) : "units traded"}</span></div>
                  </div>
                  ${craftBarHtml}
                  ${obHtml}
                </div>
              </div>
            </div>`;
        }).join("");

        resEl.querySelectorAll("[data-copy-cmd]").forEach((b) => {
          b.addEventListener("click", () => copyCmd(b.getAttribute("data-copy-cmd"), b));
        });
        resEl.querySelectorAll("[data-bz-ob]").forEach((b) => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-bz-ob");
            if (expandedOb.has(id)) expandedOb.delete(id); else expandedOb.add(id);
            renderBazaar();
          });
        });
        resEl.querySelectorAll("[data-bz-watch]").forEach((b) => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-bz-watch");
            if (!id) return;
            if (watchlists.bz.includes(id)) watchlists.bz = watchlists.bz.filter((x) => x !== id);
            else watchlists.bz.push(id);
            saveWatchlists();
            recordBzWatchlistHistory();
            updatePollStatusPill();
            renderBazaar();
          });
        });
        moreBtn.style.display = list.length > bzLimit ? "inline-flex" : "none";
        moreBtn.textContent = `Show More (${shown.length} / ${list.length.toLocaleString()})`;
      }

      document.getElementById("bzRefreshBtn").addEventListener("click", () => loadBazaar(true));
      const debouncedRenderBz = debounce(() => { bzLimit = 50; renderBazaar(); }, 100);
      document.getElementById("bzSearchInput").addEventListener("input", debouncedRenderBz);
      ["bzAvailFilter", "bzSortSelect"].forEach((id) => {
        document.getElementById(id).addEventListener("change", () => { bzLimit = 50; renderBazaar(); });
      });
      document.getElementById("bzTaxSelect")?.addEventListener("change", (e) => {
        marketPrefs.bzTaxPct = Number(e.target.value) || 1.25;
        saveMarketPrefs();
        if (bzLoaded) renderBazaar();
      });
      document.getElementById("mktPollSelect")?.addEventListener("change", (e) => {
        marketPrefs.pollMinutes = Number(e.target.value) || 0;
        saveMarketPrefs();
        configureMarketPoller();
        if (marketPrefs.pollMinutes > 0) {
          showToast(`Background watchlist polling: every ${marketPrefs.pollMinutes}m`);
        } else {
          showToast("Background watchlist polling turned off");
        }
      });
      document.getElementById("bzShowMoreBtn").addEventListener("click", () => { bzLimit += 50; renderBazaar(); });
      syncMarketEngineUI();
      if (window.SBWidget && window.SBWidget.bridge) {
        window.SBWidget.bridge.loadAuctionHouse = loadAuctionHouse;
        window.SBWidget.bridge.loadBazaar = loadBazaar;
        window.SBWidget.bridge.ensureAhLoaded = function () {
          if (!ahLoaded && !ahLoading) return loadAuctionHouse();
          if (ahLoaded) renderAh();
        };
        window.SBWidget.bridge.ensureBazaarLoaded = function () {
          if (!bzLoaded && !bzLoading) return loadBazaar(false);
          if (bzLoaded) renderBazaar();
        };
        window.SBWidget.bridge.isAhLoaded = () => ahLoaded;
        window.SBWidget.bridge.isBazaarLoaded = () => bzLoaded;
        window.SBWidget.bridge.getAhLbinByName = () => {
          if (!ahLoaded || !Array.isArray(ahItems) || !ahItems.length) return null;
          const map = Object.create(null);
          for (const a of ahItems) {
            if (!a || !a.b || !(a.p > 0)) continue;
            const clean = String(a.n || "").replace(/§[0-9a-fk-or]/gi, "").replace(/[✪✦⚚◆✿⬟]+/g, "").replace(/\s+/g, " ").trim().toLowerCase();
            if (clean && (!map[clean] || a.p < map[clean])) map[clean] = a.p;
          }
          return map;
        };
      }

      window.__sbJumpToMarket = function (market, query) {
        const inDropMenu = document.body.classList.contains("dropmenu-active")
          && window.__sbDropMenu
          && typeof window.__sbDropMenu.openSection === "function";
        if (market === "bz") {
          if (inDropMenu) {
            window.__sbDropMenu.openSection("bazaar");
          } else {
            const tab = document.querySelector('[data-main-tab="bazaar"]');
            if (tab) tab.click();
          }
          const inp = document.getElementById("bzSearchInput");
          if (inp) inp.value = query || "";
          bzLimit = 50;
          if (bzLoaded) renderBazaar();
          else loadBazaar(false);
        } else {
          if (inDropMenu) {
            window.__sbDropMenu.openSection("ah");
          } else {
            const tab = document.querySelector('[data-main-tab="ah"]');
            if (tab) tab.click();
          }
          const inp = document.getElementById("ahSearchInput");
          if (inp) inp.value = query || "";
          document.getElementById("ahTypeFilter").value = "bin";
          document.getElementById("ahSortSelect").value = "price_asc";
          ahLimit = 50;
          if (ahLoaded) renderAh();
          else loadAuctionHouse();
        }
      };
      renderWatchChips();
    })();
  