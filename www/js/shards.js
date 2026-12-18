(function () {
  "use strict";

  const SB = window.SBWidget || {};
  const B = SB.bridge || (SB.bridge = {});
  const escapeHtml = SB.escapeHtml || ((s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const formatCompact = SB.formatCompact || ((n) => {
    const v = Number(n || 0);
    if (v >= 1e9) return (v / 1e9).toFixed(2) + "B";
    if (v >= 1e6) return (v / 1e6).toFixed(2) + "M";
    if (v >= 1e3) return (v / 1e3).toFixed(1) + "K";
    return String(Math.round(v));
  });

  // =========================================================================
  // Official Hypixel SkyBlock Attribute Shard Rarity Rules & Level Thresholds
  // =========================================================================
  const RARITY_META = {
    COMMON:    { label: "Common",    short: "C", maxTotal: 96, color: "#cbd5e1", bg: "rgba(203,213,225,0.12)", border: "rgba(203,213,225,0.42)", thresholds: [1, 4, 9, 15, 22, 30, 40, 54, 72, 96] },
    UNCOMMON:  { label: "Uncommon",  short: "U", maxTotal: 64, color: "#4ade80", bg: "rgba(74,222,128,0.13)",  border: "rgba(74,222,128,0.46)",  thresholds: [1, 3, 6, 10, 15, 21, 28, 36, 48, 64] },
    RARE:      { label: "Rare",      short: "R", maxTotal: 48, color: "#60a5fa", bg: "rgba(96,165,250,0.14)",  border: "rgba(96,165,250,0.48)",  thresholds: [1, 3, 5, 8, 12, 16, 22, 29, 38, 48] },
    EPIC:      { label: "Epic",      short: "E", maxTotal: 32, color: "#c084fc", bg: "rgba(192,132,252,0.15)", border: "rgba(192,132,252,0.50)", thresholds: [1, 2, 4, 6, 9, 12, 16, 20, 25, 32] },
    LEGENDARY: { label: "Legendary", short: "L", maxTotal: 24, color: "#fbbf24", bg: "rgba(251,191,36,0.16)",  border: "rgba(251,191,36,0.55)",  thresholds: [1, 2, 3, 5, 7, 9, 12, 15, 19, 24] }
  };

  const RARITY_ORDER = { COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5 };
  const ROMAN = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

  // Special fusion input quantity rule:
  // Chameleon = 1x, Reptile / Amphibian / Elemental families = 2x, all others = 5x
  function getFusionInputCost(shard) {
    if (!shard) return 5;
    if (String(shard.name || "").toLowerCase() === "chameleon" || shard.id === "L4") return 1;
    const fams = (shard.families || []).map((f) => f.toLowerCase());
    if (fams.some((f) => f === "reptile" || f === "amphibian" || f === "elemental")) return 2;
    return 5;
  }

  function getShardLevel(ownedQty, rarity) {
    const q = Math.max(0, Number(ownedQty || 0));
    const meta = RARITY_META[String(rarity || "COMMON").toUpperCase()] || RARITY_META.COMMON;
    let lvl = 0;
    for (let i = 0; i < meta.thresholds.length; i++) {
      if (q >= meta.thresholds[i]) lvl = i + 1;
      else break;
    }
    return lvl;
  }

  function getMaxForRarity(rarity) {
    return (RARITY_META[String(rarity || "COMMON").toUpperCase()] || RARITY_META.COMMON).maxTotal;
  }

  function isOfficialSlotId(id) {
    return /^[CUREL]\d+$/i.test(String(id || "").trim());
  }

  function normalizeShardKey(raw) {
    return String(raw || "")
      .toUpperCase()
      .replace(/['\u2018\u2019]/g, "")
      .replace(/^API_/, "")
      .replace(/^ATTRIBUTE_SHARD_/, "")
      .replace(/^SHARD_/, "")
      .replace(/^ATTRIBUTE_/, "")
      .replace(/_SHARDS?$/, "")
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function formatCleanShardName(raw) {
    const cleaned = String(raw || "")
      .trim()
      .replace(/^API_/i, "")
      .replace(/^ATTRIBUTE_SHARD_/i, "")
      .replace(/^SHARD_/i, "")
      .replace(/^ATTRIBUTE_/i, "")
      .replace(/(?:_|\s)+SHARD$/i, "")
      .replace(/_/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) return "Unknown Shard";
    // Preserve nice capitalization if already mixed-case without underscores; else Title Case
    if (/[a-z]/.test(cleaned) && /[A-Z]/.test(cleaned) && !/_/.test(String(raw || ""))) {
      return cleaned;
    }
    const minor = new Set(["of", "the", "in", "on", "to", "for", "and", "vs"]);
    return cleaned.toLowerCase().split(" ").map((w, idx) => {
      if (!w) return "";
      if (idx > 0 && minor.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(" ");
  }

  // Official Hypixel API v2 attribute key -> Canonical in-game Attribute Shard name(s)
  // Arrays list primary live SkyShards canonical name first, followed by legacy/offline fallback name(s).
  const SHARD_KEY_ALIASES = {
    // --- Elemental Family ---
    NATURE_ELEMENTAL: "Grove",
    WOOD_ELEMENTAL: "Bramble",
    FOREST_ELEMENTAL: "Sylvan",
    EARTH_ELEMENTAL: "Terra",
    SHADOW_ELEMENTAL: "Tenebris",
    FOG_ELEMENTAL: "Mist",
    WATER_ELEMENTAL: "Tide",
    TORRENT_ELEMENTAL: "Cascade",
    FROST_ELEMENTAL: ["Cryo", "Glacier"],
    SNOW_ELEMENTAL: "Blizzard",
    LIGHT_ELEMENTAL: "Flash",
    STONE_ELEMENTAL: "Quake",
    LIGHTNING_ELEMENTAL: "Bolt",
    WIND_ELEMENTAL: "Aero",
    STORM_ELEMENTAL: "Tempest",

    // --- Core & Legacy Syphoned Attribute Mappings (v4.4.7 + v4.4.9 Live Catalog Corrections) ---
    ICE_ESSENCE: "Glacite Walker",
    ESSENCE_OF_ICE: "Glacite Walker",
    ROTTEN_PICKAXE: "Miner Zombie",
    EXCELLENT_KARMA: "Leviathan",
    MANA_REGENERATION: ["XYZ", "Atom"],
    VEIL: "Ghost",
    ECHO_OF_ECHOES: "Tiamat",
    HUNTER_KARMA: "Megalith",
    HUNTER_S_KARMA: "Megalith",
    MATRIARCH_CUBS: "Hellwisp",
    LOST_AND_FOUND: "Salmon",
    DRAGON_SHORTBOW_IMPROVEMENT: "Seer",
    FOREST_TRAP: "Mossybit",
    VISITOR_BAIT: "Mudworm",
    WARRIOR: "Barbarian Duke X",
    BUCKET_LOVER: "Coralot",
    FOREST_ESSENCE: "Dreadwing",
    ESSENCE_OF_THE_FOREST: "Dreadwing",
    SHELL: "Shellwise",
    ATTACK_SPEED: "Burningsoul",
    ELITE: "Power Dragon",
    DEEP_DIVING: "Joydive",
    HUNTER: "Bogged", // Legacy Crimson Isle Sea Creature Chance key (Sea Archer -> Bogged C14); Minos Hunter uses MYTHOLOGICAL_RULER
    SPEED: "Obsidian Defender",
    CHOP: "Hummingbird",
    FORTITUDE: ["End Stone Protector", "Golem"],
    UNLIMITED_FORTITUDE: ["End Stone Protector", "Golem"],
    HONEY_HAUL: "Honeybuzz",
    PAYBACK: "Spike",
    BLAZING_RESISTANCE: "Bezal",
    BREEZE: "Wither Specter",
    WITHER_SPECTRE: "Wither Specter",
    CAVERN_WISDOM: "Cavernshade",
    DRAGON_ESSENCE: "Draconic",
    ESSENCE_OF_DRAGONS: "Draconic",
    MANA_STEAL: "Rain Slime",
    UNDEAD_ESSENCE: "Revenant",
    ESSENCE_OF_UNLIVING: "Revenant",
    ARACHNO_RESISTANCE: "Voracious Spider",
    ARTHROPOD_RESISTANCE: "Voracious Spider",
    ATOMIZED_CRYSTALS: "Thyst",
    ATOMIZED_MITHRIL: "Star Sentry",
    BONE_FONT: "Lapis Skeleton",
    COMBO: "Soul of the Alpha",
    DECENT_KARMA: "Newt",
    DIVINE_RABBIT_LUCK: "Rabbit Godmother",
    ECHO_OF_SHARPENING: "Gecko",
    EELASTIC: "Eel",
    FIG_COLLECTOR: "Sparrow",
    GOLD_BAIT: "Goldfin",
    HUNTERS_FANG: "Viper",
    HUNTER_S_FANG: "Viper",
    HUNTERS_FANGS: "Viper",
    HUNTER_S_FANGS: "Viper",
    IGNITION: "Matcho",
    INFECTION: "Magma Slug",
    LIFE_RECOVERY: "Sycophant",
    LIFE_REGENERATION: ["Shinyfish", "Axolotl"],
    MAGMATIC_RULER: "Stridersurfer",
    MANGROVE_COLLECTOR: "Seagull",
    MENDING: "Kraken",
    VITALITY: "Kraken",
    MOUNTAIN_CLIMBER: "Troglobyte",
    OWL_FRIEND: "Boreal Owl",
    PEST_LUCK: "Field Mouse",
    PURE_REPTILE: "Crocodile",
    STRONG_LEGS: "Mochibear",
    TREE_LURKER: "Harpy",
    VETERAN: "Apex Dragon",
    YOG_MEMBRANE: "Yog",
    NOCTURNAL_ANIMAL: "Phanpyre",
    CHEAPSTAKE: "Cod",
    MOONGLADE_MASTERY: "Phanflare",
    FISHERMAN: "Night Squid",
    EXPERIENCE: "Lapis Zombie",
    MOSSY_BOX: "Hideonleaf",
    FOREST_FISHING: "Verdant",
    SKELETAL_RULER: "Chill",
    CREATURE_FISHER: "Bogged",
    SEA_CREATURE_FISHER: "Bogged",
    SEA_CREATURE_CHANCE: "Bogged",
    CREATURE_CHANCE: "Bogged",
    SEA_CREATURE: "Bogged",
    MONSTER_BAIT: "Bogged",
    SEA_ARCHER: "Bogged",
    SHARD_SEA_ARCHER: "Bogged",
    BOGGED: "Bogged",
    SHARD_BOGGED: "Bogged",
    BOGGED_SHARD: "Bogged",
    HAPPY_BOX: "Hideongift",
    YUMMY: "Birries",
    UNDEAD_RESISTANCE: "Tank Zombie",
    FIG_SHARPENING: "Crow",
    UNITY_IS_STRENGTH: "Tadgang",
    ENDER_RESISTANCE: "Zealot",
    FOREST_STRENGTH: "Azure",
    MIDAS_TOUCH: "Golden Ghoul",
    DEADEYE: "Skeletor",
    WITHER_ESSENCE: "Wither",
    ESSENCE_OF_WITHER: "Wither",
    ARTHROPOD_ESSENCE: "Arachne",
    ESSENCE_OF_ARTHROPODS: "Arachne",
    DOMINANCE: ["Thorn", "Banshee"],
    BLAZING: "Flare",
    MAGIC_FIND: "Cinderbat",
    CHARMED: "Naga",
    PITY: "Daemon",
    HELP_FROM_ABOVE: "Shinyfish",
    STAR_BAIT: "Moltenfish",
    ECHO_OF_ELEMENTAL: "Starborn",
    ECHO_OF_WISDOM: "Wyvern",
    SEA_WISDOM: ["Loch Emperor", "Sea Emperor"],
    UNLIMITED_TORMENT: "Taurus",
    UNLIMITED_ENERGY: "Etherdrake",
    COCOON_CHANCE: "Primordial",
    UNIQUE_BONUS: "Flora",
    WINGS_OF_DESTINY: "Ananke",
    KING_OF_GREED: "King Minos",
    SLAYER_DISCOUNT: "Paragon",
    TOUGH_CLAWS: "Grizzly Bear",
    TREASURE_FISHER: "Ghost Crab",
    SPLENDOR: "Macaw",
    COLD_RESISTANCE: "Wumpa",
    FORAGERS_FORTUNE: "Silkbreeze",
    FORAGER_S_FORTUNE: "Silkbreeze",
    REPTILOID: "Chameleon",

    // --- Full 173-Key Syphoned Attribute Coverage (v4.4.8) ---
    // Common
    CAVE_FISHING: "Cavernfish",
    DIURNAL_ANIMAL: "Groundhog",
    FORAGING_SPEED: "Foxtrot",
    FORTUNATE_MINER: "Flitter",
    FROZEN_RESISTANCE: "Strongarm",
    LAKE_FISHING: "Tepid",
    MYTHOLOGICAL_RESISTANCE: "Cretan Bull",
    SUBTERRANEAN_RESISTANCE: "Shyworm",
    TORRHUS_DIVER: "Timil",
    TORRHUS_MASTERY: "Firefox",
    CROP_SPEED: "Locust",
    FORTUNATE_FARMER: "Fly",
    GOLD_BOX: "Hideonsun",
    CHOCOLATE_SPEED: "Bunbun",
    ARCANE_RESISTANCE: "Brineling",
    QUEEN_TRACKER: "Ant",
    HONEY_SPEED: "Honeyhog",
    SKELETAL_RESISTANCE: "Haggard",
    AIRBORNE_RESISTANCE: "Blue Jay",
    LOTUS_TROPHY: "Lotusfish",
    HONEY_LUCK: "Pollendart",

    // Uncommon
    AIRBORNE_RULER: "Bluebird",
    ANIMAL_RULER: "Sprawl",
    ARACHNO: "Flaming Spider",
    ARCANE_RULER: "Duplico",
    BARTENDER_DISCOUNT: "Bloodbat",
    BATTLE_ARACHNID: "Areita",
    BAYOU_TREASURE: "Cheeky Tiki",
    BIGGER_BOX: "Hideoncave",
    BUCKLE_FISHER: "Litterbug",
    BUILDER_DISCOUNT: "Woodchucker",
    CONSTRUCT_RULER: "Shrieky Tiki",
    DWARVEN_TRAINING: "Treasure Hoarder",
    ECHO_OF_BOXES: "Cuboa",
    ELUSIVE_RULER: "Queen Ant",
    ENCHANTED_FARMER: "Mosquito",
    ENDER: "Bruiser",
    FIESTA_FORTUNE: "Packrat",
    FILTER_UPGRADE: "Mite",
    FORAGING_FROG: "Treefrog",
    FOREST_FELLING: ["Woodpecker", "Helix Timber"],
    FROZEN_RULER: "Polaris",
    GALATEA_TRAINING: "Ember",
    GOOD_KARMA: "Salamander",
    HUMANOID_RULER: ["Wetwing", "Drowned"],
    HUMANOID_RULER_NEW: ["Wetwing", "Drowned"],
    INFILTRATION: ["Earthworm", "Termite"],
    TERMITE: ["Earthworm", "Termite"],
    INSECT_POWER: "Praying Mantis",
    KAT_FAVORITE: "Kiwi",
    KAT_S_FAVORITE: "Kiwi",
    LILY_PUNCHER: "Tewtil",
    LILY_TRACKER: "Lotum",
    MANGROVE_SHARPENING: "Heron",
    MYTHOLOGICAL_RULER: "Minos Hunter",
    PEST_COOLDOWN: "Moth",
    PEST_FORTUNE: "Cricket",
    SOUL_SNATCHER: ["Solsnatcher", "Soulsnatcher"],
    SPRAYONATOR_SERENDIPITY: "Rat",
    STARLYN_TRAINING: "Solar",
    SUBTERRANEAN_RULER: "Driftling",
    TIKI_TRACKER: "Sneaky Tiki",
    TITANOBOA_TRACKER: "Water Snake",
    UNDEAD: "Zombie Soldier",
    VISITOR_COMPOST: "Parched",
    VISITOR_HONEY: "Honeybug",
    YETI_TRACKER: "Shuddersquid",
    ZEALOT_TRACKER: "Gazer",
    BUCKET_GREED: "Sepialot",
    COMBAT_TRAP: "Dustybit",
    FLEXIBLE_FISHER: "Osedax",
    BONUS_PEST_CHANCE: "Keeled Slug",

    // Rare
    ACCESSORY_SIZE: "Hideonring",
    ANIMAL_EXPERTISE: "Bambloom",
    AQUATIC_FORTUNE: "Giant Water Bug",
    ARCANE_FORTUNE: "Hideonwall",
    ATOMIZED_GLACITE: "Stalagmight",
    ATOMIZED_WHISPERS: "Pangolin",
    AXE_COOLDOWN: "Drybark",
    BATTLE_FROG: "Rana",
    BEACON_ZEALOT: "Beaconmite",
    BERRY_ENJOYER: "Bullfrog",
    BLAZING_FORTUNE: "Lava Flame",
    CATACOMB_BOX: "Hideongeon",
    CATACOMBS_BOX: "Hideongeon",
    CAVERNOUS_TRACKER: "Rockmite",
    CONSTRUCT_FORTUNE: "Wiki Tiki",
    COOKIE_EATER: "Bitbug",
    CRIMSON_ESSENCE: "Lava Leech",
    ESSENCE_OF_CRIMSON: "Lava Leech",
    CRIMSON_SERENDIPITY: "Inferno Koi",
    CROP_BUG: ["Beetle", "Cropeetle"],
    CRYSTAL_SERENDIPITY: "Silentdepth",
    CUBIC_FORTUNE: "Hivethief",
    DWARVEN_SERENDIPITY: "Abyssal Lanternfish",
    ECHO_OF_BUCKETS: "Goldolot",
    ELUSIVE_FORTUNE: "Hideyho",
    ESSENCE_OF_FOSSILS: "Troodon",
    FOSSIL_ESSENCE: "Troodon",
    EXTREME_PRESSURE: "Lumisquid",
    FANCY_VISIT: "Invisibug",
    FIRST_SWEEP: "Torrid",
    FLYING_FORTUNE: "Parakeet",
    FORAGING_TRACKER: "Fluffling",
    FOREST_SERENDIPITY: "Puck",
    FROG_LEGS: "Toad",
    FROZEN_FORTUNE: "Billygoat",
    FUNGY_LUCK: "Fungloom",
    GREAT_KARMA: "Lizard King",
    GREAT_TREASURE: "Mantis Shrimp",
    GREEDY_GOBLIN: "Gimmiegold",
    HELIX_SHARPENING: "Vulture",
    HUNTERS_GRASP: "King Cobra",
    HUNTER_S_GRASP: "King Cobra",
    HUNTERS_PRESSURE: "Python",
    HUNTER_S_PRESSURE: "Python",
    LIFELINE: "Kada Knight",
    MOONGLADE_SERENDIPITY: "Piranha",
    MYTHIC_RABBIT_LUCK: "Rabbit Neighbor",
    MYTHOLOGICAL_FORTUNE: "Minotaur",
    PRETTY_CLOTHES: "Ladybug",
    QUARTZ_SPEED: "Quartzfang",
    RABBIT_CREW: "Carrot King",
    REFINED_LUCK: "Stoneworm",
    SCRAP_CHANCE: "Scrappy",
    SLEEPY_SPREAD: "Snoozle",
    SPIDER_ESSENCE: "Arachne",
    SUBTERRANEAN_FORTUNE: "Chuckwalla",
    THUNDER_SPEED: "Thunder",
    UNDERWATER_TRACKER: "Nozzlenose",
    VISITOR_DUNG: "Dung Beetle",
    WINTER_SERENDIPITY: "Snowfin",
    WOODLAND_FORTUNE: "Hideonfloor",

    // Epic
    BERRY_MOGUL: "Fenlord",
    BIG_GAME_HUNTER: "Sphinx",
    CATACOMBS_GRADUATE: "Scarf",
    DEEP_TECHNIQUE: "Bal",
    DEVOURING_SPREAD: "Gemzie",
    ECHO_OF_ATOMIZED: "Iguana",
    ECHO_OF_ESSENCE: "Komodo Dragon",
    ECHO_OF_HUNTER: "Sea Serpent",
    ECHO_OF_RESISTANCE: "Alligator",
    ECHO_OF_RULER: "Caiman",
    FISHERS_FORTUNE: "Giant Isopod",
    FISHER_S_FORTUNE: "Giant Isopod",
    FISHING_EXPERIENCE: ["Loch Emperor", "Sea Emperor"],
    FISHING_SPEED: "Water Hydra",
    FORAGING_WISDOM: "Pandarai",
    FREEZING_SPREAD: "Littlefoot",
    GARDEN_WISDOM: "Dragonfly",
    GHASTLY_DISTRACTION: "Dive Ghast",
    GLOSSY_FORTUNE: "Scatha",
    HONEY_REFILL: "Queen Bee",
    HUNT_WISDOM: "Leatherback",
    HUNTERS_SUPPRESS: "Basilisk",
    HUNTER_S_SUPPRESS: "Basilisk",
    LATHERING_GREED: "Beeheemoth",
    LUCKY_ROD: "Moray Eel",
    PICKAXE_COOLDOWN: "Abyssal Miner",
    REBORN: "Prince",
    SLAYER_PROGRESS: "Wolverine",
    SOCIAL_WISDOM: "Mountain Goat",
    SOLAR_POWER: "Firefly",
    SPECIAL_UPGRADES: "Special Zealot",
    TROPHY_HUNTER: "Fire Eel",
    WHY_NOT_MORE: "Toucan",

    // Legendary
    BAYOU_BITER: "Titanoboa",
    CLOAK_IMPROVEMENT: "Tortoise",
    DOUBLE_HOOK: ["Lord Jawbus", "Jawbus"],
    ECHO_OF_TRACKING: "Doomspiral",
    LOCH_HOOK: "Nessie",
    MAXIMAL_TORMENT: "Taurus",
    MIRACLE_CHANCE: "Rainbug",
    RARE_BIRD: "Dodo",
    SPIRIT_AXE: "Ent",
    TORRHUS_SERENDIPITY: "Stingray",
    TUNING_BOX: "Hideonbox",
    UNLIMITED_POWER: ["Jormung", "Jormungandr"],

    // --- Verified Profile & Inventory Attribute Shard Mappings (v4.4.9) ---
    HITMAN_COOLDOWN: "Rabbit Mafioso",
    GOLDEN_FROG: "Flipflopper",
    KUUDRA_BOX: "Hideondra",
    KUUDRAS_BOX: "Hideondra",
    BATTLE_EXPERIENCE: "Falcon",
    LUNAR_POWER: "Lunar Moth",
    SACK_SIZE: "Hideonsack",
    FAKER: "Mimic",
    LEGENDARY_RABBIT_LUCK: "Rabbit Godfather",
    BOOK_WISDOM: "Lapis Creeper",
    WART_EATER: "Wartybug",
    PET_WISDOM: "Condor",
    ULTIMATE_DNA: "Galaxy Fish",
    GROOVY_RADAR: "Cocoaleech",

    // --- Verified Profile Attribute Shard Mappings (v4.4.10) ---
    ANIMAL_RESISTANCE: "Howling Spirit",
    DIAMOND_FROG: ["Seashine", "Sea Shine"],

    // --- Post-0.27 / 0.27.2 Attribute & Direct Name Aliases (v4.5) ---
    AQUATIC_RESISTANCE: "Dumpster Diver",
    COMPOSTER_SPEED: "Bayou Sludge",
    DUMPSTER_DIVER: "Dumpster Diver",
    HAGGARD: "Haggard",
    BRINELING: "Brineling",
    BAYOU_SLUDGE: "Bayou Sludge",
    SPRAWL: "Sprawl",
    TORRID: "Torrid",
    SILKBREEZE: "Silkbreeze",
    FLORA: "Flora",

    // --- Verified Co-op / Friend Profile Raw API Shard Aliases (v4.6.1) ---
    GOLDEN_BAYOU: "Flipflopper",
    DIAMOND_BAYOU: ["Seashine", "Sea Shine"],
    FUNGI_FORTUNE: "Fungloom",
    LUCKY_SLUG: "Keeled Slug",
    RARE_RABBIT_LUCK: "Rabbit Cat",
    EPIC_RABBIT_LUCK: "Rabbit Neighbor",
    RABBIT_YOUTH: "Chocobun",
    CHOCOBUN: "Chocobun",
    RABBIT_CAT: "Rabbit Cat",
    RABBIT_NEIGHBOR: "Rabbit Neighbor",
    RABBIT_GODMOTHER: "Rabbit Godmother",
    RABBIT_GODFATHER: "Rabbit Godfather",
    RABBIT_MAFIOSO: "Rabbit Mafioso",
    FLIPFLOPPER: "Flipflopper",
    SEASHINE: ["Seashine", "Sea Shine"],
    FUNGLOOM: "Fungloom",
    KEELED_SLUG: "Keeled Slug",

    // --- Verified Friend Profile Raw API Shard Aliases (v4.6.2) ---
    ARTHROPOD_FORTUNE: "Black Widow",
    BATTLE_TRACKER: "Badger",
    BOOT_FISHER: "Maggot",
    HELIX_COLLECTOR: "Hawk",
    BLACK_WIDOW: "Black Widow",
    BADGER: "Badger",
    MAGGOT: "Maggot",
    HAWK: "Hawk",

    // --- Verified Profile Raw API Shard Aliases (v4.6.3) ---
    MITE_SPAWNER: "Honeymite",
    WITCHS_FORTUNE: "Sea Witch",
    WITCH_S_FORTUNE: "Sea Witch",
    WOODLAND_RESISTANCE: "Stag Beetle",
    HONEYMITE: "Honeymite",
    SEA_WITCH: "Sea Witch",
    STAG_BEETLE: "Stag Beetle",

    // --- Verified Profile Raw API Shard Aliases (v4.7.2) ---
    ROYAL_RICHES: "Nilbog",
    NILBOG: "Nilbog",
    SHARD_NILBOG: "Nilbog",
  };

  // =========================================================================
  // Stat / Attribute Filter Taxonomy (for Attribute Filtering in MISC Tab)
  // =========================================================================
  const ATTRIBUTE_FILTERS = [
    { id: "ALL",          label: "All Attributes" },
    { id: "strength",     label: "Strength" },
    { id: "health",       label: "Health" },
    { id: "defense",      label: "Defense & Resistance" },
    { id: "intelligence", label: "Intelligence & Mana" },
    { id: "crit",         label: "Crit Damage & Chance" },
    { id: "damage",       label: "Combat & Mob Damage" },
    { id: "speed",        label: "Speed & Attack Speed" },
    { id: "magic_find",   label: "Magic Find & Pet Luck" },
    { id: "hunting",      label: "Hunter Fortune & Hunting" },
    { id: "foraging",     label: "Foraging Fortune & Sweep" },
    { id: "mining",       label: "Mining Fortune, Speed & Pristine" },
    { id: "farming",      label: "Farming Fortune & Pests" },
    { id: "fishing",      label: "Fishing, Sea Creature & Double Hook" },
    { id: "wisdom",       label: "Skill / Slayer / Cata Wisdom" },
    { id: "loot",         label: "Drops, Treasure & Coins" },
    { id: "utility",      label: "Echo, Utility & Fusion" }
  ];

  // Compact catalog format:
  // [id, name, rarity, category, families, attrName, buffPerLvl, maxBuff, stats[], obtain, fusions[]]
  // fusions: array of { type: "Special"|"ID"|"Chameleon", inputs: ["5x ...", "5x ..."], note: "..." }
  const RAW_CATALOG = [
    // ========================== COMMON (96 to Max) ==========================
    ["C1",  "Grove",           "COMMON", "Forest",  ["Elemental"],  "Nature Elemental",     "+2 Health per level",                         "+20 Health",                 ["health"],              "Galatea / Fusion", [
      { type: "ID", inputs: ["2× Elemental (Common)", "5× Common Forest"], note: "Standard Common Forest ID fusion or direct Galatea hunt." }
    ]],
    ["C2",  "Mist",            "COMMON", "Water",   ["Elemental"],  "Fog Elemental",        "+1 Intelligence per level",                   "+10 Intelligence",           ["intelligence"],        "Galatea (Moonglade / Water)", [
      { type: "ID", inputs: ["2× Elemental (Common)", "5× Common Water"], note: "Elemental family costs 2× per fuse." }
    ]],
    ["C3",  "Flash",           "COMMON", "Combat",  ["Elemental"],  "Light Elemental",      "+1 Strength per level",                       "+10 Strength",               ["strength"],            "Direct Hunt / Fusion", [
      { type: "ID", inputs: ["2× Elemental (Common)", "5× Common Combat"], note: "Common Elemental + Combat fusion." }
    ]],
    ["C4",  "Phanpyre",        "COMMON", "Combat",  ["Phantom"],    "Nocturnal Animal",     "+1 Sweep at night per level",                 "+10 Sweep (Night)",          ["foraging"],            "Galatea / Dusk Phantoms", [
      { type: "ID", inputs: ["5× Common Phantom", "5× Common Combat"], note: "Direct hunt or Common Phantom fusion." }
    ]],
    ["C5",  "Cod",             "COMMON", "Water",   ["Fish"],       "Cheapstake",           "+1% Coins from fishing treasures per level",  "+10% Fishing Treasure Coins",["fishing","loot"],      "Fishing / Water Traps", [
      { type: "ID", inputs: ["5× Common Fish", "5× Common Water"], note: "Caught from Water mobs or Common Water fusion." }
    ]],
    ["C6",  "Phanflare",       "COMMON", "Combat",  ["Phantom"],    "Moonglade Mastery",    "+10 Fig & Mangrove Fortune per level",        "+100 Fig & Mangrove Fortune",["foraging"],            "Galatea / Phantoms", [
      { type: "Special", inputs: ["5× Phanpyre", "5× Common Forest"], note: "Fusing Phanpyre with a Forest/Phantom shard." }
    ]],
    ["C7",  "Night Squid",     "COMMON", "Water",   ["Squid"],      "Fisherman",            "+1% chance to not consume fishing bait/lvl",  "+10% Bait Save Chance",      ["fishing","utility"],   "Park / Fishing at Night", [
      { type: "ID", inputs: ["5× Common Water", "5× Common Squid"], note: "Hunt Night Squids in the Park or fuse Water shards." }
    ]],
    ["C8",  "Lapis Zombie",    "COMMON", "Combat",  ["Undead"],     "Experience",           "+10% Experience Orb gain per level",          "+100% XP Orb Gain",          ["wisdom","utility"],    "Deep Caverns (Lapis Quarry)", [
      { type: "ID", inputs: ["5× Common Undead", "5× Common Combat"], note: "Hunted from Lapis Zombies or Common Undead fusion." }
    ]],
    ["C9",  "Hideonleaf",      "COMMON", "Forest",  ["Shulker"],    "Mossy Box",            "+5 Block Fortune per level",                  "+50 Block Fortune",          ["foraging","mining"],   "Galatea (Shulkers / Leaves)", [
      { type: "ID", inputs: ["5× Common Forest", "5× Common Shulker"], note: "Found disguised in Galatea foliage or Forest ID fusion." }
    ]],
    ["C10", "Verdant",         "COMMON", "Forest",  ["Plant"],      "Forest Fishing",       "+3 Fishing Speed on Foraging Islands per lvl","+30 Foraging Fishing Speed", ["fishing","foraging"],  "Galatea (Foraging / Hunting)", [
      { type: "ID", inputs: ["5× Common Forest", "5× Common Plant"], note: "Direct Galatea hunt or Common Forest fusion." }
    ]],
    ["C11", "Chill",           "COMMON", "Combat",  ["Elemental"],  "Skeletal Ruler",       "+3% Damage to Skeletal mobs per level",       "+30% Skeletal Mob Damage",   ["damage"],              "Glacite Tunnels / Fusion", [
      { type: "ID", inputs: ["2× Elemental (Common)", "5× Common Combat"], note: "Elemental family uses 2× shards per fusion." }
    ]],
    ["C13", "Voracious Spider","COMMON", "Combat",  ["Arthropod"],  "Arthropod Resistance", "+4 Defense vs Arthropods per level",          "+40 Arthropod Defense",      ["defense"],             "Spider's Den", [
      { type: "ID", inputs: ["5× Common Arthropod", "5× Common Combat"], note: "Direct hunt in Spider's Den or Arthropod fusion." }
    ]],
    ["C14", "Bogged",          "COMMON", "Water",   ["Undead"],     "Creature Fisher",      "+0.5 α Sea Creature Chance per level",        "+5 α Sea Creature Chance",   ["fishing"],             "Fishing (Bogged / Sea Archer)", [
      { type: "ID", inputs: ["5× Common Water", "5× Common Undead"], note: "Hunt Bogged while fishing or fuse Common Water + Undead." }
    ]],
    ["C14B","Hideongift",      "COMMON", "Forest",  ["Shulker"],    "Happy Box",            "+2% Bonus Gift Drops per level",              "+20% Gift Drops",            ["loot","utility"],      "Jerry's Workshop / Shulkers", [
      { type: "Special", inputs: ["5× Hideonleaf", "2× Chill"], note: "Special Fusion: Hideonleaf + Chill." }
    ]],
    ["C15", "Birries",         "COMMON", "Forest",  ["Bird"],       "Yummy",                "+1.5 Foraging Fortune & +0.5 Speed per level","+15 Foraging Fortune, +5 Speed",["foraging","speed"],  "Galatea (Birds / Hunting)", [
      { type: "ID", inputs: ["5× Common Forest", "5× Common Bird"], note: "Hunt Birries in Galatea or Common Forest fusion." }
    ]],
    ["C16", "Tank Zombie",     "COMMON", "Combat",  ["Undead"],     "Undead Resistance",    "+4 Defense vs Undead mobs per level",         "+40 Undead Defense",         ["defense"],             "Catacombs / Graveyard", [
      { type: "ID", inputs: ["5× Common Undead", "5× Common Combat"], note: "Hunt Tank Zombies in Dungeons or Undead fusion." }
    ]],
    ["C17", "Crow",            "COMMON", "Forest",  ["Bird"],       "Fig Sharpening",       "+5 Sweep towards Fig Trees per level",        "+50 Fig Tree Sweep",         ["foraging"],            "Galatea (Crows)", [
      { type: "ID", inputs: ["5× Common Bird", "5× Common Forest"], note: "Hunt Crows in Galatea or Bird fusion." }
    ]],
    ["C18", "Tadgang",         "COMMON", "Water",   ["Amphibian"],  "Unity is Strength",    "+0.02 Sweep per unique Common Attribute/lvl", "+0.2 Sweep/Common Attr",     ["foraging","hunting"],  "Galatea (Ponds / Water)", [
      { type: "ID", inputs: ["2× Amphibian (Common)", "5× Common Water"], note: "Amphibian family requires only 2× per fuse." }
    ]],
    ["C19", "Zealot",          "COMMON", "Combat",  ["Ender"],      "Ender Resistance",     "+4 Defense vs Endermen per level",            "+40 Ender Defense",          ["defense"],             "The End (Dragon's Nest)", [
      { type: "ID", inputs: ["5× Common Ender", "5× Common Combat"], note: "Hunt Zealots in Dragon's Nest or Ender fusion." }
    ]],
    ["C20", "Coralot",         "COMMON", "Water",   ["Amphibian"],  "Coral Fortune",      "+1.5 Hunter Fortune in Water per level",      "+15 Water Hunter Fortune",   ["hunting","fishing"],   "Galatea Reefs / Water", [
      { type: "ID", inputs: ["2× Amphibian (Common)", "5× Common Water"], note: "Amphibian family costs 2× shards per fusion." }
    ]],
    ["C21", "Harpy",           "COMMON", "Forest",  ["Bird"],       "Wind Speed",         "+2 Speed per level",                          "+20 Speed",                  ["speed"],               "Galatea / High Canopy", [
      { type: "ID", inputs: ["5× Common Bird", "5× Common Forest"], note: "Hunt Harpies or fuse Common Bird shards." }
    ]],
    ["C22", "Mudworm",         "COMMON", "Water",   ["Worm"],       "Worm Fortune",       "+2 Mining Fortune in Crystal Hollows per lvl","+20 CH Mining Fortune",      ["mining"],              "Crystal Hollows / Bayou", [
      { type: "ID", inputs: ["5× Common Water", "5× Common Worm"], note: "Direct hunt in Bayou / Hollows or Water fusion." }
    ]],
    ["C23", "Golden Ghoul",    "COMMON", "Combat",  ["Undead"],     "Midas Touch",        "+1% Coin drop from mobs per level",           "+10% Mob Coins",             ["loot"],                "Hub (Crypts)", [
      { type: "ID", inputs: ["5× Common Undead", "5× Common Combat"], note: "Hunt Golden Ghouls in the Crypts." }
    ]],
    ["C24", "Azure",           "COMMON", "Water",   ["Elemental"],  "Azure Mana",         "+5 Intelligence per level",                   "+50 Intelligence",           ["intelligence"],        "Galatea / Water Shrines", [
      { type: "ID", inputs: ["2× Elemental (Common)", "5× Common Water"], note: "Elemental family requires only 2× per fusion." }
    ]],
    ["C25", "Bezal",           "COMMON", "Combat",  ["Demon"],      "Crimson Strength",   "+2 Strength on Crimson Isle per level",       "+20 Crimson Strength",       ["strength","damage"],   "Crimson Isle", [
      { type: "ID", inputs: ["5× Common Combat", "5× Common Demon"], note: "Hunt on Crimson Isle or fuse Combat shards." }
    ]],
    ["C26", "Yog",             "COMMON", "Combat",  ["Elemental"],  "Heat Resistance",    "+2 Heat Resistance per level",                "+20 Heat Resistance",        ["mining","defense"],    "Crystal Hollows (Magma Fields)", [
      { type: "ID", inputs: ["2× Elemental (Common)", "5× Common Combat"], note: "Hunt Yogs in Magma Fields or Elemental fusion." }
    ]],
    ["C27", "Boreal Owl",      "COMMON", "Forest",  ["Bird"],       "Owl Wisdom",         "+0.5 Taming Wisdom per level",                "+5 Taming Wisdom",           ["wisdom"],              "Galatea / Spruce Woods", [
      { type: "Special", inputs: ["5× Crow", "2× Chill"], note: "Special Fusion: Crow + Chill (or Bird + Cold)." }
    ]],
    ["C28", "Newt",            "COMMON", "Water",   ["Amphibian"],  "Newt Agility",       "+1 Speed & +1 Intelligence per level",        "+10 Speed, +10 Intelligence",["speed","intelligence"],"Galatea Ponds", [
      { type: "ID", inputs: ["2× Amphibian (Common)", "5× Common Water"], note: "Amphibian family costs 2× per fusion." }
    ]],
    ["C29", "Miner Zombie",    "COMMON", "Combat",  ["Undead"],     "Miner's Speed",      "+5 Mining Speed per level",                   "+50 Mining Speed",           ["mining","speed"],      "Deep Caverns / Dwarven Mines", [
      { type: "ID", inputs: ["5× Common Undead", "5× Common Combat"], note: "Hunt Miner Zombies in Deep Caverns." }
    ]],
    ["C30", "Bramble",         "COMMON", "Forest",  ["Plant"],      "Thorns",             "+2% Damage reflected to attackers per level", "+20% Reflected Damage",      ["defense","damage"],    "Galatea Thickets", [
      { type: "ID", inputs: ["5× Common Forest", "5× Common Plant"], note: "Direct hunt in Galatea or Common Forest fusion." }
    ]],
    ["C31", "Gecko",           "COMMON", "Forest",  ["Reptile"],    "Reptile Fortune",    "+1.5 Hunter Fortune per level",               "+15 Hunter Fortune",         ["hunting"],             "Galatea / Traps", [
      { type: "ID", inputs: ["2× Reptile (Common)", "5× Common Forest"], note: "Reptile family uses only 2× shards per fusion." }
    ]],
    ["C32", "Invisibug",       "COMMON", "Forest",  ["Bug"],        "Pest Hunter",        "+2 Farming Fortune vs Pests per level",       "+20 Pest Farming Fortune",   ["farming"],             "Garden / Galatea", [
      { type: "ID", inputs: ["5× Common Bug", "5× Common Forest"], note: "Hunt Invisibugs in Galatea or Garden." }
    ]],
    ["C33", "Piranha",         "COMMON", "Water",   ["Fish"],       "Frenzy",             "+1% Melee Damage vs Water Mobs per level",    "+10% Water Mob Damage",      ["fishing","damage"],    "Galatea / Bayou Fishing", [
      { type: "ID", inputs: ["5× Common Fish", "5× Common Water"], note: "Hunt Piranhas or fuse Common Fish shards." }
    ]],
    ["C34", "Hidoncave",       "COMMON", "Combat",  ["Shulker"],    "Cave Fortune",       "+2 Mining Fortune per level",                 "+20 Mining Fortune",         ["mining"],              "Dwarven Mines / Crystal Hollows", [
      { type: "Special", inputs: ["5× Hideonleaf", "5× Miner Zombie"], note: "Special Fusion: Hideonleaf + Miner Zombie." }
    ]],
    ["C35", "Lapis Creeper",   "COMMON", "Combat",  ["Explosive"],  "Blast Defense",      "+3 True Defense vs Explosions per level",     "+30 Blast True Defense",     ["defense"],             "Deep Caverns", [
      { type: "Special", inputs: ["5× Lapis Zombie", "5× Common Combat"], note: "Hunt Sneaky Creepers or fuse Lapis Zombie." }
    ]],
    ["C36", "Wither Specter",  "COMMON", "Combat",  ["Undead"],     "Wither Resistance",  "+1% Damage reduction from Withers per level", "+10% Wither Resistance",     ["defense"],             "Crimson Isle / Catacombs", [
      { type: "ID", inputs: ["5× Common Undead", "5× Common Combat"], note: "Hunt Wither Specters on Crimson Isle." }
    ]],

    // ========================= UNCOMMON (64 to Max) =========================
    ["U1",  "Skeletal",        "UNCOMMON", "Combat", ["Undead"],    "Bone Plating",       "+2 Crit Damage per level",                    "+20 Crit Damage",            ["crit","damage"],       "Spider's Den / Catacombs", [
      { type: "ID", inputs: ["5× Common/Uncommon Undead", "5× Combat Shard"], note: "Upgrade Common Undead via ID Fusion or hunt Skeletons." }
    ]],
    ["U2",  "Rain Slime",      "UNCOMMON", "Water",  ["Slime"],     "Rainy Fortune",      "+2 Fishing Speed during Rain per level",      "+20 Rain Fishing Speed",     ["fishing","speed"],     "Spider's Den / Park (Rain)", [
      { type: "ID", inputs: ["5× Common/Uncommon Water", "5× Slime Shard"], note: "Hunt Rain Slimes or fuse Water shards." }
    ]],
    ["U3",  "Mossybit",        "UNCOMMON", "Forest", ["Plant"],     "Mossy Growth",       "+4 Health per level",                         "+40 Health",                 ["health"],              "Galatea", [
      { type: "ID", inputs: ["5× Verdant / Forest", "5× Uncommon Shard"], note: "Fuse Common Forest shards up to Uncommon." }
    ]],
    ["U4",  "Bambuleaf",       "UNCOMMON", "Forest", ["Plant"],     "Bamboo Sweep",       "+1.5 Sweep per level",                        "+15 Sweep",                  ["foraging"],            "Galatea Bamboo Groves", [
      { type: "Special", inputs: ["5× Hideonleaf", "5× Verdant"], note: "Special Fusion: Hideonleaf + Verdant." }
    ]],
    ["U6",  "Sylvan",          "UNCOMMON", "Forest", ["Elemental"], "Sylvan Wisdom",      "+0.5 Foraging Wisdom & +1 Sweep per level",   "+5 Foraging Wisdom, +10 Sweep", ["wisdom","foraging"], "Galatea", [
      { type: "Special", inputs: ["5× Grove", "2× Mist"], note: "Special Fusion: Grove + Mist (Elemental costs 2×)." }
    ]],
    ["U7",  "Cascade",         "UNCOMMON", "Water",  ["Elemental"], "Cascade Flow",       "+1 Sea Creature Chance per 2 levels",         "+5 Sea Creature Chance",     ["fishing"],             "Galatea Waterfalls", [
      { type: "Special", inputs: ["2× Mist", "2× Azure"], note: "Special Fusion: Mist + Azure (both Elemental = 2× each)." }
    ]],
    ["U8",  "Bolt",            "UNCOMMON", "Combat", ["Elemental"], "Lightning Reflex",   "+1.5 Bonus Attack Speed & +1 Speed per lvl",  "+15 Attack Speed, +10 Speed",["speed","damage"],      "Fusion / Storm Hunting", [
      { type: "Special", inputs: ["2× Flash", "2× Azure"], note: "Special Fusion: Flash + Azure (Elemental = 2× each)." }
    ]],
    ["U9",  "Tempest",         "UNCOMMON", "Water",  ["Elemental"], "Stormcaller",        "+2 Magic Find during Thunder/Rain per level", "+20 Storm Magic Find",       ["magic_find","fishing"],"Fishing (Storm) / Fusion", [
      { type: "Special", inputs: ["2× Flash", "2× Mist"], note: "Special Fusion: Flash + Mist (Elemental = 2× each)." }
    ]],
    ["U10", "Heron",           "UNCOMMON", "Water",  ["Bird"],      "Heron Patience",     "+1 Double Hook Chance per 2 levels",          "+5% Double Hook Chance",     ["fishing"],             "Galatea Wetlands", [
      { type: "ID", inputs: ["5× Bird Shard", "5× Water Shard"], note: "Hunt Herons or fuse Bird + Water." }
    ]],
    ["U11", "Frog",            "UNCOMMON", "Water",  ["Amphibian"], "Frog Leap",          "+2 Speed & +1% Jump Height per level",        "+20 Speed",                  ["speed","utility"],     "Galatea / Bayou", [
      { type: "Special", inputs: ["2× Tadgang", "2× Newt"], note: "Special Fusion: Tadgang + Newt (Amphibian = 2× each)." }
    ]],
    ["U12", "Snapping Turtle", "UNCOMMON", "Water",  ["Reptile"],   "Shell Defense",      "+4 Defense & +1 True Defense per level",      "+40 Defense, +10 True Def",  ["defense"],             "Galatea / Bayou", [
      { type: "ID", inputs: ["2× Reptile (Common/Uncommon)", "5× Water Shard"], note: "Reptile family uses 2× shards per fusion." }
    ]],
    ["U13", "Viper",           "UNCOMMON", "Combat", ["Reptile"],   "Hunter's Fang",      "+1% Damage & +2 Hunter Fortune vs Reptiles per level", "+10% Reptile DMG, +20 Hunt Ft", ["damage","hunting"], "Galatea Jungle", [
      { type: "ID", inputs: ["2× Reptile (Common/Uncommon)", "5× Combat Shard"], note: "Hunt Vipers or fuse Reptile + Combat." }
    ]],
    ["U14", "Moth",            "UNCOMMON", "Forest", ["Bug"],       "Lunar Pollen",       "+3 Farming Fortune per level",                "+30 Farming Fortune",        ["farming"],             "Garden (Pests) / Galatea", [
      { type: "ID", inputs: ["5× Bug Shard", "5× Forest Shard"], note: "Hunt Moths in Garden or fuse Bug shards." }
    ]],
    ["U15", "Firefly",         "UNCOMMON", "Forest", ["Bug"],       "Glowing Swarm",      "+2% Pest Chance & +2 Farming Fortune per lvl","+20% Pest Chance, +20 FF",   ["farming","loot"],      "Garden / Galatea at Night", [
      { type: "ID", inputs: ["5× Bug Shard", "2× Flash"], note: "Hunt Fireflies at night or fuse Bug + Flash." }
    ]],
    ["U16", "Praying Mantis",  "UNCOMMON", "Forest", ["Bug"],       "Mantis Strike",      "+1.5 Ferocity per level",                     "+15 Ferocity",               ["damage","crit"],       "Garden / Galatea", [
      { type: "Special", inputs: ["5× Invisibug", "5× Voracious Spider"], note: "Special Fusion: Invisibug + Voracious Spider." }
    ]],
    ["U17", "Earthworm",       "UNCOMMON", "Forest", ["Worm"],      "Infiltration",       "+4 Farming Fortune in Garden plots per level", "+40 Farming Fortune",       ["farming"],             "Garden (Earthworm Pest)", [
      { type: "ID", inputs: ["5× Mudworm / Worm", "5× Forest Shard"], note: "Hunt Earthworms in Garden or fuse Mudworm + Forest." }
    ]],
    ["U18", "Banshee",         "UNCOMMON", "Combat", ["Phantom"],   "Wail of Power",      "+6 Intelligence per level",                   "+60 Intelligence",           ["intelligence"],        "Galatea / Crypts", [
      { type: "Special", inputs: ["5× Phanpyre", "5× Phanflare"], note: "Special Fusion: Phanpyre + Phanflare." }
    ]],
    ["U19", "Magma Slug",      "UNCOMMON", "Water",  ["Slime"],     "Lava Fisher",        "+1.5 Trophy Fish Chance per level",           "+15% Trophy Fish Chance",    ["fishing"],             "Crimson Isle Lava Fishing", [
      { type: "ID", inputs: ["5× Water/Slime Shard", "5× Crimson/Fire Shard"], note: "Lava fish Magma Slugs on Crimson Isle." }
    ]],
    ["U20", "Spore",           "UNCOMMON", "Forest", ["Plant"],     "Mycelium Fortune",   "+3 Farming Fortune on Mushrooms per level",   "+30 Mushroom Fortune",       ["farming"],             "Crimson Isle / Galatea", [
      { type: "ID", inputs: ["5× Plant Shard", "5× Uncommon Forest"], note: "Hunt Spore mobs or fuse Plant shards." }
    ]],
    ["U21", "Glacite Walker",  "UNCOMMON", "Combat", ["Undead"],    "Glacite Mining",     "+6 Mining Speed & +2 Mining Fortune per lvl", "+60 Mining Speed, +20 MF",   ["mining"],              "Dwarven Mines (Great Ice Wall)", [
      { type: "Special", inputs: ["5× Miner Zombie", "2× Chill"], note: "Special Fusion: Miner Zombie + Chill, or hunt Glacite Walkers." }
    ]],
    ["U22", "Treasure Hoarder","UNCOMMON", "Combat", ["Human"],     "Starfall Hunter",    "+2% Treasure / Powder drops per level",       "+20% Powder & Starfall",     ["mining","loot"],       "Dwarven Mines", [
      { type: "ID", inputs: ["5× Miner Zombie", "5× Golden Ghoul"], note: "Hunt Treasure Hoarders in Dwarven Mines." }
    ]],
    ["U23", "Obsidian Defender","UNCOMMON","Combat", ["Ender"],     "Obsidian Shield",    "+5 Defense & +1 Speed per level",             "+50 Defense, +10 Speed",     ["defense","speed"],     "The End", [
      { type: "ID", inputs: ["5× Zealot", "5× Tank Zombie"], note: "Hunt Obsidian Defenders in The End." }
    ]],
    ["U24", "Matcho",          "UNCOMMON", "Combat", ["Elemental"], "Matcho Strength",    "+3 Strength per level",                       "+30 Strength",               ["strength"],            "Crimson Isle", [
      { type: "ID", inputs: ["2× Elemental (Uncommon)", "5× Bezal"], note: "Hunt Matchos on Crimson Isle or Elemental fusion." }
    ]],
    ["U25", "Pufferfish",      "UNCOMMON", "Water",  ["Fish"],      "Spiky Scales",       "+1% Sea Creature Damage & +2 Defense per lvl","+10% SC DMG, +20 Defense",   ["fishing","defense"],   "Bayou / Fishing", [
      { type: "ID", inputs: ["5× Cod / Piranha", "5× Uncommon Water"], note: "Hunt Pufferfish or fuse Common Fish shards." }
    ]],
    ["U26", "Seagull",         "UNCOMMON", "Water",  ["Bird"],      "Scavenger",          "+1.5% Treasure Chance while fishing per lvl", "+15% Fishing Treasure",      ["fishing","loot"],      "Galatea Coast / Bayou", [
      { type: "ID", inputs: ["5× Bird Shard", "5× Water Shard"], note: "Hunt Seagulls or fuse Bird + Water." }
    ]],
    ["U27", "Hideonbox",       "UNCOMMON", "Combat", ["Shulker"],   "Box Hoarder",        "+2% Hunting Box & Sack value/space per lvl",  "+20% Box Capacity Bonus",    ["hunting","utility"],   "Galatea / Fusion", [
      { type: "Special", inputs: ["5× Hideonleaf", "5× Hidoncave"], note: "Special Fusion: Hideonleaf + Hidoncave." }
    ]],
    ["R5B", "Toad",            "RARE", "Water",      ["Amphibian"], "Frog Legs",          "Frogs have a +10% chance to jump 1 less time per level", "Frogs jump 1 less time (100%)", ["hunting","utility"], "Backwater Bayou", [
      { type: "Special", inputs: ["2× Frog", "2× Coralot"], note: "Special Fusion: Frog + Coralot (Amphibian = 2× each)." }
    ]],
    ["U29", "Lizard King",     "UNCOMMON", "Forest", ["Reptile"],   "Monarch Scales",     "+2 Hunter Fortune per level",                 "+20 Hunter Fortune",         ["hunting"],             "Galatea / Fusion", [
      { type: "Special", inputs: ["2× Gecko", "2× Viper"], note: "Special Fusion: Gecko + Viper (Reptile = 2× each)." }
    ]],
    ["U30", "Sludge",          "UNCOMMON", "Combat", ["Slime"],     "Sludge Fortune",     "+3% Sludge Juice & Gemstone drops per level", "+30% Sludge Drops",          ["mining","loot"],       "Crystal Hollows (Jungle)", [
      { type: "ID", inputs: ["5× Rain Slime", "5× Mudworm"], note: "Hunt Sludges in Crystal Hollows Jungle." }
    ]],

    // =========================== RARE (48 to Max) ===========================
    ["R1",  "Terra",           "RARE", "Forest",  ["Elemental"],    "Terra Fortune",      "+4 Mining Fortune & +3 Foraging Fortune/lvl", "+40 Mining, +30 Foraging Ft",["mining","foraging"],   "Fusion / Galatea", [
      { type: "Special", inputs: ["2× Sylvan", "5× Mossybit"], note: "Special Fusion: Sylvan + Mossybit (Elemental = 2×)." }
    ]],
    ["R2",  "Tide",            "RARE", "Water",   ["Elemental"],    "Tidal Surge",        "+1.5 Fishing Speed & +0.5 SCC per level",     "+15 Fish Speed, +5 SCC",     ["fishing"],             "Fusion / Bayou", [
      { type: "Special", inputs: ["2× Cascade", "2× Mist"], note: "Special Fusion: Cascade + Mist (Elemental = 2× each)." }
    ]],
    ["R3",  "Quake",           "RARE", "Combat",  ["Elemental"],    "Seismic Impact",     "+3 Strength & +2 Crit Damage per level",      "+30 Strength, +20 Crit DMG", ["strength","crit"],     "Fusion / Dwarven Mines", [
      { type: "Special", inputs: ["2× Yog", "2× Terra"], note: "Special Fusion: Yog + Terra (Elemental = 2× each)." }
    ]],
    ["R4",  "Blaze",           "RARE", "Combat",  ["Elemental"],    "Blazing Aura",       "+3% Damage vs Blazes & +2 Strength per lvl",  "+30% Blaze DMG, +20 Str",    ["damage","strength"],   "Crimson Isle / Blaze Slayer", [
      { type: "Special", inputs: ["2× Matcho", "5× Phanflare"], note: "Special Fusion: Matcho + Phanflare or hunt Blazes." }
    ]],
    ["R5",  "Phantom",         "RARE", "Combat",  ["Phantom"],      "Spectral Strike",    "+3 Crit Damage & +0.5 Crit Chance per level", "+30 Crit DMG, +5 Crit Ch",   ["crit","damage"],       "Galatea / Spooky / Fusion", [
      { type: "Special", inputs: ["5× Banshee", "5× Phanpyre"], note: "Special Fusion: Banshee + Phanpyre." }
    ]],
    ["R6",  "Salmon",          "RARE", "Water",   ["Fish"],         "Upstream",           "+2 Fishing Speed & +0.5 Fishing Wisdom/lvl",  "+20 Fish Speed, +5 Wisdom",  ["fishing","wisdom"],    "Galatea Rivers / Fishing", [
      { type: "ID", inputs: ["5× Cod / Piranha", "5× Uncommon Fish"], note: "Direct Fishing hunt or Fish ID Fusion." }
    ]],
    ["R7",  "Water Hydra",     "RARE", "Water",   ["Reptile"],      "Hydra Double Hook",  "+1% Double Hook Chance per level",            "+10% Double Hook Chance",    ["fishing"],             "Water Fishing (Hydra)", [
      { type: "Special", inputs: ["2× Snapping Turtle", "2× Cascade"], note: "Hunt Water Hydras or fuse Snapping Turtle + Cascade." }
    ]],
    ["R8",  "Loch Emperor",    "RARE", "Water",   ["Fish"],         "Sea Wisdom",         "+1.5 Fishing Wisdom per level",              "+15 Fishing Wisdom",         ["fishing","wisdom"],    "Water Fishing (Loch Emperor)", [
      { type: "ID", inputs: ["5× Rare Water Shard", "5× Fish Shard"], note: "Hunt Loch Emperors while fishing or Rare Water fusion." }
    ]],
    ["R9",  "Alligator",       "RARE", "Water",   ["Reptile"],      "Apex Bite",          "+3% Damage to Sea Creatures & +2 Hunter Ft",  "+30% SC DMG, +20 Hunter Ft", ["fishing","hunting","damage"], "Backwater Bayou", [
      { type: "Special", inputs: ["2× Snapping Turtle", "2× Lizard King"], note: "Special Fusion: Snapping Turtle + Lizard King (Reptile = 2×)." }
    ]],
    ["R10", "Python",          "RARE", "Forest",  ["Reptile"],      "Constrictor",        "+3 Strength & +2 Hunter Fortune per level",   "+30 Strength, +20 Hunter Ft",["strength","hunting"],  "Galatea / Fusion", [
      { type: "Special", inputs: ["2× Viper", "2× Lizard King"], note: "Special Fusion: Viper + Lizard King (Reptile = 2×)." }
    ]],
    ["R11", "King Cobra",      "RARE", "Forest",  ["Reptile"],      "Cobra Reflex",       "+2 Attack Speed & +2 Crit Damage per level",  "+20 Attack Speed, +20 CD",   ["speed","crit"],        "Galatea / Fusion", [
      { type: "Special", inputs: ["2× Python", "2× Viper"], note: "Special Fusion: Python + Viper (Reptile = 2× each)." }
    ]],
    ["R12", "Bullfrog",        "RARE", "Water",   ["Amphibian"],    "Swamp King",         "+2.5 Hunter Fortune & +5 Health per level",   "+25 Hunter Ft, +50 Health",  ["hunting","health"],    "Backwater Bayou / Fusion", [
      { type: "Special", inputs: ["2× Toad", "2× Frog"], note: "Special Fusion: Toad + Frog (Amphibian = 2× each)." }
    ]],
    ["R13", "Salamander",      "RARE", "Combat",  ["Amphibian"],    "Ember Amphibian",    "+3 Strength & +2 Magic Find in Nether/lvl",   "+30 Str, +20 Nether MF",     ["strength","magic_find"],"Crimson Isle / Fusion", [
      { type: "Special", inputs: ["2× Newt", "2× Matcho"], note: "Special Fusion: Newt + Matcho (2× each)." }
    ]],
    ["R14", "Axolotl",         "RARE", "Water",   ["Amphibian"],    "Regeneration",       "+3 Vitality & +2 Mending per level",          "+30 Vitality, +20 Mending",  ["health","defense"],    "Galatea Caves / Fusion", [
      { type: "Special", inputs: ["2× Coralot", "2× Mist"], note: "Special Fusion: Coralot + Mist (2× each)." }
    ]],
    ["R15", "Falcon",          "RARE", "Forest",  ["Bird"],         "Keen Eye",           "+1 Magic Find & +2 Speed per level",          "+10 Magic Find, +20 Speed",  ["magic_find","speed"],  "Galatea / Fusion", [
      { type: "Special", inputs: ["5× Harpy", "5× Heron"], note: "Special Fusion: Harpy + Heron." }
    ]],
    ["R16", "Snow Owl",        "RARE", "Forest",  ["Bird"],         "Arctic Wisdom",      "+1 Wisdom (Mining & Foraging) per level",     "+10 Mining & Foraging Wis",  ["wisdom","mining","foraging"], "Jerry's Workshop / Fusion", [
      { type: "Special", inputs: ["5× Boreal Owl", "2× Chill"], note: "Special Fusion: Boreal Owl + Chill." }
    ]],
    ["R17", "Beetle",          "RARE", "Forest",  ["Bug"],          "Carapace",           "+5 Farming Fortune & +3 Defense per level",   "+50 Farming Ft, +30 Def",    ["farming","defense"],   "Garden Pests / Fusion", [
      { type: "Special", inputs: ["5× Moth", "5× Termite"], note: "Special Fusion: Moth + Termite." }
    ]],
    ["R18", "Locust",          "RARE", "Forest",  ["Bug"],          "Swarm Harvest",      "+6 Farming Fortune per level",                "+60 Farming Fortune",        ["farming"],             "Garden (Locust Pest)", [
      { type: "Special", inputs: ["5× Firefly", "5× Praying Mantis"], note: "Special Fusion: Firefly + Praying Mantis or Garden Pest." }
    ]],
    ["R19", "Scarab",          "RARE", "Combat",  ["Bug"],          "Golden Shell",       "+2% Coin drops & +3 Mining Fortune per lvl",  "+20% Coins, +30 Mining Ft",  ["loot","mining"],       "Crystal Hollows / Fusion", [
      { type: "Special", inputs: ["5× Beetle", "5× Golden Ghoul"], note: "Special Fusion: Beetle + Golden Ghoul." }
    ]],
    ["R20", "Hideonring",      "RARE", "Combat",  ["Shulker"],      "Ring Finder",        "+1 Magic Find & +2 Hunter Fortune per level", "+10 Magic Find, +20 Hunt Ft",["magic_find","hunting"],"Galatea / Fusion", [
      { type: "Special", inputs: ["5× Hideonbox", "5× Hideongift"], note: "Special Fusion: Hideonbox + Hideongift." }
    ]],
    ["R21", "Wither Skeleton", "RARE", "Combat",  ["Undead"],       "Wither Affinity",    "+3% Damage to Wither Mobs per level",         "+30% Wither Damage",         ["damage"],              "Catacombs / Crimson Isle", [
      { type: "Special", inputs: ["5× Skeletal", "5× Wither Specter"], note: "Special Fusion: Skeletal + Wither Specter." }
    ]],
    ["R22", "Enderman",        "RARE", "Combat",  ["Ender"],        "Zealot Luck",        "+2% Special Zealot & Ender drop chance/lvl",  "+20% Ender Drop Chance",     ["loot","magic_find"],   "The End (Void Sepulture)", [
      { type: "Special", inputs: ["5× Zealot", "5× Obsidian Defender"], note: "Special Fusion: Zealot + Obsidian Defender." }
    ]],
    ["R23", "Automaton",       "RARE", "Combat",  ["Construct"],    "Robot Parts",        "+3% Automaton Part drop chance & +5 Mining Spd", "+30% Parts, +50 Mining Spd", ["mining","loot"],   "Crystal Hollows (Precursor)", [
      { type: "ID", inputs: ["5× Uncommon/Rare Combat", "5× Construct Shard"], note: "Hunt Automatons in Precursor Remnants." }
    ]],
    ["R24", "Butterfly",       "RARE", "Forest",  ["Bug"],          "Butterfly Luck",     "+1 Magic Find & +1 Pet Luck per level",       "+10 Magic Find, +10 Pet Lck",["magic_find"],          "Galatea / Crystal Hollows", [
      { type: "Special", inputs: ["5× Moth", "5× Firefly"], note: "Special Fusion: Moth + Firefly." }
    ]],
    ["R25", "Bal",             "RARE", "Combat",  ["Elemental"],    "Pristine Heat",      "+0.15 Pristine & +2% All Stats in Magma/lvl", "+1.5 Pristine",              ["mining"],              "Crystal Hollows (Khazad-dûm)", [
      { type: "Special", inputs: ["2× Yog", "2× Blaze"], note: "Hunt Bal or fuse Yog + Blaze (Elemental = 2× each)." }
    ]],
    ["R26", "Lava Blaze",      "RARE", "Water",   ["Elemental"],    "Magma Fisher",       "+2 Fishing Speed in Lava per level",          "+20 Lava Fishing Speed",     ["fishing","speed"],     "Crimson Isle Lava Fishing", [
      { type: "Special", inputs: ["2× Blaze", "5× Magma Slug"], note: "Lava fish or fuse Blaze + Magma Slug." }
    ]],
    ["R27", "Strider",         "RARE", "Water",   ["Reptile"],      "Lava Strider",       "+2 Trophy Fish Chance & +2 Speed per level",  "+20% Trophy Fish, +20 Spd",  ["fishing","speed"],     "Crimson Isle", [
      { type: "ID", inputs: ["2× Reptile (Rare)", "5× Magma Slug"], note: "Hunt Striders on Crimson Isle or Reptile fusion." }
    ]],
    ["R28", "Megalodon",       "RARE", "Water",   ["Fish"],         "Blood in the Water", "+3% Damage vs Fishing Mobs & +2 Strength/lvl","+30% Sea DMG, +20 Strength", ["fishing","strength","damage"], "Fishing Festival (Sharks)", [
      { type: "Special", inputs: ["5× Piranha", "5× Salmon"], note: "Fishing Festival Sharks or Special Fusion." }
    ]],
    ["R29", "Ent",             "RARE", "Forest",  ["Tree"],         "Ancient Bark",       "+4 Foraging Fortune & +1.5 Sweep per level",  "+40 Foraging Ft, +15 Sweep", ["foraging"],            "Galatea Ancient Forest", [
      { type: "Special", inputs: ["5× Grove", "5× Bambuleaf"], note: "Special Fusion: Grove + Bambuleaf." }
    ]],
    ["R30", "Echo",            "RARE", "Forest",  ["Phantom"],      "Echo Resonance",     "+1% chance to double shard drops per level",  "+10% Double Shard Drops",    ["hunting","utility","loot"], "Galatea / Fusion", [
      { type: "Special", inputs: ["5× Banshee", "5× Hideonbox"], note: "Special Fusion: Banshee + Hideonbox." }
    ]],

    // =========================== EPIC (32 to Max) ===========================
    ["E1",  "Inferno",         "EPIC", "Combat",  ["Elemental"],    "Inferno Wrath",      "+4 Strength & +3 Crit Damage per level",      "+40 Strength, +30 Crit DMG", ["strength","crit","damage"], "Crimson Isle / Fusion", [
      { type: "Special", inputs: ["2× Blaze", "2× Quake"], note: "Special Fusion: Blaze + Quake (Elemental = 2× each)." }
    ]],
    ["E2",  "Glacier",         "EPIC", "Water",   ["Elemental"],    "Permafrost",         "+5 Mining Fortune & +3 Cold Resistance/lvl",  "+50 Mining Ft, +30 Cold Res",["mining","defense"],    "Glacite Mineshafts / Fusion", [
      { type: "Special", inputs: ["2× Chill", "5× Glacite Walker"], note: "Special Fusion: Chill + Glacite Walker." }
    ]],
    ["E3",  "Cyclone",         "EPIC", "Water",   ["Elemental"],    "Eye of the Storm",   "+2 Fishing Speed & +1% Double Hook per lvl",  "+20 Fish Spd, +10% Dbl Hook",["fishing","speed"],     "Fusion", [
      { type: "Special", inputs: ["2× Tempest", "2× Tide"], note: "Special Fusion: Tempest + Tide (Elemental = 2× each)." }
    ]],
    ["E4",  "Golem",           "EPIC", "Combat",  ["Construct"],    "Iron Bastion",       "+8 Defense & +10 Health per level",           "+80 Defense, +100 Health",   ["defense","health"],    "Endstone Protector / Dungeons", [
      { type: "Special", inputs: ["5× Automaton", "5× Obsidian Defender"], note: "Special Fusion: Automaton + Obsidian Defender." }
    ]],
    ["E5",  "Vampire",         "EPIC", "Combat",  ["Undead"],       "Blood Siphon",       "+2 Vitality & +2% Lifesteal per level",       "+20 Vitality, +20% Lifesteal",["health","damage"],    "Rift (Stillgore Château)", [
      { type: "Special", inputs: ["5× Phantom", "5× Wither Skeleton"], note: "Rift Vampire Slayer or Special Fusion." }
    ]],
    ["E6",  "Phoenix",         "EPIC", "Combat",  ["Bird"],         "Rebirth Flame",      "+2 Magic Find & +3 Strength per level",       "+20 Magic Find, +30 Str",    ["magic_find","strength"],"Fusion / Rare Drop", [
      { type: "Special", inputs: ["5× Falcon", "2× Blaze"], note: "Special Fusion: Falcon + Blaze (Blaze Elemental = 2×)." }
    ]],
    ["L15B","Kraken",          "LEGENDARY", "Combat",["Squid"],       "Vitality",           "+2 Vitality per level",                      "+20 Vitality",               ["health"],              "Kuudra / Fusion", [
      { type: "Special", inputs: ["5× Night Squid", "5× Loch Emperor"], note: "Special Fusion: Night Squid + Loch Emperor." }
    ]],
    ["E8",  "Leviathan",       "EPIC", "Water",   ["Reptile"],      "Deep Sovereign",     "+1.5% Double Hook & +3 Hunter Fortune/lvl",   "+15% Double Hook, +30 Hunt", ["fishing","hunting"],   "Fusion", [
      { type: "Special", inputs: ["2× Water Hydra", "2× Alligator"], note: "Special Fusion: Water Hydra + Alligator (Reptile = 2×)." }
    ]],
    ["E9",  "Basilisk",        "EPIC", "Forest",  ["Reptile"],      "Petrifying Gaze",    "+4 Crit Damage & +3 Hunter Fortune per lvl",  "+40 Crit DMG, +30 Hunt Ft",  ["crit","hunting"],      "Fusion", [
      { type: "Special", inputs: ["2× King Cobra", "2× Python"], note: "Special Fusion: King Cobra + Python (Reptile = 2×)." }
    ]],
    ["E10", "Dryad",           "EPIC", "Forest",  ["Plant"],        "Forest Heart",       "+6 Foraging Fortune & +2 Sweep per level",    "+60 Foraging Ft, +20 Sweep", ["foraging"],            "Galatea / Fusion", [
      { type: "Special", inputs: ["5× Ent", "2× Terra"], note: "Special Fusion: Ent + Terra (Terra Elemental = 2×)." }
    ]],
    ["E11", "Titanoboa",       "EPIC", "Forest",  ["Reptile"],      "Colossal Scales",    "+3.5 Hunter Fortune & +5 Strength per level", "+35 Hunter Ft, +50 Strength",["hunting","strength"],  "Galatea / Fusion", [
      { type: "Special", inputs: ["2× Python", "5× Ent"], note: "Special Fusion: Python + Ent (Reptile = 2×)." }
    ]],
    ["E12", "Goliath Frog",    "EPIC", "Water",   ["Amphibian"],    "Amphibian Mastery",  "+4 Hunter Fortune & +2 Fishing Speed per lvl","+40 Hunter Ft, +20 Fish Spd",["hunting","fishing"],   "Backwater Bayou / Fusion", [
      { type: "Special", inputs: ["2× Bullfrog", "2× Axolotl"], note: "Special Fusion: Bullfrog + Axolotl (Amphibian = 2×)." }
    ]],
    ["E13", "Queen Bee",       "EPIC", "Forest",  ["Bug"],          "Royal Nectar",       "+8 Farming Fortune & +1 Pet Luck per level",  "+80 Farming Ft, +10 Pet Lck",["farming","magic_find"],"Garden / Fusion", [
      { type: "Special", inputs: ["5× Locust", "5× Butterfly"], note: "Special Fusion: Locust + Butterfly." }
    ]],
    ["E14", "Scatha",          "EPIC", "Combat",  ["Worm"],         "Gemstone Hoarder",   "+8 Mining Fortune & +0.15 Pristine per level","+80 Mining Ft, +1.5 Pristine",["mining"],             "Crystal Hollows (Scatha)", [
      { type: "Special", inputs: ["5× Earthworm", "5× Scarab"], note: "Hunt Scathas or Special Fusion: Earthworm + Scarab." }
    ]],
    ["E15", "Wither",          "EPIC", "Combat",  ["Undead"],       "Catacombs Wisdom",   "+1.5 Catacombs Wisdom per level",             "+15 Catacombs Wisdom",       ["wisdom","damage"],     "Catacombs (F7 / M7) / Fusion", [
      { type: "Special", inputs: ["5× Wither Skeleton", "5× Phantom"], note: "Special Fusion: Wither Skeleton + Phantom." }
    ]],
    ["E16", "Shellwise",       "EPIC", "Water",   ["Reptile"],      "Shellwise Immunity", "+10% Knockback Resistance per level (100% at X)", "100% Knockback Immunity", ["defense","utility"],   "Galatea (Turtle Hunting) / Fusion", [
      { type: "Special", inputs: ["2× Snapping Turtle", "5× Hideonring"], note: "Special Fusion: Snapping Turtle + Hideonring (or Turtle hunting)." }
    ]],
    ["E17", "Thunder",         "EPIC", "Water",   ["Elemental"],    "Thunderlord",        "+4 Crit Damage & +2 Bonus Attack Speed/lvl",  "+40 Crit DMG, +20 Atk Spd",  ["crit","speed","fishing"],"Crimson Isle Lava Fishing", [
      { type: "Special", inputs: ["2× Bolt", "2× Lava Blaze"], note: "Lava fish Thunder or fuse Bolt + Lava Blaze (2× each)." }
    ]],
    ["E18", "Vanquisher",      "EPIC", "Combat",  ["Demon"],        "Nether Star",        "+2% Crimson Isle Drops & +4 Strength per lvl","+20% Crimson Drops, +40 Str",["loot","strength"],     "Crimson Isle (Vanquishers)", [
      { type: "Special", inputs: ["5× Bezal", "5× Wither Skeleton"], note: "Hunt Vanquishers or fuse Bezal + Wither Skeleton." }
    ]],
    ["E19", "Voidgloom",       "EPIC", "Combat",  ["Ender"],        "Void Mastery",       "+1.5 Combat Wisdom & +3% Ender DMG per lvl",  "+15 Combat Wis, +30% End DMG",["wisdom","damage"],    "Enderman Slayer / Fusion", [
      { type: "Special", inputs: ["5× Enderman", "5× Phantom"], note: "Enderman Slayer or Special Fusion: Enderman + Phantom." }
    ]],
    ["E20", "Hideonshard",     "EPIC", "Forest",  ["Shulker"],      "Shard Synergy",      "+2% Fusion Output Bonus Chance per level",    "+20% Bonus Fusion Output",   ["hunting","utility"],   "Fusion", [
      { type: "Special", inputs: ["5× Hideonring", "5× Echo"], note: "Special Fusion: Hideonring + Echo." }
    ]],
    ["E21", "Griffin",         "EPIC", "Combat",  ["Bird"],         "Mythological Luck",  "+2 Magic Find & +2% Diana Drops per level",   "+20 Magic Find, +20% Diana", ["magic_find","loot"],   "Mythological Ritual / Fusion", [
      { type: "Special", inputs: ["5× Falcon", "5× Snow Owl"], note: "Mythological event or Special Fusion: Falcon + Snow Owl." }
    ]],
    ["E22", "Golden Goblin",   "EPIC", "Combat",  ["Human"],        "Goblin Wealth",      "+3% Mithril/Gemstone Powder per level",       "+30% Powder Gain",           ["mining","loot"],       "Dwarven Mines / Crystal Hollows", [
      { type: "Special", inputs: ["5× Treasure Hoarder", "5× Golden Ghoul"], note: "Hunt Golden Goblins or fuse Treasure Hoarder + Golden Ghoul." }
    ]],
    ["E23", "Revenant",        "EPIC", "Combat",  ["Undead"],       "Slayer Wisdom",      "+1.5 Slayer Wisdom (All Slayers) per level",  "+15 Slayer Wisdom",          ["wisdom"],              "Zombie Slayer / Fusion", [
      { type: "Special", inputs: ["5× Tank Zombie", "5× Vampire"], note: "Slayer drop or Special Fusion." }
    ]],
    ["E24", "Sven",            "EPIC", "Combat",  ["Beast"],        "Pack Leader",        "+2 True Defense & +2 Crit Damage per level",  "+20 True Def, +20 Crit DMG", ["defense","crit"],      "Wolf Slayer / Fusion", [
      { type: "ID", inputs: ["5× Rare/Epic Combat", "5× Beast Shard"], note: "Wolf Slayer or Epic Combat ID Fusion." }
    ]],
    ["E25", "Tarantula",       "EPIC", "Combat",  ["Arthropod"],    "Silk Weaver",        "+2 Crit Chance & +3 Crit Damage per level",   "+20 Crit Ch, +30 Crit DMG",  ["crit","damage"],       "Spider Slayer / Fusion", [
      { type: "Special", inputs: ["5× Voracious Spider", "5× Praying Mantis"], note: "Spider Slayer or Special Fusion." }
    ]],
    ["E26", "Jormungandr",     "EPIC", "Water",   ["Reptile"],      "World Serpent",      "+4 Hunter Fortune & +1.5% Double Hook/lvl",   "+40 Hunter Ft, +15% Dbl Hk", ["hunting","fishing"],   "Fusion", [
      { type: "Special", inputs: ["2× Leviathan", "2× Titanoboa"], note: "Special Fusion: Leviathan + Titanoboa (Reptile = 2× each)." }
    ]],
    ["E27", "Moonglade Spirit","EPIC", "Forest",  ["Elemental"],    "Moonglade Wisdom",   "+2 Foraging Wisdom & +2 Hunting Wisdom/lvl",  "+20 Foraging & Hunting Wis", ["wisdom","foraging","hunting"], "Galatea Moonglade / Fusion", [
      { type: "Special", inputs: ["2× Sylvan", "5× Echo"], note: "Special Fusion: Sylvan + Echo." }
    ]],

    // ======================== LEGENDARY (24 to Max) =========================
    ["L1",  "Chameleon",       "LEGENDARY", "Forest", ["Reptile"],  "Chameleon Fusion",   "+2 Hunter Fortune per level; Wildcard 1× Fusion catalyst", "+20 Hunter Fortune (1× Fuse)", ["hunting","utility"], "Galatea / Hunting Box (Ultra Rare)", [
      { type: "Chameleon", inputs: ["1× Chameleon + 5× Target Shard"], note: "Chameleon ONLY costs 1× shard per fusion and can step up/mutate almost any shard along its ID fusion chain!" }
    ]],
    ["L2",  "Tiamat",          "LEGENDARY", "Combat", ["Reptile"],  "Dragon's Might",     "+5 Strength & +5 Crit Damage per level",      "+50 Strength, +50 Crit DMG", ["strength","crit","damage"], "Fusion (Endgame)", [
      { type: "Special", inputs: ["2× Basilisk", "2× Inferno"], note: "Special Fusion: Basilisk + Inferno (both 2× family cost!)." }
    ]],
    ["L3",  "Apex Dragon",     "LEGENDARY", "Combat", ["Reptile"],  "Apex Predator",      "+1.5% Final Damage to Bosses & +3 Magic Find", "+15% Boss DMG, +30 MF",     ["damage","magic_find"], "The End / Fusion", [
      { type: "Special", inputs: ["2× Tiamat", "5× Voidgloom"], note: "Special Fusion: Tiamat (2×) + Voidgloom (5×)." }
    ]],
    ["L4",  "Lord Jawbus",     "LEGENDARY", "Water",  ["Demon"],    "Jawbus Blessing",    "+2 Sea Creature Chance & +2.5 Magic Find/lvl","+20 SCC, +25 Magic Find",    ["fishing","magic_find"],"Crimson Isle Lava Fishing", [
      { type: "Special", inputs: ["2× Thunder", "5× Vanquisher"], note: "Lava fish Lord Jawbus or fuse Thunder (2×) + Vanquisher (5×)." }
    ]],
    ["L5",  "Kuudra",          "LEGENDARY", "Combat", ["Demon"],    "Kuudra Fortune",     "+2% Kuudra Chest Loot & +5 Strength per lvl", "+20% Kuudra Loot, +50 Str",  ["loot","strength"],     "Crimson Isle (Kuudra)", [
      { type: "Special", inputs: ["5× Vanquisher", "2× Inferno"], note: "Kuudra runs or Special Fusion: Vanquisher + Inferno." }
    ]],
    ["L6",  "Necron",          "LEGENDARY", "Combat", ["Undead"],   "Wither Lord Power",  "+6 Strength & +4 Crit Damage in Dungeons/lvl","+60 Str, +40 CD (Dungeons)", ["strength","crit","damage"], "Catacombs F7/M7 / Fusion", [
      { type: "Special", inputs: ["5× Wither", "2× Inferno"], note: "Special Fusion: Wither + Inferno (Elemental = 2×)." }
    ]],
    ["L7",  "Storm",           "LEGENDARY", "Combat", ["Elemental"],"Arcane Overload",    "+15 Intelligence & +2% Ability Damage/lvl",   "+150 Intel, +20% Ability DMG",["intelligence","damage"],"Catacombs F7/M7 / Fusion", [
      { type: "Special", inputs: ["2× Cyclone", "5× Wither"], note: "Special Fusion: Cyclone (2×) + Wither (5×)." }
    ]],
    ["L8",  "Goldor",          "LEGENDARY", "Combat", ["Construct"],"Unbreakable Wall",   "+12 Defense & +15 Health per level",          "+120 Defense, +150 Health",  ["defense","health"],    "Catacombs F7/M7 / Fusion", [
      { type: "Special", inputs: ["5× Golem", "5× Wither"], note: "Special Fusion: Golem + Wither." }
    ]],
    ["L9",  "Maxor",           "LEGENDARY", "Combat", ["Undead"],   "Frenzy Speed",       "+4 Speed & +4 Crit Damage per level",         "+40 Speed, +40 Crit DMG",    ["speed","crit"],        "Catacombs F7/M7 / Fusion", [
      { type: "Special", inputs: ["5× Wither", "2× Bolt"], note: "Special Fusion: Wither + Bolt (Elemental = 2×)." }
    ]],
    ["L10", "Divan",           "LEGENDARY", "Combat", ["Construct"],"Divan's Legacy",     "+10 Mining Fortune & +0.2 Pristine per level","+100 Mining Ft, +2 Pristine",["mining"],              "Glacite Mineshafts / Fusion", [
      { type: "Special", inputs: ["5× Scatha", "2× Glacier"], note: "Special Fusion: Scatha + Glacier (Elemental = 2×)." }
    ]],
    ["L11", "Starborn",        "LEGENDARY", "Forest", ["Elemental"],"Celestial Fortune",  "+8 Foraging Fortune & +3 Sweep per level",    "+80 Foraging Ft, +30 Sweep", ["foraging"],            "Galatea Endgame / Fusion", [
      { type: "Special", inputs: ["5× Dryad", "2× Moonglade Spirit"], note: "Special Fusion: Dryad + Moonglade Spirit (Elemental = 2×)." }
    ]],
    ["L12", "Minos Inquisitor","LEGENDARY", "Combat", ["Beast"],    "Mythic Fortune",     "+3 Magic Find & +2 Pet Luck per level",       "+30 Magic Find, +20 Pet Lck",["magic_find","loot"],   "Mythological Ritual / Fusion", [
      { type: "Special", inputs: ["5× Griffin", "5× Sven"], note: "Diana Inquisitor or Special Fusion: Griffin + Sven." }
    ]],
    ["L13", "Golden Dragon",   "LEGENDARY", "Combat", ["Reptile"],  "Draconic Greed",     "+2.5 Magic Find & +1.5% Coins from all srcs", "+25 Magic Find, +15% Coins", ["magic_find","loot"],   "Fusion (Endgame)", [
      { type: "Special", inputs: ["2× Apex Dragon", "5× Golden Goblin"], note: "Special Fusion: Apex Dragon (2×) + Golden Goblin (5×)." }
    ]],
    ["L14", "Cinderbat",       "LEGENDARY", "Combat", ["Beast"],    "Searing Luck",       "+2.5 Magic Find & +2 Hunter Fortune per lvl", "+25 Magic Find, +20 Hunt Ft",["magic_find","hunting"],"Crimson Isle / Galatea", [
      { type: "Special", inputs: ["5× Phoenix", "5× Vanquisher"], note: "Special Fusion: Phoenix + Vanquisher." }
    ]],
    ["L15", "Abyssal Kraken",  "LEGENDARY", "Water",  ["Squid"],    "Ocean Master",       "+2% Double Hook & +3 Fishing Speed per lvl",  "+20% Dbl Hook, +30 Fish Spd",["fishing","speed"],     "Fusion", [
      { type: "Special", inputs: ["5× Kraken", "2× Leviathan"], note: "Special Fusion: Kraken (5×) + Leviathan (2×)." }
    ]],
    ["L16", "Jormungandr Rex", "LEGENDARY", "Water",  ["Reptile"],  "Primordial Hunter",  "+5 Hunter Fortune & +2 Hunting Wisdom/lvl",   "+50 Hunter Ft, +20 Hunt Wis",["hunting","wisdom"],    "Fusion", [
      { type: "Special", inputs: ["2× Jormungandr", "2× Goliath Frog"], note: "Special Fusion: Jormungandr (2×) + Goliath Frog (2×)." }
    ]],
    ["L17", "Harvest Monarch", "LEGENDARY", "Forest", ["Bug"],      "Bountiful Reign",    "+10 Farming Fortune & +1.5 Farming Wisdom",   "+100 Farming Ft, +15 Wis",   ["farming","wisdom"],    "Garden / Fusion", [
      { type: "Special", inputs: ["5× Queen Bee", "5× Locust"], note: "Special Fusion: Queen Bee + Locust." }
    ]],
    ["L18", "Sovereign Shulker","LEGENDARY","Forest", ["Shulker"],  "Master Fusionist",   "+3% Extra Fusion Yield & +3 Hunter Fortune",  "+30% Extra Fusion, +30 HF",  ["hunting","utility"],   "Fusion", [
      { type: "Special", inputs: ["5× Hideonshard", "1× Chameleon"], note: "Special Fusion: Hideonshard (5×) + Chameleon (1×)." }
    ]],
    ["L19", "Chronos",         "LEGENDARY", "Combat", ["Elemental"],"Rift Mastery",       "+2% Rift Time & +2 Wisdom (All Skills)/lvl",  "+20% Rift Time, +20 All Wis",["wisdom","utility"],    "Rift / Fusion", [
      { type: "Special", inputs: ["5× Vampire", "2× Moonglade Spirit"], note: "Special Fusion: Vampire + Moonglade Spirit (2×)." }
    ]],
    ["L20", "Aether",          "LEGENDARY", "Forest", ["Elemental"],"Omnipresence",       "+1% All Stats (HP/Def/Str/Int/Spd) per lvl",  "+10% All Core Stats",        ["strength","health","defense","intelligence","speed"], "Endgame Fusion", [
      { type: "Special", inputs: ["2× Starborn", "2× Storm"], note: "Special Fusion: Starborn (2×) + Storm (2×)." }
    ]],
    ["C22B","Rabbit Mafioso",  "COMMON",    "Forest", ["Crime"],     "Hitman Cooldown",   "Reduces Hoppity Hitman cooldown per level",  "Max Hitman Cooldown",        ["farming"],           "Hoppity / Chocolate Factory", []],
    ["U41", "Flipflopper",     "UNCOMMON",  "Water",  ["Amphibian"], "Golden Frog",       "Increases Golden Frog / Bayou luck per lvl", "Max Golden Frog Luck",       ["fishing","hunting"], "Galatea / Backwater Bayou",   []],
    ["R22B","Hideondra",       "RARE",      "Forest", ["Shulker"],   "Kuudra's Box",     "+Kuudra chest & attribute loot bonus per lvl","Max Kuudra's Box",         ["loot","combat"],     "Crimson Isle / Shulker Fusion",[]],
    ["E13B","Lunar Moth",      "EPIC",      "Forest", ["Bug"],       "Lunar Power",       "Boosts nocturnal & lunar stats per level",   "Max Lunar Power",            ["foraging","hunting"],"Galatea (Night / Bug Fusion)", []],
    ["E16B","Hideonsack",      "EPIC",      "Forest", ["Shulker"],   "Sack Size",         "Increases sack storage capacity per level",  "Max Sack Size",              ["utility"],           "Galatea / Shulker Fusion",    []],
    ["E24B","Mimic",           "EPIC",      "Combat", ["Beast"],     "Faker",             "Increases Mimic & dungeon chest luck/lvl",   "Max Faker",                  ["dungeon","loot"],    "Catacombs / Poltergeist Fusion",[]],
    ["L10B","Rabbit Godfather","LEGENDARY", "Forest", ["Crime"],     "Legendary Rabbit Luck","Boosts Legendary Rabbit odds per level",  "Max Legendary Rabbit Luck",  ["farming","luck"],    "Hoppity / Chocolate Factory", []],
    ["E46", "Rabbit Godmother","EPIC",      "Forest", ["Crime"],     "Divine Rabbit Luck","Boosts Divine Rabbit odds per level",       "Max Divine Rabbit Luck",     ["farming","luck"],    "Hoppity / Chocolate Factory", []],
    ["L13B","Wartybug",        "LEGENDARY", "Forest", ["Bug"],       "Wart Eater",        "+Nether Wart Farming Fortune per level",     "Max Wart Eater",             ["farming"],           "Crimson Isle / Garden Pests", []],
    ["L31", "Condor",          "LEGENDARY", "Forest", ["Bird"],      "Pet Wisdom",        "+Taming & Pet XP Wisdom per level",          "Max Pet Wisdom",             ["wisdom","taming"],   "Galatea / Bird Fusion",       []],
    ["L41", "Galaxy Fish",     "LEGENDARY", "Water",  ["Fish"],      "Ultimate DNA",      "Boosts rare sea creature & DNA odds/lvl",   "Max Ultimate DNA",           ["fishing","luck"],    "Galatea / Treasure Fishing",  []],
    ["L46", "Cocoaleech",      "LEGENDARY", "Forest", ["Bug"],       "Groovy Radar",      "+Cocoa Beans & Pest Radar bonus per level",  "Max Groovy Radar",           ["farming","hunting"], "Garden / Galatea Fusion",     []],
    ["C6B", "Howling Spirit",  "COMMON",    "Combat", ["Cave"],      "Animal Resistance", "Grants +4 to +40 Defense against Animal mobs","Max Animal Resistance",      ["defense"],           "The Park / Cave Fusion",      []],
    ["R32", "Seashine",        "RARE",      "Water",  ["Squid"],     "Diamond Frog",      "Trophy Frogs are +0.5% to +5% more likely to be Diamond", "Max Diamond Frog", ["fishing","luck"],  "Lotus Atoll / Bayou",         []],
    // --- Post-0.27 / 0.27.2 Hunting & Greenhouse Shards (v4.5) ---
    ["C8B", "Dumpster Diver",  "COMMON",    "Water",  ["Trash Lover"],"Aquatic Resistance","Grants +4 to +40 Defense against Aquatic mobs","Max Aquatic Resistance",    ["defense"],           "Backwater Bayou / Junk Fishing", []],
    ["C44", "Haggard",         "COMMON",    "Water",  ["Torrhus"],   "Skeletal Resistance","Grants +4 to +40 Defense against Skeletal mobs","Max Skeletal Resistance", ["defense"],           "Spring Shallows (Traps / Charm)", []],
    ["C47", "Brineling",       "COMMON",    "Water",  ["Torrhus"],   "Arcane Resistance", "Grants +4 to +40 Defense against Arcane mobs","Max Arcane Resistance",      ["defense"],           "Spring Shallows (Traps / Charm)", []],
    ["U44", "Bayou Sludge",    "UNCOMMON",  "Water",  ["Trash Lover"],"Composter Speed",  "+10% faster Composter speed per level",      "Max Composter Speed",        ["farming","utility"], "Backwater Bayou (Hunting 5)", []],
    ["U71", "Sprawl",          "UNCOMMON",  "Water",  ["Torrhus"],   "Animal Ruler",      "Increases damage dealt to Animal mobs per level","Max Animal Ruler",        ["combat","damage"],   "Spring Shallows (Traps / Charm)", []],
    ["R95", "Torrid",          "RARE",      "Water",  ["Poltergeist"],"First Sweep",      "+1 Sweep on your first hit per tree per level","Max First Sweep",          ["foraging"],          "Spring Depths (Traps / Charm)", []],
    ["E44", "Silkbreeze",      "EPIC",      "Water",  ["Torrhus"],   "Forager's Fortune", "+Foraging Fortune per level",                "Max Forager's Fortune",      ["foraging"],          "Spring Depths (Traps / Charm)", []],
    ["L52", "Flora",           "LEGENDARY", "Forest", ["Plant"],     "Unique Bonus",      "Grants 1-10 Unique Crop bonus (+25% yield & growth at max)","Max Unique Bonus", ["farming"],      "Greenhouse / Copper (0.27.2)", []],
    // --- Verified Hoppity Crime, Mushroom & Pest Fallbacks (v4.6.1) ---
    ["C48", "Chocobun",        "COMMON",    "Forest", ["Crime"],     "Rabbit Youth",      "Boosts Hoppity Chocolate Factory rabbit odds per level",   "Max Rabbit Youth",           ["farming","luck"],    "Hoppity / Chocolate Factory", []],
    ["U106","Rabbit Cat",      "UNCOMMON",  "Forest", ["Crime"],     "Rare Rabbit Luck",  "Boosts Rare & Legendary Rabbit odds per level",            "Max Rare Rabbit Luck",       ["farming","luck"],    "Hoppity / Chocolate Factory", []],
    ["R94", "Rabbit Neighbor", "RARE",      "Forest", ["Crime"],     "Mythic Rabbit Luck","Boosts Epic & Mythic Rabbit odds per level",               "Max Mythic Rabbit Luck",     ["farming","luck"],    "Hoppity / Chocolate Factory", []],
    ["R52", "Fungloom",        "RARE",      "Forest", ["Cave Dweller"],"Fungy Luck",      "Boosts Fungi Fortune & Mushroom luck per level",           "Max Fungy Luck",             ["farming","luck"],    "Galatea / Glowing Mushroom Cave", []],
    ["U94", "Keeled Slug",     "UNCOMMON",  "Forest", ["Trash Lover"],"Bonus Pest Chance","Increases Bonus Pest Chance & Lucky Slug odds per level",   "Max Bonus Pest Chance",      ["farming","hunting"], "Garden Pests / Backwater Bayou", []],
    // --- Verified Combat, Bayou & Galatea Helix Fallbacks (v4.6.2) ---
    ["R87", "Black Widow",     "RARE",      "Combat", ["Spider"],     "Arthropod Fortune","Grants +Magic Find & loot fortune vs Arthropod mobs per lvl", "Max Arthropod Fortune",      ["magic_find","loot"], "Spider's Den / Arthropod Fusion", []],
    ["R40", "Badger",          "RARE",      "Forest", ["Beast"],      "Battle Tracker",   "Grants +Tracking while on Combat Islands per level",         "Max Battle Tracker",         ["hunting","combat"],  "Galatea / Forest Traps (Hunting 10)", []],
    ["R65", "Maggot",          "RARE",      "Water",  ["Bug","Trash Lover"],"Boot Fisher","Boosts Backwater Bayou junk & boot fishing luck per level",  "Max Boot Fisher",            ["fishing","loot"],    "Backwater Bayou / Junk Fishing", []],
    ["U82", "Hawk",            "UNCOMMON",  "Forest", ["Bird"],       "Helix Collector",  "Grants +1-10 Helix Fortune per digit in Helix Log collection (Max 10M)", "Max Helix Collector", ["foraging"],     "Galatea / Bird Hunting", []],
    // --- Verified End / Critter Safari / Woodland Fallbacks (v4.6.3) ---
    ["U78", "Honeymite",       "UNCOMMON",  "Combat", ["Bug"],        "Mite Spawner",     "Grants a 2.5-25% chance to spawn an additional Nest Endermite when mining Ender Nodes", "Max Mite Spawner", ["mining","hunting"], "The End / Ender Nodes (Hunting 5)", []],
    ["U17B","Sea Witch",       "UNCOMMON",  "Water",  ["Witch"],      "Witch's Fortune",  "Boosts Critter Safari & Witch ingredient drops per level",   "Max Witch's Fortune",        ["fishing","loot"],    "Water Fishing / Critter Safari (Hunting 5)", []],
    ["C31B","Stag Beetle",     "COMMON",    "Forest", ["Bug"],        "Woodland Resistance","Grants +4 to +40 Defense against Woodland mobs",            "Max Woodland Resistance",    ["defense"],           "Galatea / Woodland Hunting", []],
    // --- Verified Nilbog / Royal Riches Fallback (v4.7.2) ---
    ["E63", "Nilbog",          "EPIC",      "Combat", ["Poltergeist","Cave Dweller"], "Royal Riches", "Grants +Coins & rare drop fortune against Crypt / Cave mobs per level", "Max Royal Riches", ["coins","luck"], "The Catacombs / Galatea Fusion", []],
    // --- Verified Alias-Parity Fallbacks (v4.8.1) ---
    ["R57B", "Draconic",        "RARE",      "Combat", ["Reptile"],  "Essence of Dragons", "+1% Dragon Essence from all sources per level", "+10% Dragon Essence", ["loot","combat"], "The End / Dragon Fusion", []],
    ["E48B", "Hummingbird",     "EPIC",      "Forest", ["Bird"],     "Chop",               "+10% chance to chop an extra log per level", "+100% Extra Log Chance", ["foraging"], "Galatea / Tree Gifts", []],
    ["R58B", "Cuboa",           "RARE",      "Combat", ["Beast"],    "Echo of Boxes",      "+2% Hunting Box & Shard yield bonus per level", "+20% Box Yield Bonus", ["hunting","utility"], "Galatea / Fusion", []],
    ["R59B", "Crocodile",       "RARE",      "Combat", ["Reptile"],  "Pure Reptile",       "+2% Reptile family stat & fusion bonus per level", "+20% Reptile Bonus", ["combat","hunting"], "Galatea / Bayou", []]
  ];

  // =========================================================================
  // Canonical 325-Shard Catalog Engine & Strict Deduplication (v4.4.2)
  // =========================================================================
  const OFFICIAL_TOTAL_SHARDS = 325;
  const NON_SHARD_ITEM_IDS = new Set([
    "ATTRIBUTE_SHARD",
    "SHARD_OF_THE_SHREDDED",
    "SHARD_OF_THE_SHREDDED_UPGRADE",
    "SHARD_DIAMOND",
    "DIAMOND_SHARD",
    "PRISMARINE_SHARD",
    "AMETHYST_SHARD",
    "STAR_SHARD",
    "MITHRIL_SHARD",
    "ENDER_SHARD",
    "DRAGON_SHARD",
    "CRYSTAL_SHARD",
    "WITHER_SHARD",
    "SHARD_OF_THE_DEEP",
    "SHARD_OF_THE_END"
  ]);
  const NON_SHARD_CATEGORIES = new Set([
    "sword", "axe", "bow", "helmet", "chestplate", "leggings", "boots",
    "accessory", "reforge_stone", "pet_item", "fishing_rod", "pickaxe",
    "drill", "hoe", "wand", "deployable", "dungeon_pass", "cosmetic",
    "bait", "arrow", "longsword", "gauntlet", "belt", "cloak", "necklace", "gloves"
  ]);

  let SHARD_CATALOG = [];
  let SHARD_BY_KEY = Object.create(null);
  let RAW_CURATED_BY_NAME = Object.create(null);
  let RAW_CURATED_BY_ID = Object.create(null);
  let _liveSyncDone = false;
  let _authoritativeSynced = false;
  let _itemsSyncDone = false;
  let _bazaarSyncDone = false;
  let _liveSyncPromise = null;
  let _liveSyncSource = "Built-in Fallback Catalog";

  function isRealAttributeShardItem(it) {
    if (!it || !it.id) return false;
    const idUp = String(it.id).toUpperCase().trim();
    if (NON_SHARD_ITEM_IDS.has(idUp)) return false;
    const cat = String(it.category || "").toLowerCase().trim();
    if (cat && NON_SHARD_CATEGORIES.has(cat)) return false;
    const nm = String(it.name || "").toLowerCase();
    if (idUp.startsWith("ATTRIBUTE_SHARD_")) return true;
    if (idUp.startsWith("SHARD_")) {
      if (/\b(sword|axe|blade|bow|helmet|chestplate|leggings|boots|talisman|ring|artifact|relic|pickaxe|drill|rod|wand|stone)\b/.test(nm)) {
        return false;
      }
      return true;
    }
    if (cat === "shard" || cat === "attribute_shard") return true;
    return false;
  }

  function isRealBazaarShardKey(k) {
    const idUp = String(k || "").toUpperCase().trim();
    if (NON_SHARD_ITEM_IDS.has(idUp)) return false;
    return idUp.startsWith("SHARD_") || idUp.startsWith("ATTRIBUTE_SHARD_");
  }

  function getCanonicalTotalShards() {
    if (_authoritativeSynced && SHARD_CATALOG.length >= 200) {
      return SHARD_CATALOG.length;
    }
    return Math.max(OFFICIAL_TOTAL_SHARDS, SHARD_CATALOG.length);
  }

  const CANONICAL_SHARD_RENAMES = {
    SEA_ARCHER: "BOGGED",
    TERMITE: "EARTHWORM",
    SEA_EMPEROR: "LOCH_EMPEROR"
  };

  const CANONICAL_RENAME_DISPLAY = {
    BOGGED: "Bogged",
    EARTHWORM: "Earthworm",
    LOCH_EMPEROR: "Loch Emperor"
  };

  const CANONICAL_LEGACY_ALIASES = {
    BOGGED: ["Sea Archer", "SEA_ARCHER", "SHARD_SEA_ARCHER", "HUNTER", "MONSTER_BAIT", "CREATURE_FISHER", "SEA_CREATURE_FISHER", "SEA_CREATURE_CHANCE", "CREATURE_CHANCE", "SEA_CREATURE", "BOGGED_SHARD"],
    EARTHWORM: ["Termite", "TERMITE", "SHARD_TERMITE", "INFILTRATION"],
    LOCH_EMPEROR: ["Sea Emperor", "SEA_EMPEROR", "SHARD_SEA_EMPEROR", "SEA_WISDOM", "FISHING_EXPERIENCE"]
  };

  function buildCatalogFromRaw(list) {
    const out = [];
    const curByName = Object.create(null);
    const curById = Object.create(null);
    for (const row of list) {
      const [id, name, rarity, category, families, attrName, buffPerLvl, maxBuff, stats, obtain, fusions] = row;
      const rKey = String(rarity || "COMMON").toUpperCase();
      const rawNorm = normalizeShardKey(name);
      const normName = CANONICAL_SHARD_RENAMES[rawNorm] || rawNorm;
      const canonName = CANONICAL_RENAME_DISPLAY[normName] || String(name);
      const bzId = "SHARD_" + normName;
      const entry = {
        id: String(id),
        key: normName,
        name: canonName,
        rarity: RARITY_META[rKey] ? rKey : "COMMON",
        category: String(category || "Misc"),
        families: Array.isArray(families) ? families : [],
        attrName: String(attrName || canonName),
        buffPerLvl: String(buffPerLvl || ""),
        maxBuff: String(maxBuff || ""),
        stats: Array.isArray(stats) ? stats : [],
        obtain: String(obtain || "Hunting / Fusion"),
        fusions: Array.isArray(fusions) ? fusions : [],
        bzId,
        maxTotal: getMaxForRarity(rKey),
        fuseCost: getFusionInputCost({ id, name: canonName, families }),
        _aliases: CANONICAL_LEGACY_ALIASES[normName] ? [...CANONICAL_LEGACY_ALIASES[normName]] : [],
        _fromRaw: true
      };
      out.push(entry);
      curByName[normName] = entry;
      if (isOfficialSlotId(entry.id)) curById[entry.id.toUpperCase()] = entry;
    }
    SHARD_CATALOG = out;
    RAW_CURATED_BY_NAME = curByName;
    RAW_CURATED_BY_ID = curById;
    rebuildLookupIndex();
  }

  function registerShardLookup(byKey, entry, extraKeys, primaryOnly = false) {
    const rawKeys = primaryOnly
      ? [entry.id, entry.key, entry.name, entry.bzId]
      : [
          entry.id,
          entry.key,
          entry.name,
          entry.bzId,
          entry.attrName,
          entry.internalId,
          ...(Array.isArray(extraKeys) ? extraKeys : [])
        ];
    for (const rk of rawKeys) {
      if (!rk) continue;
      const upper = String(rk).trim().toUpperCase();
      const nk = normalizeShardKey(rk);
      const compact = nk.replace(/_/g, "");
      for (const k of [nk, upper, compact]) {
        if (k && !byKey[k]) byKey[k] = entry;
      }
    }
  }

  function rebuildLookupIndex() {
    const byKey = Object.create(null);
    // Pass 1: claim canonical IDs, normalized names, and Bazaar IDs so secondary aliases never shadow a canonical shard
    for (const entry of SHARD_CATALOG) {
      registerShardLookup(byKey, entry, [], true);
    }
    // Pass 2: register attribute names, internal IDs, and extra aliases
    for (const entry of SHARD_CATALOG) {
      registerShardLookup(byKey, entry, entry._aliases || [], false);
    }
    SHARD_BY_KEY = byKey;
  }

  function lookupShard(rawKey) {
    if (!rawKey) return null;
    const rawStr = String(rawKey).replace(/§[0-9a-fk-or]/gi, "").trim();
    if (!rawStr) return null;
    const upper = rawStr.toUpperCase();
    const nk = normalizeShardKey(rawStr);
    const compact = nk.replace(/_/g, "");

    const tryResolveNorm = (keyNorm, keyUpper) => {
      if (!keyNorm && !keyUpper) return null;
      const comp = keyNorm.replace(/_/g, "");
      let hit = SHARD_BY_KEY[keyNorm] || (keyUpper ? SHARD_BY_KEY[keyUpper] : null) || SHARD_BY_KEY[comp];
      if (hit) return hit;

      const aliasEntry = SHARD_KEY_ALIASES[keyNorm] || (keyUpper ? SHARD_KEY_ALIASES[keyUpper] : null) || SHARD_KEY_ALIASES[comp];
      if (aliasEntry) {
        const candidates = Array.isArray(aliasEntry) ? aliasEntry : [aliasEntry];
        for (const aliasName of candidates) {
          const ank = normalizeShardKey(aliasName);
          hit = SHARD_BY_KEY[ank] || SHARD_BY_KEY[ank.replace(/_/g, "")];
          if (hit) return hit;
        }
      }
      return null;
    };

    let found = tryResolveNorm(nk, upper);
    if (found) return found;

    // Strip trailing tier/level suffix (e.g. BOGGED_1, MONSTER_BAIT_1, SEA_ARCHER_I)
    const strippedTier = nk.replace(/_(?:[0-9]+|[IVX]+)$/, "");
    if (strippedTier && strippedTier !== nk) {
      found = tryResolveNorm(strippedTier, strippedTier);
      if (found) return found;
    }

    if (nk.length > 4 && nk.endsWith("S")) {
      const sing = nk.slice(0, -1);
      found = tryResolveNorm(sing, sing);
      if (found) return found;
    }
    return null;
  }

  function inferStatsFromText(text) {
    const t = String(text || "").toLowerCase();
    const s = [];
    if (/strength/.test(t)) s.push("strength");
    if (/health|vitality|mending|heal|lifesteal/.test(t)) s.push("health");
    if (/defense|resistance|knockback|thorns/.test(t)) s.push("defense");
    if (/intelligence|mana|ability/.test(t)) s.push("intelligence");
    if (/crit|ferocity/.test(t)) s.push("crit");
    if (/damage|slayer|boss|wither|nether|spider/.test(t)) s.push("damage");
    if (/speed|attack speed/.test(t)) s.push("speed");
    if (/magic find|pet luck/.test(t)) s.push("magic_find");
    if (/hunter|hunting|shard|box/.test(t)) s.push("hunting");
    if (/forag|sweep|tree|galatea|fig|mangrove/.test(t)) s.push("foraging");
    if (/mining|pristine|powder|cold|heat|gemstone|mithril|block fortune/.test(t)) s.push("mining");
    if (/farming|pest|crop|mushroom|berry|berries/.test(t)) s.push("farming");
    if (/fish|sea creature|double hook|trophy|lava|ink|bait/.test(t)) s.push("fishing");
    if (/wisdom|xp|experience/.test(t)) s.push("wisdom");
    if (/coin|drop|treasure|loot|gift|starfall/.test(t)) s.push("loot");
    if (!s.length || /fusion|echo|rift|catalyst|capacity/.test(t)) s.push("utility");
    return [...new Set(s)];
  }

  buildCatalogFromRaw(RAW_CATALOG);

  function extractEntriesFromDataset(data) {
    if (!data || typeof data !== "object" || data.fallback) return { entries: [], recipesObj: null };
    const recipesObj = data.recipes || data.special || data.fusions || null;
    let container = data.shards || data.shardData || data.data || data;
    if (Array.isArray(container)) {
      return {
        entries: container.map((raw) => [String(raw?.id || raw?.shard_id || raw?.key || ""), raw]),
        recipesObj
      };
    }
    if (container && typeof container === "object") {
      return {
        entries: Object.entries(container),
        recipesObj
      };
    }
    return { entries: [], recipesObj };
  }

  function resolveRecipeIngredientName(rawToken, shardsObj) {
    if (rawToken == null) return "";
    if (typeof rawToken === "object") {
      const inner = rawToken.id || rawToken.shard || rawToken.code || rawToken.name || rawToken._name || "";
      return resolveRecipeIngredientName(inner, shardsObj);
    }
    const tok = String(rawToken).trim();
    if (!tok) return "";

    // Check optional quantity prefix like "2x L4" or "5× C1"
    const qtyMatch = tok.match(/^(\d+\s*[×x]\s*)(.+)$/i);
    const prefix = qtyMatch ? qtyMatch[1] : "";
    const core = (qtyMatch ? qtyMatch[2] : tok).trim();
    if (!core) return "";

    // 1. Direct lookup in raw remote shards map (handles slot/internal codes like "L4", "I7", "C12", etc.)
    if (shardsObj) {
      const direct = shardsObj[core] || shardsObj[core.toUpperCase()] || shardsObj[core.toLowerCase()];
      if (direct) {
        const nm = typeof direct === "string"
          ? direct
          : (direct.name || direct.displayName || direct.shardName || direct._name || "");
        if (nm) return prefix + formatCleanShardName(nm);
      }
    }

    // 2. Lookup against built/active SHARD_CATALOG & lookup indices
    const found = lookupShard(core);
    if (found && found.name) {
      return prefix + found.name;
    }

    // 3. If it's a pure short code like "L4" or "I7" not yet resolved, return raw upper so post-ingest pass can resolve it
    if (/^[A-Z]{1,3}\d{1,3}$/i.test(core)) {
      return prefix + core.toUpperCase();
    }

    return prefix + formatCleanShardName(core);
  }

  let _remoteShardsMapForRecipes = null;

  function countRawRecipes(rawRec) {
    if (!rawRec) return 0;
    if (Array.isArray(rawRec)) {
      if (rawRec.length === 2 && !Array.isArray(rawRec[0]) && typeof rawRec[0] !== "object") return 1;
      return rawRec.length;
    }
    if (typeof rawRec === "object") {
      if (rawRec.input1 || rawRec.a || rawRec.inputs) return 1;
      let total = 0;
      for (const val of Object.values(rawRec)) {
        if (Array.isArray(val)) total += val.length;
        else if (val && typeof val === "object" && (val.input1 || val.a || val.inputs)) total += 1;
      }
      return total;
    }
    return 0;
  }

  function parseRemoteRecipes(rawRec, shardsObj, maxCount = Infinity) {
    const out = [];
    const seen = new Set();
    if (!rawRec) return out;
    const cap = Number.isFinite(maxCount) && maxCount > 0 ? maxCount : Infinity;

    function pushRecipe(type, rawInputs, qtyOut, note) {
      if (out.length >= cap) return;
      const resolved = (rawInputs || [])
        .map((x) => resolveRecipeIngredientName(x, shardsObj))
        .filter(Boolean);
      if (!resolved.length) return;
      const cleanType = String(type || "Special").trim() || "Special";
      const qNum = Number(qtyOut || 0);
      const sig = `${cleanType}|${qNum}|${resolved.join("+")}`;
      if (seen.has(sig)) return;
      seen.add(sig);
      const qtySuffix = qNum > 1 ? ` (yields ${qNum}×)` : "";
      out.push({
        type: cleanType,
        inputs: resolved,
        outputQty: qNum > 1 ? qNum : 1,
        note: (note || "SkyShards fusion recipe") + qtySuffix
      });
    }

    // Shape A: SkyShards fusion-data.json -> { "2": [ ["L4", "I7"], ["C1", "U3"] ], "1": [ ... ] }
    if (!Array.isArray(rawRec) && typeof rawRec === "object" && !rawRec.input1 && !rawRec.a && !rawRec.inputs) {
      for (const [k, val] of Object.entries(rawRec)) {
        if (out.length >= cap) break;
        if (Array.isArray(val)) {
          const qty = /^\d+$/.test(String(k).trim()) ? Number(k) : 1;
          for (const item of val) {
            if (out.length >= cap) break;
            if (Array.isArray(item) && item.length >= 2) {
              pushRecipe("Special", [item[0], item[1]], qty, "SkyShards fusion recipe");
            } else if (item && typeof item === "object" && (item.input1 || item.a || item.inputs)) {
              const ins = Array.isArray(item.inputs) ? item.inputs : [item.input1 || item.a, item.input2 || item.b];
              pushRecipe(item.type || item.recipe_type || "Special", ins, item.outputQuantity || qty, item.note);
            }
          }
        } else if (val && typeof val === "object" && (val.input1 || val.a || val.inputs)) {
          const ins = Array.isArray(val.inputs) ? val.inputs : [val.input1 || val.a, val.input2 || val.b];
          pushRecipe(val.type || val.recipe_type || "Special", ins, val.outputQuantity || 1, val.note);
        }
      }
      if (out.length) return out;
    }

    // Shape B: Array of pairs [ ["L4", "I7"], ... ] or single pair ["L4", "I7"] or array of recipe objects
    if (Array.isArray(rawRec)) {
      if (rawRec.length === 2 && !Array.isArray(rawRec[0]) && typeof rawRec[0] !== "object") {
        pushRecipe("Special", [rawRec[0], rawRec[1]], 1, "SkyShards fusion recipe");
        return out;
      }
      for (const r of rawRec) {
        if (out.length >= cap) break;
        if (!r) continue;
        if (Array.isArray(r) && r.length >= 2) {
          pushRecipe("Special", [r[0], r[1]], r[2] || 1, "SkyShards fusion recipe");
        } else if (typeof r === "object" && (r.input1 || r.a || r.inputs)) {
          const ins = Array.isArray(r.inputs) ? r.inputs : [r.input1 || r.a, r.input2 || r.b];
          pushRecipe(r.type || r.recipe_type || "Special", ins, r.outputQuantity || 1, r.note);
        }
      }
      return out;
    }

    // Shape C: Single recipe object { input1, input2 }
    if (typeof rawRec === "object" && (rawRec.input1 || rawRec.a || rawRec.inputs)) {
      const ins = Array.isArray(rawRec.inputs) ? rawRec.inputs : [rawRec.input1 || rawRec.a, rawRec.input2 || rawRec.b];
      pushRecipe(rawRec.type || rawRec.recipe_type || "Special", ins, rawRec.outputQuantity || 1, rawRec.note);
    }

    return out;
  }

  function getShardFusionCount(s) {
    if (!s) return 0;
    if (s._recipesParsedAll || !s._rawRecipes) {
      return Array.isArray(s.fusions) ? s.fusions.length : 0;
    }
    return Math.max(Number(s._fusionCount || 0), Array.isArray(s.fusions) ? s.fusions.length : 0);
  }

  function getShardFusions(s, limit = Infinity) {
    if (!s) return [];
    const cap = Number.isFinite(limit) && limit > 0 ? limit : Infinity;
    if (s._rawRecipes && !s._recipesParsedAll) {
      if (cap <= 3) {
        if (!Array.isArray(s._fusionsPreview)) {
          s._fusionsPreview = parseRemoteRecipes(s._rawRecipes, _remoteShardsMapForRecipes, 3);
        }
        return s._fusionsPreview.slice(0, cap);
      }
      s.fusions = parseRemoteRecipes(s._rawRecipes, _remoteShardsMapForRecipes, Infinity);
      s._recipesParsedAll = true;
      s._fusionCount = s.fusions.length;
      s._fusionsPreview = s.fusions.slice(0, 3);
      return s.fusions;
    }
    const list = Array.isArray(s.fusions) ? s.fusions : [];
    return cap < list.length ? list.slice(0, cap) : list;
  }

  function resolveAllFusionRecipeNames() {
    for (const entry of SHARD_CATALOG) {
      entry._rankedFusions = null;
      entry._rankedFusionsBzRev = -1;
      if (entry._rawRecipes && !entry._recipesParsedAll) {
        entry._fusionsPreview = null;
        continue;
      }
      if (!Array.isArray(entry.fusions) || !entry.fusions.length) continue;
      for (const f of entry.fusions) {
        if (!Array.isArray(f.inputs)) continue;
        f.inputs = f.inputs.map((inp) => resolveRecipeIngredientName(inp, null)).filter(Boolean);
      }
    }
  }

  function buildEntryFromRemote(sid, raw, recipesObj, shardsMapForRecipes) {
    const rawName = raw.name || raw.displayName || raw.shardName || raw._name || "";
    if (!rawName || typeof rawName !== "string") return null;

    const rawCleanName = formatCleanShardName(rawName);
    const rawNormName = normalizeShardKey(rawCleanName);
    if (!rawNormName) return null;
    const normName = CANONICAL_SHARD_RENAMES[rawNormName] || rawNormName;
    const cleanName = CANONICAL_RENAME_DISPLAY[normName] || rawCleanName;

    const slotId = isOfficialSlotId(sid)
      ? sid.toUpperCase()
      : (isOfficialSlotId(raw.id) ? String(raw.id).toUpperCase() : "");

    const rarRaw = String(raw.rarity || raw.tier || (slotId ? ({ C: "COMMON", U: "UNCOMMON", R: "RARE", E: "EPIC", L: "LEGENDARY" }[slotId[0]] || "COMMON") : "COMMON")).toUpperCase();
    const rar = RARITY_META[rarRaw] ? rarRaw : "COMMON";

    const fams = Array.isArray(raw.family)
      ? raw.family.map(String)
      : (Array.isArray(raw.families) ? raw.families.map(String) : (raw.family ? [String(raw.family)] : []));

    const desc = String(raw.abilityDescription || raw.ability_description || raw.description || raw.buff || raw.effect || raw.ability || "")
      .replace(/§[0-9a-fk-or]/gi, "")
      .trim();
    const attrTitle = String(raw.title || raw.abilityName || raw.ability_name || raw.attribute || raw.attributeName || raw.attribute_name || "")
      .replace(/§[0-9a-fk-or]/gi, "")
      .trim();

    const curated = RAW_CURATED_BY_NAME[normName] || null;

    const finalAttr = attrTitle || (curated ? curated.attrName : cleanName);
    const finalDesc = desc || (curated ? curated.buffPerLvl : `${finalAttr} (Scales Lv I → X)`);
    const finalMaxBuff = desc
      ? `Max at Lv X (${getMaxForRarity(rar)} shards)`
      : (curated ? curated.maxBuff : `${getMaxForRarity(rar)} shards to Max`);
    const finalCategory = String(raw.category || raw.type || (curated ? curated.category : "Misc"));
    const finalObtain = String(
      Array.isArray(raw.origin) ? raw.origin.join(" / ") :
      (raw.obtain || raw.source || raw.origin || (curated ? curated.obtain : "Hunting / Fusion"))
    );

    const recKey = slotId || sid;
    let fusions = [];
    let rawRecipes = null;
    let fusionCount = 0;
    if (recipesObj) {
      const recRaw = recipesObj[recKey] || recipesObj[sid] || (slotId ? recipesObj[slotId] : null);
      const cnt = countRawRecipes(recRaw);
      if (recRaw && cnt > 0) {
        rawRecipes = recRaw;
        fusionCount = cnt;
      }
    }
    if (!rawRecipes && (raw.input1 || raw.input2)) {
      const ins = [raw.input1, raw.input2]
        .filter(Boolean)
        .map((x) => resolveRecipeIngredientName(x, shardsMapForRecipes))
        .filter(Boolean);
      if (ins.length) {
        fusions.push({
          type: raw.recipe_type || (raw.chameleon ? "Chameleon" : "Special"),
          inputs: ins,
          note: "SkyShards fusion recipe"
        });
        fusionCount = fusions.length;
      }
    }
    if (!rawRecipes && !fusions.length && curated && curated.fusions.length) {
      fusions = curated.fusions;
      fusionCount = fusions.length;
    }

    const internalId = String(raw.internal_id || raw.internalId || raw.api_id || raw.apiId || raw.bazaar_id || raw.bazaarId || "").toUpperCase();
    const bzId = internalId && (internalId.startsWith("SHARD_") || internalId.startsWith("ATTRIBUTE_SHARD_"))
      ? internalId
      : ("SHARD_" + normName);

    const aliases = [
      sid, raw.id, raw.shard_id, raw.internal_id, raw.internalId, raw.internalName,
      raw.api_id, raw.apiId, raw.bazaar_id, raw.bazaarId, raw.key, raw.attribute_id,
      raw.abilityName, raw.ability_name, raw.title, raw.attribute, raw.attributeName, raw.attribute_name,
      rawName, rawCleanName, cleanName, bzId,
      ...(CANONICAL_LEGACY_ALIASES[normName] || [])
    ].filter(Boolean);

    return {
      id: slotId,
      key: normName,
      name: cleanName,
      rarity: rar,
      category: finalCategory,
      families: fams.length ? fams : (curated ? curated.families : []),
      attrName: finalAttr,
      buffPerLvl: finalDesc,
      maxBuff: finalMaxBuff,
      stats: inferStatsFromText(`${cleanName} ${finalAttr} ${finalDesc} ${finalCategory}`),
      obtain: finalObtain,
      fusions,
      _rawRecipes: rawRecipes,
      _fusionCount: fusionCount,
      _recipesParsedAll: !rawRecipes,
      _fusionsPreview: null,
      bzId,
      internalId,
      maxTotal: getMaxForRarity(rar),
      fuseCost: Number(raw.fuse_amount || raw.fuseAmount || getFusionInputCost({ id: slotId, name: cleanName, families: fams })),
      _fromLive: true,
      _aliases: aliases
    };
  }

  function mergeRemoteIntoEntry(existing, inc) {
    const existingIsFallback = !existing._fromLive;
    if (isOfficialSlotId(inc.id) && (!isOfficialSlotId(existing.id) || existingIsFallback)) existing.id = inc.id;
    if (inc.name && (!existing.name || existing.name.length < 2 || existingIsFallback)) existing.name = inc.name;
    if (RARITY_META[inc.rarity]) {
      existing.rarity = inc.rarity;
      existing.maxTotal = getMaxForRarity(inc.rarity);
    }
    if (inc.families && inc.families.length && (!existing.families.length || existingIsFallback)) existing.families = inc.families;
    if (inc.category && inc.category !== "Misc" && (existing.category === "Misc" || existingIsFallback)) existing.category = inc.category;
    if (inc.obtain && inc.obtain !== "Hunting / Fusion" && (!existing.obtain || existing.obtain === "Hunting / Fusion" || existingIsFallback)) {
      existing.obtain = inc.obtain;
    }
    if (inc.fuseCost && (inc.fuseCost !== 5 || existingIsFallback)) existing.fuseCost = inc.fuseCost;
    if (inc.attrName && inc.attrName !== inc.name && (!existing.attrName || existing.attrName === existing.name || existingIsFallback)) {
      existing.attrName = inc.attrName;
    }
    if (inc.buffPerLvl && !inc.buffPerLvl.includes("Scales Lv I") && (!existing.buffPerLvl || existing.buffPerLvl.includes("Scales Lv I") || existingIsFallback)) {
      existing.buffPerLvl = inc.buffPerLvl;
      existing.maxBuff = inc.maxBuff || `Max at Lv X (${existing.maxTotal} shards)`;
      existing.stats = inferStatsFromText(`${existing.name} ${existing.attrName} ${existing.buffPerLvl} ${existing.category}`);
    }
    if (inc._rawRecipes && !existing._rawRecipes) {
      existing._rawRecipes = inc._rawRecipes;
      existing._fusionCount = inc._fusionCount || countRawRecipes(inc._rawRecipes);
      existing._recipesParsedAll = false;
      existing._fusionsPreview = null;
      existing._rankedFusions = null;
      existing._rankedFusionsBzRev = -1;
    } else if (inc.fusions && inc.fusions.length && !existing._rawRecipes && (!existing.fusions || !existing.fusions.length || existingIsFallback)) {
      existing.fusions = inc.fusions;
      existing._fusionCount = inc.fusions.length;
      existing._recipesParsedAll = true;
      existing._rankedFusions = null;
      existing._rankedFusionsBzRev = -1;
    }
    if (inc.internalId) existing.internalId = inc.internalId;
    if (inc.bzId && (!existing.bzId || existing.bzId === "SHARD_" + existing.key)) existing.bzId = inc.bzId;
    if (inc._fromLive) existing._fromLive = true;
    existing._aliases = [...new Set([...(existing._aliases || []), ...(inc._aliases || [])])];
  }

  function ingestAuthoritativeDatasets(datasets) {
    const allExtracted = datasets.map((d) => extractEntriesFromDataset(d)).filter((x) => x.entries.length > 0);
    if (!allExtracted.length) return 0;

    const shardsMapForRecipes = Object.create(null);
    let mergedRecipes = Object.create(null);
    for (const ex of allExtracted) {
      for (const [sid, raw] of ex.entries) {
        if (raw && typeof raw === "object" && (raw.name || raw.displayName || raw.shardName || raw._name)) {
          const kUp = String(sid).toUpperCase();
          if (!shardsMapForRecipes[sid]) shardsMapForRecipes[sid] = raw;
          if (!shardsMapForRecipes[kUp]) shardsMapForRecipes[kUp] = raw;
          if (raw.id) {
            shardsMapForRecipes[String(raw.id)] = raw;
            shardsMapForRecipes[String(raw.id).toUpperCase()] = raw;
          }
        }
      }
      if (ex.recipesObj && typeof ex.recipesObj === "object") {
        Object.assign(mergedRecipes, ex.recipesObj);
      }
    }

    const freshList = [];
    const freshByName = Object.create(null);
    const freshBySlot = Object.create(null);

    for (const ex of allExtracted) {
      for (const [sid, raw] of ex.entries) {
        if (!raw || typeof raw !== "object") continue;
        const built = buildEntryFromRemote(sid, raw, mergedRecipes, shardsMapForRecipes);
        if (!built) continue;
        const existing = (built.id && freshBySlot[built.id]) || freshByName[built.key];
        if (existing) {
          mergeRemoteIntoEntry(existing, built);
          if (existing.id) freshBySlot[existing.id] = existing;
          freshByName[existing.key] = existing;
        } else {
          freshList.push(built);
          freshByName[built.key] = built;
          if (built.id) freshBySlot[built.id] = built;
        }
      }
    }

    _remoteShardsMapForRecipes = shardsMapForRecipes;
    if (freshList.length >= 200) {
      const verifiedFallbackKeys = [
        "RABBIT_MAFIOSO", "FLIPFLOPPER", "HIDEONDRA", "LUNAR_MOTH", "HIDEONSACK", "MIMIC",
        "RABBIT_GODFATHER", "RABBIT_GODMOTHER", "WARTYBUG", "CONDOR", "GALAXY_FISH", "COCOALEECH",
        "HOWLING_SPIRIT", "SEASHINE", "DUMPSTER_DIVER", "HAGGARD", "BRINELING", "BAYOU_SLUDGE",
        "SPRAWL", "TORRID", "SILKBREEZE", "FLORA",
        "CHOCOBUN", "RABBIT_CAT", "RABBIT_NEIGHBOR", "FUNGLOOM", "KEELED_SLUG",
        "BLACK_WIDOW", "BADGER", "MAGGOT", "HAWK",
        "HONEYMITE", "SEA_WITCH", "STAG_BEETLE", "BOGGED", "NILBOG",
        "DRACONIC", "HUMMINGBIRD", "CUBOA", "CROCODILE", "TOAD", "KRAKEN"
      ];
      for (const reqKey of verifiedFallbackKeys) {
        const fallbackEntry = RAW_CURATED_BY_NAME[reqKey];
        const slotCollision = Boolean(fallbackEntry && fallbackEntry.id && freshBySlot[fallbackEntry.id]);
        if (fallbackEntry && !freshByName[reqKey] && !slotCollision) {
          const cloned = Object.assign({}, fallbackEntry);
          freshList.push(cloned);
          freshByName[reqKey] = cloned;
          if (cloned.id) freshBySlot[cloned.id] = cloned;
        }
      }
      freshList.sort((a, b) => {
        const ra = RARITY_ORDER[a.rarity] || 0;
        const rb = RARITY_ORDER[b.rarity] || 0;
        if (ra !== rb) return ra - rb;
        if (a.id && b.id) return a.id.localeCompare(b.id, undefined, { numeric: true });
        return a.name.localeCompare(b.name);
      });
      SHARD_CATALOG = freshList;
      _authoritativeSynced = true;
      rebuildLookupIndex();
      resolveAllFusionRecipeNames();
      return freshList.length;
    }

    let changed = 0;
    for (const built of freshList) {
      const existing = lookupShard(built.id) || lookupShard(built.key) || lookupShard(built.name);
      if (existing) {
        mergeRemoteIntoEntry(existing, built);
        changed++;
      } else {
        SHARD_CATALOG.push(built);
        changed++;
      }
    }
    if (changed > 0) {
      rebuildLookupIndex();
      resolveAllFusionRecipeNames();
    }
    return changed;
  }

  async function syncFromHypixelItems() {
    if (_itemsSyncDone) return 0;
    let updatedOrAdded = 0;
    try {
      if (typeof SB.ensureSharedItemCatalog !== "function") return 0;
      const itemCat = await SB.ensureSharedItemCatalog();
      const byId = itemCat?.byId;
      if (!byId || typeof byId !== "object") return 0;

      for (const it of Object.values(byId)) {
        if (!isRealAttributeShardItem(it)) continue;
        const idUp = String(it.id).toUpperCase().trim();
        const cleanName = formatCleanShardName(it.name || idUp);
        const explicitTier = it.tier ? String(it.tier).toUpperCase().trim() : "";
        const hasValidTier = Boolean(explicitTier && RARITY_META[explicitTier]);
        const rar = hasValidTier ? explicitTier : "COMMON";
        const normKey = normalizeShardKey(idUp);
        const normClean = normalizeShardKey(cleanName);
        if (!normClean) continue;

        const existing = lookupShard(idUp) || lookupShard(cleanName) || lookupShard(normKey);
        if (existing) {
          // Never downgrade an already-verified shard rarity (e.g. from SkyShards-Parser or curated catalog) to COMMON
          if (hasValidTier && !existing._fromLive && (!existing.rarity || !RARITY_META[existing.rarity])) {
            existing.rarity = explicitTier;
            existing.maxTotal = getMaxForRarity(explicitTier);
          }
          if (!existing._fromLive && cleanName && cleanName.length > 1 && (!existing.name || existing.name === existing.id)) {
            existing.name = cleanName;
          }
          existing.bzId = idUp;
          existing._aliases = [...new Set([...(existing._aliases || []), idUp, it.name, cleanName, normKey, normClean])];
          updatedOrAdded++;
        } else if (!_authoritativeSynced) {
          const entry = {
            id: "",
            key: normClean,
            name: cleanName,
            rarity: rar,
            category: "Hunting",
            families: [],
            attrName: cleanName,
            buffPerLvl: `${cleanName} Attribute Shard (Scales Lv I → X)`,
            maxBuff: `Max at Lv X (${getMaxForRarity(rar)} shards)`,
            stats: inferStatsFromText(`${cleanName} ${idUp}`),
            obtain: "Hunting / Fusion / Bazaar",
            fusions: [],
            bzId: idUp,
            internalId: idUp,
            maxTotal: getMaxForRarity(rar),
            fuseCost: 5,
            _aliases: [idUp, it.name, cleanName, normKey, normClean]
          };
          SHARD_CATALOG.push(entry);
          updatedOrAdded++;
        }
      }
      if (updatedOrAdded > 0) rebuildLookupIndex();
      _itemsSyncDone = true;
    } catch (_) {}
    return updatedOrAdded;
  }

  function hydrateFromBazaarKeys(bzObj) {
    if (!bzObj || typeof bzObj !== "object" || _authoritativeSynced || _bazaarSyncDone) return 0;
    let added = 0;
    for (const k of Object.keys(bzObj)) {
      if (!isRealBazaarShardKey(k)) continue;
      const idUp = String(k).toUpperCase().trim();
      const existing = lookupShard(idUp);
      if (existing) {
        existing.bzId = idUp;
        continue;
      }
      const cleanName = formatCleanShardName(idUp);
      const nk = normalizeShardKey(cleanName);
      if (!nk || SHARD_BY_KEY[nk]) continue;
      const entry = {
        id: "",
        key: nk,
        name: cleanName,
        rarity: "COMMON",
        category: "Hunting",
        families: [],
        attrName: cleanName,
        buffPerLvl: `${cleanName} Attribute Shard (Scales Lv I → X)`,
        maxBuff: `Max at Lv X (96 shards)`,
        stats: inferStatsFromText(`${cleanName} ${idUp}`),
        obtain: "Hunting / Fusion / Bazaar",
        fusions: [],
        bzId: idUp,
        internalId: idUp,
        maxTotal: 96,
        fuseCost: 5,
        _aliases: [idUp, cleanName, nk]
      };
      SHARD_CATALOG.push(entry);
      added++;
    }
    if (added > 0) rebuildLookupIndex();
    _bazaarSyncDone = true;
    return added;
  }

  async function syncLiveShardCatalog(force = false) {
    if (_liveSyncDone && _itemsSyncDone && !force) return SHARD_CATALOG;
    if (_liveSyncPromise && !force) return _liveSyncPromise;

    _liveSyncPromise = (async () => {
      if (force) {
        _liveSyncDone = false;
        _itemsSyncDone = false;
        _bazaarSyncDone = false;
      }
      let totalChanged = 0;

      try {
        const q = force ? "?refresh=1" : "";
        const [mainResp, fusionResp] = await Promise.all([
          fetch("/api/shards" + q).catch(() => null),
          fetch("/api/shards?file=fusion" + (force ? "&refresh=1" : "")).catch(() => null)
        ]);
        const mainData = mainResp && mainResp.ok ? await mainResp.json().catch(() => null) : null;
        const fusionData = fusionResp && fusionResp.ok ? await fusionResp.json().catch(() => null) : null;

        const datasets = [];
        if (mainData && !mainData.fallback) datasets.push(mainData);
        if (fusionData && !fusionData.fallback && fusionData !== mainData) datasets.push(fusionData);

        if (datasets.length) {
          totalChanged += ingestAuthoritativeDatasets(datasets);
        }
      } catch (_) {}

      totalChanged += await syncFromHypixelItems();

      if (!_authoritativeSynced && Object.keys(searchUiState.bzPrices || {}).length > 0) {
        totalChanged += hydrateFromBazaarKeys(searchUiState.bzPrices);
      }

      _liveSyncDone = true;
      _liveSyncSource = _authoritativeSynced
        ? `Live Authoritative (${SHARD_CATALOG.length} shards)`
        : (totalChanged > 0
            ? `Synced via Hypixel Items (${SHARD_CATALOG.length} / ${OFFICIAL_TOTAL_SHARDS})`
            : `Offline Fallback (${SHARD_CATALOG.length} / ${OFFICIAL_TOTAL_SHARDS})`);

      if (_lastSharedBazaarObj) {
        ingestSharedBazaarLite(_lastSharedBazaarObj, false);
      }
      reconcileAllLoadedProfiles();
      return SHARD_CATALOG;
    })();

    try {
      return await _liveSyncPromise;
    } finally {
      _liveSyncPromise = null;
    }
  }

  async function ensureShardCatalogReady(timeoutMs = 3500) {
    if (_liveSyncDone && _itemsSyncDone) return SHARD_CATALOG;
    try {
      await Promise.race([
        syncLiveShardCatalog(false),
        new Promise((resolve) => setTimeout(resolve, timeoutMs))
      ]);
    } catch (_) {}
    return SHARD_CATALOG;
  }

  function getEntryMapKey(entry) {
    return "KEY_" + (entry.key || normalizeShardKey(entry.name || entry.id));
  }

  function buildResolvedProfileShards(rawSyphoned, rawBox, rawInv, detectedSources) {
    const syphoned = Object.create(null);
    const box = Object.create(null);
    const inv = Object.create(null);
    const unknownByNorm = Object.create(null);
    const matchedRawKeys = new Set();
    const matchedByKey = Object.create(null);
    const sourcesByShard = Object.create(null);

    // Resolve onto official catalog entries AND preserve any unrecognized raw keys for diagnostics (never silently drop)
    function addResolved(targetMap, bucketName, rawKey, rawQty, additive) {
      const q = Math.max(0, Math.floor(Number(rawQty || 0)));
      if (!(q > 0)) return;
      const found = lookupShard(rawKey);
      if (!found) {
        const nk = normalizeShardKey(rawKey) || String(rawKey || "").toUpperCase();
        if (!unknownByNorm[nk]) {
          unknownByNorm[nk] = {
            rawKey: String(rawKey),
            cleanName: formatCleanShardName(rawKey),
            syphoned: 0,
            box: 0,
            inv: 0,
            total: 0
          };
        }
        const u = unknownByNorm[nk];
        u[bucketName] = additive ? (u[bucketName] + q) : Math.max(u[bucketName], q);
        u.total = u.syphoned + u.box + u.inv;
        return;
      }
      const rkStr = String(rawKey);
      matchedRawKeys.add(rkStr);
      const mk = getEntryMapKey(found);
      if (!matchedByKey[rkStr]) {
        matchedByKey[rkStr] = {
          rawKey: rkStr,
          shardId: found.id || "",
          shardName: found.name || mk,
          syphoned: 0,
          box: 0,
          inv: 0
        };
      }
      const md = matchedByKey[rkStr];
      md[bucketName] = additive ? (md[bucketName] + q) : Math.max(md[bucketName], q);

      if (!sourcesByShard[mk]) sourcesByShard[mk] = [];
      sourcesByShard[mk].push({ bucket: bucketName, rawKey: rkStr, qty: q, shardName: found.name || mk });

      targetMap[mk] = additive ? ((targetMap[mk] || 0) + q) : Math.max(targetMap[mk] || 0, q);
      if (isOfficialSlotId(found.id)) {
        const sid = found.id.toUpperCase();
        targetMap[sid] = additive ? ((targetMap[sid] || 0) + q) : Math.max(targetMap[sid] || 0, q);
      }
    }

    const cleanRawInv = Object.create(null);
    for (const [k, v] of Object.entries(rawInv || {})) {
      const kUp = String(k || "").toUpperCase().trim();
      if (!kUp || NON_SHARD_ITEM_IDS.has(kUp) || kUp.startsWith("SHARD_OF_THE_")) continue;
      cleanRawInv[k] = v;
    }

    for (const [k, v] of Object.entries(rawSyphoned || {})) addResolved(syphoned, "syphoned", k, v, false);
    for (const [k, v] of Object.entries(rawBox || {})) addResolved(box, "box", k, v, false);
    for (const [k, v] of Object.entries(cleanRawInv)) addResolved(inv, "inv", k, v, true);

    const ownedMap = Object.create(null);
    let uniqueOwned = 0;
    let uniqueSyphoned = 0;
    let maxedCount = 0;
    let totalSyphonedCount = 0;
    let totalBoxCount = 0;
    let totalInvCount = 0;
    let totalShardsCount = 0;

    for (const s of SHARD_CATALOG) {
      const mk = getEntryMapKey(s);
      const slotId = isOfficialSlotId(s.id) ? s.id.toUpperCase() : "";
      const sQty = Math.max(syphoned[mk] || 0, slotId ? (syphoned[slotId] || 0) : 0);
      const bQty = Math.max(box[mk] || 0, slotId ? (box[slotId] || 0) : 0);
      const iQty = Math.max(inv[mk] || 0, slotId ? (inv[slotId] || 0) : 0);
      const totalHeld = sQty + bQty + iQty;
      const isMaxed = sQty >= s.maxTotal;
      if (sQty > 0) {
        uniqueSyphoned++;
        totalSyphonedCount += sQty;
      }
      if (bQty > 0) totalBoxCount += bQty;
      if (iQty > 0) totalInvCount += iQty;
      if (totalHeld > 0) {
        uniqueOwned++;
        totalShardsCount += totalHeld;
      }
      if (isMaxed) maxedCount++;
      const rec = {
        syphoned: sQty,
        box: bQty,
        inv: iQty,
        total: totalHeld,
        effective: sQty,
        maxed: isMaxed
      };
      ownedMap[mk] = rec;
      if (slotId) ownedMap[slotId] = rec;
    }

    const extraUnknown = Object.values(unknownByNorm).sort((a, b) => b.total - a.total || a.rawKey.localeCompare(b.rawKey));
    const matchedList = Object.values(matchedByKey).sort((a, b) => a.shardName.localeCompare(b.shardName) || a.rawKey.localeCompare(b.rawKey));
    const collisions = [];
    for (const [mk, entries] of Object.entries(sourcesByShard)) {
      const byBucket = Object.create(null);
      for (const e of entries) {
        if (e.bucket === "inv") continue;
        byBucket[e.bucket] = byBucket[e.bucket] || new Set();
        byBucket[e.bucket].add(normalizeShardKey(e.rawKey) || e.rawKey.toUpperCase());
      }
      for (const [bName, keySet] of Object.entries(byBucket)) {
        if (keySet.size > 1) {
          collisions.push({ mapKey: mk, shardName: entries[0]?.shardName || mk, bucket: bName, keys: [...keySet] });
        }
      }
    }
    const canonicalTotal = getCanonicalTotalShards();
    uniqueOwned = Math.min(uniqueOwned, canonicalTotal);
    uniqueSyphoned = Math.min(uniqueSyphoned, canonicalTotal);
    maxedCount = Math.min(maxedCount, canonicalTotal);

    return {
      ownedMap,
      extraUnknown,
      rawSyphoned: rawSyphoned || {},
      rawBox: rawBox || {},
      rawInv: cleanRawInv,
      uniqueOwned,
      uniqueSyphoned,
      maxedCount,
      totalCatalog: canonicalTotal,
      totalSyphonedCount,
      totalBoxCount,
      totalInvCount,
      totalShardsCount,
      apiDebug: {
        sources: Array.isArray(detectedSources) ? [...detectedSources] : [],
        rawSyphonedCount: Object.keys(rawSyphoned || {}).length,
        rawBoxCount: Object.keys(rawBox || {}).length,
        rawInvCount: Object.keys(cleanRawInv).length,
        matchedRawKeys: matchedRawKeys.size,
        matchedList,
        collisions,
        unmatchedCount: extraUnknown.length
      },
      _catalogSig: `v483:${SHARD_CATALOG.length}:${_authoritativeSynced ? 1 : 0}:${canonicalTotal}`
    };
  }

  function extractLooseShardKeyFromItem(item) {
    if (!item || typeof item !== "object") return null;
    const idUp = String(item.id || "").toUpperCase().trim();
    const ea = item.ea && typeof item.ea === "object" ? item.ea : {};
    const nameStr = String(item.name || "").replace(/§[0-9a-fk-or]/gi, "").trim();

    if (!idUp) return null;
    if (idUp !== "ATTRIBUTE_SHARD" && (NON_SHARD_ITEM_IDS.has(idUp) || idUp.startsWith("SHARD_OF_THE_"))) {
      return null;
    }
    const isAttrShardItem = idUp === "ATTRIBUTE_SHARD" ||
      idUp.startsWith("SHARD_") ||
      idUp.startsWith("ATTRIBUTE_SHARD_");
    if (!isAttrShardItem) return null;

    // 1. Explicit NBT shard / attribute fields
    const directKey = ea.shard_id || ea.shard_type || ea.attribute_id || ea.attribute || ea.shard || ea.shard_name || ea.type;
    if (directKey && typeof directKey === "string") return directKey;

    // 2. Classic / modern ExtraAttributes.attributes compound ({ nature_elemental: 1 })
    if (ea.attributes && typeof ea.attributes === "object") {
      const aKeys = Object.keys(ea.attributes).filter(Boolean);
      if (aKeys.length >= 1) return aKeys[0];
    }

    // 3. Dedicated SHARD_* item ID
    if (idUp !== "ATTRIBUTE_SHARD") return idUp;

    // 4. Display name fallback: e.g. "Attribute Shard (Grove)" or "Bogged Shard"
    const parenMatch = nameStr.match(/\(([^()]+)\)/);
    if (parenMatch && parenMatch[1]) {
      return parenMatch[1].replace(/\s+[IVX0-9]+$/i, "").trim();
    }
    const cleanedName = nameStr
      .replace(/^Attribute\s+Shard[:\s-]*/i, "")
      .replace(/\s+Shard(?:\s+[IVX0-9]+)?$/i, "")
      .trim();
    if (cleanedName && !/^Attribute$/i.test(cleanedName)) return cleanedName;

    // 5. Lore fallback: modern SkyBlock ATTRIBUTE_SHARD items often store the attribute/shard name on the first lore line
    if (Array.isArray(item.lore)) {
      for (const rawLine of item.lore) {
        const line = String(rawLine || "").replace(/§[0-9a-fk-or]/gi, "").trim();
        if (!line) continue;
        if (/^(COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC|SPECIAL|ATTRIBUTE SHARD|RIGHT-CLICK|LEFT-CLICK|CLICK TO|SYPHON|FUSION)/i.test(line)) {
          continue;
        }
        const cand = line
          .replace(/^Attribute[:\s-]+/i, "")
          .replace(/\s+Shard$/i, "")
          .replace(/\s+[IVX0-9]+$/i, "")
          .trim();
        if (cand && lookupShard(cand)) return cand;
      }
    }
    return null;
  }

  function extractProfileShards(member, looseItems, extraData) {
    const rawSyphoned = Object.create(null);
    const rawBox = Object.create(null);
    const rawInv = Object.create(null);
    const detectedSources = [];

    function collect(map, k, v, additive) {
      if (!k) return 0;
      const q = Math.max(0, Math.floor(Number(v || 0)));
      if (q > 0) {
        const keyStr = String(k);
        map[keyStr] = additive ? ((map[keyStr] || 0) + q) : Math.max(map[keyStr] || 0, q);
        return 1;
      }
      return 0;
    }

    function collectSource(map, src, sourceLabel) {
      if (!src) return;
      let foundHere = 0;
      const unwrapObjEntry = (obj, fallbackKey) => {
        if (!obj || typeof obj !== "object") return 0;
        // Handle nested trap/container wrappers like { shard: { id, amount } } or { captured_shard: { ... } }
        const nested = (obj.shard && typeof obj.shard === "object") ? obj.shard
          : ((obj.captured_shard && typeof obj.captured_shard === "object") ? obj.captured_shard
            : ((obj.shard_data && typeof obj.shard_data === "object") ? obj.shard_data : null));
        if (nested) {
          const nHits = unwrapObjEntry(nested, fallbackKey);
          if (nHits > 0) return nHits;
        }
        const rawKey = obj.type || obj.id || obj.shard_id || obj.shard_type || obj.captured_shard || obj.attribute_id || obj.attribute || obj.shard || obj.name || fallbackKey;
        if (!rawKey || typeof rawKey === "object") return 0;
        let amt = Number(obj.amount_owned ?? obj.amount ?? obj.count ?? obj.owned ?? obj.qty ?? obj.captured ?? obj.stacks ?? 0);
        if (!(amt > 0) && (obj.captured_shard || obj.shard_type || obj.trap_id !== undefined || obj.owned === true)) {
          amt = 1;
        }
        return amt > 0 ? collect(map, rawKey, amt, false) : 0;
      };
      if (Array.isArray(src)) {
        for (const item of src) {
          if (!item) continue;
          if (typeof item === "string") {
            foundHere += collect(map, item, 1, false);
            continue;
          }
          if (typeof item === "object") {
            foundHere += unwrapObjEntry(item, "");
          }
        }
      } else if (typeof src === "object") {
        for (const [k, v] of Object.entries(src)) {
          if (v && typeof v === "object") {
            foundHere += unwrapObjEntry(v, k);
          } else {
            const amt = Number(v || 0);
            foundHere += collect(map, k, amt, false);
          }
        }
      }
      if (foundHere > 0 && sourceLabel) detectedSources.push(`${sourceLabel} (${foundHere})`);
    }

    const shardsObj = member?.shards || {};
    const pdShards = member?.player_data?.shards;
    const topBox = member?.hunting_box;
    const huntingObj = member?.hunting || {};

    // 1. Syphoned / Active Attribute Shards (permanently applied attributes)
    collectSource(rawSyphoned, member?.attributes?.stacks, "attributes.stacks");
    collectSource(rawSyphoned, member?.attributes?.shards, "attributes.shards");
    collectSource(rawSyphoned, member?.attributes?.attribute_shards, "attributes.attribute_shards");
    collectSource(rawSyphoned, shardsObj.stacks, "shards.stacks");
    collectSource(rawSyphoned, shardsObj.syphoned, "shards.syphoned");
    collectSource(rawSyphoned, shardsObj.attribute_shards, "shards.attribute_shards");
    collectSource(rawSyphoned, huntingObj.syphoned, "hunting.syphoned");
    collectSource(rawSyphoned, member?.player_data?.attributes?.stacks, "player_data.attributes.stacks");
    collectSource(rawSyphoned, member?.player_data?.attributes?.shards, "player_data.attributes.shards");

    // 2. Hunting Box / Un-syphoned & Trap Shards
    collectSource(rawBox, shardsObj.owned, "shards.owned");
    collectSource(rawBox, shardsObj.shards, "shards.shards");
    collectSource(rawBox, shardsObj.hunting_box, "shards.hunting_box");
    collectSource(rawBox, shardsObj.box, "shards.box");
    collectSource(rawBox, shardsObj.traps, "shards.traps");
    collectSource(rawBox, shardsObj.captured, "shards.captured");
    collectSource(rawBox, shardsObj.captured_shards, "shards.captured_shards");
    collectSource(rawBox, shardsObj.trap_shards, "shards.trap_shards");
    collectSource(rawBox, huntingObj.box || huntingObj.hunting_box, "hunting.box");
    collectSource(rawBox, huntingObj.traps || huntingObj.captured, "hunting.traps");
    collectSource(rawBox, topBox?.owned || topBox?.shards || topBox, "hunting_box");
    collectSource(rawBox, pdShards?.owned || pdShards?.shards || pdShards, "player_data.shards");

    // 3. Loose ATTRIBUTE_SHARD items in Inventory / Ender Chest / Vault / Backpacks / Toolkit
    if (Array.isArray(looseItems) && looseItems.length) {
      let invHits = 0;
      for (const it of looseItems) {
        const sKey = extractLooseShardKeyFromItem(it);
        if (!sKey) continue;
        const cnt = Math.max(1, Math.floor(Number(it.count || 1)));
        invHits += collect(rawInv, sKey, cnt, true);
      }
      if (invHits > 0) detectedSources.push(`inventory/bags (${invHits} stacks)`);
    }

    // 4. Sacks (e.g. Hunting Sack / Shard Sack entries in member.inventory.sacks_counts)
    const sacksCounts = extraData?.sacksCounts || member?.inventory?.sacks_counts;
    if (sacksCounts && typeof sacksCounts === "object") {
      let sackHits = 0;
      for (const [sk, sv] of Object.entries(sacksCounts)) {
        const kUp = String(sk || "").toUpperCase().trim();
        if (!kUp || NON_SHARD_ITEM_IDS.has(kUp) || kUp.startsWith("SHARD_OF_THE_")) continue;
        if (kUp.startsWith("SHARD_") || kUp.startsWith("ATTRIBUTE_SHARD_")) {
          const cnt = Math.max(0, Math.floor(Number(sv || 0)));
          if (cnt > 0) sackHits += collect(rawInv, kUp, cnt, true);
        }
      }
      if (sackHits > 0) detectedSources.push(`sacks (${sackHits})`);
    }

    return buildResolvedProfileShards(rawSyphoned, rawBox, rawInv, detectedSources);
  }

  function reconcileProfileShards(profile) {
    if (!profile || !profile.attributeShards) return;
    const ps = profile.attributeShards;
    const canonicalTotal = getCanonicalTotalShards();
    const curSig = `v483:${SHARD_CATALOG.length}:${_authoritativeSynced ? 1 : 0}:${canonicalTotal}`;
    const hasStaleApi = (ps.extraUnknown || []).some((e) => /^API_/i.test(String(e?.id || "")) || /^API_/i.test(String(e?.name || "")));
    const wrongTotal = Number(ps.totalCatalog || 0) !== canonicalTotal;

    if (!hasStaleApi && !wrongTotal && ps._catalogSig === curSig && ps.rawSyphoned) return;

    const rawSyphoned = Object.assign(Object.create(null), ps.rawSyphoned || {});
    const rawBox = Object.assign(Object.create(null), ps.rawBox || {});
    const rawInv = Object.assign(Object.create(null), ps.rawInv || {});

    if (!ps.rawSyphoned && ps.ownedMap && typeof ps.ownedMap === "object") {
      for (const [k, rec] of Object.entries(ps.ownedMap)) {
        if (!rec || typeof rec !== "object") continue;
        const cleanK = String(k).replace(/^API_/i, "").replace(/^KEY_/i, "");
        const sQ = Number(rec.syphoned || 0);
        const bQ = Number(rec.box || 0);
        const iQ = Number(rec.inv || 0);
        if (sQ > 0) rawSyphoned[cleanK] = Math.max(rawSyphoned[cleanK] || 0, sQ);
        if (bQ > 0) rawBox[cleanK] = Math.max(rawBox[cleanK] || 0, bQ);
        if (iQ > 0) rawInv[cleanK] = Math.max(rawInv[cleanK] || 0, iQ);
        if (sQ === 0 && bQ === 0 && iQ === 0 && Number(rec.total || 0) > 0) {
          rawSyphoned[cleanK] = Math.max(rawSyphoned[cleanK] || 0, Number(rec.total));
        }
      }
    }

    const prevSources = ps.apiDebug?.sources || [];
    profile.attributeShards = buildResolvedProfileShards(rawSyphoned, rawBox, rawInv, prevSources);
  }

  function reconcileAllLoadedProfiles() {
    const st = B.statState;
    if (!st || !Array.isArray(st.profiles) || !st.profiles.length) return;
    let any = false;
    for (const p of st.profiles) {
      if (p && p.attributeShards) {
        reconcileProfileShards(p);
        any = true;
      }
    }
    if (any) {
      renderShardSearchPanel();
      if (typeof B.renderStats === "function") B.renderStats();
    }
  }

  function generateDemoProfileShards(tier) {
    const t = Math.max(0.1, Math.min(1, Number(tier || 0.5)));
    const ownedMap = Object.create(null);
    const rawSyphoned = Object.create(null);
    const rawBox = Object.create(null);
    let uniqueOwned = 0;
    let maxedCount = 0;
    let totalShardsCount = 0;

    for (const s of SHARD_CATALOG) {
      const rarPen = (RARITY_ORDER[s.rarity] - 1) * 0.11;
      const roll = Math.random();
      let sQty = 0;
      let bQty = 0;
      if (roll < Math.max(0.12, t - rarPen + 0.18)) {
        if (Math.random() < Math.max(0.08, t * 0.55 - rarPen * 0.5)) {
          sQty = s.maxTotal;
          if (Math.random() < 0.25) bQty = Math.floor(Math.random() * 8) + 1;
        } else {
          sQty = Math.max(1, Math.floor(Math.random() * (s.maxTotal - 1)) + 1);
          if (Math.random() < 0.35) bQty = Math.floor(Math.random() * 5) + 1;
        }
      }
      const total = sQty + bQty;
      const isMaxed = sQty >= s.maxTotal;
      if (sQty > 0) rawSyphoned[s.key] = sQty;
      if (bQty > 0) rawBox[s.key] = bQty;
      if (total > 0) {
        uniqueOwned++;
        totalShardsCount += total;
      }
      if (isMaxed) maxedCount++;
      const mk = getEntryMapKey(s);
      const rec = { syphoned: sQty, box: bQty, inv: 0, total, effective: sQty, maxed: isMaxed };
      ownedMap[mk] = rec;
      if (isOfficialSlotId(s.id)) ownedMap[s.id.toUpperCase()] = rec;
    }

    const canonicalTotal = getCanonicalTotalShards();
    const totalSyphonedCount = Object.values(rawSyphoned).reduce((a, b) => a + b, 0);
    const totalBoxCount = Object.values(rawBox).reduce((a, b) => a + b, 0);
    return {
      ownedMap,
      extraUnknown: [],
      rawSyphoned,
      rawBox,
      rawInv: {},
      uniqueOwned,
      uniqueSyphoned: Object.keys(rawSyphoned).length,
      maxedCount,
      totalCatalog: canonicalTotal,
      totalSyphonedCount,
      totalBoxCount,
      totalInvCount: 0,
      totalShardsCount,
      apiDebug: {
        sources: ["demo-profile"],
        rawSyphonedCount: Object.keys(rawSyphoned).length,
        rawBoxCount: Object.keys(rawBox).length,
        rawInvCount: 0,
        matchedRawKeys: Object.keys(rawSyphoned).length,
        unmatchedCount: 0
      },
      _catalogSig: `v483:${SHARD_CATALOG.length}:${_authoritativeSynced ? 1 : 0}:${canonicalTotal}`
    };
  }

  let _lastSharedBazaarObj = null;

  const searchUiState = {
    query: "",
    attrFilter: "ALL",
    rarityFilter: "ALL",
    sourceFilter: "ALL",
    sortBy: "default", // default | price_asc | price_desc
    showAll: false,
    collapsed: false,
    fusionExpand: Object.create(null), // mk -> 0 (collapsed), 1 (first 3), 2 (all)
    bzPrices: Object.create(null),
    bzQuotes: Object.create(null),
    bzByNorm: Object.create(null),
    bzByMapKey: Object.create(null),
    bzLoading: false,
    bzLoadedCount: 0,
    bzRev: 0
  };

  function getActiveProfile() {
    const st = B.statState;
    if (!st || !Array.isArray(st.profiles) || !st.profiles.length) return null;
    return st.profiles.find((x) => x.profileId === st.selectedProfileId) || st.profiles[0];
  }

  function getActiveProfileShardMap() {
    const p = getActiveProfile();
    return p?.attributeShards?.ownedMap || null;
  }

  function getSearchableCatalog() {
    return SHARD_CATALOG;
  }

  function getShardBazaarQuote(s) {
    if (!s || typeof s !== "object") return null;
    const mk = s.mapKey || getEntryMapKey(s);
    if (mk && searchUiState.bzByMapKey[mk]) return searchUiState.bzByMapKey[mk];
    const bzId = String(s.bzId || "").toUpperCase().trim();
    if (bzId && searchUiState.bzQuotes[bzId]) return searchUiState.bzQuotes[bzId];
    const intId = String(s.internalId || "").toUpperCase().trim();
    if (intId && searchUiState.bzQuotes[intId]) return searchUiState.bzQuotes[intId];
    const key = s.key || normalizeShardKey(s.name || "");
    if (key) {
      if (searchUiState.bzQuotes["SHARD_" + key]) return searchUiState.bzQuotes["SHARD_" + key];
      if (searchUiState.bzQuotes["ATTRIBUTE_SHARD_" + key]) return searchUiState.bzQuotes["ATTRIBUTE_SHARD_" + key];
      if (searchUiState.bzByNorm[key]) return searchUiState.bzByNorm[key];
    }
    const attrNorm = s.attrName ? normalizeShardKey(s.attrName) : "";
    if (attrNorm && searchUiState.bzByNorm[attrNorm]) return searchUiState.bzByNorm[attrNorm];
    if (Array.isArray(s._aliases)) {
      for (const al of s._aliases) {
        const up = String(al || "").toUpperCase().trim();
        if (up && searchUiState.bzQuotes[up]) return searchUiState.bzQuotes[up];
        const nk = normalizeShardKey(al);
        if (nk && searchUiState.bzByNorm[nk]) return searchUiState.bzByNorm[nk];
      }
    }
    return null;
  }

  function getShardBazaarPrice(s) {
    const q = getShardBazaarQuote(s);
    return q && Number(q.price) > 0 ? Number(q.price) : 0;
  }

  function ingestSharedBazaarLite(bz, shouldRender = false) {
    if (!bz || typeof bz !== "object") return false;
    _lastSharedBazaarObj = bz;
    let changed = false;
    const prev = searchUiState.bzPrices || {};
    const map = Object.create(null);
    const quotes = Object.create(null);
    const byNorm = Object.create(null);
    const byMapKey = Object.create(null);
    let count = 0;

    for (const [k, v] of Object.entries(bz)) {
      if (!isRealBazaarShardKey(k)) continue;
      const idUp = String(k).toUpperCase().trim();
      const buy = Number(v?.buy ?? v?.buyPrice ?? v?.quick_status?.buyPrice ?? 0);
      const sell = Number(v?.sell ?? v?.sellPrice ?? v?.quick_status?.sellPrice ?? 0);
      const price = buy > 0 ? buy : (sell > 0 ? sell : 0);
      if (!(price > 0)) continue;

      const quote = { bzId: idUp, buy, sell, price };
      map[idUp] = price;
      quotes[idUp] = quote;
      count++;
      if (prev[idUp] !== price) changed = true;

      const nk = normalizeShardKey(idUp);
      if (nk && (!byNorm[nk] || idUp.startsWith("SHARD_"))) {
        byNorm[nk] = quote;
      }

      const found = lookupShard(idUp) || (nk ? lookupShard(nk) : null);
      if (found) {
        const mk = found.mapKey || getEntryMapKey(found);
        if (mk && (!byMapKey[mk] || idUp === found.bzId || idUp.startsWith("SHARD_"))) {
          byMapKey[mk] = quote;
        }
      }
    }

    if (Object.keys(prev).length !== count) changed = true;
    searchUiState.bzPrices = map;
    searchUiState.bzQuotes = quotes;
    searchUiState.bzByNorm = byNorm;
    searchUiState.bzByMapKey = byMapKey;
    searchUiState.bzLoadedCount = count;
    if (changed || (count > 0 && searchUiState.bzRev === 0)) {
      searchUiState.bzRev = (searchUiState.bzRev || 0) + 1;
    }

    if (!_authoritativeSynced) {
      const added = hydrateFromBazaarKeys(bz);
      if (added > 0) {
        reconcileAllLoadedProfiles();
        changed = true;
      }
    }

    if (shouldRender && changed) {
      renderShardSearchPanel();
    } else if (changed && Object.keys(searchUiState.fusionExpand).length > 0) {
      for (const [openMk, openMode] of Object.entries(searchUiState.fusionExpand)) {
        if (Number(openMode || 0) > 0) updateShardFusionBoxDom(openMk, Number(openMode));
      }
    }
    return changed;
  }

  async function refreshBazaarShardPrices(force = false) {
    let changed = false;
    searchUiState.bzLoading = true;
    try {
      if (typeof SB.ensureSharedBazaarLite === "function") {
        const bz = await SB.ensureSharedBazaarLite(force);
        if (bz && typeof bz === "object") {
          changed = ingestSharedBazaarLite(bz, false);
        }
      }
    } catch (_) {}
    searchUiState.bzLoading = false;
    return changed;
  }

  async function runApiHealthCheck() {
    const bar = document.getElementById("shardApiHealthBar");
    const btn = document.getElementById("checkShardsApiBtn");
    if (btn) { btn.disabled = true; btn.textContent = "🔌 Checking..."; }
    if (bar) {
      bar.style.display = "flex";
      bar.innerHTML = `<span class="api-chk-pill">Testing Hypixel &amp; SkyShards APIs...</span>`;
    }
    try {
      const r = await fetch("/api/health?refresh=1");
      if (!r.ok) throw new Error("HTTP " + r.status);
      const data = await r.json();
      const eps = data.endpoints || {};
      const items = [
        { key: "shardsCatalog", label: "Shards Feed" },
        { key: "shardsFusion", label: "Fusion Recipes" },
        { key: "hypixelItems", label: "Hypixel Items" },
        { key: "hypixelBazaar", label: "Bazaar" },
        { key: "playerResolver", label: "PlayerDB" }
      ];
      let okCount = 0;
      const pills = items.map((it) => {
        const ep = eps[it.key] || {};
        if (ep.ok) okCount++;
        const cls = ep.ok ? "ok" : "err";
        const tip = ep.ok
          ? `${it.label}: OK (${ep.ms}ms, ${Math.round((ep.bytes || 0) / 1024)} KB) — ${ep.source || ""}`
          : `${it.label}: FAILED (${ep.error || "unreachable"})`;
        return `<span class="api-chk-pill ${cls}" title="${escapeHtml(tip)}">${ep.ok ? "✓" : "✕"} ${escapeHtml(it.label)} ${ep.ok ? ep.ms + "ms" : "ERR"}</span>`;
      });
      pills.push(`<span class="api-chk-pill ${data.apiKeyConfigured ? "ok" : "warn"}" title="Hypixel Developer API Key status">${data.apiKeyConfigured ? "✓ API Key" : "⚠ No API Key"}</span>`);
      pills.push(`<span class="api-chk-pill ok" title="${escapeHtml(_liveSyncSource)}">Catalog: ${SHARD_CATALOG.length}/${getCanonicalTotalShards()}</span>`);
      if (bar) bar.innerHTML = pills.join("");
      if (typeof SB.showToast === "function") {
        SB.showToast(`API Check: ${okCount}/${items.length} endpoints online · ${SHARD_CATALOG.length} shards loaded`);
      }
    } catch (err) {
      if (bar) {
        bar.innerHTML = `<span class="api-chk-pill err">✕ Host /api/health unreachable — launch via Launch-SkyBlock-Widget.vbs (${escapeHtml(err.message || "offline")})</span>`;
      }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🔌 API Check"; }
    }
  }

  function estimateFusionCost(f) {
    const rawInputs = Array.isArray(f?.inputs) ? f.inputs : [];
    let outputQty = Math.max(1, Number(f?.outputQty || 1));
    if (outputQty === 1 && f?.note) {
      const ym = String(f.note).match(/yields\s+(\d+)\s*[×x]/i);
      if (ym && Number(ym[1]) > 1) outputQty = Number(ym[1]);
    }

    let totalCost = 0;
    let pricedCount = 0;
    const parts = [];

    for (const inp of rawInputs) {
      const qtyMatch = String(inp || "").match(/^(\d+)\s*[×x]\s*(.+)$/i);
      const explicitQty = qtyMatch ? Number(qtyMatch[1]) : 0;
      const cleanCore = (qtyMatch ? qtyMatch[2] : String(inp || "")).trim();
      const matchShard = lookupShard(cleanCore);
      if (matchShard) {
        const qty = explicitQty > 0
          ? explicitQty
          : (Number(matchShard.fuseCost) > 0 ? Number(matchShard.fuseCost) : getFusionInputCost(matchShard));
        const unitPrice = getShardBazaarPrice(matchShard);
        if (unitPrice > 0) {
          const lineCost = qty * unitPrice;
          totalCost += lineCost;
          pricedCount++;
          parts.push({ name: matchShard.name, qty, unitPrice, lineCost, priced: true });
        } else {
          parts.push({ name: matchShard.name, qty, unitPrice: 0, lineCost: 0, priced: false });
        }
      } else {
        parts.push({ name: formatCleanShardName(cleanCore), qty: explicitQty > 0 ? explicitQty : 0, unitPrice: 0, lineCost: 0, priced: false });
      }
    }

    const hasFullPrice = rawInputs.length > 0 && pricedCount === rawInputs.length && totalCost > 0;
    const unitCost = hasFullPrice ? (totalCost / outputQty) : 0;
    return { hasFullPrice, totalCost, unitCost, outputQty, parts };
  }

  function getRankedShardFusions(s) {
    if (!s) return [];
    const all = getShardFusions(s, Infinity);
    const bzRev = Number(searchUiState.bzRev || 0);
    if (Array.isArray(s._rankedFusions) && s._rankedFusionsBzRev === bzRev && s._rankedFusionsCount === all.length) {
      return s._rankedFusions;
    }

    const items = all.map((recipe, origIdx) => ({
      recipe,
      cost: estimateFusionCost(recipe),
      origIdx,
      isBest: false
    }));

    items.sort((a, b) => {
      const aPriced = a.cost.hasFullPrice && a.cost.unitCost > 0;
      const bPriced = b.cost.hasFullPrice && b.cost.unitCost > 0;
      if (aPriced !== bPriced) return aPriced ? -1 : 1;
      if (aPriced && bPriced) {
        if (Math.abs(a.cost.unitCost - b.cost.unitCost) > 0.001) {
          return a.cost.unitCost - b.cost.unitCost;
        }
        if (Math.abs(a.cost.totalCost - b.cost.totalCost) > 0.001) {
          return a.cost.totalCost - b.cost.totalCost;
        }
      }
      return a.origIdx - b.origIdx;
    });

    if (items.length > 0 && items[0].cost.hasFullPrice && items[0].cost.unitCost > 0) {
      items[0].isBest = true;
    }

    s._rankedFusions = items;
    s._rankedFusionsBzRev = bzRev;
    s._rankedFusionsCount = all.length;
    return items;
  }

  function renderFusionRowHtml(entryOrRecipe) {
    const isRanked = Boolean(entryOrRecipe && entryOrRecipe.recipe);
    const f = isRanked ? entryOrRecipe.recipe : entryOrRecipe;
    const cost = isRanked ? entryOrRecipe.cost : estimateFusionCost(f);
    const isBest = isRanked ? Boolean(entryOrRecipe.isBest) : false;
    const typeCls = String(f.type || "ID").toLowerCase();

    const inputsHtml = (f.inputs || []).map((inp) => {
      const qtyMatch = String(inp || "").match(/^(\d+\s*[×x]\s*)(.+)$/i);
      const qtyPrefix = qtyMatch ? qtyMatch[1] : "";
      const explicitQty = qtyMatch ? Number(qtyMatch[1].replace(/[^0-9]/g, "")) : 0;
      const cleanCore = (qtyMatch ? qtyMatch[2] : String(inp || "")).trim();
      const matchShard = lookupShard(cleanCore);
      if (matchShard) {
        const displayLabel = qtyPrefix + matchShard.name;
        const reqQty = explicitQty > 0
          ? explicitQty
          : (Number(matchShard.fuseCost) > 0 ? Number(matchShard.fuseCost) : getFusionInputCost(matchShard));
        const unitBz = getShardBazaarPrice(matchShard);
        const bzHint = unitBz > 0
          ? ` · ${reqQty}× @ ${formatCompact(unitBz)} BZ = ${formatCompact(reqQty * unitBz)}`
          : " · No BZ price";
        return `<button type="button" class="shard-ing-btn" data-shard-jump="${escapeHtml(matchShard.name)}" title="Click to inspect ${escapeHtml(matchShard.name)}${matchShard.id ? " (" + matchShard.id + ")" : ""}${escapeHtml(bzHint)}">${escapeHtml(displayLabel)}</button>`;
      }
      const prettyFallback = qtyPrefix + formatCleanShardName(cleanCore);
      return `<span class="shard-ing-chip">${escapeHtml(prettyFallback)}</span>`;
    }).join(`<span class="shard-plus">+</span>`);

    let costHtml = "";
    if (cost && cost.hasFullPrice && cost.unitCost > 0) {
      const breakdown = cost.parts
        .map((pt) => `${pt.qty}× ${pt.name} (${Math.round(pt.unitPrice).toLocaleString()} ea = ${Math.round(pt.lineCost).toLocaleString()})`)
        .join(" + ");
      const yieldNote = cost.outputQty > 1
        ? ` ÷ ${cost.outputQty}× yield = ${Math.round(cost.unitCost).toLocaleString()} coins/shard`
        : "";
      const costTip = `Estimated Bazaar cost: ${breakdown} = ${Math.round(cost.totalCost).toLocaleString()} coins${yieldNote}`;
      const costLabel = cost.outputQty > 1
        ? `~${formatCompact(cost.unitCost)}/ea`
        : `~${formatCompact(cost.totalCost)}`;
      costHtml = `<span class="shard-fuse-cost${isBest ? " is-best" : ""}" title="${escapeHtml(costTip)}">🪙 ${escapeHtml(costLabel)}</span>`;
    } else if (searchUiState.bzLoadedCount > 0) {
      const missingNames = (cost?.parts || []).filter((pt) => !pt.priced).map((pt) => pt.name).filter(Boolean);
      const unpricedTip = missingNames.length
        ? `Missing live Bazaar price for: ${missingNames.join(", ")}`
        : "Ingredient Bazaar price unavailable";
      costHtml = `<span class="shard-fuse-cost unpriced" title="${escapeHtml(unpricedTip)}">No BZ</span>`;
    }

    const bestTagHtml = isBest
      ? `<span class="shard-fuse-best-tag" title="Cheapest fusion combination according to live Bazaar shard prices">★ BEST</span>`
      : "";

    return `
      <div class="shard-fusion-row${isBest ? " is-best" : ""}">
        <div class="shard-fuse-top">
          <span class="shard-fuse-tag ${typeCls}">${escapeHtml(f.type || "Fusion")}</span>
          ${bestTagHtml}
          ${costHtml}
        </div>
        <div class="shard-fuse-inputs">${inputsHtml}</div>
        ${f.note ? `<div class="shard-fuse-note">${escapeHtml(f.note)}</div>` : ""}
      </div>`;
  }

  function renderShardFusionBoxInner(s, mk) {
    const mode = Number(searchUiState.fusionExpand[mk] || 0); // 0=collapsed, 1=first 3, 2=all
    const totalCount = getShardFusionCount(s);
    const chevron = mode > 0 ? "▼" : "▶";
    const countBadge = totalCount > 0 ? ` (${totalCount})` : "";
    const toggleTitle = mode > 0 ? "Click to collapse fusion recipes" : "Click to expand fusion recipes";

    let bodyHtml = "";
    if (mode > 0) {
      if (totalCount > 0) {
        const rankedAll = getRankedShardFusions(s);
        const list = mode === 2 ? rankedAll : rankedAll.slice(0, 3);
        const exactTotal = rankedAll.length;
        const remaining = Math.max(0, exactTotal - list.length);
        const pricedCount = rankedAll.reduce((acc, it) => acc + (it.cost && it.cost.hasFullPrice ? 1 : 0), 0);
        const rowsHtml = list.length
          ? list.map(renderFusionRowHtml).join("")
          : `<div class="shard-fusion-row"><div class="shard-fuse-top"><span class="shard-fuse-tag direct">Direct</span></div><span class="shard-fuse-note">Obtained via ${escapeHtml(s.obtain || "Hunting / Fusion")}; can also be output via standard ID Fusion.</span></div>`;

        const actions = [];
        if (mode === 1 && remaining > 0) {
          actions.push(`<button type="button" class="shard-fusion-action-btn more" data-fusion-more="${escapeHtml(mk)}">See more... (+${remaining})</button>`);
        } else if (mode === 2) {
          actions.push(`<span class="shard-fusion-showing-lbl">Showing all ${list.length} fusions</span>`);
          if (list.length > 3) {
            actions.push(`<button type="button" class="shard-fusion-action-btn" data-fusion-less="${escapeHtml(mk)}">Show first 3</button>`);
          }
        }
        if (pricedCount >= 2) {
          actions.push(`<span class="shard-fusion-sort-lbl" title="Sorted by live Bazaar shard prices (Best to Worst)">Best → Worst</span>`);
        } else if (searchUiState.bzLoading && pricedCount === 0) {
          actions.push(`<span class="shard-fusion-sort-lbl">Loading BZ...</span>`);
        }
        actions.push(`<button type="button" class="shard-fusion-action-btn collapse" data-fusion-collapse="${escapeHtml(mk)}">▲ Collapse</button>`);

        bodyHtml = `
          <div class="shard-fusion-list${mode === 2 && list.length > 4 ? " is-all" : ""}">
            ${rowsHtml}
          </div>
          <div class="shard-fusion-actions">
            ${actions.join("")}
          </div>`;
      } else {
        bodyHtml = `
          <div class="shard-fusion-list">
            <div class="shard-fusion-row"><div class="shard-fuse-top"><span class="shard-fuse-tag direct">Direct</span></div><span class="shard-fuse-note">Obtained via ${escapeHtml(s.obtain || "Hunting / Fusion")}; can also be output via standard ID Fusion.</span></div>
          </div>
          <div class="shard-fusion-actions">
            <button type="button" class="shard-fusion-action-btn collapse" data-fusion-collapse="${escapeHtml(mk)}">▲ Collapse</button>
          </div>`;
      }
    }

    return `
      <div class="shard-fusion-head">
        <button type="button" class="shard-fusion-toggle${mode > 0 ? " is-open" : ""}" data-fusion-toggle="${escapeHtml(mk)}" aria-expanded="${mode > 0 ? "true" : "false"}" title="${toggleTitle}">
          <span class="shard-fusion-chev">${chevron}</span>
          <span>⚗️ Fusion Recipes${countBadge}</span>
        </button>
        <span class="shard-obtain-src">${escapeHtml(s.obtain || "Hunting / Fusion")}</span>
      </div>
      ${bodyHtml}`;
  }

  function updateShardFusionBoxDom(mk, nextMode) {
    if (!mk) return;
    if (nextMode <= 0) delete searchUiState.fusionExpand[mk];
    else searchUiState.fusionExpand[mk] = nextMode;

    const shard = SHARD_CATALOG.find((x) => (x.mapKey || getEntryMapKey(x)) === mk) || lookupShard(mk);
    const resultsEl = document.getElementById("shardSearchResults");
    if (!shard || !resultsEl) return;
    const boxes = resultsEl.querySelectorAll("[data-fusion-box]");
    for (const box of boxes) {
      if (box.getAttribute("data-fusion-box") === mk) {
        box.innerHTML = renderShardFusionBoxInner(shard, mk);
        break;
      }
    }

    if (nextMode > 0 && searchUiState.bzLoadedCount === 0 && !searchUiState.bzLoading) {
      refreshBazaarShardPrices(false).then((bzChanged) => {
        const curMode = Number(searchUiState.fusionExpand[mk] || 0);
        if (curMode > 0 && (bzChanged || searchUiState.bzLoadedCount > 0)) {
          updateShardFusionBoxDom(mk, curMode);
        }
      });
    }
  }

  function renderShardSearchPanel() {
    const body = document.getElementById("shardSearchBody");
    const hideBtn = document.getElementById("toggleShardSearchBtn");
    const resultsEl = document.getElementById("shardSearchResults");
    const countPill = document.getElementById("shardSearchCountPill");
    const chipsWrap = document.getElementById("shardAttrChips");
    const attrSel = document.getElementById("shardAttrFilterSelect");

    if (!resultsEl) return;

    const inDropMenu = Boolean(body && body.closest && body.closest("#p3SectionHost"));
    if (body && !inDropMenu) {
      body.classList.toggle("collapsed", Boolean(searchUiState.collapsed));
    }
    if (hideBtn && body) {
      hideBtn.textContent = body.classList.contains("collapsed") ? "Show" : "Hide";
    }

    if (chipsWrap) {
      chipsWrap.querySelectorAll("[data-shard-attr]").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-shard-attr") === searchUiState.attrFilter);
      });
    }
    if (attrSel && attrSel.value !== searchUiState.attrFilter) {
      attrSel.value = searchUiState.attrFilter;
    }
    const sortSel = document.getElementById("shardSortSelect");
    if (sortSel) {
      if (sortSel.value !== searchUiState.sortBy) sortSel.value = searchUiState.sortBy;
      sortSel.classList.toggle("is-price-sorted", searchUiState.sortBy === "price_asc" || searchUiState.sortBy === "price_desc");
    }

    const q = searchUiState.query.trim().toLowerCase();
    const af = searchUiState.attrFilter;
    const rf = searchUiState.rarityFilter;
    const sf = searchUiState.sourceFilter;
    const sortBy = searchUiState.sortBy || "default";
    const isPriceSort = sortBy === "price_asc" || sortBy === "price_desc";
    const ownedMap = getActiveProfileShardMap();
    const searchable = getSearchableCatalog();
    const canonicalTotal = getCanonicalTotalShards();

    const matches = searchable.filter((s) => {
      if (rf !== "ALL" && s.rarity !== rf) return false;
      if (af !== "ALL" && !(s.stats || []).includes(af)) return false;
      if (sf === "bazaar" && getShardBazaarPrice(s) <= 0) return false;
      const fCount = getShardFusionCount(s);
      if (sf === "special") {
        const hasSpecial = Boolean(s._rawRecipes && fCount > 0) || (s.fusions || []).some((f) => f.type === "Special" || f.type === "Chameleon");
        if (!hasSpecial) return false;
      }
      if (sf === "fusion" && fCount <= 0) return false;
      const mk = s.mapKey || getEntryMapKey(s);
      const oRec = ownedMap ? (ownedMap[mk] || (isOfficialSlotId(s.id) ? ownedMap[s.id.toUpperCase()] : null)) : null;
      if (sf === "missing" && ownedMap && (oRec?.total || 0) > 0) return false;
      if (sf === "owned" && (!ownedMap || (oRec?.total || 0) <= 0)) return false;
      if (q) {
        const loadedFusions = (s.fusions && s.fusions.length) ? s.fusions : (s._fusionsPreview || []);
        const hay = [
          s.id, s.name, s.attrName, s.buffPerLvl, s.maxBuff, s.category,
          (s.families || []).join(" "), s.obtain, (s._aliases || []).join(" "),
          loadedFusions.map((f) => (f.inputs || []).join(" ") + " " + (f.note || "")).join(" ")
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    let pricedMatchCount = 0;
    if (isPriceSort) {
      const priceCache = new Map();
      for (const s of matches) {
        const p = getShardBazaarPrice(s);
        priceCache.set(s, p);
        if (p > 0) pricedMatchCount++;
      }
      matches.sort((a, b) => {
        const pa = priceCache.get(a) || 0;
        const pb = priceCache.get(b) || 0;
        const aHas = pa > 0;
        const bHas = pb > 0;
        if (aHas !== bHas) return aHas ? -1 : 1; // Always keep Bazaar-priced shards ahead of unpriced shards
        if (aHas && bHas && pa !== pb) {
          return sortBy === "price_asc" ? (pa - pb) : (pb - pa);
        }
        return String(a.name || "").localeCompare(String(b.name || ""));
      });
    }

    if (countPill) {
      const priceSuffix = isPriceSort
        ? (searchUiState.bzLoading && pricedMatchCount === 0
            ? " · Loading BZ..."
            : ` · ${pricedMatchCount} Priced (${sortBy === "price_asc" ? "↑" : "↓"})`)
        : "";
      countPill.textContent = `${matches.length} / ${canonicalTotal} Shards${priceSuffix}`;
      countPill.title = `${_liveSyncSource} · Live Bazaar Shard Quotes: ${searchUiState.bzLoadedCount || 0}`;
    }

    if (!matches.length) {
      resultsEl.innerHTML = `<div class="shard-empty-msg">No Attribute Shards match your filter. Try clearing the search box, clicking <strong>↻ Sync</strong>, or switching the Attribute filter to <strong>All Attributes</strong>.</div>`;
      return;
    }

    const limit = (q || searchUiState.showAll) ? matches.length : 80;
    const shown = matches.slice(0, limit);

    resultsEl.innerHTML = shown.map((s) => {
      const rm = RARITY_META[s.rarity] || RARITY_META.COMMON;
      const mk = s.mapKey || getEntryMapKey(s);
      const ownInfo = ownedMap ? (ownedMap[mk] || (isOfficialSlotId(s.id) ? ownedMap[s.id.toUpperCase()] : null) || { syphoned: 0, box: 0, inv: 0, total: 0, effective: 0, maxed: false }) : null;
      const bzQuote = getShardBazaarQuote(s);
      const bzPrice = bzQuote ? Number(bzQuote.price || 0) : 0;

      let ownBadgeHtml = "";
      let cardStateCls = "";
      if (ownInfo) {
        const invQty = Number(ownInfo.inv || 0);
        const extraParts = [];
        if (ownInfo.box > 0) extraParts.push(`+${ownInfo.box} box`);
        if (invQty > 0) extraParts.push(`+${invQty} inv`);
        const extraNote = extraParts.length ? ` (${extraParts.join(", ")})` : "";
        const tipFull = `Syphoned: ${ownInfo.syphoned}/${s.maxTotal} | Hunting Box: ${ownInfo.box} | Inventory/Bags: ${invQty}`;
        if (ownInfo.maxed) {
          cardStateCls = "is-maxed";
          ownBadgeHtml = `<span class="shard-own-pill maxed" title="${escapeHtml(tipFull)}">★ MAX ${ownInfo.syphoned}/${s.maxTotal}${extraNote}</span>`;
        } else if (ownInfo.syphoned > 0) {
          cardStateCls = "is-owned";
          const lvl = getShardLevel(ownInfo.syphoned, s.rarity);
          ownBadgeHtml = `<span class="shard-own-pill owned" title="${escapeHtml(tipFull)}">Lvl ${ROMAN[lvl] || lvl} · ${ownInfo.syphoned}/${s.maxTotal}${extraNote}</span>`;
        } else if (ownInfo.box > 0 || invQty > 0) {
          cardStateCls = "is-owned";
          const heldLabel = ownInfo.box > 0 && invQty > 0
            ? `Box ×${ownInfo.box} + Inv ×${invQty}`
            : (ownInfo.box > 0 ? `Box ×${ownInfo.box}` : `Inv ×${invQty}`);
          ownBadgeHtml = `<span class="shard-own-pill owned" title="${escapeHtml(tipFull)}">${heldLabel} · 0/${s.maxTotal}</span>`;
        } else {
          cardStateCls = "is-missing";
          ownBadgeHtml = `<span class="shard-own-pill missing">Not Owned · 0/${s.maxTotal}</span>`;
        }
      }

      const famHtml = (s.families || []).map((f) => `<span class="shard-fam-chip">${escapeHtml(f)}</span>`).join("");
      const bzTip = bzQuote && bzPrice > 0
        ? `Live Bazaar (${bzQuote.bzId}) · Insta-Buy: ${bzQuote.buy > 0 ? Math.round(bzQuote.buy).toLocaleString() + " coins" : "N/A"} | Insta-Sell: ${bzQuote.sell > 0 ? Math.round(bzQuote.sell).toLocaleString() + " coins" : "N/A"}`
        : "Not currently listed or no active Bazaar orders";
      const bzHtml = bzPrice > 0
        ? `<span class="shard-bz-pill" title="${escapeHtml(bzTip)}">BZ ${formatCompact(bzPrice)}</span>`
        : (isPriceSort ? `<span class="shard-bz-pill unpriced" title="${escapeHtml(bzTip)}">No BZ</span>` : "");

      const sNameLen = String(s.name || "").length;
      const sNameFs = sNameLen <= 14 ? "0.78rem" : (sNameLen <= 19 ? "0.71rem" : "0.65rem");

      return `
        <article class="shard-search-card ${cardStateCls}" data-shard-mk="${escapeHtml(mk)}" style="--sh-color:${rm.color}; --sh-bg:${rm.bg}; --sh-border:${rm.border};">
          <div class="shard-card-top">
            <div class="shard-card-title-row">
              <strong class="shard-name" style="font-size:${sNameFs};">${escapeHtml(s.name)}</strong>
              <span class="shard-rarity-pill">${escapeHtml(rm.label)}</span>
              ${famHtml}
              <span class="shard-cat-chip">${escapeHtml(s.category || "Hunting")}</span>
            </div>
            <div class="shard-card-meta-right">
              ${bzHtml}
              ${ownBadgeHtml}
            </div>
          </div>

          <div class="shard-buff-box">
            <div class="shard-attr-head">
              <span class="shard-attr-name">✦ ${escapeHtml(s.attrName || s.name)}</span>
              <span class="shard-max-req" title="Total shards needed to reach Level X • Input cost when used in Fusion">${s.maxTotal} to Max · ${s.fuseCost || 5}×/Fuse</span>
            </div>
            <div class="shard-buff-desc">${escapeHtml(s.buffPerLvl || `${s.name} Attribute Shard`)}</div>
            <div class="shard-buff-max">Lv X Max: <strong>${escapeHtml(s.maxBuff || `${s.maxTotal} shards to Max`)}</strong></div>
          </div>

          <div class="shard-fusion-box" data-fusion-box="${escapeHtml(mk)}">
            ${renderShardFusionBoxInner(s, mk)}
          </div>
        </article>`;
    }).join("") + (matches.length > shown.length
      ? `<div class="shard-more-hint">Showing ${shown.length} of ${matches.length} matching shards. <button type="button" class="btn-aqua btn-xs shard-show-all-btn" id="shardShowAllBtn">Show All ${matches.length} Shards</button></div>`
      : (searchUiState.showAll && matches.length > 80 && !q
        ? `<div class="shard-more-hint">Showing all ${matches.length} shards. <button type="button" class="btn-xs shard-show-all-btn" id="shardCollapseListBtn">Collapse to 80</button></div>`
        : ""));
  }

  function jumpToShardInMisc(shardName) {
    searchUiState.query = String(shardName || "");
    searchUiState.attrFilter = "ALL";
    searchUiState.rarityFilter = "ALL";
    searchUiState.sourceFilter = "ALL";
    const inp = document.getElementById("shardSearchInput");
    if (inp) inp.value = searchUiState.query;
    const rfEl = document.getElementById("shardRarityFilterSelect");
    const sfEl = document.getElementById("shardSourceFilterSelect");
    if (rfEl) rfEl.value = "ALL";
    if (sfEl) sfEl.value = "ALL";
    renderShardSearchPanel();

    if (document.body.classList.contains("dropmenu-active") && window.__sbDropMenu && typeof window.__sbDropMenu.openSection === "function") {
      window.__sbDropMenu.openSection("misc");
      setTimeout(() => {
        document.getElementById("shardSearchPanel")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    } else {
      const panel = document.getElementById("shardSearchPanel");
      if (panel) {
        searchUiState.collapsed = false;
        renderShardSearchPanel();
        panel.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  function initShardSearchUi() {
    const attrSel = document.getElementById("shardAttrFilterSelect");
    const chipsWrap = document.getElementById("shardAttrChips");
    const searchInp = document.getElementById("shardSearchInput");
    const raritySel = document.getElementById("shardRarityFilterSelect");
    const sourceSel = document.getElementById("shardSourceFilterSelect");
    const sortSel = document.getElementById("shardSortSelect");
    const toggleBtn = document.getElementById("toggleShardSearchBtn");
    const syncBtn = document.getElementById("syncShardsDataBtn");
    const apiChkBtn = document.getElementById("checkShardsApiBtn");

    if (attrSel) {
      attrSel.innerHTML = ATTRIBUTE_FILTERS.map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.label)}</option>`).join("");
      attrSel.addEventListener("change", () => {
        searchUiState.attrFilter = attrSel.value;
        renderShardSearchPanel();
      });
    }

    if (chipsWrap) {
      const quickChips = [
        { id: "ALL", label: "All" },
        { id: "magic_find", label: "✯ Magic Find" },
        { id: "hunting", label: "🏹 Hunter Ft" },
        { id: "strength", label: "⚔ Strength" },
        { id: "foraging", label: "🌳 Foraging" },
        { id: "mining", label: "⛏ Mining" },
        { id: "farming", label: "🌾 Farming" },
        { id: "fishing", label: "🎣 Fishing" },
        { id: "wisdom", label: "📘 Wisdom" },
        { id: "defense", label: "🛡 Defense" }
      ];
      chipsWrap.innerHTML = quickChips.map((c) =>
        `<button type="button" class="shard-attr-chip ${c.id === "ALL" ? "active" : ""}" data-shard-attr="${escapeHtml(c.id)}">${escapeHtml(c.label)}</button>`
      ).join("");
      chipsWrap.querySelectorAll("[data-shard-attr]").forEach((btn) => {
        btn.addEventListener("click", () => {
          searchUiState.attrFilter = btn.getAttribute("data-shard-attr") || "ALL";
          renderShardSearchPanel();
        });
      });
    }

    if (searchInp) {
      let _searchDebounce = null;
      searchInp.addEventListener("input", () => {
        searchUiState.query = searchInp.value;
        if (_searchDebounce) clearTimeout(_searchDebounce);
        _searchDebounce = setTimeout(() => {
          _searchDebounce = null;
          renderShardSearchPanel();
        }, 110);
      });
    }
    if (raritySel) {
      raritySel.addEventListener("change", () => {
        searchUiState.rarityFilter = raritySel.value;
        renderShardSearchPanel();
      });
    }
    if (sourceSel) {
      sourceSel.addEventListener("change", () => {
        searchUiState.sourceFilter = sourceSel.value;
        renderShardSearchPanel();
        if (sourceSel.value === "bazaar" && searchUiState.bzLoadedCount === 0) {
          refreshBazaarShardPrices(true).then(() => renderShardSearchPanel());
        }
      });
    }
    if (sortSel) {
      sortSel.addEventListener("change", () => {
        searchUiState.sortBy = sortSel.value || "default";
        renderShardSearchPanel();
        if ((searchUiState.sortBy === "price_asc" || searchUiState.sortBy === "price_desc") && searchUiState.bzLoadedCount === 0) {
          refreshBazaarShardPrices(true).then(() => {
            renderShardSearchPanel();
            if (typeof B.renderStats === "function") B.renderStats();
          });
        }
      });
    }
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        const body = document.getElementById("shardSearchBody");
        const inDropMenu = Boolean(body && body.closest && body.closest("#p3SectionHost"));
        if (inDropMenu && body) {
          const next = !body.classList.contains("collapsed");
          body.classList.toggle("collapsed", next);
          toggleBtn.textContent = next ? "Show" : "Hide";
          return;
        }
        searchUiState.collapsed = !searchUiState.collapsed;
        renderShardSearchPanel();
      });
    }
    if (syncBtn) {
      syncBtn.addEventListener("click", async () => {
        syncBtn.disabled = true;
        syncBtn.textContent = "↻ ...";
        await Promise.all([
          syncLiveShardCatalog(true),
          refreshBazaarShardPrices(true)
        ]);
        syncBtn.disabled = false;
        syncBtn.textContent = "↻ Sync";
        renderShardSearchPanel();
        if (typeof B.renderStats === "function") B.renderStats();
        if (typeof SB.showToast === "function") SB.showToast(`Attribute Shards synced (${_liveSyncSource})`);
      });
    }
    if (apiChkBtn) {
      apiChkBtn.addEventListener("click", () => runApiHealthCheck());
    }

    const resultsEl = document.getElementById("shardSearchResults");
    if (resultsEl && !resultsEl.__sbFusionDelegated) {
      resultsEl.__sbFusionDelegated = true;
      resultsEl.addEventListener("click", (ev) => {
        const targetEl = ev.target && ev.target.closest ? ev.target : null;
        if (!targetEl) return;

        const toggleBtn = targetEl.closest("[data-fusion-toggle]");
        if (toggleBtn) {
          const mk = toggleBtn.getAttribute("data-fusion-toggle");
          const cur = Number(searchUiState.fusionExpand[mk] || 0);
          updateShardFusionBoxDom(mk, cur > 0 ? 0 : 1);
          return;
        }

        const moreBtn = targetEl.closest("[data-fusion-more]");
        if (moreBtn) {
          const mk = moreBtn.getAttribute("data-fusion-more");
          updateShardFusionBoxDom(mk, 2);
          return;
        }

        const lessBtn = targetEl.closest("[data-fusion-less]");
        if (lessBtn) {
          const mk = lessBtn.getAttribute("data-fusion-less");
          updateShardFusionBoxDom(mk, 1);
          return;
        }

        const colBtn = targetEl.closest("[data-fusion-collapse]");
        if (colBtn) {
          const mk = colBtn.getAttribute("data-fusion-collapse");
          updateShardFusionBoxDom(mk, 0);
          return;
        }

        const jumpBtn = targetEl.closest("[data-shard-jump]");
        if (jumpBtn) {
          const target = jumpBtn.getAttribute("data-shard-jump");
          if (!target) return;
          const inp = document.getElementById("shardSearchInput");
          searchUiState.query = target;
          searchUiState.attrFilter = "ALL";
          searchUiState.rarityFilter = "ALL";
          searchUiState.sourceFilter = "ALL";
          if (inp) inp.value = target;
          const rfEl = document.getElementById("shardRarityFilterSelect");
          const sfEl = document.getElementById("shardSourceFilterSelect");
          if (rfEl) rfEl.value = "ALL";
          if (sfEl) sfEl.value = "ALL";
          renderShardSearchPanel();
          return;
        }

        if (targetEl.closest("#shardShowAllBtn")) {
          searchUiState.showAll = true;
          renderShardSearchPanel();
          return;
        }

        if (targetEl.closest("#shardCollapseListBtn")) {
          searchUiState.showAll = false;
          renderShardSearchPanel();
        }
      });
    }

    renderShardSearchPanel();
    Promise.all([
      syncLiveShardCatalog(false),
      refreshBazaarShardPrices(false)
    ]).then(() => renderShardSearchPanel());
  }

  SB.shards = {
    OFFICIAL_TOTAL_SHARDS,
    RARITY_META,
    RARITY_ORDER,
    ROMAN,
    ATTRIBUTE_FILTERS,
    getCatalog: () => SHARD_CATALOG,
    getCanonicalTotalShards,
    getSyncSource: () => _liveSyncSource,
    getByKey: (k) => lookupShard(k),
    getEntryMapKey,
    isOfficialSlotId,
    formatCleanShardName,
    getShardLevel,
    getMaxForRarity,
    getFusionInputCost,
    normalizeShardKey,
    extractProfileShards,
    reconcileProfileShards,
    reconcileAllLoadedProfiles,
    generateDemoProfileShards,
    syncLiveShardCatalog,
    ensureShardCatalogReady,
    ingestSharedBazaarLite,
    getShardBazaarQuote,
    getShardBazaarPrice,
    estimateFusionCost,
    getRankedShardFusions,
    refreshBazaarShardPrices,
    runApiHealthCheck,
    renderShardSearchPanel,
    jumpToShardInMisc
  };

  let _lastRenderedMiscKey = "";
  B.refreshShardSearchOwned = () => {
    const p = getActiveProfile();
    const curKey = `${p?.profileId || "none"}:${p?.attributeShards?._catalogSig || ""}:${p?.attributeShards?.totalShardsCount || 0}:${SHARD_CATALOG.length}`;
    if (_lastRenderedMiscKey !== curKey) {
      _lastRenderedMiscKey = curKey;
      renderShardSearchPanel();
    }
    refreshBazaarShardPrices(false).then((bzChanged) => {
      if (bzChanged) renderShardSearchPanel();
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initShardSearchUi);
  } else {
    initShardSearchUi();
  }
})();
