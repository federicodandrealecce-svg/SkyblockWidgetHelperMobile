    (() => {
      const SB = window.SBWidget || {};
      const B = SB.bridge || (SB.bridge = {});
      const PG_STATS_KEY = "hypixel_sb_hypixel_v2_stats_v1";
      const PG_CHECKS_KEY = "hypixel_sb_prog_checks_v1";

      let pgActiveSubtab = "next";
      let pgSkillFilter = "all";
      let pgMilestoneFilter = "all";
      let pgMinionCatFilter = "all";
      let pgMinionPriceMode = "buy"; // "buy" (Insta-Buy) | "sell" (Buy Order)
      let pgMinionViewMode = "steps"; // "steps" | "grouped"
      let pgMinionIncludeT12 = true;
      let pgMinionIncludeSpecial = false;
      let pgMinionShowAll = false;
      let pgMinionBzCache = null;
      let pgMinionBzLoading = false;
      let pgColMode = "smart"; // "smart" | "unlocks" | "quick" | "easy_max"
      let pgColCatFilter = "all";
      let pgColQuery = "";
      let pgColShowAll = false;
      let pgLastColRecs = [];
      let pgPetMode = "smart"; // "smart" | "missing" | "upgrades" | "leveling"
      let pgPetCatFilter = "all";
      let pgPetQuery = "";
      let pgPetShowAll = false;
      let pgLastPetRecs = [];
      let pgSelectedProfileOverride = "";
      let pgChecks = {};

      try {
        pgChecks = JSON.parse(localStorage.getItem(PG_CHECKS_KEY) || "{}") || {};
      } catch (_) { pgChecks = {}; }

      function savePgChecks() {
        try { localStorage.setItem(PG_CHECKS_KEY, JSON.stringify(pgChecks)); } catch (_) {}
        if (window.__sbDiskState && window.__sbDiskState.sync) window.__sbDiskState.sync();
      }
      window.addEventListener("sb-state-hydrated", () => {
        try { pgChecks = JSON.parse(localStorage.getItem(PG_CHECKS_KEY) || "{}") || {}; } catch (_) {}
        renderProgressionGuide();
      });

      function pgEsc(str) { return window.SBWidget.escapeHtml(str); }

      function pgCoins(n) {
        const num = Number(n || 0);
        if (!Number.isFinite(num)) return "0";
        const abs = Math.abs(num);
        if (abs >= 1e9) return (num / 1e9).toFixed(2) + "B";
        if (abs >= 1e6) return (num / 1e6).toFixed(1) + "M";
        if (abs >= 1e3) return (num / 1e3).toFixed(1) + "K";
        return Math.round(num).toLocaleString();
      }

      let pgToastTimer = null;
      function pgToast(msg) { return window.SBWidget.showToast(msg); }

      async function pgCopy(text) {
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
          pgToast("Copied " + text);
        } catch (_) {
          pgToast("Copy failed");
        }
      }

      // -------------------------------------------------------------------
      // PROGRESSION KNOWLEDGE BASE
      // -------------------------------------------------------------------
      const STAGES = [
        {
          idx: 0, id: "early", name: "Early Game",
          sb: [0, 59], sa: [0, 19.9], mp: [0, 199], nw: [0, 1e8],
          targets: { sb: 60, sa: 20, mp: 200, nw: 1e8 },
          focus: "Unlock core islands (End, Dwarven Mines, Garden), run Redstone Minions for Accessory Bag slots, do daily Enchanting, and build your first reliable coin stream."
        },
        {
          idx: 1, id: "early-mid", name: "Early-Mid Game",
          sb: [60, 119], sa: [20, 29.9], mp: [200, 449], nw: [1e8, 5e8],
          targets: { sb: 120, sa: 30, mp: 450, nw: 5e8 },
          focus: "Clear Catacombs F5, push HOTM 6-7, upgrade Garden Farming armor, hit Slayer 6/7 milestones, and push Magical Power past 400+."
        },
        {
          idx: 2, id: "mid", name: "Mid Game",
          sb: [120, 199], sa: [30, 39.9], mp: [450, 749], nw: [5e8, 2.5e9],
          targets: { sb: 200, sa: 40, mp: 750, nw: 2.5e9 },
          focus: "Complete F7, unlock Enderman 5 (Juju Shortbow), hit Fishing 27 (Crimson Isle Lava Fishing), establish a scalable Mining/Farming/Rift money engine, and reach 650-750+ MP."
        },
        {
          idx: 3, id: "late", name: "Late Game",
          sb: [200, 299], sa: [40, 49.9], mp: [750, 1099], nw: [2.5e9, 1e10],
          targets: { sb: 300, sa: 50, mp: 1100, nw: 1e10 },
          focus: "Unlock Enderman 7 (Terminator) & Wither Blade, push Kuudra T3-T5, Glacite Tunnels (HOTM 10), Galatea/HOTF foraging progression, and push past 1,000+ MP."
        },
        {
          idx: 4, id: "end", name: "End Game",
          sb: [300, 999], sa: [50, 60], mp: [1100, 2000], nw: [1e10, 1e13],
          targets: { sb: 400, sa: 55, mp: 1400, nw: 2.5e10 },
          focus: "Master Mode (M5-M7), Blaze & Vampire Slayers, Skill 50/60 completion, full Mythic/Recomb accessory bag (1,300+ MP), Museum & Bestiary SkyBlock XP maxing."
        }
      ];

      const SKILL_GUIDE = [
        {
          key: "enchanting", name: "Enchanting", max: 60, core: true,
          milestones: [15, 36, 50, 60],
          commands: ["/et"],
          why: "Level 36 unlocks top-tier & ultimate enchants (Soul Eater, Legion, T6 books) and gives huge Ability Damage + free Skill Average.",
          method: (lvl, ironman) => {
            if (lvl < 15) return "Enchant books/gear to lvl 10, craft an Experimentation Table (/et), and do Superpairs daily with a Guardian Pet.";
            if (lvl < 36) return "Run Experimentation Table (/et) daily with a Guardian Pet + Meticulous/Chronomatron resets. Do not skip—fastest free XP in the game.";
            if (lvl < 60) return "Keep running daily /et with a Mythic Guardian Pet (1-2 bit refreshes if affordable) for free Skill 60 and T7 book drops.";
            return "Maxed at 60! Keep running /et only if chasing profitable T7 enchants (Normal) or rare books (Ironman).";
          }
        },
        {
          key: "combat", name: "Combat", max: 60, core: true,
          milestones: [12, 18, 24, 40, 60],
          commands: ["/warp end", "/warp isle", "/be"],
          why: "Unlocks The End (12), Dragon Armor/Dungeons (18), Crimson Isle (24), and adds multiplicative combat damage & Crit Chance.",
          method: (lvl, ironman) => {
            if (lvl < 12) return "Farm Crypt Ghouls or Endermen in the Deep Caverns/Spider's Den and claim Bestiary milestones (/be).";
            if (lvl < 24) return "Grind Endermen/Zealots in The End, farm early Bestiary milestones (/be), and run Revenant/Tarantula Slayers.";
            if (lvl < 45) return "Run Dungeons (F6/F7 rose/terracotta runs), T4/T5 Revenant or Enderman Slayers, and collect easy Bestiary milestones.";
            if (lvl < 60) return "Farm Crimson Isle Flares, Ghosts, Master Mode Dungeons, or T5 Rev/Blaze Slayers with a Wolf Pet + Champion enchant.";
            return "Maxed at 60! Focus on Catacombs, Slayers, and Bestiary SkyBlock XP.";
          }
        },
        {
          key: "mining", name: "Mining", max: 60, core: true,
          milestones: [12, 20, 30, 45, 60],
          commands: ["/warp mines", "/warp ch", "/hotm"],
          why: "Unlocks Dwarven Mines (12), Crystal Hollows (20), Reforge Stones (30), Defense, and one of SkyBlock's strongest coin engines.",
          method: (lvl, ironman) => {
            if (lvl < 12) return "Mine Sand/Redstone/Obsidian in Gold Mine & Deep Caverns, then talk to Rhys with 3x10 Enchanted Ores to unlock Dwarven Mines.";
            if (lvl < 30) return "Do your 4 daily Dwarven/Crystal Hollows Commissions religiously to push HOTM 7 while leveling Mining naturally.";
            if (lvl < 50) return "Hit HOTM 7, powder grind (4M+ Mithril & Gemstone Powder), upgrade to Divan's Armor/Drill, and unlock Glacite Tunnels (HOTM 7-10).";
            if (lvl < 60) return "Grind Glacite Tunnels commissions, Mineshafts, and Cole Mining Fiestas with a Silverfish/Scatha Pet.";
            return "Maxed at 60! Focus on HOTM 10, Glacite Powder, and Divan's Pendant / Jasper Gemstone slots.";
          }
        },
        {
          key: "farming", name: "Farming", max: 60, core: true,
          milestones: [15, 25, 35, 40, 60],
          commands: ["/warp garden", "/desk"],
          why: "Unlocks Melon (25), Cropie (30), Squash (35), and Fermento Armor (40) plus permanent Health and reliable semi-AFK income.",
          method: (lvl, ironman) => {
            if (lvl < 25) return "Unlock The Garden (/warp garden), clear plots, build an infinite Mushroom or Pumpkin farm, and serve Visitors for Copper & Lotus gear.";
            if (lvl < 40) return "Farm Mushrooms (fastest XP) with a Rabbit Pet until 40, upgrading Melon -> Cropie -> Squash -> Fermento Armor along the way.";
            if (lvl < 60) return "Participate in Jacob's Contests for Gold medals to raise your Farming cap (50 -> 60) at Anita, and push Crop Milestones & Composter upgrades.";
            return "Maxed at 60! Push Garden Level 15, Crop Milestones 46, and Pest Bestiary for SkyBlock XP.";
          }
        },
        {
          key: "foraging", name: "Foraging", max: 54, core: true,
          milestones: [15, 25, 35, 50, 54],
          commands: ["/warp park", "/warp galatea", "/hotf"],
          why: "Grants Strength, Foraging Fortune, and unlocks Galatea + Heart of the Forest (HOTF / Thorrus) progression & Attribute Shards.",
          method: (lvl, ironman) => {
            if (lvl < 18) return "Chop Jungle/Dark Oak in The Park with a Treecapitator/Jungle Axe and Ocelot/Monkey Pet to unlock Galatea.";
            if (lvl < 35) return "Progress Galatea quests, Heart of the Forest (/hotf) daily whispers, Agatha's Contests, and upgrade your Fig/Mangrove foraging axe & armor.";
            if (lvl < 54) return "Max HOTF perks, run Agatha's Foraging Contests for Starlyn Prizes, and farm Galatea trees during boosted events.";
            return "At/above cap! Finish remaining HOTF tiers, Forest Essence shop, and Galatea Hunting shards.";
          }
        },
        {
          key: "fishing", name: "Fishing", max: 50, core: true,
          milestones: [15, 20, 27, 36, 45, 50],
          commands: ["/warp isle", "/warp bayou"],
          why: "Fishing 27 is a massive turning point—it unlocks Crimson Isle Lava Fishing, which multiplies XP/hr and unlocks Thunder (36) & Magma Lord (45).",
          method: (lvl, ironman) => {
            if (lvl < 20) return "Place Clay/Fishing Minions (especially on Ironman), fish during Marina Festivals & Spooky events, and unlock Backwater Bayou upgrades.";
            if (lvl < 27) return "Push to 27 asap via Marina Festivals, Spooky/Winter Fishing, and Fishing Minions—everything speeds up dramatically at 27.";
            if (lvl < 36) return "Switch to Crimson Isle Lava Fishing with a Starter Lava/Magma Rod & Slug/Moogma armor until 36 (Thunder Armor).";
            if (lvl < 50) return "Lava fish in Crimson Isle parties with Thunder/Magma Lord Armor & Hellfire Rod to 45 (Lord Jawbus) and 50.";
            return "Maxed at 50! Focus on Trophy Fishing (Diamond Hunter) and Sea Creature Bestiary.";
          }
        },
        {
          key: "alchemy", name: "Alchemy", max: 50, core: true,
          milestones: [25, 35, 50],
          commands: ["/is"],
          why: "Extends God Potion duration up to 24h and gives cheap Intelligence + massive Skill Average boost.",
          method: (lvl, ironman) => {
            if (lvl < 50) {
              return ironman
                ? "Stockpile Enchanted Sugar Cane from Garden Farming and bulk-brew Speed potions during Mayor Derpy (+50% skill XP) while leveling Sheep/Parrot pets."
                : "Buy Enchanted Sugar Cane or Enchanted Fermented Spider Eyes (~30-50M total) and bulk-brew during Mayor Derpy while leveling Sheep/Jellyfish pets to recoup costs.";
            }
            return "Maxed at 50! Enjoy maximum God Potion duration and Intelligence bonus.";
          }
        },
        {
          key: "taming", name: "Taming", max: 60, core: true,
          milestones: [30, 45, 50, 60],
          commands: ["/pets"],
          why: "Increases Pet Luck and Pet XP gain. Levels passively while training Enchanting, Alchemy, Mining, and Combat.",
          method: (lvl, ironman) => {
            if (lvl < 50) return "Always keep an active matching pet equipped during /et (Guardian), Alchemy (Sheep), Farming (Rabbit), and Combat—Taming 50 comes passively.";
            if (lvl < 60) return "Donate the required unique Mythic/Legendary pets to George in the Hub to unlock cap increases from 50 up to 60.";
            return "Maxed at 60! Collect unique pets for Pet Score (+Magic Find).";
          }
        },
        {
          key: "carpentry", name: "Carpentry", max: 50, core: true,
          milestones: [20, 35, 50],
          commands: ["/craft"],
          why: "Grants permanent Health and easy Skill Average / SkyBlock XP.",
          method: (lvl, ironman) => {
            if (lvl < 50) {
              return ironman
                ? "Always manually craft condensed items (Enchanted Diamond Blocks, Flawless Gemstones, Mutant Nether Wart) instead of quick-buying, especially during Derpy."
                : "Craft Flawless Gemstones, Enchanted Diamond Blocks, or break-even Bazaar craft flips during Derpy—fast and low net cost to 50.";
            }
            return "Maxed at 50! No further Carpentry XP needed.";
          }
        },
        {
          key: "hunting", name: "Hunting", max: 25, core: false,
          milestones: [10, 20, 25],
          commands: ["/warp galatea", "/hb"],
          why: "Unlocks Attribute Shard fusions, Hunting Box milestones, and SkyBlock XP alongside Galatea content.",
          method: (lvl, ironman) => {
            if (lvl < 25) return "Hunt Galatea & SkyBlock wildlife, fuse daily Attribute Shards in /hb, and complete Hunting milestones alongside Foraging.";
            return "At/above 25! Continue fusing missing Attribute Shards for passive stat buffs.";
          }
        }
      ];

      const MP_TIERS = [
        {
          min: 0, max: 200, label: "100 – 200 MP (Foundation)",
          targetCount: "25–35 Accessories",
          stones: "Silky (Luxurious Spool) or Bloody (Beating Heart)",
          steps: "Grab all cheap Adventurer NPC talismans, Campfire Badge, Ring of Love, Melody's Hair, and run Redstone Minions to expand your Accessory Bag."
        },
        {
          min: 200, max: 450, label: "300 – 450 MP (Early-Mid Core)",
          targetCount: "45–60 Accessories",
          stones: "Itchy (Furball for Attack Speed), Bloody, or Sighted (Ender Monocle for Mage)",
          steps: "Fill missing Uncommon/Rare/Epic talismans, upgrade Personal Compactor/Deletor (5000–7000), and unlock Slayer 5–6 rings/artifacts."
        },
        {
          min: 450, max: 750, label: "600 – 750 MP (Mid-Game Power Spike)",
          targetCount: "65–82 Accessories",
          stones: "Hurtful (Magma Urchin), Fortuitous (Bow CC), or Slender (EHP + Attack Speed)",
          steps: "Upgrade Epic -> Legendary accessory lines, finish Rift Necklace/Bat/Slayer artifacts, buy Jacobus slots, and begin Recombobulating Legendary talismans (+6 MP each -> 22 MP)."
        },
        {
          min: 750, max: 1100, label: "900 – 1,100 MP (Late-Game Ready)",
          targetCount: "85–102 Accessories",
          stones: "Hurtful, Fortuitous (Terminator 100% CC), Scorching, or Bizarre (RCM)",
          steps: "Recombobulate all Legendary/Mythic accessories, add Enrichments (Magic Find / Attack Speed), unlock Abicase + Abiphone contacts, and chase Wither/Ender/Hegemony/Pandora upgrades."
        },
        {
          min: 1100, max: 2000, label: "1,200 – 1,400+ MP (End-Game Min-Max)",
          targetCount: "105+ Accessories",
          stones: "Boss-specific Power Stones (M7 / Kuudra T5 / Blaze Slayer) + Full Enrichments",
          steps: "Complete Mythic recombs, Shen's Auction / Kuudra / Dungeon / Master Skull exclusives, and max Jacobus Accessory Bag upgrades."
        }
      ];

      const ESSENTIAL_MILESTONES = [
        {
          group: "Minions & Collections",
          items: [
            { id: "ms_redstone", stage: 0, title: "Max Redstone Collection (Accessory Bag)", desc: "Highest-priority early collection. Unlocks massive free Accessory Bag slots." },
            { id: "ms_minions_20", stage: 0, title: "Unlock 20+ Minion Slots", desc: "Craft cheap Tier 1–4 minions across every collection for passive coins & XP." },
            { id: "ms_minions_25", stage: 1, title: "Unlock 25+ Minion Slots + Elizabeth Upgrades", desc: "Claim all 5 free Community Center minion slot upgrades and push unique crafts." },
            { id: "ms_minions_29", stage: 3, title: "Unlock 29–31 Minion Slots", desc: "Push Tier 11/12 minions (Slayer/Farming/Mining) for endgame passive setup & SB XP." },
            { id: "ms_bank", stage: 1, title: "Upgrade Bank Account (Gold / Deluxe / Super Deluxe)", desc: "Increases coin cap and passive interest; requires Museum value tiers." }
          ]
        },
        {
          group: "Slayers",
          items: [
            { id: "ms_slayer_666", stage: 1, title: "Revenant 6 / Tarantula 6 / Sven 6 (Auto-Slayer)", desc: "Unlocks Auto-Slayer QOL, Maddox Batphone, Mana Flux, and core talismans." },
            { id: "ms_slayer_777", stage: 2, title: "Rev 7 / Tara 7 / Sven 7 (Overflux & Artifacts)", desc: "Unlocks Reaper Mask, Survivor Cube, Hunter Ring, and Overflux Power Orb." },
            { id: "ms_eman_5", stage: 2, title: "Enderman Slayer 5 (Juju Shortbow)", desc: "Huge mid-game Dungeon/Archer power spike." },
            { id: "ms_eman_7", stage: 3, title: "Enderman Slayer 7 (Terminator)", desc: "Required for Master Mode Dungeons and high-tier Kuudra DPS." },
            { id: "ms_blaze_vamp", stage: 4, title: "Blaze Slayer 7+ & Vampire Slayer 5", desc: "Late/End-game combat stats, SOS Flare, and unique talisman upgrades." }
          ]
        },
        {
          group: "Dungeons (Catacombs)",
          items: [
            { id: "ms_cata_f5", stage: 1, title: "Catacombs Floor 5 Completion", desc: "Unlocks Shadow Assassin Armor and Livid Dagger / Shadow Fury." },
            { id: "ms_cata_f7", stage: 2, title: "Catacombs Floor 7 Completion", desc: "Unlocks Necron / Storm / Goldor Armor and Wither Blades (Hyperion/Scylla/Astraea)." },
            { id: "ms_cata_m3", stage: 3, title: "Master Mode M3 / M5 Ready (Cata 36+)", desc: "Fast Catacombs XP, Master Stars, and late-game dungeon profit." },
            { id: "ms_cata_m7", stage: 4, title: "Master Mode M7 Completion (Cata 45+)", desc: "End-game dungeon milestone, Claymore/Master Skull progression, and SB XP." }
          ]
        },
        {
          group: "Mining & Foraging Trees",
          items: [
            { id: "ms_hotm_7", stage: 1, title: "Heart of the Mountain 7 (HOTM 7)", desc: "Do 4 daily Commissions; unlocks Powder Buff and peak Crystal Hollows mining." },
            { id: "ms_powder", stage: 2, title: "4M+ Mithril & 4M+ Gemstone Powder", desc: "Mandatory before Mining becomes a top-tier coin method; pair with Divan's Armor." },
            { id: "ms_hotm_10", stage: 3, title: "HOTM 10 & Glacite Tunnels / Mineshafts", desc: "Unlocks endgame Mining Fortune, Glacite Powder, and Vanguard Corpses." },
            { id: "ms_hotf", stage: 2, title: "Galatea & Heart of the Forest (HOTF) Progression", desc: "Complete daily Galatea whispers, Agatha Contests, and Thorrus/HOTF tree perks." }
          ]
        },
        {
          group: "The Rift & Crimson Isle",
          items: [
            { id: "ms_rift_neck", stage: 1, title: "The Rift: Collect Timecharms & Upgrade Rift Necklace", desc: "One of the highest SkyBlock XP-per-hour activities and gives a best-in-slot Necklace." },
            { id: "ms_isle_rep", stage: 2, title: "Crimson Isle Daily Faction Reputation & Heavy Pearls", desc: "Do daily faction board quests and Matriarch Heavy Pearls early—they are time-gated." },
            { id: "ms_dojo", stage: 2, title: "Dojo Black Belt (or Brown Belt)", desc: "Free Legendary/Epic Belt + SkyBlock XP that costs zero coins." },
            { id: "ms_kuudra", stage: 3, title: "Kuudra Progression (Basic -> Hot -> Burning -> Fiery -> Infernal)", desc: "Unlocks Crimson/Aurora/Terror armor tiers, Attribute upgrades, and endgame profit." }
          ]
        },
        {
          group: "SkyBlock XP & Utilities",
          items: [
            { id: "ms_fairy", stage: 0, title: "Collect Fairy Souls (Backpack Slots & SB XP)", desc: "Free SkyBlock XP and Backpack slots at Tia the Fairy." },
            { id: "ms_compactor", stage: 0, title: "Personal Compactor 7000 + Personal Deletor", desc: "Massive QOL plus Legendary/Epic Magical Power." },
            { id: "ms_museum", stage: 1, title: "Museum Donations & Unlock The Hex", desc: "Donate soulbound/cheap sets for Bank Upgrades, SkyBlock XP, and The Hex." },
            { id: "ms_abiphone", stage: 2, title: "Abiphone + Abicase Contacts", desc: "Remote Maddox/Kat/Elizabeth access plus extra Magical Power per 2 contacts." },
            { id: "ms_bestiary", stage: 2, title: "Push Easy Bestiary Milestones (/be)", desc: "Huge Combat XP injections and permanent Health + SkyBlock XP." }
          ]
        }
      ];

      const RARITY_STYLE = {
        MYTHIC: { color: "#e879f9", label: "Mythic" },
        LEGENDARY: { color: "#ffaa00", label: "Legendary" },
        EPIC: { color: "#a78bfa", label: "Epic" },
        RARE: { color: "#38bdf8", label: "Rare" },
        UNCOMMON: { color: "#4ade80", label: "Uncommon" },
        COMMON: { color: "#cbd5e1", label: "Common" },
        SPECIAL: { color: "#fb7185", label: "Special" },
        VERY_SPECIAL: { color: "#fb7185", label: "Very Special" }
      };

      // -------------------------------------------------------------------
      // LOAD SNAPSHOT FROM EXISTING PROFILE STORAGE (READ-ONLY)
      // -------------------------------------------------------------------
      function readProfileSnapshot() {
        try {
          const raw = localStorage.getItem(PG_STATS_KEY);
          if (!raw) return null;
          const st = JSON.parse(raw);
          if (!st || !Array.isArray(st.profiles) || st.profiles.length === 0) return null;
          const selId = pgSelectedProfileOverride || st.selectedProfileId;
          const profile = st.profiles.find((p) => p.profileId === selId)
            || st.profiles.find((p) => p.selected)
            || st.profiles[0];
          return { state: st, profile };
        } catch (_) {
          return null;
        }
      }

      function stageIdxFor(val, bands) {
        for (let i = bands.length - 1; i >= 0; i--) {
          if (val >= bands[i]) return i;
        }
        return 0;
      }

      function analyzeProfile(profile) {
        if (!profile) {
          return {
            hasProfile: false,
            stage: STAGES[0],
            isIronman: false,
            gameModeLabel: "Normal",
            sbLevel: 0,
            skillAvg: 0,
            mp: 0,
            networth: 0,
            bottleneck: null,
            pillars: {}
          };
        }

        const sbLevel = Number(profile.sbLevel || 0);
        const skillAvg = Number(profile.skillAvg || 0);
        const acc = profile.accessories || {};
        const mp = Number(acc.magicalPower || 0);
        const networth = Number(profile.totalNetworth || 0);
        const gm = String(profile.gameMode || "normal").toLowerCase();
        const isIronman = gm === "ironman" || gm === "island";
        const gameModeLabel = gm === "ironman" ? "Ironman" : gm === "island" ? "Stranded" : gm === "bingo" ? "Bingo" : "Normal";

        const pSb = stageIdxFor(sbLevel, [0, 60, 120, 200, 300]);
        const pSa = profile.hasSkills ? stageIdxFor(skillAvg, [0, 20, 30, 40, 50]) : pSb;
        const pMp = stageIdxFor(mp, [0, 200, 450, 750, 1100]);
        const pNw = stageIdxFor(networth, [0, 1e8, 5e8, 2.5e9, 1e10]);

        const weighted = (pSb * 0.32) + (pSa * 0.25) + (pMp * 0.25) + (pNw * 0.18);
        const stageIndex = Math.max(0, Math.min(STAGES.length - 1, Math.round(weighted)));
        const stage = STAGES[stageIndex];

        // Identify the biggest lagging pillar
        const pillarList = [
          { key: "mp", name: "Magical Power", idx: pMp, current: mp + " MP", target: stage.targets.mp + " MP" },
          { key: "sa", name: "Skill Average", idx: pSa, current: skillAvg.toFixed(1), target: stage.targets.sa + ".0" },
          { key: "sb", name: "SkyBlock Level", idx: pSb, current: "Lvl " + sbLevel, target: "Lvl " + stage.targets.sb },
          { key: "nw", name: "Networth / Economy", idx: pNw, current: pgCoins(networth), target: pgCoins(stage.targets.nw) }
        ];
        pillarList.sort((a, b) => a.idx - b.idx);
        const lowestPillar = pillarList[0];
        const bottleneck = (lowestPillar.idx < stageIndex)
          ? lowestPillar
          : { key: "balanced", name: "Well-Balanced", idx: stageIndex, current: "All pillars aligned", target: "Push toward " + (STAGES[Math.min(4, stageIndex + 1)].name) };

        return {
          hasProfile: true,
          stage,
          isIronman,
          gameModeLabel,
          sbLevel,
          skillAvg,
          mp,
          networth,
          bottleneck,
          pillars: { sb: pSb, sa: pSa, mp: pMp, nw: pNw }
        };
      }

      // -------------------------------------------------------------------
      // COLLECTION PROGRESS RECOMMENDATION ENGINE (v4.9)
      // -------------------------------------------------------------------
      const PG_COL_CAT_ORDER = ["FARMING", "MINING", "COMBAT", "FORAGING", "FISHING", "RIFT", "BOSS"];
      const PG_COL_CAT_META = {
        FARMING:  { label: "Farming",  icon: "🌾", color: "#facc15" },
        MINING:   { label: "Mining",   icon: "⛏",  color: "#38bdf8" },
        COMBAT:   { label: "Combat",   icon: "⚔",  color: "#ef4444" },
        FORAGING: { label: "Foraging", icon: "🪓", color: "#22c55e" },
        FISHING:  { label: "Fishing",  icon: "🎣", color: "#60a5fa" },
        RIFT:     { label: "Rift",     icon: "🌀", color: "#c084fc" },
        BOSS:     { label: "Boss",     icon: "💀", color: "#fb923c" }
      };

      const COLLECTION_REC_DB = {
        // --- MINING ---
        REDSTONE: {
          cat: "MINING", name: "Redstone", targetTier: 16, minStage: 0, weight: 100, speed: "medium",
          impact: "Unlocks free Accessory Bag slots (critical for Magical Power) and Personal Compactor 4000–7000.",
          method: (im) => im
            ? "Keep Redstone Minions running with Super Compactors & Lava Buckets until Tier XVI — never remove them early."
            : "Run Redstone Minions with Super Compactors & Enchanted Lava Buckets until Tier XVI for all free Accessory Bag slots.",
          commands: ["/is", "/warp mines"]
        },
        COBBLESTONE: {
          cat: "MINING", name: "Cobblestone", targetTier: 10, minStage: 0, weight: 92, speed: "fast",
          impact: "Unlocks Super Compactor 3000, Haste Ring, and Auto Smelter — essential minion & QoL upgrades.",
          method: () => "Build a quick cobblestone generator with a Stonk/Mineral Armor or run 1–2 Cobblestone Minions until Tier X.",
          commands: ["/is", "/warp mines"]
        },
        GOLD_INGOT: {
          cat: "MINING", name: "Gold Ingot", targetTier: 9, minStage: 0, weight: 88, speed: "fast",
          impact: "Unlocks Bank Upgrades (higher coin cap & interest), Enchanted Clock, and later Golden Dragon scaling.",
          method: () => "Mine gold blocks in the Mines of Divan (Crystal Hollows) or Dwarven Mines Royal Mines with Mineral Armor.",
          commands: ["/warp mines", "/warp ch"]
        },
        COAL: {
          cat: "MINING", name: "Coal", targetTier: 9, minStage: 0, weight: 84, speed: "fast",
          impact: "Unlocks Enchanted Lava Bucket, Haste Potion, and Large Enchanted Mining Sack.",
          method: () => "Mine coal veins in Dwarven Mines / Crystal Hollows or run a fast Coal Minion for easy early SkyBlock XP.",
          commands: ["/warp mines", "/is"]
        },
        EMERALD: {
          cat: "MINING", name: "Emerald", targetTier: 7, minStage: 0, weight: 82, speed: "fast",
          impact: "Unlocks Personal Bank cooldown upgrades (0s cooldown at higher tiers) and Emerald Ring.",
          method: () => "Run Emerald Minions briefly or mine emeralds in the Slimehill / Crystal Hollows.",
          commands: ["/is", "/warp mines"]
        },
        OBSIDIAN: {
          cat: "MINING", name: "Obsidian", targetTier: 9, minStage: 0, weight: 83, speed: "medium",
          impact: "Unlocks extra Ender Chest pages, Treecapitator, and Gravity Talisman.",
          method: () => "Mine obsidian in the End Obsidian Sanctuary or run Obsidian Minions with Super Compactors.",
          commands: ["/warp end", "/is"]
        },
        DIAMOND: {
          cat: "MINING", name: "Diamond", targetTier: 9, minStage: 0, weight: 80, speed: "fast",
          impact: "Unlocks Diamond Spreading (free minion profit) and Refined Diamond / Perfect Armor recipes.",
          method: () => "Place Diamond Spreading on active minions or mine Diamond Reserve / Dwarven Mines Carts.",
          commands: ["/is", "/warp mines"]
        },
        IRON_INGOT: {
          cat: "MINING", name: "Iron Ingot", targetTier: 9, minStage: 1, weight: 79, speed: "fast",
          impact: "Unlocks Personal Deletor 4000–7000, Booster-friendly QoL tools, and Warden Helmet craft.",
          method: () => "Mine iron in Dwarven Mines or run 1–2 Iron Minions until Tier IX.",
          commands: ["/warp mines", "/is"]
        },
        "INK_SACK:4": {
          cat: "MINING", name: "Lapis Lazuli", targetTier: 9, minStage: 0, weight: 78, speed: "fast",
          impact: "Unlocks Grand & Titanic Experience Bottles and Experience Artifact (+25% XP orbs).",
          method: () => "Mine lapis in the Lapis Quarry / Dwarven Mines or run a Lapis Minion briefly.",
          commands: ["/warp mines", "/is"]
        },
        MITHRIL_ORE: {
          cat: "MINING", name: "Mithril", targetTier: 9, minStage: 1, weight: 86, speed: "medium",
          impact: "Unlocks Titanium Drills, Beacon I–V (island stat buffs), and Travel Scroll to Dwarven Forge.",
          method: () => "Complete daily Dwarven Mines Commissions — Mithril collection fills naturally while leveling HOTM.",
          commands: ["/warp mines", "/warp forge"]
        },
        GEMSTONE_COLLECTION: {
          cat: "MINING", name: "Gemstone", targetTier: 10, minStage: 1, weight: 87, speed: "medium",
          impact: "Unlocks Gemstone Slots, Gemstone Gauntlet, Artifact of Power, and Gemstone Sack.",
          method: () => "Do Crystal Hollows commissions and Powder Mine / Gemstone Mine to hit Tier X+ quickly.",
          commands: ["/warp ch", "/warp cn"]
        },
        HARD_STONE: {
          cat: "MINING", name: "Hard Stone", targetTier: 7, minStage: 1, weight: 81, speed: "fast",
          impact: "Unlocks Flamebreaker/Yog Armor, Silex craft, and Large Mining Sack upgrades.",
          method: () => "Turn on Mole perk in HOTM and powder-mine Hard Stone in the Crystal Hollows.",
          commands: ["/warp ch"]
        },
        QUARTZ: {
          cat: "MINING", name: "Nether Quartz", targetTier: 8, minStage: 1, weight: 76, speed: "medium",
          impact: "Unlocks Day/Night Crystal talismans, Solar Panel, and Juju Shortbow craft.",
          method: () => "Mine Quartz in the Crimson Isle or run a Quartz Minion for passive progress.",
          commands: ["/warp isle", "/is"]
        },
        ICE: {
          cat: "MINING", name: "Ice", targetTier: 10, minStage: 1, weight: 75, speed: "fast",
          impact: "Unlocks Frozen Scythe, Auger Rod, Glacial Scythe, and Frozen Blaze recipes.",
          method: () => "Mine ice during Jerry's Workshop (every SkyBlock Winter) with Frost Walker / Silk Touch or run Ice Minions.",
          commands: ["/warp jerry", "/is"]
        },
        GLOWSTONE_DUST: {
          cat: "MINING", name: "Glowstone", targetTier: 9, minStage: 1, weight: 74, speed: "medium",
          impact: "Unlocks Enchanted Glowstone Dust (potion/minion upgrades) and Lava Talisman upgrades.",
          method: () => "Mine glowstone veins in the Crimson Isle or run a Glowstone Minion.",
          commands: ["/warp isle", "/is"]
        },
        // --- COMBAT ---
        ENDER_PEARL: {
          cat: "COMBAT", name: "Ender Pearl", targetTier: 9, minStage: 0, weight: 90, speed: "fast",
          impact: "Unlocks Aspect of the End (AOTE), Aspect of the Void (AOTV), and Enderman Pet / Soulflow.",
          method: () => "Farm Endermen/Zealots in The End or run an Enderman Minion until Tier IX.",
          commands: ["/warp end", "/is"]
        },
        STRING: {
          cat: "COMBAT", name: "String", targetTier: 9, minStage: 0, weight: 82, speed: "fast",
          impact: "Unlocks Giant Quiver (extra arrow storage for dungeon/slayer bows) and Grappling Hook.",
          method: () => "Run Spider/Tarantula Minions or kill spiders in the Spider's Den during Tara Slayer.",
          commands: ["/warp spider", "/is"]
        },
        SLIME_BALL: {
          cat: "COMBAT", name: "Slimeball", targetTier: 9, minStage: 1, weight: 80, speed: "fast",
          impact: "Unlocks Slime Bow, Slime Hat, and Corrupt Soil (top passive minion money upgrade).",
          method: () => "Run Slime Minions on your island — they simultaneously generate coins and max Slimeball collection.",
          commands: ["/is"]
        },
        ROTTEN_FLESH: {
          cat: "COMBAT", name: "Rotten Flesh", targetTier: 9, minStage: 0, weight: 77, speed: "fast",
          impact: "Unlocks Zombie's Heart / Revenant gear and Large Combat Sack.",
          method: () => "Grind Revenant Horror Slayer in the Hub Crypts or run a Revenant/Zombie Minion.",
          commands: ["/warp crypt", "/is"]
        },
        BONE: {
          cat: "COMBAT", name: "Bone", targetTier: 9, minStage: 0, weight: 76, speed: "fast",
          impact: "Unlocks Skeleton Pet, Runaan's/Hurricane Bow, and Enchanted Bone Meal.",
          method: () => "Farm skeletons in the Spider's Den / Dungeons or run a Skeleton Minion.",
          commands: ["/warp spider", "/is"]
        },
        SPIDER_EYE: {
          cat: "COMBAT", name: "Spider Eye", targetTier: 9, minStage: 1, weight: 74, speed: "fast",
          impact: "Unlocks Large Slayer Sack and Tarantula Slayer craft recipes.",
          method: () => "Farm Spider Slayer in Spider's Den or run Tarantula Minions.",
          commands: ["/warp spider", "/is"]
        },
        BLAZE_ROD: {
          cat: "COMBAT", name: "Blaze Rod", targetTier: 9, minStage: 2, weight: 76, speed: "medium",
          impact: "Unlocks Frozen Blaze Armor, Blaze Pet, and Blaze Slayer fuel/utility recipes.",
          method: () => "Farm Blazes in the Crimson Isle Smoldering Tomb or run Blaze Minions.",
          commands: ["/warp isle", "/is"]
        },
        // --- FARMING ---
        WHEAT: {
          cat: "FARMING", name: "Wheat", targetTier: 9, minStage: 0, weight: 80, speed: "fast",
          impact: "Unlocks Agronomy Sacks (huge farming QoL), Harvesting V, and Farm Suit/Armor.",
          method: () => "Farm Wheat in The Garden (default starter plot) during Jacob's Contests.",
          commands: ["/warp garden"]
        },
        PUMPKIN: {
          cat: "FARMING", name: "Pumpkin", targetTier: 11, minStage: 0, weight: 82, speed: "fast",
          impact: "Unlocks Farmer Boots & Rancher's Boots (customizable speed cap for Garden & dungeons).",
          method: () => "Farm a Pumpkin plot in The Garden — very fast collection growth with a Pumpkin Dicer.",
          commands: ["/warp garden"]
        },
        "INK_SACK:3": {
          cat: "FARMING", name: "Cocoa Beans", targetTier: 8, minStage: 0, weight: 84, speed: "fast",
          impact: "Unlocks Replenish I enchant (auto-replants crops in Garden) and Travel Scroll to Mushroom Island.",
          method: () => "Farm Cocoa Beans in The Garden with a Coco Chopper or run 1–2 Cocoa Minions.",
          commands: ["/warp garden", "/is"]
        },
        LEATHER: {
          cat: "FARMING", name: "Leather", targetTier: 10, minStage: 0, weight: 83, speed: "fast",
          impact: "Unlocks Small/Medium/Large/Greater Backpacks for expanded storage.",
          method: () => "Farm Cows in the Farming Islands Barn or run Cow Minions with Super Compactors.",
          commands: ["/warp barn", "/is"]
        },
        POTATO_ITEM: {
          cat: "FARMING", name: "Potato", targetTier: 8, minStage: 0, weight: 79, speed: "fast",
          impact: "Unlocks Hot Potato Books (core weapon/armor stat boost) and Vaccine Talisman.",
          method: () => "Farm a Potato plot in The Garden — hits Tier VIII in minutes with basic Farming Fortune.",
          commands: ["/warp garden"]
        },
        SUGAR_CANE: {
          cat: "FARMING", name: "Sugar Cane", targetTier: 9, minStage: 0, weight: 78, speed: "fast",
          impact: "Unlocks Speed Ring/Artifact, Enchanted Sugar Cane (Alchemy 50), and Farming XP Boost.",
          method: () => "Farm Sugar Cane in The Garden — great early Farming XP + Alchemy prep.",
          commands: ["/warp garden"]
        },
        MUSHROOM_COLLECTION: {
          cat: "FARMING", name: "Mushroom", targetTier: 9, minStage: 0, weight: 77, speed: "fast",
          impact: "Unlocks Night Vision Charm, Magical Mushroom Soup, and Bat Person Talisman.",
          method: () => "Farm Mushrooms in The Garden (best early Farming XP crop) to max quickly.",
          commands: ["/warp garden"]
        },
        NETHER_STALK: {
          cat: "FARMING", name: "Nether Wart", targetTier: 9, minStage: 1, weight: 76, speed: "fast",
          impact: "Unlocks Potion Affinity Artifact and Nether Wart Pouch.",
          method: () => "Farm Nether Wart in The Garden with a Newton Nether Warts Hoe.",
          commands: ["/warp garden"]
        },
        // --- FORAGING ---
        LOG: {
          cat: "FORAGING", name: "Oak Wood", targetTier: 9, minStage: 0, weight: 83, speed: "fast",
          impact: "Unlocks Small/Medium/Large Minion Storage chests and Wood Affinity Talisman.",
          method: () => "Chop Oak in the Hub Forest with a Jungle Axe / Treecapitator — reaches Tier IX very fast.",
          commands: ["/warp hub", "/warp park"]
        },
        "LOG:2": {
          cat: "FORAGING", name: "Birch Wood", targetTier: 9, minStage: 0, weight: 78, speed: "fast",
          impact: "Unlocks Large Foraging Sack and Sculptor's Axe.",
          method: () => "Chop Birch in The Park with a Treecapitator + Ocelot/Monkey pet.",
          commands: ["/warp park"]
        },
        "LOG_2:1": {
          cat: "FORAGING", name: "Dark Oak Wood", targetTier: 9, minStage: 0, weight: 77, speed: "fast",
          impact: "Unlocks Growth V book, Armor of Growth, and Park campfire prep.",
          method: () => "Chop Dark Oak at the top of The Park with a Treecapitator.",
          commands: ["/warp park"]
        },
        "LOG:1": {
          cat: "FORAGING", name: "Spruce Wood", targetTier: 9, minStage: 1, weight: 75, speed: "fast",
          impact: "Unlocks Wolf Pet (+Combat XP) and Savanna Bow.",
          method: () => "Chop Spruce in The Park or run a Spruce Minion briefly.",
          commands: ["/warp park", "/is"]
        },
        "LOG:3": {
          cat: "FORAGING", name: "Jungle Wood", targetTier: 9, minStage: 0, weight: 75, speed: "fast",
          impact: "Unlocks Jungle Axe and Ocelot Pet (Foraging Wisdom boost).",
          method: () => "Chop Jungle logs in The Park for quick early tiers.",
          commands: ["/warp park"]
        },
        // --- FISHING ---
        "RAW_FISH:2": {
          cat: "FISHING", name: "Clownfish", targetTier: 5, minStage: 0, weight: 88, speed: "fast",
          impact: "Unlocks Sack of Sacks slots — lets you carry far more sacks without losing inventory space!",
          method: () => "Run Fishing Minions or fish during Marina/Spooky events — only 2,500 Clownfish maxes all 5 tiers!",
          commands: ["/is", "/warp hub"]
        },
        "RAW_FISH:3": {
          cat: "FISHING", name: "Pufferfish", targetTier: 9, minStage: 0, weight: 81, speed: "fast",
          impact: "Unlocks Large Fishing Sack and Spiked Bait recipes.",
          method: () => "Collect passively from Fishing Minions or Barn/Hub fishing — only 10,000 total to max.",
          commands: ["/is", "/warp hub"]
        },
        RAW_FISH: {
          cat: "FISHING", name: "Raw Fish", targetTier: 10, minStage: 1, weight: 79, speed: "medium",
          impact: "Unlocks Fishing Minion upgrades, Enchanted Cooked Fish, and Angler/Sack recipes.",
          method: () => "Place Clay/Fishing Minions or fish during Fishing Festival / Spooky events.",
          commands: ["/is", "/warp hub"]
        },
        WATER_LILY: {
          cat: "FISHING", name: "Lily Pad", targetTier: 9, minStage: 1, weight: 82, speed: "medium",
          impact: "Unlocks Rod of Champions, Rod of Legends, Rod of the Sea, and Healing Ring.",
          method: () => "Kill Sea Creatures during Marina / Water Fishing events to build Lily Pad collection steadily.",
          commands: ["/warp hub", "/warp bayou"]
        },
        INK_SACK: {
          cat: "FISHING", name: "Ink Sac", targetTier: 8, minStage: 1, weight: 77, speed: "fast",
          impact: "Unlocks Bait Ring (saves 5% fishing bait) and Ink Wand — only 4,000 to max.",
          method: () => "Fish in The Park rain pond (Squids & Night Squids) with Squid Hat for fast Ink Sacs.",
          commands: ["/warp park"]
        },
        MAGMA_FISH: {
          cat: "FISHING", name: "Magmafish", targetTier: 10, minStage: 2, weight: 85, speed: "medium",
          impact: "Unlocks Lava Fishing Rods (Inferno/Hellfire), Magma Lord Armor, and Trophy Fishing upgrades.",
          method: () => "Lava-fish in the Crimson Isle Volcano / Plhlegblast Pool and fillet Trophy Fish at Odger.",
          commands: ["/warp isle"]
        },
        // --- RIFT ---
        AGARICUS_CAP: {
          cat: "RIFT", name: "Agaricus Cap", targetTier: 6, minStage: 1, weight: 78, speed: "fast",
          impact: "Unlocks Rift Necklace upgrades, Agaricus Cap Soup, and easy Rift SkyBlock XP.",
          method: () => "Harvest Agaricus Caps in the Dreadfarm / West Village during Rift runs.",
          commands: ["/warp wizard"]
        },
        HEMOVIBE: {
          cat: "RIFT", name: "Hemovibe", targetTier: 6, minStage: 2, weight: 82, speed: "medium",
          impact: "Unlocks Vampire Slayer weapons, Healing Melon, and Rift Timecharm progression.",
          method: () => "Slay Bloodfiend Vampires in Stillgore Chateau to progress Vampire Slayer & Hemovibe together.",
          commands: ["/warp wizard"]
        },
        TIMITE: {
          cat: "RIFT", name: "Timite", targetTier: 6, minStage: 2, weight: 79, speed: "fast",
          impact: "Unlocks Highlite / Rift Prism prep and strong Motes-per-hour farming.",
          method: () => "Mine Timite/Youngite/Obsolite in the Rift Mountaintop / Living Cave.",
          commands: ["/warp wizard"]
        },
        // --- BOSS ---
        BOSS_LIVID: {
          cat: "BOSS", name: "Livid", targetTier: 5, minStage: 1, weight: 80, speed: "medium",
          impact: "Unlocks Golden Livid Head (100 runs), Shadow Fury/Livid Dagger guaranteed rewards, and Recombobulator.",
          method: () => "Run Floor 5 / M5 S+ parties — hits Golden Livid Head at 100 completions.",
          commands: ["/warp dh"]
        },
        BOSS_SADAN: {
          cat: "BOSS", name: "Sadan", targetTier: 5, minStage: 2, weight: 81, speed: "medium",
          impact: "Unlocks Golden Sadan Head (100 runs) and guaranteed Giant's Sword / Necromancer drops.",
          method: () => "Run Floor 6 / M6 S+ parties for strong Catacombs XP and Boss Collection rewards.",
          commands: ["/warp dh"]
        },
        BOSS_NECRON: {
          cat: "BOSS", name: "Necron", targetTier: 5, minStage: 2, weight: 83, speed: "long",
          impact: "Unlocks Golden Necron Head (100 runs) and guaranteed Wither Armor milestones.",
          method: () => "Run Floor 7 / M7 S+ parties once Catacombs 28+ with proper clearing & terminal gear.",
          commands: ["/warp dh"]
        }
      };

      function pgColRoman(n) {
        const num = Math.max(0, Math.floor(Number(n) || 0));
        if (num <= 0) return "0";
        const vals = [[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];
        let rem = num, out = "";
        for (const [v, sym] of vals) {
          while (rem >= v) { out += sym; rem -= v; }
        }
        return out;
      }

      function pgColAmt(n) {
        const v = Number(n || 0);
        if (!Number.isFinite(v) || v <= 0) return "0";
        if (v >= 1e9) return (v / 1e9).toFixed(2).replace(/\.00$/, "") + "B";
        if (v >= 1e6) return (v / 1e6).toFixed(2).replace(/\.00$/, "") + "M";
        if (v >= 1e4) return (v / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
        return Math.round(v).toLocaleString();
      }

      function computeCollectionRecommendations(profile, analysis) {
        const cl = profile?.collections || null;
        const ironman = !!analysis?.isIronman;
        const stageIdx = Number(analysis?.stage?.idx || 0);
        const catsObj = (cl && cl.categories && typeof cl.categories === "object") ? cl.categories : null;
        const hasDetailed = !!(catsObj && Object.keys(catsObj).some((k) => k !== "BOSS" && Array.isArray(catsObj[k]) && catsObj[k].length > 0));

        const recs = [];
        const catSummary = {};
        let totalStd = 0, maxedStd = 0, unlockedStd = 0, tiersDone = 0, tiersTotal = 0;

        if (hasDetailed) {
          const allCatKeys = [
            ...PG_COL_CAT_ORDER.filter((k) => Array.isArray(catsObj[k]) && catsObj[k].length > 0),
            ...Object.keys(catsObj).filter((k) => !PG_COL_CAT_ORDER.includes(k) && Array.isArray(catsObj[k]) && catsObj[k].length > 0)
          ];

          for (const ck of allCatKeys) {
            const list = catsObj[ck] || [];
            let cMax = 0, cUnl = 0, cTiersDone = 0, cTiersTotal = 0;
            for (const it of list) {
              const t = Number(it.tier || 0);
              const maxT = Number(it.maxTier || 0);
              const isMax = Boolean(it.maxed || (maxT > 0 && t >= maxT));
              const isUnl = Boolean(it.unlocked || Number(it.amount || 0) > 0);
              if (isMax) cMax++;
              if (isUnl) cUnl++;
              cTiersDone += t;
              cTiersTotal += maxT;
              if (ck !== "BOSS") {
                totalStd++;
                if (isMax) maxedStd++;
                if (isUnl) unlockedStd++;
                tiersDone += t;
                tiersTotal += maxT;
              }
              if (isMax || maxT <= 0) continue;

              const amt = Math.max(0, Number(it.amount || 0));
              const prevReq = Math.max(0, Number(it.prevReq || 0));
              const nextReq = Math.max(1, Number(it.nextReq || 1));
              const maxReq = Math.max(nextReq, Number(it.maxReq || nextReq));
              const remNext = Math.max(0, nextReq - amt);
              const remMax = Math.max(0, maxReq - amt);
              const spanNext = Math.max(1, nextReq - prevReq);
              const pctNext = Math.min(99, Math.max(0, Math.round(((amt - prevReq) / spanNext) * 100)));
              const pctMax = Math.min(99, Math.max(0, Math.round((amt / maxReq) * 100)));
              const tiersLeft = Math.max(1, maxT - t);
              const sbXpLeft = ck === "BOSS" ? 0 : tiersLeft * 4;
              const db = COLLECTION_REC_DB[it.id] || null;
              const targetTier = db ? Math.min(maxT, db.targetTier) : maxT;
              const belowTarget = db ? (t < targetTier) : false;

              // Composite Smart Priority Score
              let score = 20;
              let reasonTag = "Completion";

              if (db && belowTarget) {
                const stageBoost = stageIdx >= db.minStage ? 18 : 6;
                const deficitFrac = (targetTier - t) / Math.max(1, targetTier);
                score += db.weight + stageBoost + Math.round(deficitFrac * 22);
                reasonTag = db.weight >= 86 ? "Key Unlock" : "Stage Milestone";
              } else if (db) {
                score += Math.round(db.weight * 0.35);
                reasonTag = "Max Bonus";
              }

              // Near Next Tier bonus
              if (pctNext >= 75 || (amt > 0 && remNext <= 1500)) {
                score += 28;
                if (reasonTag === "Completion" || reasonTag === "Max Bonus") reasonTag = "Near Next Tier";
              } else if (pctNext >= 50 || (amt > 0 && remNext <= 5000)) {
                score += 14;
                if (reasonTag === "Completion") reasonTag = "Quick Tier";
              }

              // Fast-max SkyBlock XP bonus
              if (ck !== "BOSS") {
                if (remMax <= 10000) {
                  score += 26;
                  if (reasonTag === "Completion") reasonTag = "Fast SB XP";
                } else if (remMax <= 50000) {
                  score += 15;
                  if (reasonTag === "Completion") reasonTag = "Easy Max";
                }
                if (t === 0 && nextReq <= 100) {
                  score += 12;
                  if (reasonTag === "Completion") reasonTag = "Easy Starter XP";
                }
              } else {
                // Keep Boss Collections slightly below critical island collections unless close to tier
                score -= 10;
              }

              // Special boost for Redstone early/mid
              if (it.id === "REDSTONE" && t < maxT) {
                score += (t < 10 ? 45 : 24);
                reasonTag = "Key Unlock";
              }

              // Priority bucket
              let prio = "optimize";
              if (it.id === "REDSTONE" && t < 12) prio = "critical";
              else if (score >= 120) prio = "critical";
              else if (score >= 92) prio = "high";
              else if (score >= 58) prio = "medium";

              const nextUnlockList = Array.isArray(it.nextUnlocks) && it.nextUnlocks.length ? it.nextUnlocks : [];
              const nextUnlockText = nextUnlockList.length ? `Next Tier ${pgColRoman(it.nextTier || t + 1)} unlocks: ${nextUnlockList.join(", ")}.` : "";
              const whyParts = [];
              if (db && db.impact) whyParts.push(db.impact);
              if (nextUnlockText) whyParts.push(nextUnlockText);
              if (sbXpLeft > 0) whyParts.push(`+${sbXpLeft} SkyBlock XP remaining (${tiersLeft} tier${tiersLeft === 1 ? "" : "s"} left to max).`);
              if (!whyParts.length) {
                whyParts.push(`Currently Tier ${pgColRoman(t)} / ${pgColRoman(maxT)} (${pctNext}% to next tier).`);
              }

              const defaultCommandsByCat = {
                FARMING: ["/warp garden", "/is"],
                MINING: ["/warp mines", "/is"],
                COMBAT: ["/warp hub", "/is"],
                FORAGING: ["/warp park", "/is"],
                FISHING: ["/warp hub", "/is"],
                RIFT: ["/warp wizard"],
                BOSS: ["/warp dh"]
              };
              const defaultMethodByCat = {
                FARMING: () => `Farm ${it.name} in The Garden (or run a ${it.name} Minion) — ${pgColAmt(remNext)} more reaches Tier ${pgColRoman(it.nextTier || t + 1)}.`,
                MINING: () => `Mine ${it.name} in Dwarven Mines / Crystal Hollows or place a minion with Super Compactor (${pgColAmt(remNext)} to next tier).`,
                COMBAT: () => `Grind ${it.name} mobs or run a dedicated Combat Minion with Super Compactor (${pgColAmt(remNext)} to Tier ${pgColRoman(it.nextTier || t + 1)}).`,
                FORAGING: () => `Chop ${it.name} in The Park / Galatea with Treecapitator (${pgColAmt(remNext)} to Tier ${pgColRoman(it.nextTier || t + 1)}).`,
                FISHING: () => `Fish during Marina/Fishing events or run Fishing/Clay Minions (${pgColAmt(remNext)} to Tier ${pgColRoman(it.nextTier || t + 1)}).`,
                RIFT: () => `Collect ${it.name} during Rift runs (${pgColAmt(remNext)} to Tier ${pgColRoman(it.nextTier || t + 1)}).`,
                BOSS: () => `Complete ${pgColAmt(remNext)} more ${it.name} Catacombs/Master runs to claim Tier ${pgColRoman(it.nextTier || t + 1)}.`
              };

              const actionText = db && typeof db.method === "function"
                ? db.method(ironman)
                : (defaultMethodByCat[ck] ? defaultMethodByCat[ck]() : `Collect ${pgColAmt(remNext)} more ${it.name} to reach Tier ${pgColRoman(it.nextTier || t + 1)}.`);

              recs.push({
                id: it.id,
                name: it.name,
                cat: ck,
                catLabel: PG_COL_CAT_META[ck]?.label || ck,
                tier: t,
                maxTier: maxT,
                targetTier,
                nextTier: Number(it.nextTier || (t + 1)),
                amount: amt,
                nextReq,
                maxReq,
                remNext,
                remMax,
                pctNext,
                pctMax,
                tiersLeft,
                sbXpLeft,
                isKeyUnlock: !!(db && belowTarget),
                score,
                prio,
                reasonTag,
                why: whyParts.join(" "),
                action: actionText,
                commands: db?.commands || defaultCommandsByCat[ck] || ["/is"]
              });
            }
            catSummary[ck] = {
              key: ck,
              label: PG_COL_CAT_META[ck]?.label || ck,
              icon: PG_COL_CAT_META[ck]?.icon || "📦",
              color: PG_COL_CAT_META[ck]?.color || "var(--sb-aqua)",
              maxed: cMax,
              unlocked: cUnl,
              total: list.length,
              pctMaxed: list.length > 0 ? Math.round((cMax / list.length) * 100) : 0,
              sbXpLeft: ck === "BOSS" ? 0 : Math.max(0, (cTiersTotal - cTiersDone) * 4)
            };
          }
        } else {
          // Universal fallback roadmap when no profile is loaded or profile is cached pre-v4.9
          const keyStatus = cl?.keyStatus || {};
          for (const [cid, db] of Object.entries(COLLECTION_REC_DB)) {
            if (db.cat === "BOSS") continue;
            const ks = keyStatus[cid];
            const t = ks ? Number(ks.tier || 0) : 0;
            const maxT = ks ? Number(ks.max || db.targetTier) : db.targetTier;
            if (ks && t >= maxT) continue;
            const score = db.weight + (stageIdx >= db.minStage ? 16 : 4);
            const prio = cid === "REDSTONE" ? "critical" : (score >= 100 ? "high" : (score >= 86 ? "medium" : "optimize"));
            recs.push({
              id: cid,
              name: db.name,
              cat: db.cat,
              catLabel: PG_COL_CAT_META[db.cat]?.label || db.cat,
              tier: t,
              maxTier: maxT,
              targetTier: db.targetTier,
              nextTier: Math.min(maxT, t + 1),
              amount: ks ? Number(ks.amount || 0) : 0,
              nextReq: 0,
              maxReq: 0,
              remNext: 0,
              remMax: 0,
              pctNext: maxT > 0 ? Math.round((t / maxT) * 100) : 0,
              pctMax: maxT > 0 ? Math.round((t / maxT) * 100) : 0,
              tiersLeft: Math.max(1, maxT - t),
              sbXpLeft: Math.max(1, maxT - t) * 4,
              isKeyUnlock: true,
              score,
              prio,
              reasonTag: db.weight >= 86 ? "Key Unlock" : "Stage Milestone",
              why: db.impact,
              action: db.method(ironman),
              commands: db.commands || ["/is"]
            });
          }
          totalStd = cl?.total || 0;
          maxedStd = cl?.maxed || 0;
          unlockedStd = cl?.unlocked || 0;
        }

        // Default smart ranking
        recs.sort((a, b) => (b.score - a.score) || (b.pctNext - a.pctNext) || (a.remNext - b.remNext) || a.name.localeCompare(b.name));

        return {
          hasProfile: !!profile,
          apiAvailable: !!cl?.available,
          hasDetailed,
          total: totalStd || cl?.total || 0,
          maxed: maxedStd || cl?.maxed || 0,
          unlocked: unlockedStd || cl?.unlocked || 0,
          tiersDone,
          tiersTotal,
          sbXpLeft: Math.max(0, (tiersTotal - tiersDone) * 4),
          catSummary,
          recs
        };
      }

      // =========================================================================
      // PET SCORE PROGRESSION ADVISOR (v4.10)
      // =========================================================================
      const PG_PET_RARITY_PTS = { COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5, MYTHIC: 6 };
      const PG_PET_RARITY_LABEL = { COMMON: "Common", UNCOMMON: "Uncommon", RARE: "Rare", EPIC: "Epic", LEGENDARY: "Legendary", MYTHIC: "Mythic" };
      const PG_PET_SCORE_THRESHOLDS = [
        { score: 10, mf: 1 }, { score: 25, mf: 2 }, { score: 50, mf: 3 }, { score: 75, mf: 4 },
        { score: 100, mf: 5 }, { score: 130, mf: 6 }, { score: 175, mf: 7 }, { score: 225, mf: 8 },
        { score: 275, mf: 9 }, { score: 325, mf: 10 }, { score: 375, mf: 11 }, { score: 450, mf: 12 },
        { score: 500, mf: 13 }
      ];
      const PG_PET_CAT_ORDER = ["FARMING", "MINING", "COMBAT", "FORAGING", "FISHING", "ALCHEMY", "ENCHANTING", "EVENT"];
      const PG_PET_CAT_META = {
        FARMING:    { label: "Farming",    icon: "🌾", color: "#facc15" },
        MINING:     { label: "Mining",     icon: "⛏",  color: "#38bdf8" },
        COMBAT:     { label: "Combat",     icon: "⚔",  color: "#ef4444" },
        FORAGING:   { label: "Foraging",   icon: "🪓", color: "#22c55e" },
        FISHING:    { label: "Fishing",    icon: "🎣", color: "#60a5fa" },
        ALCHEMY:    { label: "Alchemy",    icon: "⚗",  color: "#c084fc" },
        ENCHANTING: { label: "Enchanting", icon: "✨", color: "#38bdf8" },
        EVENT:      { label: "Special",    icon: "🌟", color: "#fb923c" }
      };

      // Curated standard-profile SkyBlock Pet Catalog for Pet Score progression
      // estCost = approximate coin cost to obtain/craft at maxTier (0 = free milestone/quest)
      const PG_PET_CATALOG = [
        // --- FREE / MILESTONE PETS ---
        { id: "GRANDMA_WOLF", name: "Grandma Wolf", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 0, free: true, how: "Claim free from Grandma Wolf in Spider's Den and upgrade rarity by leveling Bestiary milestones.", commands: ["/warp spider", "/bestiary"] },
        { id: "ROCK", name: "Rock", cat: "MINING", maxTier: "LEGENDARY", estCost: 0, free: true, how: "Free Mining milestone pet — mine ores/stone (250k ores mined reaches Legendary for +5 Pet Score).", commands: ["/warp mines", "/pets"] },
        { id: "DOLPHIN", name: "Dolphin", cat: "FISHING", maxTier: "LEGENDARY", estCost: 0, free: true, how: "Free Fishing milestone pet — kill Sea Creatures (10,000 kills reaches Legendary; early tiers unlock fast).", commands: ["/warp bayou", "/pets"] },
        { id: "MONTEZUMA", name: "Montezuma", cat: "EVENT", maxTier: "EPIC", estCost: 0, free: true, how: "Free Rift pet — find all 9 Montezuma Soul Pieces across the Rift Dimension (auto-upgrades to Epic).", commands: ["/warp wizard", "/pets"] },

        // --- FARMING ---
        { id: "BEE", name: "Bee", cat: "FARMING", maxTier: "LEGENDARY", estCost: 750000, how: "Buy from Bea in the Hub (Common 5k → Legendary ~650k + Enchanted Gold/Coal Blocks) or AH.", commands: ["/warp hub", "/ah"] },
        { id: "CHICKEN", name: "Chicken", cat: "FARMING", maxTier: "LEGENDARY", estCost: 900000, how: "Craft from Raw Chicken Collection VI (Super Enchanted Egg) or buy Legendary cheap on AH.", commands: ["/ah", "/pets"] },
        { id: "PIG", name: "Pig", cat: "FARMING", maxTier: "LEGENDARY", estCost: 900000, how: "Craft from Porkchop Collection II (Super Enchanted Egg) or buy Legendary on AH.", commands: ["/ah", "/pets"] },
        { id: "RABBIT", name: "Rabbit", cat: "FARMING", maxTier: "MYTHIC", estCost: 3500000, how: "Craft from Raw Rabbit Collection II and upgrade via Kat to Mythic (+6 PS + Farming Wisdom).", commands: ["/warp hub", "/ah"] },
        { id: "ELEPHANT", name: "Elephant", cat: "FARMING", maxTier: "LEGENDARY", estCost: 16000000, how: "Buy from Oringo (Traveling Zoo) or AH — core Farming Fortune pet.", commands: ["/ah", "/warp garden"] },
        { id: "MOOSHROOM_COW", name: "Mooshroom Cow", cat: "FARMING", maxTier: "LEGENDARY", estCost: 14000000, how: "Craft from Mycelium Collection VI (Crimson Isle) or buy Legendary on AH — top coin farming pet.", commands: ["/ah", "/warp garden"] },
        { id: "SLUG", name: "Slug", cat: "FARMING", maxTier: "LEGENDARY", estCost: 6500000, how: "Drops from Slug Pests in The Garden or buy Legendary on AH (also useful for Pest farming).", commands: ["/warp garden", "/ah"] },
        { id: "HEDGEHOG", name: "Hedgehog", cat: "FARMING", maxTier: "LEGENDARY", estCost: 9000000, how: "Buy from Pesthunter Phillip (Pest Exchange) in The Garden or AH.", commands: ["/warp garden", "/ah"] },
        { id: "MOSQUITO", name: "Mosquito", cat: "FARMING", maxTier: "LEGENDARY", estCost: 5500000, how: "Drops from Mosquito Pests in The Garden or buy on AH.", commands: ["/warp garden", "/ah"] },

        // --- MINING ---
        { id: "SILVERFISH", name: "Silverfish", cat: "MINING", maxTier: "LEGENDARY", estCost: 1200000, how: "Craft from Cobblestone Collection VI or buy Legendary cheap on AH (+Mining Wisdom + Permanent Haste III).", commands: ["/ah", "/pets"] },
        { id: "ENDERMITE", name: "Endermite", cat: "MINING", maxTier: "MYTHIC", estCost: 4500000, how: "Craft from End Stone Collection VII and upgrade to Mythic at Kat with Mixed Mite Gel (+6 PS).", commands: ["/warp hub", "/ah"] },
        { id: "ARMADILLO", name: "Armadillo", cat: "MINING", maxTier: "LEGENDARY", estCost: 2200000, how: "Hatch Prehistoric Egg from Crystal Hollows treasure chests or buy Legendary cheap on AH.", commands: ["/ah", "/warp hollows"] },
        { id: "SNAIL", name: "Snail", cat: "MINING", maxTier: "LEGENDARY", estCost: 3000000, how: "Craft from Red Sand Collection VI or buy Legendary on AH.", commands: ["/ah", "/pets"] },
        { id: "MITHRIL_GOLEM", name: "Mithril Golem", cat: "MINING", maxTier: "MYTHIC", estCost: 12000000, how: "Craft from Mithril Collection VI and upgrade to Mythic via Kat (+6 PS + Mithril Powder boost).", commands: ["/warp hub", "/ah"] },
        { id: "BAL", name: "Bal", cat: "MINING", maxTier: "LEGENDARY", estCost: 11000000, how: "Drops from Bal boss in Magma Fields (Crystal Hollows) or buy on AH.", commands: ["/warp hollows", "/ah"] },
        { id: "GOBLIN", name: "Goblin", cat: "MINING", maxTier: "LEGENDARY", estCost: 9000000, how: "Forge from Goblin Eggs in Dwarven Mines or buy Legendary on AH.", commands: ["/warp forge", "/ah"] },
        { id: "GLACITE_GOLEM", name: "Glacite Golem", cat: "MINING", maxTier: "LEGENDARY", estCost: 14000000, how: "Forge from Glacite Amalgamations + Glacite Jewels in Dwarven Forge or buy on AH.", commands: ["/warp forge", "/ah"] },
        { id: "MOLE", name: "Mole", cat: "MINING", maxTier: "LEGENDARY", estCost: 8500000, how: "Obtained from Crystal Hollows / Glacite Fossil Excavator or AH.", commands: ["/warp mines", "/ah"] },
        { id: "MAMMOTH", name: "Mammoth", cat: "MINING", maxTier: "LEGENDARY", estCost: 15000000, how: "Forge from Tusk Fossil (Glacite Tunnels Fossil Excavator) or buy on AH.", commands: ["/warp forge", "/ah"] },
        { id: "ANKYLOSAURUS", name: "Ankylosaurus", cat: "MINING", maxTier: "LEGENDARY", estCost: 12000000, how: "Forge from Clubbed Fossil (Glacite Tunnels) or buy on AH.", commands: ["/warp forge", "/ah"] },
        { id: "SCATHA", name: "Scatha", cat: "MINING", maxTier: "LEGENDARY", estCost: 260000000, how: "Rare drop from Scatha worms in Crystal Hollows (Rare/Epic much cheaper on AH for quick +3/+4 PS).", commands: ["/warp hollows", "/ah"] },
        { id: "GOLDEN_DRAGON", name: "Golden Dragon", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 650000000, how: "Buy Golden Dragon Egg in Dragon's Lair (Crystal Hollows) for 500M + items — endgame Lv 200 pet (+6 PS maxed).", commands: ["/warp hollows", "/ah"] },

        // --- COMBAT ---
        { id: "WOLF", name: "Wolf", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 2800000, how: "Craft from Spruce Wood Collection VIII or buy Legendary on AH (+30% Combat Wisdom).", commands: ["/ah", "/pets"] },
        { id: "WITHER_SKELETON", name: "Wither Skeleton", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 3500000, how: "Craft from Coal Collection IX or buy Legendary on AH — top budget DPS pet.", commands: ["/ah", "/pets"] },
        { id: "SKELETON", name: "Skeleton", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 2400000, how: "Craft from Bone Collection VI or buy Legendary on AH (strong Archer/bow pet).", commands: ["/ah", "/pets"] },
        { id: "ZOMBIE", name: "Zombie", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 2200000, how: "Craft from Rotten Flesh Collection VI or buy Legendary on AH.", commands: ["/ah", "/pets"] },
        { id: "SPIDER", name: "Spider", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 2500000, how: "Craft from String Collection IX or buy Legendary on AH.", commands: ["/ah", "/pets"] },
        { id: "PIGMAN", name: "Pigman", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 2800000, how: "Craft from Porkchop Collection VIII or buy Legendary on AH.", commands: ["/ah", "/pets"] },
        { id: "HORSE", name: "Horse", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 1500000, how: "Craft from Leather Collection IX or buy Legendary cheap on AH.", commands: ["/ah", "/pets"] },
        { id: "SKELETON_HORSE", name: "Skeleton Horse", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 1800000, how: "Reward from Spooky Festival (2,400+ score) or buy Legendary super cheap on AH.", commands: ["/ah", "/pets"] },
        { id: "ZOMBIE_HORSE", name: "Zombie Horse", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 5000000, how: "Buy from Fear Mongerer / Spooky events or AH.", commands: ["/ah", "/pets"] },
        { id: "MAGMA_CUBE", name: "Magma Cube", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 2200000, how: "Drops from Magma Cubes on Crimson Isle or buy Legendary cheap on AH.", commands: ["/warp isle", "/ah"] },
        { id: "HOUND", name: "Hound", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 2500000, how: "Drops from Wolves in Hub Ruins / Howling Cave or buy Legendary cheap on AH.", commands: ["/ah", "/pets"] },
        { id: "GHOUL", name: "Ghoul", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 2000000, how: "Drops from Crypt Ghouls in Hub Graveyard or buy Legendary cheap on AH.", commands: ["/ah", "/pets"] },
        { id: "TARANTULA", name: "Tarantula", cat: "COMBAT", maxTier: "MYTHIC", estCost: 9500000, how: "Drops from Spider's Den spiders; Legendary is cheap (~2M) and upgrades to Mythic (+6 PS) at Kat.", commands: ["/warp spider", "/ah"] },
        { id: "ENDERMAN", name: "Enderman", cat: "COMBAT", maxTier: "MYTHIC", estCost: 35000000, how: "Rare/Epic Enderman is under 500k (+3/+4 PS); upgrades to Mythic (+6 PS) at Kat with Enderman Cortex Rewriter.", commands: ["/warp end", "/ah"] },
        { id: "TIGER", name: "Tiger", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 14000000, how: "Buy from Oringo (Traveling Zoo) or AH — Ferocity & DPS staple.", commands: ["/ah", "/pets"] },
        { id: "LION", name: "Lion", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 14000000, how: "Buy from Oringo (Traveling Zoo) or AH — top melee burst pet.", commands: ["/ah", "/pets"] },
        { id: "GRIFFIN", name: "Griffin", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 25000000, how: "Buy Common from Mayor Diana (25k!) for easy +1 PS, then craft Upgrade Stones up to Legendary.", commands: ["/warp hub", "/ah"] },
        { id: "SPIRIT", name: "Spirit", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 7500000, how: "Drops from Floor 4 Catacombs chests or buy Legendary on AH (reduces Dungeon death penalty).", commands: ["/warp dh", "/ah"] },
        { id: "GOLEM", name: "Golem", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 6000000, how: "Drops from Endstone Protector in The End or buy Legendary on AH.", commands: ["/warp end", "/ah"] },
        { id: "BLAZE", name: "Blaze", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 24000000, how: "Craft from Blaze Rod Collection VIII (Epic much cheaper) or buy on AH.", commands: ["/ah", "/pets"] },
        { id: "BLACK_CAT", name: "Black Cat", cat: "COMBAT", maxTier: "MYTHIC", estCost: 48000000, how: "Buy from Fear Mongerer (2,000 Purple Candy) or AH — top Magic Find & Speed pet (upgrades to Mythic).", commands: ["/warp hub", "/ah"] },
        { id: "SNOWMAN", name: "Snowman", cat: "COMBAT", maxTier: "MYTHIC", estCost: 18000000, how: "Drops from Red Gifts on Jerry's Workshop or buy on AH (upgrades to Mythic at Kat).", commands: ["/ah", "/pets"] },
        { id: "KUUDRA", name: "Kuudra", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 14000000, how: "Drops from Kuudra reward chests (Common→Legendary) or buy on AH.", commands: ["/warp isle", "/ah"] },
        { id: "TYRANNOSAURUS", name: "T-Rex", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 16000000, how: "Forge from Footprint Fossil (Glacite Tunnels) or buy on AH.", commands: ["/warp forge", "/ah"] },
        { id: "SUBZERO_WISP", name: "Subzero Wisp", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 45000000, how: "Craft Droplet Wisp (Blaze Slayer 2) cheaply for quick +2/+3 PS, upgrading up to Subzero Wisp.", commands: ["/warp isle", "/ah"] },
        { id: "PHOENIX", name: "Phoenix", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 55000000, how: "Ultra-rare global mob drop or AH (Epic Phoenix is much cheaper for +4 PS).", commands: ["/ah", "/pets"] },
        { id: "ENDER_DRAGON", name: "Ender Dragon", cat: "COMBAT", maxTier: "LEGENDARY", estCost: 550000000, how: "Drops from Ender Dragons in The End or AH — late-game combat/stat multiplier pet.", commands: ["/warp end", "/ah"] },

        // --- FORAGING ---
        { id: "OCELOT", name: "Ocelot", cat: "FORAGING", maxTier: "LEGENDARY", estCost: 2200000, how: "Craft from Jungle Wood Collection IX or buy Legendary cheap on AH (+Foraging Wisdom).", commands: ["/ah", "/warp park"] },
        { id: "MONKEY", name: "Monkey", cat: "FORAGING", maxTier: "LEGENDARY", estCost: 14000000, how: "Buy from Oringo (Traveling Zoo) or AH — cuts Treecapitator cooldown in half.", commands: ["/ah", "/warp park"] },
        { id: "GIRAFFE", name: "Giraffe", cat: "FORAGING", maxTier: "LEGENDARY", estCost: 12000000, how: "Buy from Oringo (Traveling Zoo) or AH.", commands: ["/ah", "/pets"] },
        { id: "JADE_DRAGON", name: "Jade Dragon", cat: "FORAGING", maxTier: "LEGENDARY", estCost: 400000000, how: "Galatea / Foraging endgame Lv 200 Dragon pet (+6 PS at Lv 200).", commands: ["/warp galatea", "/ah"] },

        // --- FISHING ---
        { id: "SQUID", name: "Squid", cat: "FISHING", maxTier: "LEGENDARY", estCost: 3500000, how: "Fished up in The Park (Rain) or buy Legendary on AH (+30% Fishing Wisdom).", commands: ["/warp park", "/ah"] },
        { id: "AMMONITE", name: "Ammonite", cat: "FISHING", maxTier: "LEGENDARY", estCost: 3200000, how: "Forge from Helix (Crystal Hollows) + 300k coins or buy Legendary cheap on AH.", commands: ["/warp forge", "/ah"] },
        { id: "MEGALODON", name: "Megalodon", cat: "FISHING", maxTier: "LEGENDARY", estCost: 5500000, how: "Drops from Tiger/Great White Sharks during Fishing Festival or buy Legendary on AH.", commands: ["/ah", "/pets"] },
        { id: "BLUE_WHALE", name: "Blue Whale", cat: "FISHING", maxTier: "LEGENDARY", estCost: 15000000, how: "Buy from Oringo (Traveling Zoo) or AH — top Tank EHP pet.", commands: ["/ah", "/pets"] },
        { id: "BABY_YETI", name: "Baby Yeti", cat: "FISHING", maxTier: "LEGENDARY", estCost: 18000000, how: "Drops from Yetis on Jerry's Workshop or buy on AH (Epic is much cheaper for +4 PS).", commands: ["/ah", "/pets"] },
        { id: "FLYING_FISH", name: "Flying Fish", cat: "FISHING", maxTier: "MYTHIC", estCost: 18000000, how: "Drops from Sea Emperors (Legendary ~4M); upgrades to Mythic (+6 PS) with Radioactive Vial at Kat.", commands: ["/warp hub", "/ah"] },
        { id: "PENGUIN", name: "Penguin", cat: "FISHING", maxTier: "LEGENDARY", estCost: 10000000, how: "Forge from Webbed Fossil (Glacite Tunnels) or buy on AH.", commands: ["/warp forge", "/ah"] },
        { id: "SPINOSAURUS", name: "Spinosaurus", cat: "FISHING", maxTier: "LEGENDARY", estCost: 12000000, how: "Forge from Spine Fossil (Glacite Tunnels) or buy on AH.", commands: ["/warp forge", "/ah"] },
        { id: "REINDEER", name: "Reindeer", cat: "FISHING", maxTier: "LEGENDARY", estCost: 8500000, how: "Buy from Sherry on Jerry's Workshop (Gift/North Stars) or AH.", commands: ["/ah", "/pets"] },
        { id: "HERMIT_CRAB", name: "Hermit Crab", cat: "FISHING", maxTier: "MYTHIC", estCost: 15000000, how: "Backwater Bayou / Fishing event pet — upgrades up to Mythic (+6 PS).", commands: ["/warp bayou", "/ah"] },

        // --- ALCHEMY ---
        { id: "SHEEP", name: "Sheep", cat: "ALCHEMY", maxTier: "LEGENDARY", estCost: 3500000, how: "Craft from Mutton Collection VII or buy Legendary on AH — essential Mage pet.", commands: ["/ah", "/pets"] },
        { id: "JELLYFISH", name: "Jellyfish", cat: "ALCHEMY", maxTier: "LEGENDARY", estCost: 12000000, how: "Buy from Dark Auction (Sirius) or AH (Epic is cheaper for +4 PS).", commands: ["/ah", "/pets"] },
        { id: "PARROT", name: "Parrot", cat: "ALCHEMY", maxTier: "LEGENDARY", estCost: 28000000, how: "Buy from Dark Auction (Sirius) or AH — extends God Potion duration.", commands: ["/ah", "/pets"] },

        // --- ENCHANTING ---
        { id: "GUARDIAN", name: "Guardian", cat: "ENCHANTING", maxTier: "MYTHIC", estCost: 12000000, how: "Fished up or AH (Legendary ~2.5M) — upgrades to Mythic (+6 PS + huge Enchanting Wisdom for /et).", commands: ["/et", "/ah"] },

        // --- EVENT / SPECIAL ---
        { id: "BAT", name: "Bat", cat: "EVENT", maxTier: "MYTHIC", estCost: 3500000, how: "Craft from Mushroom Collection IX (~1M) and upgrade to Mythic at Kat with Vampire Fang (+6 PS!).", commands: ["/warp hub", "/ah"] },
        { id: "JERRY", name: "Jerry", cat: "EVENT", maxTier: "MYTHIC", estCost: 2500000, how: "Craft from Move Jerry egg + Enchanted Egg (~500k) and upgrade to Mythic with Jerry 3D Glasses (+6 PS!).", commands: ["/warp hub", "/ah"] },
        { id: "RAT", name: "Rat", cat: "EVENT", maxTier: "LEGENDARY", estCost: 1200000, how: "Drops from Rats in Hub basements or buy Legendary super cheap on AH (+5 PS!).", commands: ["/ah", "/pets"] },
        { id: "RIFT_FERRET", name: "Rift Ferret", cat: "EVENT", maxTier: "EPIC", estCost: 3500000, how: "Craft in the Rift / buy on AH — cheap Epic (+4 PS) and cheapest George Taming cap donation.", commands: ["/ah", "/warp hub"] },
        { id: "EERIE", name: "Eerie", cat: "EVENT", maxTier: "MYTHIC", estCost: 14000000, how: "Spooky Festival / Great Spook pet — upgrades to Mythic (+6 PS) at Kat.", commands: ["/ah", "/pets"] },
        { id: "OWL", name: "Owl", cat: "EVENT", maxTier: "LEGENDARY", estCost: 16000000, how: "Buy from Shen's Auction / AH — boosts Pet XP & Taming Wisdom.", commands: ["/ah", "/pets"] }
      ];

      function computePetScoreRecommendations(profile, analysis) {
        const pd = profile?.pets?.available ? profile.pets : null;
        const bestByType = pd?.bestByType || {};
        const petList = Array.isArray(pd?.list) ? pd.list : [];
        const stageIdx = analysis?.stage?.idx ?? 0;

        const petScore = pd ? Number(pd.petScore || 0) : 0;
        const bonusMagicFind = pd ? Number(pd.bonusMagicFind || 0) : 0;
        const sbXp = pd ? Number(pd.sbXp || petScore * 3) : 0;
        let nextThreshold = null;
        let prevThresholdScore = 0;
        for (const th of PG_PET_SCORE_THRESHOLDS) {
          if (petScore >= th.score) prevThresholdScore = th.score;
          else if (!nextThreshold) nextThreshold = th;
        }
        const ptsToNextMf = nextThreshold ? Math.max(0, nextThreshold.score - petScore) : 0;

        const catSummary = {};
        for (const ck of PG_PET_CAT_ORDER) {
          catSummary[ck] = {
            cat: ck,
            label: PG_PET_CAT_META[ck].label,
            icon: PG_PET_CAT_META[ck].icon,
            color: PG_PET_CAT_META[ck].color,
            owned: 0,
            maxRarity: 0,
            total: 0
          };
        }

        const recs = [];
        for (const spec of PG_PET_CATALOG) {
          const cs = catSummary[spec.cat];
          if (cs) cs.total++;
          const owned = bestByType[spec.id] || null;
          const maxPts = PG_PET_RARITY_PTS[spec.maxTier] || 5;

          if (!owned) {
            // Missing unique pet!
            const gainPts = maxPts;
            const cpp = spec.free ? 0 : Math.round(spec.estCost / Math.max(1, gainPts));
            let score = 0;
            let prio = "medium";
            let reasonTag = spec.free ? "FREE +PS" : `+${gainPts} PS`;
            if (spec.free) {
              score = 960 + gainPts * 12;
              prio = "critical";
              reasonTag = `FREE +${gainPts} PS`;
            } else if (cpp <= 500000) {
              score = 860 - cpp / 5000 + gainPts * 10;
              prio = "high";
              reasonTag = `CHEAP +${gainPts} PS`;
            } else if (cpp <= 1800000) {
              score = 720 - cpp / 15000 + gainPts * 8;
              prio = stageIdx >= 1 ? "medium" : "optimize";
              reasonTag = `VALUE +${gainPts} PS`;
            } else if (cpp <= 6000000) {
              score = 540 - cpp / 50000 + gainPts * 6;
              prio = "optimize";
              reasonTag = `+${gainPts} PS`;
            } else {
              score = 320 - Math.min(200, cpp / 500000) + gainPts * 5;
              prio = "optimize";
              reasonTag = `LATE +${gainPts} PS`;
            }
            recs.push({
              kind: "missing",
              id: spec.id,
              name: spec.name,
              cat: spec.cat,
              catLabel: PG_PET_CAT_META[spec.cat]?.label || spec.cat,
              curTier: null,
              targetTier: spec.maxTier,
              ptsGain: gainPts,
              estCost: spec.estCost,
              coinsPerPt: cpp,
              free: !!spec.free,
              level: 0,
              maxLevel: (spec.id === "GOLDEN_DRAGON" || spec.id === "JADE_DRAGON") ? 200 : 100,
              xpPct: 0,
              prio,
              reasonTag,
              score,
              why: `You do not own a ${spec.name} pet yet. Adding a ${PG_PET_RARITY_LABEL[spec.maxTier]} copy grants +${gainPts} Pet Score (+${gainPts * 3} SkyBlock XP) — plus +1 more once maxed.`,
              action: spec.how,
              commands: spec.commands || ["/ah", "/pets"],
              ahQuery: spec.name
            });
          } else {
            if (cs) {
              cs.owned++;
              if ((PG_PET_RARITY_PTS[owned.tier] || 1) >= maxPts) cs.maxRarity++;
            }
            const curPts = PG_PET_RARITY_PTS[owned.tier] || 1;
            // Rarity / Kat upgrade recommendation
            if (curPts < maxPts) {
              const gainPts = maxPts - curPts;
              // Estimate upgrade cost proportional to rarity gap (or Mythic upgrade cost)
              const estUpg = spec.free
                ? 0
                : Math.round(spec.estCost * (spec.maxTier === "MYTHIC" && owned.tier === "LEGENDARY" ? 0.65 : Math.min(0.85, 0.25 + gainPts * 0.18)));
              const cpp = spec.free ? 0 : Math.round(estUpg / Math.max(1, gainPts));
              let score = 0;
              let prio = "medium";
              let reasonTag = `UPGRADE +${gainPts} PS`;
              if (spec.free) {
                score = 940 + gainPts * 12;
                prio = "high";
                reasonTag = `FREE +${gainPts} PS`;
              } else if (cpp <= 750000) {
                score = 830 - cpp / 8000 + gainPts * 12;
                prio = "high";
                reasonTag = `CHEAP +${gainPts} PS`;
              } else if (cpp <= 2500000) {
                score = 680 - cpp / 20000 + gainPts * 10;
                prio = "medium";
              } else {
                score = 460 - Math.min(200, cpp / 250000) + gainPts * 8;
                prio = "optimize";
              }
              recs.push({
                kind: "upgrade",
                id: spec.id,
                name: spec.name,
                cat: spec.cat,
                catLabel: PG_PET_CAT_META[spec.cat]?.label || spec.cat,
                curTier: owned.tier,
                targetTier: spec.maxTier,
                ptsGain: gainPts,
                estCost: estUpg,
                coinsPerPt: cpp,
                free: !!spec.free,
                level: owned.level,
                maxLevel: owned.maxLevel,
                xpPct: owned.xpPct,
                prio,
                reasonTag,
                score,
                why: `Your highest ${spec.name} is ${PG_PET_RARITY_LABEL[owned.tier]} (${curPts} pts). Upgrading to ${PG_PET_RARITY_LABEL[spec.maxTier]} (${maxPts} pts) adds +${gainPts} Pet Score (+${gainPts * 3} SB XP).`,
                action: spec.free
                  ? spec.how
                  : `Upgrade your ${spec.name} at Kat in the Hub (keep XP/level) or swap to a ${PG_PET_RARITY_LABEL[spec.maxTier]} copy on AH. ${spec.how}`,
                commands: ["/warp hub", "/ah", "/pets"],
                ahQuery: spec.name
              });
            }
          }
        }

        // Level-to-Max (+1 Pet Score) recommendations from actual owned pets (even pets outside curated catalog!)
        if (pd) {
          const catalogById = Object.create(null);
          for (const s of PG_PET_CATALOG) catalogById[s.id] = s;
          const seenLvl = new Set();
          for (const pt of petList) {
            if (!pt.countsForScore || pt.anyTypeMaxed || pt.maxed || seenLvl.has(pt.type)) continue;
            seenLvl.add(pt.type);
            const spec = catalogById[pt.type];
            const lvlPct = Math.round((pt.level / Math.max(1, pt.maxLevel)) * 100);
            if (lvlPct < 60 && !pt.active) continue;
            const remLvls = Math.max(1, pt.maxLevel - pt.level);
            const score = (lvlPct >= 90 ? 850 : lvlPct >= 80 ? 740 : 600) + pt.xpPct * 1.4 + (pt.active ? 40 : 0);
            const prio = lvlPct >= 90 ? "high" : (lvlPct >= 80 ? "medium" : "optimize");
            recs.push({
              kind: "level",
              id: pt.type,
              name: pt.name,
              cat: spec ? spec.cat : "EVENT",
              catLabel: spec ? (PG_PET_CAT_META[spec.cat]?.label || spec.cat) : "Pets",
              curTier: pt.tier,
              targetTier: pt.tier,
              ptsGain: 1,
              estCost: 0,
              coinsPerPt: 0,
              free: true,
              level: pt.level,
              maxLevel: pt.maxLevel,
              xpPct: pt.xpPct,
              prio,
              reasonTag: `LVL ${pt.level}/${pt.maxLevel} (+1 PS)`,
              score,
              why: `Your ${PG_PET_RARITY_LABEL[pt.tier] || pt.tier} ${pt.name} is Level ${pt.level}/${pt.maxLevel} (${pt.xpPct}% XP). Reaching Level ${pt.maxLevel} unlocks a permanent +1 Pet Score bonus (+3 SB XP).`,
              action: `Keep ${pt.name} active (or attach an Exp Share) during daily Experimentation Table (/et), Commissions, Slayers, or Garden farming for ${remLvls} more level${remLvls === 1 ? "" : "s"}.`,
              commands: ["/pets", "/et"],
              ahQuery: ""
            });
          }
        }

        recs.sort((a, b) => (b.score - a.score) || (a.coinsPerPt - b.coinsPerPt) || (b.ptsGain - a.ptsGain));
        const georgeCount = Array.isArray(pd?.georgeSacrificed) ? pd.georgeSacrificed.length : 0;
        return {
          hasPets: Boolean(pd),
          petScore,
          bonusMagicFind,
          sbXp,
          nextThreshold,
          prevThresholdScore,
          ptsToNextMf,
          uniqueCount: pd ? pd.uniqueCount : 0,
          maxedUnique: pd ? pd.uniqueMaxed : 0,
          georgeCount,
          catalogTotal: PG_PET_CATALOG.length,
          catSummary,
          recs
        };
      }

      function buildPrioritySteps(profile, analysis) {
        const steps = [];
        const stage = analysis.stage;
        const ironman = analysis.isIronman;

        if (!profile) {
          steps.push({
            prio: "high", cat: "Getting Started",
            title: "1. Load Your SkyBlock Profile for Tailored Recommendations",
            why: "Without your live stats, the guide shows universal progression benchmarks instead of flagging your exact weakest skills and MP gaps.",
            action: "Switch to the Daily & Profile tab, enter your Minecraft username (or click Demo Profile), then click Refresh from Profile here.",
            commands: []
          });
          steps.push({
            prio: "high", cat: "Accessories",
            title: "2. Max Redstone Collection & Reach 200+ Magical Power",
            why: "Magical Power scales damage, attack speed, crit chance, and intelligence across every combat activity.",
            action: "Run Redstone Minions for Accessory Bag slots, collect all Adventurer/Quest talismans, and select Silky or Bloody at Maxwell.",
            commands: ["/warp hub"]
          });
          steps.push({
            prio: "medium", cat: "Skills",
            title: "3. Never Skip Daily Enchanting (/et) & Mining Commissions",
            why: "Experimentation Table and daily Dwarven Commissions are time-gated and deliver massive early SkyBlock XP & unlocks.",
            action: "Do Superpairs daily with a Guardian Pet toward Enchanting 36, and finish 4 Mining Commissions daily toward HOTM 7.",
            commands: ["/et", "/warp mines"]
          });
          steps.push({
            prio: "medium", cat: "Economy",
            title: "4. Unlock The Garden & Build a Reliable Coin Engine",
            why: "Consistent coin/resource flow funds your Accessory Bag, Slayer gear, and Dungeon armor upgrades.",
            action: "Unlock The Garden (/warp garden), clear plots, serve Visitors for Copper, and work toward Melon -> Cropie -> Squash -> Fermento armor.",
            commands: ["/warp garden"]
          });
          return steps;
        }

        const skills = profile.skills || {};
        const acc = profile.accessories || {};
        const stats = profile.stats || {};
        const nw = profile.nwBreakdown || {};

        // 1. Skills API check
        if (!profile.hasSkills) {
          steps.push({
            prio: "critical", cat: "API Setup",
            title: "Enable Skills API in Hypixel Settings",
            why: "Your Skills API is currently turned off, so exact skill level bottlenecks cannot be analyzed.",
            action: "In-game, run /settings -> API Settings -> enable Skills API, wait 2 minutes, and re-fetch your profile.",
            commands: ["/settings"]
          });
        }

        // 2. No Power Stone selected
        const selPower = (acc.selectedPower || "").trim();
        if (!selPower || selPower.toLowerCase() === "none") {
          steps.push({
            prio: "critical", cat: "Accessories",
            title: "Select a Magical Power Stone at Maxwell",
            why: `You have ${analysis.mp} MP currently granting zero bonus stats because no Power Stone is active!`,
            action: "Visit Maxwell in the Hub Thaumaturgist building and activate Silky, Bloody, Itchy, or Sighted (Mage) immediately.",
            commands: ["/warp hub"]
          });
        }

        // 3. Crit Chance < 100%
        const cc = Number(stats["Crit Chance"] || 0);
        if (cc > 0 && cc < 100) {
          steps.push({
            prio: cc < 80 ? "critical" : "high", cat: "Combat Stats",
            title: `Fix Crit Chance (${cc}% -> 100%)`,
            why: "Missing crits drastically cuts your DPS consistency in Dungeons, Slayers, and Kuudra.",
            action: "Use Ancient/Fierce/Pure armor reforges, Sharp/Spicy weapon reforge, keep a God Potion active, or allocate Maxwell Tuning Points into Crit Chance.",
            commands: ["/warp hub"]
          });
        }

        // 4. Magical Power milestone & ratio check
        const mpTarget = stage.targets.mp;
        const nextMpTier = MP_TIERS.find((t) => analysis.mp < t.max) || MP_TIERS[MP_TIERS.length - 1];
        if (analysis.mp < mpTarget) {
          const gap = mpTarget - analysis.mp;
          steps.push({
            prio: analysis.pillars.mp < stage.idx ? "critical" : "high",
            cat: "Accessories & MP",
            title: `Push Magical Power: ${analysis.mp} -> ${mpTarget} MP (+${gap} MP)`,
            why: `Your MP is ${analysis.pillars.mp < stage.idx ? "lagging behind" : "building toward"} your ${stage.name} benchmark (${mpTarget} MP).`,
            action: `${nextMpTier.steps} Recommended Power Stones: ${nextMpTier.stones}.`,
            commands: ["/warp hub"]
          });
        }

        // 5. Gear vs Accessories networth ratio
        const gearNw = Number(nw.gear || 0);
        const accNw = Number(nw.accessories || 0);
        if (gearNw > 5e7 && accNw > 0 && gearNw > accNw * 4) {
          steps.push({
            prio: "high", cat: "Networth Balance",
            title: "Close Your Gear-to-Accessory Value Gap",
            why: `Your gear (${pgCoins(gearNw)}) is worth ${(gearNw / accNw).toFixed(1)}x more than your accessories (${pgCoins(accNw)}). Aim for accessories to be ~15–25% of your total networth.`,
            action: ironman
              ? "Prioritize Slayer/Rift/Dungeon/Quest talisman upgrades and Recombobulators from Dungeon chests before chasing minor armor upgrades."
              : "Pause expensive armor/weapon upgrades and invest your next coins into missing talismans & Recombobulating Legendary accessories for better DPS per coin.",
            commands: []
          });
        }

        // 6. Unlocked powers / bag upgrades
        if (stage.idx >= 1 && Number(acc.unlockedPowers || 0) < 5) {
          steps.push({
            prio: "medium", cat: "Accessories",
            title: `Unlock More Power Stones (${acc.unlockedPowers || 0} unlocked)`,
            why: "Different content requires different stat profiles (Attack Speed vs Crit Damage vs Intelligence vs Crit Chance).",
            action: "Unlock core stones at Maxwell (9x each): Furball (Itchy), Luxurious Spool (Silky), Ender Monocle (Sighted), and later Magma Urchin (Hurtful).",
            commands: ["/warp hub"]
          });
        }

        // 7. Key Skill Breakpoints & Lowest Core Skills
        if (profile.hasSkills) {
          const coreStatuses = SKILL_GUIDE.filter((s) => s.core).map((s) => {
            const cur = Number((skills[s.key] && skills[s.key].level) || 0);
            const nextMs = s.milestones.find((m) => cur < m) || s.max;
            const ratio = cur / s.max;
            return { ...s, cur, nextMs, ratio };
          });

          // Special high-impact skill breakpoints
          const ench = coreStatuses.find((s) => s.key === "enchanting");
          if (ench && ench.cur < 36) {
            steps.push({
              prio: "high", cat: "Skill Breakpoint",
              title: `Enchanting ${ench.cur} -> 36 (Daily Priority)`,
              why: "Enchanting 36 unlocks Soul Eater, Legion, and top enchants while giving the fastest free Skill Average in SkyBlock.",
              action: ench.method(ench.cur, ironman),
              commands: ench.commands
            });
          }

          const fish = coreStatuses.find((s) => s.key === "fishing");
          if (fish && fish.cur < 27 && stage.idx >= 1) {
            steps.push({
              prio: stage.idx >= 2 ? "high" : "medium", cat: "Skill Breakpoint",
              title: `Fishing ${fish.cur} -> 27 (Lava Fishing Unlock)`,
              why: "Fishing 27 unlocks Crimson Isle Lava Fishing, multiplying your Fishing XP rate and unlocking Thunder/Magma Lord progression.",
              action: fish.method(fish.cur, ironman),
              commands: fish.commands
            });
          }

          // Top 2 lowest non-maxed core skills (excluding ones already pushed above)
          const pushedKeys = new Set(steps.map((s) => s.title.toLowerCase()));
          const lowestSkills = coreStatuses
            .filter((s) => s.cur < s.max)
            .sort((a, b) => (a.cur - b.cur) || (a.ratio - b.ratio))
            .filter((s) => !(s.key === "enchanting" && ench && ench.cur < 36) && !(s.key === "fishing" && fish && fish.cur < 27 && stage.idx >= 1))
            .slice(0, 2);

          lowestSkills.forEach((sk) => {
            steps.push({
              prio: sk.cur < stage.targets.sa - 8 ? "high" : "medium",
              cat: "Lowest Skill",
              title: `Level ${sk.name}: ${sk.cur} -> ${sk.nextMs} (Target Milestone)`,
              why: `${sk.name} is one of your lowest core skills—leveling it gives your fastest Skill Average & SkyBlock XP per hour. ${sk.why}`,
              action: sk.method(sk.cur, ironman),
              commands: sk.commands
            });
          });
        }

        // 8. Strength vs Crit Damage 1:1 balance check
        const str = Number(stats["Strength"] || 0);
        const cd = Number(stats["Crit Damage"] || 0);
        if (str >= 150 && cd >= 150) {
          const ratio = Math.max(str, cd) / Math.min(str, cd);
          if (ratio >= 1.35) {
            const higher = str > cd ? "Strength" : "Crit Damage";
            const lower = str > cd ? "Crit Damage" : "Strength";
            steps.push({
              prio: "optimize", cat: "Damage Optimization",
              title: `Rebalance Strength (${str}) vs Crit Damage (${cd})`,
              why: `Melee/Bow damage multiplies Strength × Crit Damage—keeping them close to 1:1 maximizes output. Your ${higher} is ${ratio.toFixed(2)}x higher than ${lower}.`,
              action: `Shift Maxwell Tuning Points or swap Power Stone to boost ${lower} (e.g., ${lower === "Crit Damage" ? "Silky / Hurtful" : "Bloody / Forceful / Itchy"}).`,
              commands: ["/warp hub"]
            });
          }
        }

        // 9. Liquid coin / economy check
        const liquid = Number(nw.purse || 0) + Number(nw.bank || 0);
        if (analysis.networth > 2e8 && liquid > analysis.networth * 0.30 && liquid > 5e7) {
          steps.push({
            prio: "optimize", cat: "Economy Efficiency",
            title: `Invest Idle Liquid Coins (${pgCoins(liquid)} in Purse + Bank)`,
            why: `${Math.round((liquid / analysis.networth) * 100)}% of your networth is sitting uninvested instead of compounding into stats or income.`,
            action: ironman
              ? "Put coins toward Dungeon Chests, Booster Cookies, Dark Auction/Shen items, Jacobus Accessory Bag slots, or Slayer crafts."
              : "Reinvest surplus coins into your Magical Power gap, a stronger Mining/Farming money setup, or Minion upgrades.",
            commands: []
          });
        } else if (stage.idx >= 1 && liquid < 1.5e7 && !ironman) {
          steps.push({
            prio: "medium", cat: "Economy",
            title: `Build a Liquid Coin Buffer (${pgCoins(liquid)} available)`,
            why: "Low liquid coins can block Dungeon chests (Handle/Scrolls), Mayor events, and profitable upgrades.",
            action: "Keep at least 25M–100M in Bank for interest & Dungeon chests by running Garden Farming, Crystal Hollows Mining, or Rift Motes/Bazaar flips.",
            commands: ["/warp garden", "/warp ch"]
          });
        }

        // 9b. Live Catacombs, Slayers & HOTM Diagnostics (v2.2)
        const cataLvl = Number(profile.dungeons?.catacombs || 0);
        const emanLvl = Number(profile.slayers?.enderman?.level || 0);
        const revLvl  = Number(profile.slayers?.zombie?.level || 0);
        const taraLvl = Number(profile.slayers?.spider?.level || 0);
        const svenLvl = Number(profile.slayers?.wolf?.level || 0);
        const hotmTier = Number(profile.hotm?.tier || 0);

        if (stage.idx >= 1 && hotmTier > 0 && hotmTier < 7) {
          steps.push({
            prio: stage.idx >= 2 ? "high" : "medium",
            cat: "Mining / HOTM",
            title: `Push Heart of the Mountain: HOTM ${hotmTier} -> 7`,
            why: `You are currently HOTM ${hotmTier}. Reaching HOTM 7 unlocks Peak Powder Grinding, Divan progression, and Glacite Tunnels.`,
            action: "Finish your 4 daily bonus-XP Dwarven Mines / Crystal Hollows Commissions every day without skipping.",
            commands: ["/warp mines", "/hotm"]
          });
        }
        if (stage.idx >= 2 && emanLvl < 5) {
          steps.push({
            prio: "high",
            cat: "Slayers",
            title: `Unlock Enderman Slayer 5 (Currently Eman ${emanLvl})`,
            why: "Enderman Slayer 5 unlocks the Juju Shortbow—the staple mid-game Dungeon & Kuudra clearing weapon.",
            action: "Use Final Destination armor (10k+ kills), Vorpal/Voidedge Katana, and a Wand of Atonement to reach Eman 5.",
            commands: ["/warp end"]
          });
        } else if (stage.idx >= 3 && emanLvl < 7) {
          steps.push({
            prio: "high",
            cat: "Slayers",
            title: `Push Enderman Slayer 7 for Terminator (Currently Eman ${emanLvl})`,
            why: "Terminator is required for Master Mode Dungeons (M4–M7) and high-tier Kuudra DPS.",
            action: "Run T4 Voidglooms with Atomsplit Katana, Overflux/Plasmaflux, and Ender Artifact/Relic.",
            commands: ["/warp end"]
          });
        }
        if (stage.idx >= 1 && (revLvl < 6 || taraLvl < 6 || svenLvl < 6)) {
          steps.push({
            prio: "medium",
            cat: "Slayers",
            title: `Hit Core Slayers 6/6/6 (Currently ${revLvl}/${taraLvl}/${svenLvl})`,
            why: "Slayer 6/6/6 unlocks Auto-Slayer QOL and essential healing/utility items (Wand of Restoration, Mana Flux, Tarantula Helmet).",
            action: "Wait for Aatrox (or run T4 bosses directly) to unlock Auto-Slayer and bonus SkyBlock XP.",
            commands: ["/warp hub"]
          });
        }
        if (stage.idx >= 2 && cataLvl < 24) {
          steps.push({
            prio: "high",
            cat: "Dungeons",
            title: `Push Catacombs ${cataLvl} -> 24 (F7 Unlock)`,
            why: "Catacombs 24 unlocks Floor 7 completion, allowing Necron/Storm/Goldor armor and Wither Blade usage.",
            action: "Run S+ F5/F6 parties to level Catacombs fast and collect free Essence & Recombobulators.",
            commands: ["/warp dh"]
          });
        }

        // 10. Stage Overarching Progression Milestone
        const stageMilestoneMap = [
          {
            title: "Early-Game Unlock Trio: End, Dwarven Mines & Garden",
            why: "These three islands unlock your core combat gear, HOTM progression, and reliable Farming income.",
            action: "Finish Enderman gear/Dragon Armor, start 4 daily Dwarven Commissions, open The Garden, and collect Fairy Souls + Rift Timecharms.",
            commands: ["/warp end", "/warp mines", "/warp garden"]
          },
          {
            title: "Early-Mid Milestone: Catacombs F5, HOTM 7 & Slayers 6/6/6",
            why: "Unlocks Shadow Assassin/Livid Dagger, Auto-Slayer QOL, and Peak Crystal Hollows powder grinding.",
            action: "Clear F5 in Party Finder, do daily Commissions to HOTM 7, push Rev/Tara/Sven 6, and upgrade your Rift Necklace.",
            commands: ["/warp dh", "/warp mines", "/warp rift"]
          },
          {
            title: "Mid-Game Breakthrough: F7 Completion, Eman 5 (Juju) & Money Engine",
            why: "F7 unlocks Necron/Storm armor and Wither Blades, while Juju + a 20M+/hr Mining/Farming/Rift setup accelerates you into Late Game.",
            action: "Push Catacombs 24+ for F7 completion, hit Enderman Slayer 5, start daily Crimson Isle Faction Rep + Heavy Pearls, and grind 4M/4M Powder if Mining.",
            commands: ["/warp dh", "/warp isle", "/warp ch"]
          },
          {
            title: "Late-Game Push: Eman 7 (Terminator), Kuudra, Glacite & Galatea",
            why: "Terminator + Wither Blade open Master Mode Dungeons and Kuudra T4–T5, while Glacite Tunnels & Galatea/HOTF yield huge late-game SkyBlock XP.",
            action: "Grind Enderman Slayer 7, upgrade Crimson/Aurora/Terror sets in Kuudra, push HOTM 10 in Glacite Tunnels, and keep up with Galatea HOTF dailies.",
            commands: ["/warp isle", "/warp mines", "/warp galatea"]
          },
          {
            title: "End-Game Mastery: M5–M7, Skill 50/60 & SkyBlock XP Completion",
            why: "At End Game, marginal gains come from Master Mode Catacombs, Blaze/Vampire Slayers, maxing Skills, Museum Tiers, and 1,300+ MP.",
            action: "Run M5/M7 parties, finish T4 Blaze & T5 Vampire Slayers, donate remaining Museum sets, and max remaining Bestiary/Trophy Fishing milestones.",
            commands: ["/warp dh", "/warp isle", "/be"]
          }
        ];
        // 6. v2.7 Profile-Accurate Diagnostics (Minions, Collections, Garden, Museum, Rift)
        if (profile.minions) {
          const mn = profile.minions;
          const slotTargets = [18, 22, 25, 28, 30];
          const targetSlots = slotTargets[stage.idx] || 22;
          if (mn.totalSlots < targetSlots) {
            steps.push({
              prio: mn.totalSlots < targetSlots - 4 ? "high" : "medium",
              cat: "Minions",
              title: `Unlock More Minion Slots (${mn.totalSlots} / ${targetSlots} target)`,
              why: `You have ${mn.uniqueCrafts} unique minion crafts (${mn.totalSlots} total slots). Passive minions accelerate Collections, Skill XP, and daily coin income.`,
              action: mn.nextSlotCraftsNeeded
                ? `Craft ${mn.nextSlotCraftsNeeded} more unique minion tiers for your next base slot and queue Community Shop Minion Slot upgrades at Elizabeth.`
                : `Finish remaining Community Shop Minion Slot upgrades at Elizabeth in the Hub.`,
              commands: ["/is", "/warp hub"],
              openSubtab: "minions",
              openSubtabLabel: "🤖 Open Minion Slot Calculator"
            });
          }
        }

        if (profile.collections?.available) {
          const cl = profile.collections;
          const colRecs = computeCollectionRecommendations(profile, analysis);
          if (cl.redstoneTier < cl.redstoneMax) {
            steps.push({
              prio: cl.redstoneTier < 10 ? "critical" : "high",
              cat: "Collections",
              title: `Max Redstone Collection (${cl.redstoneTier}/${cl.redstoneMax}) for Accessory Slots`,
              why: "Redstone Collection unlocks free Accessory Bag slots needed to equip more talismans and scale Magical Power.",
              action: `Keep Redstone Minions running on your island (with Super Compactors) until Tier ${cl.redstoneMax}. (${cl.maxed}/${cl.total} total collections maxed.)`,
              commands: ["/is", "/warp hub"],
              openSubtab: "collections",
              openSubtabLabel: "📦 Open Collection Advisor"
            });
          }
          const topOther = colRecs.recs.find((r) => r.id !== "REDSTONE" && r.cat !== "BOSS");
          if (topOther && (topOther.isKeyUnlock || cl.maxed < Math.min(cl.total, 18 + stage.idx * 12))) {
            steps.push({
              prio: topOther.isKeyUnlock && topOther.prio === "critical" ? "high" : (topOther.isKeyUnlock ? "medium" : "optimize"),
              cat: "Collections",
              title: `Push ${topOther.name} Collection (${pgColRoman(topOther.tier)} → ${pgColRoman(topOther.targetTier)})${topOther.remNext > 0 ? ` • ${pgColAmt(topOther.remNext)} to next` : ""}`,
              why: topOther.why,
              action: topOther.action,
              commands: topOther.commands,
              openSubtab: "collections",
              openSubtabLabel: "📦 Open Collection Advisor"
            });
          } else if (cl.redstoneTier >= cl.redstoneMax && cl.maxed < Math.min(cl.total, 15 + stage.idx * 12)) {
            steps.push({
              prio: "optimize",
              cat: "Collections",
              title: `Expand Maxed Collections (${cl.maxed} / ${cl.total})`,
              why: "Each maxed collection grants permanent SkyBlock XP and unlocks key crafting recipes.",
              action: "Rotate cheap minion collections (Coal, Gold, Diamond, Emerald, Obsidian, Ender Pearl) to rapidly claim SkyBlock XP.",
              commands: ["/is"],
              openSubtab: "collections",
              openSubtabLabel: "📦 Open Collection Advisor"
            });
          }
        }

        if (profile.pets?.available) {
          const petData = computePetScoreRecommendations(profile, analysis);
          const stagePetTargets = [35, 100, 175, 275, 375];
          const pTarget = stagePetTargets[stage.idx] || 130;
          const topPet = petData.recs[0];
          if (petData.nextThreshold && (petData.petScore < pTarget || petData.ptsToNextMf <= 15)) {
            const topHint = topPet
              ? ` Top pick: ${topPet.name} (${topPet.reasonTag}${topPet.estCost > 0 ? `, ~${pgCoins(topPet.estCost)}` : ", free"}).`
              : "";
            steps.push({
              prio: petData.ptsToNextMf <= 10 ? "high" : (petData.petScore < pTarget * 0.65 ? "high" : "medium"),
              cat: "Pet Score",
              title: `Push Pet Score (${petData.petScore} → ${petData.nextThreshold.score} PS for +${petData.nextThreshold.mf} ✯ Magic Find)`,
              why: `Only ${petData.ptsToNextMf} Pet Score away from +${petData.nextThreshold.mf} permanent Magic Find (currently +${petData.bonusMagicFind} ✯ MF & +${petData.sbXp} SB XP from ${petData.uniqueCount} unique pets).`,
              action: `Grab free/cheap missing Legendary or Mythic pets, upgrade low-rarity copies at Kat, and finish Lv 85+ pets for +1 PS each.${topHint}`,
              commands: ["/pets", "/ah", "/warp hub"],
              openSubtab: "pets",
              openSubtabLabel: "🐾 Open Pet Score Advisor"
            });
          }
        }

        if (profile.garden?.available) {
          const gd = profile.garden;
          const gardenTargets = [6, 10, 12, 15, 15];
          const gTarget = gardenTargets[stage.idx] || 10;
          if (gd.level < gTarget || gd.plotsUnlocked < Math.min(24, 6 + stage.idx * 4)) {
            steps.push({
              prio: stage.idx <= 1 ? "high" : "medium",
              cat: "Garden",
              title: `Level Up The Garden (Lvl ${gd.level} • ${gd.plotsUnlocked}/24 Plots)`,
              why: `You have served ${gd.visitorsServed.toLocaleString()} Visitors and unlocked ${gd.plotsUnlocked}/24 plots. Garden levels & crop milestones yield huge Farming Fortune and SkyBlock XP.`,
              action: `Serve Visitors for Copper & Garden XP, unlock plots toward ${Math.min(24, 6 + stage.idx * 4)}+, and push balanced Crop Milestones.`,
              commands: ["/warp garden"]
            });
          }
        }

        if (profile.rift && profile.rift.timecharms < 8 && stage.idx >= 1) {
          const rem = 8 - profile.rift.timecharms;
          steps.push({
            prio: profile.rift.timecharms < 4 ? "medium" : "optimize",
            cat: "Rift",
            title: `Secure Remaining Rift Timecharms (${profile.rift.timecharms}/8)`,
            why: `You still have ${rem} Timecharm${rem === 1 ? "" : "s"} left to secure (${profile.rift.enigmaSouls} Enigma Souls found). Rift grants huge SkyBlock XP, Rift Necklace upgrades, and strong zero-gear money methods.`,
            action: "Use free Dimensional Infusions to unlock the next Rift area, collect Enigma Souls along the way, and secure each Timecharm.",
            commands: ["/warp wizard"]
          });
        }

        if (profile.museum?.available && stage.idx >= 2) {
          const mTarget = stage.idx >= 4 ? 1e9 : stage.idx >= 3 ? 2.5e8 : 5e7;
          if (profile.museum.value < mTarget) {
            steps.push({
              prio: "optimize",
              cat: "Museum",
              title: `Boost Museum Appraised Value (${pgCoins(profile.museum.value)} • ${profile.museum.donated} items)`,
              why: "Higher Museum milestones unlock larger Bank tiers, higher Bank Interest caps, and Hex access.",
              action: `Donate cheap un-soulbound armor sets, dungeon drops, and Quest items until Museum value crosses ${pgCoins(mTarget)}.`,
              commands: ["/warp museum"]
            });
          }
        }

        const sm = stageMilestoneMap[stage.idx];
        steps.push({
          prio: "medium",
          cat: stage.name + " Goal",
          title: sm.title,
          why: sm.why,
          action: sm.action,
          commands: sm.commands
        });

        const prioOrder = { critical: 0, high: 1, medium: 2, optimize: 3 };
        steps.sort((a, b) => (prioOrder[a.prio] ?? 9) - (prioOrder[b.prio] ?? 9));
        return steps;
      }

      // -------------------------------------------------------------------
      // RENDERERS
      // -------------------------------------------------------------------
      function renderStageBanner(snap, analysis) {
        const banner = document.getElementById("pgStageBanner");
        const noProf = document.getElementById("pgNoProfileBanner");
        const profSelect = document.getElementById("pgProfileSelect");

        if (!snap || !snap.profile) {
          noProf.style.display = "flex";
          profSelect.style.display = "none";
          banner.innerHTML = `
            <div class="pg-stage-top">
              <div class="pg-stage-title">
                <strong style="font-size:0.9rem;">Universal Progression Roadmap</strong>
                <span class="pg-stage-pill">Preview Mode</span>
              </div>
            </div>
            <div class="pg-bottleneck">
              <strong>Stage Focus:</strong> ${pgEsc(STAGES[0].focus)}
            </div>
          `;
          return;
        }

        noProf.style.display = "none";
        const { state, profile } = snap;
        if (state.profiles && state.profiles.length > 1) {
          profSelect.style.display = "";
          profSelect.innerHTML = state.profiles.map((p) =>
            `<option value="${pgEsc(p.profileId)}" ${p.profileId === profile.profileId ? "selected" : ""}>${pgEsc(p.profileName)} (Lvl ${p.sbLevel || 0})</option>`
          ).join("");
        } else {
          profSelect.style.display = "none";
        }

        const st = analysis.stage;
        const bn = analysis.bottleneck;
        const nextStage = STAGES[Math.min(STAGES.length - 1, st.idx + 1)];

        banner.innerHTML = `
          <div class="pg-stage-top">
            <div class="pg-stage-title">
              <strong style="font-size:0.92rem;">${pgEsc(state.username || "Player")}</strong>
              <span style="color:var(--text-muted); font-size:0.76rem;">• ${pgEsc(profile.profileName || "Profile")}</span>
              <span class="pg-stage-pill">${pgEsc(st.name)}</span>
              <span class="pg-mode-pill ${analysis.isIronman ? "ironman" : ""}">${pgEsc(analysis.gameModeLabel)}</span>
            </div>
            <span style="font-size:0.69rem; color:var(--text-muted);">Next Stage: <strong style="color:var(--text-secondary);">${pgEsc(nextStage.name)}</strong></span>
          </div>
          <div class="pg-kpi-grid">
            <div class="pg-kpi">
              <div class="pg-kpi-label">SkyBlock Level</div>
              <div class="pg-kpi-val" style="color:var(--sb-aqua);">Lvl ${analysis.sbLevel}</div>
              <div class="pg-kpi-sub">Target: ${st.targets.sb}+</div>
            </div>
            <div class="pg-kpi">
              <div class="pg-kpi-label">Skill Average</div>
              <div class="pg-kpi-val" style="color:var(--sb-emerald);">${profile.hasSkills ? analysis.skillAvg.toFixed(2) : "API Off"}</div>
              <div class="pg-kpi-sub">Target: ${st.targets.sa}.0+</div>
            </div>
            <div class="pg-kpi">
              <div class="pg-kpi-label">Magical Power</div>
              <div class="pg-kpi-val" style="color:var(--sb-gold);">${analysis.mp} MP</div>
              <div class="pg-kpi-sub">Target: ${st.targets.mp}+ MP</div>
            </div>
            <div class="pg-kpi">
              <div class="pg-kpi-label">Est. Networth</div>
              <div class="pg-kpi-val" style="color:var(--sb-violet);">${pgCoins(analysis.networth)}</div>
              <div class="pg-kpi-sub">Target: ${pgCoins(st.targets.nw)}+</div>
            </div>
          </div>
          <div class="pg-bottleneck">
            <strong>Primary Focus (${pgEsc(bn.name)}):</strong>
            ${bn.key === "balanced"
              ? pgEsc(st.focus)
              : `Your <strong>${pgEsc(bn.name)}</strong> (${pgEsc(bn.current)}) is lagging behind your ${pgEsc(st.name)} target (${pgEsc(bn.target)}). ${pgEsc(st.focus)}`}
          </div>
        `;
      }

      let pgLastSteps = [];

      function renderNextStepsTab(profile, analysis) {
        const steps = buildPrioritySteps(profile, analysis);
        pgLastSteps = steps;
        const prioLabel = { critical: "Critical", high: "High Priority", medium: "Next Step", optimize: "Optimize" };
        const hasDailyFn = window.SBWidget?.bridge?.hasDailyTitle;
        return `
          <div style="font-size:0.73rem; color:var(--text-secondary); margin-bottom:8px;">
            Ranked actions calculated from your live Skills, MP, Slayers, Dungeons, Minions, Collections, Garden, Museum &amp; Rift (${steps.length} recommendations):
          </div>
          <div class="pg-list">
            ${steps.map((s, idx) => {
              const pinned = hasDailyFn ? hasDailyFn(s.title) : false;
              return `
              <div class="pg-card prio-${s.prio}">
                <div class="pg-card-head">
                  <div class="pg-card-title">${pgEsc(s.title)}</div>
                  <div class="pg-badges">
                    <span class="pg-badge cat">${pgEsc(s.cat)}</span>
                    <span class="pg-badge ${s.prio}">${prioLabel[s.prio] || s.prio}</span>
                  </div>
                </div>
                <div class="pg-card-why">${pgEsc(s.why)}</div>
                <div class="pg-card-action"><strong style="color:var(--sb-emerald);">Action:</strong> ${pgEsc(s.action)}</div>
                <div class="pg-cmd-row">
                  ${(s.commands || []).map((c) => `<button type="button" class="pg-cmd-btn" data-pg-copy="${pgEsc(c)}" title="Copy command">${pgEsc(c)}</button>`).join("")}
                  ${s.openSubtab ? `<button type="button" class="pg-cmd-btn pg-subtab-jump-btn" data-pg-open-subtab="${pgEsc(s.openSubtab)}">${pgEsc(s.openSubtabLabel || "Open Calculator")}</button>` : ""}
                  <button type="button" class="pg-pin-daily-btn ${pinned ? "pinned" : ""}" data-pg-pin-daily="${idx}" title="Pin this recommendation directly to your Daily checklist">${pinned ? "✓ In Dailies" : "+ Daily"}</button>
                </div>
              </div>`;
            }).join("")}
          </div>
        `;
      }

      function renderSkillsTab(profile, analysis) {
        const skills = (profile && profile.skills) || {};
        const hasSkills = !!(profile && profile.hasSkills);
        const avgTarget = analysis.stage.targets.sa;

        let items = SKILL_GUIDE.map((s) => {
          const cur = hasSkills ? Number((skills[s.key] && skills[s.key].level) || 0) : null;
          const nextMs = cur == null ? s.milestones[0] : (s.milestones.find((m) => cur < m) || s.max);
          const isMaxed = cur != null && cur >= s.max;
          const isLagging = cur != null && s.core && !isMaxed && cur < Math.max(15, avgTarget - 5);
          const pct = cur == null ? 0 : Math.min(100, Math.round((cur / nextMs) * 100));
          return { ...s, cur, nextMs, isMaxed, isLagging, pct };
        });

        if (pgSkillFilter === "lagging") items = items.filter((s) => s.isLagging || (!s.isMaxed && s.cur != null && s.cur < s.nextMs));
        if (pgSkillFilter === "maxed") items = items.filter((s) => s.isMaxed);

        return `
          <div class="pg-filter-row">
            <div class="pg-pill-group">
              <button type="button" class="pg-pill-btn ${pgSkillFilter === "all" ? "active" : ""}" data-pg-skill-filter="all">All Skills (${SKILL_GUIDE.length})</button>
              <button type="button" class="pg-pill-btn ${pgSkillFilter === "lagging" ? "active" : ""}" data-pg-skill-filter="lagging">Needs Work</button>
              <button type="button" class="pg-pill-btn ${pgSkillFilter === "maxed" ? "active" : ""}" data-pg-skill-filter="maxed">Maxed</button>
            </div>
            <span style="font-size:0.7rem; color:var(--text-muted);">${hasSkills ? "Sorted by live profile levels" : "Showing universal skill milestones"}</span>
          </div>
          ${items.length === 0 ? `<div class="pg-card" style="color:var(--text-secondary); font-size:0.76rem;">No skills match this filter.</div>` : `
            <div class="pg-skills-grid">
              ${items.map((s) => `
                <div class="pg-skill-card ${s.isMaxed ? "maxed" : s.isLagging ? "lagging" : ""}">
                  <div class="pg-card-head" style="margin-bottom:0;">
                    <div class="pg-card-title">${pgEsc(s.name)} ${!s.core ? `<span style="font-size:0.65rem; color:var(--text-muted); font-weight:600;">(Bonus)</span>` : ""}</div>
                    <div class="pg-badges">
                      ${s.isMaxed
                        ? `<span class="pg-badge done">Maxed (${s.cur}/${s.max})</span>`
                        : s.cur != null
                          ? `<span class="pg-badge ${s.isLagging ? "high" : "medium"}">Lvl ${s.cur} → ${s.nextMs}</span>`
                          : `<span class="pg-badge cat">Cap ${s.max}</span>`}
                    </div>
                  </div>
                  ${s.cur != null ? `
                    <div class="pg-bar-track"><div class="pg-bar-fill ${s.isMaxed ? "gold" : ""}" style="width:${s.pct}%;"></div></div>
                  ` : ""}
                  <div class="pg-milestones-row">
                    ${s.milestones.map((m) => {
                      const cls = s.cur == null ? "" : s.cur >= m ? "hit" : m === s.nextMs ? "next" : "";
                      return `<span class="pg-ms-chip ${cls}">Lvl ${m}</span>`;
                    }).join("")}
                  </div>
                  <div style="font-size:0.72rem; color:var(--text-secondary);">${pgEsc(s.why)}</div>
                  <div class="pg-card-action" style="margin-top:auto;">
                    <strong style="color:var(--sb-aqua);">Next:</strong> ${pgEsc(s.method(s.cur == null ? 0 : s.cur, analysis.isIronman))}
                  </div>
                  ${s.commands.length ? `
                    <div class="pg-cmd-row" style="margin-top:2px;">
                      ${s.commands.map((c) => `<button type="button" class="pg-cmd-btn" data-pg-copy="${pgEsc(c)}">${pgEsc(c)}</button>`).join("")}
                    </div>
                  ` : ""}
                </div>
              `).join("")}
            </div>
          `}
        `;
      }

      let pgMpMarketCache = null;
      let pgMpMarketLoading = false;

      function getAccessoryFamilyKey(id, name) {
        let base = String(id || name || "").toUpperCase().replace(/[^A-Z0-9_]/g, "_");
        base = base
          .replace(/_(TALISMAN|RING|ARTIFACT|RELIC|ORB|BADGE|CREST|PENDANT|CHARM|MEDALLION)$/, "")
          .replace(/_(COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC)$/, "")
          .replace(/_[1-9]$/, "");
        return base;
      }

      async function loadCoinsPerMpMarket(force = false) {
        if (pgMpMarketLoading) return;
        if (pgMpMarketCache && !force && (Date.now() - pgMpMarketCache.ts) < 300000) return;
        pgMpMarketLoading = true;
        try {
          const sharedCat = SB && typeof SB.ensureSharedItemCatalog === "function"
            ? await SB.ensureSharedItemCatalog()
            : null;
          const catalogAccessories = Array.isArray(sharedCat?.accessories) ? sharedCat.accessories : [];

          let recombCost = 8500000;
          try {
            const bzLite = SB && typeof SB.ensureSharedBazaarLite === "function"
              ? await SB.ensureSharedBazaarLite(Boolean(force))
              : null;
            if (bzLite?.RECOMBOBULATOR_3000?.buy > 0) {
              recombCost = bzLite.RECOMBOBULATOR_3000.buy;
            }
          } catch (_) {}

          let lbinByName = !force && typeof B.getAhLbinByName === "function" ? B.getAhLbinByName() : null;
          if (!lbinByName) {
            lbinByName = Object.create(null);
            try {
              const rAh = await fetch("/api/auctions");
              if (rAh.ok) {
                const ja = await rAh.json();
                const auList = ja?.auctions || [];
                for (const a of auList) {
                  if (!a || !a.bin) continue;
                  const price = Number(a.starting_bid || 0);
                  if (price <= 0) continue;
                  const clean = String(a.item_name || "").replace(/§[0-9a-fk-or]/gi, "").replace(/[✪✦⚚◆✿⬟]+/g, "").replace(/\s+/g, " ").trim().toLowerCase();
                  if (!clean) continue;
                  if (!lbinByName[clean] || price < lbinByName[clean]) lbinByName[clean] = price;
                }
              }
            } catch (_) {}
          }

          pgMpMarketCache = {
            ts: Date.now(),
            catalogAccessories,
            lbinByName,
            recombCost
          };
        } catch (_) {
        } finally {
          pgMpMarketLoading = false;
          if (pgActiveSubtab === "accessories") renderProgressionGuide();
        }
      }

      function computeCoinsPerMpUpgrades(profile) {
        if (!pgMpMarketCache) return null;
        const MP_BY_TIER = { COMMON: 3, UNCOMMON: 5, RARE: 8, EPIC: 12, LEGENDARY: 16, MYTHIC: 22, SPECIAL: 3, VERY_SPECIAL: 5 };
        const ownedItems = Array.isArray(profile?.accessories?.items) ? profile.accessories.items : [];
        const ownedIds = new Set(ownedItems.map((x) => String(x.id || "").toUpperCase()));
        const ownedFamilies = new Set(ownedItems.map((x) => getAccessoryFamilyKey(x.id, x.name)));

        const candidates = [];
        for (const it of pgMpMarketCache.catalogAccessories) {
          const upId = String(it.id).toUpperCase();
          if (ownedIds.has(upId)) continue;
          const fam = getAccessoryFamilyKey(upId, it.name);
          if (fam && ownedFamilies.has(fam)) continue;
          const tier = String(it.tier || "COMMON").toUpperCase();
          const mpGain = MP_BY_TIER[tier] || 3;
          const cleanName = String(it.name).replace(/§[0-9a-fk-or]/gi, "").trim();
          const price = pgMpMarketCache.lbinByName[cleanName.toLowerCase()];
          if (!price || price <= 0) continue;
          candidates.push({
            kind: "BUY",
            name: cleanName,
            tier,
            mpGain,
            cost: price,
            coinsPerMp: Math.round(price / mpGain),
            query: cleanName,
            market: "ah"
          });
        }

        const recombCost = pgMpMarketCache.recombCost || 8500000;
        for (const it of ownedItems) {
          if (it.recomb) continue;
          const t = String(it.rarity || "").toUpperCase();
          const mpGain = t === "LEGENDARY" ? 6 : t === "EPIC" ? 4 : 0;
          if (mpGain <= 0) continue;
          candidates.push({
            kind: "RECOMB",
            name: `${it.name} (Recombobulate)`,
            tier: t === "LEGENDARY" ? "MYTHIC" : "LEGENDARY",
            mpGain,
            cost: recombCost,
            coinsPerMp: Math.round(recombCost / mpGain),
            query: "Recombobulator 3000",
            market: "bz"
          });
        }

        candidates.sort((a, b) => a.coinsPerMp - b.coinsPerMp);
        return candidates.slice(0, 8);
      }

      function renderAccessoriesTab(profile, analysis) {
        const acc = (profile && profile.accessories) || {};
        const mp = analysis.mp;
        if (!pgMpMarketCache && !pgMpMarketLoading) {
          setTimeout(() => loadCoinsPerMpMarket(false), 10);
        }
        const mpUpgrades = computeCoinsPerMpUpgrades(profile);
        const nextTier = MP_TIERS.find((t) => mp < t.max) || MP_TIERS[MP_TIERS.length - 1];
        const tierPct = Math.min(100, Math.round(((mp - nextTier.min) / Math.max(1, nextTier.max - nextTier.min)) * 100));
        const rc = acc.rarityCounts || {};
        const tuning = acc.tuning || {};
        const accNw = Number((profile && profile.nwBreakdown && profile.nwBreakdown.accessories) || 0);
        const nwShare = analysis.networth > 0 ? ((accNw / analysis.networth) * 100).toFixed(1) : "0.0";

        const tuningEntries = Object.entries(tuning).filter(([, v]) => Number(v) > 0);

        return `
          <div class="pg-card" style="margin-bottom:10px;">
            <div class="pg-card-head">
              <div class="pg-card-title">Accessory Bag &amp; Magical Power Diagnostics</div>
              <span class="pg-badge ${mp >= analysis.stage.targets.mp ? "done" : "high"}">${mp} MP / ${nextTier.max} MP Tier</span>
            </div>
            <div class="pg-bar-track" style="margin:6px 0 8px;"><div class="pg-bar-fill gold" style="width:${Math.max(0, tierPct)}%;"></div></div>
            <div class="pg-kpi-grid" style="margin-bottom:6px;">
              <div class="pg-kpi">
                <div class="pg-kpi-label">Active Power</div>
                <div class="pg-kpi-val" style="text-transform:capitalize; color:${acc.selectedPower ? "var(--sb-aqua)" : "var(--sb-crimson)"};">${pgEsc(acc.selectedPower || "None")}</div>
                <div class="pg-kpi-sub">${acc.unlockedPowers || 0} stones unlocked</div>
              </div>
              <div class="pg-kpi">
                <div class="pg-kpi-label">Accessories</div>
                <div class="pg-kpi-val">${acc.count || 0}</div>
                <div class="pg-kpi-sub">${acc.bagUpgrades || 0} bag upgrades</div>
              </div>
              <div class="pg-kpi">
                <div class="pg-kpi-label">Accessory Value</div>
                <div class="pg-kpi-val" style="color:var(--sb-gold);">${pgCoins(accNw)}</div>
                <div class="pg-kpi-sub">${nwShare}% of networth (ideal 15–25%)</div>
              </div>
              <div class="pg-kpi">
                <div class="pg-kpi-label">Tuning Points</div>
                <div class="pg-kpi-val">${Math.floor(mp / 10)} pts</div>
                <div class="pg-kpi-sub">${tuningEntries.length ? tuningEntries.map(([k, v]) => k.replace(/_/g, " ") + ": " + v).join(", ") : "Set at Maxwell"}</div>
              </div>
            </div>
            ${Object.keys(rc).length ? `
              <div class="pg-rarity-row">
                ${["MYTHIC", "LEGENDARY", "EPIC", "RARE", "UNCOMMON", "COMMON", "SPECIAL"].filter((r) => rc[r]).map((r) => {
                  const st = RARITY_STYLE[r] || { color: "#cbd5e1", label: r };
                  return `<span class="pg-rarity-pill" style="color:${st.color}; border-color:${st.color}55;">${st.label}: ${rc[r]}</span>`;
                }).join("")}
              </div>
            ` : ""}
            <div class="pg-card-action" style="margin-top:8px;">
              <strong style="color:var(--sb-violet);">Recombobulator &amp; Tuning Rule of Thumb:</strong>
              Start Recombobulating <strong>Legendary</strong> accessories (+6 MP -> 22 MP) once missing talismans cost more than ~1.3M/MP (around 550–650 MP). Use Tuning Points to cap <strong>100% Crit Chance</strong> first, then hit Attack Speed breakpoints (<strong>54%</strong> / <strong>82%</strong> for bows / <strong>100%</strong> melee).
            </div>
          </div>

          <div class="pg-card" style="margin-bottom:10px;">
            <div class="pg-card-head">
              <div class="pg-card-title">Coins-per-MP Upgrade Planner (Live Market)</div>
              <button type="button" class="btn-xs" id="pgRefreshMpMarketBtn">${pgMpMarketLoading ? "Scanning..." : "↻ Scan Prices"}</button>
            </div>
            <div style="font-size:0.71rem; color:var(--text-secondary); margin-bottom:6px;">
              Ranks missing Auction House accessories &amp; Recombobulator 3000 upgrades by lowest <strong>Coins / +MP</strong>${Array.isArray(acc.items) && acc.items.length ? ` (${acc.items.length} bag items scanned)` : " (load profile for personalized filtering)"}.
            </div>
            ${pgMpMarketLoading && !mpUpgrades ? `
              <div style="font-size:0.73rem; color:var(--sb-aqua); padding:6px 0;">Scanning Hypixel Item Catalog &amp; live Lowest BIN auctions...</div>
            ` : mpUpgrades && mpUpgrades.length ? `
              <div style="display:flex; flex-direction:column; gap:5px;">
                ${mpUpgrades.map((u, idx) => {
                  const st = RARITY_STYLE[u.tier] || { color: "#cbd5e1", label: u.tier };
                  return `
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; padding:5px 7px; border-radius:7px; background:var(--bg-input); border:1px solid var(--border); font-size:0.72rem;">
                      <div style="min-width:0;">
                        <div style="font-weight:700; color:${st.color}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">#${idx + 1} ${pgEsc(u.name)}</div>
                        <div style="font-size:0.66rem; color:var(--text-muted);">${u.kind === "RECOMB" ? "Bazaar Recomb" : "AH Lowest BIN"}: <strong style="color:var(--text-secondary);">${pgCoins(u.cost)}</strong> • <strong style="color:var(--sb-green);">+${u.mpGain} MP</strong></div>
                      </div>
                      <div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
                        <span style="font-weight:800; color:var(--sb-gold);">${pgCoins(u.coinsPerMp)}/MP</span>
                        <button type="button" class="btn-xs" data-pg-mkt="${u.market}" data-pg-q="${pgEsc(u.query)}">${u.market === "bz" ? "BZ" : "AH"}</button>
                      </div>
                    </div>`;
                }).join("")}
              </div>
            ` : `
              <div style="font-size:0.72rem; color:var(--text-muted);">Click <strong>↻ Scan Prices</strong> to compare live Auction House Lowest BINs against your Talisman Bag.</div>
            `}
          </div>

          <div style="font-size:0.75rem; font-weight:700; color:var(--text-secondary); margin-bottom:6px;">Magical Power Milestone Ladder</div>
          <div class="pg-list">
            ${MP_TIERS.map((t) => {
              const cleared = profile && mp >= t.max;
              const isCurrent = profile && mp >= t.min && mp < t.max;
              const isNext = !cleared && !isCurrent && profile && mp < t.min && t === MP_TIERS.find((x) => mp < x.min);
              const cls = cleared ? "cleared" : isCurrent ? "current" : isNext ? "target" : "";
              const badge = cleared
                ? `<span class="pg-badge done">Cleared</span>`
                : isCurrent
                  ? `<span class="pg-badge optimize">Your Current Tier</span>`
                  : `<span class="pg-badge cat">${pgEsc(t.targetCount)}</span>`;
              return `
                <div class="pg-tier-card ${cls}">
                  <div class="pg-card-head">
                    <div class="pg-card-title">${pgEsc(t.label)}</div>
                    <div class="pg-badges">${badge}</div>
                  </div>
                  <div class="pg-card-why" style="margin-bottom:4px;"><strong style="color:var(--sb-aqua);">Power Stones:</strong> ${pgEsc(t.stones)}</div>
                  <div style="font-size:0.73rem; color:var(--text-primary);">${pgEsc(t.steps)}</div>
                </div>
              `;
            }).join("")}
          </div>
        `;
      }


      // =========================================================================
      // v4.6 CHEAPEST MINION SLOT UPGRADE CALCULATOR (LIVE BAZAAR + PROFILE SYNC)
      // =========================================================================
      const PG_MINION_THRESHOLDS = [0, 5, 15, 30, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 350, 400, 450, 500, 550, 600, 650, 700];
      const PG_ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

      // Normalized Hypixel API crafted_generators prefixes -> canonical minion ID
      const MINION_ID_ALIASES = {
        CAVE_SPIDER: "CAVESPIDER",
        CAVESPIDER: "CAVESPIDER",
        NETHER_WART: "NETHER_WARTS",
        NETHER_WARTS: "NETHER_WARTS",
        END_STONE: "ENDER_STONE",
        ENDER_STONE: "ENDER_STONE",
        COCOA_BEANS: "COCOA",
        COCOA: "COCOA",
        SUGARCANE: "SUGAR_CANE",
        SUGAR_CANE: "SUGAR_CANE",
        MAGMACUBE: "MAGMA_CUBE",
        MAGMA_CUBE: "MAGMA_CUBE",
        DARKOAK: "DARK_OAK",
        DARK_OAK: "DARK_OAK",
        HARDSTONE: "HARD_STONE",
        HARD_STONE: "HARD_STONE",
        REDSAND: "RED_SAND",
        RED_SAND: "RED_SAND"
      };

      // Friendly display names for Bazaar IDs (used in shopping cart & search jumps)
      const BZ_LABEL_OVERRIDES = {
        CARROT_ITEM: "Carrot",
        POTATO_ITEM: "Potato",
        "INK_SACK:3": "Cocoa Beans",
        "INK_SACK:4": "Lapis Lazuli",
        NETHER_STALK: "Nether Wart",
        ENCHANTED_NETHER_STALK: "Enchanted Nether Wart",
        MUTANT_NETHER_STALK: "Mutant Nether Wart",
        SULPHUR: "Gunpowder",
        "LOG": "Oak Wood",
        "LOG:1": "Spruce Wood",
        "LOG:2": "Birch Wood",
        "LOG:3": "Jungle Wood",
        "LOG_2": "Acacia Wood",
        "LOG_2:1": "Dark Oak Wood",
        "SAND:1": "Red Sand",
        MYCEL: "Mycelium",
        ENDER_STONE: "End Stone",
        ENCHANTED_ENDSTONE: "Enchanted End Stone",
        ENCHANTED_HUGE_MUSHROOM_2: "Enchanted Red Mushroom Block",
        ENCHANTED_HAY_BLOCK: "Enchanted Hay Bale",
        TIGHTLY_TIED_HAY_BALE: "Tightly-Tied Hay Bale",
        RAW_FISH: "Raw Cod",
        ENCHANTED_RAW_FISH: "Enchanted Raw Cod",
        ENCHANTED_COOKED_FISH: "Enchanted Cooked Cod",
        DERELICT_ASHE: "Derelict Ashe",
        YELLOW_FLOWER: "Dandelion",
        RED_ROSE: "Poppy"
      };

      // Fallback unit prices (coins) if a raw item is not listed on Bazaar (e.g., flowers/NPC mats)
      const BZ_FALLBACK_UNIT = {
        YELLOW_FLOWER: 25,
        RED_ROSE: 25,
        HAY_BLOCK: 22,
        MELON_BLOCK: 22,
        SNOW_BLOCK: 6,
        CRYSTALIZED_HEART: 650000
      };

      function formatBzMatName(bzId) {
        if (!bzId) return "Material";
        if (BZ_LABEL_OVERRIDES[bzId]) return BZ_LABEL_OVERRIDES[bzId];
        return String(bzId)
          .replace(/:.*$/, "")
          .toLowerCase()
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());
      }

      // Compact tier-builder helpers matching Hypixel SkyBlock 8-slot minion recipes
      // Each tier step returns { tier, mat, qty, extraCoins?, npcNote?, specialNote? }
      function buildStd11(raw, ench, block, opts = {}) {
        const start = opts.rawStart || 80;
        const r = opts.rawSeq || [start, start * 2, start * 4, 512];
        const tiers = [];
        let t = 1;
        for (const q of r) tiers.push({ tier: t++, mat: raw, qty: q });
        const enchSeq = opts.enchSeq || (block
          ? (t === 5 ? [8, 16, 32, 64, 128, 256] : [8, 16, 32, 64, 128, 256, 512])
          : [8, 16, 32, 64, 128, 256, 512]);
        for (const q of enchSeq) {
          if (t > 11) break;
          tiers.push({ tier: t++, mat: ench, qty: q });
        }
        if (block && t <= 11) {
          let bq = opts.blockStart || 8;
          while (t <= 11) {
            tiers.push({ tier: t++, mat: block, qty: bq });
            bq *= 2;
          }
        }
        if (opts.t12) {
          tiers.push(Object.assign({ tier: 12 }, opts.t12));
        }
        return tiers;
      }

      // Comprehensive 56-minion catalog across Farming, Mining, Combat, Foraging, Fishing & Slayer/Special
      const MINION_CATALOG = [
        // ---- FARMING ----
        {
          id: "WHEAT", name: "Wheat Minion", cat: "Farming",
          tiers: [
            { tier: 1, mat: "WHEAT", qty: 80 },
            { tier: 2, mat: "WHEAT", qty: 160 },
            { tier: 3, mat: "WHEAT", qty: 320 },
            { tier: 4, mat: "WHEAT", qty: 512 },
            { tier: 5, mat: "WHEAT", qty: 864 },   // 96 Hay Bales
            { tier: 6, mat: "WHEAT", qty: 1728 },  // 192 Hay Bales
            { tier: 7, mat: "WHEAT", qty: 3456 },  // 384 Hay Bales
            { tier: 8, mat: "WHEAT", qty: 4608 },  // 512 Hay Bales
            { tier: 9, mat: "ENCHANTED_HAY_BLOCK", qty: 8 },
            { tier: 10, mat: "ENCHANTED_HAY_BLOCK", qty: 16 },
            { tier: 11, mat: "ENCHANTED_HAY_BLOCK", qty: 32 },
            { tier: 12, mat: "ENCHANTED_HAY_BLOCK", qty: 64, npcNote: "Tony (+75 Pelts)" }
          ]
        },
        { id: "CARROT", name: "Carrot Minion", cat: "Farming", tiers: buildStd11("CARROT_ITEM", "ENCHANTED_CARROT", "ENCHANTED_GOLDEN_CARROT", { rawSeq: [128, 256, 512], enchSeq: [8, 16, 32, 64, 128, 256, 512], t12: { mat: "ENCHANTED_GOLDEN_CARROT", qty: 16, npcNote: "Tony (+75 Pelts)" } }) },
        { id: "POTATO", name: "Potato Minion", cat: "Farming", tiers: buildStd11("POTATO_ITEM", "ENCHANTED_POTATO", "ENCHANTED_BAKED_POTATO", { rawSeq: [128, 256, 512], enchSeq: [8, 16, 32, 64, 128, 256, 512], t12: { mat: "ENCHANTED_BAKED_POTATO", qty: 16, npcNote: "Tony (+75 Pelts)" } }) },
        { id: "PUMPKIN", name: "Pumpkin Minion", cat: "Farming", tiers: buildStd11("PUMPKIN", "ENCHANTED_PUMPKIN", "POLISHED_PUMPKIN", { t12: { mat: "POLISHED_PUMPKIN", qty: 16, npcNote: "Tony (+75 Pelts)" } }) },
        {
          id: "MELON", name: "Melon Minion", cat: "Farming",
          tiers: [
            { tier: 1, mat: "MELON", qty: 256 },
            { tier: 2, mat: "MELON", qty: 512 },
            { tier: 3, mat: "MELON", qty: 576 },
            { tier: 4, mat: "MELON", qty: 1152 },
            { tier: 5, mat: "ENCHANTED_MELON", qty: 8 },
            { tier: 6, mat: "ENCHANTED_MELON", qty: 16 },
            { tier: 7, mat: "ENCHANTED_MELON", qty: 32 },
            { tier: 8, mat: "ENCHANTED_MELON", qty: 64 },
            { tier: 9, mat: "ENCHANTED_MELON", qty: 128 },
            { tier: 10, mat: "ENCHANTED_MELON", qty: 256 },
            { tier: 11, mat: "ENCHANTED_MELON_BLOCK", qty: 8 },
            { tier: 12, mat: "ENCHANTED_MELON_BLOCK", qty: 16, npcNote: "Tony (+75 Pelts)" }
          ]
        },
        { id: "MUSHROOM", name: "Mushroom Minion", cat: "Farming", tiers: buildStd11("RED_MUSHROOM", "ENCHANTED_RED_MUSHROOM", "ENCHANTED_HUGE_MUSHROOM_2", { t12: { mat: "ENCHANTED_HUGE_MUSHROOM_2", qty: 16, npcNote: "Tony (+75 Pelts)" } }) },
        { id: "COCOA", name: "Cocoa Beans Minion", cat: "Farming", tiers: buildStd11("INK_SACK:3", "ENCHANTED_COCOA", "ENCHANTED_COOKIE", { t12: { mat: "ENCHANTED_COOKIE", qty: 16, npcNote: "Tony (+75 Pelts)" } }) },
        { id: "CACTUS", name: "Cactus Minion", cat: "Farming", tiers: buildStd11("CACTUS", "ENCHANTED_CACTUS_GREEN", "ENCHANTED_CACTUS", { rawSeq: [128, 256, 512], enchSeq: [8, 16, 32, 64, 128, 256, 512], t12: { mat: "ENCHANTED_CACTUS", qty: 16, npcNote: "Tony (+75 Pelts)" } }) },
        { id: "SUGAR_CANE", name: "Sugar Cane Minion", cat: "Farming", tiers: buildStd11("SUGAR_CANE", "ENCHANTED_SUGAR", "ENCHANTED_SUGAR_CANE", { rawSeq: [128, 256, 512], enchSeq: [8, 16, 32, 64, 128, 256, 512], t12: { mat: "ENCHANTED_SUGAR_CANE", qty: 16, npcNote: "Tony (+75 Pelts)" } }) },
        { id: "NETHER_WARTS", name: "Nether Wart Minion", cat: "Farming", tiers: buildStd11("NETHER_STALK", "ENCHANTED_NETHER_STALK", "MUTANT_NETHER_STALK", { t12: { mat: "MUTANT_NETHER_STALK", qty: 16, npcNote: "Tony (+75 Pelts)" } }) },
        { id: "COW", name: "Cow Minion", cat: "Farming", tiers: buildStd11("RAW_BEEF", "ENCHANTED_RAW_BEEF", null, { rawSeq: [64, 128, 256, 512], t12: { mat: "ENCHANTED_RAW_BEEF", qty: 1024, npcNote: "Tony (+75 Pelts)" } }) },
        { id: "PIG", name: "Pig Minion", cat: "Farming", tiers: buildStd11("PORK", "ENCHANTED_PORK", "ENCHANTED_GRILLED_PORK", { rawSeq: [64, 128, 256, 512], t12: { mat: "ENCHANTED_GRILLED_PORK", qty: 16, npcNote: "Tony (+75 Pelts)" } }) },
        { id: "CHICKEN", name: "Chicken Minion", cat: "Farming", tiers: buildStd11("RAW_CHICKEN", "ENCHANTED_RAW_CHICKEN", null, { rawSeq: [64, 128, 256, 512], t12: { mat: "ENCHANTED_RAW_CHICKEN", qty: 1024, npcNote: "Tony (+75 Pelts)" } }) },
        { id: "SHEEP", name: "Sheep Minion", cat: "Farming", tiers: buildStd11("MUTTON", "ENCHANTED_MUTTON", "ENCHANTED_COOKED_MUTTON", { rawSeq: [64, 128, 256, 512], t12: { mat: "ENCHANTED_COOKED_MUTTON", qty: 16, npcNote: "Tony (+75 Pelts)" } }) },
        { id: "RABBIT", name: "Rabbit Minion", cat: "Farming", tiers: buildStd11("RABBIT", "ENCHANTED_RABBIT", null, { rawSeq: [64, 128, 256, 512], t12: { mat: "ENCHANTED_RABBIT", qty: 1024, npcNote: "Tony (+75 Pelts)" } }) },

        // ---- MINING ----
        { id: "COBBLESTONE", name: "Cobblestone Minion", cat: "Mining", tiers: buildStd11("COBBLESTONE", "ENCHANTED_COBBLESTONE", null, { t12: { mat: "ENCHANTED_COBBLESTONE", qty: 1024, extraCoins: 2000000, npcNote: "Bulvar (+2M)" } }) },
        { id: "COAL", name: "Coal Minion", cat: "Mining", tiers: buildStd11("COAL", "ENCHANTED_COAL", "ENCHANTED_COAL_BLOCK", { t12: { mat: "ENCHANTED_COAL_BLOCK", qty: 16, extraCoins: 2000000, npcNote: "Bulvar (+2M)" } }) },
        { id: "IRON", name: "Iron Minion", cat: "Mining", tiers: buildStd11("IRON_INGOT", "ENCHANTED_IRON", "ENCHANTED_IRON_BLOCK", { t12: { mat: "ENCHANTED_IRON_BLOCK", qty: 16, extraCoins: 2000000, npcNote: "Bulvar (+2M)" } }) },
        { id: "GOLD", name: "Gold Minion", cat: "Mining", tiers: buildStd11("GOLD_INGOT", "ENCHANTED_GOLD", "ENCHANTED_GOLD_BLOCK", { t12: { mat: "ENCHANTED_GOLD_BLOCK", qty: 16, extraCoins: 2000000, npcNote: "Bulvar (+2M)" } }) },
        { id: "DIAMOND", name: "Diamond Minion", cat: "Mining", tiers: buildStd11("DIAMOND", "ENCHANTED_DIAMOND", "ENCHANTED_DIAMOND_BLOCK", { t12: { mat: "ENCHANTED_DIAMOND_BLOCK", qty: 16, extraCoins: 2000000, npcNote: "Bulvar (+2M)" } }) },
        { id: "LAPIS", name: "Lapis Minion", cat: "Mining", tiers: buildStd11("INK_SACK:4", "ENCHANTED_LAPIS_LAZULI", "ENCHANTED_LAPIS_LAZULI_BLOCK", { rawSeq: [128, 256, 512], enchSeq: [8, 16, 32, 64, 128, 256, 512], t12: { mat: "ENCHANTED_LAPIS_LAZULI_BLOCK", qty: 16, extraCoins: 2000000, npcNote: "Bulvar (+2M)" } }) },
        { id: "EMERALD", name: "Emerald Minion", cat: "Mining", tiers: buildStd11("EMERALD", "ENCHANTED_EMERALD", "ENCHANTED_EMERALD_BLOCK", { t12: { mat: "ENCHANTED_EMERALD_BLOCK", qty: 16, extraCoins: 2000000, npcNote: "Bulvar (+2M)" } }) },
        { id: "REDSTONE", name: "Redstone Minion", cat: "Mining", tiers: buildStd11("REDSTONE", "ENCHANTED_REDSTONE", "ENCHANTED_REDSTONE_BLOCK", { rawSeq: [128, 256, 512], enchSeq: [8, 16, 32, 64, 128, 256, 512], t12: { mat: "ENCHANTED_REDSTONE_BLOCK", qty: 16, extraCoins: 2000000, npcNote: "Bulvar (+2M)" } }) },
        { id: "QUARTZ", name: "Quartz Minion", cat: "Mining", tiers: buildStd11("QUARTZ", "ENCHANTED_QUARTZ", "ENCHANTED_QUARTZ_BLOCK", { t12: { mat: "ENCHANTED_QUARTZ_BLOCK", qty: 16, extraCoins: 2000000, npcNote: "Faction (+2M)" } }) },
        { id: "OBSIDIAN", name: "Obsidian Minion", cat: "Mining", tiers: buildStd11("OBSIDIAN", "ENCHANTED_OBSIDIAN", null, { t12: { mat: "ENCHANTED_OBSIDIAN", qty: 1024, extraCoins: 2000000, npcNote: "Bulvar (+2M)" } }) },
        { id: "GLOWSTONE", name: "Glowstone Minion", cat: "Mining", tiers: buildStd11("GLOWSTONE_DUST", "ENCHANTED_GLOWSTONE_DUST", "ENCHANTED_GLOWSTONE", { rawSeq: [128, 256, 512], enchSeq: [8, 16, 32, 64, 128, 256, 512], t12: { mat: "ENCHANTED_GLOWSTONE", qty: 16, extraCoins: 2000000, npcNote: "Faction (+2M)" } }) },
        { id: "GRAVEL", name: "Gravel Minion", cat: "Mining", tiers: buildStd11("FLINT", "ENCHANTED_FLINT", null) },
        { id: "ICE", name: "Ice Minion", cat: "Mining", tiers: buildStd11("ICE", "ENCHANTED_ICE", "ENCHANTED_PACKED_ICE", { t12: { mat: "ENCHANTED_PACKED_ICE", qty: 16, extraCoins: 2000000, npcNote: "Terry (+2M)" } }) },
        { id: "SAND", name: "Sand Minion", cat: "Mining", tiers: buildStd11("SAND", "ENCHANTED_SAND", null) },
        { id: "ENDER_STONE", name: "End Stone Minion", cat: "Mining", tiers: buildStd11("ENDER_STONE", "ENCHANTED_ENDSTONE", null) },
        { id: "MITHRIL", name: "Mithril Minion", cat: "Mining", tiers: buildStd11("MITHRIL_ORE", "ENCHANTED_MITHRIL", null, { t12: { mat: "REFINED_MITHRIL", qty: 32, extraCoins: 2000000, npcNote: "Bulvar (+2M)" } }) },
        { id: "HARD_STONE", name: "Hard Stone Minion", cat: "Mining", tiers: buildStd11("HARD_STONE", "ENCHANTED_HARD_STONE", "CONCENTRATED_STONE", { rawSeq: [128, 256, 512], enchSeq: [8, 16, 32, 64, 128, 256, 512], t12: { mat: "CONCENTRATED_STONE", qty: 16, extraCoins: 2000000, npcNote: "Bulvar (+2M)" } }) },
        { id: "MYCELIUM", name: "Mycelium Minion", cat: "Mining", tiers: buildStd11("MYCEL", "ENCHANTED_MYCELIUM", "ENCHANTED_MYCELIUM_CUBE", { t12: { mat: "ENCHANTED_MYCELIUM_CUBE", qty: 16, extraCoins: 2000000, npcNote: "Mage Rep (+2M)" } }) },
        { id: "RED_SAND", name: "Red Sand Minion", cat: "Mining", tiers: buildStd11("SAND:1", "ENCHANTED_RED_SAND", "ENCHANTED_RED_SAND_CUBE", { t12: { mat: "ENCHANTED_RED_SAND_CUBE", qty: 16, extraCoins: 2000000, npcNote: "Barb Rep (+2M)" } }) },

        // ---- COMBAT ----
        { id: "ZOMBIE", name: "Zombie Minion", cat: "Combat", tiers: buildStd11("ROTTEN_FLESH", "ENCHANTED_ROTTEN_FLESH", null) },
        { id: "SKELETON", name: "Skeleton Minion", cat: "Combat", tiers: buildStd11("BONE", "ENCHANTED_BONE", "ENCHANTED_BONE_BLOCK") },
        { id: "SPIDER", name: "Spider Minion", cat: "Combat", tiers: buildStd11("STRING", "ENCHANTED_STRING", null) },
        { id: "CAVESPIDER", name: "Cave Spider Minion", cat: "Combat", tiers: buildStd11("SPIDER_EYE", "ENCHANTED_SPIDER_EYE", "ENCHANTED_FERMENTED_SPIDER_EYE") },
        { id: "CREEPER", name: "Creeper Minion", cat: "Combat", tiers: buildStd11("SULPHUR", "ENCHANTED_GUNPOWDER", "ENCHANTED_FIREWORK_ROCKET", { enchSeq: [8, 16, 32, 64], blockStart: 8 }) },
        {
          id: "ENDERMAN", name: "Enderman Minion", cat: "Combat",
          tiers: [
            { tier: 1, mat: "ENDER_PEARL", qty: 64 },
            { tier: 2, mat: "ENDER_PEARL", qty: 128 },
            { tier: 3, mat: "ENCHANTED_ENDER_PEARL", qty: 8 },
            { tier: 4, mat: "ENCHANTED_ENDER_PEARL", qty: 16 },
            { tier: 5, mat: "ENCHANTED_ENDER_PEARL", qty: 32 },
            { tier: 6, mat: "ENCHANTED_ENDER_PEARL", qty: 64 },
            { tier: 7, mat: "ENCHANTED_ENDER_PEARL", qty: 128 },
            { tier: 8, mat: "ENCHANTED_EYE_OF_ENDER", qty: 8 },
            { tier: 9, mat: "ENCHANTED_EYE_OF_ENDER", qty: 16 },
            { tier: 10, mat: "ENCHANTED_EYE_OF_ENDER", qty: 32 },
            { tier: 11, mat: "ENCHANTED_EYE_OF_ENDER", qty: 64 }
          ]
        },
        { id: "GHAST", name: "Ghast Minion", cat: "Combat", tiers: buildStd11("GHAST_TEAR", "ENCHANTED_GHAST_TEAR", null, { rawSeq: [64, 128, 256, 512], t12: { mat: "ENCHANTED_GHAST_TEAR", qty: 1024, extraCoins: 2000000, npcNote: "Faction (+2M)" } }) },
        { id: "SLIME", name: "Slime Minion", cat: "Combat", tiers: buildStd11("SLIME_BALL", "ENCHANTED_SLIME_BALL", "ENCHANTED_SLIME_BLOCK") },
        { id: "BLAZE", name: "Blaze Minion", cat: "Combat", tiers: buildStd11("BLAZE_ROD", "ENCHANTED_BLAZE_POWDER", "ENCHANTED_BLAZE_ROD", { enchSeq: [8, 16, 32, 64, 128], blockStart: 8, t12: { mat: "ENCHANTED_BLAZE_ROD", qty: 32, extraCoins: 2000000, npcNote: "Faction (+2M)" } }) },
        { id: "MAGMA_CUBE", name: "Magma Cube Minion", cat: "Combat", tiers: buildStd11("MAGMA_CREAM", "ENCHANTED_MAGMA_CREAM", null, { t12: { mat: "WHIPPED_MAGMA_CREAM", qty: 16, extraCoins: 2000000, npcNote: "Faction (+2M)" } }) },

        // ---- FORAGING ----
        { id: "OAK", name: "Oak Minion", cat: "Foraging", tiers: buildStd11("LOG", "ENCHANTED_OAK_LOG", null) },
        { id: "SPRUCE", name: "Spruce Minion", cat: "Foraging", tiers: buildStd11("LOG:1", "ENCHANTED_SPRUCE_LOG", null) },
        { id: "BIRCH", name: "Birch Minion", cat: "Foraging", tiers: buildStd11("LOG:2", "ENCHANTED_BIRCH_LOG", null) },
        { id: "DARK_OAK", name: "Dark Oak Minion", cat: "Foraging", tiers: buildStd11("LOG_2:1", "ENCHANTED_DARK_OAK_LOG", null) },
        { id: "ACACIA", name: "Acacia Minion", cat: "Foraging", tiers: buildStd11("LOG_2", "ENCHANTED_ACACIA_LOG", null) },
        { id: "JUNGLE", name: "Jungle Minion", cat: "Foraging", tiers: buildStd11("LOG:3", "ENCHANTED_JUNGLE_LOG", null) },

        // ---- FISHING ----
        { id: "FISHING", name: "Fishing Minion", cat: "Fishing", tiers: buildStd11("RAW_FISH", "ENCHANTED_RAW_FISH", "ENCHANTED_COOKED_FISH", { rawSeq: [64, 128, 256, 512], enchSeq: [8, 16, 32, 64], blockStart: 8 }) },
        { id: "CLAY", name: "Clay Minion", cat: "Fishing", tiers: buildStd11("CLAY_BALL", "ENCHANTED_CLAY_BALL", null) },

        // ---- SLAYER & SPECIAL ----
        {
          id: "SNOW", name: "Snow Minion", cat: "Slayer/Special", special: true,
          tiers: [
            { tier: 1, mat: "SNOW_BLOCK", qty: 0, extraCoins: 250000, specialNote: "Gifts / Player Trade (~250K)" },
            { tier: 2, mat: "SNOW_BLOCK", qty: 32 },
            { tier: 3, mat: "SNOW_BLOCK", qty: 64 },
            { tier: 4, mat: "SNOW_BLOCK", qty: 128 },
            { tier: 5, mat: "SNOW_BLOCK", qty: 256 },
            { tier: 6, mat: "SNOW_BLOCK", qty: 512 },
            { tier: 7, mat: "ENCHANTED_SNOW_BLOCK", qty: 8 },
            { tier: 8, mat: "ENCHANTED_SNOW_BLOCK", qty: 16 },
            { tier: 9, mat: "ENCHANTED_SNOW_BLOCK", qty: 32 },
            { tier: 10, mat: "ENCHANTED_SNOW_BLOCK", qty: 64 },
            { tier: 11, mat: "ENCHANTED_SNOW_BLOCK", qty: 128 },
            { tier: 12, mat: "ENCHANTED_SNOW_BLOCK", qty: 256, npcNote: "Terry (+100 North Stars)" }
          ]
        },
        {
          id: "REVENANT", name: "Revenant Minion", cat: "Slayer/Special", special: true,
          tiers: buildStd11("REVENANT_FLESH", "REVENANT_VISCERA", null, {
            t12: { mat: "REVENANT_VISCERA", qty: 1024, extraCoins: 2000000, npcNote: "Bartender (+2M)" }
          }).map((step) => step.tier === 1 ? Object.assign({}, step, { extraCoins: 650000, specialNote: "Zombie Slayer 5 (+Crystallized Heart)" }) : step)
        },
        {
          id: "TARANTULA", name: "Tarantula Minion", cat: "Slayer/Special", special: true,
          tiers: buildStd11("TARANTULA_WEB", "TARANTULA_SILK", null).map((step) => step.tier === 1 ? Object.assign({}, step, { specialNote: "Spider Slayer 5 (+Spider Minion)" }) : step)
        },
        {
          id: "VOIDLING", name: "Voidling Minion", cat: "Slayer/Special", special: true,
          tiers: buildStd11("NULL_SPHERE", "NULL_OVOID", null).map((step) => step.tier === 1 ? Object.assign({}, step, { specialNote: "Enderman Slayer 5 (+Enderman Minion)" }) : step)
        },
        {
          id: "INFERNO", name: "Inferno Minion", cat: "Slayer/Special", special: true,
          tiers: buildStd11("DERELICT_ASHE", "MOLTEN_POWDER", null).map((step) => step.tier === 1 ? Object.assign({}, step, { specialNote: "Blaze Slayer 3 (+Blaze Minion)" }) : step)
        }
      ];

      function normalizeMinionGenKey(raw) {
        const s = String(raw || "").trim().toUpperCase();
        const m = s.match(/^([A-Z0-9_]+)_(\d+)$/);
        if (!m) return null;
        const base = MINION_ID_ALIASES[m[1]] || m[1];
        const tier = Number(m[2]);
        if (!Number.isFinite(tier) || tier < 1 || tier > 12) return null;
        return { id: base, tier, key: `${base}_${tier}` };
      }

      async function loadMinionBazaarPrices(force = false) {
        if (pgMinionBzLoading) return;
        if (pgMinionBzCache && !force && (Date.now() - pgMinionBzCache.ts) < 120000) return;
        pgMinionBzLoading = true;
        try {
          const bz = SB && typeof SB.ensureSharedBazaarLite === "function"
            ? await SB.ensureSharedBazaarLite(Boolean(force))
            : null;
          if (bz && Object.keys(bz).length > 0) {
            pgMinionBzCache = { ts: Date.now(), bz };
          }
        } catch (_) {
        } finally {
          pgMinionBzLoading = false;
          if (pgActiveSubtab === "minions") renderProgressionGuide();
        }
      }

      function getMinionBzUnitPrice(bzId, mode) {
        const bz = pgMinionBzCache?.bz;
        if (bz && bz[bzId]) {
          const entry = bz[bzId];
          const primary = mode === "sell" ? Number(entry.sell || 0) : Number(entry.buy || 0);
          const alt = mode === "sell" ? Number(entry.buy || 0) : Number(entry.sell || 0);
          if (primary > 0) return { price: primary, live: true };
          if (alt > 0) return { price: alt, live: true };
        }
        if (BZ_FALLBACK_UNIT[bzId]) return { price: BZ_FALLBACK_UNIT[bzId], live: false };
        return { price: 0, live: false };
      }

      function computeCheapestMinionUpgrades(profile) {
        const mn = profile?.minions || null;
        const hasExactGenerators = Array.isArray(mn?.craftedGenerators);
        const craftedSet = new Set();
        if (hasExactGenerators) {
          for (const raw of mn.craftedGenerators) {
            const parsed = normalizeMinionGenKey(raw);
            if (parsed) craftedSet.add(parsed.key);
          }
        }
        // Merge user's manual in-widget check-offs (keyed as "mn_done_<ID>_<TIER>")
        let manualDoneCount = 0;
        for (const [k, v] of Object.entries(pgChecks || {})) {
          if (v && k.startsWith("mn_done_")) {
            const genKey = k.slice("mn_done_".length);
            if (!craftedSet.has(genKey)) {
              craftedSet.add(genKey);
              manualDoneCount++;
            }
          }
        }

        const baseUniqueCrafts = hasExactGenerators
          ? Math.max(Number(mn.uniqueCrafts || 0), craftedSet.size)
          : (Number(mn?.uniqueCrafts || 0) + manualDoneCount);

        let calcBaseSlots = 5;
        let nextSlotReq = 0;
        for (let i = 1; i < PG_MINION_THRESHOLDS.length; i++) {
          if (baseUniqueCrafts >= PG_MINION_THRESHOLDS[i]) calcBaseSlots = 5 + i;
          else { nextSlotReq = PG_MINION_THRESHOLDS[i]; break; }
        }
        const craftsNeeded = nextSlotReq ? Math.max(0, nextSlotReq - baseUniqueCrafts) : 0;
        const communitySlots = Number(mn?.communitySlots || 0);
        const totalSlots = calcBaseSlots + communitySlots;

        // Build per-minion queues of uncrafted tiers in valid crafting sequence (lowest uncrafted tier first)
        const queues = [];
        for (const m of MINION_CATALOG) {
          if (m.special && !pgMinionIncludeSpecial) continue;
          if (pgMinionCatFilter !== "all" && m.cat !== pgMinionCatFilter) continue;

          const uncrafted = [];
          for (const step of m.tiers) {
            if (step.tier === 12 && !pgMinionIncludeT12) continue;
            const key = `${m.id}_${step.tier}`;
            if (craftedSet.has(key)) continue;

            const u = getMinionBzUnitPrice(step.mat, pgMinionPriceMode);
            const matCost = u.price * Number(step.qty || 0);
            const extraCoins = Number(step.extraCoins || 0);
            const totalCost = matCost + extraCoins;
            // Skip items with 0 price when Bazaar is loaded unless it's a known zero-qty trade item
            const priced = totalCost > 0 || !pgMinionBzCache;

            uncrafted.push({
              minionId: m.id,
              minionName: m.name,
              cat: m.cat,
              special: !!m.special,
              tier: step.tier,
              roman: PG_ROMAN[step.tier] || String(step.tier),
              genKey: key,
              matId: step.mat,
              matLabel: formatBzMatName(step.mat),
              qty: Number(step.qty || 0),
              unitPrice: u.price,
              livePrice: u.live,
              extraCoins,
              cost: totalCost,
              priced,
              npcNote: step.npcNote || "",
              specialNote: step.specialNote || ""
            });
          }
          if (uncrafted.length) queues.push({ idx: 0, items: uncrafted });
        }

        // Greedy valid-order merge: always pick the cheapest available NEXT uncrafted tier across all minions
        // (guarantees T1 is always scheduled before T2, T2 before T3, etc.)
        const ranked = [];
        let runningCost = 0;
        const maxSteps = 260;
        while (ranked.length < maxSteps) {
          let bestQ = null;
          let bestCost = Infinity;
          for (const q of queues) {
            if (q.idx >= q.items.length) continue;
            const cand = q.items[q.idx];
            const effCost = cand.priced ? cand.cost : Number.MAX_SAFE_INTEGER;
            if (effCost < bestCost) {
              bestCost = effCost;
              bestQ = q;
            }
          }
          if (!bestQ) break;
          const chosen = bestQ.items[bestQ.idx++];
          runningCost += chosen.cost;
          ranked.push(Object.assign({}, chosen, {
            rank: ranked.length + 1,
            cumulativeCost: runningCost,
            inNextSlotBundle: craftsNeeded > 0 && ranked.length < craftsNeeded
          }));
        }

        const bundleCount = craftsNeeded > 0 ? Math.min(craftsNeeded, ranked.length) : 0;
        const nextSlotBundle = ranked.slice(0, bundleCount);
        const nextSlotCost = nextSlotBundle.reduce((s, x) => s + x.cost, 0);

        // Grouped summary for Next Slot Bundle (or top 20 if maxed / no profile)
        const groupSource = nextSlotBundle.length ? nextSlotBundle : ranked.slice(0, 20);
        const groupedMap = new Map();
        const shoppingCartMap = new Map();
        let totalExtraCoins = 0;
        const npcNotes = [];

        for (const item of groupSource) {
          if (!groupedMap.has(item.minionId)) {
            groupedMap.set(item.minionId, {
              minionId: item.minionId,
              minionName: item.minionName,
              cat: item.cat,
              fromTier: item.tier,
              toTier: item.tier,
              tiers: [],
              totalCost: 0,
              mats: new Map()
            });
          }
          const g = groupedMap.get(item.minionId);
          g.fromTier = Math.min(g.fromTier, item.tier);
          g.toTier = Math.max(g.toTier, item.tier);
          g.tiers.push(item);
          g.totalCost += item.cost;
          if (item.qty > 0) {
            const cur = g.mats.get(item.matId) || { matId: item.matId, label: item.matLabel, qty: 0, cost: 0 };
            cur.qty += item.qty;
            cur.cost += item.unitPrice * item.qty;
            g.mats.set(item.matId, cur);

            const sc = shoppingCartMap.get(item.matId) || { matId: item.matId, label: item.matLabel, qty: 0, cost: 0 };
            sc.qty += item.qty;
            sc.cost += item.unitPrice * item.qty;
            shoppingCartMap.set(item.matId, sc);
          }
          if (item.extraCoins > 0) totalExtraCoins += item.extraCoins;
          if (item.npcNote) npcNotes.push(`${item.minionName} ${item.roman}: ${item.npcNote}`);
        }

        const groupedList = Array.from(groupedMap.values()).sort((a, b) => a.totalCost - b.totalCost);
        const shoppingCart = Array.from(shoppingCartMap.values()).sort((a, b) => b.cost - a.cost);

        return {
          hasProfile: !!profile,
          hasExactGenerators,
          manualDoneCount,
          uniqueCrafts: baseUniqueCrafts,
          baseSlots: calcBaseSlots,
          communitySlots,
          totalSlots,
          nextSlotReq,
          craftsNeeded,
          nextSlotCost,
          ranked,
          groupedList,
          shoppingCart,
          totalExtraCoins,
          npcNotes
        };
      }

      function renderMinionSlotsTab(profile, analysis) {
        if (!pgMinionBzCache && !pgMinionBzLoading) {
          setTimeout(() => loadMinionBazaarPrices(false), 0);
        }
        const calc = computeCheapestMinionUpgrades(profile);
        const hasLiveBz = !!(pgMinionBzCache && pgMinionBzCache.bz && Object.keys(pgMinionBzCache.bz).length > 0);
        const bzAgeMin = pgMinionBzCache ? Math.max(0, Math.round((Date.now() - pgMinionBzCache.ts) / 60000)) : null;
        const cats = ["all", "Farming", "Mining", "Combat", "Foraging", "Fishing", "Slayer/Special"];
        const visibleSteps = pgMinionShowAll ? calc.ranked : calc.ranked.slice(0, 40);
        const pctNext = calc.nextSlotReq > 0
          ? Math.min(100, Math.round((calc.uniqueCrafts / calc.nextSlotReq) * 100))
          : 100;

        return `
          ${calc.hasProfile && !calc.hasExactGenerators ? `
            <div class="pg-mn-notice">
              <div>
                <strong style="color:var(--sb-gold);">Cached v4.5 Profile Detected:</strong>
                Per-minion tier history wasn't saved yet. Click <strong>Refresh</strong> in <strong>Daily &amp; Profile</strong> once to sync your exact crafted minions (showing all tiers from I until synced).
              </div>
              <button type="button" class="btn-xs" data-pg-go-profile="1" style="border-color:var(--sb-gold); color:var(--sb-gold); flex-shrink:0;">Go to Profile</button>
            </div>
          ` : ""}

          <div class="pg-card" style="margin-bottom:10px;">
            <div class="pg-card-head">
              <div class="pg-card-title">🤖 Cheapest Minion Slot Upgrade Calculator</div>
              <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                <span class="pg-badge ${hasLiveBz ? "done" : "cat"}">${hasLiveBz ? `Live BZ${bzAgeMin ? ` · ${bzAgeMin}m` : ""}` : (pgMinionBzLoading ? "Syncing BZ..." : "Offline Est.")}</span>
                <button type="button" class="btn-xs" id="pgRefreshMinionBzBtn">${pgMinionBzLoading ? "Scanning..." : "↻ Refresh Bazaar"}</button>
              </div>
            </div>

            <div class="pg-kpi-grid" style="margin-top:6px;">
              <div class="pg-kpi">
                <div class="pg-kpi-label">Minion Slots</div>
                <div class="pg-kpi-val" style="color:var(--sb-aqua);">${calc.totalSlots} <span style="font-size:0.68rem; font-weight:600; color:var(--text-secondary);">(${calc.baseSlots}+${calc.communitySlots})</span></div>
                <div class="pg-kpi-sub">${calc.communitySlots < 5 ? `${5 - calc.communitySlots} free Elizabeth left` : "Elizabeth slots maxed"}</div>
              </div>
              <div class="pg-kpi">
                <div class="pg-kpi-label">Unique Crafts</div>
                <div class="pg-kpi-val">${calc.uniqueCrafts}${calc.nextSlotReq ? ` / ${calc.nextSlotReq}` : ""}</div>
                <div class="pg-kpi-sub">${calc.craftsNeeded > 0 ? `${calc.craftsNeeded} more for Slot #${calc.totalSlots + 1}` : "Base slot cap reached"}</div>
              </div>
              <div class="pg-kpi">
                <div class="pg-kpi-label">Next Slot Cost</div>
                <div class="pg-kpi-val" style="color:var(--sb-gold);">${hasLiveBz ? (calc.craftsNeeded > 0 ? pgCoins(calc.nextSlotCost) : "Maxed") : (pgMinionBzLoading ? "..." : "Scan BZ")}</div>
                <div class="pg-kpi-sub">${pgMinionPriceMode === "buy" ? "Bazaar Insta-Buy" : "Bazaar Buy Order"}</div>
              </div>
              <div class="pg-kpi">
                <div class="pg-kpi-label">Cheapest Craft</div>
                <div class="pg-kpi-val" style="color:var(--sb-emerald);">${calc.ranked.length && hasLiveBz ? pgCoins(calc.ranked[0].cost) : "—"}</div>
                <div class="pg-kpi-sub">${calc.ranked.length ? `${pgEsc(calc.ranked[0].minionName.replace(" Minion", ""))} ${calc.ranked[0].roman}` : "All filtered crafted"}</div>
              </div>
            </div>

            ${calc.nextSlotReq > 0 ? `
              <div class="pg-mn-progress-wrap">
                <div class="pg-bar-track" style="height:6px; margin-top:8px;">
                  <div class="pg-bar-fill gold" style="width:${pctNext}%;"></div>
                </div>
                <div style="display:flex; justify-content:space-between; font-size:0.66rem; color:var(--text-muted); margin-top:3px;">
                  <span>Progress to Base Slot #${calc.baseSlots + 1} (${calc.uniqueCrafts}/${calc.nextSlotReq})</span>
                  <span>${calc.manualDoneCount > 0 ? `+${calc.manualDoneCount} checked off · ` : ""}${pctNext}%</span>
                </div>
              </div>
            ` : ""}

            <div class="pg-mn-controls">
              <div class="pg-pill-group">
                <button type="button" class="pg-pill-btn ${pgMinionPriceMode === "buy" ? "active" : ""}" data-pg-mn-price="buy" title="Use Bazaar Instant Buy price">Insta-Buy</button>
                <button type="button" class="pg-pill-btn ${pgMinionPriceMode === "sell" ? "active" : ""}" data-pg-mn-price="sell" title="Use Bazaar Buy Order price (cheaper)">Buy Order</button>
              </div>
              <div class="pg-pill-group">
                <button type="button" class="pg-pill-btn ${pgMinionViewMode === "steps" ? "active" : ""}" data-pg-mn-view="steps">Step-by-Step</button>
                <button type="button" class="pg-pill-btn ${pgMinionViewMode === "grouped" ? "active" : ""}" data-pg-mn-view="grouped">Shopping List</button>
              </div>
              <label class="pg-mn-toggle">
                <input type="checkbox" id="pgMnT12Toggle" ${pgMinionIncludeT12 ? "checked" : ""} />
                <span>Include T12 (NPC/Pelts)</span>
              </label>
              <label class="pg-mn-toggle">
                <input type="checkbox" id="pgMnSpecialToggle" ${pgMinionIncludeSpecial ? "checked" : ""} />
                <span>Include Slayer/Special</span>
              </label>
              ${calc.manualDoneCount > 0 ? `<button type="button" class="btn-xs" id="pgMnResetDoneBtn" title="Clear manual check-offs">Reset Checked (${calc.manualDoneCount})</button>` : ""}
            </div>

            <div class="pg-pill-group" style="margin-top:6px;">
              ${cats.map((c) => `
                <button type="button" class="pg-pill-btn ${pgMinionCatFilter === c ? "active" : ""}" data-pg-mn-cat="${pgEsc(c)}">${c === "all" ? "All Categories" : pgEsc(c)}</button>
              `).join("")}
            </div>
          </div>

          ${pgMinionBzLoading && !hasLiveBz ? `
            <div class="pg-card" style="font-size:0.74rem; color:var(--sb-aqua);">
              Loading live Hypixel Bazaar prices to rank your cheapest minion crafts...
            </div>
          ` : !calc.ranked.length ? `
            <div class="pg-card" style="font-size:0.74rem; color:var(--text-secondary);">
              No uncrafted minion upgrades match your current filters. Try enabling <strong>Include T12</strong> or <strong>Include Slayer/Special</strong>, or switch to <strong>All Categories</strong>.
            </div>
          ` : pgMinionViewMode === "grouped" ? `
            <div class="pg-card" style="margin-bottom:10px;">
              <div class="pg-card-head">
                <div class="pg-card-title">🛒 Next Slot Shopping Cart (${calc.craftsNeeded > 0 ? `Cheapest ${Math.min(calc.craftsNeeded, calc.ranked.length)} Crafts` : "Top 20 Cheapest Crafts"})</div>
                <span class="pg-badge high">${pgCoins(calc.craftsNeeded > 0 ? calc.nextSlotCost : calc.ranked.slice(0, 20).reduce((s, x) => s + x.cost, 0))} total</span>
              </div>
              <div style="font-size:0.7rem; color:var(--text-secondary); margin:3px 0 7px;">
                Exact materials to buy on Bazaar to unlock your next minion slot at minimum cost${calc.totalExtraCoins > 0 ? ` (includes ${pgCoins(calc.totalExtraCoins)} NPC/extra coins)` : ""}.
              </div>
              <div class="pg-mn-cart-grid">
                ${calc.shoppingCart.map((sc) => `
                  <div class="pg-mn-cart-item">
                    <div style="min-width:0;">
                      <div style="font-weight:700; color:var(--text-primary); font-size:0.72rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${sc.qty.toLocaleString()}× ${pgEsc(sc.label)}</div>
                      <div style="font-size:0.65rem; color:var(--sb-gold); font-weight:700;">${pgCoins(sc.cost)}</div>
                    </div>
                    <button type="button" class="btn-xs" data-pg-mkt="bz" data-pg-q="${pgEsc(sc.label)}" title="Open in Bazaar tab">BZ</button>
                  </div>
                `).join("")}
              </div>
            </div>

            <div class="pg-list">
              ${calc.groupedList.map((g) => {
                const rangeLabel = g.fromTier === g.toTier
                  ? `Tier ${PG_ROMAN[g.fromTier]}`
                  : `Tier ${PG_ROMAN[g.fromTier]} → ${PG_ROMAN[g.toTier]}`;
                const matSummary = Array.from(g.mats.values()).map((m) => `${m.qty.toLocaleString()}× ${m.label}`).join(" + ");
                const firstMat = Array.from(g.mats.values())[0];
                return `
                  <div class="pg-mn-row next-bundle">
                    <div class="pg-mn-left">
                      <div class="pg-mn-title">
                        <span>${pgEsc(g.minionName)}</span>
                        <span class="pg-mn-tier-pill">${rangeLabel}</span>
                        <span class="pg-badge done">+${g.tiers.length} craft${g.tiers.length > 1 ? "s" : ""}</span>
                        <span class="pg-badge cat">${pgEsc(g.cat)}</span>
                      </div>
                      <div class="pg-mn-sub">${pgEsc(matSummary || "Special / Trade craft")}</div>
                    </div>
                    <div class="pg-mn-right">
                      <div style="text-align:right;">
                        <div class="pg-mn-cost">${pgCoins(g.totalCost)}</div>
                        <div class="pg-mn-cum">${pgCoins(g.totalCost / g.tiers.length)}/craft</div>
                      </div>
                      ${firstMat ? `<button type="button" class="btn-xs" data-pg-mkt="bz" data-pg-q="${pgEsc(firstMat.label)}">BZ</button>` : ""}
                    </div>
                  </div>`;
              }).join("")}
            </div>
          ` : `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:6px; font-size:0.71rem; color:var(--text-secondary);">
              <span>Showing <strong>${visibleSteps.length}</strong> of <strong>${calc.ranked.length}</strong> cheapest valid upgrades${calc.craftsNeeded > 0 ? ` — gold-bordered rows unlock <strong>Slot #${calc.totalSlots + 1}</strong>` : ""}. Check boxes as you craft!</span>
              ${calc.ranked.length > 40 ? `<button type="button" class="btn-xs" id="pgMnShowAllBtn">${pgMinionShowAll ? "Show Top 40" : `Show All (${calc.ranked.length})`}</button>` : ""}
            </div>
            <div class="pg-list">
              ${visibleSteps.map((u) => {
                const matText = u.qty > 0
                  ? `${u.qty.toLocaleString()}× ${u.matLabel}${u.extraCoins > 0 ? ` + ${pgCoins(u.extraCoins)}` : ""}`
                  : (u.specialNote || "Special / Trade");
                return `
                  <div class="pg-mn-row ${u.inNextSlotBundle ? "next-bundle" : ""}">
                    <label class="pg-mn-check" title="Mark crafted (updates remaining slots live)">
                      <input type="checkbox" data-pg-mn-done="${pgEsc(u.genKey)}" />
                    </label>
                    <div class="pg-mn-left">
                      <div class="pg-mn-title">
                        <span class="pg-mn-rank">#${u.rank}</span>
                        <span>${pgEsc(u.minionName)}</span>
                        <span class="pg-mn-tier-pill">Tier ${pgEsc(u.roman)}</span>
                        ${u.inNextSlotBundle ? `<span class="pg-badge high">★ NEXT SLOT</span>` : ""}
                        <span class="pg-badge cat">${pgEsc(u.cat)}</span>
                        ${u.npcNote ? `<span class="pg-badge optimize">${pgEsc(u.npcNote)}</span>` : ""}
                        ${u.specialNote && u.qty > 0 ? `<span class="pg-badge medium">${pgEsc(u.specialNote)}</span>` : ""}
                      </div>
                      <div class="pg-mn-sub">
                        Needs <strong>${pgEsc(matText)}</strong>${u.unitPrice > 0 ? ` · ${pgCoins(u.unitPrice)} ea` : ""}
                      </div>
                    </div>
                    <div class="pg-mn-right">
                      <div style="text-align:right;">
                        <div class="pg-mn-cost">${u.priced ? pgCoins(u.cost) : "—"}</div>
                        <div class="pg-mn-cum" title="Cumulative cost through rank #${u.rank}">Σ ${pgCoins(u.cumulativeCost)}</div>
                      </div>
                      ${u.qty > 0 ? `
                        <button type="button" class="btn-xs" data-pg-mkt="bz" data-pg-q="${pgEsc(u.matLabel)}" title="Search ${pgEsc(u.matLabel)} in Bazaar">BZ</button>
                        <button type="button" class="btn-xs" data-pg-copy="/bz ${pgEsc(u.matLabel)}" title="Copy /bz command">/bz</button>
                      ` : ""}
                    </div>
                  </div>`;
              }).join("")}
            </div>
          `}
        `;
      }

      function renderCollectionsRecTab(profile, analysis) {
        const data = computeCollectionRecommendations(profile, analysis);
        const prioLabel = { critical: "Critical", high: "High Priority", medium: "Next Step", optimize: "Optimize" };
        const hasDailyFn = window.SBWidget?.bridge?.hasDailyTitle;
        const cats = ["all", ...PG_COL_CAT_ORDER.filter((k) => data.hasDetailed ? !!data.catSummary[k] : k !== "BOSS")];

        let list = data.recs.slice();
        if (pgColCatFilter !== "all") {
          list = list.filter((r) => r.cat === pgColCatFilter);
        }
        const q = (pgColQuery || "").trim().toLowerCase();
        if (q) {
          list = list.filter((r) => `${r.name} ${r.id} ${r.catLabel} ${r.reasonTag} ${r.why} ${r.action}`.toLowerCase().includes(q));
        }

        if (pgColMode === "unlocks") {
          list = list.filter((r) => r.isKeyUnlock);
          list.sort((a, b) => (b.score - a.score) || a.name.localeCompare(b.name));
        } else if (pgColMode === "quick") {
          list.sort((a, b) => (b.pctNext - a.pctNext) || (a.remNext - b.remNext) || (b.score - a.score));
        } else if (pgColMode === "easy_max") {
          list = list.filter((r) => r.cat !== "BOSS");
          list.sort((a, b) => {
            const aKnown = a.remMax > 0 ? a.remMax : 9e12;
            const bKnown = b.remMax > 0 ? b.remMax : 9e12;
            return (aKnown - bKnown) || (a.tiersLeft - b.tiersLeft) || (b.score - a.score);
          });
        } else {
          list.sort((a, b) => (b.score - a.score) || (b.pctNext - a.pctNext) || a.name.localeCompare(b.name));
        }

        pgLastColRecs = list;
        const visible = pgColShowAll ? list : list.slice(0, 20);
        const pctMaxed = data.total > 0 ? Math.round((data.maxed / data.total) * 100) : 0;
        const topPick = data.recs[0] || null;

        const catStripHtml = data.hasDetailed ? `
          <div class="pg-col-cat-strip">
            ${PG_COL_CAT_ORDER.filter((k) => data.catSummary[k]).map((k) => {
              const cs = data.catSummary[k];
              const isAct = pgColCatFilter === k;
              return `
                <button type="button" class="pg-col-cat-chip ${isAct ? "active" : ""}" data-pg-col-cat="${pgEsc(k)}" style="--pg-col-c:${cs.color};" title="Filter to ${pgEsc(cs.label)} collections">
                  <span class="pg-col-cat-chip-head"><span>${cs.icon} ${pgEsc(cs.label)}</span><strong>${cs.maxed}/${cs.total}</strong></span>
                  <span class="pg-bar-track" style="height:4px; margin-top:4px;"><span class="pg-bar-fill" style="width:${cs.pctMaxed}%; background:${cs.color};"></span></span>
                </button>`;
            }).join("")}
          </div>
        ` : "";

        return `
          ${data.hasProfile && !data.hasDetailed ? `
            <div class="pg-mn-notice">
              <div>
                <strong style="color:var(--sb-gold);">${data.apiAvailable ? "Cached Pre-v4.9 Profile Detected:" : "Collection API Disabled:"}</strong>
                ${data.apiAvailable
                  ? "Click <strong>↻ Refresh</strong> in <strong>Profile</strong> once to sync all per-category collections for exact tier-by-tier recommendations (showing key unlock roadmap until synced)."
                  : "Enable <strong>Collection API</strong> in SkyBlock Settings and refresh your profile for live collection recommendations (showing key unlock roadmap)."}
              </div>
              <button type="button" class="btn-xs" data-pg-go-profile="1" style="border-color:var(--sb-gold); color:var(--sb-gold); flex-shrink:0;">Go to Profile</button>
            </div>
          ` : ""}

          <div class="pg-card" style="margin-bottom:10px;">
            <div class="pg-card-head">
              <div class="pg-card-title">📦 Collection Progress Recommendation System</div>
              <span class="pg-badge ${data.hasDetailed ? "done" : "cat"}">${data.hasDetailed ? "Live Profile Synced" : "Roadmap Mode"}</span>
            </div>

            <div class="pg-kpi-grid" style="margin-top:6px;">
              <div class="pg-kpi">
                <div class="pg-kpi-label">Collections Maxed</div>
                <div class="pg-kpi-val" style="color:var(--sb-gold);">${data.total > 0 ? `${data.maxed} / ${data.total}` : "—"}</div>
                <div class="pg-kpi-sub">${data.total > 0 ? `${pctMaxed}% complete • ${data.unlocked} unlocked` : "Sync profile to track"}</div>
              </div>
              <div class="pg-kpi">
                <div class="pg-kpi-label">Tiers Unlocked</div>
                <div class="pg-kpi-val" style="color:var(--sb-aqua);">${data.tiersTotal > 0 ? `${data.tiersDone} / ${data.tiersTotal}` : "—"}</div>
                <div class="pg-kpi-sub">${data.tiersTotal > 0 ? `${Math.round((data.tiersDone / data.tiersTotal) * 100)}% of all tiers` : "Per-tier sync needed"}</div>
              </div>
              <div class="pg-kpi">
                <div class="pg-kpi-label">Available SB XP</div>
                <div class="pg-kpi-val" style="color:var(--sb-emerald);">${data.tiersTotal > 0 ? `+${data.sbXpLeft.toLocaleString()}` : "—"}</div>
                <div class="pg-kpi-sub">${data.tiersTotal > 0 ? `≈ +${(data.sbXpLeft / 100).toFixed(1)} SkyBlock Lvls` : "4 XP per collection tier"}</div>
              </div>
              <div class="pg-kpi">
                <div class="pg-kpi-label">Top Priority</div>
                <div class="pg-kpi-val" style="color:var(--sb-violet); font-size:0.84rem;">${topPick ? pgEsc(topPick.name) : "All Maxed!"}</div>
                <div class="pg-kpi-sub">${topPick ? `${pgColRoman(topPick.tier)} → ${pgColRoman(topPick.targetTier)} (${pgEsc(topPick.reasonTag)})` : "100% Collections Complete"}</div>
              </div>
            </div>

            ${catStripHtml}

            <div class="pg-mn-controls" style="margin-top:8px;">
              <div class="pg-pill-group">
                <button type="button" class="pg-pill-btn ${pgColMode === "smart" ? "active" : ""}" data-pg-col-mode="smart">★ Smart Priority</button>
                <button type="button" class="pg-pill-btn ${pgColMode === "unlocks" ? "active" : ""}" data-pg-col-mode="unlocks">🔑 Key Unlocks</button>
                <button type="button" class="pg-pill-btn ${pgColMode === "quick" ? "active" : ""}" data-pg-col-mode="quick">⚡ Closest Tier</button>
                <button type="button" class="pg-pill-btn ${pgColMode === "easy_max" ? "active" : ""}" data-pg-col-mode="easy_max">💎 Easiest to Max</button>
              </div>
              <input type="text" id="pgColSearchInput" class="input-field pg-col-search" value="${pgEsc(pgColQuery)}" placeholder="Filter collection or unlock..." />
            </div>

            <div class="pg-pill-group" style="margin-top:6px;">
              ${cats.map((c) => {
                const lbl = c === "all" ? "All Categories" : `${PG_COL_CAT_META[c]?.icon || ""} ${PG_COL_CAT_META[c]?.label || c}`;
                return `<button type="button" class="pg-pill-btn ${pgColCatFilter === c ? "active" : ""}" data-pg-col-cat="${pgEsc(c)}">${pgEsc(lbl)}</button>`;
              }).join("")}
            </div>
          </div>

          ${visible.length === 0 ? `
            <div class="pg-card" style="font-size:0.76rem; color:var(--text-secondary);">
              ${data.recs.length === 0 ? "🎉 All tracked collections are maxed!" : "No collection recommendations match your current filter."}
            </div>
          ` : `
            <div style="font-size:0.72rem; color:var(--text-secondary); margin-bottom:7px;">
              Showing ${visible.length} of ${list.length} recommended collections (${pgColMode === "smart" ? "ranked by utility unlocks, stage fit & quick SB XP" : pgColMode === "unlocks" ? "critical & high-impact gameplay unlocks" : pgColMode === "quick" ? "closest to reaching their next tier" : "lowest remaining items to fully max"}):
            </div>
            <div class="pg-list">
              ${visible.map((r, idx) => {
                const stepTitle = `Push ${r.name} Collection (${pgColRoman(r.tier)} → ${pgColRoman(r.targetTier)})`;
                const pinned = hasDailyFn ? hasDailyFn(stepTitle) : false;
                const unitStr = r.cat === "BOSS" ? " runs" : "";
                return `
                  <div class="pg-card prio-${r.prio}">
                    <div class="pg-card-head">
                      <div class="pg-card-title">
                        ${PG_COL_CAT_META[r.cat]?.icon || "📦"} ${pgEsc(r.name)}
                        <span style="font-size:0.7rem; color:var(--sb-aqua); font-weight:700; margin-left:4px;">Tier ${pgColRoman(r.tier)} → ${pgColRoman(r.targetTier)}</span>
                        ${r.targetTier < r.maxTier ? `<span style="font-size:0.64rem; color:var(--text-muted); font-weight:600;"> (Max ${pgColRoman(r.maxTier)})</span>` : ""}
                      </div>
                      <div class="pg-badges">
                        <span class="pg-badge cat">${pgEsc(r.catLabel)}</span>
                        <span class="pg-badge pg-col-reason">${pgEsc(r.reasonTag)}</span>
                        <span class="pg-badge ${r.prio}">${prioLabel[r.prio] || r.prio}</span>
                      </div>
                    </div>
                    ${data.hasDetailed && r.nextReq > 0 ? `
                      <div class="pg-col-prog-row">
                        <div class="pg-bar-track" style="flex:1; height:6px;"><div class="pg-bar-fill ${r.pctNext >= 75 ? "gold" : ""}" style="width:${r.pctNext}%;"></div></div>
                        <span class="pg-col-prog-txt">
                          <strong>${pgColAmt(r.amount)}</strong> / ${pgColAmt(r.nextReq)}${unitStr}
                          <span style="color:var(--text-muted);">(${pgColAmt(r.remNext)}${unitStr} to Tier ${pgColRoman(r.nextTier)}${r.sbXpLeft > 0 ? ` · +${r.sbXpLeft} SB XP left` : ""})</span>
                        </span>
                      </div>
                    ` : ""}
                    <div class="pg-card-why">${pgEsc(r.why)}</div>
                    <div class="pg-card-action"><strong style="color:var(--sb-emerald);">Recommended:</strong> ${pgEsc(r.action)}</div>
                    <div class="pg-cmd-row">
                      ${(r.commands || []).map((c) => `<button type="button" class="pg-cmd-btn" data-pg-copy="${pgEsc(c)}" title="Copy command">${pgEsc(c)}</button>`).join("")}
                      <button type="button" class="pg-pin-daily-btn ${pinned ? "pinned" : ""}" data-pg-col-pin="${idx}" title="Pin this collection goal to your Daily checklist">${pinned ? "✓ In Dailies" : "+ Daily"}</button>
                    </div>
                  </div>`;
              }).join("")}
            </div>
            ${list.length > 20 ? `
              <div style="text-align:center; margin-top:8px;">
                <button type="button" class="btn-xs" id="pgColShowAllBtn">${pgColShowAll ? "Show Top 20" : `Show All ${list.length} Collections`}</button>
              </div>
            ` : ""}
          `}
        `;
      }

      function renderPetScoreRecTab(profile, analysis) {
        const data = computePetScoreRecommendations(profile, analysis);
        const cats = ["all", ...PG_PET_CAT_ORDER];
        const qStr = (pgPetQuery || "").trim().toLowerCase();

        let list = [...data.recs];
        if (pgPetMode === "missing") {
          list = list.filter((r) => r.kind === "missing");
          list.sort((a, b) => (a.coinsPerPt - b.coinsPerPt) || (b.ptsGain - a.ptsGain) || a.name.localeCompare(b.name));
        } else if (pgPetMode === "upgrades") {
          list = list.filter((r) => r.kind === "upgrade");
          list.sort((a, b) => (a.coinsPerPt - b.coinsPerPt) || (b.ptsGain - a.ptsGain) || a.name.localeCompare(b.name));
        } else if (pgPetMode === "leveling") {
          list = list.filter((r) => r.kind === "level");
          list.sort((a, b) => (b.xpPct - a.xpPct) || (b.level - a.level) || a.name.localeCompare(b.name));
        }

        if (pgPetCatFilter !== "all") {
          list = list.filter((r) => r.cat === pgPetCatFilter);
        }
        if (qStr) {
          list = list.filter((r) =>
            r.name.toLowerCase().includes(qStr) ||
            r.catLabel.toLowerCase().includes(qStr) ||
            r.why.toLowerCase().includes(qStr) ||
            r.action.toLowerCase().includes(qStr)
          );
        }

        const visible = pgPetShowAll ? list : list.slice(0, 20);
        pgLastPetRecs = visible;

        const cntMissing = data.recs.filter((r) => r.kind === "missing").length;
        const cntUpgrades = data.recs.filter((r) => r.kind === "upgrade").length;
        const cntLeveling = data.recs.filter((r) => r.kind === "level").length;

        const hasDailyFn = window.SBWidget?.bridge?.hasProgressionDaily;
        const prioLabel = { critical: "Critical", high: "High", medium: "Medium", optimize: "Optimize" };
        const thPct = data.nextThreshold
          ? Math.max(0, Math.min(100, Math.round(((data.petScore - data.prevThresholdScore) / Math.max(1, data.nextThreshold.score - data.prevThresholdScore)) * 100)))
          : 100;
        const tamingLvl = Number(profile?.skills?.taming?.level || 0);

        // Build compact next-threshold roadmap pills
        const thresholdChips = PG_PET_SCORE_THRESHOLDS.map((th) => {
          const hit = data.petScore >= th.score;
          const isNext = data.nextThreshold && data.nextThreshold.score === th.score;
          return `<span class="pg-pet-th-chip ${hit ? "hit" : ""} ${isNext ? "next" : ""}" title="${th.score} Pet Score → +${th.mf} ✯ Magic Find">${th.score}<em>+${th.mf}✯</em></span>`;
        }).join("");

        return `
          <div class="pg-mp-hero">
            <div class="pg-mp-row">
              <div>
                <div style="font-size:0.68rem; color:var(--text-secondary); text-transform:uppercase; font-weight:700;">Pet Score Progression Advisor</div>
                <div style="font-size:1.15rem; font-weight:800; color:var(--sb-gold); margin-top:2px;">
                  ${data.hasPets
                    ? `${data.petScore} Pet Score <span style="font-size:0.78rem; color:var(--sb-aqua); font-weight:700;">(+${data.bonusMagicFind} ✯ MF · +${data.sbXp.toLocaleString()} SB XP)</span>`
                    : `Sync Profile for Live Pet Score Suggestions`}
                </div>
              </div>
              <div style="text-align:right; font-size:0.7rem; color:var(--text-secondary);">
                ${data.hasPets
                  ? (data.nextThreshold
                    ? `Next MF Tier: <strong style="color:var(--sb-gold);">${data.nextThreshold.score} PS (+${data.nextThreshold.mf} ✯)</strong> · <strong>${data.ptsToNextMf} pts</strong> needed`
                    : `<strong style="color:var(--sb-emerald);">All Magic Find Tiers Unlocked (+13 ✯)!</strong>`)
                  : `Showing curated value pets for <strong>${pgEsc(analysis.stage.name)}</strong>`}
              </div>
            </div>

            ${data.hasPets ? `
              <div class="pg-bar-track" style="height:6px; margin-top:5px;">
                <div class="pg-bar-fill gold" style="width:${thPct}%;"></div>
              </div>
              <div class="pg-pet-th-strip">${thresholdChips}</div>
              <div class="pg-col-cat-strip">
                ${PG_PET_CAT_ORDER.map((k) => {
                  const cs = data.catSummary[k];
                  const pct = cs.total > 0 ? Math.round((cs.owned / cs.total) * 100) : 0;
                  const isAct = pgPetCatFilter === k;
                  return `
                    <button type="button" class="pg-col-cat-chip ${isAct ? "active" : ""}" data-pg-pet-cat="${pgEsc(k)}" style="--pg-col-c:${cs.color};" title="Filter ${pgEsc(cs.label)} pets (${cs.owned}/${cs.total} tracked owned, ${cs.maxRarity} at max rarity)">
                      <div class="pg-col-cat-chip-head">
                        <span>${cs.icon} ${pgEsc(cs.label)}</span>
                        <strong>${cs.owned}/${cs.total}</strong>
                      </div>
                      <div class="pg-bar-track" style="height:4px; margin-top:3px;"><div class="pg-bar-fill" style="width:${pct}%; background:${cs.color};"></div></div>
                    </button>`;
                }).join("")}
              </div>
            ` : `
              <div style="font-size:0.7rem; color:var(--text-secondary); margin-top:6px;">
                Click <strong>↻ Refresh</strong> in <strong>Profile</strong> once to pull your Pets menu so we can filter out pets you already own, spot cheap Kat upgrades, and highlight Lv 75+ pets close to +1 PS.
              </div>
            `}

            ${data.hasPets && (tamingLvl >= 48 || data.georgeCount > 0) ? `
              <div class="pg-pet-george-bar">
                <span>🐾 <strong>George Taming Cap:</strong> ${data.georgeCount}/10 unique pets donated (Taming max Lv ${50 + Math.min(10, data.georgeCount)}/60).</span>
                <span style="color:var(--text-muted);">${data.georgeCount >= 10 ? "Max Taming 60 cap unlocked!" : "Cheap donations: Rift Ferret, Silverfish, Guardian, Jellyfish, Black Cat."}</span>
              </div>
            ` : ""}

            <div class="pg-mn-controls" style="margin-top:8px;">
              <div class="pg-pill-group">
                <button type="button" class="pg-pill-btn ${pgPetMode === "smart" ? "active" : ""}" data-pg-pet-mode="smart">⭐ Smart Priority</button>
                <button type="button" class="pg-pill-btn ${pgPetMode === "missing" ? "active" : ""}" data-pg-pet-mode="missing">🐾 Missing Pets (${cntMissing})</button>
                <button type="button" class="pg-pill-btn ${pgPetMode === "upgrades" ? "active" : ""}" data-pg-pet-mode="upgrades">⬆ Kat / Rarity (${cntUpgrades})</button>
                <button type="button" class="pg-pill-btn ${pgPetMode === "leveling" ? "active" : ""}" data-pg-pet-mode="leveling">⚡ Max Level +1 PS (${cntLeveling})</button>
              </div>
              <input type="text" id="pgPetSearchInput" class="input-field pg-col-search" value="${pgEsc(pgPetQuery)}" placeholder="Filter pet, skill, or method..." />
            </div>

            <div class="pg-pill-group" style="margin-top:6px;">
              ${cats.map((c) => {
                const lbl = c === "all" ? "All Categories" : `${PG_PET_CAT_META[c]?.icon || ""} ${PG_PET_CAT_META[c]?.label || c}`;
                return `<button type="button" class="pg-pill-btn ${pgPetCatFilter === c ? "active" : ""}" data-pg-pet-cat="${pgEsc(c)}">${pgEsc(lbl)}</button>`;
              }).join("")}
            </div>
          </div>

          ${visible.length === 0 ? `
            <div class="pg-card" style="font-size:0.76rem; color:var(--text-secondary);">
              ${pgPetMode === "leveling"
                ? "No owned pets are currently in the Lv 60–99 (or 120–199) finishing range, or click ↻ Refresh in Profile to sync pets."
                : (data.recs.length === 0 ? "🎉 All tracked catalog pets are owned at max rarity!" : "No Pet Score suggestions match your current filter.")}
            </div>
          ` : `
            <div style="font-size:0.72rem; color:var(--text-secondary); margin-bottom:7px;">
              Showing ${visible.length} of ${list.length} Pet Score suggestions (${pgPetMode === "smart" ? "ranked by free wins, lowest coins-per-Pet-Score & quick +1 PS finishes" : pgPetMode === "missing" ? "cheapest missing unique pets first" : pgPetMode === "upgrades" ? "best-value Kat / rarity upgrades for owned pets" : "owned pets closest to max level for +1 PS"}):
            </div>
            <div class="pg-list">
              ${visible.map((r, idx) => {
                const stepTitle = r.kind === "missing"
                  ? `Get ${PG_PET_RARITY_LABEL[r.targetTier]} ${r.name} Pet (+${r.ptsGain} PS)`
                  : r.kind === "upgrade"
                    ? `Upgrade ${r.name} Pet (${PG_PET_RARITY_LABEL[r.curTier]} → ${PG_PET_RARITY_LABEL[r.targetTier]}, +${r.ptsGain} PS)`
                    : `Max ${r.name} Pet to Lvl ${r.maxLevel} (+1 PS)`;
                const pinned = hasDailyFn ? hasDailyFn(stepTitle) : false;
                const costTxt = r.free
                  ? "Free / Milestone"
                  : `~${pgCoins(r.estCost)} (${pgCoins(r.coinsPerPt)}/pt)`;
                const subtitle = r.kind === "missing"
                  ? `Missing → ${PG_PET_RARITY_LABEL[r.targetTier]}`
                  : r.kind === "upgrade"
                    ? `${PG_PET_RARITY_LABEL[r.curTier]} → ${PG_PET_RARITY_LABEL[r.targetTier]}`
                    : `Lvl ${r.level}/${r.maxLevel} → Max`;
                return `
                  <div class="pg-card prio-${r.prio}">
                    <div class="pg-card-head">
                      <div class="pg-card-title">
                        ${PG_PET_CAT_META[r.cat]?.icon || "🐾"} ${pgEsc(r.name)}
                        <span style="font-size:0.7rem; color:var(--sb-gold); font-weight:700; margin-left:4px;">${pgEsc(subtitle)}</span>
                      </div>
                      <div class="pg-badges">
                        <span class="pg-badge cat">${pgEsc(r.catLabel)}</span>
                        <span class="pg-badge pg-col-reason">${pgEsc(r.reasonTag)}</span>
                        <span class="pg-badge ${r.prio}">${prioLabel[r.prio] || r.prio}</span>
                      </div>
                    </div>
                    ${r.kind === "level" ? `
                      <div class="pg-col-prog-row">
                        <div class="pg-bar-track" style="flex:1; height:6px;"><div class="pg-bar-fill ${r.xpPct >= 80 ? "gold" : ""}" style="width:${r.xpPct}%;"></div></div>
                        <span class="pg-col-prog-txt"><strong>Lvl ${r.level}/${r.maxLevel}</strong> · ${r.xpPct}% XP (+1 PS / +3 SB XP at max)</span>
                      </div>
                    ` : `
                      <div class="pg-pet-cost-row">
                        <span>Gain: <strong style="color:var(--sb-gold);">+${r.ptsGain} PS</strong> (+${r.ptsGain * 3} SB XP)</span>
                        <span>Est. Cost: <strong style="color:${r.free ? "var(--sb-emerald)" : "var(--sb-aqua)"};">${pgEsc(costTxt)}</strong></span>
                      </div>
                    `}
                    <div class="pg-card-why">${pgEsc(r.why)}</div>
                    <div class="pg-card-action"><strong style="color:var(--sb-emerald);">Recommended:</strong> ${pgEsc(r.action)}</div>
                    <div class="pg-cmd-row">
                      ${(r.commands || []).map((c) => `<button type="button" class="pg-cmd-btn" data-pg-copy="${pgEsc(c)}" title="Copy command">${pgEsc(c)}</button>`).join("")}
                      ${r.ahQuery ? `<button type="button" class="pg-cmd-btn" data-pg-mkt="ah" data-pg-q="${pgEsc(r.ahQuery)}" title="Search Auction House for ${pgEsc(r.name)}">🏷 Check AH</button>` : ""}
                      <button type="button" class="pg-pin-daily-btn ${pinned ? "pinned" : ""}" data-pg-pet-pin="${idx}" title="Pin this Pet Score goal to your Daily checklist">${pinned ? "✓ In Dailies" : "+ Daily"}</button>
                    </div>
                  </div>`;
              }).join("")}
            </div>
            ${list.length > 20 ? `
              <div style="text-align:center; margin-top:8px;">
                <button type="button" class="btn-xs" id="pgPetShowAllBtn">${pgPetShowAll ? "Show Top 20" : `Show All ${list.length} Suggestions`}</button>
              </div>
            ` : ""}
          `}
        `;
      }

      function renderMilestonesTab(profile, analysis) {
        const allItems = ESSENTIAL_MILESTONES.flatMap((g) => g.items);
        const doneCount = allItems.filter((it) => !!pgChecks[it.id]).length;
        const pct = Math.round((doneCount / Math.max(1, allItems.length)) * 100);
        const stageNames = ["Early", "Early-Mid", "Mid", "Late", "End"];

        return `
          <div class="pg-card" style="margin-bottom:10px;">
            <div class="pg-card-head">
              <div class="pg-card-title">Essential Parallel Progression Checklist</div>
              <span class="pg-badge done">${doneCount} / ${allItems.length} Completed (${pct}%)</span>
            </div>
            <div class="pg-bar-track" style="margin-top:6px;"><div class="pg-bar-fill gold" style="width:${pct}%;"></div></div>
          </div>

          <div class="pg-filter-row">
            <div class="pg-pill-group">
              <button type="button" class="pg-pill-btn ${pgMilestoneFilter === "all" ? "active" : ""}" data-pg-ms-filter="all">All Stages</button>
              <button type="button" class="pg-pill-btn ${pgMilestoneFilter === "stage" ? "active" : ""}" data-pg-ms-filter="stage">My Stage &amp; Earlier (${pgEsc(analysis.stage.name)})</button>
              <button type="button" class="pg-pill-btn ${pgMilestoneFilter === "todo" ? "active" : ""}" data-pg-ms-filter="todo">Incomplete Only</button>
            </div>
            <button type="button" class="btn-xs" id="pgResetChecksBtn" title="Clear checklist ticks">Reset Checklist</button>
          </div>

          ${ESSENTIAL_MILESTONES.map((grp) => {
            const visible = grp.items.filter((it) => {
              if (pgMilestoneFilter === "stage" && it.stage > analysis.stage.idx) return false;
              if (pgMilestoneFilter === "todo" && pgChecks[it.id]) return false;
              return true;
            });
            if (!visible.length) return "";
            const grpDone = grp.items.filter((it) => !!pgChecks[it.id]).length;
            return `
              <div class="pg-check-group">
                <div class="pg-check-group-head">
                  <span>${pgEsc(grp.group)}</span>
                  <span style="font-size:0.68rem; color:var(--text-muted); font-weight:600;">${grpDone}/${grp.items.length}</span>
                </div>
                ${visible.map((it) => {
                  const checked = !!pgChecks[it.id];
                  return `
                    <label class="pg-check-item ${checked ? "checked" : ""}">
                      <input type="checkbox" data-pg-check="${pgEsc(it.id)}" ${checked ? "checked" : ""} />
                      <div style="flex:1;">
                        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                          <span class="pg-check-title">${pgEsc(it.title)}</span>
                          <span class="pg-badge cat">${stageNames[it.stage] || "Core"}</span>
                        </div>
                        <div class="pg-check-desc">${pgEsc(it.desc)}</div>
                      </div>
                    </label>
                  `;
                }).join("")}
              </div>
            `;
          }).join("")}
        `;
      }

      function renderProgressionGuide() {
        const snap = readProfileSnapshot();
        const profile = snap ? snap.profile : null;
        const analysis = analyzeProfile(profile);

        renderStageBanner(snap, analysis);

        const content = document.getElementById("pgContent");
        if (!content) return;

        if (pgActiveSubtab === "next") content.innerHTML = renderNextStepsTab(profile, analysis);
        else if (pgActiveSubtab === "skills") content.innerHTML = renderSkillsTab(profile, analysis);
        else if (pgActiveSubtab === "accessories") content.innerHTML = renderAccessoriesTab(profile, analysis);
        else if (pgActiveSubtab === "minions") content.innerHTML = renderMinionSlotsTab(profile, analysis);
        else if (pgActiveSubtab === "collections") content.innerHTML = renderCollectionsRecTab(profile, analysis);
        else if (pgActiveSubtab === "pets") content.innerHTML = renderPetScoreRecTab(profile, analysis);
        else content.innerHTML = renderMilestonesTab(profile, analysis);
        if (window.__sbDropMenu && typeof window.__sbDropMenu.refreshHud === "function") {
          window.__sbDropMenu.refreshHud();
        }
      }

      // Subtab clicks
      document.querySelectorAll("[data-pg-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          pgActiveSubtab = btn.getAttribute("data-pg-tab");
          document.querySelectorAll("[data-pg-tab]").forEach((b) => b.classList.toggle("active", b === btn));
          renderProgressionGuide();
        });
      });

      // Delegated clicks inside #pgContent
      document.getElementById("pgContent").addEventListener("click", (e) => {
        if (e.target.closest("#pgRefreshMinionBzBtn")) {
          loadMinionBazaarPrices(true);
          renderProgressionGuide();
          return;
        }
        const openSub = e.target.closest("[data-pg-open-subtab]");
        if (openSub) {
          const targetTab = openSub.getAttribute("data-pg-open-subtab");
          pgActiveSubtab = targetTab;
          document.querySelectorAll("[data-pg-tab]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-pg-tab") === targetTab));
          renderProgressionGuide();
          return;
        }
        if (e.target.closest("[data-pg-go-profile]")) {
          const goBtn = document.getElementById("pgGoProfileBtn");
          if (goBtn) goBtn.click();
          return;
        }
        const mnPriceBtn = e.target.closest("[data-pg-mn-price]");
        if (mnPriceBtn) {
          pgMinionPriceMode = mnPriceBtn.getAttribute("data-pg-mn-price") || "buy";
          renderProgressionGuide();
          return;
        }
        const mnViewBtn = e.target.closest("[data-pg-mn-view]");
        if (mnViewBtn) {
          pgMinionViewMode = mnViewBtn.getAttribute("data-pg-mn-view") || "steps";
          renderProgressionGuide();
          return;
        }
        const colModeBtn = e.target.closest("[data-pg-col-mode]");
        if (colModeBtn) {
          pgColMode = colModeBtn.getAttribute("data-pg-col-mode") || "smart";
          pgColShowAll = false;
          renderProgressionGuide();
          return;
        }
        const colCatBtn = e.target.closest("[data-pg-col-cat]");
        if (colCatBtn) {
          const picked = colCatBtn.getAttribute("data-pg-col-cat") || "all";
          pgColCatFilter = (pgColCatFilter === picked && picked !== "all") ? "all" : picked;
          pgColShowAll = false;
          renderProgressionGuide();
          return;
        }
        if (e.target.closest("#pgColShowAllBtn")) {
          pgColShowAll = !pgColShowAll;
          renderProgressionGuide();
          return;
        }
        const colPinBtn = e.target.closest("[data-pg-col-pin]");
        if (colPinBtn) {
          const idx = Number(colPinBtn.getAttribute("data-pg-col-pin"));
          const rec = pgLastColRecs[idx];
          const addFn = window.SBWidget?.bridge?.addProgressionDaily;
          if (rec && addFn) {
            const res = addFn({
              title: `Push ${rec.name} Collection (${pgColRoman(rec.tier)} → ${pgColRoman(rec.targetTier)})`,
              cat: "Collections",
              notes: rec.action,
              commands: rec.commands || [],
              urgent: rec.prio === "critical" || rec.prio === "high"
            });
            if (res?.added) renderProgressionGuide();
          }
          return;
        }
        const petModeBtn = e.target.closest("[data-pg-pet-mode]");
        if (petModeBtn) {
          pgPetMode = petModeBtn.getAttribute("data-pg-pet-mode") || "smart";
          pgPetShowAll = false;
          renderProgressionGuide();
          return;
        }
        const petCatBtn = e.target.closest("[data-pg-pet-cat]");
        if (petCatBtn) {
          const picked = petCatBtn.getAttribute("data-pg-pet-cat") || "all";
          pgPetCatFilter = (pgPetCatFilter === picked && picked !== "all") ? "all" : picked;
          pgPetShowAll = false;
          renderProgressionGuide();
          return;
        }
        if (e.target.closest("#pgPetShowAllBtn")) {
          pgPetShowAll = !pgPetShowAll;
          renderProgressionGuide();
          return;
        }
        const petPinBtn = e.target.closest("[data-pg-pet-pin]");
        if (petPinBtn) {
          const idx = Number(petPinBtn.getAttribute("data-pg-pet-pin"));
          const rec = pgLastPetRecs[idx];
          const addFn = window.SBWidget?.bridge?.addProgressionDaily;
          if (rec && addFn) {
            const title = rec.kind === "missing"
              ? `Get ${PG_PET_RARITY_LABEL[rec.targetTier]} ${rec.name} Pet (+${rec.ptsGain} PS)`
              : rec.kind === "upgrade"
                ? `Upgrade ${rec.name} Pet (${PG_PET_RARITY_LABEL[rec.curTier]} → ${PG_PET_RARITY_LABEL[rec.targetTier]}, +${rec.ptsGain} PS)`
                : `Max ${rec.name} Pet to Lvl ${rec.maxLevel} (+1 PS)`;
            const res = addFn({
              title,
              cat: "Pet Score",
              notes: rec.action,
              commands: rec.commands || ["/pets", "/ah"],
              urgent: rec.prio === "critical" || rec.prio === "high"
            });
            if (res?.added) renderProgressionGuide();
          }
          return;
        }
        const mnCatBtn = e.target.closest("[data-pg-mn-cat]");
        if (mnCatBtn) {
          pgMinionCatFilter = mnCatBtn.getAttribute("data-pg-mn-cat") || "all";
          renderProgressionGuide();
          return;
        }
        if (e.target.closest("#pgMnShowAllBtn")) {
          pgMinionShowAll = !pgMinionShowAll;
          renderProgressionGuide();
          return;
        }
        if (e.target.closest("#pgMnResetDoneBtn")) {
          for (const k of Object.keys(pgChecks || {})) {
            if (k.startsWith("mn_done_")) delete pgChecks[k];
          }
          savePgChecks();
          renderProgressionGuide();
          pgToast("Cleared manual minion craft check-offs");
          return;
        }
        if (e.target.closest("#pgRefreshMpMarketBtn")) {
          loadCoinsPerMpMarket(true);
          renderProgressionGuide();
          return;
        }
        const mktJump = e.target.closest("[data-pg-mkt]");
        if (mktJump && window.__sbJumpToMarket) {
          window.__sbJumpToMarket(mktJump.getAttribute("data-pg-mkt"), mktJump.getAttribute("data-pg-q"));
          return;
        }
        const pinBtn = e.target.closest("[data-pg-pin-daily]");
        if (pinBtn) {
          const idx = Number(pinBtn.getAttribute("data-pg-pin-daily"));
          const step = pgLastSteps[idx];
          const addFn = window.SBWidget?.bridge?.addProgressionDaily;
          if (step && addFn) {
            const res = addFn({
              title: step.title,
              cat: step.cat,
              notes: step.action,
              commands: step.commands || [],
              urgent: step.prio === "critical" || step.prio === "high"
            });
            if (res?.added) renderProgressionGuide();
          }
          return;
        }
        const copyBtn = e.target.closest("[data-pg-copy]");
        if (copyBtn) {
          pgCopy(copyBtn.getAttribute("data-pg-copy"));
          return;
        }
        const skBtn = e.target.closest("[data-pg-skill-filter]");
        if (skBtn) {
          pgSkillFilter = skBtn.getAttribute("data-pg-skill-filter");
          renderProgressionGuide();
          return;
        }
        const msBtn = e.target.closest("[data-pg-ms-filter]");
        if (msBtn) {
          pgMilestoneFilter = msBtn.getAttribute("data-pg-ms-filter");
          renderProgressionGuide();
          return;
        }
        if (e.target.closest("#pgResetChecksBtn")) {
          pgChecks = {};
          savePgChecks();
          renderProgressionGuide();
          pgToast("Progression checklist reset");
        }
      });

      document.getElementById("pgContent").addEventListener("input", (e) => {
        if (e.target && e.target.id === "pgColSearchInput") {
          const pos = e.target.selectionStart;
          pgColQuery = e.target.value;
          pgColShowAll = false;
          renderProgressionGuide();
          const nextInp = document.getElementById("pgColSearchInput");
          if (nextInp) {
            nextInp.focus();
            try { nextInp.setSelectionRange(pos, pos); } catch (_) {}
          }
        }
        if (e.target && e.target.id === "pgPetSearchInput") {
          const pos = e.target.selectionStart;
          pgPetQuery = e.target.value;
          pgPetShowAll = false;
          renderProgressionGuide();
          const nextInp = document.getElementById("pgPetSearchInput");
          if (nextInp) {
            nextInp.focus();
            try { nextInp.setSelectionRange(pos, pos); } catch (_) {}
          }
        }
      });

      document.getElementById("pgContent").addEventListener("change", (e) => {
        if (e.target && e.target.id === "pgMnT12Toggle") {
          pgMinionIncludeT12 = !!e.target.checked;
          renderProgressionGuide();
          return;
        }
        if (e.target && e.target.id === "pgMnSpecialToggle") {
          pgMinionIncludeSpecial = !!e.target.checked;
          renderProgressionGuide();
          return;
        }
        const mnDoneCb = e.target.closest("[data-pg-mn-done]");
        if (mnDoneCb) {
          const genKey = mnDoneCb.getAttribute("data-pg-mn-done");
          pgChecks["mn_done_" + genKey] = !!mnDoneCb.checked;
          savePgChecks();
          renderProgressionGuide();
          pgToast(`Marked ${genKey.replace(/_/g, " ")} crafted`);
          return;
        }
        const cb = e.target.closest("[data-pg-check]");
        if (!cb) return;
        const id = cb.getAttribute("data-pg-check");
        pgChecks[id] = !!cb.checked;
        savePgChecks();
        renderProgressionGuide();
      });

      document.getElementById("pgSyncBtn").addEventListener("click", () => {
        pgSelectedProfileOverride = "";
        renderProgressionGuide();
        pgToast("Progression Guide synced with profile");
      });

      document.getElementById("pgProfileSelect").addEventListener("change", (e) => {
        pgSelectedProfileOverride = e.target.value;
        renderProgressionGuide();
      });

      document.getElementById("pgGoProfileBtn").addEventListener("click", () => {
        if (document.body.classList.contains("dropmenu-active") && window.__sbDropMenu && typeof window.__sbDropMenu.openSection === "function") {
          window.__sbDropMenu.openSection("profile");
          return;
        }
        const dailyBtn = document.querySelector('[data-main-tab="dailies"]');
        if (dailyBtn) dailyBtn.click();
      });

      // Expose refresh hook for main tab switcher & Fullscreen Drop Menu
      window.__renderProgressionGuide = renderProgressionGuide;
      if (window.SBWidget && window.SBWidget.bridge) {
        window.SBWidget.bridge.renderProgressionGuide = renderProgressionGuide;
      }
    })();
  