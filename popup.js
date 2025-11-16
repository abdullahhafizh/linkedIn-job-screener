document.addEventListener("DOMContentLoaded", () => {
  console.log("[LJF][popup] DOMContentLoaded");

  const keywordInput = document.getElementById("keyword");
  const locationInput = document.getElementById("location");
  const easyApplyCheckbox = document.getElementById("easyApplyOnly");
  const excludePositionsInput = document.getElementById("excludePositions");
  const form = document.getElementById("filterForm");
  const filterEnabledCheckbox = document.getElementById("filterEnabled");
  const autoNextCheckbox = document.getElementById("autoNextOnEmpty");
  const applyButton = document.getElementById("applyButton");
  const clearKeywordButton = document.getElementById("clearKeyword");
  const clearLocationButton = document.getElementById("clearLocation");
  const clearExcludeButton = document.getElementById("clearExcludePositions");
  const clearAllButton = document.getElementById("clearAll");

  function loadSettings() {
    console.log("[LJF][popup] loadSettings called");
    try {
      chrome.storage.sync.get(["ljfSettings"], (data) => {
        const settings = data && data.ljfSettings ? data.ljfSettings : {};
        console.log("[LJF][popup] settings loaded from storage", data, settings);
        keywordInput.value = settings.keyword || "";
        locationInput.value = settings.location || "";
        easyApplyCheckbox.checked = Boolean(settings.easyApplyOnly);
        if (filterEnabledCheckbox) {
          filterEnabledCheckbox.checked =
            typeof settings.enabled === "boolean" ? settings.enabled : true;
        }
        if (autoNextCheckbox) {
          autoNextCheckbox.checked =
            typeof settings.autoNextOnEmpty === "boolean"
              ? settings.autoNextOnEmpty
              : true;
        }
        const exclude = settings.excludePositions || [];
        if (Array.isArray(exclude)) {
          excludePositionsInput.value = exclude.join(", ");
        } else if (typeof exclude === "string") {
          excludePositionsInput.value = exclude;
        }

        // After loading stored settings, always sync keyword & location
        // from the current LinkedIn Jobs page so readonly inputs reflect
        // the latest search box values.
        syncKeywordFromPage();
        syncLocationFromPage();
      });
    } catch (e) {
      console.error("[LJF][popup] loadSettings error", e);
    }
  }

  function syncKeywordFromPage() {
    console.log("[LJF][popup] syncKeywordFromPage called");
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || !tab.id || !tab.url) {
          return;
        }

        if (!tab.url.startsWith("https://www.linkedin.com/jobs/search")) {
          return;
        }

        chrome.tabs.sendMessage(
          tab.id,
          { type: "ljf-get-search-keyword" },
          (response) => {
            if (chrome.runtime.lastError) {
              console.error(
                "[LJF][popup] syncKeywordFromPage sendMessage error",
                chrome.runtime.lastError.message || chrome.runtime.lastError
              );
              return;
            }

            if (!response || typeof response.keyword !== "string") {
              console.log(
                "[LJF][popup] invalid keyword response from page, keeping current value",
                response
              );
              return;
            }

            keywordInput.value = response.keyword.trim();
            console.log(
              "[LJF][popup] keyword synced from page",
              keywordInput.value
            );
          }
        );
      });
    } catch (e) {
      console.error("[LJF][popup] syncKeywordFromPage error", e);
    }
  }

  function syncLocationFromPage() {
    console.log("[LJF][popup] syncLocationFromPage called");
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || !tab.id || !tab.url) {
          return;
        }

        if (!tab.url.startsWith("https://www.linkedin.com/jobs/search")) {
          return;
        }

        chrome.tabs.sendMessage(
          tab.id,
          { type: "ljf-get-search-location" },
          (response) => {
            if (chrome.runtime.lastError) {
              console.error(
                "[LJF][popup] syncLocationFromPage sendMessage error",
                chrome.runtime.lastError.message || chrome.runtime.lastError
              );
              return;
            }

            if (!response || typeof response.location !== "string") {
              console.log(
                "[LJF][popup] invalid location response from page, keeping current value",
                response
              );
              return;
            }

            locationInput.value = response.location.trim();
            console.log(
              "[LJF][popup] location synced from page",
              locationInput.value
            );
          }
        );
      });
    } catch (e) {
      console.error("[LJF][popup] syncLocationFromPage error", e);
    }
  }

  function saveSettings(event) {
    event.preventDefault();

    const settings = {
      keyword: keywordInput.value.trim(),
      location: locationInput.value.trim(),
      easyApplyOnly: easyApplyCheckbox.checked,
      enabled: filterEnabledCheckbox ? filterEnabledCheckbox.checked : true,
      autoNextOnEmpty: autoNextCheckbox ? autoNextCheckbox.checked : true,
      excludePositions: excludePositionsInput.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };

    console.log("[LJF][popup] saveSettings submit", settings);

    try {
      if (applyButton) {
        applyButton.classList.add("is-loading");
        applyButton.disabled = true;
      }

      chrome.storage.sync.set({ ljfSettings: settings }, () => {
        console.log("[LJF][popup] settings saved, querying active tab");
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const tab = tabs && tabs[0];
          if (!tab || !tab.id || !tab.url) {
            if (applyButton) {
              applyButton.classList.remove("is-loading");
              applyButton.disabled = false;
            }
            return;
          }

          if (!tab.url.startsWith("https://www.linkedin.com/jobs/search")) {
            if (applyButton) {
              applyButton.classList.remove("is-loading");
              applyButton.disabled = false;
            }
            return;
          }

          console.log("[LJF][popup] sending message to tab", tab.id, settings);
          chrome.tabs.sendMessage(
            tab.id,
            {
              type: "ljf-update-settings",
              payload: settings,
            },
            () => {
              if (chrome.runtime.lastError) {
                console.error(
                  "[LJF][popup] sendMessage error",
                  chrome.runtime.lastError.message || chrome.runtime.lastError
                );
              } else {
                console.log("[LJF][popup] sendMessage success");
              }
              if (applyButton) {
                applyButton.classList.remove("is-loading");
                applyButton.disabled = false;
              }
            }
          );
        });
      });
    } catch (e) {
      console.error("[LJF][popup] saveSettings error", e);
      if (applyButton) {
        applyButton.classList.remove("is-loading");
        applyButton.disabled = false;
      }
    }
  }

  loadSettings();
  if (form) {
    console.log("[LJF][popup] attaching submit handler");
    form.addEventListener("submit", saveSettings);
  } else {
  }

  function applySettings(settings) {
    try {
      chrome.storage.sync.set({ ljfSettings: settings }, () => {
        console.log("[LJF][popup] applySettings -> storage updated", settings);
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const tab = tabs && tabs[0];
          if (!tab || !tab.id || !tab.url) {
            return;
          }

          if (!tab.url.startsWith("https://www.linkedin.com/jobs/search")) {
            return;
          }

          chrome.tabs.sendMessage(tab.id, {
            type: "ljf-update-settings",
            payload: settings,
          });
        });
      });
    } catch (e) {
      console.error("[LJF][popup] applySettings error", e);
    }
  }

  function handleClearKeyword() {
    console.log("[LJF][popup] handleClearKeyword");
    keywordInput.value = "";
    if (autoNextCheckbox) {
      autoNextCheckbox.checked = false;
    }
    const settings = {
      keyword: "",
      location: locationInput.value.trim(),
      easyApplyOnly: easyApplyCheckbox.checked,
      enabled: filterEnabledCheckbox ? filterEnabledCheckbox.checked : true,
      autoNextOnEmpty: autoNextCheckbox ? autoNextCheckbox.checked : false,
      excludePositions: excludePositionsInput.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    applySettings(settings);
  }

  function handleClearLocation() {
    console.log("[LJF][popup] handleClearLocation");
    locationInput.value = "";
    if (autoNextCheckbox) {
      autoNextCheckbox.checked = false;
    }
    const settings = {
      keyword: keywordInput.value.trim(),
      location: "",
      easyApplyOnly: easyApplyCheckbox.checked,
      enabled: filterEnabledCheckbox ? filterEnabledCheckbox.checked : true,
      autoNextOnEmpty: autoNextCheckbox ? autoNextCheckbox.checked : false,
      excludePositions: excludePositionsInput.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    applySettings(settings);
  }

  function handleClearExclude() {
    console.log("[LJF][popup] handleClearExclude");
    excludePositionsInput.value = "";
    if (autoNextCheckbox) {
      autoNextCheckbox.checked = false;
    }
    const settings = {
      keyword: keywordInput.value.trim(),
      location: locationInput.value.trim(),
      easyApplyOnly: easyApplyCheckbox.checked,
      enabled: filterEnabledCheckbox ? filterEnabledCheckbox.checked : true,
      autoNextOnEmpty: autoNextCheckbox ? autoNextCheckbox.checked : false,
      excludePositions: [],
    };
    applySettings(settings);
  }

  function handleChangeExcludePositions() {
    console.log("[LJF][popup] handleChangeExcludePositions");
    const settings = {
      keyword: keywordInput.value.trim(),
      location: locationInput.value.trim(),
      easyApplyOnly: easyApplyCheckbox.checked,
      enabled: filterEnabledCheckbox ? filterEnabledCheckbox.checked : true,
      autoNextOnEmpty: autoNextCheckbox ? autoNextCheckbox.checked : true,
      excludePositions: excludePositionsInput.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    applySettings(settings);
  }

  function handleClearAll() {
    console.log("[LJF][popup] handleClearAll");
    keywordInput.value = "";
    locationInput.value = "";
    easyApplyCheckbox.checked = false;
    excludePositionsInput.value = "";
    if (autoNextCheckbox) {
      autoNextCheckbox.checked = false;
    }

    const clearedSettings = {
      keyword: "",
      location: "",
      easyApplyOnly: false,
      enabled: filterEnabledCheckbox ? filterEnabledCheckbox.checked : true,
      autoNextOnEmpty: autoNextCheckbox ? autoNextCheckbox.checked : false,
      excludePositions: [],
    };

    applySettings(clearedSettings);
  }

  if (clearKeywordButton) {
    clearKeywordButton.addEventListener("click", handleClearKeyword);
  }

  if (clearLocationButton) {
    clearLocationButton.addEventListener("click", handleClearLocation);
  }

  if (clearExcludeButton) {
    clearExcludeButton.addEventListener("click", handleClearExclude);
  }

  if (excludePositionsInput) {
    excludePositionsInput.addEventListener("keyup", handleChangeExcludePositions);
  }

  if (clearAllButton) {
    clearAllButton.addEventListener("click", handleClearAll);
  }

  function handleToggleEasyApply() {
    const settings = {
      keyword: keywordInput.value.trim(),
      location: locationInput.value.trim(),
      easyApplyOnly: easyApplyCheckbox.checked,
      enabled: filterEnabledCheckbox ? filterEnabledCheckbox.checked : true,
      autoNextOnEmpty: autoNextCheckbox ? autoNextCheckbox.checked : true,
      excludePositions: excludePositionsInput.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    console.log("[LJF][popup] handleToggleEasyApply", settings);
    applySettings(settings);
  }

  function handleToggleAutoNext() {
    const settings = {
      keyword: keywordInput.value.trim(),
      location: locationInput.value.trim(),
      easyApplyOnly: easyApplyCheckbox.checked,
      enabled: filterEnabledCheckbox ? filterEnabledCheckbox.checked : true,
      autoNextOnEmpty: autoNextCheckbox ? autoNextCheckbox.checked : true,
      excludePositions: excludePositionsInput.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    console.log("[LJF][popup] handleToggleAutoNext", settings);
    applySettings(settings);
  }

  function handleToggleFilterEnabled() {
    const settings = {
      keyword: keywordInput.value.trim(),
      location: locationInput.value.trim(),
      easyApplyOnly: easyApplyCheckbox.checked,
      enabled: filterEnabledCheckbox ? filterEnabledCheckbox.checked : true,
      autoNextOnEmpty: autoNextCheckbox ? autoNextCheckbox.checked : true,
      excludePositions: excludePositionsInput.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    console.log("[LJF][popup] handleToggleFilterEnabled", settings);
    applySettings(settings);
  }

  if (easyApplyCheckbox) {
    easyApplyCheckbox.addEventListener("change", handleToggleEasyApply);
  }

  if (autoNextCheckbox) {
    autoNextCheckbox.addEventListener("change", handleToggleAutoNext);
  }

  if (filterEnabledCheckbox) {
    filterEnabledCheckbox.addEventListener("change", handleToggleFilterEnabled);
  }
});
