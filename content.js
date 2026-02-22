const DEFAULT_HOTKEY = { ctrl: true, shift: true, alt: false, meta: false, key: "y" };
function getCanonicalInstagramUrlForCurrentView() {
  // If a post/reel modal is open from the home feed, extract its permalink.
  const dialog = document.querySelector('div[role="dialog"]');
  if (dialog) {
    // Look for the main permalink inside the modal
    const link = dialog.querySelector('a[href^="/p/"], a[href^="/reel/"], a[href^="/tv/"]');
    if (link?.getAttribute("href")) {
      return new URL(link.getAttribute("href"), location.origin).toString();
    }
  }

  // Stories: current URL is already the story viewer URL and includes username.
  const p = location.pathname || "";
  if (p.startsWith("/stories/")) return location.href;

  // If you're on a permalink already, use it.
  if (/^\/(p|reel|tv)\//.test(p)) return location.href;

  // Profile page: /<username>/
  const m = p.match(/^\/([A-Za-z0-9._]+)\/?$/);
  if (m) return location.href;

  // Fallback: use current URL (might be home feed)
  return location.href;
}

async function runInBackgroundTabIfNeeded() {
  // Not used in content script; background decides. Left here for future.
  return null;
}


function normaliseKey(k) {
  if (!k) return "";
  if (k.length === 1) return k.toLowerCase();
  return k;
}

function isEditableTarget(t) {
  if (!t) return false;
  const tag = (t.tagName || "").toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || t.isContentEditable;
}

function guessExtension(mediaType, url) {
  if (mediaType === "video") return "mp4";
  try {
    const u = new URL(url);
    const path = u.pathname.toLowerCase();
    if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "jpg";
    if (path.endsWith(".png")) return "png";
    if (path.endsWith(".webp")) return "webp";
  } catch {}
  return mediaType === "video" ? "mp4" : "jpg";
}

function sanitisePart(s) {
  // Windows-invalid chars + slashes + control chars
  return String(s || "")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/[\\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
}

function getOriginalFilenameFromUrl(url, mediaType) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    let name = parts[parts.length - 1] || "";
    name = sanitisePart(name);

    // Some URLs might not end with a filename
    if (!name || !name.includes(".")) {
      const ext = guessExtension(mediaType, url);
      name = `media.${ext}`;
    }
    return name;
  } catch {
    const ext = mediaType === "video" ? "mp4" : "jpg";
    return `media.${ext}`;
  }
}

function normaliseUsernameFromHref(href) {
  if (!href) return null;
  const m = String(href).match(/^\/([A-Za-z0-9._]+)\/?$/);
  if (!m) return null;
  const user = m[1];
  const blocked = new Set([
    "p", "reel", "reels", "tv", "stories", "explore", "accounts", "direct", "about", "privacy", "terms"
  ]);
  if (blocked.has(user.toLowerCase())) return null;
  return user;
}

function safeGet(obj, path) {
  try {
    return path.split(".").reduce((acc, key) => (acc && key in acc) ? acc[key] : undefined, obj);
  } catch {
    return undefined;
  }
}

function getUsernameFromUrl() {
  const p = location.pathname || "";
  const m1 = p.match(/^\/stories\/([A-Za-z0-9._]+)\//);
  if (m1) return m1[1];

  const m2 = p.match(/^\/([A-Za-z0-9._]+)\/?$/);
  if (m2) {
    const u = m2[1];
    const blocked = new Set(["p","reel","reels","tv","stories","explore","accounts","direct"]);
    if (!blocked.has(u.toLowerCase())) return u;
  }
  return null;
}

function getViewerUsername() {
  const a = document.querySelector('a[href^="/"][data-testid="user-avatar"], a[href^="/"][aria-label*="Profile"]');
  return normaliseUsernameFromHref(a?.getAttribute("href")) || null;
}

function getUsernameFromScopeLinks(scope) {
  if (!scope) return null;

  const header = scope.querySelector("header");
  if (header) {
    const a = header.querySelector('a[href^="/"]');
    const u = normaliseUsernameFromHref(a?.getAttribute("href"));
    if (u) return u;
  }

  const links = Array.from(scope.querySelectorAll('a[href^="/"]'));
  for (const a of links) {
    const u = normaliseUsernameFromHref(a.getAttribute("href"));
    if (u) return u;
  }
  return null;
}

function getUsernameFromReactFiber(scope) {
  if (!scope) return null;

  const key = Object.keys(scope).find(k => k.includes("Instance") || k.includes("Fiber"));
  if (!key) return null;

  const fiber = scope[key];
  if (!fiber) return null;

  // Common IG shapes
  const candidates = [
    "return.memoizedProps.post.user.username",
    "return.memoizedProps.post.owner.username",
    "return.memoizedProps.post.ownerUser.username",
    "return.memoizedProps.reel.user.username",
    "return.memoizedProps.reel.owner.username",
    "return.memoizedProps.user.username"
  ];

  for (const p of candidates) {
    const v = safeGet(fiber, p);
    if (typeof v === "string" && v) return v;
  }

  let cur = fiber;
  for (let i = 0; i < 15 && cur; i++) {
    const mp = safeGet(cur, "return.memoizedProps") || safeGet(cur, "memoizedProps");
    const u =
      mp?.post?.user?.username ||
      mp?.post?.owner?.username ||
      mp?.reel?.user?.username ||
      mp?.reel?.owner?.username ||
      mp?.user?.username;
    if (typeof u === "string" && u) return u;
    cur = cur.return;
  }

  return null;
}

function getUsernameFromOgTitle() {
  const og = document.querySelector('meta[property="og:title"]');
  if (og?.content) {
    const m = og.content.match(/^([A-Za-z0-9._]+)\s+on\s+Instagram/i);
    if (m) return m[1];
  }
  return null;
}

function getBestUsername() {
  const fromUrl = getUsernameFromUrl();
  if (fromUrl) return fromUrl;

  const viewer = getViewerUsername();

  const dialog = document.querySelector('div[role="dialog"]');
  const article = dialog?.querySelector('article[role="presentation"]') || dialog?.querySelector("article");
  const story = document.querySelector("section");

  const scopes = [article, dialog, story, document.body].filter(Boolean);

  for (const sc of scopes) {
    const u = getUsernameFromScopeLinks(sc);
    if (u && u !== viewer) return u;
  }

  for (const sc of scopes) {
    const u = getUsernameFromReactFiber(sc);
    if (u && u !== viewer) return u;
  }

  const og = getUsernameFromOgTitle();
  if (og && og !== viewer) return og;

  return og || viewer || null;
}

function makeFilename(url, mediaType) {
  const username = getBestUsername();
  const prefix = username ? sanitisePart(username) + "_" : "";
  const original = getOriginalFilenameFromUrl(url, mediaType);
  return `instantgram/${prefix}${original}`;
}

async function getStoredHotkey() {
  const { hotkey } = await chrome.storage.sync.get("hotkey");
  return hotkey || DEFAULT_HOTKEY;
}

function matchHotkey(e, hk) {
  const key = normaliseKey(e.key);
  return (
    !!hk &&
    !!hk.ctrl === e.ctrlKey &&
    !!hk.shift === e.shiftKey &&
    !!hk.alt === e.altKey &&
    !!hk.meta === e.metaKey &&
    (hk.key || "") === key
  );
}

function runExtractor() {
  if (!/^(www\.)?instagram\.com$/i.test(location.hostname)) {
    throw new Error("Not on instagram.com");
  }
  if (typeof window.__instantgramExtract !== "function") {
    throw new Error("Extractor not loaded (window.__instantgramExtract missing).");
  }
  const result = window.__instantgramExtract();
  if (!result?.url || !result?.mediaType) {
    throw new Error("Extractor returned no result.");
  }
  if (String(result.url).startsWith("blob:")) {
    throw new Error("Got a blob: URL. Extractor must resolve an https media URL.");
  }
  return result;
}

async function openAndDownload(result) {
  const payload = {
    type: "INSTANTGRAM_MEDIA",
    url: result.url,
    mediaType: result.mediaType,
    filenameHint: makeFilename(result.url, result.mediaType)
  };
  const resp = await chrome.runtime.sendMessage(payload);
  if (!resp?.ok) throw new Error(resp?.error || "Background failed.");
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "INSTANTGRAM_CONTEXT") {
    try {
      const canonicalUrl = getCanonicalInstagramUrlForCurrentView();
      sendResponse({ ok: true, canonicalUrl });
    } catch (err) {
      sendResponse({ ok: false, error: String(err?.message || err) });
    }
    return;
  }

  if (msg?.type !== "INSTANTGRAM_RUN") return;
  try {
    const result = runExtractor();
    sendResponse({
      ok: true,
      url: result.url,
      mediaType: result.mediaType,
      filenameHint: makeFilename(result.url, result.mediaType)
    });
  } catch (err) {
    sendResponse({ ok: false, error: String(err?.message || err) });
  }
});

(async function attachKeyListener() {
  let hk = await getStoredHotkey();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.hotkey) hk = changes.hotkey.newValue || DEFAULT_HOTKEY;
  });

  window.addEventListener("keydown", async (e) => {
    try {
      if (isEditableTarget(e.target)) return;
      if (!matchHotkey(e, hk)) return;
      e.preventDefault();
      e.stopPropagation();
      const result = runExtractor();
      await openAndDownload(result);
    } catch (err) {
      console.warn("[instantgram-ext]", String(err?.message || err));
    }
  }, true);
})();
