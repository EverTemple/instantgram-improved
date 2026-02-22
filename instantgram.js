// instantgram.js (hybrid extractor)
// Exposes: window.__instantgramExtract() -> { mediaType: "image"|"video", url: "https://..." } | null
//
// Approach:
// 1) Use a DOM-scoped extractor to pick the *currently visible* media (works on home feed, modal, stories)
// 2) Fallback to the Instantgram bundle (window.__instantgram_entry) with a temporary window.open hook.

(() => {
  "use strict";

  const isInstagram = () => /^(www\.)?instagram\.com$/i.test(location.hostname);

  function isInViewport(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const w = window.innerWidth || 0;
    const h = window.innerHeight || 0;
    return r.bottom > 0 && r.right > 0 && r.left < w && r.top < h;
  }

  function visibleArea(el) {
    const r = el.getBoundingClientRect();
    const w = window.innerWidth || 0;
    const h = window.innerHeight || 0;
    const x1 = Math.max(0, r.left);
    const y1 = Math.max(0, r.top);
    const x2 = Math.min(w, r.right);
    const y2 = Math.min(h, r.bottom);
    return Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  }

  function isLikelyProfileImage(img) {
    if (!img) return true;
    if (img.getAttribute("data-testid") === "user-avatar") return true;
    if (img.width && img.width < 48) return true;
    const p = img.parentElement?.localName;
    if (p === "a" || p === "span") {
      // Could be avatar in header
      const inHeader = !!img.closest("header");
      if (inHeader) return true;
    }
    return false;
  }

  function pickBest(elements) {
    const list = Array.from(elements || []).filter(isInViewport);
    if (!list.length) return null;
    list.sort((a, b) => visibleArea(b) - visibleArea(a));
    return list[0] || null;
  }

  function pickBestVideo(scope) {
    const vids = Array.from((scope || document).querySelectorAll("video"))
      .filter(v => isInViewport(v));
    if (!vids.length) return null;

    // Prefer playing videos
    const playing = vids.filter(v => {
      try { return v.currentTime > 0 && !v.paused && !v.ended && v.readyState > 2; } catch { return false; }
    });
    const pool = playing.length ? playing : vids;
    pool.sort((a, b) => visibleArea(b) - visibleArea(a));
    return pool[0] || null;
  }

  function pickBestImage(scope) {
    const imgs = Array.from((scope || document).querySelectorAll('img'))
      .filter(img => isInViewport(img) && !isLikelyProfileImage(img));

    if (!imgs.length) return null;
    imgs.sort((a, b) => visibleArea(b) - visibleArea(a));
    return imgs[0] || null;
  }

  function normaliseMediaUrl(url) {
    if (!url) return null;
    const u = String(url);
    if (u.startsWith("blob:") || u.startsWith("data:")) return null;
    return u;
  }

  function videoUrlFromElement(v) {
    if (!v) return null;
    // Prefer currentSrc first
    const a = normaliseMediaUrl(v.currentSrc);
    if (a) return a;
    const b = normaliseMediaUrl(v.src);
    if (b) return b;
    const s = v.querySelector("source");
    const c = normaliseMediaUrl(s?.src);
    if (c) return c;
    return null;
  }

  function bestSrcFromSrcset(img) {
    const srcset = img.getAttribute("srcset");
    if (!srcset) return null;
    // Pick the last candidate (often highest res)
    const parts = srcset.split(",").map(s => s.trim()).filter(Boolean);
    if (!parts.length) return null;
    const last = parts[parts.length - 1].split(" ")[0];
    return normaliseMediaUrl(last);
  }

  function imageUrlFromElement(img) {
    if (!img) return null;
    const a = bestSrcFromSrcset(img);
    if (a) return a;
    const b = normaliseMediaUrl(img.currentSrc);
    if (b) return b;
    const c = normaliseMediaUrl(img.src);
    if (c) return c;
    return null;
  }

  function getStoryScope() {
    // Story viewer is usually shown in a dialog
    const dialog = document.querySelector('div[role="dialog"]');
    if (dialog) {
      // story often has a section wrapper inside dialog
      const sec = dialog.querySelector("section");
      return sec || dialog;
    }
    // If URL path indicates stories, use body
    if ((location.pathname || "").startsWith("/stories/")) return document.body;
    return null;
  }

  function isStoryView() {
    const p = location.pathname || "";
    if (p.startsWith("/stories/")) return true;
    const dialog = document.querySelector('div[role="dialog"]');
    if (dialog && dialog.querySelector("section") && dialog.querySelector('img[draggable="false"], video')) {
      // Heuristic: dialog + section with media and progress bars
      const hasProgress = !!dialog.querySelector('div[role="progressbar"], [aria-label*="progress" i]');
      if (hasProgress) return true;
    }
    return false;
  }

  function getPostModalScope() {
    const dialog = document.querySelector('div[role="dialog"]');
    if (!dialog) return null;
    const article = dialog.querySelector('article[role="presentation"]') || dialog.querySelector("article");
    return article || dialog;
  }

  
  function getPreferredMediaContainer(scope) {
    // Carousel/post container often uses role="presentation". Prefer the one inside the scope.
    // In-feed carousels: the active slide image/video is usually the largest visible within this container.
    if (!scope) return null;
    const candidates = Array.from(scope.querySelectorAll('[role="presentation"]')).filter(isInViewport);
    if (!candidates.length) return null;
    candidates.sort((a, b) => visibleArea(b) - visibleArea(a));
    return candidates[0] || null;
  }
function customExtract() {
    if (!isInstagram()) return null;

    // 1) Stories (highest priority)
    if (isStoryView()) {
      const scope = getStoryScope() || document;
      const v = pickBestVideo(scope);
      if (v) {
        const u = videoUrlFromElement(v);
        if (u) return { mediaType: "video", url: u };
      }
      const img = pickBestImage(scope);
      if (img) {
        const u = imageUrlFromElement(img);
        if (u) return { mediaType: "image", url: u };
      }
      return null;
    }

    // 2) Post/Reel modal opened from feed
    const modal = getPostModalScope();
    if (modal) {
      const v = pickBestVideo(modal);
      if (v) {
        const u = videoUrlFromElement(v);
        if (u) return { mediaType: "video", url: u };
      }
      const img = pickBestImage(modal);
      if (img) {
        const u = imageUrlFromElement(img);
        if (u) return { mediaType: "image", url: u };
      }
      return null;
    }

    // 3) Permalink page or feed: pick best media in topmost visible article
    // Determine the "focused" post using a central "focus band" intersection score.
    // elementFromPoint can hit fixed overlays; and "largest area" can pick posts below.
    // This approach is stable while scrolling on Instagram's home feed.
    const w = (window.innerWidth || 0);
    const h = (window.innerHeight || 0);

    // Focus band: middle 45% of the viewport height
    const bandTop = h * 0.275;
    const bandBottom = h * 0.725;

    function intersectionAreaWithBand(el) {
      const r = el.getBoundingClientRect();
      const x1 = Math.max(0, r.left);
      const x2 = Math.min(w, r.right);
      const y1 = Math.max(bandTop, r.top);
      const y2 = Math.min(bandBottom, r.bottom);
      const iw = Math.max(0, x2 - x1);
      const ih = Math.max(0, y2 - y1);
      return iw * ih;
    }

    function bandContainsCentre(el) {
      const r = el.getBoundingClientRect();
      const cy = h / 2;
      return r.top <= cy && r.bottom >= cy;
    }

    let scope = null;

    // Try a few sample points in the focus band to avoid fixed overlays.
    const samplePoints = [
      [w * 0.5, h * 0.5],
      [w * 0.5, h * 0.6],
      [w * 0.5, h * 0.4],
      [w * 0.35, h * 0.5],
      [w * 0.65, h * 0.5]
    ];

    for (const [x, y] of samplePoints) {
      try {
        const el = document.elementFromPoint(x, y);
        const art = el ? el.closest("article") : null;
        if (art && isInViewport(art) && bandContainsCentre(art)) {
          scope = art;
          break;
        }
      } catch {}
    }

    // If still not found, score all visible articles by intersection with focus band.
    if (!scope) {
      const articles = Array.from(document.querySelectorAll("article")).filter(isInViewport);

      // Prefer those that actually span the viewport centre, then by band intersection area.
      articles.sort((a, b) => {
        const ac = bandContainsCentre(a) ? 1 : 0;
        const bc = bandContainsCentre(b) ? 1 : 0;
        if (ac !== bc) return bc - ac;

        const ia = intersectionAreaWithBand(a);
        const ib = intersectionAreaWithBand(b);
        return ib - ia;
      });

      // Require a minimum intersection area to avoid picking posts far away
      const best = articles[0];
      if (best && intersectionAreaWithBand(best) > (w * h * 0.02)) {
        scope = best;
      }
    }

    scope = scope || document;

    const preferred = getPreferredMediaContainer(scope) || scope;

    const v = pickBestVideo(preferred) || pickBestVideo(scope);
    if (v) {
      const u = videoUrlFromElement(v);
      if (u) return { mediaType: "video", url: u };
    }

    const img = pickBestImage(preferred) || pickBestImage(scope);
    if (img) {
      const u = imageUrlFromElement(img);
      if (u) return { mediaType: "image", url: u };
    }

    return null;
  }

  function bundleFallback() {
    if (!isInstagram()) return null;
    if (typeof window.__instantgram_entry !== "function") return null;

    let foundUrl = null;
    const oldOpen = window.open;
    const oldAlert = window.alert;

    try {
      window.open = (url) => {
        if (!foundUrl && url) foundUrl = String(url);
        return null;
      };
      window.alert = () => {};
      window.__instantgram_entry();
    } catch (e) {
      console.warn("[instantgram-ext] bundle extractor error:", e);
      return null;
    } finally {
      window.open = oldOpen;
      window.alert = oldAlert;
    }

    if (!foundUrl) return null;
    const u = normaliseMediaUrl(foundUrl);
    if (!u) return null;
    const lower = u.toLowerCase();
    const type = (lower.includes(".mp4") || lower.includes("video")) ? "video" : "image";
    return { mediaType: type, url: u };
  }

  window.__instantgramExtract = () => {
    const r1 = customExtract();
    if (r1) return r1;
    return bundleFallback();
  };
})();
