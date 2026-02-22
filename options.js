const DEFAULT_HOTKEY = { ctrl: true, shift: true, alt: false, meta: false, key: "y" };

const currentHotkeyEl = document.getElementById("currentHotkey");
const recordBtn = document.getElementById("recordBtn");
const resetBtn = document.getElementById("resetBtn");
const statusEl = document.getElementById("status");

function formatHotkey(hk) {
  const parts = [];
  if (hk.ctrl) parts.push("Ctrl");
  if (hk.shift) parts.push("Shift");
  if (hk.alt) parts.push("Alt");
  if (hk.meta) parts.push("Meta");
  parts.push((hk.key || "").length === 1 ? hk.key.toUpperCase() : hk.key);
  return parts.join("+");
}

function normaliseKey(k) {
  if (!k) return "";
  if (k.length === 1) return k.toLowerCase();
  return k;
}

async function load() {
  const { hotkey } = await chrome.storage.sync.get("hotkey");
  const hk = hotkey || DEFAULT_HOTKEY;
  currentHotkeyEl.textContent = formatHotkey(hk);
}
load();

let recording = false;
let handler = null;

function setStatus(msg, cls) {
  statusEl.textContent = msg || "";
  statusEl.className = "muted " + (cls || "");
}

recordBtn.addEventListener("click", () => {
  if (recording) return;

  recording = true;
  recordBtn.textContent = "Recording… press keys now";
  setStatus("Waiting for keypress…", "warn");

  handler = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    const hk = {
      ctrl: e.ctrlKey,
      shift: e.shiftKey,
      alt: e.altKey,
      meta: e.metaKey,
      key: normaliseKey(e.key)
    };

    await chrome.storage.sync.set({ hotkey: hk });
    currentHotkeyEl.textContent = formatHotkey(hk);

    if (!hk.ctrl && !hk.shift && !hk.alt && !hk.meta) {
      setStatus("Saved (single key). Note: can clash with browsing; it won't trigger while typing in a field.", "warn");
    } else {
      setStatus("Saved.", "ok");
    }
    stopRecording();
  };

  window.addEventListener("keydown", handler, true);
});

function stopRecording() {
  recording = false;
  recordBtn.textContent = "Press to record…";
  if (handler) window.removeEventListener("keydown", handler, true);
  handler = null;
}

resetBtn.addEventListener("click", async () => {
  await chrome.storage.sync.set({ hotkey: DEFAULT_HOTKEY });
  await load();
  setStatus("Reset to default.", "ok");
});
