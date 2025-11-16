(function () {
  console.log("[LJF][content] script injected");

  const DEFAULT_SETTINGS = {
    enabled: true,
    keyword: "",
    location: "",
    easyApplyOnly: false,
    excludePositions: [],
    autoNextOnEmpty: true,
  };

  let currentSettings = { ...DEFAULT_SETTINGS };
  let observer = null;
  let lastAutoNextClickTs = 0;
  const AUTO_NEXT_MIN_INTERVAL_MS = 3000;
  let autoNextSearching = false;
  let audioCtx = null;
  let descriptionCheckTimeout = null;
  let isApplyingFilters = false;
  let lastEnabledState = true;

  function normalize(text) {
    return (text || "").toLowerCase();
  }

  function parseSettings(raw) {
    const settings = raw || {};
    const excludeRaw = settings.excludePositions;
    let excludePositions = [];

    if (Array.isArray(excludeRaw)) {
      excludePositions = excludeRaw;
    } else if (typeof excludeRaw === "string") {
      excludePositions = excludeRaw.split(",").map((s) => s.trim());
    }

    const parsed = {
      enabled:
        typeof settings.enabled === "boolean" ? settings.enabled : true,
      keyword: settings.keyword || "",
      location: settings.location || "",
      easyApplyOnly: Boolean(settings.easyApplyOnly),
      excludePositions,
      // default true if not explicitly false
      autoNextOnEmpty:
        typeof settings.autoNextOnEmpty === "boolean"
          ? settings.autoNextOnEmpty
          : true,
    };

    console.log("[LJF][content] parseSettings", parsed);
    return parsed;
  }

  function getLinkedInSearchKeyword() {
    try {
      const selectors = [
        "input.jobs-search-box__text-input",
        "input.jobs-search-global-typeahead__input",
        "input[id^='jobs-search-box-keyword-id-ember']",
        "input[aria-label='Search by title, skill, or company']",
      ];

      let inputEl = null;
      for (const sel of selectors) {
        inputEl = document.querySelector(sel);
        if (inputEl) break;
      }

      const keyword = inputEl && inputEl.value ? inputEl.value.trim() : "";
      console.log("[LJF][content] getLinkedInSearchKeyword", { keyword });
      return keyword;
    } catch (e) {
      console.error("[LJF][content] getLinkedInSearchKeyword error", e);
      return "";
    }
  }

  function getLinkedInSearchLocation() {
    try {
      const selectors = [
        "input[id^='jobs-search-box-location-id-ember']",
        "input[aria-label='City, state, or zip code']",
        "input.jobs-search-box__text-input[autocomplete='address-level2']",
      ];

      let inputEl = null;
      for (const sel of selectors) {
        inputEl = document.querySelector(sel);
        if (inputEl) break;
      }

      const raw = inputEl && inputEl.value ? inputEl.value.trim() : "";
      const firstPart = raw.split(",")[0].trim();
      const location = firstPart;
      console.log("[LJF][content] getLinkedInSearchLocation", { raw, location });
      return location;
    } catch (e) {
      console.error("[LJF][content] getLinkedInSearchLocation error", e);
      return "";
    }
  }

  function syncKeywordAndLocationFromDom() {
    try {
      const keyword = getLinkedInSearchKeyword();
      const location = getLinkedInSearchLocation();

      if (typeof keyword === "string") {
        currentSettings.keyword = keyword || "";
      }

      if (typeof location === "string") {
        currentSettings.location = location || "";
      }

      console.log("[LJF][content] syncKeywordAndLocationFromDom", {
        keyword: currentSettings.keyword,
        location: currentSettings.location,
      });
    } catch (e) {
      console.error("[LJF][content] syncKeywordAndLocationFromDom error", e);
    }
  }

  function getActiveJobDescriptionText() {
    try {
      const selectors = [
        ".jobs-description__content",
        ".jobs-description-content__text",
        ".jobs-description__container",
        ".jobs-box__html-content",
        "[data-test-description-section]",
      ];

      let el = null;
      for (const sel of selectors) {
        el = document.querySelector(sel);
        if (el) break;
      }

      const text = normalize(el ? el.innerText || "" : "");
      console.log("[LJF][content] getActiveJobDescriptionText", {
        found: Boolean(el),
        length: text.length,
      });
      return text;
    } catch (e) {
      console.error("[LJF][content] getActiveJobDescriptionText error", e);
      return "";
    }
  }

  function filterByDescriptionAndMaybeAdvance() {
    descriptionCheckTimeout = null;
    try {
      const keyword = normalize(currentSettings.keyword);
      if (!keyword) {
        console.log(
          "[LJF][content] description check skipped: empty keyword"
        );
        return;
      }

      const activeCard = document.querySelector(
        ".jobs-search-results-list__list-item--active"
      );

      if (
        !activeCard ||
        !(activeCard instanceof HTMLElement) ||
        activeCard.style.display === "none" ||
        activeCard.offsetParent === null
      ) {
        console.log(
          "[LJF][content] description check skipped: no visible active job card"
        );
        return;
      }

      // If the active job's title already contains the keyword, we don't need
      // to enforce the keyword again via the full description.
      const titleEl = activeCard.querySelector(
        ".job-card-container__link, .job-card-list__title--link, .base-search-card__title"
      );
      const title = normalize(titleEl ? titleEl.textContent : "");
      if (title && title.includes(keyword)) {
        console.log(
          "[LJF][content] description check skipped: title already contains keyword"
        );
        return;
      }

      const descriptionText = getActiveJobDescriptionText();
      console.log("[LJF][content] description check data", {
        keyword,
        title,
        descriptionSample: descriptionText ? descriptionText.slice(0, 400) : "",
      });
      if (!descriptionText) {
        console.log(
          "[LJF][content] no description text found; hiding job and re-applying filters"
        );
        if (activeCard instanceof HTMLElement) {
          activeCard.style.display = "none";
        }
        applyFilters();
        return;
      }

      if (!descriptionText.includes(keyword)) {
        console.log(
          "[LJF][content] active job description does not contain keyword; hiding job and re-applying filters"
        );
        if (activeCard instanceof HTMLElement) {
          activeCard.style.display = "none";
        }
        applyFilters();
      } else {
        console.log(
          "[LJF][content] active job description contains keyword; keeping job"
        );
      }
    } catch (e) {
      console.error(
        "[LJF][content] filterByDescriptionAndMaybeAdvance error",
        e
      );
    }
  }

  function scheduleDescriptionCheck() {
    try {
      if (descriptionCheckTimeout) {
        clearTimeout(descriptionCheckTimeout);
      }
      descriptionCheckTimeout = setTimeout(
        filterByDescriptionAndMaybeAdvance,
        800
      );
    } catch (e) {
      console.error("[LJF][content] scheduleDescriptionCheck error", e);
    }
  }

  function loadSettings() {
    console.log("[LJF][content] loadSettings called");
    return new Promise((resolve) => {
      try {
        chrome.storage.sync.get(["ljfSettings"], (data) => {
          const stored = data && data.ljfSettings ? data.ljfSettings : DEFAULT_SETTINGS;
          console.log("[LJF][content] settings from storage", stored);
          currentSettings = parseSettings(stored);
          resolve(currentSettings);
        });
      } catch (e) {
        console.error("[LJF][content] loadSettings error", e);
        currentSettings = { ...DEFAULT_SETTINGS };
        resolve(currentSettings);
      }
    });
  }

  function shouldHideCard(card) {
    const keyword = normalize(currentSettings.keyword);
    const locationFilter = normalize(currentSettings.location);
    const skipLocationFilter = locationFilter === "remote";
    const excludePositions = (currentSettings.excludePositions || [])
      .map((t) => normalize(t))
      .filter(Boolean);

    // Title: new layout uses job-card-container__link / job-card-list__title--link.
    // Keep older .base-search-card__title as fallback.
    const titleEl = card.querySelector(
      ".job-card-container__link, .job-card-list__title--link, .base-search-card__title"
    );

    // Location: in new layout it's inside job-card-container__metadata-wrapper.
    // Keep older .job-search-card__location as fallback.
    const locationEl = card.querySelector(
      ".job-search-card__location, ul.job-card-container__metadata-wrapper li span"
    );

    const title = normalize(titleEl ? titleEl.textContent : "");
    const location = normalize(locationEl ? locationEl.textContent : "");

    // Exclude positions (title) first so we can skip expensive keyword checks
    // as early as possible.
    if (
      excludePositions.length &&
      excludePositions.some((term) => term && title.includes(term))
    ) {
      return true;
    }

    const cardText = normalize(card.innerText || "");

    // If the card indicates that you've already applied, always hide it.
    // LinkedIn typically shows status text like "Applied" / "You applied" on such cards.
    if (cardText.includes("applied")) {
      return true;
    }

    // Easy Apply filter
    if (currentSettings.easyApplyOnly && !cardText.includes("easy apply")) {
      return true;
    }

    // Location filter (skip when user location is explicitly "Remote")
    if (!skipLocationFilter && locationFilter && !location.includes(locationFilter)) {
      return true;
    }
    // Do NOT apply keyword filter at the card level anymore. Keyword is now
    // enforced via the title/description logic in filterByDescriptionAndMaybeAdvance
    // to avoid hiding jobs whose description matches but card snippet does not.

    return false;
  }

  function applyFilters() {
    try {
      if (!currentSettings.enabled) {
        // Only do the expensive "show all jobs" once when transitioning
        // from enabled -> disabled. When already disabled, avoid touching
        // the DOM on every mutation to prevent console spam and jank.
        if (lastEnabledState) {
          console.log("[LJF][content] filters disabled; showing all jobs");
          const items = Array.from(
            document.querySelectorAll("li[data-occludable-job-id]")
          );
          items.forEach((item) => {
            if (item instanceof HTMLElement) {
              item.style.display = "";
            }
          });
        }
        autoNextSearching = false;
        lastEnabledState = currentSettings.enabled;
        return;
      }

      lastEnabledState = currentSettings.enabled;

      // Avoid re-entrancy and self-trigger loops from MutationObserver.
      if (isApplyingFilters) {
        console.log("[LJF][content] applyFilters reentry skipped");
        return;
      }
      isApplyingFilters = true;

      if (observer) {
        observer.disconnect();
      }

      syncKeywordAndLocationFromDom();

      let items = [];
      
      // Primary selector for current LinkedIn layout: each job card is a
      // <li> with a data-occludable-job-id attribute.
      items = Array.from(document.querySelectorAll("li[data-occludable-job-id]"));

      console.log(
        "[LJF][content] applying filters to",
        items.length,
        "items with settings",
        currentSettings
      );

      if (!items.length) {
        console.log("[LJF][content] job list not found yet (no li[data-occludable-job-id])");
        return;
      }

      let visibleCount = 0;
      items.forEach((item) => {
        if (!(item instanceof HTMLElement)) return;
        item.style.display = "";
        if (shouldHideCard(item)) {
          item.style.display = "none";
        } else {
          visibleCount += 1;
        }
      });

      if (visibleCount === 0 && currentSettings.autoNextOnEmpty) {
        console.log(
          "[LJF][content] no jobs visible after filtering; attempting to go to next page"
        );
        autoNextSearching = true;
        tryAutoClickNext();
      } else if (visibleCount > 0) {
        if (autoNextSearching) {
          console.log(
            "[LJF][content] auto-next found jobs; playing found sound and selecting first job"
          );
          autoNextSearching = false;
          playFoundJobSound();
        }
        selectFirstVisibleJob(items);
        scheduleDescriptionCheck();
      }
    } catch (e) {
      console.error("[LJF][content] applyFilters error", e);
    } finally {
      if (observer) {
        observer.observe(document.body, {
          childList: true,
          subtree: true,
        });
      }
      isApplyingFilters = false;
    }
  }

  function tryAutoClickNext() {
    if (!currentSettings.enabled || !currentSettings.autoNextOnEmpty) {
      console.log(
        "[LJF][content] auto-next aborted: filters disabled or auto-next off"
      );
      autoNextSearching = false;
      return;
    }

    const now = Date.now();
    if (now - lastAutoNextClickTs < AUTO_NEXT_MIN_INTERVAL_MS) {
      console.log("[LJF][content] auto-next skipped due to interval guard");
      return;
    }

    const nextButton = document.querySelector(
      'button.jobs-search-pagination__button--next'
    );

    if (!nextButton) {
      console.log("[LJF][content] next button not found");
      if (autoNextSearching) {
        autoNextSearching = false;
        playNoMorePagesSound();
      }
      return;
    }

    const isDisabled =
      nextButton.disabled || nextButton.getAttribute("aria-disabled") === "true";

    if (isDisabled) {
      console.log("[LJF][content] next button is disabled; stopping auto-next");
      if (autoNextSearching) {
        autoNextSearching = false;
        playNoMorePagesSound();
      }
      return;
    }

    lastAutoNextClickTs = now;
    console.log("[LJF][content] clicking next page button automatically");
    nextButton.click();
  }

  function setupAudioContextGestureInit() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) {
        return;
      }

      const init = () => {
        try {
          if (!audioCtx) {
            audioCtx = new Ctx();
          }
          if (
            audioCtx &&
            audioCtx.state === "suspended" &&
            typeof audioCtx.resume === "function"
          ) {
            audioCtx.resume();
          }
        } catch (e) {
          audioCtx = null;
        } finally {
          document.removeEventListener("click", init);
          document.removeEventListener("keydown", init);
        }
      };

      document.addEventListener("click", init);
      document.addEventListener("keydown", init);
    } catch (e) {}
  }

  function ensureAudioContext() {
    if (!audioCtx) {
      return null;
    }
    return audioCtx;
  }

  function playTone(frequency, durationMs, gainValue) {
    const ctx = ensureAudioContext();
    if (!ctx || ctx.state !== "running") return;

    try {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.value = gainValue != null ? gainValue : 0.05;

      oscillator.connect(gain);
      gain.connect(ctx.destination);

      const now = ctx.currentTime;
      oscillator.start(now);
      oscillator.stop(now + durationMs / 1000);
    } catch (e) {
    }
  }

  function playFoundJobSound() {
    // short double beep
    playTone(880, 90, 0.05);
    setTimeout(() => playTone(660, 90, 0.05), 130);
  }

  function playNoMorePagesSound() {
    // single lower beep
    playTone(440, 160, 0.06);
  }

  function selectFirstVisibleJob(items) {
    try {
      const activeCard = document.querySelector(
        ".jobs-search-results-list__list-item--active"
      );

      if (
        activeCard instanceof HTMLElement &&
        activeCard.style.display !== "none" &&
        activeCard.offsetParent !== null
      ) {
        console.log(
          "[LJF][content] active job card already selected and visible; skipping auto-select"
        );
        return;
      }

      const firstVisible = (items || []).find(function (item) {
        return (
          item instanceof HTMLElement &&
          item.style.display !== "none" &&
          item.offsetParent !== null
        );
      });

      if (!firstVisible) {
        console.log(
          "[LJF][content] no visible job card found to auto-select"
        );
        return;
      }

      const link = firstVisible.querySelector(
        ".job-card-container__link, .job-card-list__title--link, a[href*='/jobs/view/']"
      );

      if (!link) {
        console.log(
          "[LJF][content] first visible job card has no clickable link; skipping auto-select"
        );
        return;
      }

      console.log("[LJF][content] auto-clicking first visible job card");
      link.click();
    } catch (e) {
      console.error("[LJF][content] selectFirstVisibleJob error", e);
    }
  }

  function initObserver() {
    if (observer) return;
    console.log("[LJF][content] initObserver");
    observer = new MutationObserver(() => {
      if (!currentSettings.enabled) {
        // When filters are disabled we don't need to re-run applyFilters
        // on every DOM mutation; the list should behave like normal
        // LinkedIn.
        return;
      }
      applyFilters();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  async function init() {
    console.log("[LJF][content] init called");
    await loadSettings();
    applyFilters();
    initObserver();
    setupAudioContextGestureInit();
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log("[LJF][content] onMessage", message);
    if (!message || !message.type) {
      return;
    }

    if (message.type === "ljf-update-settings") {
      currentSettings = parseSettings(message.payload || {});
      try {
        chrome.storage.sync.set({ ljfSettings: message.payload || {} }, () => {
          console.log("[LJF][content] settings updated from message", currentSettings);
          applyFilters();
          if (typeof sendResponse === "function") {
            sendResponse({ ok: true });
          }
        });
      } catch (e) {
        console.error("[LJF][content] error saving settings from message", e);
        if (typeof sendResponse === "function") {
          sendResponse({ ok: false, error: e && e.message });
        }
      }
      return true; // keep the channel open for async response
    }

    if (message.type === "ljf-get-search-keyword") {
      try {
        const keyword = getLinkedInSearchKeyword();
        if (typeof sendResponse === "function") {
          sendResponse({ ok: true, keyword });
        }
      } catch (e) {
        console.error("[LJF][content] error getting search keyword", e);
        if (typeof sendResponse === "function") {
          sendResponse({ ok: false, error: e && e.message });
        }
      }
      return;
    }

    if (message.type === "ljf-get-search-location") {
      try {
        const location = getLinkedInSearchLocation();
        if (typeof sendResponse === "function") {
          sendResponse({ ok: true, location });
        }
      } catch (e) {
        console.error("[LJF][content] error getting search location", e);
        if (typeof sendResponse === "function") {
          sendResponse({ ok: false, error: e && e.message });
        }
      }
      return;
    }

    if (message.type === "ljf-reapply-filters") {
      console.log("[LJF][content] reapply-filters message received");
      applyFilters();
    }
  });

  if (document.readyState === "loading") {
    console.log("[LJF][content] document still loading, waiting for DOMContentLoaded");
    document.addEventListener("DOMContentLoaded", init);
  } else {
    console.log("[LJF][content] document already loaded, calling init immediately");
    init();
  }
})();
