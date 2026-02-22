async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

function isInstagramUrl(url) {
  return typeof url === "string" && url.startsWith("https://www.instagram.com/");
}

function waitForTabComplete(tabId, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();

    const onUpdated = (id, info) => {
      if (id !== tabId) return;
      if (info.status === "complete") {
        cleanup();
        resolve(true);
      }
    };

    const timer = setInterval(() => {
      if (Date.now() - t0 > timeoutMs) {
        cleanup();
        reject(new Error("Timed out waiting for tab to load."));
      }
    }, 250);

    function cleanup() {
      clearInterval(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    }

    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

async function safeCloseTab(tabId) {
  if (!tabId && tabId !== 0) return;
  try { await chrome.tabs.remove(tabId); } catch (e) {}
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "grab-media") return;

  const tab = await getActiveTab();
  if (!tab?.id) return;

  const url = tab.url || "";
  if (!isInstagramUrl(url)) {
    console.warn("[instantgram-ext] Refusing to run: not on https://www.instagram.com/");
    return;
  }

  try {
    // Ask content script for the best canonical URL for the current view.
    const ctx = await chrome.tabs.sendMessage(tab.id, { type: "INSTANTGRAM_CONTEXT" });
    const canonicalUrl = ctx?.ok ? ctx.canonicalUrl : url;

    // If we're on the home feed (/) or some non-permalink page, open a background processing tab to the canonical URL.
    // Even if canonicalUrl equals current, we still process in-page for permalinks/stories/profile.
    const shouldProcessInNewTab =
      new URL(canonicalUrl).pathname === "/" ||
      canonicalUrl === "https://www.instagram.com/" ||
      canonicalUrl === "https://www.instagram.com" ||
      canonicalUrl.includes("/explore/");

    let processingTabId = tab.id;
    let createdProcessingTab = null;

    if (shouldProcessInNewTab || canonicalUrl !== url) {
      createdProcessingTab = await chrome.tabs.create({ url: canonicalUrl, active: false });
      processingTabId = createdProcessingTab.id;
      await waitForTabComplete(processingTabId);
    }

    // Run extractor in the processing tab (content scripts are injected by match patterns)
    const response = await chrome.tabs.sendMessage(processingTabId, { type: "INSTANTGRAM_RUN" });
    if (!response || !response.ok) {
      console.warn("[instantgram-ext]", response?.error || "Extractor did not return media.");
      // Close processing tab if we created it
      if (createdProcessingTab?.id) await safeCloseTab(createdProcessingTab.id);
      return;
    }

    const { url: mediaUrl, filenameHint } = response;
    if (!mediaUrl) {
      if (createdProcessingTab?.id) await safeCloseTab(createdProcessingTab.id);
      return;
    }

    // Open media URL in a background tab (do not switch focus), then trigger download.
    const mediaTab = await chrome.tabs.create({ url: mediaUrl, active: false });

    await chrome.downloads.download({
      url: mediaUrl,
      filename: filenameHint || undefined,
      saveAs: false
    });

    // Close media tab reliably (some builds need a short delay)
    setTimeout(() => { safeCloseTab(mediaTab?.id); }, 700);

    // Close processing tab if we created it
    if (createdProcessingTab?.id) {
      setTimeout(() => { safeCloseTab(createdProcessingTab.id); }, 700);
    }
  } catch (err) {
    console.error("[instantgram-ext] command error:", err);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  // Content script sends extracted media here for open+download when using in-page hotkey.
  if (msg?.type === "INSTANTGRAM_MEDIA") {
    (async () => {
      try {
        const active = await getActiveTab();
        const mediaUrl = msg.url;
        if (!mediaUrl) throw new Error("Missing url");

        const mediaTab = await chrome.tabs.create({ url: mediaUrl, active: false });

        await chrome.downloads.download({
          url: mediaUrl,
          filename: msg.filenameHint || undefined,
          saveAs: false
        });

        setTimeout(() => { safeCloseTab(mediaTab?.id); }, 700);

        sendResponse({ ok: true });
      } catch (err) {
        console.error("[instantgram-ext] handleMedia error:", err);
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }
});
