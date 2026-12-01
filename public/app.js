import { buildDefaultBoards, uid } from "/vocabulary.js";
import { resolveApiBase, speakText } from "/runtime.js";
import { canCreateCustomTile, chooseBillingChannel, FREE_CUSTOM_TILE_LIMIT } from "/entitlements.js";

const API_BASE = resolveApiBase();
const AUTH_STORE = "saysymbol:auth";

let auth = (() => {
  try {
    return JSON.parse(localStorage.getItem(AUTH_STORE)) || { email: "", token: "" };
  } catch {
    return { email: "", token: "" };
  }
})();
let entitlement = { authenticated: false, isPro: false, source: null };

/* --------------------------------- state --------------------------------- */

const STORE = "saysymbol:v1";
const COLORS = ["yellow", "green", "blue", "red", "orange", "purple", "teal", "grey"];

const defaultSettings = {
  voice: "",
  rate: 1,
  pitch: 1,
  size: 130,
  speakTap: true,
  autoSpeak: false,
  hold: false,
  labels: true,
};

let state = load();
let path = ["home"]; // board navigation stack
let sentence = [];
let editing = false;
let autoTimer = null;

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE));
    if (raw?.boards?.home) return { boards: raw.boards, settings: { ...defaultSettings, ...raw.settings } };
  } catch {}
  return { boards: buildDefaultBoards(), settings: { ...defaultSettings } };
}
const save = () => localStorage.setItem(STORE, JSON.stringify(state));

const $ = (sel) => document.querySelector(sel);
const boardEl = $("#board");
const currentBoard = () => state.boards[path[path.length - 1]] || state.boards.home;

function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (el.hidden = true), 2600);
}

/* ----------------------------- symbol fetching ---------------------------- */

let provider = "iconify";
fetch(`${API_BASE}/api/config`)
  .then((r) => r.json())
  .then((c) => {
    provider = c.provider;
    const noun = provider === "noun-project";
    $("#search-label").textContent = `Symbol — search ${noun ? "The Noun Project" : "open symbol library"}`;
    $("#provider-credit").textContent = noun
      ? "Symbols from The Noun Project."
      : "Symbols from the open Iconify libraries. Set NOUN_PROJECT_KEY and NOUN_PROJECT_SECRET on the server to search The Noun Project instead.";
  })
  .catch(() => {});

// Resolve missing tile pictures in batches, then repaint.
async function resolveSymbols() {
  const missing = new Map();
  for (const board of Object.values(state.boards))
    for (const tile of board.tiles)
      if (!tile.symbol && tile.query && !missing.has(tile.query)) missing.set(tile.query, true);
  const words = [...missing.keys()];
  if (!words.length) return;
  for (let i = 0; i < words.length; i += 15) {
    const chunk = words.slice(i, i + 15);
    try {
      const res = await fetch(`${API_BASE}/api/resolve?words=${encodeURIComponent(chunk.join(","))}`);
      const { symbols } = await res.json();
      let changed = false;
      for (const board of Object.values(state.boards))
        for (const tile of board.tiles)
          if (!tile.symbol && symbols[tile.query]) {
            tile.symbol = symbols[tile.query];
            changed = true;
          }
      if (changed) {
        save();
        render();
      }
    } catch {}
  }
}

/* --------------------------------- speech --------------------------------- */

const synth = window.speechSynthesis;
let voices = [];

function loadVoices() {
  voices = (synth?.getVoices() || []).filter((v) => v.lang.startsWith("en") || true);
  const sel = $("#set-voice");
  sel.innerHTML = "";
  const auto = new Option("Device default", "");
  sel.add(auto);
  voices.forEach((v) => sel.add(new Option(`${v.name} (${v.lang})`, v.voiceURI)));
  sel.value = state.settings.voice || "";
}
if (synth) {
  loadVoices();
  synth.onvoiceschanged = loadVoices;
}

function speak(text) {
  if (!text) return;
  const v = voices.find((x) => x.voiceURI === state.settings.voice);
  if (!synth) {
    const btn = $("#speak");
    btn.classList.add("speaking");
    speakText(text, { rate: state.settings.rate, pitch: state.settings.pitch }).finally(() =>
      btn.classList.remove("speaking")
    );
    return;
  }
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (v) u.voice = v;
  u.rate = state.settings.rate;
  u.pitch = state.settings.pitch;
  const btn = $("#speak");
  u.onstart = () => btn.classList.add("speaking");
  u.onend = u.onerror = () => btn.classList.remove("speaking");
  synth.speak(u);
}

const sentenceText = () => sentence.map((w) => w.speak || w.label).join(" ");
const speakSentence = () => speak(sentenceText());

/* --------------------------------- render --------------------------------- */

function tileNode(tile) {
  const el = document.createElement("button");
  el.className = "tile" + (tile.folder ? " folder" : "");
  el.style.setProperty("--tile-color", `var(--c-${tile.color || "grey"})`);
  el.dataset.id = tile.id;
  el.setAttribute("aria-label", tile.label);
  if (tile.symbol?.src) {
    const img = document.createElement("img");
    img.src = tile.symbol.src;
    img.alt = "";
    img.loading = "lazy";
    el.append(img);
  } else {
    const ph = document.createElement("div");
    ph.className = "ph";
    ph.textContent = "…";
    el.append(ph);
  }
  const label = document.createElement("div");
  label.className = "label";
  label.textContent = tile.label;
  el.append(label);
  return el;
}

function render() {
  const board = currentBoard();
  $("#board-name").textContent = board.name;
  $("#back").hidden = path.length < 2;
  boardEl.innerHTML = "";
  board.tiles.forEach((tile) => {
    const el = tileNode(tile);
    if (editing) {
      el.draggable = true;
      el.addEventListener("click", () => openTileDialog(tile));
    } else {
      attachActivate(el, tile);
    }
    boardEl.append(el);
  });
  if (editing) {
    const add = document.createElement("button");
    add.className = "tile add";
    add.innerHTML = '<div class="plus">+</div><div class="label">Add tile</div>';
    add.addEventListener("click", () => openTileDialog(null));
    boardEl.append(add);
  }
  document.body.classList.toggle("editing", editing);
  document.body.classList.toggle("no-labels", !state.settings.labels);
  document.documentElement.style.setProperty("--tile-size", state.settings.size + "px");
  renderSentence();
}

function renderSentence() {
  const el = $("#sentence");
  el.innerHTML = "";
  if (!sentence.length) {
    el.innerHTML = '<span class="sentence-empty">Tap symbols to build a sentence…</span>';
    return;
  }
  sentence.forEach((tile, i) => {
    const w = document.createElement("button");
    w.className = "word";
    w.title = "Remove";
    if (tile.symbol?.src) {
      const img = document.createElement("img");
      img.src = tile.symbol.src;
      img.alt = "";
      w.append(img);
    }
    const s = document.createElement("span");
    s.textContent = tile.label;
    w.append(s);
    w.addEventListener("click", () => {
      sentence.splice(i, 1);
      renderSentence();
    });
    el.append(w);
  });
  el.scrollLeft = el.scrollWidth;
}

/* ------------------------------ tile activation --------------------------- */

function activate(tile) {
  if (tile.folder && state.boards[tile.folder]) {
    path.push(tile.folder);
    if (state.settings.speakTap) speak(tile.speak || tile.label);
    render();
    return;
  }
  sentence.push(tile);
  renderSentence();
  if (state.settings.speakTap) speak(tile.speak || tile.label);
  if (state.settings.autoSpeak) {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(speakSentence, 2000);
  }
}

// Tap, or hold-to-select for users who need protection from accidental touches.
function attachActivate(el, tile) {
  el.addEventListener("click", (e) => {
    if (state.settings.hold) return; // handled by pointer events below
    e.preventDefault();
    activate(tile);
  });
  if (!state.settings.hold) return;
  let timer = null;
  let raf = null;
  const start = () => {
    const t0 = performance.now();
    el.classList.add("holding");
    const step = () => {
      const pct = Math.min(100, ((performance.now() - t0) / 500) * 100);
      el.style.setProperty("--hold", pct + "%");
      if (pct < 100) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    timer = setTimeout(() => {
      cancel();
      activate(tile);
    }, 500);
  };
  const cancel = () => {
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    el.classList.remove("holding");
    el.style.removeProperty("--hold");
  };
  el.addEventListener("pointerdown", start);
  el.addEventListener("pointerup", cancel);
  el.addEventListener("pointerleave", cancel);
  el.addEventListener("pointercancel", cancel);
}

/* ------------------------- drag & drop reordering ------------------------- */

let dragId = null;
boardEl.addEventListener("dragstart", (e) => {
  const t = e.target.closest(".tile");
  if (!t || !editing) return;
  dragId = t.dataset.id;
  t.classList.add("dragging");
});
boardEl.addEventListener("dragend", (e) => {
  e.target.closest(".tile")?.classList.remove("dragging");
  boardEl.querySelectorAll(".drop-target").forEach((n) => n.classList.remove("drop-target"));
});
boardEl.addEventListener("dragover", (e) => {
  if (!dragId) return;
  e.preventDefault();
  const t = e.target.closest(".tile");
  boardEl.querySelectorAll(".drop-target").forEach((n) => n.classList.remove("drop-target"));
  if (t && t.dataset.id !== dragId) t.classList.add("drop-target");
});
boardEl.addEventListener("drop", (e) => {
  const t = e.target.closest(".tile");
  if (!dragId || !t || !t.dataset.id) return;
  e.preventDefault();
  const tiles = currentBoard().tiles;
  const from = tiles.findIndex((x) => x.id === dragId);
  const to = tiles.findIndex((x) => x.id === t.dataset.id);
  if (from < 0 || to < 0) return;
  tiles.splice(to, 0, tiles.splice(from, 1)[0]);
  dragId = null;
  save();
  render();
});

/* ------------------------------ tile dialog ------------------------------- */

const tileDialog = $("#tile-dialog");
let editingTile = null;
let pickedSymbol = null;
let pickedColor = "blue";

function renderColors() {
  const wrap = $("#color-picker");
  wrap.innerHTML = "";
  COLORS.forEach((c) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "swatch" + (c === pickedColor ? " selected" : "");
    b.style.background = `var(--c-${c})`;
    b.setAttribute("aria-label", c);
    b.addEventListener("click", () => {
      pickedColor = c;
      renderColors();
    });
    wrap.append(b);
  });
}

function openTileDialog(tile) {
  if (!tile) {
    const check = canCreateCustomTile(state.boards, entitlement.isPro);
    if (!check.allowed) {
      openUpgradeDialog(`You've used all ${FREE_CUSTOM_TILE_LIMIT} free custom tiles.`);
      return;
    }
  }
  editingTile = tile;
  pickedSymbol = tile?.symbol || null;
  pickedColor = tile?.color || "blue";
  $("#tile-dialog-title").textContent = tile ? "Edit tile" : "New tile";
  $("#tile-label").value = tile?.label || "";
  $("#tile-speak").value = tile && tile.speak !== tile.label ? tile.speak || "" : "";
  $("#tile-isfolder").checked = Boolean(tile?.folder);
  $("#tile-isfolder").disabled = Boolean(tile?.folder);
  $("#tile-delete").hidden = !tile;
  $("#symbol-query").value = tile?.query || "";
  $("#symbol-results").innerHTML = pickedSymbol
    ? ""
    : '<p class="hint">Search to pick a picture for this tile.</p>';
  if (pickedSymbol) showResults([pickedSymbol], pickedSymbol.id);
  renderColors();
  tileDialog.showModal();
  setTimeout(() => $("#tile-label").focus(), 50);
}

function showResults(results, selectedId) {
  const wrap = $("#symbol-results");
  wrap.innerHTML = "";
  if (!results.length) {
    wrap.innerHTML = '<p class="hint">No symbols found — try another word.</p>';
    return;
  }
  results.forEach((r) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "result" + (r.id === selectedId ? " selected" : "");
    b.title = r.attribution || r.term;
    b.innerHTML = `<img src="${r.src}" alt="${r.term}" loading="lazy" />`;
    b.addEventListener("click", () => {
      pickedSymbol = r;
      showResults(results, r.id);
    });
    wrap.append(b);
  });
}

async function runSearch() {
  const q = $("#symbol-query").value.trim() || $("#tile-label").value.trim();
  if (!q) return;
  $("#symbol-query").value = q;
  $("#symbol-results").innerHTML = '<p class="hint">Searching…</p>';
  try {
    const res = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(q)}&limit=36`);
    const data = await res.json();
    showResults(data.results || [], pickedSymbol?.id);
  } catch {
    $("#symbol-results").innerHTML = '<p class="hint">Search failed — check the connection.</p>';
  }
}

$("#symbol-search").addEventListener("click", runSearch);
$("#symbol-query").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    runSearch();
  }
});
$("#tile-cancel").addEventListener("click", () => tileDialog.close());
$("#tile-delete").addEventListener("click", () => {
  if (!editingTile) return;
  const tiles = currentBoard().tiles;
  tiles.splice(tiles.findIndex((t) => t.id === editingTile.id), 1);
  if (editingTile.folder) delete state.boards[editingTile.folder];
  save();
  tileDialog.close();
  render();
});

$("#tile-form").addEventListener("submit", () => {
  const label = $("#tile-label").value.trim();
  if (!label) return;
  const speakText = $("#tile-speak").value.trim() || label;
  const query = $("#symbol-query").value.trim() || label;
  if (editingTile) {
    Object.assign(editingTile, { label, speak: speakText, query, color: pickedColor, symbol: pickedSymbol });
  } else {
    const tile = { id: uid(), label, speak: speakText, query, color: pickedColor, symbol: pickedSymbol, custom: true };
    if ($("#tile-isfolder").checked) {
      const boardId = uid();
      state.boards[boardId] = { id: boardId, name: label, tiles: [] };
      tile.folder = boardId;
    }
    currentBoard().tiles.push(tile);
  }
  save();
  render();
  resolveSymbols();
});

/* -------------------------------- settings -------------------------------- */

const settingsDialog = $("#settings-dialog");
const sizeName = (n) => (n < 110 ? "Small" : n < 150 ? "Medium" : n < 180 ? "Large" : "Extra large");

function syncSettingsUI() {
  const s = state.settings;
  $("#set-rate").value = s.rate;
  $("#rate-out").value = Number(s.rate).toFixed(2);
  $("#set-pitch").value = s.pitch;
  $("#pitch-out").value = Number(s.pitch).toFixed(2);
  $("#set-size").value = s.size;
  $("#size-out").value = sizeName(s.size);
  $("#set-speak-tap").checked = s.speakTap;
  $("#set-auto-speak").checked = s.autoSpeak;
  $("#set-hold").checked = s.hold;
  $("#set-labels").checked = s.labels;
  $("#set-voice").value = s.voice || "";
}

function bindSetting(sel, key, transform = (v) => v, after) {
  $(sel).addEventListener("input", (e) => {
    const el = e.target;
    state.settings[key] = transform(el.type === "checkbox" ? el.checked : el.value);
    save();
    syncSettingsUI();
    render();
    after?.();
  });
}
bindSetting("#set-rate", "rate", Number);
bindSetting("#set-pitch", "pitch", Number);
bindSetting("#set-size", "size", Number);
bindSetting("#set-speak-tap", "speakTap");
bindSetting("#set-auto-speak", "autoSpeak");
bindSetting("#set-hold", "hold");
bindSetting("#set-labels", "labels");
bindSetting("#set-voice", "voice", (v) => v, () => speak("This is my voice."));

$("#settings-open").addEventListener("click", () => {
  syncSettingsUI();
  settingsDialog.showModal();
});

$("#export").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "saysymbol-boards.json";
  a.click();
  toast("Boards exported");
});
$("#import").addEventListener("click", () => $("#import-file").click());
$("#import-file").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data?.boards?.home) throw new Error("bad file");
    state = { boards: data.boards, settings: { ...defaultSettings, ...data.settings } };
    path = ["home"];
    save();
    syncSettingsUI();
    render();
    toast("Boards imported");
  } catch {
    toast("That file could not be read");
  }
});
$("#reset").addEventListener("click", () => {
  if (!confirm("Reset all boards and tiles back to the defaults?")) return;
  state = { boards: buildDefaultBoards(), settings: state.settings };
  path = ["home"];
  save();
  render();
  resolveSymbols();
});

/* ------------------------------ chrome buttons ---------------------------- */

$("#speak").addEventListener("click", speakSentence);
$("#backspace").addEventListener("click", () => {
  sentence.pop();
  renderSentence();
});
$("#clear").addEventListener("click", () => {
  sentence = [];
  synth?.cancel();
  renderSentence();
});
$("#back").addEventListener("click", () => {
  path.pop();
  render();
});
$("#edit-toggle").addEventListener("click", () => setEditing(!editing));
$("#edit-done").addEventListener("click", () => setEditing(false));

function setEditing(on) {
  editing = on;
  $("#edit-toggle").classList.toggle("active", on);
  $("#edit-banner").hidden = !on;
  render();
}

document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, select, textarea")) return;
  if (e.key === "Enter" && !tileDialog.open && !settingsDialog.open) speakSentence();
  if (e.key === "Backspace") {
    sentence.pop();
    renderSentence();
  }
  if (e.key === "Escape" && path.length > 1 && !tileDialog.open) {
    path.pop();
    render();
  }
});

/* ---------------------------- billing & account --------------------------- */

const upgradeDialog = $("#upgrade-dialog");

function updatePlanUI() {
  const check = canCreateCustomTile(state.boards, entitlement.isPro);
  $("#plan-status").textContent = entitlement.isPro
    ? `Plan: Custom Voice Plus (${entitlement.source || "active"})`
    : `Plan: Starter Voice (Free — ${check.used}/${FREE_CUSTOM_TILE_LIMIT} custom tiles)`;
  $("#manage-billing").hidden = !(entitlement.isPro && entitlement.source === "stripe");
  $("#auth-email").value = auth.email || "";
}

async function refreshEntitlement() {
  try {
    const headers = auth.token ? { Authorization: `Bearer ${auth.token}` } : {};
    const res = await fetch(`${API_BASE}/api/entitlement`, { headers });
    if (res.ok) entitlement = await res.json();
  } catch {}
  updatePlanUI();
}

function openUpgradeDialog(message) {
  $("#upgrade-subtitle").textContent =
    message || "Unlock unlimited custom tiles across your devices.";
  updatePlanUI();
  upgradeDialog.showModal();
}

async function ensureSession() {
  const email = $("#auth-email").value.trim().toLowerCase();
  if (!email) {
    toast("Enter your email first.");
    return false;
  }
  if (auth.email === email && auth.token) return true;
  const res = await fetch(`${API_BASE}/api/auth/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = await res.json();
  if (!res.ok) {
    toast(data.error || "Could not save email.");
    return false;
  }
  auth = { email: data.email, token: data.token };
  localStorage.setItem(AUTH_STORE, JSON.stringify(auth));
  await refreshEntitlement();
  return true;
}

$("#open-upgrade").addEventListener("click", () => openUpgradeDialog());
$("#upgrade-close").addEventListener("click", () => upgradeDialog.close());
$("#auth-signin").addEventListener("click", async () => {
  if (await ensureSession()) toast("Account email saved.");
});

$("#manage-billing").addEventListener("click", async () => {
  if (!auth.token) return;
  const res = await fetch(`${API_BASE}/api/billing/portal`, {
    method: "POST",
    headers: { Authorization: `Bearer ${auth.token}` },
  });
  const data = await res.json();
  if (data.url) location.href = data.url;
  else toast(data.error || "Billing portal unavailable.");
});

for (const btn of document.querySelectorAll("#upgrade-plans [data-plan]")) {
  btn.addEventListener("click", async () => {
    const plan = btn.dataset.plan;
    if (!(await ensureSession())) return;
    const channel = chooseBillingChannel();
    if (channel === "play-billing") {
      const purchases = globalThis.Capacitor?.Plugins?.Purchases;
      if (!purchases) {
        toast("Google Play Billing plugin not configured yet.");
        return;
      }
      try {
        const result = await purchases.purchaseProduct({ productIdentifier: `custom_voice_plus_${plan}` });
        await fetch(`${API_BASE}/api/billing/play-verify`, {
          method: "POST",
          headers: { "content-type": "application/json", Authorization: `Bearer ${auth.token}` },
          body: JSON.stringify({
            productId: `custom_voice_plus_${plan}`,
            purchaseToken: result?.transaction?.transactionIdentifier || "play-ok",
          }),
        });
        await refreshEntitlement();
        upgradeDialog.close();
        toast("Custom Voice Plus unlocked!");
      } catch (err) {
        toast(err?.message || "Play purchase cancelled.");
      }
      return;
    }

    const res = await fetch(`${API_BASE}/api/billing/checkout`, {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify({ plan, origin: location.origin }),
    });
    const data = await res.json();
    if (data.url) location.href = data.url;
    else toast(data.error || "Stripe checkout not configured yet.");
  });
}

/* --------------------------------- start ---------------------------------- */

render();
resolveSymbols();
refreshEntitlement();
