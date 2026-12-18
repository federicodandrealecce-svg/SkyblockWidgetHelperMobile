// SkyBlock Mobile Standalone APK Adapter (v4.10) — loads BEFORE js/core.js
(function () {
  "use strict";

  const LOCAL_STATE_KEY = "sb_apk_state_v410";
  const DEVICE_API_KEY = "sb_apk_hypixel_key";
  const USER_AGENT = "SkyBlock-Mobile-APK/4.10";

  document.documentElement.classList.add("sb-mobile-webapk", "sb-mobile-apk");

  const PRICE_URLS = [
    "https://raw.githubusercontent.com/SkyHelperBot/Prices/main/prices.json",
    "https://api.eliteskyblock.com/resources/auctions/neu",
    "https://moulberry.codes/lowestbin.json"
  ];

  const SHARD_CATALOG_URLS = [
    "https://raw.githubusercontent.com/Campionnn/SkyShards-Parser/master/shard-data.json",
    "https://raw.githubusercontent.com/Campionnn/SkyShards-Parser/master/dist/fusion-data.json",
    "https://github.com/Campionnn/SkyShards-Parser/releases/latest/download/fusion-data.json",
    "https://raw.githubusercontent.com/Campionnn/SkyShards-Parser/main/shard-data.json",
    "https://raw.githubusercontent.com/lyn1dev/lyns-flipper/main/fusion-data.json",
    "https://raw.githubusercontent.com/abishekraom/FlipShards/main/public/fusion-data.json"
  ];

  const SHARD_FUSION_URLS = [
    "https://raw.githubusercontent.com/Campionnn/SkyShards-Parser/master/dist/fusion-data.json",
    "https://github.com/Campionnn/SkyShards-Parser/releases/latest/download/fusion-data.json",
    "https://raw.githubusercontent.com/Campionnn/SkyShards-Parser/master/dist/fusion-properties.json",
    "https://raw.githubusercontent.com/Campionnn/SkyShards-Parser/master/fusion-properties.json",
    "https://raw.githubusercontent.com/Campionnn/SkyShards-Parser/main/fusion-properties.json",
    "https://raw.githubusercontent.com/lyn1dev/lyns-flipper/main/fusion-data.json",
    "https://raw.githubusercontent.com/abishekraom/FlipShards/main/public/fusion-data.json"
  ];

  const JACOBS_URLS = [
    "https://api.elitebot.dev/contests/at/now",
    "https://dawjaw.net/jacobs"
  ];

  const memCache = new Map();
  const uuidCache = new Map();
  const origFetch = window.fetch.bind(window);

  // Stateful in-memory /api/window mock with proper long-poll hold.
  // Prevents dailies.js pollHostWindowEvents(true) from looping every 15ms
  // and immediately reverting Drop Menu overlayMode / fullscreen back to false.
  const winState = {
    miniHud: false,
    clickThrough: false,
    hotkeys: false,
    fullscreen: false,
    overlayMode: false,
    seq: 0
  };
  let winWaiters = [];

  function snapshotWinState() {
    return {
      miniHud: winState.miniHud,
      clickThrough: winState.clickThrough,
      hotkeys: winState.hotkeys,
      fullscreen: winState.fullscreen,
      overlayMode: winState.overlayMode,
      seq: winState.seq,
      events: []
    };
  }

  function flushWinWaiters() {
    if (!winWaiters.length) return;
    const pending = winWaiters;
    winWaiters = [];
    const snap = snapshotWinState();
    pending.forEach((done) => {
      try { done(snap); } catch (_) {}
    });
  }

  function handleWindowApi(parsed, method, init) {
    if (method === "POST") {
      let body = {};
      try {
        if (init && typeof init.body === "string" && init.body.trim()) {
          body = JSON.parse(init.body);
        } else if (init && init.body && typeof init.body === "object") {
          body = init.body;
        }
      } catch (_) {}

      const action = String(body.action || "").toLowerCase();
      let changed = false;

      if (action === "overlaymode") {
        const nextOverlay = Boolean(body.enabled);
        if (winState.overlayMode !== nextOverlay) {
          winState.overlayMode = nextOverlay;
          changed = true;
        }
        if (typeof body.open === "boolean") {
          if (winState.fullscreen !== body.open) {
            winState.fullscreen = body.open;
            changed = true;
          }
        } else if (!nextOverlay && winState.fullscreen) {
          winState.fullscreen = false;
          changed = true;
        }
      } else if (action === "fullscreen") {
        const nextFs = Boolean(body.enabled);
        if (winState.fullscreen !== nextFs) {
          winState.fullscreen = nextFs;
          changed = true;
        }
      } else if (action === "minihud") {
        const nextMini = Boolean(body.enabled);
        if (winState.miniHud !== nextMini) {
          winState.miniHud = nextMini;
          changed = true;
        }
      } else if (action === "clickthrough") {
        const nextCt = Boolean(body.enabled);
        if (winState.clickThrough !== nextCt) {
          winState.clickThrough = nextCt;
          changed = true;
        }
      }

      if (changed) {
        winState.seq += 1;
        flushWinWaiters();
      }
      return Promise.resolve(jsonResp(Object.assign({ ok: true }, snapshotWinState())));
    }

    const wait = parsed.searchParams.get("wait") === "1";
    const sinceParam = parsed.searchParams.get("since");
    const since = sinceParam !== null ? parseInt(sinceParam, 10) : -1;

    if (wait && Number.isFinite(since) && since === winState.seq) {
      return new Promise((resolve) => {
        let settled = false;
        const done = (snap) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(jsonResp(snap));
        };
        const timer = setTimeout(() => {
          winWaiters = winWaiters.filter((fn) => fn !== done);
          done(snapshotWinState());
        }, 25000);
        winWaiters.push(done);
      });
    }

    return Promise.resolve(jsonResp(snapshotWinState()));
  }

  // Capture sendBeacon("/api/state", blob) on app background/close so state persists locally
  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    const origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      try {
        const sUrl = String(url || "");
        if (sUrl === "/api/state" || sUrl.endsWith("/api/state")) {
          if (typeof data === "string") {
            localStorage.setItem(LOCAL_STATE_KEY, data);
          } else if (data && typeof data.text === "function") {
            data.text().then((txt) => {
              if (txt && txt.length > 2) localStorage.setItem(LOCAL_STATE_KEY, txt);
            }).catch(() => {});
          }
          return true;
        }
      } catch (_) {}
      return origBeacon(url, data);
    };
  }

  function getApiKey() {
    return (localStorage.getItem(DEVICE_API_KEY) || "").trim();
  }

  function getNativeHttp() {
    return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp) || null;
  }

  function jsonResp(obj, status, extraHeaders) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: Object.assign({ "content-type": "application/json; charset=utf-8" }, extraHeaders || {})
    });
  }

  function textJsonResp(text, status, extraHeaders) {
    return new Response(typeof text === "string" ? text : JSON.stringify(text), {
      status: status || 200,
      headers: Object.assign({ "content-type": "application/json; charset=utf-8" }, extraHeaders || {})
    });
  }

  // Execute external GET through native CapacitorHttp (bypasses CORS on Android)
  async function nativeGetText(url, opts) {
    const options = opts || {};
    const apiKey = options.apiKey || null;
    const ttlSec = Number(options.ttlSec || 0);
    const forceRefresh = Boolean(options.forceRefresh);

    const cacheKey = (apiKey ? "k:" : "p:") + url;
    const now = Date.now();
    if (!forceRefresh && ttlSec > 0 && memCache.has(cacheKey)) {
      const entry = memCache.get(cacheKey);
      if (now - entry.ts < ttlSec * 1000) {
        return { ok: true, status: 200, text: entry.text };
      }
      memCache.delete(cacheKey);
    }

    const headers = { "Accept": "application/json", "User-Agent": USER_AGENT };
    if (apiKey) headers["API-Key"] = apiKey;

    const capHttp = getNativeHttp();
    let status = 502;
    let text = "";

    if (capHttp && typeof capHttp.request === "function") {
      const res = await capHttp.request({
        url: url,
        method: "GET",
        headers: headers,
        responseType: "text"
      });
      status = Number(res.status || 0);
      text = typeof res.data === "string" ? res.data : JSON.stringify(res.data ?? {});
    } else {
      const res = await origFetch(url, { headers: headers });
      status = res.status;
      text = await res.text();
    }

    const ok = status >= 200 && status < 300;
    if (ok && ttlSec > 0 && text.length > 2) {
      memCache.set(cacheKey, { ts: now, text: text });
    }
    return { ok: ok, status: status, text: text };
  }

  async function nativeGetBinary(url) {
    const capHttp = getNativeHttp();
    if (capHttp && typeof capHttp.request === "function") {
      const res = await capHttp.request({
        url: url,
        method: "GET",
        headers: { "User-Agent": USER_AGENT },
        responseType: "blob"
      });
      const status = Number(res.status || 0);
      if (status >= 200 && status < 300 && typeof res.data === "string" && res.data.length > 16) {
        const b64 = res.data.includes(",") ? res.data.split(",").pop() : res.data;
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return { ok: true, bytes: bytes };
      }
      return { ok: false, bytes: null };
    }
    const res = await origFetch(url);
    if (!res.ok) return { ok: false, bytes: null };
    return { ok: true, bytes: new Uint8Array(await res.arrayBuffer()) };
  }

  async function resolvePlayerUuid(username) {
    const cleanName = String(username || "").trim();
    if (!cleanName) return null;
    const key = cleanName.toLowerCase();
    const cached = uuidCache.get(key);
    if (cached && Date.now() - cached.ts < 3600000) return cached.val;

    const enc = encodeURIComponent(cleanName);

    // 1. PlayerDB
    try {
      const r = await nativeGetText(`https://playerdb.co/api/player/minecraft/${enc}`, { ttlSec: 3600 });
      if (r.ok) {
        const data = JSON.parse(r.text);
        const rawId = data?.data?.player?.raw_id || (data?.data?.player?.id || "").replace(/-/g, "");
        const name = data?.data?.player?.username || cleanName;
        if (/^[a-f0-9]{32}$/i.test(rawId)) {
          const val = { uuid: rawId.toLowerCase(), username: name };
          uuidCache.set(key, { ts: Date.now(), val: val });
          return val;
        }
      }
    } catch (_) {}

    // 2. Ashcon fallback
    try {
      const r = await nativeGetText(`https://api.ashcon.app/mojang/v2/user/${enc}`, { ttlSec: 3600 });
      if (r.ok) {
        const data = JSON.parse(r.text);
        const rawId = (data?.uuid || "").replace(/-/g, "");
        const name = data?.username || cleanName;
        if (/^[a-f0-9]{32}$/i.test(rawId)) {
          const val = { uuid: rawId.toLowerCase(), username: name };
          uuidCache.set(key, { ts: Date.now(), val: val });
          return val;
        }
      }
    } catch (_) {}

    return null;
  }

  async function fetchFallbackFeed(urls, ttlSec, forceRefresh) {
    let lastErr = "Upstream unavailable";
    for (const u of urls) {
      try {
        const r = await nativeGetText(u, { ttlSec: ttlSec, forceRefresh: forceRefresh });
        if (r.ok && r.text && r.text.length > 20) return textJsonResp(r.text, 200);
        lastErr = `HTTP ${r.status} from ${u}`;
      } catch (e) {
        lastErr = (e && e.message) || String(e);
      }
    }
    return { error: lastErr };
  }

  async function handleSkin(parsed) {
    let uuid = (parsed.searchParams.get("uuid") || "").replace(/-/g, "").trim().toLowerCase();
    const user = (parsed.searchParams.get("user") || "").trim();
    if (!uuid && user) {
      const resolved = await resolvePlayerUuid(user);
      if (resolved) uuid = resolved.uuid;
    }
    if (!/^[a-f0-9]{32}$/.test(uuid) || uuid === "00000000000000000000000000000000") {
      return jsonResp({ error: "No valid Minecraft UUID provided." }, 404);
    }

    let skinModel = "classic";
    let textureUrl = "";
    try {
      const sess = await nativeGetText(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`, { ttlSec: 3600 });
      if (sess.ok) {
        const data = JSON.parse(sess.text);
        const prop = (data.properties || []).find((p) => p.name === "textures");
        if (prop && prop.value) {
          const decoded = JSON.parse(atob(prop.value));
          const skinObj = decoded?.textures?.SKIN;
          if (skinObj?.url) textureUrl = skinObj.url.replace(/^http:/, "https:");
          if (skinObj?.metadata?.model === "slim") skinModel = "slim";
        }
      }
    } catch (_) {}

    const candidates = [
      textureUrl,
      `https://mc-heads.net/skin/${uuid}`,
      `https://crafatar.com/skins/${uuid}`
    ].filter(Boolean);

    for (const src of candidates) {
      try {
        const bin = await nativeGetBinary(src);
        if (bin.ok && bin.bytes && bin.bytes.length > 64) {
          return new Response(bin.bytes, {
            status: 200,
            headers: {
              "content-type": "image/png",
              "X-Skin-Model": skinModel,
              "X-Skin-Uuid": uuid
            }
          });
        }
      } catch (_) {}
    }
    return jsonResp({ error: "Skin texture unavailable." }, 404);
  }

  function updateLocalBadge() {
    const el = document.getElementById("diskSyncBadge");
    if (!el) return;
    el.textContent = "● On-Device Saved";
    el.style.color = "var(--sb-green)";
  }

  // Intercept all /api/* calls locally
  window.fetch = async function (input, init) {
    const reqUrl = typeof input === "string" ? input : (input && input.url) || "";
    const isApi = reqUrl.startsWith("/api/") || reqUrl.startsWith(location.origin + "/api/");
    if (!isApi) return origFetch(input, init);

    const parsed = new URL(reqUrl, location.origin);
    const p = parsed.pathname.toLowerCase();
    const method = ((init && init.method) || "GET").toUpperCase();
    const forceRefresh = parsed.searchParams.get("refresh") === "1";

    // Stateful window & mode sync (fixes Drop Menu instant-revert and 15ms poll loop)
    if (p === "/api/window") {
      return handleWindowApi(parsed, method, init);
    }
    if (p === "/api/logwatch") {
      return jsonResp({
        enabled: false, status: "off", activePath: "", customPath: "",
        detectedPath: "", matchCount: 0, lastMatch: "", lastMatchTime: "", mobile: true
      });
    }
    if (p === "/api/notify") {
      return jsonResp({ queued: true, mode: "capacitor-apk" });
    }

    // On-device API key management
    if (p === "/api/key-status") {
      return jsonResp({ hasKey: Boolean(getApiKey()), encrypted: false, source: "android-local" });
    }
    if (p === "/api/key" && method === "POST") {
      const rawKey = typeof (init && init.body) === "string" ? init.body.trim() : "";
      if (rawKey) localStorage.setItem(DEVICE_API_KEY, rawKey);
      else localStorage.removeItem(DEVICE_API_KEY);
      memCache.clear();
      return jsonResp({ saved: true, hasKey: Boolean(rawKey), encrypted: false });
    }

    // On-device widget state persistence
    if (p === "/api/state") {
      if (method === "POST") {
        const body = typeof (init && init.body) === "string" ? init.body : "{}";
        try { localStorage.setItem(LOCAL_STATE_KEY, body); } catch (_) {}
        updateLocalBadge();
        return jsonResp({ saved: true, backend: "android-local" });
      }
      const saved = localStorage.getItem(LOCAL_STATE_KEY) || "{}";
      updateLocalBadge();
      return textJsonResp(saved, 200);
    }

    // Health check
    if (p === "/api/health") {
      const nativeReady = Boolean(getNativeHttp());
      return jsonResp({
        ok: true,
        version: "4.10-apk",
        apiKeyConfigured: Boolean(getApiKey()),
        endpoints: {
          nativeHttp: {
            ok: nativeReady,
            ms: 1,
            bytes: 1,
            source: nativeReady ? "CapacitorHttp Android" : "Browser Fallback"
          }
        }
      });
    }

    try {
      // Keyless Hypixel resources
      if (p === "/api/skills") {
        const r = await nativeGetText("https://api.hypixel.net/v2/resources/skyblock/skills", { ttlSec: 3600, forceRefresh: forceRefresh });
        return textJsonResp(r.text, r.status);
      }
      if (p === "/api/bazaar") {
        const r = await nativeGetText("https://api.hypixel.net/v2/skyblock/bazaar", { ttlSec: 30, forceRefresh: forceRefresh });
        return textJsonResp(r.text, r.status);
      }
      if (p === "/api/items") {
        const r = await nativeGetText("https://api.hypixel.net/v2/resources/skyblock/items", { ttlSec: 3600, forceRefresh: forceRefresh });
        return textJsonResp(r.text, r.status);
      }
      if (p === "/api/election") {
        const r = await nativeGetText("https://api.hypixel.net/v2/resources/skyblock/election", { ttlSec: 300, forceRefresh: forceRefresh });
        return textJsonResp(r.text, r.status);
      }
      if (p === "/api/collections") {
        const r = await nativeGetText("https://api.hypixel.net/v2/resources/skyblock/collections", { ttlSec: 3600, forceRefresh: forceRefresh });
        return textJsonResp(r.text, r.status);
      }
      if (p === "/api/auctions") {
        const page = Math.max(0, parseInt(parsed.searchParams.get("page") || "0", 10) || 0);
        const r = await nativeGetText(`https://api.hypixel.net/v2/skyblock/auctions?page=${page}`, { ttlSec: 45, forceRefresh: forceRefresh });
        return textJsonResp(r.text, r.status);
      }
      if (p === "/api/resources") {
        const [sR, bR, iR] = await Promise.all([
          nativeGetText("https://api.hypixel.net/v2/resources/skyblock/skills", { ttlSec: 3600, forceRefresh: forceRefresh }),
          nativeGetText("https://api.hypixel.net/v2/skyblock/bazaar", { ttlSec: 30, forceRefresh: forceRefresh }),
          nativeGetText("https://api.hypixel.net/v2/resources/skyblock/items", { ttlSec: 3600, forceRefresh: forceRefresh })
        ]);
        return textJsonResp(`{"skills":${sR.text || "{}"},"bazaar":${bR.text || "{}"},"items":${iR.text || "{}"}}`, 200);
      }

      // Keyed Hypixel Profile Lookup
      if (p === "/api/hypixel") {
        const apiKey = getApiKey();
        if (!apiKey) {
          return jsonResp({ error: "No Hypixel API key saved yet. Tap 🔑 Key to paste your key from developer.hypixel.net." }, 401);
        }
        const user = (parsed.searchParams.get("user") || "").trim();
        if (!user) return jsonResp({ error: "Missing ?user= parameter." }, 400);

        const resolved = await resolvePlayerUuid(user);
        if (!resolved) return jsonResp({ error: `Minecraft player '${user}' was not found.` }, 404);

        const up = await nativeGetText(
          `https://api.hypixel.net/v2/skyblock/profiles?uuid=${resolved.uuid}`,
          { apiKey: apiKey, ttlSec: 300, forceRefresh: forceRefresh }
        );
        if (!up.ok) {
          const msg = up.status === 403
            ? "Invalid or expired Hypixel API key. Generate a fresh key at developer.hypixel.net."
            : up.status === 429
              ? "Hypixel API rate limit hit. Wait a moment and retry."
              : `Hypixel API error (${up.status}).`;
          return jsonResp({ error: msg }, up.status || 502);
        }
        return textJsonResp(
          `{"username":${JSON.stringify(resolved.username)},"uuid":${JSON.stringify(resolved.uuid)},"hypixel":${up.text}}`,
          200
        );
      }

      // Keyed Garden & Museum
      if (p === "/api/garden" || p === "/api/museum") {
        const apiKey = getApiKey();
        if (!apiKey) return jsonResp({ error: "No Hypixel API key saved." }, 401);
        const profId = (parsed.searchParams.get("profile") || "").trim();
        if (!/^[a-fA-F0-9-]{32,36}$/.test(profId)) {
          return jsonResp({ error: "Missing or invalid ?profile= parameter." }, 400);
        }
        const endpoint = p === "/api/garden" ? "garden" : "museum";
        const up = await nativeGetText(
          `https://api.hypixel.net/v2/skyblock/${endpoint}?profile=${profId}`,
          { apiKey: apiKey, ttlSec: 300, forceRefresh: forceRefresh }
        );
        if (!up.ok) {
          const msg = up.status === 404
            ? `${endpoint === "garden" ? "Garden not unlocked" : "Museum API disabled or empty"} on this profile.`
            : `Hypixel ${endpoint} error (${up.status}).`;
          return jsonResp({ error: msg }, up.status || 502);
        }
        return textJsonResp(up.text, 200);
      }

      // Skin PNG proxy
      if (p === "/api/skin") {
        return handleSkin(parsed);
      }

      // Community feeds
      if (p === "/api/prices") {
        const res = await fetchFallbackFeed(PRICE_URLS, 300, forceRefresh);
        return res instanceof Response ? res : jsonResp({ error: res.error }, 502);
      }
      if (p === "/api/shards") {
        const reqFile = (parsed.searchParams.get("file") || "").toLowerCase();
        const urls = (reqFile === "fusion" || reqFile === "recipes") ? SHARD_FUSION_URLS : SHARD_CATALOG_URLS;
        const res = await fetchFallbackFeed(urls, 1800, forceRefresh);
        return res instanceof Response ? res : jsonResp({ fallback: true, note: res.error });
      }
      if (p === "/api/jacobs") {
        const res = await fetchFallbackFeed(JACOBS_URLS, 900, forceRefresh);
        return res instanceof Response ? res : jsonResp({ error: res.error }, 502);
      }

      return jsonResp({ error: "Unknown API route." }, 404);
    } catch (err) {
      return jsonResp({ error: (err && err.message) || "Network request failed." }, 502);
    }
  };

  // Mobile UX & Android Hardware Back Button wiring
  document.addEventListener("DOMContentLoaded", () => {
    updateLocalBadge();

    document.querySelectorAll(".sb-mob-nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-mob-tab");
        if (target === "dropmenu") {
          const dm = window.__sbDropMenu;
          if (dm && typeof dm.isOpen === "function") {
            if (dm.isOpen()) dm.exitToClassicMode();
            else dm.enterOverlayMode();
          } else {
            const dmBtn = document.getElementById("toggleDropMenuBtn");
            if (dmBtn) dmBtn.click();
          }
          return;
        }
        const desktopBtn = document.querySelector(`.main-tab-btn[data-main-tab="${target}"]`);
        if (desktopBtn) desktopBtn.click();
        document.querySelectorAll(".sb-mob-nav-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        try {
          window.scrollTo(0, 0);
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
        } catch (_) {}
      });
    });

    document.querySelectorAll(".main-tab-btn").forEach((deskBtn) => {
      deskBtn.addEventListener("click", () => {
        const tab = deskBtn.getAttribute("data-main-tab");
        document.querySelectorAll(".sb-mob-nav-btn").forEach((b) => {
          b.classList.toggle("active", b.getAttribute("data-mob-tab") === tab);
        });
      });
    });

    document.addEventListener("click", (ev) => {
      const stTip = document.getElementById("stFloatingTooltip");
      if (stTip && stTip.style.display !== "none" && !ev.target.closest(".st-node, #stFloatingTooltip")) {
        stTip.style.display = "none";
      }
      const loreTip = document.getElementById("mcLoreTooltip");
      if (loreTip && loreTip.classList.contains("visible") && !ev.target.closest("[data-lore-idx], .ah-item-row, .ah-card, #mcLoreTooltip")) {
        loreTip.classList.remove("visible");
        loreTip.setAttribute("aria-hidden", "true");
      }
    }, true);

    const charStage = document.getElementById("p3CharStage");
    if (charStage) {
      let startX = 0;
      charStage.addEventListener("touchstart", (e) => {
        if (e.touches && e.touches.length === 1) startX = e.touches[0].clientX;
      }, { passive: true });
      charStage.addEventListener("touchend", (e) => {
        if (!e.changedTouches || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - startX;
        if (Math.abs(dx) > 48) {
          const btnId = dx > 0 ? "p3PrevProfileBtn" : "p3NextProfileBtn";
          const btn = document.getElementById(btnId);
          if (btn && !btn.classList.contains("hidden")) btn.click();
        }
      }, { passive: true });
    }

    // Native Android Back button navigation (closes tooltips -> modals -> Drop Menu -> returns to Dailies)
    const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (capApp && typeof capApp.addListener === "function") {
      capApp.addListener("backButton", () => {
        const stTip = document.getElementById("stFloatingTooltip");
        if (stTip && stTip.style.display !== "none") {
          stTip.style.display = "none";
          return;
        }
        const loreTip = document.getElementById("mcLoreTooltip");
        if (loreTip && loreTip.classList.contains("visible")) {
          loreTip.classList.remove("visible");
          loreTip.setAttribute("aria-hidden", "true");
          return;
        }
        const openModal = document.querySelector(".modal-backdrop.open, .modal-backdrop.show");
        if (openModal) {
          const closeBtn = openModal.querySelector(".icon-btn, [id^='cancel']");
          if (closeBtn) closeBtn.click();
          else openModal.classList.remove("open", "show");
          return;
        }
        const p3Overlay = document.getElementById("p3DropMenu");
        if (p3Overlay && p3Overlay.classList.contains("is-open")) {
          document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          return;
        }
        const activeNav = document.querySelector(".sb-mob-nav-btn.active");
        if (activeNav && activeNav.getAttribute("data-mob-tab") !== "dailies") {
          const dailiesBtn = document.querySelector('.sb-mob-nav-btn[data-mob-tab="dailies"]');
          if (dailiesBtn) dailiesBtn.click();
          return;
        }
        if (typeof capApp.minimizeApp === "function") {
          capApp.minimizeApp();
        } else if (typeof capApp.exitApp === "function") {
          capApp.exitApp();
        }
      });
    }
  });
})();
