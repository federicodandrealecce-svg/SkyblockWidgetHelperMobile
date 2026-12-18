(function () {
      const SB = window.SBWidget;
      const B = SB.bridge;
      const NW_HIST_KEY = "hypixel_sb_nw_history_v1";
      const SAVED_PROFILES_KEY = "hypixel_sb_saved_profiles_v1";
      const SAVED_DRAWER_OPEN_KEY = "hypixel_sb_saved_drawer_open_v1";
      const PROFILE_IGN_CACHE_TTL_MS = 3 * 60 * 1000;
      const PROFILE_IGN_CACHE_MAX = 4;
      const profileIgnCache = new Map();

      function pruneProfileIgnCache() {
        const now = Date.now();
        for (const [k, v] of profileIgnCache.entries()) {
          if (!v || (now - v.cachedAt) >= PROFILE_IGN_CACHE_TTL_MS) {
            profileIgnCache.delete(k);
          }
        }
        while (profileIgnCache.size > PROFILE_IGN_CACHE_MAX) {
          const oldestKey = profileIgnCache.keys().next().value;
          if (oldestKey === undefined) break;
          profileIgnCache.delete(oldestKey);
        }
      }
      let savedProfiles = [];
      let savedDrawerOpen = false;
      const NW_HIST_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
      const NW_HIST_MAX_POINTS = 120;

      const MINION_SLOT_THRESHOLDS = [0, 5, 15, 30, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 350, 400, 450, 500, 550, 600, 650, 700];
      const GARDEN_LVL_XP = [0, 70, 170, 320, 570, 1070, 2070, 3570, 6070, 10070, 20070, 30070, 40070, 50070, 60070];
      const KEY_COLLECTIONS = ["REDSTONE", "COBBLESTONE", "COAL", "IRON_INGOT", "GOLD_INGOT", "DIAMOND", "LAPIS_LAZULI", "EMERALD", "OBSIDIAN", "MITHRIL_ORE", "GEMSTONE_COLLECTION", "ENDER_PEARL", "SLIME_BALL"];

      function loadNwHistory() {
        try {
          const raw = JSON.parse(localStorage.getItem(NW_HIST_KEY) || "{}");
          return (raw && typeof raw === "object") ? raw : {};
        } catch (_) { return {}; }
      }

      function saveNwHistory(hist) {
        try { localStorage.setItem(NW_HIST_KEY, JSON.stringify(hist)); } catch (_) {}
        if (window.__sbDiskState && window.__sbDiskState.sync) window.__sbDiskState.sync();
      }

      function recordNetworthSnapshot(profileId, totalNetworth) {
        if (!profileId || !Number.isFinite(totalNetworth) || totalNetworth <= 0) return;
        const hist = loadNwHistory();
        const now = Date.now();
        const cutoff = now - NW_HIST_MAX_AGE_MS;
        let arr = Array.isArray(hist[profileId]) ? hist[profileId] : [];
        arr = arr.filter((pt) => Array.isArray(pt) && pt[0] >= cutoff && pt[1] > 0);
        const last = arr[arr.length - 1];
        const minGap = 30 * 60 * 1000;
        if (last) {
          const relMove = Math.abs(totalNetworth - last[1]) / Math.max(1, last[1]);
          if ((now - last[0]) < minGap && relMove < 0.01) {
            hist[profileId] = arr;
            saveNwHistory(hist);
            return;
          }
        }
        arr.push([now, Math.round(totalNetworth)]);
        if (arr.length > NW_HIST_MAX_POINTS) arr = arr.slice(arr.length - NW_HIST_MAX_POINTS);
        hist[profileId] = arr;
        saveNwHistory(hist);
      }

      function getNwDelta(points, windowMs) {
        if (!Array.isArray(points) || points.length < 2) return null;
        const latest = points[points.length - 1];
        const targetTs = latest[0] - windowMs;
        let baseline = points[0];
        for (const pt of points) {
          if (pt[0] <= targetTs) baseline = pt;
          else break;
        }
        const diff = latest[1] - baseline[1];
        const pct = baseline[1] > 0 ? (diff / baseline[1]) * 100 : 0;
        return { diff, pct };
      }

      function renderNetworthChartSvg(points, compact = false) {
        if (!Array.isArray(points) || points.length < 2) {
          if (compact) return "";
          return `<div class="nw-chart-empty">Networth history records automatically on each profile refresh. Refresh again later to plot 24h &amp; 7d growth.</div>`;
        }
        const w = compact ? 160 : 320;
        const h = compact ? 36 : 74;
        const padX = 4;
        const padY = 6;
        const vals = points.map((p) => p[1]);
        const minV = Math.min(...vals);
        const maxV = Math.max(...vals);
        const span = Math.max(1, maxV - minV);
        const first = vals[0];
        const last = vals[vals.length - 1];
        const up = last >= first;
        const stroke = up ? "#4ade80" : "#f87171";
        const fill = up ? "rgba(74,222,128,0.14)" : "rgba(248,113,113,0.14)";
        const pts = vals.map((v, idx) => {
          const x = padX + (idx / (vals.length - 1)) * (w - padX * 2);
          const y = h - padY - ((v - minV) / span) * (h - padY * 2);
          return [x, y];
        });
        const lineStr = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
        const areaStr = `${pts[0][0].toFixed(1)},${(h - padY).toFixed(1)} ${lineStr} ${pts[pts.length - 1][0].toFixed(1)},${(h - padY).toFixed(1)}`;
        const d24 = getNwDelta(points, 24 * 60 * 60 * 1000);
        const d7 = getNwDelta(points, 7 * 24 * 60 * 60 * 1000);
        const fmtDelta = (d) => {
          if (!d) return "—";
          const sign = d.diff >= 0 ? "+" : "";
          const cls = d.diff > 0 ? "up" : d.diff < 0 ? "down" : "flat";
          return `<span class="sparkline-delta ${cls}">${sign}${formatCompact(d.diff)} (${sign}${d.pct.toFixed(1)}%)</span>`;
        };
        if (compact) {
          return `
            <div class="nw-chart-compact" title="Networth history (${points.length} snapshots): ${formatCompact(minV)} → ${formatCompact(maxV)}">
              <div class="nw-chart-compact-meta">
                <span style="font-size:0.64rem; color:var(--text-muted); text-transform:uppercase; font-weight:700;">Networth Trend</span>
                <span style="font-size:0.68rem;">7d: ${fmtDelta(d7)}</span>
              </div>
              <svg class="nw-chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
                <polygon fill="${fill}" points="${areaStr}" />
                <polyline fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${lineStr}" />
              </svg>
            </div>`;
        }
        return `
          <div class="nw-chart-card">
            <div class="nw-chart-head">
              <span class="nw-chart-title">📈 Networth History (${points.length} snapshots)</span>
              <span class="nw-chart-range">${formatCompact(minV)} – ${formatCompact(maxV)}</span>
            </div>
            <svg class="nw-chart-svg full" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
              <polygon fill="${fill}" points="${areaStr}" />
              <polyline fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${lineStr}" />
            </svg>
            <div class="nw-delta-row">
              <span>24h: ${fmtDelta(d24)}</span>
              <span>7d: ${fmtDelta(d7)}</span>
            </div>
          </div>`;
      }
      const escapeHtml = (s) => SB.escapeHtml(s);
      const showToast = (m) => SB.showToast(m);
      const fmtDurationShort = (ms) => SB.fmtDurationShort(ms);
      const saveActivities = () => B.saveActivities && B.saveActivities();
      const saveStats = () => B.saveStats && B.saveStats();
      const renderAll = () => B.renderAll && B.renderAll();

      // ==========================================
      // LIVE STAT TRACKER (HYPIXEL API v2 + NBT DECODER)
      // ==========================================
      let cachedResources = null;
      let activeStatTab = "overview";
      const profShardFilter = { query: "", status: "all", rarity: "ALL", sort: "status" }; // overview | skills | stats | networth | accessories
      const profColFilter = { query: "", status: "all", sort: "ingame" };
      const profColCatOpen = { FARMING: false, MINING: false, COMBAT: false, FORAGING: false, FISHING: false, RIFT: false, BOSS: false };
      const profPetFilter = { query: "", rarity: "ALL", status: "all", sort: "score", showDupes: true };

      const PET_RARITY_POINTS = { COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5, MYTHIC: 6 };
      const PET_RARITY_RANK = { COMMON: 0, UNCOMMON: 1, RARE: 2, EPIC: 3, LEGENDARY: 4, MYTHIC: 5 };
      const PET_RARITY_META = {
        COMMON:    { label: "Common",    short: "C", color: "#d1d5db", bg: "rgba(209, 213, 219, 0.11)", border: "rgba(209, 213, 219, 0.34)" },
        UNCOMMON:  { label: "Uncommon",  short: "U", color: "#4ade80", bg: "rgba(74, 222, 128, 0.12)",  border: "rgba(74, 222, 128, 0.38)" },
        RARE:      { label: "Rare",      short: "R", color: "#60a5fa", bg: "rgba(96, 165, 250, 0.13)",  border: "rgba(96, 165, 250, 0.42)" },
        EPIC:      { label: "Epic",      short: "E", color: "#c084fc", bg: "rgba(192, 132, 252, 0.14)", border: "rgba(192, 132, 252, 0.44)" },
        LEGENDARY: { label: "Legendary", short: "L", color: "#fbbf24", bg: "rgba(251, 191, 36, 0.14)",  border: "rgba(251, 191, 36, 0.48)" },
        MYTHIC:    { label: "Mythic",    short: "M", color: "#f472b6", bg: "rgba(244, 114, 182, 0.15)", border: "rgba(244, 114, 182, 0.48)" }
      };
      const PET_SCORE_THRESHOLDS = [
        { score: 10, mf: 1 }, { score: 25, mf: 2 }, { score: 50, mf: 3 }, { score: 75, mf: 4 },
        { score: 100, mf: 5 }, { score: 130, mf: 6 }, { score: 175, mf: 7 }, { score: 225, mf: 8 },
        { score: 275, mf: 9 }, { score: 325, mf: 10 }, { score: 375, mf: 11 }, { score: 450, mf: 12 },
        { score: 500, mf: 13 }
      ];
      const PET_SPECIAL_NAMES = {
        T_REX: "T-Rex",
        MOOSHROOM_COW: "Mooshroom Cow",
        GOLDEN_DRAGON: "Golden Dragon",
        JADE_DRAGON: "Jade Dragon",
        ENDER_DRAGON: "Ender Dragon",
        WITHER_SKELETON: "Wither Skeleton",
        BABY_YETI: "Baby Yeti",
        BLACK_CAT: "Black Cat",
        GRANDMA_WOLF: "Grandma Wolf",
        RIFT_FERRET: "Rift Ferret",
        FLYING_FISH: "Flying Fish",
        BLUE_WHALE: "Blue Whale",
        AMMONITE: "Ammonite",
        SUBZERO_WISP: "Subzero Wisp",
        MAGMA_CUBE: "Magma Cube",
        SKELETON_HORSE: "Skeleton Horse",
        ZOMBIE_HORSE: "Zombie Horse",
        PIGMAN: "Pigman",
        SPIRIT: "Spirit",
        KUUDRA: "Kuudra",
        TYRANNOSAURUS: "T-Rex",
        SPINOSAURUS: "Spinosaurus",
        GOBLIN: "Goblin",
        MITHRIL_GOLEM: "Mithril Golem",
        SNOWMAN: "Snowman",
        JERRY: "Jerry",
        ENDERMITE: "Endermite",
        MONTEZUMA: "Montezuma",
        BINGO: "Bingo"
      };
      function formatPetName(type) {
        const up = String(type || "").trim().toUpperCase();
        if (!up) return "Unknown Pet";
        if (PET_SPECIAL_NAMES[up]) return PET_SPECIAL_NAMES[up];
        return up.split("_").filter(Boolean).map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(" ");
      }
      function formatPetItemName(itemId) {
        const up = String(itemId || "").trim().toUpperCase();
        if (!up) return "";
        const stripped = up.replace(/^PET_ITEM_/, "");
        const known = {
          DWARF_TURTLE_SHELMET: "Dwarf Turtle Shelmet",
          MINOS_RELIC: "Minos Relic",
          TIER_BOOST: "Tier Boost",
          LUCKY_CLOVER: "Lucky Clover",
          EXP_SHARE: "Exp Share",
          ALL_SKILLS_BOOST_SUPER: "All Skills Super-Boost",
          ALL_SKILLS_BOOST_COMMON: "All Skills Exp Boost",
          ALL_SKILLS_BOOST_UNCOMMON: "All Skills Exp Boost (U)",
          ALL_SKILLS_BOOST_RARE: "All Skills Exp Boost (R)",
          ALL_SKILLS_BOOST_EPIC: "All Skills Exp Boost (E)",
          COMBAT_SKILL_BOOST_EPIC: "Combat Exp Boost (50%)",
          COMBAT_SKILL_BOOST_RARE: "Combat Exp Boost (40%)",
          MINING_SKILL_BOOST_EPIC: "Mining Exp Boost (50%)",
          FARMING_SKILL_BOOST_EPIC: "Farming Exp Boost (50%)",
          FORAGING_SKILL_BOOST_EPIC: "Foraging Exp Boost (50%)",
          FISHING_SKILL_BOOST_EPIC: "Fishing Exp Boost (50%)",
          TEXTBOOK: "Textbook",
          CROCHET_TIGER_PLUSHIE: "Crochet Tiger Plushie",
          ANTIQUE_REMEDIES: "Antique Remedies",
          WASHED_UP_SOUVENIR: "Washed-up Souvenir",
          REMEDIES: "Antique Remedies",
          GREEN_BANDANA: "Green Bandana",
          YELLOW_BANDANA: "Yellow Bandana",
          QUICK_CLAW: "Quick Claw",
          BUBBLEGUM: "Bubblegum",
          REAPER_GEM: "Reaper Gem",
          SPOOKY_CUPCAKE: "Spooky Cupcake",
          SERRATED_CLAWS: "Serrated Claws",
          BIGGER_TEETH: "Bigger Teeth",
          SHARPENED_CLAWS: "Sharpened Claws",
          IRON_CLAWS: "Iron Claws",
          GOLD_CLAWS: "Gold Claws",
          HARDENED_SCALES: "Hardened Scales",
          REINFORCED_SCALES: "Reinforced Scales",
          SADDLE: "Saddle",
          FLYING_PIG: "Flying Pig",
          VAMPIRE_FANG: "Vampire Fang",
          DEAD_CAT_FOOD: "Dead Cat Food",
          FOUR_EYED_FISH: "Four-Eyed Fish",
          BURNT_TEXTS: "Burnt Texts",
          RADIOACTIVE_VIAL: "Radioactive Vial"
        };
        if (known[stripped]) return known[stripped];
        if (known[up]) return known[up];
        return stripped.split("_").filter(Boolean).map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(" ");
      }
      function formatPetSkinName(skinId) {
        const up = String(skinId || "").trim().toUpperCase();
        if (!up) return "";
        return up.replace(/^PET_SKIN_/, "").split("_").filter(Boolean).map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(" ");
      }
      function buildProfilePetsSummary(rawPets, resources, ahFallbackMap, memberObj) {
        const listRaw = Array.isArray(rawPets) ? rawPets : [];
        const normalized = [];
        let totalValue = 0;
        let unsoulboundValue = 0;
        for (let idx = 0; idx < listRaw.length; idx++) {
          const pet = listRaw[idx];
          if (!pet || !pet.type) continue;
          const type = String(pet.type).toUpperCase();
          const tier = PET_RARITY_POINTS[String(pet.tier || "COMMON").toUpperCase()] ? String(pet.tier).toUpperCase() : "COMMON";
          const heldItem = pet.heldItem ? String(pet.heldItem).toUpperCase() : "";
          const tierBoosted = heldItem === "PET_ITEM_TIER_BOOST";
          const ti = NW_PET_TIER_ORDER.indexOf(tier);
          const displayTier = (tierBoosted && ti >= 0 && ti < NW_PET_TIER_ORDER.length - 1) ? NW_PET_TIER_ORDER[ti + 1] : tier;
          const lvlInfo = nwCalcPetLevelInfo({ ...pet, tier });
          const pv = calculatePetValue(pet, resources, ahFallbackMap);
          totalValue += pv.total;
          unsoulboundValue += pv.unsoulbound;
          const xpMax = Math.max(1, lvlInfo.xpMax || 1);
          const xpPct = lvlInfo.level >= lvlInfo.maxLevel ? 100 : Math.min(99, Math.floor((lvlInfo.xp / xpMax) * 100));
          const skin = pet.skin ? String(pet.skin).toUpperCase() : "";
          const candyUsed = Math.max(0, Number(pet.candyUsed || 0));
          const soulbound = Boolean(pet.soulbound) || NW_SOULBOUND_PETS.has(type);
          normalized.push({
            uid: pet.uuid || pet.uniqueId || `${type}_${idx}`,
            type,
            name: formatPetName(type),
            tier,
            displayTier,
            tierBoosted,
            level: lvlInfo.level,
            maxLevel: lvlInfo.maxLevel,
            xp: Math.round(lvlInfo.xp),
            xpMax: Math.round(lvlInfo.xpMax),
            xpPct,
            maxed: lvlInfo.level >= lvlInfo.maxLevel,
            active: Boolean(pet.active),
            heldItem,
            heldItemName: formatPetItemName(heldItem),
            skin,
            skinName: formatPetSkinName(skin),
            candyUsed,
            value: Math.round(pv.total),
            soulbound,
            basePoints: PET_RARITY_POINTS[tier] || 1,
            maxBonus: lvlInfo.level >= lvlInfo.maxLevel ? 1 : 0,
            scorePoints: 0,
            countsForScore: false,
            isDuplicate: false
          });
        }
        // Compute Pet Score per unique pet species (highest base rarity + 1 if any copy is max level)
        const byType = Object.create(null);
        for (const p of normalized) {
          if (!byType[p.type]) byType[p.type] = [];
          byType[p.type].push(p);
        }
        let petScore = 0;
        let uniqueMaxed = 0;
        const bestByType = Object.create(null);
        for (const [type, arr] of Object.entries(byType)) {
          arr.sort((a, b) =>
            (PET_RARITY_RANK[b.tier] ?? 0) - (PET_RARITY_RANK[a.tier] ?? 0) ||
            (b.level - a.level) ||
            (b.xp - a.xp) ||
            (Number(b.active) - Number(a.active)) ||
            (b.value - a.value)
          );
          const best = arr[0];
          const anyMaxed = arr.some((x) => x.maxed);
          const pts = (PET_RARITY_POINTS[best.tier] || 1) + (anyMaxed ? 1 : 0);
          petScore += pts;
          if (anyMaxed) uniqueMaxed++;
          best.countsForScore = true;
          best.scorePoints = pts;
          best.anyTypeMaxed = anyMaxed;
          for (let i = 1; i < arr.length; i++) {
            arr[i].isDuplicate = true;
            arr[i].scorePoints = 0;
          }
          bestByType[type] = {
            tier: best.tier,
            level: best.level,
            maxLevel: best.maxLevel,
            maxed: anyMaxed,
            xpPct: best.xpPct,
            points: pts
          };
        }
        let bonusMagicFind = 0;
        let nextThreshold = null;
        for (const th of PET_SCORE_THRESHOLDS) {
          if (petScore >= th.score) bonusMagicFind = th.mf;
          else if (!nextThreshold) nextThreshold = th;
        }
        const activePet = normalized.find((p) => p.active) || null;
        const rawSacrificed = memberObj?.pets_data?.pet_care?.pet_types_sacrificed || memberObj?.taming?.pet_types_sacrificed || [];
        const georgeSacrificed = Array.isArray(rawSacrificed)
          ? [...new Set(rawSacrificed.map((s) => String(s || "").trim().toUpperCase()).filter(Boolean))]
          : [];
        const autopetRules = Array.isArray(memberObj?.pets_data?.autopet?.rules)
          ? memberObj.pets_data.autopet.rules.length
          : 0;
        return {
          available: true,
          schemaVersion: 1,
          totalCount: normalized.length,
          uniqueCount: Object.keys(byType).length,
          duplicateCount: Math.max(0, normalized.length - Object.keys(byType).length),
          maxedCount: normalized.filter((p) => p.maxed).length,
          uniqueMaxed,
          heldItemCount: normalized.filter((p) => Boolean(p.heldItem)).length,
          candyCount: normalized.filter((p) => p.candyUsed > 0).length,
          skinCount: normalized.filter((p) => Boolean(p.skin)).length,
          petScore,
          bonusMagicFind,
          sbXp: petScore * 3,
          nextThreshold,
          totalValue: Math.round(totalValue),
          unsoulboundValue: Math.round(unsoulboundValue),
          activePet: activePet ? {
            type: activePet.type,
            name: activePet.name,
            tier: activePet.displayTier,
            baseTier: activePet.tier,
            level: activePet.level,
            maxLevel: activePet.maxLevel,
            heldItemName: activePet.heldItemName,
            skinName: activePet.skinName
          } : null,
          georgeSacrificed,
          autopetRules,
          bestByType,
          list: normalized
        };
      }

      const COLLECTION_CATEGORY_ORDER = ["FARMING", "MINING", "COMBAT", "FORAGING", "FISHING", "RIFT", "BOSS"];
      const COLLECTION_CATEGORY_META = {
        FARMING:  { label: "Farming",  icon: "🌾", color: "#facc15", bg: "rgba(250, 204, 21, 0.14)",  border: "rgba(250, 204, 21, 0.42)" },
        MINING:   { label: "Mining",   icon: "⛏",  color: "#38bdf8", bg: "rgba(56, 189, 248, 0.14)",  border: "rgba(56, 189, 248, 0.42)" },
        COMBAT:   { label: "Combat",   icon: "⚔",  color: "#ef4444", bg: "rgba(239, 68, 68, 0.14)",   border: "rgba(239, 68, 68, 0.42)" },
        FORAGING: { label: "Foraging", icon: "🪓", color: "#22c55e", bg: "rgba(34, 197, 94, 0.14)",   border: "rgba(34, 197, 94, 0.42)" },
        FISHING:  { label: "Fishing",  icon: "🎣", color: "#60a5fa", bg: "rgba(96, 165, 250, 0.14)",  border: "rgba(96, 165, 250, 0.42)" },
        RIFT:     { label: "Rift",     icon: "🌀", color: "#c084fc", bg: "rgba(192, 132, 252, 0.14)", border: "rgba(192, 132, 252, 0.42)" },
        BOSS:     { label: "Boss",     icon: "💀", color: "#fb923c", bg: "rgba(251, 146, 60, 0.14)",  border: "rgba(251, 146, 60, 0.42)" }
      };
      const BOSS_COLLECTION_DEFS = [
        { id: "BOSS_BONZO",     floor: "1", name: "Bonzo",         tiers: [25, 50, 100, 150, 250, 1000],        unlocks: ["Bonzo's Staff", "Bonzo's Mask", "Balloon Snake", "Red Nose", "Golden Bonzo Head", "Diamond Bonzo Head"] },
        { id: "BOSS_SCARF",     floor: "2", name: "Scarf",         tiers: [25, 50, 100, 150, 250, 1000],        unlocks: ["Scarf's Studies", "Adaptive Blade", "Red Scarf", "Adaptive Boots", "Golden Scarf Head", "Diamond Scarf Head"] },
        { id: "BOSS_PROFESSOR", floor: "3", name: "The Professor", tiers: [25, 50, 100, 150, 250, 1000],        unlocks: ["Adaptive Leggings", "Adaptive Chestplate", "Adaptive Helmet", "Suspicious Vial", "Golden Professor Head", "Diamond Professor Head"] },
        { id: "BOSS_THORN",     floor: "4", name: "Thorn",         tiers: [50, 100, 150, 250, 400, 1000],       unlocks: ["Spirit Boots", "Spirit Bow", "Spirit Wing", "Spirit Bone", "Golden Thorn Head", "Diamond Thorn Head"] },
        { id: "BOSS_LIVID",     floor: "5", name: "Livid",         tiers: [50, 100, 150, 250, 500, 750, 1000],  unlocks: ["Last Breath", "Livid Dagger", "Shadow Fury", "Recombobulator 3000", "Golden Livid Head", "Master Star / Chestplate", "Diamond Livid Head"] },
        { id: "BOSS_SADAN",     floor: "6", name: "Sadan",         tiers: [50, 100, 150, 250, 500, 750, 1000],  unlocks: ["Necromancer Lord Boots", "Necromancer Sword", "Giant's Sword", "Precursor Eye", "Golden Sadan Head", "Sadan's Brooch", "Diamond Sadan Head"] },
        { id: "BOSS_NECRON",    floor: "7", name: "Necron",        tiers: [50, 100, 150, 250, 500, 750, 1000],  unlocks: ["Wither Cloak Sword", "Wither Boots", "Wither Leggings", "Wither Helmet", "Golden Necron Head", "Wither Chestplate", "Diamond Necron Head"] }
      ];
      function toRomanTier(n) {
        const num = Math.max(0, Math.floor(Number(n) || 0));
        if (num <= 0) return "0";
        const vals = [[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];
        let rem = num, out = "";
        for (const [v, sym] of vals) {
          while (rem >= v) { out += sym; rem -= v; }
        }
        return out;
      }
      function fmtColAmount(n) {
        const v = Number(n || 0);
        if (!Number.isFinite(v) || v <= 0) return "0";
        if (v >= 1e9) return (v / 1e9).toFixed(2).replace(/\.00$/, "") + "B";
        if (v >= 1e6) return (v / 1e6).toFixed(2).replace(/\.00$/, "") + "M";
        if (v >= 1e4) return (v / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
        return Math.round(v).toLocaleString();
      }

      const SKILL_COLORS = {
        combat:       { color: "#ef4444", bg: "rgba(239, 68, 68, 0.15)",   border: "rgba(239, 68, 68, 0.45)" },
        mining:       { color: "#38bdf8", bg: "rgba(56, 189, 248, 0.15)",  border: "rgba(56, 189, 248, 0.45)" },
        farming:      { color: "#facc15", bg: "rgba(250, 204, 21, 0.15)",  border: "rgba(250, 204, 21, 0.45)" },
        foraging:     { color: "#22c55e", bg: "rgba(34, 197, 94, 0.15)",   border: "rgba(34, 197, 94, 0.45)" },
        fishing:      { color: "#60a5fa", bg: "rgba(96, 165, 250, 0.15)",  border: "rgba(96, 165, 250, 0.45)" },
        enchanting:   { color: "#a78bfa", bg: "rgba(167, 139, 250, 0.15)", border: "rgba(167, 139, 250, 0.45)" },
        alchemy:      { color: "#e879f9", bg: "rgba(232, 121, 249, 0.15)", border: "rgba(232, 121, 249, 0.45)" },
        taming:       { color: "#fb923c", bg: "rgba(251, 146, 60, 0.15)",  border: "rgba(251, 146, 60, 0.45)" },
        carpentry:    { color: "#d97706", bg: "rgba(217, 119, 6, 0.16)",   border: "rgba(217, 119, 6, 0.48)" },
        hunting:      { color: "#2dd4bf", bg: "rgba(45, 212, 191, 0.15)",  border: "rgba(45, 212, 191, 0.45)" },
        runecrafting: { color: "#818cf8", bg: "rgba(129, 140, 248, 0.15)", border: "rgba(129, 140, 248, 0.45)" },
        social:       { color: "#fb7185", bg: "rgba(251, 113, 133, 0.15)", border: "rgba(251, 113, 133, 0.45)" }
      };

      function getSkillTheme(skillKey) {
        return SKILL_COLORS[skillKey] || { color: "var(--sb-gold)", bg: "var(--sb-gold-dim)", border: "var(--border)" };
      }

      const STAT_THEMES = {
        Health: {
          color: "#ef4444", bg: "rgba(239, 68, 68, 0.15)", border: "rgba(239, 68, 68, 0.45)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`
        },
        Defense: {
          color: "#22c55e", bg: "rgba(34, 197, 94, 0.15)", border: "rgba(34, 197, 94, 0.45)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`
        },
        Strength: {
          color: "#fb7185", bg: "rgba(251, 113, 133, 0.15)", border: "rgba(251, 113, 133, 0.45)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/></svg>`
        },
        "Crit Chance": {
          color: "#38bdf8", bg: "rgba(56, 189, 248, 0.15)", border: "rgba(56, 189, 248, 0.45)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg>`
        },
        "Crit Damage": {
          color: "#818cf8", bg: "rgba(129, 140, 248, 0.15)", border: "rgba(129, 140, 248, 0.45)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`
        },
        Intelligence: {
          color: "#06b6d4", bg: "rgba(6, 182, 212, 0.15)", border: "rgba(6, 182, 212, 0.45)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a7 7 0 0 1 4 12.74V17a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-2.26A7 7 0 0 1 12 2z"/><line x1="9" y1="21" x2="15" y2="21"/></svg>`
        },
        Speed: {
          color: "#e2e8f0", bg: "rgba(226, 232, 240, 0.12)", border: "rgba(226, 232, 240, 0.38)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M17.7 7.7A2.5 2.5 0 1 1 19.5 12H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>`
        },
        "Magic Find": {
          color: "#2dd4bf", bg: "rgba(45, 212, 191, 0.15)", border: "rgba(45, 212, 191, 0.45)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z"/></svg>`
        },
        "Foraging Fortune": {
          color: "#10b981", bg: "rgba(16, 185, 129, 0.15)", border: "rgba(16, 185, 129, 0.45)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-7"/><path d="M12 2 5 11h4l-3 6h12l-3-6h4L12 2z"/></svg>`
        },
        "Mining Fortune": {
          color: "#ffaa00", bg: "rgba(255, 170, 0, 0.15)", border: "rgba(255, 170, 0, 0.45)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.5 19 10l-9 9-4.5-4.5 9-9z"/><path d="M3 21l4-4"/><path d="M16 4l4 4"/></svg>`
        },
        "Farming Fortune": {
          color: "#facc15", bg: "rgba(250, 204, 21, 0.15)", border: "rgba(250, 204, 21, 0.45)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22V12"/><path d="M12 12C12 7 7 4 3 5c0 4 3 8 9 7z"/><path d="M12 12c0-5 5-8 9-7 0 4-3 8-9 7z"/></svg>`
        }
      };

      // Heart of the Mountain (HOTM) & Heart of the Forest (HOTF) Tree Definitions & Visualizer (v4.9.4)
      const treeDrawerOpen = { hotm: false, hotf: false };
      const skillTreeTipRegistry = new Map();
      let skillTreeTooltipEl = null;
      let skillTreeTooltipBound = false;
      let activeSkillTreeTipKey = "";

      const SKILL_TREE_CURRENCIES = {
        mithril:  { label: "Mithril Powder",  short: "Mithril",  color: "#4ade80", bg: "rgba(74, 222, 128, 0.14)",  border: "rgba(74, 222, 128, 0.36)" },
        gemstone: { label: "Gemstone Powder", short: "Gemstone", color: "#f472b6", bg: "rgba(244, 114, 182, 0.14)", border: "rgba(244, 114, 182, 0.36)" },
        glacite:  { label: "Glacite Powder",  short: "Glacite",  color: "#38bdf8", bg: "rgba(56, 189, 248, 0.14)",  border: "rgba(56, 189, 248, 0.36)" },
        forest:   { label: "Forest Whispers", short: "Forest",   color: "#34d399", bg: "rgba(52, 211, 153, 0.14)",  border: "rgba(52, 211, 153, 0.36)" },
        desert:   { label: "Desert Whispers", short: "Desert",   color: "#fbbf24", bg: "rgba(251, 191, 36, 0.14)",  border: "rgba(251, 191, 36, 0.36)" },
        token:    { label: "Token Unlock",    short: "Token",    color: "#facc15", bg: "rgba(250, 204, 21, 0.14)",  border: "rgba(250, 204, 21, 0.36)" },
        mixed:    { label: "Permanent Core",  short: "Mixed",    color: "#fde047", bg: "rgba(250, 204, 21, 0.15)",  border: "rgba(250, 204, 21, 0.42)" }
      };

      const HOTM_TREE_SCHEMA = {
        id: "hotm",
        title: "Heart of the Mountain",
        tierLabel: "HOTM",
        tokenLabel: "Token of the Mountain",
        maxTier: 10,
        accent: "#4ade80",
        currencies: ["mithril", "gemstone", "glacite"],
        rows: [
          { tier: 1, currency: "mithril", nodes: [
            { col: 3, key: "mining_speed", name: "Mining Speed", max: 50, currency: "mithril", cost: { type: "pow", exp: 3.0 }, desc: "Grants +20 Mining Speed per level (up to +1,000)." }
          ]},
          { tier: 2, currency: "mithril", nodes: [
            { col: 1, key: "mining_speed_boost", name: "Speed Boost", max: 1, kind: "ability", currency: "token", desc: "Pickaxe Ability: Grants +200%–300% Mining Speed for 10–20s (120s cooldown)." },
            { col: 2, key: "precision_mining", name: "Precision Mining", max: 1, currency: "token", desc: "Looking at particles spawned while mining grants +30% Mining Speed." },
            { col: 3, key: "mining_fortune", name: "Mining Fortune", max: 50, currency: "mithril", cost: { type: "pow", exp: 3.05 }, desc: "Grants +2 Mining Fortune per level (up to +100)." },
            { col: 4, key: "titanium_insanium", name: "Titanium Insanium", max: 50, currency: "mithril", cost: { type: "pow", exp: 3.1 }, desc: "Grants +2% (+0.1%/lvl) chance to convert Mithril into Titanium when mined." },
            { col: 5, key: "pickobulus", name: "Pickobulus", max: 1, kind: "ability", currency: "token", desc: "Pickaxe Ability: Throw your pickaxe to mine ores in a 2–3 block radius (40–60s cooldown)." }
          ]},
          { tier: 3, currency: "mithril", nodes: [
            { col: 1, key: "luck_of_the_cave", name: "Luck of Cave", max: 45, currency: "mithril", cost: { type: "pow", exp: 3.07 }, desc: "Increases the chance to trigger rare Dwarven Mines events (+5% + 1%/lvl)." },
            { col: 3, key: "efficient_miner", name: "Efficient Miner", max: 100, currency: "mithril", cost: { type: "pow", exp: 2.6 }, desc: "Grants +3 Mining Spread per level (up to +300) when mining ores." },
            { col: 5, key: "forge_time", aliases: ["quick_forge"], name: "Quick Forge", max: 20, currency: "mithril", cost: { type: "pow", exp: 3.2 }, desc: "Decreases Dwarven Forge times by 10.5%–30% (max 30% at Level 20)." }
          ]},
          { tier: 4, currency: "gemstone", nodes: [
            { col: 0, key: "sky_mall", name: "Sky Mall", max: 1, currency: "token", desc: "Grants a rotating daily mining buff every SkyBlock day." },
            { col: 1, key: "old_school", name: "Old-School", max: 20, currency: "gemstone", cost: { type: "pow", exp: 4.0 }, desc: "Grants +5 Ore Fortune per level (up to +100)." },
            { col: 2, key: "professional", name: "Professional", max: 140, currency: "gemstone", cost: { type: "pow", exp: 2.3 }, desc: "Grants +50 (+5/lvl) Mining Speed when mining Gemstones." },
            { col: 3, key: "mole", name: "Mole", max: 200, currency: "gemstone", cost: { type: "pow", exp: 2.17883 }, desc: "Grants +50 (+5/lvl) Mining Spread when mining Hard Stone." },
            { col: 4, key: "gem_lover", name: "Gem Lover", max: 20, currency: "gemstone", cost: { type: "pow", exp: 4.0 }, desc: "Grants +20 (+4/lvl) Gemstone Fortune." },
            { col: 5, key: "seasoned_mineman", name: "Seasoned Mineman", max: 100, currency: "gemstone", cost: { type: "pow", exp: 2.3 }, desc: "Grants +5 (+0.1/lvl) Mining Wisdom." },
            { col: 6, key: "front_loaded", name: "Front Loaded", max: 1, currency: "token", desc: "Grants +250 Mining Speed, +150 Mining Fortune, and 3x Base Powder on your first 2,500 ores mined each day." }
          ]},
          { tier: 5, currency: "gemstone", nodes: [
            { col: 1, key: "daily_grind", name: "Daily Grind", max: 100, currency: "gemstone", cost: { type: "linear", base: 200, step: 18 }, desc: "Grants bonus Powder on your first daily commission (+50/lvl, doubled in Crystal Hollows & Glacite Tunnels)." },
            { col: 3, key: "special_0", aliases: ["core_of_the_mountain", "cotm"], name: "Core of Mountain", max: 10, kind: "special", currency: "mixed", permanent: true, cost: { type: "table", levels: { 2: { mithril: 50000 }, 3: { mithril: 100000 }, 4: { gemstone: 200000 }, 5: { gemstone: 300000 }, 6: { gemstone: 400000 }, 7: { gemstone: 500000 }, 8: { glacite: 750000 }, 9: { glacite: 1000000 }, 10: { glacite: 1250000 } } }, desc: "Permanent upgrade (not refunded on reset). Grants Tokens of the Mountain, Pickaxe Ability levels, Forge Slots, Commission Slots, and Powder bonuses." },
            { col: 5, key: "daily_powder", name: "Daily Powder", max: 100, currency: "gemstone", cost: { type: "linear", base: 200, step: 18 }, desc: "Grants bonus Powder on your first ore mined each day (+400 + 36/lvl)." }
          ]},
          { tier: 6, currency: "gemstone", nodes: [
            { col: 0, key: "anomalous_desire", name: "Anomalous Desire", max: 1, kind: "ability", currency: "token", desc: "Pickaxe Ability: Increases chance to trigger rare occurrences by +30%–50% for 30s." },
            { col: 1, key: "blockhead", name: "Blockhead", max: 20, currency: "gemstone", cost: { type: "pow", exp: 4.0 }, desc: "Grants +5 Block Fortune per level (up to +100)." },
            { col: 2, key: "subterranean_fisher", name: "Subterr. Fisher", max: 40, currency: "gemstone", cost: { type: "pow", exp: 3.07 }, desc: "Grants +5 (+0.5/lvl) Fishing Speed and +1 (+0.1/lvl) Sea Creature Chance on Mining Islands." },
            { col: 3, key: "keep_it_cool", name: "Keep It Cool", max: 50, currency: "gemstone", cost: { type: "pow", exp: 3.07 }, desc: "Grants +0.4 Heat Resistance per level (up to +20) in the Magma Fields." },
            { col: 4, key: "lonesome_miner", name: "Lonesome Miner", max: 45, currency: "gemstone", cost: { type: "pow", exp: 3.07 }, desc: "Increases Combat Stats by +5% (+0.5%/lvl) while on Mining Islands." },
            { col: 5, key: "great_explorer", name: "Great Explorer", max: 20, currency: "gemstone", cost: { type: "pow", exp: 4.0 }, desc: "Increases chance to find Treasure Chests in Crystal Hollows (+20% + 4%/lvl) and reduces locks needed." },
            { col: 6, key: "maniac_miner", name: "Maniac Miner", max: 1, kind: "ability", currency: "token", desc: "Pickaxe Ability: Consumes all Mana to grant +1 Mining Speed per Mana consumed for 10–20s." }
          ]},
          { tier: 7, currency: "gemstone", nodes: [
            { col: 1, key: "speedy_mineman", name: "Speedy Mineman", max: 50, currency: "gemstone", cost: { type: "pow", exp: 3.2 }, desc: "Grants +40 Mining Speed per level (up to +2,000)." },
            { col: 3, key: "powder_buff", name: "Powder Buff", max: 50, currency: "gemstone", cost: { type: "pow", exp: 3.2 }, desc: "Grants +1% more Mithril & Gemstone Powder from all sources per level (up to +50%)." },
            { col: 5, key: "fortunate_mineman", name: "Fortunate Mineman", max: 50, currency: "gemstone", cost: { type: "pow", exp: 3.2 }, desc: "Grants +3 Mining Fortune per level (up to +150)." }
          ]},
          { tier: 8, currency: "glacite", nodes: [
            { col: 0, key: "miners_blessing", name: "Miner's Blessing", max: 1, currency: "token", desc: "Grants +30 Magic Find on Mining Islands." },
            { col: 1, key: "no_stone_unturned", name: "No Stone Unturned", max: 50, currency: "glacite", cost: { type: "pow", exp: 3.05 }, desc: "Increases chance to find Suspicious Scrap while mining in Glacite Mineshafts (+0.5%/lvl)." },
            { col: 2, key: "strong_arm", name: "Strong Arm", max: 100, currency: "glacite", cost: { type: "pow", exp: 2.3 }, desc: "Grants +5 Mining Speed per level (up to +500) when mining Tungsten or Umber." },
            { col: 3, key: "steady_hand", name: "Steady Hand", max: 100, currency: "glacite", cost: { type: "pow", exp: 2.6 }, desc: "Grants +0.1 Gemstone Spread per level (up to +10) inside Glacite Mineshafts." },
            { col: 4, key: "warm_hearted", name: "Warm Hearted", max: 50, currency: "glacite", cost: { type: "pow", exp: 3.1 }, desc: "Grants +0.2 Cold Resistance per level (up to +10) in Glacite Tunnels & Mineshafts." },
            { col: 5, key: "surveyor", name: "Surveyor", max: 20, currency: "glacite", cost: { type: "pow", exp: 4.0 }, desc: "Increases chance to spawn a Glacite Mineshaft by +0.75% per level (up to +15%)." },
            { col: 6, key: "mineshaft_mayhem", name: "Mineshaft Mayhem", max: 1, currency: "token", desc: "Grants a random powerful buff every time you enter a Glacite Mineshaft." }
          ]},
          { tier: 9, currency: "glacite", nodes: [
            { col: 1, key: "metal_head", name: "Metal Head", max: 20, currency: "glacite", cost: { type: "pow", exp: 4.0 }, desc: "Grants +5 Dwarven Metal Fortune per level (up to +100)." },
            { col: 3, key: "rags_to_riches", name: "Rags to Riches", max: 50, currency: "glacite", cost: { type: "pow", exp: 3.05 }, desc: "Grants +4 Mining Fortune per level (up to +200) inside Glacite Mineshafts." },
            { col: 5, key: "eager_adventurer", name: "Eager Adventurer", max: 100, currency: "glacite", cost: { type: "pow", exp: 2.3 }, desc: "Grants +2 Mining Speed per level (up to +200) inside Glacite Mineshafts." }
          ]},
          { tier: 10, currency: "glacite", nodes: [
            { col: 0, key: "gemstone_infusion", name: "Gemstone Infusion", max: 1, kind: "ability", currency: "token", desc: "Pickaxe Ability: Increases effectiveness of Gemstones on your drill/pickaxe by +100% for 16–20s." },
            { col: 1, key: "crystalline", name: "Crystalline", max: 50, currency: "glacite", cost: { type: "pow", exp: 3.3 }, desc: "Increases chance to find higher-tier Gemstones from corpses & mineshafts (+0.5%/lvl)." },
            { col: 2, key: "gifts_from_the_departed", name: "Gifts Departed", max: 100, currency: "glacite", cost: { type: "pow", exp: 2.45 }, desc: "Grants +0.2% chance per level (up to +20%) for extra loot from Frozen Corpses." },
            { col: 3, key: "mining_master", name: "Mining Master", max: 10, currency: "glacite", cost: { type: "pow", exp: 5.0, offset: 7 }, desc: "Grants +0.1 Pristine per level (up to +1.0)." },
            { col: 4, key: "dead_mans_chest", name: "Dead Man's Chest", max: 50, currency: "glacite", cost: { type: "pow", exp: 3.2 }, desc: "Grants +1% chance per level (up to +50%) to spawn an extra Frozen Corpse in Mineshafts." },
            { col: 5, key: "vanguard_seeker", name: "Vanguard Seeker", max: 50, currency: "glacite", cost: { type: "pow", exp: 3.1 }, desc: "Increases chance to discover a Vanguard Mineshaft by +1% per level (up to +50%)." },
            { col: 6, key: "sheer_force", name: "Sheer Force", max: 1, kind: "ability", currency: "token", desc: "Pickaxe Ability: Grants +200 Mining Spread for 16–20s (120s cooldown)." }
          ]}
        ]
      };

      // 8-Tier Torrhus Canyon Heart of the Forest (SkyBlock 0.27):
      // Tiers 1-3 use Forest Whispers; Tiers 4-8 use Desert Whispers.
      const HOTF_TREE_SCHEMA = {
        id: "hotf",
        title: "Heart of the Forest",
        tierLabel: "HOTF",
        tokenLabel: "Token of the Forest",
        maxTier: 8,
        accent: "#34d399",
        currencies: ["forest", "desert"],
        footnote: "Half Empty & Half Full (T7) are mutually exclusive; Full Tree ceiling includes all perks + permanent Center of the Forest.",
        rows: [
          { tier: 1, currency: "forest", nodes: [
            { col: 3, key: "sweep", name: "Sweep", max: 50, currency: "forest", cost: { type: "pow", exp: 3.0 }, desc: "Grants +1 Sweep per level (up to +50) while chopping trees." }
          ]},
          { tier: 2, currency: "forest", nodes: [
            { col: 1, key: "damage_boost", name: "Damage Boost", max: 1, kind: "ability", currency: "token", desc: "Axe Ability: Temporarily boosts melee & axe damage on Foraging Islands." },
            { col: 2, key: "luck_of_the_forest", name: "Luck of Forest", max: 40, currency: "forest", cost: { type: "pow", exp: 3.07 }, desc: "Increases the chance to trigger rare Forest & Galatea events." },
            { col: 3, key: "foraging_fortune", name: "Foraging Fortune", max: 50, currency: "forest", cost: { type: "pow", exp: 3.05 }, desc: "Grants +3 Foraging Fortune per level (up to +150)." },
            { col: 4, key: "collector", name: "Collector", max: 50, currency: "forest", cost: { type: "pow", exp: 2.9 }, desc: "Grants bonus Forest & Desert Whispers and extra loot from Tree Gifts." },
            { col: 5, key: "axe_toss", name: "Axe Toss", max: 1, kind: "ability", currency: "token", desc: "Axe Ability: Throw your axe forward to chop logs and strike mobs along its path." }
          ]},
          { tier: 3, currency: "forest", nodes: [
            { col: 1, key: "deep_waters", name: "Deep Waters", max: 50, currency: "forest", cost: { type: "pow", exp: 2.9 }, desc: "Increases Fishing Speed and Sea Creature Chance in Galatea waters." },
            { col: 3, key: "hunters_luck", name: "Hunter's Luck", max: 50, currency: "forest", cost: { type: "pow", exp: 3.2 }, desc: "Grants bonus Hunter Fortune and improved critter & shard capture rates." },
            { col: 5, key: "galateas_might", name: "Galatea's Might", max: 50, currency: "forest", cost: { type: "pow", exp: 3.2 }, desc: "Increases combat & foraging effectiveness across Galatea and Torrhus Canyon." }
          ]},
          { tier: 4, currency: "desert", nodes: [
            { col: 0, key: "lottery", name: "Lottery", max: 1, currency: "token", desc: "Grants a rotating daily foraging buff every SkyBlock day." },
            { col: 1, key: "foraging_madness", name: "Foraging Madness", max: 1, currency: "token", desc: "Grants +50 Foraging Fortune and +5 Sweep on Foraging Islands." },
            { col: 2, key: "iron_lungs", name: "Iron Lungs", max: 50, currency: "desert", cost: { type: "pow", exp: 2.9, round: true }, desc: "Grants +1 Pressure Resistance per level (up to +50) in deep waters." },
            { col: 3, key: "250_gifts", aliases: ["two_hundred_fifty_gifts", "gifts_250"], name: "250 Gifts", max: 40, currency: "desert", cost: { type: "pow", exp: 3.07 }, desc: "Grants +1% extra loot and bonus whispers on your first 250 Tree Gifts each day." },
            { col: 4, key: "daily_wishes", name: "Daily Wishes", max: 100, currency: "desert", cost: { type: "linear", base: 200, step: 18 }, desc: "Grants bonus Forest & Desert Whispers on your first daily foraging activity." },
            { col: 5, key: "early_bird", name: "Early Bird", max: 1, currency: "token", desc: "Grants extra Sweep and Foraging Fortune on your first logs chopped each SkyBlock day." },
            { col: 6, key: "precision_cutting", name: "Precision Cutting", max: 1, currency: "token", desc: "Focusing on tree weak-spots boosts Sweep and log drops while chopping." }
          ]},
          { tier: 5, currency: "desert", nodes: [
            { col: 1, key: "tree_whisperer", name: "Tree Whisperer", max: 1, currency: "token", desc: "Increases Forest & Desert Whispers earned from chopping trees and Tree Gifts." },
            { col: 3, key: "center_of_the_forest", aliases: ["center_of_forest", "centre_of_the_forest", "cotf", "special_0"], name: "Center of Forest", max: 5, kind: "special", currency: "mixed", permanent: true, cost: { type: "table", levels: { 2: { forest: 50000 }, 3: { forest: 100000 }, 4: { desert: 200000 }, 5: { desert: 300000 } } }, desc: "Permanent upgrade (not refunded on reset). Grants Tokens of the Forest, Axe Ability upgrades, and Whisper bonuses." },
            { col: 5, key: "free_trial", name: "Free Trial", max: 1, currency: "token", desc: "Grants a free bonus perk boost and reduced cooldown benefits on Foraging Islands." }
          ]},
          { tier: 6, currency: "desert", nodes: [
            { col: 0, key: "homing_axe", name: "Homing Axe", max: 1, kind: "ability", currency: "token", desc: "Axe Ability: Throws an axe that homes onto nearby trees and targets." },
            { col: 1, key: "forest_fisher", name: "Forest Fisher", max: 40, currency: "desert", cost: { type: "pow", exp: 3.07 }, desc: "Boosts Fishing Speed and Sea Creature Chance while fishing on Foraging Islands." },
            { col: 2, key: "strength_boost", name: "Strength Boost", max: 50, currency: "desert", cost: { type: "pow", exp: 3.1 }, desc: "Grants +2 Strength per level (up to +100) on Foraging Islands." },
            { col: 3, key: "starlyn_supreme", aliases: ["starlyn_prize", "bonus_gift"], name: "Starlyn Supreme", max: 100, currency: "desert", cost: { type: "pow", exp: 2.6 }, desc: "Increases Starlyn Contest points and bonus Tree Gift rewards." },
            { col: 4, key: "speed_boost", name: "Speed Boost", max: 50, currency: "desert", cost: { type: "pow", exp: 3.1 }, desc: "Grants +1 Speed per level (up to +50) on Foraging Islands." },
            { col: 5, key: "efficient_forager", name: "Efficient Forager", max: 100, currency: "desert", cost: { type: "pow", exp: 2.6 }, desc: "Grants +0.1 Foraging Wisdom per level (up to +10)." },
            { col: 6, key: "maniac_slicer", name: "Maniac Slicer", max: 1, kind: "ability", currency: "token", desc: "Axe Ability: Consumes Mana to surge Sweep and chopping speed (scales with Center of the Forest)." }
          ]},
          { tier: 7, currency: "desert", nodes: [
            { col: 1, key: "half_empty", name: "Half Empty", max: 25, currency: "desert", cost: { type: "pow", exp: 4.1 }, exclusiveGroup: "half_glass", desc: "Boosts Foraging Fortune & Sweep as remaining tree logs drop. (Mutually exclusive with Half Full.)" },
            { col: 3, key: "ricochet", name: "Ricochet", max: 10, currency: "desert", cost: { type: "pow", exp: 5.5 }, desc: "Grants a chance for axe swings and throws to ricochet to adjacent logs." },
            { col: 5, key: "half_full", name: "Half Full", max: 25, currency: "desert", cost: { type: "pow", exp: 4.1 }, exclusiveGroup: "half_glass", desc: "Boosts Foraging Fortune & Sweep when a tree has high remaining logs. (Mutually exclusive with Half Empty.)" }
          ]},
          { tier: 8, currency: "desert", nodes: [
            { col: 0, key: "monster_hunter", name: "Monster Hunter", max: 1, currency: "token", desc: "Increases Magic Find and combat loot against Foraging Island monsters & critters." },
            { col: 1, key: "forest_speed", name: "Forest Speed", max: 50, currency: "desert", cost: { type: "pow", exp: 3.4 }, desc: "Grants high-tier Speed and chopping velocity bonuses across Foraging Islands." },
            { col: 2, key: "essence_fortune", name: "Essence Fortune", max: 50, currency: "desert", cost: { type: "pow", exp: 3.2 }, desc: "Grants bonus Forest Essence from chopping trees and Tree Gifts." },
            { col: 3, key: "timber", name: "Timber", max: 10, currency: "desert", cost: { type: "pow", exp: 5.0, offset: 7 }, desc: "Grants +1 Sweep & major multi-log felling power per level." },
            { col: 4, key: "two_for_one", aliases: ["two-for-one", "two_for_1"], name: "Two-for-one", max: 100, currency: "desert", cost: { type: "pow", exp: 2.45 }, desc: "Grants a chance to earn double Tree Gifts and bonus log drops." },
            { col: 5, key: "forest_strength", name: "Forest Strength", max: 50, currency: "desert", cost: { type: "pow", exp: 3.4 }, desc: "Grants high-tier Strength bonuses across Galatea and Torrhus Canyon." },
            { col: 6, key: "beekeeper", name: "Beekeeper", max: 1, currency: "token", desc: "Boosts critter & bee/safari rewards across Torrhus Canyon." }
          ]}
        ]
      };

      function resolveSkillTreeNodeLevel(nodeDef, nodeMap) {
        if (!nodeMap || typeof nodeMap !== "object") return 0;
        const keys = [nodeDef.key, ...(nodeDef.aliases || [])];
        for (const k of keys) {
          if (Object.prototype.hasOwnProperty.call(nodeMap, k)) {
            const val = Number(nodeMap[k] || 0);
            if (Number.isFinite(val)) return val;
          }
          const upper = String(k).toUpperCase();
          if (Object.prototype.hasOwnProperty.call(nodeMap, upper)) {
            const val = Number(nodeMap[upper] || 0);
            if (Number.isFinite(val)) return val;
          }
        }
        return 0;
      }

      function getSingleLevelUpgradeCost(nodeDef, nextLvl) {
        const spec = nodeDef.cost;
        if (!spec || nextLvl < 2 || nextLvl > nodeDef.max) return null;
        if (spec.type === "table") {
          return spec.levels && spec.levels[nextLvl] ? spec.levels[nextLvl] : null;
        }
        const curKey = nodeDef.currency;
        if (!curKey || curKey === "token") return null;
        let amt = 0;
        if (spec.type === "pow") {
          const offset = spec.offset !== undefined ? spec.offset : 1;
          const raw = Math.pow(nextLvl + offset, spec.exp);
          amt = spec.round ? Math.round(raw) : Math.floor(raw);
        } else if (spec.type === "linear") {
          amt = Math.floor((spec.base || 0) + (spec.step || 0) * nextLvl);
        }
        return amt > 0 ? { [curKey]: amt } : null;
      }

      function addCurrencyMap(target, delta) {
        if (!delta) return;
        for (const [k, v] of Object.entries(delta)) {
          if (v > 0) target[k] = (target[k] || 0) + v;
        }
      }

      function calcSkillNodeCosts(nodeDef, rawLvl) {
        const curLvl = Math.max(0, Math.min(nodeDef.max, Math.floor(Number(rawLvl || 0))));
        const remainingMap = {};
        const totalMap = {};
        let nextCostMap = null;
        const hasUpgradeCost = Boolean(nodeDef.cost && nodeDef.max > 1);
        if (hasUpgradeCost) {
          for (let nl = 2; nl <= nodeDef.max; nl++) {
            const cMap = getSingleLevelUpgradeCost(nodeDef, nl);
            if (!cMap) continue;
            addCurrencyMap(totalMap, cMap);
            if (nl > curLvl) {
              addCurrencyMap(remainingMap, cMap);
              if (!nextCostMap && curLvl >= 1 && nl === curLvl + 1) {
                nextCostMap = cMap;
              }
            }
          }
        }
        const totalRemaining = Object.values(remainingMap).reduce((a, b) => a + b, 0);
        const totalMax = Object.values(totalMap).reduce((a, b) => a + b, 0);
        return {
          curLvl,
          hasUpgradeCost,
          remainingMap,
          totalMap,
          nextCostMap,
          totalRemaining,
          totalMax,
          nextIsToken: curLvl === 0 && !nodeDef.permanent
        };
      }

      function calcSkillTreeSummary(schema, treeData) {
        const nodeMap = (treeData?.nodes && typeof treeData.nodes === "object") ? treeData.nodes : {};
        const hasNodeData = Object.keys(nodeMap).length > 0;
        const allRemaining = {};
        const unlockedRemaining = {};
        const allMaxTotals = {};
        for (const c of (schema.currencies || [])) {
          allRemaining[c] = 0;
          unlockedRemaining[c] = 0;
          allMaxTotals[c] = 0;
        }
        let totalPerks = 0;
        let unlockedPerks = 0;
        let maxedPerks = 0;
        let upgradeableUnlocked = 0;
        for (const row of schema.rows) {
          for (const nd of row.nodes) {
            totalPerks++;
            const lvl = resolveSkillTreeNodeLevel(nd, nodeMap);
            const isUnlocked = lvl > 0;
            const isMaxed = isUnlocked && lvl >= nd.max;
            if (isUnlocked) unlockedPerks++;
            if (isMaxed) maxedPerks++;
            const costInfo = calcSkillNodeCosts(nd, lvl);
            addCurrencyMap(allMaxTotals, costInfo.totalMap);
            addCurrencyMap(allRemaining, costInfo.remainingMap);
            if (isUnlocked && costInfo.hasUpgradeCost) {
              upgradeableUnlocked++;
              addCurrencyMap(unlockedRemaining, costInfo.remainingMap);
            }
          }
        }
        return {
          hasNodeData,
          totalPerks,
          unlockedPerks,
          maxedPerks,
          upgradeableUnlocked,
          allRemaining,
          unlockedRemaining,
          allMaxTotals
        };
      }

      function formatCurrencyPillsHtml(schema, amountMap, zeroLabel) {
        const keys = schema.currencies || [];
        return keys.map((k) => {
          const meta = SKILL_TREE_CURRENCIES[k] || { short: k, label: k, color: "#e2e8f0", bg: "rgba(148,163,184,0.12)", border: "rgba(148,163,184,0.3)" };
          const amt = Math.max(0, Math.round(Number(amountMap[k] || 0)));
          const valStr = amt <= 0 ? (zeroLabel || "0") : formatCompact(amt);
          const exactStr = `${amt.toLocaleString()} ${meta.label}`;
          return `<span class="st-rem-pill ${amt <= 0 ? "is-zero" : ""}" style="--pill-c:${meta.color}; --pill-bg:${meta.bg}; --pill-bd:${meta.border};" title="${escapeHtml(exactStr)}"><span class="st-rem-k">${escapeHtml(meta.short)}</span><strong>${escapeHtml(valStr)}</strong></span>`;
        }).join("");
      }

      function renderTreeRemainingSummary(schema, summary, compactMode) {
        if (!summary) return "";
        const unlHtml = summary.hasNodeData
          ? formatCurrencyPillsHtml(schema, summary.unlockedRemaining, "Maxed")
          : `<span class="st-rem-muted">Refresh profile to load perk levels</span>`;
        const allHtml = formatCurrencyPillsHtml(schema, summary.allRemaining, "Maxed");
        const fnHtml = (!compactMode && schema.footnote)
          ? `<div class="st-rem-note">${escapeHtml(schema.footnote)}</div>`
          : "";
        return `
          <div class="st-rem-card ${compactMode ? "is-compact" : ""}">
            <div class="st-rem-row">
              <span class="st-rem-lbl" title="Remaining Powder/Whispers needed to max only your currently unlocked perks">Unlocked Left</span>
              <div class="st-rem-pills">${unlHtml}</div>
            </div>
            <div class="st-rem-row">
              <span class="st-rem-lbl" title="Remaining Powder/Whispers needed to max every perk in the entire ${escapeHtml(schema.title)} tree">Full Tree Left</span>
              <div class="st-rem-pills">${allHtml}</div>
            </div>
            ${fnHtml}
          </div>`;
      }

      function formatCostMapLines(costMap) {
        const entries = Object.entries(costMap || {}).filter(([, v]) => v > 0);
        if (!entries.length) return "";
        return entries.map(([k, v]) => {
          const meta = SKILL_TREE_CURRENCIES[k] || { label: k, color: "#e2e8f0" };
          return `<span class="st-tip-cost-item" style="color:${meta.color};"><strong>${Math.round(v).toLocaleString()}</strong> <span class="st-tip-compact">(${formatCompact(v)})</span> ${escapeHtml(meta.label)}</span>`;
        }).join("");
      }

      function ensureSkillTreeTooltip() {
        if (!skillTreeTooltipEl || !document.body.contains(skillTreeTooltipEl)) {
          skillTreeTooltipEl = document.getElementById("stFloatingTooltip");
          if (!skillTreeTooltipEl) {
            skillTreeTooltipEl = document.createElement("div");
            skillTreeTooltipEl.id = "stFloatingTooltip";
            skillTreeTooltipEl.className = "st-float-tip";
            skillTreeTooltipEl.setAttribute("role", "tooltip");
            skillTreeTooltipEl.setAttribute("aria-hidden", "true");
            document.body.appendChild(skillTreeTooltipEl);
          }
        }
        if (!skillTreeTooltipBound) {
          skillTreeTooltipBound = true;
          document.addEventListener("pointerover", (ev) => {
            const nodeEl = ev.target && ev.target.closest ? ev.target.closest(".st-node[data-st-tip]") : null;
            if (!nodeEl) return;
            const key = nodeEl.getAttribute("data-st-tip");
            if (!key) return;
            showSkillTreeTooltip(key, ev.clientX, ev.clientY);
          });
          document.addEventListener("pointermove", (ev) => {
            if (!activeSkillTreeTipKey) return;
            const nodeEl = ev.target && ev.target.closest ? ev.target.closest(".st-node[data-st-tip]") : null;
            if (!nodeEl || nodeEl.getAttribute("data-st-tip") !== activeSkillTreeTipKey) {
              hideSkillTreeTooltip();
              return;
            }
            positionSkillTreeTooltip(ev.clientX, ev.clientY);
          });
          document.addEventListener("pointerout", (ev) => {
            if (!activeSkillTreeTipKey) return;
            const fromNode = ev.target && ev.target.closest ? ev.target.closest(".st-node[data-st-tip]") : null;
            if (!fromNode) return;
            const toNode = ev.relatedTarget && ev.relatedTarget.closest ? ev.relatedTarget.closest(".st-node[data-st-tip]") : null;
            if (toNode !== fromNode) hideSkillTreeTooltip();
          });
          window.addEventListener("scroll", hideSkillTreeTooltip, true);
          window.addEventListener("blur", hideSkillTreeTooltip);
        }
        return skillTreeTooltipEl;
      }

      function positionSkillTreeTooltip(clientX, clientY) {
        if (!skillTreeTooltipEl) return;
        const pad = 10;
        const offset = 14;
        const rect = skillTreeTooltipEl.getBoundingClientRect();
        const tipW = rect.width || 270;
        const tipH = rect.height || 140;
        let left = clientX + offset;
        let top = clientY + offset;
        if (left + tipW > window.innerWidth - pad) {
          left = clientX - tipW - offset;
        }
        if (top + tipH > window.innerHeight - pad) {
          top = clientY - tipH - offset;
        }
        left = Math.max(pad, Math.min(window.innerWidth - tipW - pad, left));
        top = Math.max(pad, Math.min(window.innerHeight - tipH - pad, top));
        skillTreeTooltipEl.style.left = `${Math.round(left)}px`;
        skillTreeTooltipEl.style.top = `${Math.round(top)}px`;
      }

      function showSkillTreeTooltip(tipKey, clientX, clientY) {
        const html = skillTreeTipRegistry.get(tipKey);
        if (!html) return;
        const el = ensureSkillTreeTooltip();
        activeSkillTreeTipKey = tipKey;
        el.innerHTML = html;
        el.classList.add("is-visible");
        el.setAttribute("aria-hidden", "false");
        positionSkillTreeTooltip(clientX, clientY);
      }

      function hideSkillTreeTooltip() {
        activeSkillTreeTipKey = "";
        if (skillTreeTooltipEl) {
          skillTreeTooltipEl.classList.remove("is-visible");
          skillTreeTooltipEl.setAttribute("aria-hidden", "true");
        }
      }

      function buildSkillNodeTooltipHtml(schema, cell, statusText, costInfo) {
        const curMeta = SKILL_TREE_CURRENCIES[cell.currency] || SKILL_TREE_CURRENCIES.token;
        const pct = cell.max > 0 ? Math.min(100, Math.round((cell.lvl / cell.max) * 100)) : 0;
        let costRowsHtml = "";

        if (!costInfo.hasUpgradeCost) {
          const tokText = cell.isUnlocked ? "Unlocked (Max Level)" : `1 ${schema.tokenLabel} to unlock`;
          costRowsHtml = `
            <div class="st-tip-cost-row">
              <span class="st-tip-cost-k">Unlock Cost</span>
              <span class="st-tip-cost-v" style="color:${SKILL_TREE_CURRENCIES.token.color};">${escapeHtml(tokText)}</span>
            </div>`;
        } else if (cell.isMaxed) {
          costRowsHtml = `
            <div class="st-tip-cost-row">
              <span class="st-tip-cost-k">Remaining to Max</span>
              <span class="st-tip-cost-v st-tip-maxed">Maxed ✓ (0 remaining)</span>
            </div>
            <div class="st-tip-cost-row">
              <span class="st-tip-cost-k">Total Lvl 1 → ${cell.max}</span>
              <div class="st-tip-cost-v">${formatCostMapLines(costInfo.totalMap)}</div>
            </div>`;
        } else {
          const nextHtml = cell.lvl === 0
            ? (cell.permanent
                ? `<span class="st-tip-cost-item" style="color:#86efac;">Free Level 1 Unlock</span>`
                : `<span class="st-tip-cost-item" style="color:${SKILL_TREE_CURRENCIES.token.color};">1 ${escapeHtml(schema.tokenLabel)} (Lvl 1)</span>`)
            : formatCostMapLines(costInfo.nextCostMap);
          costRowsHtml = `
            <div class="st-tip-cost-row">
              <span class="st-tip-cost-k">${cell.lvl === 0 ? "Unlock (Lvl 1)" : `Next Level (${cell.lvl + 1})`}</span>
              <div class="st-tip-cost-v">${nextHtml}</div>
            </div>
            <div class="st-tip-cost-row is-highlight">
              <span class="st-tip-cost-k">Remaining to Max</span>
              <div class="st-tip-cost-v">${formatCostMapLines(costInfo.remainingMap)}</div>
            </div>
            <div class="st-tip-cost-row">
              <span class="st-tip-cost-k">Full Lvl 1 → ${cell.max}</span>
              <div class="st-tip-cost-v">${formatCostMapLines(costInfo.totalMap)}</div>
            </div>`;
        }

        return `
          <div class="st-tip-head">
            <div class="st-tip-title">${escapeHtml(cell.name)}</div>
            <span class="st-tip-tier" style="color:${curMeta.color}; background:${curMeta.bg}; border-color:${curMeta.border};">${escapeHtml(schema.tierLabel)} T${cell.tier} • ${escapeHtml(curMeta.short)}</span>
          </div>
          <div class="st-tip-status-row">
            <span class="st-tip-state st-state-${cell.state}">${escapeHtml(statusText)}</span>
            <span class="st-tip-lvl-txt">Lvl ${cell.lvl}/${cell.max}</span>
          </div>
          <div class="st-tip-bar"><span style="width:${pct}%; background:${cell.isMaxed ? "#facc15" : curMeta.color};"></span></div>
          ${cell.desc ? `<div class="st-tip-desc">${escapeHtml(cell.desc)}</div>` : ""}
          <div class="st-tip-costs">${costRowsHtml}</div>`;
      }

      function renderSkillTreeCollapsible(schema, treeData, precomputedSummary) {
        const tier = Number(treeData?.tier || 0);
        const nodeMap = (treeData?.nodes && typeof treeData.nodes === "object") ? treeData.nodes : {};
        const disabledSet = new Set(Array.isArray(treeData?.disabled) ? treeData.disabled.map((k) => String(k).toLowerCase()) : []);
        const selectedAbility = String(treeData?.selectedAbility || "").toLowerCase();
        const hasNodeData = Object.keys(nodeMap).length > 0;
        const isOpen = Boolean(treeDrawerOpen[schema.id]);
        const summary = precomputedSummary || calcSkillTreeSummary(schema, treeData);

        const cellGrid = {};
        const matchedKeys = new Set();
        let totalPerks = 0;
        let unlockedPerks = 0;
        let maxedPerks = 0;

        for (const row of schema.rows) {
          for (const nd of row.nodes) {
            totalPerks++;
            const lvl = resolveSkillTreeNodeLevel(nd, nodeMap);
            matchedKeys.add(nd.key);
            (nd.aliases || []).forEach((a) => matchedKeys.add(a));
            const tierUnlocked = tier >= row.tier;
            const isDisabled = disabledSet.has(nd.key) || (nd.aliases || []).some((a) => disabledSet.has(a));
            const isSelectedAbility = nd.kind === "ability" && (
              selectedAbility === nd.key || (nd.aliases || []).some((a) => selectedAbility === a)
            );
            const isUnlocked = lvl > 0;
            const isMaxed = isUnlocked && lvl >= nd.max;
            if (isUnlocked) unlockedPerks++;
            if (isMaxed) maxedPerks++;

            let state = "locked";
            if (!tierUnlocked && !isUnlocked) state = "locked";
            else if (isDisabled && isUnlocked) state = "disabled";
            else if (isMaxed) state = "maxed";
            else if (isUnlocked) state = "unlocked";
            else state = "available";

            const costInfo = calcSkillNodeCosts(nd, lvl);

            cellGrid[`${row.tier}:${nd.col}`] = {
              ...nd,
              tier: row.tier,
              lvl,
              tierUnlocked,
              isDisabled,
              isSelectedAbility,
              isUnlocked,
              isMaxed,
              state,
              costInfo
            };
          }
        }

        const extraNodes = [];
        for (const [rawK, rawV] of Object.entries(nodeMap)) {
          const lk = String(rawK).toLowerCase();
          if (matchedKeys.has(lk) || matchedKeys.has(rawK)) continue;
          const lv = Number(rawV || 0);
          if (lv > 0) {
            const label = lk.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
            extraNodes.push({ key: lk, label, lvl: lv });
          }
        }

        const summaryBadge = tier <= 0
          ? "Locked"
          : (hasNodeData
              ? `${unlockedPerks}/${totalPerks} Perks • ${maxedPerks} Maxed`
              : `${schema.tierLabel} ${tier}/${schema.maxTier} • Refresh for Perks`);

        // Render bottom-to-top (T1 at bottom, max tier at top) to match in-game SkyBlock UI
        const orderedRows = [...schema.rows].reverse();
        const rowsHtml = orderedRows.map((row) => {
          const r = row.tier;
          const tierReached = tier >= r;
          const rowCurMeta = SKILL_TREE_CURRENCIES[row.currency] || SKILL_TREE_CURRENCIES.token;
          let cellsHtml = `<div class="st-tier-tag ${tierReached ? "reached" : "locked"} cur-${escapeHtml(row.currency || "token")}" title="${schema.tierLabel} Tier ${r} (${rowCurMeta.label}) — ${tierReached ? "Unlocked" : "Requires " + schema.tierLabel + " " + r}">T${r}</div>`;

          for (let c = 0; c < 7; c++) {
            const cell = cellGrid[`${r}:${c}`];
            // Visually above tier r is tier r + 1; visually below tier r is tier r - 1
            const upCell = cellGrid[`${r + 1}:${c}`];
            const dnCell = cellGrid[`${r - 1}:${c}`];
            const ltCell = cellGrid[`${r}:${c - 1}`];
            const rtCell = cellGrid[`${r}:${c + 1}`];

            const connClass = (a, b) => {
              if (!a || !b) return "";
              if (a.isUnlocked && b.isUnlocked) return "lit";
              if (a.tierUnlocked && b.tierUnlocked) return "avail";
              return "dim";
            };

            if (!cell) {
              const passVert = (upCell && dnCell) ? connClass(upCell, dnCell) : "";
              cellsHtml += `<div class="st-cell empty">${passVert ? `<span class="st-conn v-pass ${passVert}"></span>` : ""}</div>`;
              continue;
            }

            const upCls = connClass(cell, upCell);
            const dnCls = connClass(cell, dnCell);
            const ltCls = connClass(cell, ltCell);
            const rtCls = connClass(cell, rtCell);

            const badgeTxt = !cell.tierUnlocked && !cell.isUnlocked
              ? `T${r}`
              : (cell.isDisabled && cell.isUnlocked
                  ? `OFF`
                  : (cell.kind === "ability"
                      ? (cell.isSelectedAbility ? "ACTIVE" : (cell.isUnlocked ? "1/1" : "0/1"))
                      : `${cell.lvl}/${cell.max}`));

            const statusText = !cell.tierUnlocked && !cell.isUnlocked
              ? `Locked (Requires ${schema.tierLabel} ${r})`
              : (cell.isDisabled && cell.isUnlocked
                  ? `Disabled`
                  : (cell.isMaxed
                      ? (cell.isSelectedAbility ? `Maxed • Active Ability` : `Maxed`)
                      : (cell.isUnlocked
                          ? `Unlocked`
                          : `Available`)));

            const tipKey = `${schema.id}:${cell.key}`;
            skillTreeTipRegistry.set(tipKey, buildSkillNodeTooltipHtml(schema, cell, statusText, cell.costInfo));

            const kindCls = cell.kind === "ability" ? "kind-ability" : (cell.kind === "special" ? "kind-special" : "");
            const activeCls = cell.isSelectedAbility ? "ability-active" : "";

            cellsHtml += `
              <div class="st-cell occupied">
                ${upCls ? `<span class="st-conn up ${upCls}"></span>` : ""}
                ${dnCls ? `<span class="st-conn dn ${dnCls}"></span>` : ""}
                ${ltCls ? `<span class="st-conn lt ${ltCls}"></span>` : ""}
                ${rtCls ? `<span class="st-conn rt ${rtCls}"></span>` : ""}
                <div class="st-node st-${cell.state} ${kindCls} ${activeCls}" data-st-tip="${escapeHtml(tipKey)}">
                  <span class="st-node-name">${escapeHtml(cell.name)}</span>
                  <span class="st-node-lvl">${escapeHtml(badgeTxt)}</span>
                </div>
              </div>`;
          }
          return `<div class="st-row">${cellsHtml}</div>`;
        }).join("");

        const activeAbilityHtml = selectedAbility
          ? `<span class="st-ability-pill">⚡ Active: <strong>${escapeHtml(selectedAbility.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()))}</strong></span>`
          : "";

        const extraHtml = extraNodes.length
          ? `<div class="st-extra-row"><span>Additional Unlocked Perks:</span> ${extraNodes.map((e) => `<span class="st-extra-chip">${escapeHtml(e.label)} <strong>Lvl ${e.lvl}</strong></span>`).join("")}</div>`
          : "";

        const noDataHint = (!hasNodeData && tier > 0)
          ? `<div class="st-hint">Cached profile predates tree node tracking — click <strong>↻ Refresh</strong> at the top of Profile to load exact perk levels.</div>`
          : "";

        const tierLegendHtml = schema.id === "hotm"
          ? `<div class="st-tier-legend"><span style="color:#4ade80;">● T1–T3 Mithril</span><span style="color:#f472b6;">● T4–T7 Gemstone</span><span style="color:#38bdf8;">● T8–T10 Glacite</span><span class="st-hover-tip-hint">Hover any perk for cost &amp; details</span></div>`
          : `<div class="st-tier-legend"><span style="color:#34d399;">● T1–T3 Forest Whispers</span><span style="color:#fbbf24;">● T4–T8 Desert Whispers</span><span class="st-hover-tip-hint">Hover any perk for cost &amp; details</span></div>`;

        return `
          <details class="skill-tree-details" data-tree-id="${schema.id}" ${isOpen ? "open" : ""}>
            <summary class="skill-tree-summary">
              <span class="st-sum-left"><span class="st-chev">▸</span> Visualize ${escapeHtml(schema.title)} Tree (T${schema.maxTier} → T1)</span>
              <span class="st-sum-badge">${escapeHtml(summaryBadge)}</span>
            </summary>
            <div class="skill-tree-body">
              <div class="st-legend-bar">
                <div class="st-legend-items">
                  <span class="st-leg"><i class="dot maxed"></i>Maxed</span>
                  <span class="st-leg"><i class="dot unlocked"></i>Unlocked</span>
                  <span class="st-leg"><i class="dot available"></i>Available</span>
                  <span class="st-leg"><i class="dot disabled"></i>Disabled</span>
                  <span class="st-leg"><i class="dot locked"></i>Locked</span>
                </div>
                ${activeAbilityHtml}
              </div>
              ${tierLegendHtml}
              ${noDataHint}
              <div class="st-grid-scroll">
                <div class="st-grid">
                  ${rowsHtml}
                </div>
              </div>
              ${renderTreeRemainingSummary(schema, summary, false)}
              ${extraHtml}
            </div>
          </details>`;
      }

      function getStatTheme(statKey) {
        return STAT_THEMES[statKey] || {
          color: "var(--sb-aqua)",
          bg: "var(--sb-aqua-dim)",
          border: "var(--border)",
          icon: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="4"/></svg>`
        };
      }

      function resolvePreferredSkill(p) {
        const skills = p?.skills || {};
        const keys = Object.keys(skills);
        if (B.statState.preferredSkill && skills[B.statState.preferredSkill]) {
          return B.statState.preferredSkill;
        }
        // Default to highest-level skill (no bias toward any single skill)
        let best = keys[0] || "combat";
        let bestScore = -1;
        for (const k of keys) {
          const s = skills[k];
          const score = (s?.level ?? 0) + (s?.progress ?? 0);
          if (score > bestScore) { bestScore = score; best = k; }
        }
        return best;
      }

      const FALLBACK_SKILL_XP = [
        0,50,175,375,675,1175,1925,2925,4425,6425,9925,14925,22425,32425,47425,67425,97425,147425,222425,322425,
        522425,822425,1222425,1722425,2322425,3022425,3822425,4722425,5722425,6822425,8022425,9322425,10722425,
        12222425,13822425,15522425,17322425,19222425,21222425,23322425,25522425,27822425,30222425,32722425,
        35322425,38072425,40972425,44072425,47472425,51172425,55172425,59472425,64072425,68972425,74172425,
        79672425,85472425,91572425,97972425,104672425,111672425
      ];

      function formatCompact(n) {
        if (n === null || n === undefined || isNaN(n)) return "N/A";
        const a = Math.abs(n);
        if (a >= 1e12) return (n / 1e12).toFixed(2) + "T";
        if (a >= 1e9) return (n / 1e9).toFixed(2) + "B";
        if (a >= 1e6) return (n / 1e6).toFixed(2) + "M";
        if (a >= 1e3) return (n / 1e3).toFixed(1) + "K";
        return Math.floor(n).toLocaleString();
      }

      function showStatError(msg) {
        const box = document.getElementById("statErrorBox");
        if (!msg) { box.style.display = "none"; box.innerHTML = ""; return; }
        box.style.display = "flex";
        box.innerHTML = `<span>${escapeHtml(msg)}</span><button type="button" class="btn-xs" onclick="document.getElementById('statErrorBox').style.display='none'">✕</button>`;
      }

      async function checkKeyStatus() {
        try {
          const r = await fetch("/api/key-status");
          if (r.ok) {
            const j = await r.json();
            const keyBtn = document.getElementById("toggleKeyBoxBtn");
            if (j.hasKey) {
              keyBtn.textContent = j.encrypted ? "🔑 Key 🔒" : "🔑 Key ✓";
              keyBtn.title = j.encrypted
                ? "Hypixel API key saved & encrypted with Windows DPAPI (CurrentUser)"
                : "Hypixel API key saved locally";
              keyBtn.style.borderColor = "rgba(34, 197, 94, 0.5)";
              keyBtn.style.color = "var(--sb-forest)";
            } else {
              keyBtn.textContent = "🔑 Key";
              keyBtn.title = "Configure your free Hypixel API key";
              keyBtn.style.borderColor = "";
              keyBtn.style.color = "";
            }
          }
        } catch (_) {}
      }

      // Native Edge Gzip + Minimal Binary NBT Parser for SkyBlock Inventories & Accessories
      async function decodeNbtBytes(bytes) {
        if (!bytes || !bytes.length) return [];
        try {
          let buf;
          if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
            const ds = new DecompressionStream("gzip");
            buf = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
          } else {
            buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
          }
          const dv = new DataView(buf);
          const dec = new TextDecoder("utf-8");
          let off = 0;

          const rByte = () => dv.getInt8(off++);
          const rShort = () => { const v = dv.getInt16(off); off += 2; return v; };
          const rInt = () => { const v = dv.getInt32(off); off += 4; return v; };
          const rLong = () => {
            let v = 0;
            if (typeof dv.getBigInt64 === "function") {
              v = Number(dv.getBigInt64(off));
            } else {
              const hi = dv.getInt32(off);
              const lo = dv.getUint32(off + 4);
              v = hi * 4294967296 + lo;
            }
            off += 8;
            return v;
          };
          const rFloat = () => { const v = dv.getFloat32(off); off += 4; return v; };
          const rDouble = () => { const v = dv.getFloat64(off); off += 8; return v; };
          const rStr = () => {
            const len = dv.getUint16(off);
            off += 2;
            const s = dec.decode(new Uint8Array(buf, off, len));
            off += len;
            return s;
          };

          function rTag(type) {
            switch (type) {
              case 1: return rByte();
              case 2: return rShort();
              case 3: return rInt();
              case 4: return rLong();
              case 5: return rFloat();
              case 6: return rDouble();
              case 7: { const n = rInt(); const slice = new Uint8Array(buf.slice(off, off + n)); off += n; return slice; }
              case 8: return rStr();
              case 9: {
                const sub = rByte(), n = rInt(), arr = [];
                for (let i = 0; i < n; i++) arr.push(rTag(sub));
                return arr;
              }
              case 10: {
                const obj = {};
                while (off < buf.byteLength) {
                  const t = rByte();
                  if (t === 0) break;
                  const name = rStr();
                  obj[name] = rTag(t);
                }
                return obj;
              }
              case 11: { const n = rInt(); off += n * 4; return null; }
              case 12: { const n = rInt(); off += n * 8; return null; }
              default: return null;
            }
          }

          if (rByte() !== 10) return [];
          rStr(); // root compound name
          const root = rTag(10);
          return Array.isArray(root?.i) ? root.i : [];
        } catch (_) {
          return [];
        }
      }

      async function decodeNbtBase64(b64) {
        if (!b64) return [];
        try {
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          return await decodeNbtBytes(bytes);
        } catch (_) {
          return [];
        }
      }
      window.decodeNbtBase64 = decodeNbtBase64;

      function stripMcColors(s) {
        return String(s || "").replace(/§[0-9a-fk-or]/gi, "").trim();
      }

      function parseItemMeta(item) {
        if (!item || !item.tag) return null;
        const ea = item.tag.ExtraAttributes || {};
        const id = ea.id;
        if (!id) return null;
        const name = stripMcColors(item.tag.display?.Name || id);
        const lore = (item.tag.display?.Lore || []).map(stripMcColors);
        const count = Number(item.Count || 1);
        const recomb = Number(ea.rarity_upgrades || 0) > 0;
        const lastLine = lore[lore.length - 1] || "";
        let rarity = "COMMON";
        for (const r of ["VERY SPECIAL", "SPECIAL", "DIVINE", "MYTHIC", "LEGENDARY", "EPIC", "RARE", "UNCOMMON", "COMMON"]) {
          if (lastLine.includes(r)) { rarity = r; break; }
        }
        const soulbound = Boolean(ea.donated_museum) || lore.some((l) => /soulbound/i.test(l));
        return { id, name, lore, count, recomb, rarity, soulbound, ea };
      }

      let cachedResourcesTs = 0;

      function normalizeLivePricesMap(rawPrices) {
        const prices = Object.create(null);
        if (!rawPrices || typeof rawPrices !== "object") return prices;
        const neuPetTiers = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];
        for (const [rawKey, rawVal] of Object.entries(rawPrices)) {
          const val = typeof rawVal === "number"
            ? rawVal
            : Number(rawVal?.price ?? rawVal?.lowestBin ?? rawVal?.lbin ?? 0);
          if (!Number.isFinite(val) || val <= 0) continue;
          const lk = String(rawKey || "").trim().toLowerCase();
          if (!lk) continue;
          prices[lk] = val;
          // Normalize NEU-format keys (e.g. ENDER_DRAGON;4, ULTIMATE_CHIMERA;5, HYPERION)
          const semi = lk.indexOf(";");
          if (semi > 0) {
            const left = lk.slice(0, semi);
            const right = lk.slice(semi + 1);
            const idx = Number(right);
            if (Number.isInteger(idx) && idx >= 0 && idx < neuPetTiers.length) {
              const petKey = `lvl_1_${neuPetTiers[idx]}_${left}`;
              if (!prices[petKey]) prices[petKey] = val;
            }
            if (Number.isInteger(idx) && idx >= 1 && idx <= 10) {
              const enchKey = `enchantment_${left}_${idx}`;
              if (!prices[enchKey]) prices[enchKey] = val;
              if (left.startsWith("ultimate_")) {
                const shortEnch = `enchantment_${left.slice(9)}_${idx}`;
                if (!prices[shortEnch]) prices[shortEnch] = val;
              }
            }
          }
        }
        return prices;
      }

      async function ensureResources(forceRefresh = false) {
        const now = Date.now();
        if (cachedResources && !forceRefresh && cachedResources.hasLivePrices && Object.keys(cachedResources.collections || {}).length > 0 && (now - cachedResourcesTs) < 300000) {
          return cachedResources;
        }
        try {
          const rQ = forceRefresh ? "?refresh=1" : "";
          const [skillsJson, sharedCat, sharedBz, colJson, rawPrices] = await Promise.all([
            cachedResources?.skills && Object.keys(cachedResources.skills).length
              ? Promise.resolve({ skills: cachedResources.skills })
              : fetch("/api/skills").then((r) => (r.ok ? r.json() : null)).catch(() => null),
            SB && typeof SB.ensureSharedItemCatalog === "function" ? SB.ensureSharedItemCatalog() : Promise.resolve(null),
            SB && typeof SB.ensureSharedBazaarLite === "function" ? SB.ensureSharedBazaarLite(Boolean(forceRefresh)) : Promise.resolve(null),
            cachedResources?.collections && Object.keys(cachedResources.collections).length
              ? Promise.resolve(null)
              : fetch("/api/collections").then((r) => (r.ok ? r.json() : null)).catch(() => null),
            fetch(`/api/prices${rQ}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
          ]);

          let skillsObj = skillsJson?.skills || cachedResources?.skills || null;
          const bazaarPrices = Object.create(null);
          if (sharedBz) {
            for (const [k, v] of Object.entries(sharedBz)) {
              const sell = Number(v?.sell || 0);
              const buy = Number(v?.buy || 0);
              bazaarPrices[k] = sell > 0 ? sell : buy;
            }
          }
          const itemPrices = Object.create(null);
          const catalogById = sharedCat?.byId || cachedResources?.catalog || Object.create(null);
          if (catalogById) {
            for (const [id, entry] of Object.entries(catalogById)) {
              if (entry && entry.npcSell > 0) itemPrices[id] = entry.npcSell;
            }
          }

          // Fallback to legacy /api/resources only if /api/skills was unavailable
          if (!skillsObj || !Object.keys(skillsObj).length) {
            const res = await fetch("/api/resources");
            if (res.ok) {
              const json = await res.json();
              skillsObj = json?.skills?.skills || {};
              if (!Object.keys(bazaarPrices).length) {
                const products = json?.bazaar?.products || {};
                for (const [k, v] of Object.entries(products)) {
                  bazaarPrices[k] = v?.quick_status?.sellPrice || v?.quick_status?.buyPrice || 0;
                }
              }
              if (!Object.keys(itemPrices).length) {
                for (const it of (json?.items?.items || [])) {
                  if (it?.id && it.npc_sell_price) itemPrices[it.id] = Number(it.npc_sell_price || 0);
                }
              }
            }
          }

          const pricesMap = rawPrices ? normalizeLivePricesMap(rawPrices) : (cachedResources?.prices || Object.create(null));
          const hasLivePrices = Object.keys(pricesMap).length > 50;

          // Merge live Bazaar prices into lowercase lookup for any keys missing from prices.json
          if (sharedBz) {
            for (const [k, v] of Object.entries(sharedBz)) {
              const lk = k.toLowerCase();
              const sell = Number(v?.sell || 0);
              const buy = Number(v?.buy || 0);
              const bzVal = sell > 0 && buy > 0 ? (sell + buy) * 0.5 : (sell || buy);
              if (bzVal > 0 && (!pricesMap[lk] || !hasLivePrices)) {
                pricesMap[lk] = bzVal;
              }
            }
          }

          let collectionsMap = cachedResources?.collections || {};
          if (colJson?.collections) {
            collectionsMap = {};
            for (const [catKey, catObj] of Object.entries(colJson.collections)) {
              const normCat = String(catKey || "OTHER").toUpperCase();
              const catDisplayName = String(catObj?.name || normCat);
              const itemsObj = catObj?.items || {};
              for (const [colId, colDef] of Object.entries(itemsObj)) {
                const rawTiers = Array.isArray(colDef?.tiers) ? colDef.tiers : [];
                collectionsMap[colId] = {
                  id: colId,
                  name: colDef?.name || colId,
                  category: normCat,
                  categoryName: catDisplayName,
                  maxTiers: Number(colDef?.maxTiers || rawTiers.length || 0),
                  tiers: rawTiers.map((t) => ({
                    tier: Number(t?.tier || 0),
                    amountRequired: Number(t?.amountRequired || 0),
                    unlocks: Array.isArray(t?.unlocks) ? t.unlocks.map((u) => String(u)).slice(0, 6) : []
                  })).sort((a, b) => a.tier - b.tier)
                };
              }
            }
          }

          cachedResources = {
            skills: skillsObj || {},
            bazaar: bazaarPrices,
            items: itemPrices,
            prices: pricesMap,
            catalog: catalogById,
            hasLivePrices,
            collections: collectionsMap
          };
          cachedResourcesTs = now;
          return cachedResources;
        } catch (_) {}
        cachedResources = cachedResources || {
          skills: {}, bazaar: {}, items: {}, prices: Object.create(null), catalog: Object.create(null), hasLivePrices: false, collections: {}
        };
        return cachedResources;
      }

      // =========================================================================
      // SKYCRYPT / SKYHELPER-STYLE NETWORTH ENGINE
      // =========================================================================
      const NW_PET_XP_LEVELS = [
        100, 110, 120, 130, 145, 160, 175, 190, 210, 230, 250, 275, 300, 330, 360, 400, 440, 490, 540, 600,
        660, 730, 800, 880, 960, 1050, 1150, 1260, 1380, 1510, 1650, 1800, 1960, 2130, 2310, 2510, 2720, 2950, 3200, 3470,
        3770, 4100, 4450, 4830, 5240, 5680, 6160, 6680, 7250, 7870, 8550, 9290, 10100, 10980, 11940, 12990, 14140, 15400, 16780, 18290,
        19940, 21750, 23730, 25900, 28280, 30880, 33730, 36850, 40260, 43990, 48070, 52530, 57410, 62750, 68590, 74980, 81970, 89620, 97990, 107150,
        117170, 128130, 140120, 153240, 167590, 183290, 200460, 219240, 239780, 262250, 286830, 313710, 343110, 375270, 410440, 448910, 490980, 536990, 587310,
        642340, 702520, 768340, 840330, 919060, 1005160, 1099320, 1202300, 1314920, 1438090, 1572790, 1720100, 1881210, 2057410, 2250110, 2460840, 2691300, 2943330, 3218950, 3520370
      ];
      const NW_PET_OFFSETS = { COMMON: 0, UNCOMMON: 6, RARE: 11, EPIC: 16, LEGENDARY: 20, MYTHIC: 20 };
      const NW_PET_TIER_ORDER = ["COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY", "MYTHIC"];
      const NW_SOULBOUND_PETS = new Set(["RIFT_FERRET", "MONTEZUMA", "BINGO", "GRANDMA_WOLF", "ROCK", "DOLPHIN"]);
      const NW_STACKING_ENCHANTS = new Set(["champion", "compact", "cultivating", "expertise", "hecatomb", "toxophilite", "absorb"]);
      const NW_IGNORED_ENCHANTS = new Set(["telekinesis", "aiming", "scavenger"]);
      const NW_MASTER_STARS = ["first_master_star", "second_master_star", "third_master_star", "fourth_master_star", "fifth_master_star"];
      const NW_REFORGE_STONES = {
        withered: "wither_blood", fabled: "dragon_claw", ancient: "precursor_gear",
        necrotic: "necromancer_brooch", loving: "red_scarf", giant: "giant_tooth",
        submerged: "deep_sea_orb", jaded: "jaderald", auspicious: "rock_gemstone",
        heated: "hot_stuff", ambered: "amber_material", spiritual: "spirit_stone",
        precise: "optical_lens", headstrong: "salmon_opal", strengthened: "searing_stone",
        waxed: "blaze_wax", rooted: "burrowing_spores", blooming: "flowering_bouquet",
        mossy: "overgrown_grass", bustling: "sky_mart_brochure", bountiful: "golden_ball",
        blessed: "blessed_fruit", glacial: "frigid_husk", festive: "frozen_bauble",
        pitchin: "pitchin_koi", gilded: "midas_jewel", warped: "warped_stone",
        dirty: "dirt_bottle", suspicious: "suspicious_vial", reinforced: "rare_diamond",
        spiked: "dragon_scale", renowned: "dragon_horn", cubic: "molten_cube",
        candied: "candy_corn", dimensional: "titanium_tesseract", fleet: "diamonite",
        stellar: "petrified_starfall", mithraic: "pure_mithril", fruitful: "onyx",
        lustrous: "gleaming_crystal", royal: "dwarven_treasure", snowy: "terry_snowglobe",
        chomp: "kuudra_mandible", lucky: "lucky_dice", stiff: "hardened_wood",
        salty: "salt_cube", treacherous: "rusty_anchor", glistening: "shiny_prism",
        menacing: "obsidian_tablet", blended: "beating_heart", royal_pigeon: "royal_pigeon"
      };

      function nwGetPrice(key, resources, ahFallbackMap) {
        if (!key) return 0;
        const lk = String(key).trim().toLowerCase();
        if (!lk) return 0;
        const p = resources?.prices?.[lk];
        if (p > 0) return p;
        const uk = lk.toUpperCase();
        const bz = resources?.bazaar?.[uk];
        if (bz > 0) return bz;
        if (ahFallbackMap) {
          const cleanName = lk.replace(/_/g, " ");
          const ahP = ahFallbackMap[cleanName];
          if (ahP > 0) return ahP;
        }
        return 0;
      }

      function nwCalcUpgradeCost(costList, resources, ahFallbackMap) {
        if (!Array.isArray(costList)) return 0;
        let sum = 0;
        for (const c of costList) {
          if (!c) continue;
          if (c.type === "COINS") {
            sum += Number(c.coins || 0);
          } else if (c.type === "ESSENCE" && c.essence_type) {
            const ep = nwGetPrice("essence_" + String(c.essence_type).toLowerCase(), resources, ahFallbackMap);
            sum += ep * Number(c.amount || 0);
          } else if (c.type === "ITEM" && c.item_id) {
            const ip = nwGetPrice(c.item_id, resources, ahFallbackMap);
            sum += ip * Number(c.amount || 0);
          }
        }
        return sum;
      }

      function nwCalcPetLevelInfo(pet) {
        const type = String(pet?.type || "").toUpperCase();
        const tier = String(pet?.tier || "COMMON").toUpperCase();
        const xp = Math.max(0, Number(pet?.exp || 0));
        const maxLevel = (type === "GOLDEN_DRAGON" || type === "JADE_DRAGON") ? 200 : 100;
        const offset = NW_PET_OFFSETS[tier] ?? 0;

        let xpTo100 = 0;
        let level = 1;
        let remXp = xp;
        for (let i = 0; i < 99; i++) {
          const req = NW_PET_XP_LEVELS[offset + i] || 0;
          xpTo100 += req;
          if (remXp >= req) {
            remXp -= req;
            level = i + 2;
          }
        }
        let xpMax = xpTo100;
        if (maxLevel === 200) {
          const perLvl = 1886700;
          xpMax = xpTo100 + 100 * perLvl;
          if (level >= 100 && remXp > 0) {
            level = Math.min(200, 100 + Math.floor(remXp / perLvl));
          }
        }
        return { level, maxLevel, xp, xpTo100, xpMax };
      }

      function calculatePetValue(pet, resources, ahFallbackMap) {
        if (!pet || !pet.type) return { total: 0, unsoulbound: 0 };
        const type = String(pet.type).toUpperCase();
        let tier = String(pet.tier || "COMMON").toUpperCase();
        const heldItem = pet.heldItem ? String(pet.heldItem).toUpperCase() : "";
        const isTierBoosted = heldItem === "PET_ITEM_TIER_BOOST";
        if (isTierBoosted) {
          const ti = NW_PET_TIER_ORDER.indexOf(tier);
          if (ti > 0) tier = NW_PET_TIER_ORDER[ti - 1];
        }

        const lt = tier.toLowerCase();
        const ltype = type.toLowerCase();
        const info = nwCalcPetLevelInfo({ ...pet, tier });

        const p1 = nwGetPrice(`lvl_1_${lt}_${ltype}`, resources, ahFallbackMap);
        const p100 = nwGetPrice(`lvl_100_${lt}_${ltype}`, resources, ahFallbackMap);
        const p200 = info.maxLevel === 200 ? nwGetPrice(`lvl_200_${lt}_${ltype}`, resources, ahFallbackMap) : 0;

        let base = p1;
        if (info.maxLevel === 200 && p200 > 0) {
          if (info.level >= 100 && p100 > 0) {
            const frac200 = Math.max(0, Math.min(1, (info.xp - info.xpTo100) / Math.max(1, info.xpMax - info.xpTo100)));
            base = p100 + (p200 - p100) * frac200;
          } else {
            const target = p100 > 0 ? p100 : p200;
            const denom = p100 > 0 ? info.xpTo100 : info.xpMax;
            const frac = Math.max(0, Math.min(1, info.xp / Math.max(1, denom)));
            base = (p1 || target * 0.5) + Math.max(0, target - (p1 || target * 0.5)) * frac;
          }
        } else if (p100 > 0 && p1 > 0) {
          // SkyHelper-style non-linear XP curve (early levels require less XP than 80-100)
          const rawRatio = Math.max(0, Math.min(1, info.xp / Math.max(1, info.xpTo100)));
          const lvlRatio = Math.max(0, Math.min(1, (info.level - 1) / Math.max(1, info.maxLevel - 1)));
          const curveFrac = rawRatio >= 1 ? 1 : Math.min(1, Math.pow(rawRatio, 0.68) * 0.75 + lvlRatio * 0.25);
          const gain = Math.max(0, p100 - p1);
          const candyMult = (Number(pet.candyUsed || 0) > 0 && info.level < info.maxLevel) ? 0.65 : 1.0;
          base = p1 + gain * curveFrac * candyMult;
        } else if (p100 > 0) {
          const rawRatio = Math.max(0, Math.min(1, info.xp / Math.max(1, info.xpTo100)));
          base = p100 * (0.35 + 0.65 * Math.pow(rawRatio, 0.68));
        }

        let extra = 0;
        if (heldItem) {
          extra += nwGetPrice(heldItem, resources, ahFallbackMap) * 1.0;
        }
        if (pet.skin) {
          const skinKey = String(pet.skin).toLowerCase();
          const skinPrice =
            nwGetPrice(`pet_skin_${skinKey}`, resources, ahFallbackMap) ||
            nwGetPrice(`${ltype}_pet_skin_${skinKey}`, resources, ahFallbackMap) ||
            nwGetPrice(skinKey, resources, ahFallbackMap);
          extra += skinPrice * 0.65;
        }

        const total = Math.max(0, base + extra);
        const soulbound = Boolean(pet.soulbound) || NW_SOULBOUND_PETS.has(type);
        return { total, unsoulbound: soulbound ? 0 : total };
      }

      function nwResolvePrestigeBase(itemId, resources, ahFallbackMap, depth = 0) {
        if (!itemId || depth > 5) return 0;
        const direct = nwGetPrice(itemId, resources, ahFallbackMap);
        if (direct > 0) return direct;
        const cat = resources?.catalog?.[itemId];
        if (!cat?.prestige?.item_id) return 0;
        const parentBase = nwResolvePrestigeBase(cat.prestige.item_id, resources, ahFallbackMap, depth + 1);
        const prestCost = nwCalcUpgradeCost(cat.prestige.costs, resources, ahFallbackMap) * 0.75;
        return parentBase + prestCost;
      }

      function nwGetEnchantPrice(enchName, lvl, resources, ahFallbackMap) {
        const ename = String(enchName || "").toLowerCase();
        const level = Number(lvl || 0);
        if (!ename || level <= 0) return 0;
        const effectiveLvl = NW_STACKING_ENCHANTS.has(ename) ? 1 : level;

        const candidates = [
          `enchantment_${ename}_${effectiveLvl}`,
          `enchantment_ultimate_${ename}_${effectiveLvl}`,
          `ultimate_${ename}_${effectiveLvl}`
        ];
        if (ename.startsWith("ultimate_")) {
          const bare = ename.slice(9);
          candidates.push(`enchantment_${bare}_${effectiveLvl}`);
        }
        for (const c of candidates) {
          const p = nwGetPrice(c, resources, ahFallbackMap);
          if (p > 0) return p;
        }
        if (effectiveLvl > 1 && effectiveLvl <= 10) {
          const p1 = nwGetPrice(`enchantment_${ename}_1`, resources, ahFallbackMap) ||
                     nwGetPrice(`enchantment_ultimate_${ename}_1`, resources, ahFallbackMap);
          if (p1 > 0) return p1 * Math.pow(2, effectiveLvl - 1);
        }
        return 0;
      }

      async function calculateItemValue(it, resources, ahFallbackMap, forceSoulbound = false) {
        if (!it || !it.id) return { total: 0, unsoulbound: 0 };
        const id = String(it.id).toUpperCase();
        const ea = it.ea || {};
        const count = Math.max(1, Number(it.count || 1));
        const catEntry = resources?.catalog?.[id] || null;
        const isSoulbound = Boolean(forceSoulbound || it.soulbound || catEntry?.soulbound);

        // 1. Stored PET item inside inventory/storage/museum
        if (id === "PET" && ea.petInfo) {
          try {
            const pObj = typeof ea.petInfo === "string" ? JSON.parse(ea.petInfo) : ea.petInfo;
            const pv = calculatePetValue(pObj, resources, ahFallbackMap);
            return {
              total: pv.total * count,
              unsoulbound: (isSoulbound ? 0 : pv.unsoulbound) * count
            };
          } catch (_) {
            return { total: 0, unsoulbound: 0 };
          }
        }

        // 2. Enchanted Books
        if (id === "ENCHANTED_BOOK" && ea.enchantments && typeof ea.enchantments === "object") {
          const entries = Object.entries(ea.enchantments);
          let bookSum = 0;
          for (const [ek, el] of entries) {
            bookSum += nwGetEnchantPrice(ek, el, resources, ahFallbackMap);
          }
          const mult = entries.length > 1 ? 0.85 : 1.0;
          const total = bookSum * mult * count;
          return { total, unsoulbound: isSoulbound ? 0 : total };
        }

        // 3. Base Price Resolution (Special IDs -> Skinned -> Shiny -> SkyHelper/LBIN -> STARRED_ -> Kuudra Prestige -> Bazaar -> NPC)
        let base = 0;
        let skinAlreadyPriced = false;

        if ((id === "RUNE" || id === "UNIQUE_RUNE") && ea.runes && typeof ea.runes === "object") {
          const first = Object.entries(ea.runes)[0];
          if (first) {
            const rType = String(first[0]).toLowerCase();
            const rLvl = Number(first[1] || 1);
            base = nwGetPrice(`rune_${rType}_${rLvl}`, resources, ahFallbackMap) ||
                   nwGetPrice(`${rType}_rune_${rLvl}`, resources, ahFallbackMap);
          }
        } else if (id === "ATTRIBUTE_SHARD" && ea.attributes && typeof ea.attributes === "object") {
          const first = Object.entries(ea.attributes)[0];
          if (first) {
            const aName = String(first[0]).toLowerCase();
            const aLvl = Number(first[1] || 1);
            base = nwGetPrice(`attribute_shard_${aName}_${aLvl}`, resources, ahFallbackMap) ||
                   (nwGetPrice(`attribute_shard_${aName}_1`, resources, ahFallbackMap) * Math.pow(2, Math.max(0, aLvl - 1)));
          }
        } else if (id === "NEW_YEAR_CAKE" && ea.new_years_cake) {
          base = nwGetPrice(`new_year_cake_${ea.new_years_cake}`, resources, ahFallbackMap) ||
                 nwGetPrice("new_year_cake", resources, ahFallbackMap);
        }

        if (base <= 0 && ea.skin) {
          const skinned = nwGetPrice(`${id.toLowerCase()}_skinned_${String(ea.skin).toLowerCase()}`, resources, ahFallbackMap);
          if (skinned > 0) {
            base = skinned;
            skinAlreadyPriced = true;
          }
        }
        if (base <= 0 && ea.is_shiny) {
          base = nwGetPrice(`shiny_${id.toLowerCase()}`, resources, ahFallbackMap);
        }
        if (base <= 0) {
          base = nwGetPrice(id, resources, ahFallbackMap);
        }
        if (base <= 0) {
          if (id.startsWith("STARRED_")) {
            base = nwGetPrice(id.slice(8), resources, ahFallbackMap);
          } else {
            base = nwGetPrice(`starred_${id.toLowerCase()}`, resources, ahFallbackMap);
          }
        }
        if (base <= 0 && catEntry?.prestige) {
          base = nwResolvePrestigeBase(id, resources, ahFallbackMap, 0);
        }
        if (base <= 0 && ahFallbackMap && it.name) {
          const cleanNm = String(it.name).replace(/[✪✦⚚◆✿⬟]+/g, "").replace(/\s+/g, " ").trim().toLowerCase();
          if (cleanNm && ahFallbackMap[cleanNm] > 0) base = ahFallbackMap[cleanNm];
        }
        if (base <= 0) {
          base = Number(resources?.items?.[id] || 0);
        }

        // Midas Sword / Midas Staff winning bid adjustment
        if (id === "MIDAS_SWORD" || id === "MIDAS_STAFF") {
          const paid = Number(ea.winning_bid || 0) + Number(ea.additional_coins || 0);
          if (id === "MIDAS_SWORD" && paid >= 50000000) {
            base = Math.max(base, nwGetPrice("midas_sword_50m", resources, ahFallbackMap) || 50000000);
          } else if (id === "MIDAS_STAFF" && paid >= 100000000) {
            base = Math.max(base, nwGetPrice("midas_staff_100m", resources, ahFallbackMap) || 100000000);
          } else if (paid > base) {
            base = paid;
          }
        }

        // Crown of Avarice collected coins scaling (0 -> 1B coins)
        if (id === "CROWN_OF_AVARICE" && Number(ea.collected_coins || 0) > 0) {
          const c1b = nwGetPrice("crown_of_avarice_1b", resources, ahFallbackMap);
          if (c1b > base) {
            const frac = Math.min(1, Number(ea.collected_coins) / 1000000000);
            base = base + (c1b - base) * frac;
          }
        }

        // 4. Item Modifiers & Upgrades (SkyHelper-Networth calibrated weights)
        let modifiers = 0;

        // Recombobulator 3000 (0.80x)
        if (it.recomb) {
          modifiers += (nwGetPrice("recombobulator_3000", resources, ahFallbackMap) || 8500000) * 0.80;
        }

        // Hot Potato Books (1-10 @ 1.0x) & Fuming Potato Books (11-15 @ 0.60x)
        const hpb = Math.max(0, Math.min(15, Number(ea.hot_potato_count || 0)));
        if (hpb > 0) {
          const regHpb = Math.min(10, hpb);
          const fuming = Math.max(0, hpb - 10);
          modifiers += regHpb * nwGetPrice("hot_potato_book", resources, ahFallbackMap) * 1.0;
          if (fuming > 0) {
            modifiers += fuming * nwGetPrice("fuming_potato_book", resources, ahFallbackMap) * 0.60;
          }
        }

        // Enchantments (0.85x) & Silex (Efficiency 6-10 @ 0.75x)
        if (ea.enchantments && typeof ea.enchantments === "object") {
          for (const [rawEnch, rawLvl] of Object.entries(ea.enchantments)) {
            const ename = String(rawEnch).toLowerCase();
            const elvl = Number(rawLvl || 0);
            if (!elvl || NW_IGNORED_ENCHANTS.has(ename)) continue;
            if (ename === "efficiency") {
              const baseEff = id === "STONK_PICKAXE" ? 6 : 5;
              if (elvl > baseEff) {
                const silexCnt = Math.min(5, elvl - baseEff);
                modifiers += silexCnt * nwGetPrice("silex", resources, ahFallbackMap) * 0.75;
              }
              continue;
            }
            const ep = nwGetEnchantPrice(ename, elvl, resources, ahFallbackMap);
            if (ep > 0) modifiers += ep * 0.85;
          }
        }

        // Wither Blade Scrolls (1.0x)
        if (Array.isArray(ea.ability_scroll)) {
          for (const sc of ea.ability_scroll) {
            modifiers += nwGetPrice(sc, resources, ahFallbackMap) * 1.0;
          }
        }

        // Gemstones Applied (0.80x) & Unlocked Gemstone Slots (0.80x)
        if (ea.gems && typeof ea.gems === "object") {
          const unlocked = Array.isArray(ea.gems.unlocked_slots) ? ea.gems.unlocked_slots : [];
          if (unlocked.length && Array.isArray(catEntry?.gemstoneSlots)) {
            const usedIdx = new Set();
            for (const slotKey of unlocked) {
              const sType = String(slotKey).replace(/_\d+$/, "").toUpperCase();
              for (let si = 0; si < catEntry.gemstoneSlots.length; si++) {
                if (usedIdx.has(si)) continue;
                const def = catEntry.gemstoneSlots[si];
                if (def && String(def.slot_type || "").toUpperCase() === sType && Array.isArray(def.costs)) {
                  usedIdx.add(si);
                  modifiers += nwCalcUpgradeCost(def.costs, resources, ahFallbackMap) * 0.80;
                  break;
                }
              }
            }
          }
          for (const [gk, gv] of Object.entries(ea.gems)) {
            if (gk === "unlocked_slots" || gk.endsWith("_gem") || !gv) continue;
            const quality = typeof gv === "string" ? gv : (typeof gv === "object" ? gv.quality : "");
            if (!quality) continue;
            const slotBase = gk.replace(/_\d+$/, "").toUpperCase();
            const gemType = (ea.gems[gk + "_gem"] || slotBase || "").toString().toUpperCase();
            if (gemType && !["COMBAT", "UNIVERSAL", "OFFENSIVE", "DEFENSIVE", "MINING", "CHISEL"].includes(gemType)) {
              const gemId = `${String(quality).toLowerCase()}_${gemType.toLowerCase()}_gem`;
              modifiers += nwGetPrice(gemId, resources, ahFallbackMap) * 0.80;
            }
          }
        }

        // Essence Stars (0.75x) & Master Stars (0.85x)
        const stars = Math.max(0, Number(ea.upgrade_level ?? ea.dungeon_item_level ?? 0));
        if (stars > 0) {
          const upCosts = Array.isArray(catEntry?.upgradeCosts) ? catEntry.upgradeCosts : [];
          const essStars = Math.min(stars, upCosts.length);
          for (let s = 0; s < essStars; s++) {
            modifiers += nwCalcUpgradeCost(upCosts[s], resources, ahFallbackMap) * 0.75;
          }
          if (stars > 5 && upCosts.length <= 5) {
            const mStars = Math.min(5, stars - 5);
            for (let m = 0; m < mStars; m++) {
              modifiers += nwGetPrice(NW_MASTER_STARS[m], resources, ahFallbackMap) * 0.85;
            }
          }
        }

        // Item Attributes on Armor, Equipment & Weapons (Kuudra / Crimson Isle)
        if (id !== "ATTRIBUTE_SHARD" && ea.attributes && typeof ea.attributes === "object") {
          for (const [rawAttr, rawTier] of Object.entries(ea.attributes)) {
            const aName = String(rawAttr).toLowerCase();
            const aTier = Math.max(1, Number(rawTier || 0));
            if (!aName || !aTier) continue;
            const directTier = nwGetPrice(`attribute_shard_${aName}_${aTier}`, resources, ahFallbackMap) ||
                               nwGetPrice(`attribute_${aName}_${aTier}`, resources, ahFallbackMap);
            if (directTier > 0) {
              modifiers += directTier * 0.80;
            } else {
              const t1Price = nwGetPrice(`attribute_shard_${aName}_1`, resources, ahFallbackMap) ||
                              nwGetPrice(`attribute_${aName}_1`, resources, ahFallbackMap);
              if (t1Price > 0) {
                modifiers += t1Price * Math.pow(2, aTier - 1) * 0.80;
              }
            }
          }
        }

        // Reforge Stone (1.0x)
        if (ea.modifier) {
          const stoneId = NW_REFORGE_STONES[String(ea.modifier).toLowerCase()];
          if (stoneId) modifiers += nwGetPrice(stoneId, resources, ahFallbackMap) * 1.0;
        }

        // Drill Parts (1.0x)
        if (ea.drill_part_fuel_tank) modifiers += nwGetPrice(ea.drill_part_fuel_tank, resources, ahFallbackMap) * 1.0;
        if (ea.drill_part_engine) modifiers += nwGetPrice(ea.drill_part_engine, resources, ahFallbackMap) * 1.0;
        if (ea.drill_part_upgrade_module) modifiers += nwGetPrice(ea.drill_part_upgrade_module, resources, ahFallbackMap) * 1.0;

        // Fishing Rod Parts (1.0x)
        if (ea.line) modifiers += nwGetPrice(ea.line, resources, ahFallbackMap) * 1.0;
        if (ea.hook) modifiers += nwGetPrice(ea.hook, resources, ahFallbackMap) * 1.0;
        if (ea.sinker) modifiers += nwGetPrice(ea.sinker, resources, ahFallbackMap) * 1.0;

        // Divan's Powder Coating (0.80x)
        if (Number(ea.divan_powder_coating || 0) > 0) {
          modifiers += Number(ea.divan_powder_coating) * nwGetPrice("divan_powder_coating", resources, ahFallbackMap) * 0.80;
        }

        // Overclocker 3000 & Boosters (0.80x)
        if (Number(ea.overclocker_3000 || 0) > 0) {
          modifiers += Number(ea.overclocker_3000) * nwGetPrice("overclocker_3000", resources, ahFallbackMap) * 0.80;
        }
        if (Array.isArray(ea.boosters)) {
          for (const bId of ea.boosters) {
            modifiers += nwGetPrice(bId, resources, ahFallbackMap) * 0.80;
          }
        }

        // Skins (0.65x if not already priced via skinned item) & Dyes (0.90x)
        if (ea.skin && !skinAlreadyPriced) {
          modifiers += nwGetPrice(ea.skin, resources, ahFallbackMap) * 0.65;
        }
        if (ea.dye_item) {
          modifiers += nwGetPrice(ea.dye_item, resources, ahFallbackMap) * 0.90;
        }

        // Miscellaneous Upgrades
        if (Number(ea.art_of_war_count || 0) > 0) {
          modifiers += Number(ea.art_of_war_count) * nwGetPrice("the_art_of_war", resources, ahFallbackMap) * 0.60;
        }
        if (Number(ea.artOfPeaceApplied || 0) > 0) {
          modifiers += Number(ea.artOfPeaceApplied) * nwGetPrice("the_art_of_peace", resources, ahFallbackMap) * 0.80;
        }
        if (ea.ethermerge) {
          modifiers += (nwGetPrice("etherwarp_conduit", resources, ahFallbackMap) + nwGetPrice("etherwarp_merger", resources, ahFallbackMap)) * 0.80;
        }
        if (Number(ea.tuned_transmission || 0) > 0) {
          modifiers += Number(ea.tuned_transmission) * nwGetPrice("transmission_tuner", resources, ahFallbackMap) * 0.70;
        }
        if (Number(ea.farming_for_dummies_count || 0) > 0) {
          modifiers += Number(ea.farming_for_dummies_count) * nwGetPrice("farming_for_dummies", resources, ahFallbackMap) * 0.50;
        }
        if (Number(ea.wood_singularity_count || 0) > 0) {
          modifiers += Number(ea.wood_singularity_count) * nwGetPrice("wood_singularity", resources, ahFallbackMap) * 0.50;
        }
        if (Number(ea.mana_disintegrator_count || 0) > 0) {
          modifiers += Number(ea.mana_disintegrator_count) * nwGetPrice("mana_disintegrator", resources, ahFallbackMap) * 0.80;
        }
        if (Number(ea.polarvoid || 0) > 0) {
          modifiers += Number(ea.polarvoid) * nwGetPrice("polarvoid_book", resources, ahFallbackMap) * 1.0;
        }
        if (Number(ea.jalapeno_count || 0) > 0) {
          modifiers += Number(ea.jalapeno_count) * nwGetPrice("jalapeno_book", resources, ahFallbackMap) * 0.80;
        }
        if (ea.power_ability_scroll) {
          modifiers += nwGetPrice(ea.power_ability_scroll, resources, ahFallbackMap) * 0.80;
        }
        if (Number(ea.sack_pss || 0) > 0) {
          modifiers += Number(ea.sack_pss) * nwGetPrice("pocket_sack_in_a_sack", resources, ahFallbackMap) * 0.70;
        }
        if (ea.talisman_enrichment) {
          modifiers += nwGetPrice("talisman_enrichment_" + String(ea.talisman_enrichment).toLowerCase(), resources, ahFallbackMap) * 0.50;
        }

        // Nested New Year Cake Bag contents
        let innerTotal = 0;
        let innerUnsoulbound = 0;
        if (id === "NEW_YEAR_CAKE_BAG" && ea.new_year_cake_bag_data) {
          try {
            const rawInner = ea.new_year_cake_bag_data instanceof Uint8Array
              ? await decodeNbtBytes(ea.new_year_cake_bag_data)
              : await decodeNbtBase64(ea.new_year_cake_bag_data);
            const innerItems = rawInner.map(parseItemMeta).filter(Boolean);
            for (const sub of innerItems) {
              const sv = await calculateItemValue(sub, resources, ahFallbackMap, isSoulbound);
              innerTotal += sv.total;
              innerUnsoulbound += sv.unsoulbound;
            }
          } catch (_) {}
        }

        const total = Math.max(0, (base + modifiers) * count + innerTotal);
        return { total, unsoulbound: isSoulbound ? 0 : (Math.max(0, (base + modifiers) * count) + innerUnsoulbound) };
      }

      function xpToSkillLevel(xp, skillKey, resources) {
        const resSkill = resources?.skills?.[skillKey.toUpperCase()];
        if (resSkill?.levels?.length) {
          let lvl = 0, prevReq = 0;
          for (const entry of resSkill.levels) {
            if (xp >= entry.totalExpRequired) {
              lvl = entry.level;
              prevReq = entry.totalExpRequired;
            } else {
              const prog = (xp - prevReq) / Math.max(1, entry.totalExpRequired - prevReq);
              return { level: lvl, progress: Math.max(0, Math.min(1, prog)) };
            }
          }
          return { level: lvl, progress: 1 };
        }
        let lvl = 0;
        for (let i = 1; i < FALLBACK_SKILL_XP.length; i++) {
          if (xp >= FALLBACK_SKILL_XP[i]) lvl = i;
          else {
            return { level: lvl, progress: (xp - FALLBACK_SKILL_XP[i - 1]) / (FALLBACK_SKILL_XP[i] - FALLBACK_SKILL_XP[i - 1]) };
          }
        }
        return { level: FALLBACK_SKILL_XP.length - 1, progress: 1 };
      }

      async function buildComputedProfile(rawProfile, uuid, resources, extras = {}) {
        const member = rawProfile.members?.[uuid] || {};
        const sbXp = Number(member.leveling?.experience || 0);
        const sbLevel = Math.floor(sbXp / 100);
        const sbProgress = sbXp % 100;

        // 1. Skills
        const expMap = member.player_data?.experience || {};
        const skillNames = ["combat", "mining", "farming", "foraging", "fishing", "enchanting", "alchemy", "taming", "carpentry", "hunting", "runecrafting", "social"];
        const skills = {};
        let avgSum = 0, avgCount = 0, hasSkills = false;
        const cosmeticSkills = new Set(["runecrafting", "social"]);
        for (const sk of skillNames) {
          const xp = Number(expMap["SKILL_" + sk.toUpperCase()] || 0);
          if (xp > 0) hasSkills = true;
          const parsed = xpToSkillLevel(xp, sk, resources);
          skills[sk] = { ...parsed, xp };
          if (!cosmeticSkills.has(sk) && sk !== "hunting") {
            avgSum += parsed.level + parsed.progress;
            avgCount++;
          }
        }

        // 2. Currencies (Purse, Co-op Bank + Personal Bank), Sacks & Essence
        const ahFallbackMap = typeof B.getAhLbinByName === "function" ? B.getAhLbinByName() : null;
        const purse = Math.max(0, Number(member.currencies?.coin_purse ?? member.coin_purse ?? 0));
        const coopBank = Math.max(0, Number(rawProfile.banking?.balance ?? 0));
        const personalBank = Math.max(0, Number(member.profile?.bank_account ?? 0));
        const bank = coopBank + personalBank;

        let sacksValue = 0;
        const sacks = member.inventory?.sacks_counts || {};
        for (const [id, qty] of Object.entries(sacks)) {
          if (!(qty > 0)) continue;
          const p = nwGetPrice(id, resources, ahFallbackMap) || resources.bazaar[id] || resources.items[id] || 0;
          if (p > 0) sacksValue += p * qty;
        }

        let essenceValue = 0;
        const essenceObj = member.currencies?.essence || {};
        for (const essType of ["WITHER", "DRAGON", "SPIDER", "UNDEAD", "DIAMOND", "GOLD", "ICE", "CRIMSON", "FOREST"]) {
          const amt = Number(essenceObj[essType]?.current ?? member["essence_" + essType.toLowerCase()] ?? 0);
          if (amt > 0) {
            const ep = nwGetPrice("essence_" + essType.toLowerCase(), resources, ahFallbackMap) || resources.bazaar["ESSENCE_" + essType];
            if (ep > 0) essenceValue += ep * amt;
          }
        }

        // 3. Decode All Inventories & Bags (Armor, Equipment, Talisman, Inv, Ender, Wardrobe, Vault, Backpacks, Hunting Toolkit, Carnival Mask, Potion/Fishing/Quiver/Candy/Sacks Bags)
        const inv = member.inventory || {};
        const sharedInv = member.shared_inventory || {};
        const bag = inv.bag_contents || {};

        const dynamicBagPromises = [];
        const seenBagKeys = new Set(["talisman_bag", "rift_bag", "rift"]);
        for (const [bKey, bVal] of Object.entries(bag)) {
          if (seenBagKeys.has(bKey)) continue;
          seenBagKeys.add(bKey);
          if (bVal?.data) dynamicBagPromises.push(decodeNbtBase64(bVal.data));
        }
        // Legacy top-level bag fallbacks
        for (const legacyKey of ["potion_bag", "fishing_bag", "quiver", "sacks_bag", "hunting_bag", "hunting_toolkit"]) {
          if (!seenBagKeys.has(legacyKey) && member[legacyKey]?.data) {
            seenBagKeys.add(legacyKey);
            dynamicBagPromises.push(decodeNbtBase64(member[legacyKey].data));
          }
        }

        const huntingPayloads = [...new Set([
          inv.hunting_toolkit_contents?.data,
          member.hunting_toolkit?.contents?.data,
          inv.hunting_box_contents?.data,
          member.hunting_box?.data,
          member.shards?.data,
          inv.shard_bag_contents?.data
        ].filter(Boolean))];

        const [
          rawArmor, rawEquip, rawAcc, rawMain, rawEnder, rawWard, rawVault,
          rawCandy, rawCarnival, rawHuntingBox, ...rawDynamicBags
        ] = await Promise.all([
          decodeNbtBase64(inv.inv_armor?.data || member.inv_armor?.data),
          decodeNbtBase64(inv.equipment_contents?.data),
          decodeNbtBase64(bag.talisman_bag?.data || member.talisman_bag?.data),
          decodeNbtBase64(inv.inv_contents?.data || member.inv_contents?.data),
          decodeNbtBase64(inv.ender_chest_contents?.data),
          decodeNbtBase64(inv.wardrobe_contents?.data),
          decodeNbtBase64(inv.personal_vault_contents?.data),
          decodeNbtBase64(inv.candy_inventory_contents?.data || sharedInv.candy_inventory_contents?.data || member.candy_inventory_contents?.data),
          decodeNbtBase64(inv.carnival_mask_inventory_contents?.data || sharedInv.carnival_mask_inventory_contents?.data),
          huntingPayloads.length
            ? Promise.all(huntingPayloads.map(decodeNbtBase64)).then((parts) => parts.flat())
            : Promise.resolve([]),
          ...dynamicBagPromises
        ]);

        const armorItems    = rawArmor.map(parseItemMeta).filter(Boolean);
        const equipItems    = rawEquip.map(parseItemMeta).filter(Boolean);
        const accItems      = rawAcc.map(parseItemMeta).filter(Boolean);
        const mainItems     = rawMain.map(parseItemMeta).filter(Boolean);
        const enderItems    = rawEnder.map(parseItemMeta).filter(Boolean);
        const wardItems     = rawWard.map(parseItemMeta).filter(Boolean);
        const vaultItems    = rawVault.map(parseItemMeta).filter(Boolean);
        const extraBagItems = [
          ...rawCandy, ...rawCarnival, ...rawHuntingBox,
          ...rawDynamicBags.flat()
        ].map(parseItemMeta).filter(Boolean);

        let bpItems = [];
        if (inv.backpack_contents && typeof inv.backpack_contents === "object") {
          for (const bp of Object.values(inv.backpack_contents)) {
            const dec = (await decodeNbtBase64(bp?.data)).map(parseItemMeta).filter(Boolean);
            bpItems = bpItems.concat(dec);
          }
        }
        if (inv.backpack_icons && typeof inv.backpack_icons === "object") {
          for (const bpi of Object.values(inv.backpack_icons)) {
            const dec = (await decodeNbtBase64(bpi?.data)).map(parseItemMeta).filter(Boolean);
            bpItems = bpItems.concat(dec);
          }
        }

        // Hunting / Attribute Box stored stacks (member.attributes.stacks)
        let attrBoxTotal = 0;
        const attrStacks = member.attributes?.stacks || {};
        if (attrStacks && typeof attrStacks === "object") {
          for (const [shardId, shardQty] of Object.entries(attrStacks)) {
            const q = Number(shardQty || 0);
            if (!(q > 0)) continue;
            const sp = nwGetPrice(shardId, resources, ahFallbackMap) ||
                       nwGetPrice("attribute_shard_" + String(shardId).toLowerCase(), resources, ahFallbackMap) ||
                       nwGetPrice("attribute_shard_" + String(shardId).toLowerCase() + "_1", resources, ahFallbackMap);
            if (sp > 0) attrBoxTotal += sp * q;
          }
        }

        async function evaluateItemList(list, forceSoulbound = false) {
          let total = 0;
          let unsoulbound = 0;
          const scored = [];
          for (const it of list) {
            const v = await calculateItemValue(it, resources, ahFallbackMap, forceSoulbound);
            total += v.total;
            unsoulbound += v.unsoulbound;
            if (v.total > 0) scored.push({ name: it.name || it.id, val: v.total });
          }
          scored.sort((a, b) => b.val - a.val);
          const topSummary = scored.slice(0, 3).map((x) => `${x.name} (${formatCompact(x.val)})`).join(", ");
          return { total, unsoulbound, topSummary };
        }

        // 3b. Pets (Active & Menu Pets + Full Pet Score & Portfolio Summary)
        const rawPets = Array.isArray(member.pets_data?.pets)
          ? member.pets_data.pets
          : (Array.isArray(member.pets) ? member.pets : []);
        const petsData = buildProfilePetsSummary(rawPets, resources, ahFallbackMap, member);
        const petsTotal = petsData.totalValue;
        const petsUnsoulbound = petsData.unsoulboundValue;

        // 3c. Museum (Decode actual NBT items, skipping currently borrowed items to prevent double-counting)
        const museumMember = extras?.museum?.members?.[uuid] || null;
        const museumAppraisalVal = Number(museumMember?.value || 0);
        let museumDecodedItems = [];
        let museumBorrowedCount = 0;
        if (museumMember) {
          if (museumMember.items && typeof museumMember.items === "object") {
            for (const entry of Object.values(museumMember.items)) {
              if (!entry) continue;
              if (entry.borrowing) { museumBorrowedCount++; continue; }
              if (entry.items?.data) {
                const dec = (await decodeNbtBase64(entry.items.data)).map(parseItemMeta).filter(Boolean);
                museumDecodedItems = museumDecodedItems.concat(dec);
              }
            }
          }
          if (Array.isArray(museumMember.special)) {
            for (const entry of museumMember.special) {
              if (entry?.items?.data) {
                const dec = (await decodeNbtBase64(entry.items.data)).map(parseItemMeta).filter(Boolean);
                museumDecodedItems = museumDecodedItems.concat(dec);
              }
            }
          }
        }
        const museumEval = await evaluateItemList(museumDecodedItems, true);
        const museumDonated = museumMember
          ? (Object.keys(museumMember.items || {}).length + (Array.isArray(museumMember.special) ? museumMember.special.length : 0))
          : 0;
        const museumValue = museumDecodedItems.length > 0 ? museumEval.total : museumAppraisalVal;
        const museumData = {
          available: Boolean(museumMember),
          value: museumValue,
          appraisalValue: museumAppraisalVal,
          donated: museumDonated,
          borrowed: museumBorrowedCount,
          appraisal: Boolean(museumMember?.appraisal)
        };

        const gearEval    = await evaluateItemList([...armorItems, ...equipItems], false);
        const accEval     = await evaluateItemList(accItems, false);
        const invEval     = await evaluateItemList(mainItems, false);
        const wardEval    = await evaluateItemList(wardItems, false);
        const vaultBpEval = await evaluateItemList([...enderItems, ...vaultItems, ...bpItems], false);
        const bagsEval    = await evaluateItemList(extraBagItems, false);
        const bagsTotal   = bagsEval.total + attrBoxTotal;
        const bagsUnsoul  = bagsEval.unsoulbound + attrBoxTotal;
        const storageCombined = invEval.total + wardEval.total + vaultBpEval.total + bagsTotal;

        const nwBreakdown = {
          purse,
          bank,
          coopBank,
          personalBank,
          sacks: sacksValue,
          essence: essenceValue,
          pets: petsTotal,
          gear: gearEval.total,
          accessories: accEval.total,
          inventory: invEval.total,
          wardrobe: wardEval.total,
          vaultStorage: vaultBpEval.total,
          bags: bagsTotal,
          storage: storageCombined,
          museum: museumValue,
          tips: {
            gear: gearEval.topSummary,
            accessories: accEval.topSummary,
            inventory: invEval.topSummary,
            wardrobe: wardEval.topSummary,
            vaultStorage: vaultBpEval.topSummary,
            bags: bagsEval.topSummary
          }
        };
        const totalNetworth =
          purse + bank + sacksValue + essenceValue + petsTotal +
          gearEval.total + accEval.total + storageCombined + museumValue;
        const unsoulboundNetworth =
          purse + bank + sacksValue + essenceValue + petsUnsoulbound +
          gearEval.unsoulbound + accEval.unsoulbound +
          invEval.unsoulbound + wardEval.unsoulbound + vaultBpEval.unsoulbound + bagsUnsoul;

        // 4. Accessories & Magical Power
        const accBag = member.accessory_bag_storage || {};
        const rarityCounts = { MYTHIC: 0, LEGENDARY: 0, EPIC: 0, RARE: 0, UNCOMMON: 0, COMMON: 0, SPECIAL: 0 };
        accItems.forEach((it) => {
          const r = it.rarity === "VERY SPECIAL" ? "SPECIAL" : it.rarity;
          if (rarityCounts[r] !== undefined) rarityCounts[r]++;
        });
        const tuning = accBag.tuning?.slot_0 || {};

        // 5. Core Stats Estimate (Base + SkyBlock Level + Skills + Tuning + Equipped Lore Stats)
        const stats = {
          Health: 100 + sbLevel * 5 + (skills.farming.level + skills.fishing.level) * 4 + (tuning.health || 0) * 5,
          Defense: skills.mining.level * 2 + (tuning.defense || 0) * 1,
          Strength: skills.foraging.level * 2 + sbLevel + (tuning.strength || 0) * 1,
          "Crit Chance": Math.min(100, 30 + skills.combat.level * 0.5 + (tuning.crit_chance || 0) * 0.2),
          "Crit Damage": 50 + (tuning.crit_damage || 0) * 1,
          Intelligence: (skills.enchanting.level + skills.alchemy.level) * 2 + (tuning.intelligence || 0) * 2,
          Speed: 100 + (tuning.walk_speed || 0) * 1.5,
          "Magic Find": 10 + (skills.taming.level * 0.2),
          "Foraging Fortune": skills.foraging.level * 4,
          "Mining Fortune": skills.mining.level * 4,
          "Farming Fortune": skills.farming.level * 4
        };

        const statRegex = /^(Health|Defense|Strength|Crit Chance|Crit Damage|Intelligence|Speed|Magic Find|Foraging Fortune|Mining Fortune|Farming Fortune):\s*\+([\d,.]+)/;
        for (const piece of [...armorItems, ...equipItems]) {
          for (const line of piece.lore) {
            const m = line.match(statRegex);
            if (m && stats[m[1]] !== undefined) {
              stats[m[1]] += parseFloat(m[2].replace(/,/g, "")) || 0;
            }
          }
        }

        // 6. Slayers (Zombie, Spider, Wolf, Enderman, Blaze, Vampire)
        const SLAYER_XP_TABLES = {
          zombie:   [5, 15, 200, 1000, 5000, 20000, 100000, 400000, 1000000],
          spider:   [5, 25, 200, 1000, 5000, 20000, 100000, 400000, 1000000],
          wolf:     [10, 30, 250, 1500, 5000, 20000, 100000, 400000, 1000000],
          enderman: [10, 30, 250, 1500, 5000, 20000, 100000, 400000, 1000000],
          blaze:    [10, 30, 250, 1500, 5000, 20000, 100000, 400000, 1000000],
          vampire:  [20, 75, 240, 840, 2400]
        };
        const rawSlayers = member.slayer?.slayer_bosses || {};
        const slayers = {};
        let totalSlayerXp = 0;
        for (const [boss, reqs] of Object.entries(SLAYER_XP_TABLES)) {
          const xp = Number(rawSlayers[boss]?.xp || 0);
          totalSlayerXp += xp;
          let lvl = 0;
          for (let i = 0; i < reqs.length; i++) {
            if (xp >= reqs[i]) lvl = i + 1;
          }
          slayers[boss] = { level: lvl, xp, max: reqs.length };
        }

        // 7. Dungeons / Catacombs & Class Levels
        const CATA_XP = [
          0, 50, 125, 235, 395, 625, 955, 1425, 2095, 3045,
          4385, 6275, 8940, 12700, 17960, 25340, 35640, 50040, 70040, 97640,
          135640, 188140, 259640, 356640, 488640, 668640, 911640, 1239640, 1684640, 2284640,
          3084640, 4149640, 5559640, 7459640, 9959640, 13259640, 17559640, 23159640, 30359640, 39559640,
          51559640, 66559640, 85559640, 109559640, 139559640, 177559640, 225559640, 285559640, 360559640, 453559640,
          569809640
        ];
        function xpToCataLevel(xp) {
          let lvl = 0;
          for (let i = 1; i < CATA_XP.length; i++) {
            if (xp >= CATA_XP[i]) lvl = i; else break;
          }
          return lvl;
        }
        const rawDungeons = member.dungeons || {};
        const cataXp = Number(rawDungeons.dungeon_types?.catacombs?.experience || 0);
        const cataLevel = xpToCataLevel(cataXp);
        const dungeonClasses = {};
        for (const cls of ["healer", "mage", "berserk", "archer", "tank"]) {
          const cxp = Number(rawDungeons.player_classes?.[cls]?.experience || 0);
          dungeonClasses[cls] = xpToCataLevel(cxp);
        }

        const readNodeLevel = (v) => {
          if (typeof v === "number" && Number.isFinite(v)) return v;
          if (v && typeof v === "object") return Number(v.level ?? v.tier ?? v.value ?? 0) || 0;
          return Number(v || 0) || 0;
        };
        const normalizeTreeNodes = (rawObj) => {
          const out = {};
          const disabled = [];
          if (!rawObj || typeof rawObj !== "object") return { nodes: out, disabled };
          for (const [k, v] of Object.entries(rawObj)) {
            if (k === "selected_ability" || k === "nodes_disabled" || k === "disabled_nodes") continue;
            const lk = String(k).toLowerCase();
            const lv = readNodeLevel(v);
            if (lv > 0) out[lk] = lv;
            if (v && typeof v === "object" && (v.disabled === true || v.enabled === false || v.active === false)) {
              disabled.push(lk);
            }
          }
          return { nodes: out, disabled };
        };

        // 8. Mining Core / Heart of the Mountain (HOTM)
        const HOTM_XP = [0, 3000, 12000, 37000, 97000, 197000, 347000, 557000, 847000, 1247000];
        const mc = member.mining_core || {};
        const skillTree = member.skill_tree || {};
        const rawHotmNodes = skillTree.nodes?.mining || skillTree.nodes?.MINING || mc.nodes || {};
        const parsedHotm = normalizeTreeNodes(rawHotmNodes);
        const hotmNodes = parsedHotm.nodes;
        const hotmDisabledSet = new Set(parsedHotm.disabled);
        const rawHotmDisabled = mc.nodes_disabled || skillTree.nodes_disabled?.mining || rawHotmNodes.nodes_disabled;
        if (Array.isArray(rawHotmDisabled)) {
          rawHotmDisabled.forEach((k) => hotmDisabledSet.add(String(k).toLowerCase()));
        } else if (rawHotmDisabled && typeof rawHotmDisabled === "object") {
          for (const [k, flag] of Object.entries(rawHotmDisabled)) {
            if (flag) hotmDisabledSet.add(String(k).toLowerCase());
          }
        }
        const hotmSelectedAbility = String(
          mc.selected_pickaxe_ability ||
          skillTree.selected_ability?.mining ||
          skillTree.selected_ability?.MINING ||
          rawHotmNodes.selected_ability ||
          ""
        ).toLowerCase();
        const hotmXp = Math.max(Number(skillTree.experience?.mining || 0), Number(skillTree.experience?.MINING || 0), Number(mc.experience || 0));
        const powderMithril = Number(mc.powder_mithril || 0) + Number(mc.powder_spent_mithril || 0);
        const powderGemstone = Number(mc.powder_gemstone || 0) + Number(mc.powder_spent_gemstone || 0);
        const powderGlacite = Number(mc.powder_glacite || 0) + Number(mc.powder_spent_glacite || 0);
        const hotmUnlocked = hotmXp > 0 || Boolean(mc.received_free_tier) || Object.keys(hotmNodes).length > 0 || powderMithril > 0;
        let hotmTier = hotmUnlocked ? 1 : 0;
        for (let i = 1; i < HOTM_XP.length; i++) {
          if (hotmXp >= HOTM_XP[i]) hotmTier = i + 1;
        }
        const quickForgeLvl = Number(hotmNodes.forge_time || hotmNodes.quick_forge || 0);
        const quickForgeMult = quickForgeLvl <= 0 ? 1 : Math.max(0.7, 1 - (quickForgeLvl >= 20 ? 0.30 : (0.10 + quickForgeLvl * 0.005)));
        const hotm = {
          tier: hotmTier,
          xp: hotmXp,
          quickForgeLvl,
          powderMithril,
          powderGemstone,
          powderGlacite,
          nodes: hotmNodes,
          disabled: [...hotmDisabledSet],
          selectedAbility: hotmSelectedAbility
        };

        // 8b. Foraging Core / Heart of the Forest (HOTF)
        const HOTF_XP = [0, 3000, 12000, 37000, 97000, 197000, 347000, 547000];
        const fg = member.foraging || {};
        const fc = member.foraging_core || fg.core || {};
        const cur = member.currencies || {};
        const rawHotfNodes = skillTree.nodes?.foraging || skillTree.nodes?.FORAGING || skillTree.foraging?.nodes || fg.nodes || fc.nodes || {};
        const parsedHotf = normalizeTreeNodes(rawHotfNodes);
        const hotfNodes = parsedHotf.nodes;
        const hotfDisabledSet = new Set(parsedHotf.disabled);
        const rawHotfDisabled = fc.nodes_disabled || fg.nodes_disabled || skillTree.nodes_disabled?.foraging || rawHotfNodes.nodes_disabled;
        if (Array.isArray(rawHotfDisabled)) {
          rawHotfDisabled.forEach((k) => hotfDisabledSet.add(String(k).toLowerCase()));
        } else if (rawHotfDisabled && typeof rawHotfDisabled === "object") {
          for (const [k, flag] of Object.entries(rawHotfDisabled)) {
            if (flag) hotfDisabledSet.add(String(k).toLowerCase());
          }
        }
        const hotfSelectedAbility = String(
          fc.selected_ability ||
          fg.selected_ability ||
          skillTree.selected_ability?.foraging ||
          skillTree.selected_ability?.FORAGING ||
          rawHotfNodes.selected_ability ||
          ""
        ).toLowerCase();
        const hotfXp = Math.max(
          Number(skillTree.experience?.foraging || 0),
          Number(skillTree.experience?.FORAGING || 0),
          Number(skillTree.foraging?.experience || 0),
          Number(fg.experience || 0),
          Number(fc.experience || 0)
        );
        const whisperBuckets = {
          forestCurrent: 0,
          forestSpent: 0,
          forestTotal: 0,
          desertCurrent: 0,
          desertSpent: 0,
          desertTotal: 0
        };
        const visitedWhisperObjs = new WeakSet();
        const collectWhispers = (node, path, depth) => {
          if (!node || typeof node !== "object" || depth > 5 || visitedWhisperObjs.has(node)) return;
          visitedWhisperObjs.add(node);
          for (const [k, v] of Object.entries(node)) {
            const nextPath = path ? path + "." + k : k;
            if (v !== null && v !== undefined && typeof v === "object" && !Array.isArray(v)) {
              collectWhispers(v, nextPath, depth + 1);
              continue;
            }
            const num = Number(v);
            if (v === "" || v === null || v === undefined || typeof v === "boolean" || !Number.isFinite(num) || num <= 0) continue;
            if (!/whisper/i.test(nextPath)) continue;
            const isForest = /forest/i.test(nextPath);
            const isDesert = /desert/i.test(nextPath);
            if (!isForest && !isDesert) continue;
            const isSpent = /spent/i.test(nextPath);
            const isTotal = /(?:^|[._])total(?:$|[._])/i.test(nextPath);
            if (isForest) {
              if (isTotal) whisperBuckets.forestTotal = Math.max(whisperBuckets.forestTotal, num);
              else if (isSpent) whisperBuckets.forestSpent = Math.max(whisperBuckets.forestSpent, num);
              else whisperBuckets.forestCurrent = Math.max(whisperBuckets.forestCurrent, num);
            }
            if (isDesert) {
              if (isTotal) whisperBuckets.desertTotal = Math.max(whisperBuckets.desertTotal, num);
              else if (isSpent) whisperBuckets.desertSpent = Math.max(whisperBuckets.desertSpent, num);
              else whisperBuckets.desertCurrent = Math.max(whisperBuckets.desertCurrent, num);
            }
          }
        };
        collectWhispers(fg, "foraging", 0);
        collectWhispers(fc, "foraging_core", 0);
        collectWhispers(cur, "currencies", 0);
        collectWhispers(skillTree, "skill_tree", 0);
        collectWhispers(mc, "mining_core", 0);
        if (member.player_data && typeof member.player_data === "object") {
          for (const [k, v] of Object.entries(member.player_data)) {
            if (/whisper|forag|hotf|skill_tree/i.test(k)) {
              collectWhispers({ [k]: v }, "player_data", 0);
            }
          }
        }
        for (const [k, v] of Object.entries(member)) {
          if (/whisper/i.test(k)) {
            collectWhispers({ [k]: v }, "member", 0);
          }
        }
        const whispersCurrent = whisperBuckets.forestCurrent;
        const whispersSpent = whisperBuckets.forestSpent;
        const whispersTotal = Math.max(whisperBuckets.forestTotal, whispersCurrent + whispersSpent);
        const desertWhispersCurrent = whisperBuckets.desertCurrent;
        const desertWhispersSpent = whisperBuckets.desertSpent;
        const desertWhispersTotal = Math.max(whisperBuckets.desertTotal, desertWhispersCurrent + desertWhispersSpent);

        let cotfLvl = 0;
        for (const k of ["center_of_the_forest", "center_of_forest", "centre_of_the_forest", "peak_of_the_forest", "heart_of_the_forest", "cotf", "special_0"]) {
          const lv = readNodeLevel(hotfNodes[k] ?? fg[k] ?? fc[k]);
          if (lv > 0) { cotfLvl = lv; break; }
        }
        if (cotfLvl === 0 && hotfNodes && typeof hotfNodes === "object") {
          for (const [k, v] of Object.entries(hotfNodes)) {
            if (/center|centre|peak|cotf|special/i.test(k)) {
              const lv = readNodeLevel(v);
              if (lv > 0) { cotfLvl = lv; break; }
            }
          }
        }
        const hotfUnlocked = hotfXp > 0 || whispersTotal > 0 || desertWhispersTotal > 0 || Object.keys(hotfNodes).length > 0;
        let hotfTier = hotfUnlocked ? 1 : 0;
        for (let i = 1; i < HOTF_XP.length; i++) {
          if (hotfXp >= HOTF_XP[i]) hotfTier = i + 1;
        }
        const hotf = {
          tier: hotfTier,
          xp: hotfXp,
          cotfLvl,
          whispersCurrent,
          whispersSpent,
          whispersTotal,
          desertWhispersTotal,
          nodes: hotfNodes,
          disabled: [...hotfDisabledSet],
          selectedAbility: hotfSelectedAbility
        };

        // 9. Dwarven Forge Cooldowns
        const FORGE_DURATIONS_MIN = {
          REFINED_DIAMOND: 480, REFINED_MITHRIL: 360, REFINED_TITANIUM: 720, REFINED_TUNGSTEN: 60, REFINED_UMBER: 60,
          FUEL_TANK: 600, BEJEWELED_HANDLE: 30, DRILL_ENGINE: 1800, GOLDEN_PLATE: 360, MITHRIL_PLATE: 1080,
          GEMSTONE_MIXTURE: 240, GLACITE_AMALGAMATION: 240, PERFECT_JASPER_GEM: 1200, PERFECT_RUBY_GEM: 1200,
          PERFECT_JADE_GEM: 1200, PERFECT_AMBER_GEM: 1200, PERFECT_SAPPHIRE_GEM: 1200, PERFECT_TOPAZ_GEM: 1200,
          PERFECT_AMETHYST_GEM: 1200, PERFECT_OPAL_GEM: 1200, PERFECT_ONYX_GEM: 1200, PERFECT_AQUAMARINE_GEM: 1200,
          PERFECT_CITRINE_GEM: 1200, PERFECT_PERIDOT_GEM: 1200, TITANIUM_DRILL_1: 240, TITANIUM_DRILL_2: 240,
          TITANIUM_DRILL_3: 240, TITANIUM_DRILL_4: 240, DIVAN_DRILL: 30, DIVAN_HELMET: 1440, DIVAN_CHESTPLATE: 1440,
          DIVAN_LEGGINGS: 1440, DIVAN_BOOTS: 1440, POWER_CRYSTAL: 120, RUBY_POLISHED_DRILL_ENGINE: 1200,
          SAPPHIRE_POLISHED_DRILL_ENGINE: 1200, AMBER_POLISHED_DRILL_ENGINE: 3000, TITANIUM_TESSERACT: 360,
          PET_AMMONITE: 4320, PET_MOLE: 4320, PET_TYRANNOSAURUS: 10080, PET_SPINOSAURUS: 10080, PET_GOBLIN: 10080,
          PET_ANKYLOSAURUS: 10080, PET_PENGUIN: 10080, PET_MAMMOTH: 10080, TUNGSTEN_PLATE: 180, UMBER_PLATE: 180
        };
        const forgeRaw = member.forge?.forge_processes?.forge_1 || {};
        const forgeSlots = [];
        for (const [slotKey, proc] of Object.entries(forgeRaw)) {
          if (!proc || !proc.id) continue;
          const baseMin = FORGE_DURATIONS_MIN[proc.id] || 0;
          const startTime = Number(proc.startTime || 0);
          const durationMs = baseMin > 0 ? Math.round(baseMin * 60000 * quickForgeMult) : 0;
          const endTime = durationMs > 0 && startTime > 0 ? startTime + durationMs : 0;
          const cleanName = String(proc.id).replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
          forgeSlots.push({
            slot: Number(proc.slot || slotKey) || slotKey,
            id: proc.id,
            name: cleanName,
            startTime,
            endTime
          });
        }
        forgeSlots.sort((a, b) => Number(a.slot) - Number(b.slot));

        // 10. Experimentation Table Status (resets at 00:00 UTC)
        const expRaw = member.experimentation || {};
        const nowObj = new Date();
        const utcStartToday = Date.UTC(nowObj.getUTCFullYear(), nowObj.getUTCMonth(), nowObj.getUTCDate(), 0, 0, 0);
        const utcNextReset = utcStartToday + 86400000;
        const pairLast = Math.max(Number(expRaw.pairings?.last_claimed || 0), Number(expRaw.pairings?.last_attempt || 0));
        const simonLast = Math.max(Number(expRaw.simon?.last_claimed || 0), Number(expRaw.simon?.last_attempt || 0));
        const numLast = Math.max(Number(expRaw.numbers?.last_claimed || 0), Number(expRaw.numbers?.last_attempt || 0));
        const lastExpTs = Math.max(pairLast, simonLast, numLast);
        const experimentation = {
          superpairsDone: pairLast >= utcStartToday,
          chronomatronDone: simonLast >= utcStartToday,
          ultrasequencerDone: numLast >= utcStartToday,
          doneToday: lastExpTs >= utcStartToday,
          lastActivityMs: lastExpTs,
          resetsAtUtc: utcNextReset
        };

        // 9. Minions (union of crafted_generators across co-op members + community slots)
        const uniqueMinions = new Set();
        for (const mObj of Object.values(rawProfile.members || {})) {
          const gens = mObj?.player_data?.crafted_generators || mObj?.crafted_generators || [];
          if (Array.isArray(gens)) gens.forEach((g) => uniqueMinions.add(g));
        }
        const uniqueCrafts = uniqueMinions.size;
        let baseSlots = 5;
        let nextSlotReq = null;
        for (let i = 1; i < MINION_SLOT_THRESHOLDS.length; i++) {
          if (uniqueCrafts >= MINION_SLOT_THRESHOLDS[i]) baseSlots = 5 + i;
          else { nextSlotReq = MINION_SLOT_THRESHOLDS[i]; break; }
        }
        const commUpgrades = rawProfile.community_upgrades?.upgrade_states || [];
        let commSlots = 0;
        if (Array.isArray(commUpgrades)) {
          commSlots = commUpgrades.filter((u) => u?.upgrade === "minion_slots" && u?.tier).reduce((mx, u) => Math.max(mx, Number(u.tier || 0)), 0);
        }
        const minions = {
          uniqueCrafts,
          baseSlots,
          communitySlots: commSlots,
          totalSlots: baseSlots + commSlots,
          nextSlotReq: nextSlotReq || 0,
          nextSlotCraftsNeeded: nextSlotReq ? Math.max(0, nextSlotReq - uniqueCrafts) : 0,
          craftedGenerators: Array.from(uniqueMinions)
        };

        // 10. Collections (co-op union compared against /api/collections tiers + Boss Collections)
        const coopCol = {};
        const personalCol = member?.collection || {};
        for (const mObj of Object.values(rawProfile.members || {})) {
          const cObj = mObj?.collection || {};
          for (const [ck, cv] of Object.entries(cObj)) {
            coopCol[ck] = (coopCol[ck] || 0) + Number(cv || 0);
          }
        }
        const colDefs = resources?.collections || {};
        const colIds = Object.keys(colDefs);
        let colUnlocked = 0, colMaxed = 0, colTiersDone = 0, colTiersTotal = 0;
        const keyColStatus = {};
        const colCategories = {};
        for (const cid of colIds) {
          const amt = Math.max(0, Number(coopCol[cid] || 0));
          const pAmt = Math.max(0, Number(personalCol[cid] || 0));
          const def = colDefs[cid];
          const tiersArr = Array.isArray(def.tiers) ? def.tiers : [];
          const maxT = Number(def.maxTiers || tiersArr.length || 0);
          let tierReached = 0;
          let prevReq = 0;
          if (amt > 0) {
            colUnlocked++;
            for (const t of tiersArr) {
              const req = Number(t.amountRequired || 0);
              const tNum = Number(t.tier || 0);
              if (amt >= req && tNum >= tierReached) {
                tierReached = tNum;
                prevReq = req;
              }
            }
          }
          const isMaxed = maxT > 0 && tierReached >= maxT;
          if (isMaxed) colMaxed++;
          colTiersDone += tierReached;
          colTiersTotal += maxT;
          const nextTierObj = isMaxed ? null : (tiersArr.find((t) => Number(t.tier || 0) === tierReached + 1) || tiersArr.find((t) => Number(t.tier || 0) > tierReached) || null);
          const maxTierObj = tiersArr.length ? tiersArr[tiersArr.length - 1] : null;
          const catKey = String(def.category || "OTHER").toUpperCase();
          if (!colCategories[catKey]) colCategories[catKey] = [];
          colCategories[catKey].push({
            id: cid,
            name: def.name || cid,
            category: catKey,
            amount: amt,
            personal: pAmt,
            tier: tierReached,
            maxTier: maxT,
            maxed: isMaxed,
            unlocked: amt > 0,
            prevReq,
            nextTier: nextTierObj ? Number(nextTierObj.tier || 0) : 0,
            nextReq: nextTierObj ? Number(nextTierObj.amountRequired || 0) : Number(maxTierObj?.amountRequired || 0),
            maxReq: Number(maxTierObj?.amountRequired || 0),
            nextUnlocks: nextTierObj && Array.isArray(nextTierObj.unlocks) ? nextTierObj.unlocks.slice(0, 3) : []
          });
          if (KEY_COLLECTIONS.includes(cid)) {
            keyColStatus[cid] = { name: def.name, tier: tierReached, max: maxT, amount: amt };
          }
        }
        // Derive Boss Collections from Catacombs + Master Catacombs floor completions
        const normFloorComps = rawDungeons.dungeon_types?.catacombs?.tier_completions || {};
        const masterFloorComps = rawDungeons.dungeon_types?.master_catacombs?.tier_completions || {};
        const bossItems = [];
        let bossHasAny = false;
        for (const bd of BOSS_COLLECTION_DEFS) {
          const runs = Math.max(0, Math.round(Number(normFloorComps[bd.floor] || 0) + Number(masterFloorComps[bd.floor] || 0)));
          if (runs > 0) bossHasAny = true;
          let tReached = 0, prevR = 0;
          for (let ti = 0; ti < bd.tiers.length; ti++) {
            if (runs >= bd.tiers[ti]) {
              tReached = ti + 1;
              prevR = bd.tiers[ti];
            }
          }
          const maxT = bd.tiers.length;
          const isMaxed = tReached >= maxT;
          const nextIdx = isMaxed ? -1 : tReached;
          bossItems.push({
            id: bd.id,
            name: bd.name,
            category: "BOSS",
            amount: runs,
            personal: runs,
            tier: tReached,
            maxTier: maxT,
            maxed: isMaxed,
            unlocked: runs > 0,
            prevReq: prevR,
            nextTier: isMaxed ? 0 : (tReached + 1),
            nextReq: isMaxed ? bd.tiers[maxT - 1] : bd.tiers[nextIdx],
            maxReq: bd.tiers[maxT - 1],
            nextUnlocks: nextIdx >= 0 && bd.unlocks[nextIdx] ? [bd.unlocks[nextIdx]] : []
          });
        }
        if (bossItems.length) {
          colCategories.BOSS = bossItems;
        }
        const collections = {
          available: Object.keys(coopCol).length > 0,
          schemaVersion: 2,
          unlocked: colUnlocked || Object.keys(coopCol).length,
          maxed: colMaxed,
          total: colIds.length || Object.keys(coopCol).length,
          tiersDone: colTiersDone,
          tiersTotal: colTiersTotal,
          redstoneTier: keyColStatus.REDSTONE?.tier ?? 0,
          redstoneMax: keyColStatus.REDSTONE?.max ?? 16,
          keyStatus: keyColStatus,
          categories: colCategories,
          bossAvailable: bossHasAny
        };

        // 11. Garden (from /api/garden)
        const rawGarden = extras?.garden?.garden || null;
        let garden = { available: false, level: 0, plotsUnlocked: 0, visitorsServed: 0, cropMilestones: 0 };
        if (rawGarden) {
          const gXp = Number(rawGarden.garden_experience || 0);
          let gLvl = 1;
          for (let i = 0; i < GARDEN_LVL_XP.length; i++) {
            if (gXp >= GARDEN_LVL_XP[i]) gLvl = i + 1;
          }
          if (gXp > 60070) gLvl = 15 + Math.floor((gXp - 60070) / 10000);
          const plotsUnlocked = Array.isArray(rawGarden.unlocked_plots_ids) ? rawGarden.unlocked_plots_ids.length : 0;
          const visitorsServed = Number(rawGarden.commission_data?.total_completed || 0);
          const crops = rawGarden.resources_collected || {};
          const cropsActive = Object.values(crops).filter((v) => Number(v || 0) >= 10000).length;
          garden = {
            available: true,
            level: gLvl,
            xp: gXp,
            plotsUnlocked,
            visitorsServed,
            cropMilestones: cropsActive
          };
        }

        // 12. Rift (Timecharms, Motes, Enigma Souls)
        const rawRift = member.rift || {};
        const securedTrophies = Array.isArray(rawRift.gallery?.secured_trophies) ? rawRift.gallery.secured_trophies : [];
        const rift = {
          timecharms: securedTrophies.length,
          maxTimecharms: 8,
          enigmaSouls: Array.isArray(rawRift.enigma?.found_souls) ? rawRift.enigma.found_souls.length : 0,
          motes: Number(member.currencies?.motes_purse || 0),
          lifetimeMotes: Number(member.player_stats?.rift?.lifetime_motes_earned || 0)
        };

        return {
          profileId: rawProfile.profile_id,
          profileName: rawProfile.cute_name || "Profile",
          gameMode: rawProfile.game_mode || "normal",
          selected: Boolean(rawProfile.selected),
          sbLevel,
          sbProgress,
          hasSkills,
          skillAvg: hasSkills ? (avgSum / Math.max(1, avgCount)).toFixed(2) : "API Off",
          skills,
          stats,
          totalNetworth,
          unsoulboundNetworth,
          nwLivePrices: Boolean(resources?.hasLivePrices),
          nwBreakdown,
          slayers,
          totalSlayerXp,
          dungeons: {
            catacombs: cataLevel,
            catacombsXp: cataXp,
            classes: dungeonClasses,
            selectedClass: rawDungeons.selected_dungeon_class || "berserk"
          },
          hotm,
          hotf,
          attributeShards: SB.shards && typeof SB.shards.extractProfileShards === "function"
            ? SB.shards.extractProfileShards(member, [...mainItems, ...enderItems, ...vaultItems, ...bpItems, ...extraBagItems], { sacksCounts: inv.sacks_counts })
            : { ownedMap: {}, extraUnknown: [], uniqueOwned: 0, uniqueSyphoned: 0, maxedCount: 0, totalCatalog: 0, totalSyphonedCount: 0, totalBoxCount: 0, totalInvCount: 0, totalShardsCount: 0 },
          forgeSlots,
          experimentation,
          minions,
          collections,
          pets: petsData,
          garden,
          museum: museumData,
          rift,
          accessories: {
            magicalPower: accBag.highest_magical_power || 0,
            selectedPower: accBag.selected_power || "None",
            unlockedPowers: Array.isArray(accBag.unlocked_powers) ? accBag.unlocked_powers.length : 0,
            bagUpgrades: accBag.bag_upgrades_purchased || 0,
            count: accItems.length,
            rarityCounts,
            tuning,
            items: accItems.map((it) => ({
              id: it.id,
              name: it.name,
              rarity: it.rarity,
              recomb: Boolean(it.recomb)
            }))
          }
        };
      }

      async function searchPlayer(ign, forceRefresh = false, preferredProfileId = null) {
        const btn = document.getElementById("searchPlayerBtn");
        const contentEl = document.getElementById("statContent");
        const prevContentHtml = contentEl ? contentEl.innerHTML : "";
        if (btn) {
          btn.disabled = true;
          btn.textContent = "...";
        }
        showStatError(null);
        if (contentEl && SB.renderSkeleton) {
          contentEl.innerHTML = SB.renderSkeleton("profile", 4);
        }
        try {
          const [resources, profRes] = await Promise.all([
            ensureResources(forceRefresh),
            fetch(`/api/hypixel?user=${encodeURIComponent(ign.trim())}${forceRefresh ? "&refresh=1" : ""}`),
            SB.shards && typeof SB.shards.ensureShardCatalogReady === "function"
              ? SB.shards.ensureShardCatalogReady(3500)
              : Promise.resolve()
          ]);
          const data = await profRes.json();
          if (!profRes.ok) throw new Error(data.error || `Error ${profRes.status}`);
          const rawProfiles = data?.hypixel?.profiles || [];
          if (!rawProfiles.length) throw new Error(`No SkyBlock profiles found for "${data.username}".`);

          const selectedRaw =
            (preferredProfileId && rawProfiles.find((p) => p.profile_id === preferredProfileId)) ||
            rawProfiles.find((p) => p.selected) ||
            rawProfiles[0];
          const extraByProfile = {};
          if (selectedRaw?.profile_id) {
            const pid = encodeURIComponent(selectedRaw.profile_id);
            const rQ = forceRefresh ? "&refresh=1" : "";
            const [gRes, mRes] = await Promise.all([
              fetch(`/api/garden?profile=${pid}${rQ}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
              fetch(`/api/museum?profile=${pid}${rQ}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
            ]);
            extraByProfile[selectedRaw.profile_id] = { garden: gRes, museum: mRes };
          }
          const computed = [];
          for (const rp of rawProfiles) {
            const profObj = await buildComputedProfile(rp, data.uuid, resources, extraByProfile[rp.profile_id] || {});
            recordNetworthSnapshot(profObj.profileId, profObj.totalNetworth);
            computed.push(profObj);
          }
          const active =
            (preferredProfileId && computed.find((p) => p.profileId === preferredProfileId)) ||
            computed.find((p) => p.selected) ||
            computed[0];
          const fetchedLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          B.statState = {
            ...(B.statState || {}),
            username: data.username,
            uuid: data.uuid,
            profiles: computed,
            selectedProfileId: active.profileId,
            lastFetched: fetchedLabel,
            isDemo: false
          };
          const cacheKey = String(data.username || "").trim().toLowerCase();
          profileIgnCache.delete(cacheKey);
          profileIgnCache.set(cacheKey, {
            username: data.username,
            uuid: data.uuid,
            profiles: computed,
            lastFetched: fetchedLabel,
            cachedAt: Date.now()
          });
          pruneProfileIgnCache();
          saveStats();
          renderStats();
          if (B.syncProfileToDailies) B.syncProfileToDailies(false);
          notifyDropMenuProfile(true);
          showToast(`Loaded ${data.username} (${active.profileName})`);
          return true;
        } catch (err) {
          if (contentEl) contentEl.innerHTML = prevContentHtml;
          showStatError(err.message || "Lookup failed.");
          return false;
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Search";
          }
        }
      }

      function loadDemoProfile() {
        const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
        const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
        const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

        const prefixes = ["Demo", "Sky", "Hyper", "Void", "Crimson", "Emerald", "Mythic", "Shadow", "Star", "Iron"];
        const suffixes = ["Forager", "Miner", "Farmer", "Slayer", "Mage", "Archer", "Fisher", "Alchemist", "Tamer", "Grinder"];
        const fruitNames = ["Lime", "Peach", "Mango", "Kiwi", "Papaya", "Coconut", "Lemon", "Blueberry", "Raspberry", "Watermelon", "Orange", "Pomegranate", "Apple", "Strawberry", "Tomato", "Grapes"];
        const gameModes = ["normal", "normal", "normal", "ironman", "ironman", "island"];
        const powers = ["silky", "bloody", "shaded", "itchy", "sighted", "scorching", "hurtful", "fortuitous", "sweet", "bizarre", "strong", "luxurious"];

        // Roll a random progression tier (0.05 = early-game -> 1.0 = endgame)
        const tier = 0.05 + Math.random() * 0.95;
        const sbLevel = clamp(Math.round(15 + tier * 395 + randInt(-25, 25)), 10, 440);
        const sbProgress = randInt(0, 99);

        const skillCaps = {
          combat: 60, mining: 60, farming: 60, foraging: 54,
          fishing: 50, enchanting: 60, alchemy: 50, taming: 60,
          carpentry: 50, hunting: 25, runecrafting: 25, social: 25
        };

        const skills = {};
        const cosmeticOrExcluded = new Set(["runecrafting", "social", "hunting"]);
        let avgSum = 0;
        let avgCount = 0;

        for (const [sk, cap] of Object.entries(skillCaps)) {
          const spread = randInt(-12, 12);
          const lvl = clamp(Math.round(cap * (0.15 + tier * 0.85) + spread), 1, cap);
          const progress = lvl >= cap ? 1 : Number(Math.random().toFixed(2));
          skills[sk] = { level: lvl, progress };
          if (!cosmeticOrExcluded.has(sk)) {
            avgSum += lvl + (lvl >= cap ? 0 : progress);
            avgCount++;
          }
        }

        const skillAvg = (avgSum / Math.max(1, avgCount)).toFixed(2);

        // Randomize accessories & calculate matching Magical Power and tuning points
        const rarityCounts = {
          MYTHIC: clamp(Math.round(tier * 14 + randInt(-3, 3)), 0, 18),
          LEGENDARY: clamp(Math.round(tier * 28 + randInt(-5, 5)), 0, 34),
          EPIC: clamp(Math.round(tier * 30 + randInt(-6, 6)), 1, 36),
          RARE: clamp(Math.round(4 + tier * 20 + randInt(-4, 4)), 1, 26),
          UNCOMMON: clamp(Math.round(4 + tier * 12 + randInt(-3, 3)), 1, 18),
          COMMON: clamp(Math.round(2 + tier * 6 + randInt(-2, 2)), 1, 12),
          SPECIAL: randInt(0, Math.max(1, Math.round(tier * 3)))
        };
        const accCount = Object.values(rarityCounts).reduce((a, b) => a + b, 0);
        const magicalPower =
          rarityCounts.MYTHIC * 22 +
          rarityCounts.LEGENDARY * 16 +
          rarityCounts.EPIC * 12 +
          rarityCounts.RARE * 8 +
          rarityCounts.UNCOMMON * 5 +
          rarityCounts.COMMON * 3 +
          rarityCounts.SPECIAL * 3 +
          randInt(0, 35);

        const tuningPool = ["crit_damage", "strength", "walk_speed", "attack_speed", "intelligence", "health", "defense"];
        const chosenTuning = tuningPool.sort(() => Math.random() - 0.5).slice(0, randInt(2, 4));
        const tuning = {};
        let remainingPts = Math.floor(magicalPower / 10);
        chosenTuning.forEach((statKey, idx) => {
          if (remainingPts <= 0) return;
          const pts = idx === chosenTuning.length - 1 ? remainingPts : randInt(1, Math.max(1, Math.floor(remainingPts * 0.6)));
          tuning[statKey] = pts;
          remainingPts -= pts;
        });

        // Randomize networth breakdown scaled exponentially by tier
        const nwScale = Math.pow(10, 6.5 + tier * 3.6);
        const demoCoopBank = Math.round(nwScale * (0.04 + Math.random() * 0.12));
        const demoPersBank = Math.round(nwScale * (0.01 + Math.random() * 0.04));
        const demoMuseumVal = Math.round(nwScale * (0.06 + tier * 0.12));
        const demoInv = Math.round(nwScale * (0.04 + Math.random() * 0.10));
        const demoWard = Math.round(nwScale * (0.03 + Math.random() * 0.08));
        const demoVault = Math.round(nwScale * (0.02 + Math.random() * 0.05));
        const demoBags = Math.round(nwScale * (0.005 + Math.random() * 0.02));
        const nwBreakdown = {
          purse: Math.round(nwScale * (0.02 + Math.random() * 0.08)),
          bank: demoCoopBank + demoPersBank,
          coopBank: demoCoopBank,
          personalBank: demoPersBank,
          sacks: Math.round(nwScale * (0.01 + Math.random() * 0.05)),
          essence: Math.round(nwScale * (0.005 + Math.random() * 0.025)),
          pets: Math.round(nwScale * (0.10 + Math.random() * 0.18)),
          gear: Math.round(nwScale * (0.24 + Math.random() * 0.32)),
          accessories: Math.round(nwScale * (0.12 + Math.random() * 0.22)),
          inventory: demoInv,
          wardrobe: demoWard,
          vaultStorage: demoVault,
          bags: demoBags,
          storage: demoInv + demoWard + demoVault + demoBags,
          museum: demoMuseumVal
        };
        const totalNetworth =
          nwBreakdown.purse + nwBreakdown.bank + nwBreakdown.sacks + nwBreakdown.essence +
          nwBreakdown.pets + nwBreakdown.gear + nwBreakdown.accessories + nwBreakdown.storage + nwBreakdown.museum;
        const unsoulboundNetworth = Math.round(totalNetworth - nwBreakdown.museum - nwBreakdown.gear * 0.18 - nwBreakdown.accessories * 0.12);

        // Randomize core stats scaled with level & skills
        const stats = {
          Health: Math.round(450 + sbLevel * 6 + (skills.farming.level + skills.fishing.level) * 8 + randInt(100, 1400) * tier),
          Defense: Math.round(120 + skills.mining.level * 12 + sbLevel * 2 + randInt(50, 900) * tier),
          Strength: Math.round(110 + skills.foraging.level * 8 + sbLevel * 2 + randInt(80, 950) * tier),
          "Crit Chance": clamp(Math.round(55 + skills.combat.level * 0.8 + randInt(0, 25)), 40, 100),
          "Crit Damage": Math.round(140 + sbLevel * 2.5 + randInt(120, 1100) * tier),
          Intelligence: Math.round(200 + (skills.enchanting.level + skills.alchemy.level) * 10 + randInt(150, 2200) * tier),
          Speed: clamp(Math.round(140 + tier * 240 + randInt(-30, 80)), 110, 500),
          "Magic Find": Math.round(25 + skills.taming.level * 1.4 + sbLevel * 0.35 + randInt(0, 85) * tier),
          "Foraging Fortune": Math.round(skills.foraging.level * 6 + randInt(40, 650) * tier),
          "Mining Fortune": Math.round(skills.mining.level * 16 + randInt(120, 1900) * tier),
          "Farming Fortune": Math.round(skills.farming.level * 12 + randInt(100, 1400) * tier)
        };

        const username = `${pick(prefixes)}${pick(suffixes)}${randInt(10, 99)}`;
        const profileName = pick(fruitNames);

        B.statState = {
          ...(B.statState || {}),
          username,
          uuid: "00000000000000000000000000000000",
          isDemo: true,
          lastFetched: "Demo",
          selectedProfileId: "demo-1",
          profiles: [{
            profileId: "demo-1",
            profileName,
            gameMode: pick(gameModes),
            selected: true,
            sbLevel,
            sbProgress,
            hasSkills: true,
            skillAvg,
            skills,
            stats,
            totalNetworth,
            unsoulboundNetworth,
            nwLivePrices: true,
            nwBreakdown,
            slayers: {
              zombie:   { level: clamp(Math.round(3 + tier * 6), 1, 9), xp: Math.round(Math.pow(10, 2.5 + tier * 3.5)), max: 9 },
              spider:   { level: clamp(Math.round(2 + tier * 7), 1, 9), xp: Math.round(Math.pow(10, 2.2 + tier * 3.5)), max: 9 },
              wolf:     { level: clamp(Math.round(2 + tier * 7), 1, 9), xp: Math.round(Math.pow(10, 2.2 + tier * 3.5)), max: 9 },
              enderman: { level: clamp(Math.round(tier * 9), 0, 9), xp: Math.round(Math.pow(10, 1.5 + tier * 4.4)), max: 9 },
              blaze:    { level: clamp(Math.round(Math.max(0, tier - 0.35) * 12), 0, 9), xp: tier > 0.35 ? Math.round(Math.pow(10, 2 + tier * 3.8)) : 0, max: 9 },
              vampire:  { level: clamp(Math.round(tier * 5), 0, 5), xp: Math.round(tier * 2400), max: 5 }
            },
            totalSlayerXp: Math.round(Math.pow(10, 3.2 + tier * 3.3)),
            dungeons: {
              catacombs: clamp(Math.round(6 + tier * 42 + randInt(-3, 3)), 0, 50),
              catacombsXp: Math.round(Math.pow(10, 3 + tier * 5.6)),
              classes: {
                healer: clamp(Math.round(4 + tier * 36), 0, 50),
                mage: clamp(Math.round(6 + tier * 40), 0, 50),
                berserk: clamp(Math.round(6 + tier * 41), 0, 50),
                archer: clamp(Math.round(5 + tier * 42), 0, 50),
                tank: clamp(Math.round(4 + tier * 38), 0, 50)
              },
              selectedClass: pick(["berserk", "archer", "mage", "tank", "healer"])
            },
            hotm: (() => {
              const demoTier = clamp(Math.round(2 + tier * 8), 1, 10);
              const qfLvl = demoTier >= 3 ? clamp(Math.round(tier * 20), 1, 20) : 0;
              const nodes = {};
              const disabled = [];
              for (const row of HOTM_TREE_SCHEMA.rows) {
                if (row.tier > demoTier) continue;
                for (const nd of row.nodes) {
                  if (nd.key === "forge_time") { if (qfLvl > 0) nodes[nd.key] = qfLvl; continue; }
                  const chance = nd.col === 3 ? 0.96 : (nd.col === 1 || nd.col === 5 ? 0.78 : 0.62);
                  if (Math.random() < chance) {
                    const lv = nd.max === 1 ? 1 : clamp(Math.round(nd.max * (0.35 + tier * 0.65)), 1, nd.max);
                    nodes[nd.key] = lv;
                    if (nd.max > 1 && nd.kind !== "special" && Math.random() < 0.08) disabled.push(nd.key);
                  }
                }
              }
              return {
                tier: demoTier,
                xp: Math.round(tier * 1247000),
                quickForgeLvl: qfLvl,
                powderMithril: Math.round(tier * 8500000),
                powderGemstone: Math.round(tier * 12000000),
                powderGlacite: tier > 0.55 ? Math.round((tier - 0.5) * 9000000) : 0,
                nodes,
                disabled,
                selectedAbility: demoTier >= 6 ? "maniac_miner" : (demoTier >= 2 ? "mining_speed_boost" : "")
              };
            })(),
            hotf: (() => {
              const demoTier = clamp(Math.round(1 + tier * 7), 1, 8);
              const cotf = demoTier >= 5 ? clamp(Math.round(tier * 5), 1, 5) : 0;
              const nodes = {};
              const disabled = [];
              for (const row of HOTF_TREE_SCHEMA.rows) {
                if (row.tier > demoTier) continue;
                for (const nd of row.nodes) {
                  if (nd.key === "center_of_the_forest") { if (cotf > 0) nodes[nd.key] = cotf; continue; }
                  const chance = nd.col === 3 ? 0.95 : (nd.col === 1 || nd.col === 5 ? 0.76 : 0.60);
                  if (Math.random() < chance) {
                    const lv = nd.max === 1 ? 1 : clamp(Math.round(nd.max * (0.30 + tier * 0.70)), 1, nd.max);
                    nodes[nd.key] = lv;
                    if (nd.max > 1 && nd.kind !== "special" && Math.random() < 0.08) disabled.push(nd.key);
                  }
                }
              }
              return {
                tier: demoTier,
                xp: Math.round(tier * 547000),
                cotfLvl: cotf,
                whispersCurrent: Math.round(tier * 450000),
                whispersSpent: Math.round(tier * 4200000),
                whispersTotal: Math.round(tier * 4650000),
                desertWhispersTotal: tier > 0.45 ? Math.round((tier - 0.4) * 6000000) : 0,
                nodes,
                disabled,
                selectedAbility: demoTier >= 6 ? "maniac_slicer" : (demoTier >= 2 ? "damage_boost" : "")
              };
            })(),
            attributeShards: SB.shards && typeof SB.shards.generateDemoProfileShards === "function"
              ? SB.shards.generateDemoProfileShards(tier)
              : { ownedMap: {}, extraUnknown: [], uniqueOwned: 0, maxedCount: 0, totalCatalog: 0, totalShardsCount: 0 },
            forgeSlots: [
              { slot: 1, id: "REFINED_MITHRIL", name: "Refined Mithril", startTime: Date.now() - 25000000, endTime: Date.now() - 60000 },
              { slot: 2, id: "GEMSTONE_MIXTURE", name: "Gemstone Mixture", startTime: Date.now() - 3600000, endTime: Date.now() + 5400000 },
              { slot: 3, id: "PERFECT_JASPER_GEM", name: "Perfect Jasper Gem", startTime: Date.now() - 12000000, endTime: Date.now() + 28800000 }
            ],
            experimentation: {
              superpairsDone: Math.random() > 0.5,
              chronomatronDone: Math.random() > 0.4,
              ultrasequencerDone: Math.random() > 0.4,
              doneToday: Math.random() > 0.5,
              lastActivityMs: Date.now() - randInt(100000, 90000000),
              resetsAtUtc: Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 1, 0, 0, 0)
            },
            minions: (() => {
              const demoIds = [
                "COBBLESTONE","COAL","IRON","GOLD","DIAMOND","LAPIS","EMERALD","REDSTONE","QUARTZ","OBSIDIAN","GLOWSTONE","GRAVEL","ICE","SAND","ENDER_STONE","MITHRIL","HARD_STONE",
                "WHEAT","CARROT","POTATO","PUMPKIN","MELON","MUSHROOM","COCOA","CACTUS","SUGAR_CANE","NETHER_WARTS","COW","PIG","CHICKEN","SHEEP","RABBIT",
                "ZOMBIE","SKELETON","SPIDER","CAVESPIDER","CREEPER","ENDERMAN","GHAST","SLIME","BLAZE","MAGMA_CUBE",
                "OAK","SPRUCE","BIRCH","DARK_OAK","ACACIA","JUNGLE","FISHING","CLAY","SNOW"
              ];
              const demoGens = [];
              const avgTier = clamp(Math.round(3 + tier * 7), 2, 10);
              for (const mid of demoIds) {
                const maxT = clamp(avgTier + randInt(-3, 2), 0, 11);
                for (let t = 1; t <= maxT; t++) demoGens.push(`${mid}_${t}`);
              }
              const uc = demoGens.length;
              let bs = 5, nReq = 0;
              for (let i = 1; i < MINION_SLOT_THRESHOLDS.length; i++) {
                if (uc >= MINION_SLOT_THRESHOLDS[i]) bs = 5 + i;
                else { nReq = MINION_SLOT_THRESHOLDS[i]; break; }
              }
              const cs = clamp(Math.round(tier * 5), 0, 5);
              return {
                uniqueCrafts: uc,
                baseSlots: bs,
                communitySlots: cs,
                totalSlots: bs + cs,
                nextSlotReq: nReq,
                nextSlotCraftsNeeded: nReq ? Math.max(0, nReq - uc) : 0,
                craftedGenerators: demoGens
              };
            })(),
            collections: (() => {
              const demoDefs = [
                // Farming
                ["WHEAT", "Wheat", "FARMING", 11, 100000, "Large Agronomy Sack"],
                ["CARROT_ITEM", "Carrot", "FARMING", 9, 100000, "Enchanted Golden Carrot"],
                ["POTATO_ITEM", "Potato", "FARMING", 9, 100000, "Hot Potato Book"],
                ["PUMPKIN", "Pumpkin", "FARMING", 13, 250000, "Farmer Boots / Rancher's Boots"],
                ["MELON", "Melon", "FARMING", 9, 250000, "Enchanted Melon Block"],
                ["SUGAR_CANE", "Sugar Cane", "FARMING", 9, 50000, "Speed Artifact"],
                ["INK_SACK:3", "Cocoa Beans", "FARMING", 9, 50000, "Replenish I Book"],
                ["CACTUS", "Cactus", "FARMING", 9, 50000, "Enchanted Cactus"],
                ["MUSHROOM_COLLECTION", "Mushroom", "FARMING", 9, 50000, "Bat Person / Night Vision Charm"],
                ["NETHER_STALK", "Nether Wart", "FARMING", 12, 250000, "Potion Affinity Artifact"],
                ["LEATHER", "Leather", "FARMING", 10, 100000, "Greater Backpack"],
                ["FEATHER", "Feather", "FARMING", 9, 50000, "Feather Artifact"],
                // Mining
                ["COBBLESTONE", "Cobblestone", "MINING", 10, 70000, "Super Compactor 3000"],
                ["COAL", "Coal", "MINING", 10, 50000, "Enchanted Lava Bucket"],
                ["IRON_INGOT", "Iron Ingot", "MINING", 10, 50000, "Warden Helmet / Personal Deletor"],
                ["GOLD_INGOT", "Gold Ingot", "MINING", 9, 50000, "Bank Upgrade & Golden Dragon"],
                ["DIAMOND", "Diamond", "MINING", 9, 50000, "Diamond Spreading / Refined"],
                ["INK_SACK:4", "Lapis Lazuli", "MINING", 10, 250000, "Grand & Titanic XP Bottle"],
                ["EMERALD", "Emerald", "MINING", 9, 100000, "Personal Bank Upgrade"],
                ["REDSTONE", "Redstone", "MINING", 16, 1400000, "Accessory Bag Slots + Personal Compactor"],
                ["QUARTZ", "Nether Quartz", "MINING", 9, 50000, "Day/Night Crystal & Juju Shortbow"],
                ["OBSIDIAN", "Obsidian", "MINING", 10, 100000, "Ender Chest Page & Treecapitator"],
                ["GLOWSTONE_DUST", "Glowstone", "MINING", 10, 50000, "Enchanted Redstone/Glowstone Lamp"],
                ["ICE", "Ice", "MINING", 11, 250000, "Frozen Scythe / Frozen Blaze"],
                ["MITHRIL_ORE", "Mithril", "MINING", 9, 100000, "Titanium Drill & Beacon"],
                ["GEMSTONE_COLLECTION", "Gemstone", "MINING", 11, 2000000, "Gemstone Chambers & Gauntlet"],
                ["HARD_STONE", "Hard Stone", "MINING", 7, 500000, "Flamebreaker / Yog Armor"],
                // Combat
                ["ROTTEN_FLESH", "Rotten Flesh", "COMBAT", 9, 50000, "Zombie's Heart & Large Combat Sack"],
                ["BONE", "Bone", "COMBAT", 11, 50000, "Runaan's Bow / Hurricane Bow"],
                ["STRING", "String", "COMBAT", 11, 50000, "Quiver Upgrade"],
                ["SPIDER_EYE", "Spider Eye", "COMBAT", 9, 50000, "Leaping Sword / Large Slayer Sack"],
                ["SULPHUR", "Gunpowder", "COMBAT", 9, 50000, "Explosive Bow"],
                ["ENDER_PEARL", "Ender Pearl", "COMBAT", 9, 50000, "Aspect of the End & Soulflow"],
                ["SLIME_BALL", "Slimeball", "COMBAT", 9, 50000, "Slime Hat & Corrupt Soil"],
                ["BLAZE_ROD", "Blaze Rod", "COMBAT", 9, 50000, "Frozen Blaze Armor"],
                ["MAGMA_CREAM", "Magma Cream", "COMBAT", 9, 50000, "Vanquished Magma Necklace"],
                ["CHILI_PEPPER", "Chili Pepper", "COMBAT", 6, 10000, "Capsaicin Eyedrops"],
                // Foraging
                ["LOG", "Oak Wood", "FORAGING", 9, 30000, "Small/Medium/Large Storage"],
                ["LOG:1", "Spruce Wood", "FORAGING", 9, 25000, "Wolf Pet"],
                ["LOG:2", "Birch Wood", "FORAGING", 9, 25000, "Foraging Sack"],
                ["LOG_2:1", "Dark Oak Wood", "FORAGING", 9, 25000, "Growth V / Armor of Growth"],
                ["LOG_2", "Acacia Wood", "FORAGING", 9, 25000, "Repelling Candle"],
                ["LOG:3", "Jungle Wood", "FORAGING", 9, 25000, "Ocelot Pet / Jungle Axe"],
                // Fishing
                ["RAW_FISH", "Raw Fish", "FISHING", 11, 50000, "Fishing Sack & Minion"],
                ["RAW_FISH:1", "Raw Salmon", "FISHING", 9, 10000, "Dodge / Salmon Armor"],
                ["RAW_FISH:2", "Clownfish", "FISHING", 5, 2500, "Sack of Sacks Upgrades"],
                ["RAW_FISH:3", "Pufferfish", "FISHING", 9, 10000, "Large Fishing Sack"],
                ["CLAY_BALL", "Clay", "FISHING", 9, 25000, "Farmer's Rod"],
                ["WATER_LILY", "Lily Pad", "FISHING", 9, 10000, "Rod of Legends / Sea"],
                ["INK_SACK", "Ink Sac", "FISHING", 9, 4000, "Bait Ring"],
                ["SPONGE", "Sponge", "FISHING", 9, 4000, "Sponge / Shark Scale Armor"],
                ["MAGMA_FISH", "Magmafish", "FISHING", 12, 250000, "Magma Lord / Hellfire Rod"],
                // Rift
                ["AGARICUS_CAP", "Agaricus Cap", "RIFT", 6, 3000, "Rift Necklace Upgrade"],
                ["CADUCOUS_STEM", "Caducous Stem", "RIFT", 6, 3000, "Vampiric Timecharm Prep"],
                ["HALF_EATEN_CARROT", "Half-Eaten Carrot", "RIFT", 6, 3000, "Exportable Carrots"],
                ["HEMOVIBE", "Hemovibe", "RIFT", 6, 5000, "Vampire Slayer Gear"],
                ["METAL_HEART", "Living Metal Heart", "RIFT", 6, 2000, "Living Metal Armor"],
                ["TIMITE", "Timite", "RIFT", 6, 2000, "Highlite / Rift Prism"]
              ];
              const demoCats = {};
              const demoKeyStatus = {};
              let dUnlocked = 0, dMaxed = 0, dTiersDone = 0, dTiersTotal = 0;
              for (const [id, name, cat, maxT, maxReq, unlockTxt] of demoDefs) {
                const roll = clamp(tier + (Math.random() * 0.62 - 0.30), 0, 1.15);
                const tReached = id === "REDSTONE"
                  ? clamp(Math.round(5 + tier * 11), 4, maxT)
                  : clamp(Math.round(roll * maxT), 0, maxT);
                const isMax = tReached >= maxT;
                const prevReq = tReached <= 0 ? 0 : Math.round(maxReq * Math.pow(tReached / maxT, 2.1));
                const nextReq = isMax ? maxReq : Math.round(maxReq * Math.pow((tReached + 1) / maxT, 2.1));
                const amt = isMax
                  ? Math.round(maxReq * (1.05 + Math.random() * 1.4))
                  : (tReached === 0 && Math.random() < 0.25 ? 0 : Math.round(prevReq + Math.random() * Math.max(10, nextReq - prevReq) * 0.88));
                if (amt > 0) dUnlocked++;
                if (isMax) dMaxed++;
                dTiersDone += tReached;
                dTiersTotal += maxT;
                if (!demoCats[cat]) demoCats[cat] = [];
                demoCats[cat].push({
                  id, name, category: cat, amount: amt, personal: amt,
                  tier: tReached, maxTier: maxT, maxed: isMax, unlocked: amt > 0,
                  prevReq, nextTier: isMax ? 0 : tReached + 1, nextReq, maxReq,
                  nextUnlocks: isMax ? [] : [unlockTxt]
                });
                if (KEY_COLLECTIONS.includes(id)) {
                  demoKeyStatus[id] = { name, tier: tReached, max: maxT, amount: amt };
                }
              }
              demoCats.BOSS = BOSS_COLLECTION_DEFS.map((bd, idx) => {
                const runs = Math.round(Math.max(0, (tier * 420) - idx * 35 + Math.random() * 90));
                let tReached = 0, prevR = 0;
                for (let ti = 0; ti < bd.tiers.length; ti++) {
                  if (runs >= bd.tiers[ti]) { tReached = ti + 1; prevR = bd.tiers[ti]; }
                }
                const maxT = bd.tiers.length;
                const isMax = tReached >= maxT;
                return {
                  id: bd.id, name: bd.name, category: "BOSS", amount: runs, personal: runs,
                  tier: tReached, maxTier: maxT, maxed: isMax, unlocked: runs > 0,
                  prevReq: prevR, nextTier: isMax ? 0 : tReached + 1,
                  nextReq: isMax ? bd.tiers[maxT - 1] : bd.tiers[tReached],
                  maxReq: bd.tiers[maxT - 1],
                  nextUnlocks: isMax ? [] : [bd.unlocks[tReached]]
                };
              });
              return {
                available: true,
                schemaVersion: 2,
                unlocked: dUnlocked,
                maxed: dMaxed,
                total: demoDefs.length,
                tiersDone: dTiersDone,
                tiersTotal: dTiersTotal,
                redstoneTier: demoKeyStatus.REDSTONE?.tier ?? clamp(Math.round(5 + tier * 11), 4, 16),
                redstoneMax: 16,
                keyStatus: demoKeyStatus,
                categories: demoCats,
                bossAvailable: true
              };
            })(),
            pets: (() => {
              const demoPetPool = [
                { type: "WOLF", tier: "LEGENDARY", exp: 25353230, active: false, heldItem: "PET_ITEM_COMBAT_SKILL_BOOST_EPIC", candyUsed: 0 },
                { type: "GUARDIAN", tier: "MYTHIC", exp: 25353230, active: false, heldItem: "PET_ITEM_TEXTBOOK", candyUsed: 0 },
                { type: "RABBIT", tier: "MYTHIC", exp: 18900000, active: false, heldItem: "PET_ITEM_EXP_SHARE", candyUsed: 2 },
                { type: "SILVERFISH", tier: "LEGENDARY", exp: 25353230, active: false, heldItem: "PET_ITEM_MINING_SKILL_BOOST_EPIC", candyUsed: 0 },
                { type: "SHEEP", tier: "LEGENDARY", exp: 25353230, active: false, heldItem: "PET_ITEM_TEXTBOOK", candyUsed: 0, skin: "PET_SKIN_SHEEP_NEON_BLUE" },
                { type: "GRANDMA_WOLF", tier: "LEGENDARY", exp: 9200000, active: false, heldItem: "", candyUsed: 0, soulbound: true },
                { type: "ROCK", tier: "LEGENDARY", exp: 4200000, active: false, heldItem: "", candyUsed: 0, soulbound: true },
                { type: "BEE", tier: "LEGENDARY", exp: 12000000, active: false, heldItem: "", candyUsed: 0 },
                { type: "CHICKEN", tier: "COMMON", exp: 650000, active: false, heldItem: "", candyUsed: 0 },
                { type: "OCELOT", tier: "LEGENDARY", exp: 16400000, active: false, heldItem: "PET_ITEM_FORAGING_SKILL_BOOST_EPIC", candyUsed: 0 },
                { type: "WITHER_SKELETON", tier: "LEGENDARY", exp: 25353230, active: true, heldItem: "PET_ITEM_DWARF_TURTLE_SHELMET", candyUsed: 0 },
                { type: "ENDERMAN", tier: "EPIC", exp: 14500000, active: false, heldItem: "PET_ITEM_CROCHET_TIGER_PLUSHIE", candyUsed: 0 },
                { type: "AMMONITE", tier: "LEGENDARY", exp: 21500000, active: false, heldItem: "PET_ITEM_WASHED_UP_SOUVENIR", candyUsed: 0 },
                { type: "ELEPHANT", tier: "LEGENDARY", exp: 25353230, active: false, heldItem: "PET_ITEM_GREEN_BANDANA", candyUsed: 0 },
                { type: "MOOSHROOM_COW", tier: "LEGENDARY", exp: 23800000, active: false, heldItem: "PET_ITEM_MINOS_RELIC", candyUsed: 0 },
                { type: "GRIFFIN", tier: "LEGENDARY", exp: 25353230, active: false, heldItem: "PET_ITEM_DWARF_TURTLE_SHELMET", candyUsed: 0 },
                { type: "BLACK_CAT", tier: "MYTHIC", exp: 25353230, active: false, heldItem: "PET_ITEM_LUCKY_CLOVER", candyUsed: 0, skin: "PET_SKIN_BLACK_CAT_IVORY" },
                { type: "BABY_YETI", tier: "LEGENDARY", exp: 19400000, active: false, heldItem: "PET_ITEM_DWARF_TURTLE_SHELMET", candyUsed: 0 },
                { type: "BLUE_WHALE", tier: "LEGENDARY", exp: 25353230, active: false, heldItem: "PET_ITEM_DWARF_TURTLE_SHELMET", candyUsed: 0 },
                { type: "LION", tier: "LEGENDARY", exp: 15800000, active: false, heldItem: "PET_ITEM_CROCHET_TIGER_PLUSHIE", candyUsed: 0 },
                { type: "MONKEY", tier: "LEGENDARY", exp: 17100000, active: false, heldItem: "PET_ITEM_EXP_SHARE", candyUsed: 0 },
                { type: "BAT", tier: "MYTHIC", exp: 25353230, active: false, heldItem: "PET_ITEM_LUCKY_CLOVER", candyUsed: 0 },
                { type: "BAL", tier: "LEGENDARY", exp: 22100000, active: false, heldItem: "PET_ITEM_QUICK_CLAW", candyUsed: 0 },
                { type: "ARMADILLO", tier: "LEGENDARY", exp: 10900000, active: false, heldItem: "", candyUsed: 0 },
                { type: "SQUID", tier: "LEGENDARY", exp: 14100000, active: false, heldItem: "", candyUsed: 1 },
                { type: "DOLPHIN", tier: "LEGENDARY", exp: 18500000, active: false, heldItem: "", candyUsed: 0, soulbound: true },
                { type: "BLAZE", tier: "LEGENDARY", exp: 25353230, active: false, heldItem: "PET_ITEM_DWARF_TURTLE_SHELMET", candyUsed: 0 },
                { type: "ENDER_DRAGON", tier: "LEGENDARY", exp: 25353230, active: false, heldItem: "PET_ITEM_DWARF_TURTLE_SHELMET", candyUsed: 0 },
                { type: "GOLDEN_DRAGON", tier: "LEGENDARY", exp: 210255385, active: false, heldItem: "PET_ITEM_MINOS_RELIC", candyUsed: 0 }
              ];
              const count = clamp(Math.round(9 + tier * 20), 8, demoPetPool.length);
              const picked = demoPetPool.slice(0, count).map((dp, i) => ({
                ...dp,
                active: i === Math.min(10, count - 1),
                exp: dp.exp >= 25353230 ? dp.exp : Math.round(dp.exp * (0.45 + tier * 0.65))
              }));
              // Include one duplicate pet so duplicate toggle can be previewed in demo mode
              picked.push({ type: "SHEEP", tier: "EPIC", exp: 4200000, active: false, heldItem: "", candyUsed: 0 });
              const demoGeorge = ["RIFT_FERRET", "JELLYFISH", "BLACK_CAT", "GUARDIAN", "ENDERMAN", "SILVERFISH"].slice(0, clamp(Math.round(tier * 6), 0, 6));
              return buildProfilePetsSummary(picked, cachedResources, null, { pets_data: { pet_care: { pet_types_sacrificed: demoGeorge } } });
            })(),
            garden: {
              available: true,
              level: clamp(Math.round(2 + tier * 14), 1, 18),
              plotsUnlocked: clamp(Math.round(4 + tier * 20), 2, 24),
              visitorsServed: clamp(Math.round(15 + tier * 1400), 10, 2000),
              cropMilestones: clamp(Math.round(2 + tier * 8), 1, 10)
            },
            museum: {
              available: true,
              value: demoMuseumVal,
              appraisalValue: demoMuseumVal,
              donated: clamp(Math.round(15 + tier * 220), 10, 260),
              borrowed: 0,
              appraisal: tier > 0.3
            },
            rift: {
              timecharms: clamp(Math.round(tier * 8), 0, 8),
              maxTimecharms: 8,
              enigmaSouls: clamp(Math.round(tier * 52), 0, 52),
              motes: randInt(5000, 250000),
              lifetimeMotes: randInt(25000, 1800000)
            },
            accessories: {
              magicalPower,
              selectedPower: pick(powers),
              unlockedPowers: clamp(Math.round(3 + tier * 19 + randInt(-2, 3)), 2, 25),
              bagUpgrades: clamp(Math.round(tier * 14 + randInt(-2, 2)), 0, 16),
              count: accCount,
              rarityCounts,
              tuning,
              items: [
                { id: "ZOMBIE_TALISMAN", name: "Zombie Talisman", rarity: "COMMON", recomb: false },
                { id: "SKELETON_TALISMAN", name: "Skeleton Talisman", rarity: "COMMON", recomb: false },
                { id: "VILLAGE_AFFINITY_TALISMAN", name: "Village Affinity Talisman", rarity: "COMMON", recomb: false },
                { id: "INTIMIDATION_RING", name: "Intimidation Ring", rarity: "UNCOMMON", recomb: false },
                { id: "MAGNETIC_TALISMAN", name: "Magnetic Talisman", rarity: "UNCOMMON", recomb: false },
                { id: "RED_CLAW_RING", name: "Red Claw Ring", rarity: "RARE", recomb: false },
                { id: "BAT_RING", name: "Bat Ring", rarity: "EPIC", recomb: false },
                ...(tier > 0.45 ? [{ id: "CANDY_ARTIFACT", name: "Candy Artifact", rarity: "EPIC", recomb: false }] : []),
                ...(tier > 0.65 ? [{ id: "ARTIFACT_OF_POWER", name: "Artifact of Power", rarity: "LEGENDARY", recomb: false }] : [])
              ]
            }
          }]
        };
        const _demoProf = B.statState.profiles?.[0];
        if (_demoProf) {
          if (_demoProf.nwBreakdown && _demoProf.museum) {
            _demoProf.nwBreakdown.museum = _demoProf.museum.value;
          }
          const demoHist = loadNwHistory();
          const nowMs = Date.now();
          const demoPts = [];
          const baseNw = Number(_demoProf.totalNetworth || 1e8);
          let runningNw = Math.round(baseNw * (0.86 + Math.random() * 0.1));
          for (let d = 6; d >= 1; d--) {
            demoPts.push([nowMs - d * 24 * 60 * 60 * 1000, Math.round(runningNw)]);
            runningNw = runningNw * (1 + (Math.random() * 0.045 - 0.008));
          }
          demoPts.push([nowMs, Math.round(baseNw)]);
          demoHist[_demoProf.profileId] = demoPts;
          saveNwHistory(demoHist);
        }

        saveStats();
        showStatError(null);
        renderStats();
        if (B.syncProfileToDailies) B.syncProfileToDailies(true);
        notifyDropMenuProfile(true);
        showToast(`Random Demo loaded: ${username} (Lvl ${sbLevel})`);
      }

      function notifyDropMenuProfile(skinChanged = false) {
        const dm = window.__sbDropMenu;
        if (!dm) return;
        if (skinChanged && typeof dm.onProfileChange === "function") {
          dm.onProfileChange(B.statState);
        } else if (skinChanged && typeof dm.refreshSkin === "function") {
          dm.refreshSkin(B.statState);
        }
        if (typeof dm.refreshHud === "function") {
          dm.refreshHud();
        }
      }

      function renderStats() {
        const body = document.getElementById("statPanelBody");
        const toggleBtn = document.getElementById("toggleStatsBtn");
        const profSelect = document.getElementById("profileSelect");
        const refreshBtn = document.getElementById("refreshStatsBtn");
        const content = document.getElementById("statContent");

        body.classList.toggle("collapsed", !!B.statState.panelCollapsed);
        toggleBtn.textContent = B.statState.panelCollapsed ? "Show" : "Hide";
        if (B.statState.username) document.getElementById("ignInput").value = B.statState.username;

        if (!B.statState.profiles || !B.statState.profiles.length) {
          profSelect.style.display = "none";
          refreshBtn.style.display = "none";
          renderSavedProfilesDrawer();
          return;
        }

        profSelect.style.display = "inline-block";
        refreshBtn.style.display = "inline-flex";
        profSelect.innerHTML = B.statState.profiles.map((p) => {
          const sel = p.profileId === B.statState.selectedProfileId ? "selected" : "";
          return `<option value="${escapeHtml(p.profileId)}" ${sel}>${escapeHtml(p.profileName)}${p.selected ? " ★" : ""}</option>`;
        }).join("");
        renderSavedProfilesDrawer();
        notifyDropMenuProfile(true);

        const p = B.statState.profiles.find((x) => x.profileId === B.statState.selectedProfileId) || B.statState.profiles[0];
        if (!p || !p.nwBreakdown || !p.accessories) return;

        const skycryptUrl = `https://sky.shiiyu.moe/stats/${encodeURIComponent(B.statState.username)}/${encodeURIComponent(p.profileName)}`;

        if (SB.shards && typeof SB.shards.reconcileProfileShards === "function") {
          for (const prItem of (B.statState.profiles || [])) {
            if (prItem && prItem.attributeShards) SB.shards.reconcileProfileShards(prItem);
          }
        }
        const canonicalShardTotal = SB.shards && typeof SB.shards.getCanonicalTotalShards === "function"
          ? SB.shards.getCanonicalTotalShards()
          : (p.attributeShards?.totalCatalog || 325);
        const readyForgeCount = (p.forgeSlots || []).filter((f) => f.endTime > 0 && f.endTime <= Date.now()).length;
        const colTabLabel = p.collections?.available
          ? `Collections (${p.collections.maxed}/${p.collections.total})`
          : "Collections";
        const petsTabLabel = p.pets?.available
          ? `Pets (${p.pets.petScore} PS)`
          : "Pets";
        const tabs = [
          { id: "overview", label: "Overview" },
          { id: "skills", label: "Skills" },
          { id: "combat", label: "Cata & Slayers" },
          { id: "progress", label: "Progress" },
          { id: "collections", label: colTabLabel },
          { id: "pets", label: petsTabLabel },
          { id: "cooldowns", label: readyForgeCount > 0 ? `Cooldowns (${readyForgeCount}!)` : "Cooldowns" },
          { id: "stats", label: "Stats" },
          { id: "networth", label: "Networth" },
          { id: "accessories", label: "Accessories" },
          { id: "shards", label: p.attributeShards ? `Shards (${p.attributeShards.uniqueOwned}/${canonicalShardTotal})` : "Shards" }
        ];
        const nwHistPoints = loadNwHistory()[p.profileId] || [];

        const prefSkill = resolvePreferredSkill(p);
        const prefTheme = getSkillTheme(prefSkill);
        const prefLabel = prefSkill.charAt(0).toUpperCase() + prefSkill.slice(1);

        let tabHtml = "";
        if (activeStatTab === "overview") {
          tabHtml = `
            <div class="stats-grid">
              <div class="stat-card">
                <span class="stat-label">SkyBlock Level</span>
                <span class="stat-val" data-anim-sb style="color:var(--sb-aqua);">Lvl ${p.sbLevel}</span>
                <div class="mini-bar"><div class="mini-bar-fill" style="width:${p.sbProgress}%;"></div></div>
              </div>
              <div class="stat-card skill-hi" style="--skill-color:${prefTheme.color}; --skill-bg:${prefTheme.bg}; cursor:pointer;" data-open-skills="1" title="Click to change preferred skill in the Skills tab">
                <span class="stat-label" style="color:${prefTheme.color};">${escapeHtml(prefLabel)} ★</span>
                <span class="stat-val" style="color:${prefTheme.color};">Lvl ${p.hasSkills ? (p.skills[prefSkill]?.level ?? 0) : "Off"}</span>
                <span class="stat-sub">Skill Avg: ${escapeHtml(p.skillAvg)}</span>
              </div>
              <div class="stat-card" data-jump-tab="networth" style="cursor:pointer;" title="Click to inspect full SkyHelper-style Networth breakdown">
                <span class="stat-label">Networth</span>
                <span class="stat-val" data-anim-nw style="color:var(--sb-green);">${formatCompact(p.totalNetworth)}</span>
                <span class="stat-sub">Unsoul: ${formatCompact(p.unsoulboundNetworth ?? p.totalNetworth)} • Purse: ${formatCompact(p.nwBreakdown.purse)}</span>
              </div>
              <div class="stat-card">
                <span class="stat-label">Accessories</span>
                <span class="stat-val" data-anim-mp style="color:var(--sb-violet);">${Number(p.accessories.magicalPower || 0).toLocaleString()} MP</span>
                <span class="stat-sub">${p.accessories.count} items • ${escapeHtml(p.accessories.selectedPower)}</span>
              </div>
            </div>
            <div class="overview-mini-strip">
              <span class="mini-pill-tag" data-jump-tab="combat">⚔️ Cata <strong>${p.dungeons?.catacombs ?? 0}</strong></span>
              <span class="mini-pill-tag" data-jump-tab="combat">☠️ Slayers <strong>${["zombie","spider","wolf","enderman"].map((k)=>p.slayers?.[k]?.level ?? 0).join("/")}</strong></span>
              <span class="mini-pill-tag" data-jump-tab="combat">⛏️ HOTM <strong>${p.hotm?.tier ?? 0}</strong></span>
              <span class="mini-pill-tag" data-jump-tab="combat">🌳 HOTF <strong>${p.hotf?.tier ?? 0}</strong></span>
              <span class="mini-pill-tag" data-jump-tab="progress">🤖 Minions <strong>${p.minions?.totalSlots ?? "—"}</strong></span>
              ${p.garden?.available ? `<span class="mini-pill-tag" data-jump-tab="progress">🌾 Garden <strong>${p.garden.level}</strong></span>` : ""}
              <span class="mini-pill-tag" data-jump-tab="progress">🌀 Rift <strong>${p.rift?.timecharms ?? 0}/8</strong></span>
              <span class="mini-pill-tag" data-jump-tab="cooldowns">🔥 Forge <strong>${readyForgeCount > 0 ? readyForgeCount + " Ready!" : (p.forgeSlots?.length || 0) + " Active"}</strong></span>
              <span class="mini-pill-tag" data-jump-tab="cooldowns">🧪 /et <strong>${p.experimentation?.doneToday ? "Done" : "Available"}</strong></span>
              <span class="mini-pill-tag" data-jump-tab="shards" title="View owned, maxed &amp; missing Attribute Shards">🔮 Shards <strong>${p.attributeShards?.uniqueOwned ?? 0}/${canonicalShardTotal}</strong></span>
            </div>
            ${nwHistPoints.length >= 2 ? `<div data-jump-tab="networth" style="cursor:pointer;">${renderNetworthChartSvg(nwHistPoints, true)}</div>` : ""}`;
        } else if (activeStatTab === "skills") {
          tabHtml = `<div class="drawer-grid">` + Object.entries(p.skills || {}).map(([k, v]) => {
            const theme = getSkillTheme(k);
            const isPref = k === prefSkill;
            return `
            <div class="skill-chip skill-colored ${isPref ? "skill-preferred" : ""}"
                 data-select-skill="${escapeHtml(k)}"
                 title="Click to set ${escapeHtml(k)} as your preferred Overview skill"
                 style="--skill-color:${theme.color}; --skill-bg:${theme.bg}; --skill-border:${theme.border};">
              <span style="text-transform:capitalize;">${isPref ? "★ " : ""}${escapeHtml(k)}</span>
              <strong>${p.hasSkills ? (v?.level ?? 0) : "Off"}</strong>
            </div>`;
          }).join("") + `</div>
          <div class="stat-sub" style="margin-top:5px;">Click any skill to pin it to the Overview card (★).</div>`;
        } else if (activeStatTab === "combat") {
          const sl = p.slayers || {};
          const dg = p.dungeons || { catacombs: 0, classes: {}, selectedClass: "berserk" };
          const hm = p.hotm || { tier: 0, powderMithril: 0, powderGemstone: 0, powderGlacite: 0 };
          const hf = p.hotf || { tier: 0, xp: 0, cotfLvl: 0, whispersCurrent: 0, whispersSpent: 0, whispersTotal: 0, desertWhispersTotal: 0 };
          const slayerLabels = [
            ["zombie", "Revenant"], ["spider", "Tarantula"], ["wolf", "Sven"],
            ["enderman", "Voidgloom"], ["blaze", "Inferno"], ["vampire", "Riftstalker"]
          ];
          tabHtml = `
            <div class="cd-section-title"><span>Catacombs &amp; Classes</span><span style="color:var(--sb-gold);">Cata ${dg.catacombs || 0}</span></div>
            <div class="drawer-grid" style="margin-bottom:6px;">
              ${Object.entries(dg.classes || {}).map(([c, lv]) => `
                <div class="skill-chip">
                  <span style="text-transform:capitalize;">${c === dg.selectedClass ? "★ " : ""}${escapeHtml(c)}</span>
                  <strong style="color:var(--sb-aqua);">${lv}</strong>
                </div>
              `).join("")}
            </div>
            <div class="cd-section-title"><span>Slayers</span><span>Total XP: ${formatCompact(p.totalSlayerXp || 0)}</span></div>
            <div class="drawer-grid" style="margin-bottom:6px;">
              ${slayerLabels.map(([k, lbl]) => {
                const s = sl[k] || { level: 0, max: 9 };
                return `<div class="skill-chip"><span>${lbl}</span><strong style="color:${s.level >= s.max ? "var(--sb-gold)" : "var(--sb-crimson)"};">${s.level}/${s.max}</strong></div>`;
              }).join("")}
            </div>
            <div class="cd-section-title"><span>Heart of the Mountain</span><span style="color:var(--sb-forest);">HOTM ${hm.tier || 0}/10</span></div>
            <div class="drawer-grid">
              <div class="skill-chip"><span>Mithril</span><strong style="color:#4ade80;">${formatCompact(hm.powderMithril || 0)}</strong></div>
              <div class="skill-chip"><span>Gemstone</span><strong style="color:#f472b6;">${formatCompact(hm.powderGemstone || 0)}</strong></div>
              <div class="skill-chip"><span>Glacite</span><strong style="color:#38bdf8;">${formatCompact(hm.powderGlacite || 0)}</strong></div>
            </div>
            ${renderSkillTreeCollapsible(HOTM_TREE_SCHEMA, hm)}
            <div class="cd-section-title" style="margin-top:8px;"><span>Heart of the Forest</span><span style="color:var(--sb-forest);">HOTF ${hf.tier || 0}/8</span></div>
            <div class="drawer-grid">
              <div class="skill-chip"><span>Forest Whispers</span><strong style="color:#34d399;">${formatCompact(hf.whispersTotal || 0)}</strong></div>
              <div class="skill-chip"><span>Desert Whispers</span><strong style="color:#fbbf24;">${formatCompact(hf.desertWhispersTotal || 0)}</strong></div>
              <div class="skill-chip"><span>Center</span><strong style="color:#facc15;">Lvl ${hf.cotfLvl || 0}</strong></div>
              <div class="skill-chip"><span>HOTF XP</span><strong style="color:var(--sb-aqua);">${formatCompact(hf.xp || 0)}</strong></div>
            </div>
            ${renderSkillTreeCollapsible(HOTF_TREE_SCHEMA, hf)}`;
        } else if (activeStatTab === "cooldowns") {
          const forge = Array.isArray(p.forgeSlots) ? p.forgeSlots : [];
          const exp = p.experimentation || { doneToday: false, superpairsDone: false, chronomatronDone: false, ultrasequencerDone: false };
          const nowMs = Date.now();
          const nextUtcReset = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 1, 0, 0, 0);
          tabHtml = `
            <div class="cd-section-title">
              <span>Dwarven Forge (${forge.length} active)</span>
              <span>Quick Forge Lvl ${p.hotm?.quickForgeLvl ?? 0}</span>
            </div>
            ${forge.length ? `
              <div class="forge-list">
                ${forge.map((f) => {
                  const isReady = f.endTime > 0 && f.endTime <= nowMs;
                  const timeTxt = f.endTime > 0 ? (isReady ? "READY" : fmtDurationShort(f.endTime - nowMs)) : "In Progress";
                  return `
                    <div class="forge-row ${isReady ? "ready" : ""}">
                      <div>
                        <strong style="color:var(--text-primary);">Slot ${escapeHtml(f.slot)}</strong>
                        <span style="color:var(--text-secondary); margin-left:5px;">${escapeHtml(f.name)}</span>
                      </div>
                      <span class="forge-badge" ${f.endTime > 0 ? `data-cd-end="${f.endTime}"` : ""}>${timeTxt}</span>
                    </div>`;
                }).join("")}
              </div>
            ` : `<div class="stat-sub" style="padding:4px 0;">No active Dwarven Forge processes found on this profile.</div>`}

            <div class="cd-section-title" style="margin-top:10px;">
              <span>Experimentation Table (/et)</span>
              <span data-cd-end="${nextUtcReset}" style="color:var(--sb-aqua);">Resets ${fmtDurationShort(nextUtcReset - nowMs)}</span>
            </div>
            <div class="drawer-grid">
              <div class="skill-chip">
                <span>Superpairs</span>
                <strong style="color:${exp.superpairsDone ? "var(--sb-green)" : "var(--sb-gold)"};">${exp.superpairsDone ? "Done" : "Ready"}</strong>
              </div>
              <div class="skill-chip">
                <span>Chronomatron</span>
                <strong style="color:${exp.chronomatronDone ? "var(--sb-green)" : "var(--sb-gold)"};">${exp.chronomatronDone ? "Done" : "Ready"}</strong>
              </div>
              <div class="skill-chip">
                <span>Ultrasequencer</span>
                <strong style="color:${exp.ultrasequencerDone ? "var(--sb-green)" : "var(--sb-gold)"};">${exp.ultrasequencerDone ? "Done" : "Ready"}</strong>
              </div>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px; gap:6px;">
              <span class="stat-sub">${exp.doneToday ? "API confirms an experiment run today (UTC)." : "Daily free /et run available!"}</span>
              ${exp.doneToday ? `<button type="button" class="btn-xs" id="syncEtTaskBtn" title="Mark Experimentation Table quest completed">✓ Tick /et Quest</button>` : ""}
            </div>`;
        } else if (activeStatTab === "stats") {
          tabHtml = `<div class="drawer-grid" style="grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));">` + Object.entries(p.stats || {}).map(([k, v]) => {
            const st = getStatTheme(k);
            return `
            <div class="stat-chip" style="--stat-color:${st.color}; --stat-bg:${st.bg}; --stat-border:${st.border};">
              <span class="stat-chip-left">
                <span class="stat-chip-icon" aria-hidden="true">${st.icon}</span>
                <span>${escapeHtml(k)}</span>
              </span>
              <strong>${Math.round(v).toLocaleString()}</strong>
            </div>`;
          }).join("") + `</div>
            <div class="stat-sub" style="margin-top:5px;">Estimated from SB Level, Skills, Tuning &amp; equipped Armor/Equipment NBT.</div>`;
        } else if (activeStatTab === "progress") {
          const mn = p.minions || { uniqueCrafts: 0, totalSlots: 5, baseSlots: 5, communitySlots: 0, nextSlotCraftsNeeded: 5 };
          const cl = p.collections || { available: false, unlocked: 0, maxed: 0, total: 0, redstoneTier: 0, redstoneMax: 16 };
          const gd = p.garden || { available: false, level: 0, plotsUnlocked: 0, visitorsServed: 0, cropMilestones: 0 };
          const ms = p.museum || { available: false, value: 0, donated: 0 };
          const rf = p.rift || { timecharms: 0, maxTimecharms: 8, enigmaSouls: 0, motes: 0 };
          tabHtml = `
            <div class="stats-grid" style="margin-bottom:6px;">
              <div class="stat-card">
                <span class="stat-label">Minion Slots</span>
                <span class="stat-val" style="color:var(--sb-gold);">${mn.totalSlots} Slots</span>
                <span class="stat-sub">${mn.uniqueCrafts} unique${mn.nextSlotCraftsNeeded ? ` • ${mn.nextSlotCraftsNeeded} to next` : " • Max base"}</span>
              </div>
              <div class="stat-card" data-jump-tab="collections" style="cursor:pointer;" title="Click to open the full Collections Tracker">
                <span class="stat-label">Collections ▸</span>
                <span class="stat-val" style="color:var(--sb-aqua);">${cl.available ? `${cl.maxed} Maxed` : "API Off"}</span>
                <span class="stat-sub">${cl.available ? `${cl.unlocked}/${cl.total} unlocked • Redstone ${cl.redstoneTier}/${cl.redstoneMax}` : "Enable Collection API"}</span>
              </div>
              <div class="stat-card">
                <span class="stat-label">The Garden</span>
                <span class="stat-val" style="color:var(--sb-green);">${gd.available ? `Lvl ${gd.level}` : "Locked / Off"}</span>
                <span class="stat-sub">${gd.available ? `${gd.plotsUnlocked}/24 plots • ${gd.visitorsServed.toLocaleString()} visitors` : "Requires live API lookup"}</span>
              </div>
              <div class="stat-card">
                <span class="stat-label">Museum &amp; Rift</span>
                <span class="stat-val" style="color:var(--sb-violet);">${rf.timecharms}/${rf.maxTimecharms} Charms</span>
                <span class="stat-sub">${ms.available ? `Museum: ${formatCompact(ms.value)} (${ms.donated} items)` : "Museum API off"} • ${rf.enigmaSouls} Souls</span>
              </div>
              <div class="stat-card" data-jump-tab="pets" style="cursor:pointer;" title="Click to open the full Pets &amp; Pet Score viewer">
                <span class="stat-label">Pet Score ▸</span>
                <span class="stat-val" style="color:var(--sb-gold);">${p.pets?.available ? `${p.pets.petScore} PS` : "Refresh"}</span>
                <span class="stat-sub">${p.pets?.available ? `+${p.pets.bonusMagicFind} ✯ MF • ${p.pets.uniqueCount} unique (${p.pets.maxedCount} maxed)` : "Click ↻ Refresh to sync pets"}</span>
              </div>
            </div>
            <div class="stat-sub">Synced directly into the <strong>Progression Guide</strong> for profile-accurate Minion, Collection, Pet Score, Garden, Museum &amp; Rift next steps.</div>`;
        } else if (activeStatTab === "collections") {
          const cl = p.collections || { available: false, unlocked: 0, maxed: 0, total: 0, categories: {} };
          const catsObj = cl.categories && typeof cl.categories === "object" ? cl.categories : {};
          const catKeysPresent = [
            ...COLLECTION_CATEGORY_ORDER.filter((k) => Array.isArray(catsObj[k]) && catsObj[k].length > 0),
            ...Object.keys(catsObj).filter((k) => !COLLECTION_CATEGORY_ORDER.includes(k) && Array.isArray(catsObj[k]) && catsObj[k].length > 0)
          ];
          const hasDetailedCats = catKeysPresent.some((k) => k !== "BOSS");
          const qStr = (profColFilter.query || "").trim().toLowerCase();
          const stF = profColFilter.status || "all";
          const sortF = profColFilter.sort || "ingame";

          // Count across standard (non-BOSS) + boss categories for filter pills
          const allItemsFlat = [];
          for (const ck of catKeysPresent) {
            for (const it of catsObj[ck]) allItemsFlat.push(it);
          }
          const stdItems = allItemsFlat.filter((it) => it.category !== "BOSS");
          const cntAll = allItemsFlat.length;
          const cntMaxed = allItemsFlat.filter((it) => it.maxed).length;
          const cntInProg = allItemsFlat.filter((it) => !it.maxed && it.unlocked).length;
          const cntLocked = allItemsFlat.filter((it) => !it.unlocked).length;
          const tiersDone = Number(cl.tiersDone || stdItems.reduce((a, b) => a + Number(b.tier || 0), 0));
          const tiersTotal = Number(cl.tiersTotal || stdItems.reduce((a, b) => a + Number(b.maxTier || 0), 0));
          const pctMaxed = cl.total > 0 ? Math.round((cl.maxed / cl.total) * 100) : 0;
          const sbXpEarned = tiersDone * 4;

          const getItemPct = (it) => {
            if (it.maxed) return 100;
            const span = Math.max(1, Number(it.nextReq || 0) - Number(it.prevReq || 0));
            const prog = Math.max(0, Number(it.amount || 0) - Number(it.prevReq || 0));
            return Math.min(99, Math.max(0, Math.round((prog / span) * 100)));
          };

          const sortItems = (arr) => {
            const copy = arr.slice();
            if (sortF === "pct_desc") {
              copy.sort((a, b) => (Number(b.maxed) - Number(a.maxed)) || (getItemPct(b) - getItemPct(a)) || (b.tier - a.tier) || a.name.localeCompare(b.name));
            } else if (sortF === "pct_asc") {
              copy.sort((a, b) => (Number(a.maxed) - Number(b.maxed)) || (getItemPct(a) - getItemPct(b)) || a.name.localeCompare(b.name));
            } else if (sortF === "tier_desc") {
              copy.sort((a, b) => (b.tier - a.tier) || (b.amount - a.amount) || a.name.localeCompare(b.name));
            } else if (sortF === "name_asc") {
              copy.sort((a, b) => a.name.localeCompare(b.name));
            }
            return copy;
          };

          let categoriesHtml = "";
          if (!hasDetailedCats && !catKeysPresent.length) {
            categoriesHtml = cl.available
              ? `<div class="prof-col-notice">
                  <div>
                    <strong style="color:var(--sb-gold);">Cached Profile Detected:</strong>
                    Per-category collection data was added in v4.9. Click <strong>↻ Refresh</strong> above once to load all in-game collection categories.
                  </div>
                </div>`
              : `<div class="prof-col-notice">
                  <div>
                    <strong style="color:var(--sb-amber);">Collection API Disabled:</strong>
                    Enable <strong>Collection API</strong> in-game (SkyBlock Menu → Settings → API Settings) and click <strong>↻ Refresh</strong> to track every collection tier.
                  </div>
                </div>`;
          } else {
            let visibleCats = 0;
            const catBlocks = [];
            for (const ck of catKeysPresent) {
              const meta = COLLECTION_CATEGORY_META[ck] || {
                label: ck.charAt(0) + ck.slice(1).toLowerCase(),
                icon: "📦", color: "var(--sb-aqua)", bg: "var(--sb-aqua-dim)", border: "var(--border)"
              };
              const rawList = catsObj[ck] || [];
              const catMaxed = rawList.filter((it) => it.maxed).length;
              const catUnlocked = rawList.filter((it) => it.unlocked).length;
              const catTotal = rawList.length;
              const catPct = catTotal > 0 ? Math.round((catMaxed / catTotal) * 100) : 0;

              let filtered = rawList.filter((it) => {
                if (stF === "maxed" && !it.maxed) return false;
                if (stF === "in_progress" && (it.maxed || !it.unlocked)) return false;
                if (stF === "locked" && it.unlocked) return false;
                if (qStr) {
                  const hay = `${it.name} ${it.id} ${meta.label} ${(it.nextUnlocks || []).join(" ")}`.toLowerCase();
                  if (!hay.includes(qStr)) return false;
                }
                return true;
              });
              if (!filtered.length) continue;
              visibleCats++;
              filtered = sortItems(filtered);

              const isBoss = ck === "BOSS";
              const unitSuffix = isBoss ? " runs" : "";
              const isOpen = qStr.length > 0 ? true : Boolean(profColCatOpen[ck]);
              const cardsHtml = filtered.map((it) => {
                const pct = getItemPct(it);
                const stateCls = it.maxed ? "state-maxed" : (it.unlocked ? "state-progress" : "state-locked");
                const tierTxt = it.maxed
                  ? `★ ${toRomanTier(it.tier)} MAX`
                  : (it.unlocked ? `${toRomanTier(it.tier)} / ${toRomanTier(it.maxTier)}` : `0 / ${toRomanTier(it.maxTier)}`);
                const amtTxt = it.maxed
                  ? `${fmtColAmount(it.amount)}${unitSuffix}`
                  : `${fmtColAmount(it.amount)} / ${fmtColAmount(it.nextReq)}${unitSuffix}`;
                const remVal = Math.max(0, Number(it.nextReq || 0) - Number(it.amount || 0));
                const nextUnlockTxt = !it.maxed && Array.isArray(it.nextUnlocks) && it.nextUnlocks.length
                  ? it.nextUnlocks[0]
                  : (it.maxed ? "Collection Maxed" : (it.unlocked ? `${fmtColAmount(remVal)} to Tier ${toRomanTier(it.nextTier)}` : "Not yet unlocked"));
                const coopNote = (it.personal > 0 && it.amount > it.personal)
                  ? ` | Personal: ${fmtColAmount(it.personal)} / Co-op: ${fmtColAmount(it.amount)}`
                  : "";
                const tip = `${it.name} (${meta.label}) — Tier ${it.tier}/${it.maxTier} · ${Number(it.amount || 0).toLocaleString()}${unitSuffix}${!it.maxed ? ` (Next Tier ${it.nextTier}: ${Number(it.nextReq || 0).toLocaleString()}, Need ${remVal.toLocaleString()})` : " (MAXED)"}${coopNote}${it.nextUnlocks?.length ? ` · Unlocks: ${it.nextUnlocks.join(", ")}` : ""}`;
                return `
                  <div class="prof-col-card ${stateCls}" title="${escapeHtml(tip)}">
                    <div class="prof-col-card-top">
                      <span class="prof-col-name">${escapeHtml(it.name)}</span>
                      <span class="prof-col-tier">${escapeHtml(tierTxt)}</span>
                    </div>
                    <div class="prof-col-amt-row">
                      <span class="prof-col-amt">${escapeHtml(amtTxt)}</span>
                      <span class="prof-col-pct">${it.maxed ? "100%" : `${pct}%`}</span>
                    </div>
                    <div class="prof-col-bar"><div class="prof-col-bar-fill" style="width:${pct}%;"></div></div>
                    <div class="prof-col-unlock">${escapeHtml(nextUnlockTxt)}</div>
                  </div>`;
              }).join("");

              catBlocks.push(`
                <details class="prof-col-cat" data-col-cat="${escapeHtml(ck)}" style="--col-cat-color:${meta.color}; --col-cat-bg:${meta.bg}; --col-cat-border:${meta.border};" ${isOpen ? "open" : ""}>
                  <summary class="prof-col-cat-summary">
                    <div class="prof-col-cat-left">
                      <span class="prof-col-chev">▸</span>
                      <span class="prof-col-cat-icon" aria-hidden="true">${meta.icon}</span>
                      <span class="prof-col-cat-title">${escapeHtml(meta.label)}</span>
                      ${isBoss && !cl.bossAvailable ? `<span class="prof-col-cat-sub">(0 runs)</span>` : ""}
                    </div>
                    <div class="prof-col-cat-right">
                      <span class="prof-col-cat-counts"><strong>${catMaxed}/${catTotal}</strong> maxed · ${catUnlocked}/${catTotal} unlocked</span>
                      <div class="prof-col-cat-bar"><div class="prof-col-cat-bar-fill" style="width:${catPct}%;"></div></div>
                    </div>
                  </summary>
                  <div class="prof-col-grid">${cardsHtml}</div>
                </details>`);
            }
            if (!cl.available && catBlocks.length) {
              catBlocks.unshift(`<div class="prof-col-notice" style="margin-bottom:6px;">
                <div><strong style="color:var(--sb-amber);">Collection API Disabled:</strong> Showing Dungeon Boss Collections only. Enable Collection API in-game and click <strong>↻ Refresh</strong> for Farming, Mining, Combat, Foraging, Fishing &amp; Rift.</div>
              </div>`);
            }
            categoriesHtml = visibleCats > 0
              ? catBlocks.join("")
              : `<div class="stat-sub" style="padding:10px 0; text-align:center;">No collections match your current filter.</div>`;
          }

          tabHtml = `
            <div class="stats-grid" style="margin-bottom:7px;">
              <div class="stat-card">
                <span class="stat-label">Maxed</span>
                <span class="stat-val" style="color:var(--sb-gold);">${cl.available ? `${cl.maxed} / ${cl.total}` : "API Off"}</span>
                <div class="mini-bar"><div class="mini-bar-fill" style="width:${pctMaxed}%;"></div></div>
              </div>
              <div class="stat-card">
                <span class="stat-label">Unlocked</span>
                <span class="stat-val" style="color:var(--sb-aqua);">${cl.available ? `${cl.unlocked} / ${cl.total}` : "—"}</span>
                <span class="stat-sub">${cl.available ? `${pctMaxed}% fully maxed` : "Enable Collection API"}</span>
              </div>
              <div class="stat-card">
                <span class="stat-label">Tiers &amp; SB XP</span>
                <span class="stat-val" style="color:var(--sb-green);">${tiersTotal > 0 ? `${tiersDone}/${tiersTotal}` : "—"}</span>
                <span class="stat-sub">${tiersTotal > 0 ? `+${sbXpEarned.toLocaleString()} SkyBlock XP` : "Refresh to compute"}</span>
              </div>
              <div class="stat-card">
                <span class="stat-label">Redstone Bag</span>
                <span class="stat-val" style="color:#ef4444;">${cl.available ? `${toRomanTier(cl.redstoneTier)} / ${toRomanTier(cl.redstoneMax)}` : "—"}</span>
                <span class="stat-sub">${cl.redstoneTier >= cl.redstoneMax ? "Accessory slots maxed" : "Priority collection"}</span>
              </div>
            </div>
            <div class="prof-col-toolbar">
              <input type="text" id="profColSearchInput" class="input-field" value="${escapeHtml(profColFilter.query || "")}" placeholder="Search collection or unlock (e.g., Redstone, Compactor, Sack)..." />
              <select id="profColSortSelect" title="Sort collections inside each category">
                <option value="ingame" ${sortF === "ingame" ? "selected" : ""}>In-Game Order</option>
                <option value="pct_desc" ${sortF === "pct_desc" ? "selected" : ""}>Progress (High → Low)</option>
                <option value="pct_asc" ${sortF === "pct_asc" ? "selected" : ""}>Progress (Low → High)</option>
                <option value="tier_desc" ${sortF === "tier_desc" ? "selected" : ""}>Highest Tier</option>
                <option value="name_asc" ${sortF === "name_asc" ? "selected" : ""}>Name (A–Z)</option>
              </select>
              <button type="button" class="btn-xs" id="profColExpandAllBtn" title="Expand all collection categories">Expand All</button>
              <button type="button" class="btn-xs" id="profColCollapseAllBtn" title="Collapse all collection categories">Collapse All</button>
            </div>
            <div class="prof-shard-status-pills" style="margin-bottom:7px;">
              <button type="button" class="prof-shard-pill ${stF === "all" ? "active" : ""}" data-pc-status="all">All (${cntAll})</button>
              <button type="button" class="prof-shard-pill maxed ${stF === "maxed" ? "active" : ""}" data-pc-status="maxed">★ Maxed (${cntMaxed})</button>
              <button type="button" class="prof-shard-pill owned ${stF === "in_progress" ? "active" : ""}" data-pc-status="in_progress">In Progress (${cntInProg})</button>
              <button type="button" class="prof-shard-pill missing ${stF === "locked" ? "active" : ""}" data-pc-status="locked">Locked (${cntLocked})</button>
            </div>
            <div class="prof-col-cats-wrap">${categoriesHtml}</div>
            <div class="stat-sub" style="margin-top:6px;">Grouped by in-game Hypixel SkyBlock categories (Co-op total). Check <strong>Progress → 📦 Collections</strong> for ranked next-collection recommendations.</div>`;
        } else if (activeStatTab === "pets") {
          const pd = p.pets || null;
          if (!pd || !pd.available) {
            tabHtml = `
              <div class="prof-col-notice">
                <strong>Pets data not synced yet for this cached profile.</strong> Click <strong>↻ Refresh</strong> above to pull your Pets menu, active pet, held items, Pet Score, and Magic Find bonus from Hypixel API v2.
              </div>`;
          } else {
            const allPets = Array.isArray(pd.list) ? pd.list : [];
            const qStr = (profPetFilter.query || "").trim().toLowerCase();
            const rarF = profPetFilter.rarity || "ALL";
            const stF = profPetFilter.status || "all";
            const sortF = profPetFilter.sort || "score";
            const showDupes = profPetFilter.showDupes !== false;

            const baseList = showDupes ? allPets : allPets.filter((pt) => !pt.isDuplicate);
            const cntAll = baseList.length;
            const cntMaxed = baseList.filter((pt) => pt.maxed).length;
            const cntLeveling = baseList.filter((pt) => !pt.maxed).length;
            const cntHeld = baseList.filter((pt) => Boolean(pt.heldItem)).length;
            const cntCandy = baseList.filter((pt) => pt.candyUsed > 0).length;
            const cntSkin = baseList.filter((pt) => Boolean(pt.skin)).length;

            let filtered = baseList.filter((pt) => {
              if (rarF !== "ALL" && pt.tier !== rarF && pt.displayTier !== rarF) return false;
              if (stF === "maxed" && !pt.maxed) return false;
              if (stF === "leveling" && pt.maxed) return false;
              if (stF === "held" && !pt.heldItem) return false;
              if (stF === "candy" && pt.candyUsed <= 0) return false;
              if (stF === "skin" && !pt.skin) return false;
              if (qStr) {
                const hay = `${pt.name} ${pt.type} ${pt.tier} ${pt.displayTier} ${pt.heldItemName} ${pt.skinName}`.toLowerCase();
                if (!hay.includes(qStr)) return false;
              }
              return true;
            });

            filtered = [...filtered].sort((a, b) => {
              if (sortF === "level_desc") {
                return (b.level - a.level) || (b.xp - a.xp) || ((PET_RARITY_RANK[b.tier] ?? 0) - (PET_RARITY_RANK[a.tier] ?? 0)) || a.name.localeCompare(b.name);
              }
              if (sortF === "val_desc") {
                return (b.value - a.value) || (b.level - a.level) || a.name.localeCompare(b.name);
              }
              if (sortF === "name_asc") {
                return a.name.localeCompare(b.name) || ((PET_RARITY_RANK[b.tier] ?? 0) - (PET_RARITY_RANK[a.tier] ?? 0)) || (b.level - a.level);
              }
              // Default "score": active first, then highest score contribution / rarity, then level
              return (Number(b.active) - Number(a.active))
                || (Number(b.countsForScore) - Number(a.countsForScore))
                || ((PET_RARITY_RANK[b.tier] ?? 0) - (PET_RARITY_RANK[a.tier] ?? 0))
                || (b.level - a.level)
                || (b.value - a.value)
                || a.name.localeCompare(b.name);
            });

            const nextTh = pd.nextThreshold;
            const prevThScore = (() => {
              let prev = 0;
              for (const th of PET_SCORE_THRESHOLDS) {
                if (pd.petScore >= th.score) prev = th.score;
              }
              return prev;
            })();
            const thPct = nextTh
              ? Math.max(0, Math.min(100, Math.round(((pd.petScore - prevThScore) / Math.max(1, nextTh.score - prevThScore)) * 100)))
              : 100;
            const activeMeta = pd.activePet ? (PET_RARITY_META[pd.activePet.tier] || PET_RARITY_META.COMMON) : null;
            const georgeCnt = Array.isArray(pd.georgeSacrificed) ? pd.georgeSacrificed.length : 0;

            const cardsHtml = filtered.length > 0
              ? filtered.map((pt) => {
                  const rm = PET_RARITY_META[pt.displayTier] || PET_RARITY_META[pt.tier] || PET_RARITY_META.COMMON;
                  const baseRm = PET_RARITY_META[pt.tier] || PET_RARITY_META.COMMON;
                  const remXp = Math.max(0, (pt.xpMax || 0) - (pt.xp || 0));
                  const tipParts = [
                    `[Lvl ${pt.level}/${pt.maxLevel}] ${pt.name} (${baseRm.label}${pt.tierBoosted ? ` → ${rm.label} via Tier Boost` : ""})`,
                    pt.maxed ? `Max Level (${formatCompact(pt.xp)} XP)` : `XP: ${formatCompact(pt.xp)} / ${formatCompact(pt.xpMax)} (${formatCompact(remXp)} to max)`,
                    pt.countsForScore ? `Pet Score: +${pt.scorePoints} pts (${pt.basePoints} rarity${pt.anyTypeMaxed ? " + 1 max-level" : ""})` : "Duplicate copy (0 extra Pet Score)",
                    pt.heldItemName ? `Held Item: ${pt.heldItemName}` : "Held Item: None",
                    pt.skinName ? `Skin: ${pt.skinName}` : "",
                    pt.candyUsed > 0 ? `Pet Candy Used: ${pt.candyUsed}/10` : "",
                    pt.value > 0 ? `Est. Value: ${formatCompact(pt.value)} coins` : "",
                    pt.soulbound ? "Soulbound" : ""
                  ].filter(Boolean).join("\n");
                  return `
                    <div class="prof-pet-card ${pt.active ? "is-active" : ""} ${pt.maxed ? "is-maxed" : ""} ${pt.isDuplicate ? "is-dupe" : ""}" style="--pet-color:${rm.color}; --pet-bg:${rm.bg}; --pet-border:${rm.border};" title="${escapeHtml(tipParts)}">
                      <div class="prof-pet-top">
                        <div class="prof-pet-name-wrap">
                          <span class="prof-pet-lvl">Lvl ${pt.level}</span>
                          <span class="prof-pet-name">${escapeHtml(pt.name)}</span>
                        </div>
                        <div class="prof-pet-badges">
                          ${pt.active ? `<span class="prof-pet-badge active">ACTIVE</span>` : ""}
                          ${pt.countsForScore ? `<span class="prof-pet-badge score">+${pt.scorePoints} PS</span>` : `<span class="prof-pet-badge dupe">DUP</span>`}
                        </div>
                      </div>
                      <div class="prof-pet-bar-row">
                        <div class="prof-pet-bar"><div class="prof-pet-bar-fill" style="width:${pt.xpPct}%;"></div></div>
                        <span class="prof-pet-pct">${pt.maxed ? "★ MAX" : `${pt.xpPct}%`}</span>
                        ${pt.value > 0 ? `<span class="prof-pet-val">${formatCompact(pt.value)}</span>` : ""}
                      </div>
                      <div class="prof-pet-meta">
                        <span class="prof-pet-chip rarity">${escapeHtml(rm.label)}${pt.tierBoosted ? " ↑" : ""}</span>
                        ${pt.heldItemName ? `<span class="prof-pet-chip item" title="Held Item">${escapeHtml(pt.heldItemName)}</span>` : ""}
                        ${pt.skinName ? `<span class="prof-pet-chip skin" title="Pet Skin">✦ ${escapeHtml(pt.skinName)}</span>` : ""}
                        ${pt.candyUsed > 0 ? `<span class="prof-pet-chip candy" title="Pet Candy Used">🍬 ${pt.candyUsed}/10</span>` : ""}
                        ${pt.soulbound ? `<span class="prof-pet-chip sb">Soulbound</span>` : ""}
                      </div>
                    </div>`;
                }).join("")
              : `<div class="stat-sub" style="padding:12px 0; text-align:center; grid-column:1 / -1;">${allPets.length === 0 ? "No pets found in this profile's Pets menu." : "No pets match your current search or filters."}</div>`;

            tabHtml = `
              <div class="stats-grid" style="margin-bottom:7px;">
                <div class="stat-card">
                  <span class="stat-label">Pet Score</span>
                  <span class="stat-val" style="color:var(--sb-gold);">${pd.petScore} PS</span>
                  <div class="mini-bar"><div class="mini-bar-fill" style="width:${thPct}%; background:var(--sb-gold);"></div></div>
                  <span class="stat-sub">+${pd.bonusMagicFind} ✯ MF · +${pd.sbXp.toLocaleString()} SB XP${nextTh ? ` · ${nextTh.score - pd.petScore} to +${nextTh.mf}✯` : " · Max MF tier!"}</span>
                </div>
                <div class="stat-card">
                  <span class="stat-label">Unique Pets</span>
                  <span class="stat-val" style="color:var(--sb-aqua);">${pd.uniqueCount} <span style="font-size:0.72rem; color:var(--text-muted); font-weight:600;">/ 81</span></span>
                  <span class="stat-sub">${pd.totalCount} total · ${pd.uniqueMaxed} maxed · ${pd.duplicateCount} dupes</span>
                </div>
                <div class="stat-card">
                  <span class="stat-label">Active Pet</span>
                  <span class="stat-val" style="color:${activeMeta ? activeMeta.color : "var(--text-muted)"}; font-size:0.9rem;">${pd.activePet ? `[${pd.activePet.level}] ${escapeHtml(pd.activePet.name)}` : "None"}</span>
                  <span class="stat-sub">${pd.activePet ? (pd.activePet.heldItemName ? escapeHtml(pd.activePet.heldItemName) : `${activeMeta.label} · No item`) : "No active pet equipped"}</span>
                </div>
                <div class="stat-card">
                  <span class="stat-label">Pet Portfolio</span>
                  <span class="stat-val" style="color:var(--sb-emerald);">${formatCompact(pd.totalValue)}</span>
                  <span class="stat-sub">George: ${georgeCnt}/10 Taming cap${pd.autopetRules > 0 ? ` · ${pd.autopetRules} Autopet` : ""}</span>
                </div>
              </div>
              <div class="prof-col-toolbar prof-pet-toolbar">
                <input type="text" id="profPetSearchInput" class="input-field" value="${escapeHtml(profPetFilter.query || "")}" placeholder="Search pet, held item, or skin (e.g., Dragon, Shelmet)..." />
                <select id="profPetRaritySelect" title="Filter by pet rarity">
                  <option value="ALL" ${rarF === "ALL" ? "selected" : ""}>All Rarities</option>
                  <option value="MYTHIC" ${rarF === "MYTHIC" ? "selected" : ""}>Mythic</option>
                  <option value="LEGENDARY" ${rarF === "LEGENDARY" ? "selected" : ""}>Legendary</option>
                  <option value="EPIC" ${rarF === "EPIC" ? "selected" : ""}>Epic</option>
                  <option value="RARE" ${rarF === "RARE" ? "selected" : ""}>Rare</option>
                  <option value="UNCOMMON" ${rarF === "UNCOMMON" ? "selected" : ""}>Uncommon</option>
                  <option value="COMMON" ${rarF === "COMMON" ? "selected" : ""}>Common</option>
                </select>
                <select id="profPetSortSelect" title="Sort pets">
                  <option value="score" ${sortF === "score" ? "selected" : ""}>Score &amp; Rarity</option>
                  <option value="level_desc" ${sortF === "level_desc" ? "selected" : ""}>Highest Level</option>
                  <option value="val_desc" ${sortF === "val_desc" ? "selected" : ""}>Highest Value</option>
                  <option value="name_asc" ${sortF === "name_asc" ? "selected" : ""}>Name (A–Z)</option>
                </select>
                <button type="button" class="btn-xs ${showDupes ? "" : "active"}" id="profPetDupToggleBtn" title="Toggle duplicate pet copies">Dupes: ${showDupes ? "On" : "Off"}</button>
              </div>
              <div class="prof-shard-status-pills" style="margin-bottom:7px;">
                <button type="button" class="prof-shard-pill ${stF === "all" ? "active" : ""}" data-pp-status="all">All (${cntAll})</button>
                <button type="button" class="prof-shard-pill maxed ${stF === "maxed" ? "active" : ""}" data-pp-status="maxed">★ Maxed (${cntMaxed})</button>
                <button type="button" class="prof-shard-pill owned ${stF === "leveling" ? "active" : ""}" data-pp-status="leveling">Leveling (${cntLeveling})</button>
                <button type="button" class="prof-shard-pill ${stF === "held" ? "active" : ""}" data-pp-status="held">With Item (${cntHeld})</button>
                <button type="button" class="prof-shard-pill ${stF === "candy" ? "active" : ""}" data-pp-status="candy">🍬 Candied (${cntCandy})</button>
                <button type="button" class="prof-shard-pill ${stF === "skin" ? "active" : ""}" data-pp-status="skin">✦ Skinned (${cntSkin})</button>
              </div>
              <div class="prof-pet-grid">${cardsHtml}</div>
              <div class="stat-sub" style="margin-top:6px;">Showing ${filtered.length} of ${baseList.length} pets. Check <strong>Progression → 🐾 Pet Score</strong> for ranked missing pets, cheap Kat upgrades, and next Magic Find milestone targets.</div>`;
          }
        } else if (activeStatTab === "networth") {
          const nw = p.nwBreakdown;
          const tips = nw.tips || {};
          const bankTip = (nw.personalBank > 0)
            ? `Co-op Bank: ${formatCompact(nw.coopBank || 0)} + Personal Bank: ${formatCompact(nw.personalBank)}`
            : `Bank Balance: ${formatCompact(nw.bank || 0)}`;
          const priceModeNote = p.nwLivePrices === false
            ? "⚠ Live LBIN price feed unavailable — showing Bazaar/NPC estimate. Click ↻ Refresh to retry."
            : "SkyHelper-style valuation: Live LBIN + Bazaar + Attributes/Coating/Rod Parts/Enchants/Stars/Gems + Pets + Museum. Hover chips for top items.";
          const invVal = nw.inventory ?? nw.storage ?? 0;
          const wardVal = nw.wardrobe ?? 0;
          const vaultVal = nw.vaultStorage ?? 0;
          const bagsVal = nw.bags ?? 0;
          tabHtml = `
            ${renderNetworthChartSvg(nwHistPoints, false)}
            <div class="drawer-grid" style="margin-top:6px;">
              <div class="skill-chip"><span>Total Networth</span><strong style="color:var(--sb-green);">${formatCompact(p.totalNetworth)}</strong></div>
              <div class="skill-chip"><span>Unsoulbound</span><strong style="color:var(--sb-aqua);">${formatCompact(p.unsoulboundNetworth ?? p.totalNetworth)}</strong></div>
              <div class="skill-chip"><span>Purse</span><strong>${formatCompact(nw.purse)}</strong></div>
              <div class="skill-chip" title="${escapeHtml(bankTip)}"><span>Bank</span><strong>${formatCompact(nw.bank)}</strong></div>
              <div class="skill-chip" title="${escapeHtml(tips.gear || "Armor & Equipment")}"><span>Gear</span><strong>${formatCompact(nw.gear)}</strong></div>
              <div class="skill-chip" title="${escapeHtml(tips.accessories || "Accessory Bag")}"><span>Accessories</span><strong>${formatCompact(nw.accessories)}</strong></div>
              <div class="skill-chip"><span>Pets</span><strong>${formatCompact(nw.pets || 0)}</strong></div>
              <div class="skill-chip" title="${escapeHtml(tips.inventory || "Main Inventory")}"><span>Inventory</span><strong>${formatCompact(invVal)}</strong></div>
              <div class="skill-chip" title="${escapeHtml(tips.wardrobe || "Wardrobe")}"><span>Wardrobe</span><strong>${formatCompact(wardVal)}</strong></div>
              <div class="skill-chip" title="${escapeHtml(tips.vaultStorage || "Ender Chest, Personal Vault & Backpacks")}"><span>Storage</span><strong>${formatCompact(vaultVal)}</strong></div>
              <div class="skill-chip" title="${escapeHtml(tips.bags || "Hunting Toolkit, Carnival Mask & Tool Bags")}"><span>Special Bags</span><strong>${formatCompact(bagsVal)}</strong></div>
              <div class="skill-chip"><span>Sacks</span><strong>${formatCompact(nw.sacks)}</strong></div>
              <div class="skill-chip"><span>Essence</span><strong>${formatCompact(nw.essence || 0)}</strong></div>
              <div class="skill-chip"><span>Museum</span><strong>${p.museum?.available ? formatCompact(nw.museum || 0) : "API Off"}</strong></div>
            </div>
            <div class="stat-sub" style="margin-top:6px;">${escapeHtml(priceModeNote)}</div>`;
        } else if (activeStatTab === "accessories") {
          const a = p.accessories;
          const rar = Object.entries(a.rarityCounts || {}).filter(([, c]) => c > 0)
            .map(([r, c]) => `<div class="skill-chip"><span>${r}</span><strong>${c}</strong></div>`).join("");
          const tun = Object.entries(a.tuning || {}).filter(([, v]) => v > 0)
            .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(", ") || "None";
          tabHtml = `
            <div class="stats-grid" style="margin-bottom:6px;">
              <div class="stat-card"><span class="stat-label">Magical Power</span><span class="stat-val" style="color:var(--sb-violet);">${Number(a.magicalPower || 0).toLocaleString()} MP</span></div>
              <div class="stat-card"><span class="stat-label">Active Power</span><span class="stat-val" style="text-transform:capitalize; color:var(--sb-gold);">${escapeHtml(a.selectedPower)}</span></div>
              <div class="stat-card"><span class="stat-label">Bag Count</span><span class="stat-val">${a.count}</span><span class="stat-sub">${a.unlockedPowers} powers</span></div>
            </div>
            <div class="drawer-grid">${rar || '<span class="stat-sub">Accessory Bag API off or empty</span>'}</div>
            <div class="stat-sub" style="margin-top:5px;">Tuning: ${escapeHtml(tun)}</div>`;
        } else if (activeStatTab === "shards") {
          const S = SB.shards;
          const catalog = S ? S.getCatalog() : [];
          const pShards = p.attributeShards || { ownedMap: {}, extraUnknown: [], uniqueOwned: 0, maxedCount: 0, totalCatalog: catalog.length, totalShardsCount: 0 };
          const allEntries = [...catalog];
          const ownMap = pShards.ownedMap || {};

          let uniqueOwned = 0;
          let uniqueSyphoned = 0;
          let maxedCount = 0;
          let missingCount = 0;
          let totalHeld = 0;
          let totalSyphoned = 0;
          let totalBox = 0;
          let totalInv = 0;

          const seenKeys = new Set();
          const dedupedEntries = [];
          for (const s of allEntries) {
            const mk = s.mapKey || (S && typeof S.getEntryMapKey === "function" ? S.getEntryMapKey(s) : s.id);
            if (!seenKeys.has(mk)) {
              seenKeys.add(mk);
              dedupedEntries.push(s);
            }
          }

          const enriched = dedupedEntries.map((s) => {
            const mk = s.mapKey || (S && typeof S.getEntryMapKey === "function" ? S.getEntryMapKey(s) : s.id);
            const slotKey = (S && typeof S.isOfficialSlotId === "function" && S.isOfficialSlotId(s.id)) ? s.id.toUpperCase() : "";
            const o = ownMap[mk] || (slotKey ? ownMap[slotKey] : null) || { syphoned: 0, box: 0, inv: 0, total: 0, effective: 0, maxed: false };
            const syphQty = Number(o.syphoned || 0);
            const boxQty = Number(o.box || 0);
            const invQty = Number(o.inv || 0);
            const totalQty = Number(o.total || (syphQty + boxQty + invQty));
            const maxReq = s.maxTotal || (S ? S.getMaxForRarity(s.rarity) : 96);
            const isMaxed = Boolean(o.maxed || syphQty >= maxReq);
            const isOwned = totalQty > 0;
            const lvl = syphQty > 0 && S ? S.getShardLevel(syphQty, s.rarity) : 0;
            if (syphQty > 0) {
              uniqueSyphoned++;
              totalSyphoned += syphQty;
            }
            if (boxQty > 0) totalBox += boxQty;
            if (invQty > 0) totalInv += invQty;
            if (isOwned) {
              uniqueOwned++;
              totalHeld += totalQty;
            }
            if (isMaxed) maxedCount++;
            const status = isMaxed ? "maxed" : (isOwned ? "owned" : "missing");
            const bzQuote = S && typeof S.getShardBazaarQuote === "function" ? S.getShardBazaarQuote(s) : null;
            const bzPrice = bzQuote ? Number(bzQuote.price || 0) : 0;
            return { shard: s, o, syphQty, boxQty, invQty, totalQty, maxReq, isMaxed, isOwned, lvl, status, bzQuote, bzPrice };
          });
          uniqueOwned = Math.min(uniqueOwned, canonicalShardTotal);
          uniqueSyphoned = Math.min(uniqueSyphoned, canonicalShardTotal);
          maxedCount = Math.min(maxedCount, canonicalShardTotal);
          missingCount = Math.max(0, canonicalShardTotal - uniqueOwned);

          const qStr = (profShardFilter.query || "").trim().toLowerCase();
          const stF = profShardFilter.status || "all";
          const rarF = profShardFilter.rarity || "ALL";
          const sortF = profShardFilter.sort || "status";

          const filtered = enriched.filter((it) => {
            if (stF !== "all" && it.status !== stF) return false;
            if (rarF !== "ALL" && it.shard.rarity !== rarF) return false;
            if (qStr) {
              const hay = `${it.shard.id} ${it.shard.name} ${it.shard.attrName || ""} ${it.shard.buffPerLvl || ""}`.toLowerCase();
              if (!hay.includes(qStr)) return false;
            }
            return true;
          });

          const stRank = { maxed: 0, owned: 1, missing: 2 };
          const rOrd = S ? S.RARITY_ORDER : { COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5 };
          filtered.sort((a, b) => {
            if (sortF === "status") {
              if (stRank[a.status] !== stRank[b.status]) return stRank[a.status] - stRank[b.status];
              if (b.syphQty !== a.syphQty) return b.syphQty - a.syphQty;
              if (b.totalQty !== a.totalQty) return b.totalQty - a.totalQty;
              return (rOrd[b.shard.rarity] || 0) - (rOrd[a.shard.rarity] || 0);
            }
            if (sortF === "qty") return b.totalQty - a.totalQty || b.syphQty - a.syphQty || a.shard.name.localeCompare(b.shard.name);
            if (sortF === "rarity") return (rOrd[b.shard.rarity] || 0) - (rOrd[a.shard.rarity] || 0) || a.shard.name.localeCompare(b.shard.name);
            if (sortF === "price_asc" || sortF === "price_desc") {
              const aHas = a.bzPrice > 0;
              const bHas = b.bzPrice > 0;
              if (aHas !== bHas) return aHas ? -1 : 1;
              if (aHas && bHas && a.bzPrice !== b.bzPrice) {
                return sortF === "price_asc" ? (a.bzPrice - b.bzPrice) : (b.bzPrice - a.bzPrice);
              }
              return a.shard.name.localeCompare(b.shard.name);
            }
            if (sortF === "name") return a.shard.name.localeCompare(b.shard.name);
            return (rOrd[a.shard.rarity] || 0) - (rOrd[b.shard.rarity] || 0) || a.shard.id.localeCompare(b.shard.id, undefined, { numeric: true });
          });

          const pctComplete = canonicalShardTotal ? Math.min(100, Math.round((uniqueOwned / canonicalShardTotal) * 100)) : 0;
          const cardsHtml = filtered.length ? filtered.map((it) => {
            const rm = S?.RARITY_META?.[it.shard.rarity] || { label: it.shard.rarity, color: "#cbd5e1", bg: "rgba(148,163,184,0.12)", border: "rgba(148,163,184,0.35)" };
            const pct = Math.min(100, Math.round((it.syphQty / Math.max(1, it.maxReq)) * 100));
            const romanLvl = S?.ROMAN?.[it.lvl] || String(it.lvl);
            const stateBadge = it.isMaxed
              ? `<span class="prof-shard-badge maxed">★ MAX</span>`
              : (it.syphQty > 0
                ? `<span class="prof-shard-badge owned">Lvl ${romanLvl}</span>`
                : (it.boxQty > 0
                  ? `<span class="prof-shard-badge box" title="Captured in Hunting Box (not syphoned yet)">Box ×${it.boxQty}</span>`
                  : (it.invQty > 0
                    ? `<span class="prof-shard-badge inv" title="Loose shard item in Inventory/Bags (not syphoned yet)">Inv ×${it.invQty}</span>`
                    : `<span class="prof-shard-badge missing">NOT OWNED</span>`)));
            const extraTags = [];
            if (it.boxQty > 0) {
              extraTags.push(`<span class="prof-shard-box-tag" title="Un-syphoned shards in Hunting Box">+${it.boxQty} box</span>`);
            }
            if (it.invQty > 0) {
              extraTags.push(`<span class="prof-shard-inv-tag" title="Loose ATTRIBUTE_SHARD items in Inventory/Bags">+${it.invQty} inv</span>`);
            }
            const displayName = S && typeof S.formatCleanShardName === "function"
              ? S.formatCleanShardName(it.shard.name || it.shard.attrName || it.shard.id)
              : String(it.shard.name || "").replace(/^API_/i, "");
            const subAttr = it.shard.attrName && it.shard.attrName.toLowerCase() !== displayName.toLowerCase()
              ? it.shard.attrName
              : (it.shard.category && it.shard.category !== "Misc" ? `${it.shard.category} Shard` : "Attribute Shard");

            // Adaptive font sizing so long shard names, attributes & dense footer rows stay on 1 line without shifting inner layout
            const nameLen = displayName.length;
            const nameFs = nameLen <= 10 ? "0.73rem"
              : (nameLen <= 13 ? "0.66rem"
                : (nameLen <= 16 ? "0.60rem"
                  : (nameLen <= 20 ? "0.55rem" : "0.50rem")));

            const attrLen = subAttr.length;
            const attrFs = attrLen <= 20 ? "0.62rem"
              : (attrLen <= 26 ? "0.56rem" : "0.51rem");

            const bzLabel = it.bzPrice > 0
              ? `BZ ${formatCompact(it.bzPrice)}`
              : ((sortF === "price_asc" || sortF === "price_desc") ? "No BZ" : "");
            const leftPlain = `${it.syphQty}/${it.maxReq}${it.boxQty > 0 ? ` +${it.boxQty} box` : ""}${it.invQty > 0 ? ` +${it.invQty} inv` : ""}`;
            const rightPlain = `${bzLabel ? bzLabel + " " : ""}${rm.label}`;
            const footerChars = leftPlain.length + rightPlain.length;
            const qtyFs = footerChars <= 19 ? "0.63rem"
              : (footerChars <= 24 ? "0.57rem"
                : (footerChars <= 29 ? "0.52rem" : "0.48rem"));
            const metaFs = footerChars <= 19 ? "0.56rem"
              : (footerChars <= 24 ? "0.51rem"
                : (footerChars <= 29 ? "0.47rem" : "0.44rem"));

            const tip = `${displayName} (${rm.label}) — ${it.shard.attrName || displayName}${it.shard.buffPerLvl ? ": " + it.shard.buffPerLvl : ""} | Syphoned: ${it.syphQty}/${it.maxReq}, Hunting Box: ${it.boxQty}, Inv/Bags: ${it.invQty} | Click to inspect in MISC`;
            return `
              <div class="prof-shard-card state-${it.status}" data-prof-shard-jump="${escapeHtml(displayName)}" title="${escapeHtml(tip)}" style="--sh-color:${rm.color}; --sh-bg:${rm.bg}; --sh-border:${rm.border};">
                <div class="prof-shard-head">
                  <span class="prof-shard-name" style="font-size:${nameFs};">${escapeHtml(displayName)}</span>
                  ${stateBadge}
                </div>
                <div class="prof-shard-attr" style="font-size:${attrFs};">${escapeHtml(subAttr)}</div>
                <div class="prof-shard-qty-row">
                  <span class="prof-shard-qty" style="font-size:${qtyFs};"><strong>${it.syphQty}</strong>/${it.maxReq}${extraTags.length ? " " + extraTags.join(" ") : ""}</span>
                  <span class="prof-shard-meta-end">
                    ${it.bzPrice > 0
                      ? `<span class="prof-shard-bz" style="font-size:${metaFs};" title="Live Bazaar Insta-Buy: ${it.bzQuote?.buy > 0 ? Math.round(it.bzQuote.buy).toLocaleString() : "N/A"} · Insta-Sell: ${it.bzQuote?.sell > 0 ? Math.round(it.bzQuote.sell).toLocaleString() : "N/A"}">BZ ${formatCompact(it.bzPrice)}</span>`
                      : ((sortF === "price_asc" || sortF === "price_desc") ? `<span class="prof-shard-bz unpriced" style="font-size:${metaFs};">No BZ</span>` : "")}
                    <span class="prof-shard-rar" style="font-size:${metaFs};">${escapeHtml(rm.label)}</span>
                  </span>
                </div>
                <div class="prof-shard-bar"><div class="prof-shard-bar-fill" style="width:${pct}%;"></div></div>
              </div>`;
          }).join("") : `<div class="shard-empty-msg">No Attribute Shards match the selected filters.</div>`;

          const unknownList = Array.isArray(pShards.extraUnknown) ? pShards.extraUnknown : [];
          const dbg = pShards.apiDebug || {};
          const matchedList = Array.isArray(dbg.matchedList) ? dbg.matchedList : [];
          const collisionList = Array.isArray(dbg.collisions) ? dbg.collisions : [];
          const syncSrcLabel = S && typeof S.getSyncSource === "function" ? S.getSyncSource() : "Catalog";
          const srcListStr = (dbg.sources && dbg.sources.length) ? dbg.sources.join(" · ") : "No shard fields detected on profile";
          const collisionHtml = collisionList.length
            ? `<div class="prof-shard-unk-wrap" style="margin-top:4px;">
                 <div class="prof-shard-unk-title">⚠ Multi-Key Collisions (${collisionList.length}) — multiple raw keys resolved to the same shard:</div>
                 <div class="prof-shard-unk-list">
                   ${collisionList.map((c) => `<span class="prof-shard-unk-pill" title="${escapeHtml(c.shardName)} (${escapeHtml(c.bucket)})">${escapeHtml(c.shardName)} [${escapeHtml(c.bucket)}]: <code>${escapeHtml((c.keys || []).join(", "))}</code></span>`).join("")}
                 </div>
               </div>`
            : "";
          const matchedHtml = matchedList.length
            ? `${collisionHtml}<details style="margin-top:4px;">
                 <summary class="stat-sub" style="cursor:pointer; color:#93c5fd;">▸ Inspect Matched Raw API Keys (${matchedList.length})</summary>
                 <div class="prof-shard-unk-list" style="margin-top:4px;">
                   ${matchedList.map((m) => {
                     const parts = [];
                     if (m.syphoned > 0) parts.push(`Syph:${m.syphoned}`);
                     if (m.box > 0) parts.push(`Box:${m.box}`);
                     if (m.inv > 0) parts.push(`Inv:${m.inv}`);
                     const targetLabel = `${m.shardId ? m.shardId + " " : ""}${m.shardName}`;
                     const isHighlighted = /bogged|archer|creature|bait|\bhunter\b/i.test(`${m.rawKey} ${m.shardName}`);
                     const pillStyle = isHighlighted
                       ? "border-color:rgba(250,204,21,0.55); background:rgba(133,77,14,0.28); color:#fef08a;"
                       : "border-color:rgba(96,165,250,0.35); background:rgba(30,58,138,0.22); color:#dbeafe;";
                     return `<span class="prof-shard-unk-pill" style="${pillStyle}" title="Raw API key ${escapeHtml(m.rawKey)} → ${escapeHtml(targetLabel)}"><code>${escapeHtml(m.rawKey)}</code> → ${escapeHtml(targetLabel)} (${escapeHtml(parts.join(", "))})</span>`;
                   }).join("")}
                 </div>
               </details>`
            : collisionHtml;
          const unknownHtml = unknownList.length
            ? `<div class="prof-shard-unk-wrap">
                 <div class="prof-shard-unk-title">⚠ Unrecognized Raw API Keys (${unknownList.length}) — click ↻ Sync in MISC if catalog is offline:</div>
                 <div class="prof-shard-unk-list">
                   ${unknownList.map((u) => {
                     const parts = [];
                     if (u.syphoned > 0) parts.push(`Syph:${u.syphoned}`);
                     if (u.box > 0) parts.push(`Box:${u.box}`);
                     if (u.inv > 0) parts.push(`Inv:${u.inv}`);
                     return `<span class="prof-shard-unk-pill" title="Raw API key: ${escapeHtml(u.rawKey)}"><code>${escapeHtml(u.rawKey)}</code> (${escapeHtml(parts.join(", ") || String(u.total || 0))})</span>`;
                   }).join("")}
                 </div>
               </div>${matchedHtml}`
            : `<div class="stat-sub" style="color:#4ade80;">✓ All raw Hypixel shard/attribute keys matched cleanly to the catalog (0 dropped).</div>${matchedHtml}`;

          const totalBreakdownParts = [`${totalSyphoned.toLocaleString()} syph`];
          if (totalBox > 0) totalBreakdownParts.push(`${totalBox.toLocaleString()} box`);
          if (totalInv > 0) totalBreakdownParts.push(`${totalInv.toLocaleString()} inv`);

          tabHtml = `
            <div class="stats-grid" style="margin-bottom:7px;">
              <div class="stat-card">
                <span class="stat-label">Unique Shards</span>
                <span class="stat-val" style="color:var(--sb-aqua);">${uniqueOwned} / ${canonicalShardTotal}</span>
                <div class="mini-bar"><div class="mini-bar-fill" style="width:${pctComplete}%;"></div></div>
              </div>
              <div class="stat-card">
                <span class="stat-label">Maxed (Lvl X)</span>
                <span class="stat-val" style="color:#facc15;">★ ${maxedCount}</span>
                <span class="stat-sub">${uniqueSyphoned} syphoned active</span>
              </div>
              <div class="stat-card">
                <span class="stat-label">Not Obtained</span>
                <span class="stat-val" style="color:#fb7185;">${missingCount}</span>
                <span class="stat-sub">Dimmed missing cards</span>
              </div>
              <div class="stat-card">
                <span class="stat-label">Total Quantity</span>
                <span class="stat-val" style="color:var(--sb-green);">${totalHeld.toLocaleString()}</span>
                <span class="stat-sub">${totalBreakdownParts.join(" · ")}</span>
              </div>
            </div>
            <div class="prof-shard-controls">
              <input type="text" id="profShardSearchInput" class="input-field" value="${escapeHtml(profShardFilter.query)}" placeholder="Filter shards by name or attribute..." style="flex:1; min-width:140px; font-size:0.71rem;" />
              <select id="profShardRaritySelect" style="font-size:0.7rem;">
                <option value="ALL" ${rarF === "ALL" ? "selected" : ""}>All Rarities</option>
                <option value="COMMON" ${rarF === "COMMON" ? "selected" : ""}>Common (96)</option>
                <option value="UNCOMMON" ${rarF === "UNCOMMON" ? "selected" : ""}>Uncommon (64)</option>
                <option value="RARE" ${rarF === "RARE" ? "selected" : ""}>Rare (48)</option>
                <option value="EPIC" ${rarF === "EPIC" ? "selected" : ""}>Epic (32)</option>
                <option value="LEGENDARY" ${rarF === "LEGENDARY" ? "selected" : ""}>Legendary (24)</option>
              </select>
              <select id="profShardSortSelect" style="font-size:0.7rem;">
                <option value="status" ${sortF === "status" ? "selected" : ""}>Sort: Status</option>
                <option value="price_asc" ${sortF === "price_asc" ? "selected" : ""}>Filter by Price (Ascending)</option>
                <option value="price_desc" ${sortF === "price_desc" ? "selected" : ""}>Filter by Price (Descending)</option>
                <option value="qty" ${sortF === "qty" ? "selected" : ""}>Sort: Qty Owned</option>
                <option value="rarity" ${sortF === "rarity" ? "selected" : ""}>Sort: Rarity</option>
                <option value="id" ${sortF === "id" ? "selected" : ""}>Sort: Catalog Order</option>
                <option value="name" ${sortF === "name" ? "selected" : ""}>Sort: Name</option>
              </select>
            </div>
            <div class="prof-shard-status-pills">
              <button type="button" class="prof-shard-pill ${stF === "all" ? "active" : ""}" data-ps-status="all">All (${dedupedEntries.length})</button>
              <button type="button" class="prof-shard-pill maxed ${stF === "maxed" ? "active" : ""}" data-ps-status="maxed">★ Maxed (${maxedCount})</button>
              <button type="button" class="prof-shard-pill owned ${stF === "owned" ? "active" : ""}" data-ps-status="owned">Owned (${Math.max(0, uniqueOwned - maxedCount)})</button>
              <button type="button" class="prof-shard-pill missing ${stF === "missing" ? "active" : ""}" data-ps-status="missing">Not Obtained (${missingCount})</button>
            </div>
            <div class="prof-shards-grid">${cardsHtml}</div>
            <details class="prof-shard-diag" ${unknownList.length ? "open" : ""}>
              <summary>🔍 Raw API Shard Diagnostics · ${escapeHtml(syncSrcLabel)}${unknownList.length ? ` · ⚠ ${unknownList.length} Unmatched` : " · ✓ 0 Unmatched"}</summary>
              <div class="prof-shard-diag-body">
                <div class="stat-sub"><strong>Detected API Sources:</strong> ${escapeHtml(srcListStr)}</div>
                <div class="stat-sub"><strong>Counts:</strong> Syphoned keys: ${dbg.rawSyphonedCount ?? Object.keys(pShards.rawSyphoned || {}).length} · Box keys: ${dbg.rawBoxCount ?? Object.keys(pShards.rawBox || {}).length} · Inv/Bag keys: ${dbg.rawInvCount ?? Object.keys(pShards.rawInv || {}).length} · Matched: ${dbg.matchedRawKeys ?? uniqueOwned}</div>
                ${unknownHtml}
              </div>
            </details>
            <div class="stat-sub" style="margin-top:6px;">Click any shard card to jump directly to its Buff &amp; Fusion Recipe inside the <strong>MISC</strong> tab. Max thresholds: 96 C · 64 U · 48 R · 32 E · 24 L.</div>`;
        }

        const prevSbEl = content.querySelector("[data-anim-sb]");
        const prevNwEl = content.querySelector("[data-anim-nw]");
        const prevMpEl = content.querySelector("[data-anim-mp]");
        const prevSb = prevSbEl?.dataset.animPrev;
        const prevNw = prevNwEl?.dataset.animPrev;
        const prevMp = prevMpEl?.dataset.animPrev;

        content.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; gap:6px; flex-wrap:wrap;">
            <div style="font-size:0.75rem;">
              <strong>${escapeHtml(B.statState.username)}</strong>
              <span style="color:var(--sb-gold); font-weight:700;">• ${escapeHtml(p.profileName)}</span>
              <span style="color:var(--text-muted);">(${escapeHtml(B.statState.lastFetched)})</span>
            </div>
            <a href="${skycryptUrl}" target="_blank" rel="noopener noreferrer" class="btn-link btn-xs">SkyCrypt ↗</a>
          </div>
          <div class="subtabs" style="padding:0 0 7px 0;">
            ${tabs.map((t) => `<button type="button" class="subtab ${activeStatTab === t.id ? "active" : ""}" data-stattab="${t.id}">${t.label}</button>`).join("")}
          </div>
          ${tabHtml}
        `;

        content.querySelectorAll("[data-stattab]").forEach((b) => {
          b.addEventListener("click", () => { activeStatTab = b.getAttribute("data-stattab"); renderStats(); });
        });
        hideSkillTreeTooltip();
        ensureSkillTreeTooltip();
        content.querySelectorAll("details.skill-tree-details[data-tree-id]").forEach((det) => {
          det.addEventListener("toggle", () => {
            hideSkillTreeTooltip();
            const tid = det.getAttribute("data-tree-id");
            if (tid) treeDrawerOpen[tid] = det.open;
          });
        });
        content.querySelectorAll("[data-open-skills]").forEach((card) => {
          card.addEventListener("click", () => { activeStatTab = "skills"; renderStats(); });
        });
        if (SB.animateNumber) {
          const sbEl = content.querySelector("[data-anim-sb]");
          const nwEl = content.querySelector("[data-anim-nw]");
          const mpEl = content.querySelector("[data-anim-mp]");
          if (sbEl) {
            if (prevSb !== undefined) sbEl.dataset.animPrev = prevSb;
            SB.animateNumber(sbEl, Number(p.sbLevel || 0), (v) => `Lvl ${Math.round(v)}`, 420);
          }
          if (nwEl) {
            if (prevNw !== undefined) nwEl.dataset.animPrev = prevNw;
            SB.animateNumber(nwEl, Number(p.totalNetworth || 0), (v) => formatCompact(v), 480);
          }
          if (mpEl) {
            if (prevMp !== undefined) mpEl.dataset.animPrev = prevMp;
            SB.animateNumber(mpEl, Number(p.accessories?.magicalPower || 0), (v) => `${Math.round(v).toLocaleString()} MP`, 440);
          }
        }

        content.querySelectorAll("[data-jump-tab]").forEach((el) => {
          el.addEventListener("click", () => { activeStatTab = el.getAttribute("data-jump-tab"); renderStats(); });
        });
        if (activeStatTab === "collections") {
          const pcInp = content.querySelector("#profColSearchInput");
          if (pcInp) {
            pcInp.addEventListener("input", () => {
              const pos = pcInp.selectionStart;
              profColFilter.query = pcInp.value;
              renderStats();
              const nextInp = content.querySelector("#profColSearchInput");
              if (nextInp) {
                nextInp.focus();
                try { nextInp.setSelectionRange(pos, pos); } catch (_) {}
              }
            });
          }
          const pcSort = content.querySelector("#profColSortSelect");
          if (pcSort) pcSort.addEventListener("change", () => { profColFilter.sort = pcSort.value; renderStats(); });
          content.querySelectorAll("[data-pc-status]").forEach((btn) => {
            btn.addEventListener("click", () => {
              profColFilter.status = btn.getAttribute("data-pc-status") || "all";
              renderStats();
            });
          });
          content.querySelectorAll("details.prof-col-cat[data-col-cat]").forEach((det) => {
            det.addEventListener("toggle", () => {
              const ck = det.getAttribute("data-col-cat");
              if (ck && !(profColFilter.query || "").trim()) profColCatOpen[ck] = det.open;
            });
          });
          const expAll = content.querySelector("#profColExpandAllBtn");
          if (expAll) {
            expAll.addEventListener("click", () => {
              content.querySelectorAll("details.prof-col-cat[data-col-cat]").forEach((det) => {
                det.open = true;
                const ck = det.getAttribute("data-col-cat");
                if (ck) profColCatOpen[ck] = true;
              });
            });
          }
          const colAll = content.querySelector("#profColCollapseAllBtn");
          if (colAll) {
            colAll.addEventListener("click", () => {
              content.querySelectorAll("details.prof-col-cat[data-col-cat]").forEach((det) => {
                det.open = false;
                const ck = det.getAttribute("data-col-cat");
                if (ck) profColCatOpen[ck] = false;
              });
            });
          }
        }
        if (activeStatTab === "pets") {
          const ppInp = content.querySelector("#profPetSearchInput");
          if (ppInp) {
            ppInp.addEventListener("input", () => {
              const pos = ppInp.selectionStart;
              profPetFilter.query = ppInp.value;
              renderStats();
              const nextInp = content.querySelector("#profPetSearchInput");
              if (nextInp) {
                nextInp.focus();
                try { nextInp.setSelectionRange(pos, pos); } catch (_) {}
              }
            });
          }
          const ppRar = content.querySelector("#profPetRaritySelect");
          if (ppRar) ppRar.addEventListener("change", () => { profPetFilter.rarity = ppRar.value; renderStats(); });
          const ppSort = content.querySelector("#profPetSortSelect");
          if (ppSort) ppSort.addEventListener("change", () => { profPetFilter.sort = ppSort.value; renderStats(); });
          const ppDup = content.querySelector("#profPetDupToggleBtn");
          if (ppDup) ppDup.addEventListener("click", () => { profPetFilter.showDupes = !profPetFilter.showDupes; renderStats(); });
          content.querySelectorAll("[data-pp-status]").forEach((btn) => {
            btn.addEventListener("click", () => {
              profPetFilter.status = btn.getAttribute("data-pp-status") || "all";
              renderStats();
            });
          });
        }
        if (activeStatTab === "shards") {
          const psInp = content.querySelector("#profShardSearchInput");
          if (psInp) {
            psInp.addEventListener("input", () => {
              const pos = psInp.selectionStart;
              profShardFilter.query = psInp.value;
              renderStats();
              const nextInp = content.querySelector("#profShardSearchInput");
              if (nextInp) {
                nextInp.focus();
                try { nextInp.setSelectionRange(pos, pos); } catch (_) {}
              }
            });
          }
          const psRar = content.querySelector("#profShardRaritySelect");
          if (psRar) psRar.addEventListener("change", () => { profShardFilter.rarity = psRar.value; renderStats(); });
          const psSort = content.querySelector("#profShardSortSelect");
          if (psSort) {
            psSort.addEventListener("change", () => {
              profShardFilter.sort = psSort.value;
              renderStats();
              if ((psSort.value === "price_asc" || psSort.value === "price_desc") && SB.shards && typeof SB.shards.refreshBazaarShardPrices === "function") {
                SB.shards.refreshBazaarShardPrices(false).then((bzChanged) => {
                  if (bzChanged) renderStats();
                });
              }
            });
          }
          content.querySelectorAll("[data-ps-status]").forEach((btn) => {
            btn.addEventListener("click", () => {
              profShardFilter.status = btn.getAttribute("data-ps-status") || "all";
              renderStats();
            });
          });
          content.querySelectorAll("[data-prof-shard-jump]").forEach((card) => {
            card.addEventListener("click", () => {
              const name = card.getAttribute("data-prof-shard-jump");
              if (name && SB.shards && typeof SB.shards.jumpToShardInMisc === "function") {
                SB.shards.jumpToShardInMisc(name);
              }
            });
          });
        }
        if (B && typeof B.refreshShardSearchOwned === "function") {
          B.refreshShardSearchOwned();
        }
        const syncEtBtn = content.querySelector("#syncEtTaskBtn");
        if (syncEtBtn) {
          syncEtBtn.addEventListener("click", () => {
            const match = B.activities.find((a) => /experiment|superpair/i.test((a.title || "") + " " + (a.commands || []).join(" ")));
            if (match) {
              match.completed = true;
              match.completedAt = new Date().toISOString();
              saveActivities();
              renderAll();
              showToast(`Marked "${match.title}" complete!`);
            } else {
              showToast("No Experimentation Table quest found in list.");
            }
          });
        }
        content.querySelectorAll("[data-select-skill]").forEach((chip) => {
          chip.addEventListener("click", () => {
            const sk = chip.getAttribute("data-select-skill");
            if (!sk) return;
            B.statState.preferredSkill = sk;
            saveStats();
            renderStats();
            showToast(`Preferred skill: ${sk.charAt(0).toUpperCase() + sk.slice(1)}`);
          });
        });
      }


      // Wire Stat Tracker & Hypixel API Key Controls
      document.getElementById("toggleKeyBoxBtn").addEventListener("click", () => {
        const box = document.getElementById("apiKeyBox");
        box.style.display = box.style.display === "none" ? "block" : "none";
      });
      document.getElementById("saveKeyBtn").addEventListener("click", async () => {
        const key = document.getElementById("hypixelKeyInput").value.trim();
        if (!key) { showToast("Paste a key first"); return; }
        try {
          const r = await fetch("/api/key", { method: "POST", body: key });
          if (!r.ok) throw new Error();
          document.getElementById("hypixelKeyInput").value = "";
          document.getElementById("apiKeyBox").style.display = "none";
          await checkKeyStatus();
          showToast("Hypixel API key encrypted (DPAPI) & saved!");
        } catch (_) {
          showToast("Start via Launch-SkyBlock-Widget.vbs to save keys.");
        }
      });
      document.getElementById("statSearchForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const ign = document.getElementById("ignInput").value.trim();
        if (ign) searchPlayer(ign, false);
      });
      document.getElementById("profileSelect").addEventListener("change", (e) => {
        B.statState.selectedProfileId = e.target.value;
        saveStats();
        renderStats();
        if (B.syncProfileToDailies) B.syncProfileToDailies(true);
        notifyDropMenuProfile(true);
      });

      // =========================================================================
      // Saved Profile Presets & Collapsible Drawer (v3.2)
      // =========================================================================
      function presetKeyOf(ign, profileId) {
        return `${String(ign || "").trim().toLowerCase()}::${String(profileId || "").trim()}`;
      }

      function normalizeSavedPreset(raw) {
        if (!raw || typeof raw !== "object") return null;
        const ign = String(raw.ign || "").trim();
        const profileId = String(raw.profileId || "").trim();
        if (!ign || !profileId) return null;
        const preset = {
          key: presetKeyOf(ign, profileId),
          ign,
          uuid: String(raw.uuid || ""),
          profileId,
          cuteName: String(raw.cuteName || "Profile").trim() || "Profile",
          isDemo: Boolean(raw.isDemo),
          savedAt: Number(raw.savedAt) || Date.now()
        };
        if (preset.isDemo && raw.demoSnapshot && typeof raw.demoSnapshot === "object") {
          preset.demoSnapshot = raw.demoSnapshot;
        }
        return preset;
      }

      function loadSavedProfilesFromStorage() {
        try {
          const raw = localStorage.getItem(SAVED_PROFILES_KEY);
          const parsed = raw ? JSON.parse(raw) : [];
          if (Array.isArray(parsed)) {
            const seen = new Set();
            savedProfiles = [];
            for (const item of parsed) {
              const norm = normalizeSavedPreset(item);
              if (norm && !seen.has(norm.key)) {
                seen.add(norm.key);
                savedProfiles.push(norm);
              }
            }
          } else {
            savedProfiles = [];
          }
        } catch (_) {
          savedProfiles = [];
        }
        try {
          savedDrawerOpen = localStorage.getItem(SAVED_DRAWER_OPEN_KEY) === "1";
        } catch (_) {
          savedDrawerOpen = false;
        }
      }

      function persistSavedProfiles(syncDisk = true) {
        try {
          localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(savedProfiles));
        } catch (_) {}
        if (syncDisk && window.__sbDiskState && typeof window.__sbDiskState.sync === "function") {
          window.__sbDiskState.sync();
        }
        window.dispatchEvent(new CustomEvent("sb-saved-profiles-changed", {
          detail: { profiles: savedProfiles.slice() }
        }));
      }

      function getCurrentLoadedPresetMeta() {
        const st = B.statState || {};
        const ign = String(st.username || "").trim();
        const profiles = Array.isArray(st.profiles) ? st.profiles : [];
        if (!ign || !profiles.length) return null;
        const active = profiles.find((p) => p.profileId === st.selectedProfileId) || profiles[0];
        if (!active || !active.profileId) return null;
        const meta = {
          key: presetKeyOf(ign, active.profileId),
          ign,
          uuid: String(st.uuid || ""),
          profileId: String(active.profileId),
          cuteName: String(active.profileName || "Profile"),
          isDemo: Boolean(st.isDemo),
          savedAt: Date.now()
        };
        if (meta.isDemo) {
          try {
            meta.demoSnapshot = JSON.parse(JSON.stringify({
              username: st.username,
              uuid: st.uuid,
              profiles: st.profiles,
              selectedProfileId: active.profileId,
              lastFetched: st.lastFetched || "Demo"
            }));
          } catch (_) {}
        }
        return meta;
      }

      function isCurrentPresetSaved() {
        const cur = getCurrentLoadedPresetMeta();
        return cur ? savedProfiles.some((p) => p.key === cur.key) : false;
      }

      function setSavedDrawerOpen(open) {
        savedDrawerOpen = Boolean(open);
        const drawer = document.getElementById("savedProfilesDrawer");
        const toggle = document.getElementById("savedProfilesToggle");
        if (drawer) drawer.classList.toggle("collapsed", !savedDrawerOpen);
        if (toggle) toggle.setAttribute("aria-expanded", String(savedDrawerOpen));
        try {
          localStorage.setItem(SAVED_DRAWER_OPEN_KEY, savedDrawerOpen ? "1" : "0");
        } catch (_) {}
      }

      function toggleSaveCurrentProfile() {
        const cur = getCurrentLoadedPresetMeta();
        if (!cur) {
          showToast("Load a player profile first to save it.");
          return;
        }
        const idx = savedProfiles.findIndex((p) => p.key === cur.key);
        if (idx >= 0) {
          savedProfiles.splice(idx, 1);
          if (SB && SB.playSound) SB.playSound("uncheck");
          showToast(`Removed ${cur.ign} (${cur.cuteName}) from Saved`);
        } else {
          savedProfiles.push(cur);
          if (SB && SB.playSound) SB.playSound("check");
          showToast(`Saved preset: ${cur.ign} (${cur.cuteName})`);
          setSavedDrawerOpen(true);
        }
        persistSavedProfiles(true);
        renderSavedProfilesDrawer();
      }

      async function loadSavedProfilePreset(preset) {
        if (!preset || !preset.ign) return false;
        const ignInput = document.getElementById("ignInput");
        if (ignInput) ignInput.value = preset.ign;

        // 1. Instant switch if Demo preset with embedded snapshot
        if (preset.isDemo && preset.demoSnapshot && Array.isArray(preset.demoSnapshot.profiles)) {
          B.statState = {
            ...(B.statState || {}),
            username: preset.demoSnapshot.username || preset.ign,
            uuid: preset.demoSnapshot.uuid || preset.uuid,
            profiles: preset.demoSnapshot.profiles,
            selectedProfileId: preset.profileId,
            lastFetched: preset.demoSnapshot.lastFetched || "Demo",
            isDemo: true
          };
          saveStats();
          showStatError(null);
          renderStats();
          if (B.syncProfileToDailies) B.syncProfileToDailies(true);
          notifyDropMenuProfile(true);
          showToast(`Switched to ${preset.ign} (${preset.cuteName})`);
          return true;
        }

        // 2. Instant switch if same IGN is already loaded and contains this profileId
        const curSt = B.statState || {};
        if (
          !curSt.isDemo &&
          String(curSt.username || "").trim().toLowerCase() === preset.ign.trim().toLowerCase() &&
          Array.isArray(curSt.profiles) &&
          curSt.profiles.some((p) => p.profileId === preset.profileId)
        ) {
          B.statState.selectedProfileId = preset.profileId;
          saveStats();
          renderStats();
          if (B.syncProfileToDailies) B.syncProfileToDailies(true);
          notifyDropMenuProfile(true);
          showToast(`Switched to ${preset.ign} (${preset.cuteName})`);
          return true;
        }

        // 3. Instant switch from short-lived in-memory IGN cache (smooth Drop Menu cycling)
        pruneProfileIgnCache();
        const presetIgnKey = preset.ign.trim().toLowerCase();
        const cached = profileIgnCache.get(presetIgnKey);
        if (
          cached &&
          (Date.now() - cached.cachedAt) < PROFILE_IGN_CACHE_TTL_MS &&
          Array.isArray(cached.profiles) &&
          cached.profiles.some((p) => p.profileId === preset.profileId)
        ) {
          profileIgnCache.delete(presetIgnKey);
          profileIgnCache.set(presetIgnKey, cached);
          B.statState = {
            ...(B.statState || {}),
            username: cached.username,
            uuid: cached.uuid,
            profiles: cached.profiles,
            selectedProfileId: preset.profileId,
            lastFetched: cached.lastFetched,
            isDemo: false
          };
          saveStats();
          showStatError(null);
          renderStats();
          if (B.syncProfileToDailies) B.syncProfileToDailies(false);
          notifyDropMenuProfile(true);
          showToast(`Switched to ${cached.username} (${preset.cuteName})`);
          return true;
        }

        // 4. Live lookup targeting the saved profileId
        return await searchPlayer(preset.ign, false, preset.profileId);
      }

      function renderSavedProfilesDrawer() {
        const listEl = document.getElementById("savedProfilesList");
        const countEl = document.getElementById("savedProfilesCount");
        const saveBtn = document.getElementById("saveProfileBtn");
        const cur = getCurrentLoadedPresetMeta();
        const saved = isCurrentPresetSaved();

        if (countEl) countEl.textContent = String(savedProfiles.length);

        if (saveBtn) {
          saveBtn.style.display = cur ? "inline-flex" : "none";
          saveBtn.textContent = saved ? "★ Saved" : "☆ Save";
          saveBtn.classList.toggle("is-saved", saved);
          saveBtn.title = saved
            ? "Remove this profile from Saved Presets"
            : "Save this player & profile as a quick preset";
        }

        if (!listEl) return;

        if (!savedProfiles.length) {
          listEl.innerHTML = `<div class="saved-profiles-empty">Search a player (or load Demo) and click <strong>☆ Save</strong> to bookmark presets here.</div>`;
          return;
        }

        listEl.innerHTML = savedProfiles
          .map((p) => {
            const isActive = cur && cur.key === p.key;
            const demoTag = p.isDemo ? `<span class="saved-profile-demo-tag">Demo</span>` : "";
            return `
              <div class="saved-profile-row${isActive ? " active" : ""}" data-preset-key="${escapeHtml(p.key)}">
                <div class="saved-profile-info">
                  <span class="saved-profile-ign">${escapeHtml(p.ign)}</span>
                  <span class="saved-profile-cute">${escapeHtml(p.cuteName)}</span>
                  ${demoTag}
                </div>
                <button type="button" class="saved-profile-del" data-del-preset="${escapeHtml(p.key)}" title="Remove saved preset" aria-label="Remove saved preset">✕</button>
              </div>`;
          })
          .join("");

        listEl.querySelectorAll(".saved-profile-row").forEach((row) => {
          row.addEventListener("click", (e) => {
            if (e.target.closest(".saved-profile-del")) return;
            const key = row.getAttribute("data-preset-key");
            const preset = savedProfiles.find((p) => p.key === key);
            if (preset) loadSavedProfilePreset(preset);
          });
        });

        listEl.querySelectorAll(".saved-profile-del").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const key = btn.getAttribute("data-del-preset");
            const removed = savedProfiles.find((p) => p.key === key);
            savedProfiles = savedProfiles.filter((p) => p.key !== key);
            if (SB && SB.playSound) SB.playSound("uncheck");
            if (removed) showToast(`Removed ${removed.ign} (${removed.cuteName}) from Saved`);
            persistSavedProfiles(true);
            renderSavedProfilesDrawer();
          });
        });
      }

      document.getElementById("refreshStatsBtn").addEventListener("click", () => {
        if (B.statState.username && !B.statState.isDemo) {
          searchPlayer(B.statState.username, true, B.statState.selectedProfileId || null);
        }
      });
      document.getElementById("demoProfileBtn").addEventListener("click", loadDemoProfile);
      document.getElementById("toggleStatsBtn").addEventListener("click", () => {
        B.statState.panelCollapsed = !B.statState.panelCollapsed;
        saveStats();
        renderStats();
      });

      const saveProfileBtnEl = document.getElementById("saveProfileBtn");
      if (saveProfileBtnEl) {
        saveProfileBtnEl.addEventListener("click", toggleSaveCurrentProfile);
      }
      const savedProfilesToggleEl = document.getElementById("savedProfilesToggle");
      if (savedProfilesToggleEl) {
        savedProfilesToggleEl.addEventListener("click", () => {
          setSavedDrawerOpen(!savedDrawerOpen);
        });
      }

      loadSavedProfilesFromStorage();
      setSavedDrawerOpen(savedDrawerOpen);
      renderSavedProfilesDrawer();

      B.checkKeyStatus = checkKeyStatus;
      B.renderStats = renderStats;
      B.searchPlayer = searchPlayer;
      B.loadDemoProfile = loadDemoProfile;
      B.getSavedProfiles = () => savedProfiles.slice();
      B.getActivePresetKey = () => getCurrentLoadedPresetMeta()?.key || "";
      B.loadSavedProfilePreset = loadSavedProfilePreset;
      B.renderSavedProfilesDrawer = renderSavedProfilesDrawer;
      B.setSavedProfilesFromDisk = (arr) => {
        if (!Array.isArray(arr)) return;
        const seen = new Set();
        savedProfiles = [];
        for (const item of arr) {
          const norm = normalizeSavedPreset(item);
          if (norm && !seen.has(norm.key)) {
            seen.add(norm.key);
            savedProfiles.push(norm);
          }
        }
        persistSavedProfiles(false);
        renderSavedProfilesDrawer();
      };
    })();
