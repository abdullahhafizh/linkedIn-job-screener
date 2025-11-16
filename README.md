# LinkedIn Job Screener 🔍💼

Chrome extension that filters LinkedIn job search results by keyword, location, Easy Apply, and excluded positions, with an option to auto-skip pages that have no matching jobs.

## Features ✨

- **Filter by search keyword and location**
  - Uses the keyword and location from the LinkedIn Jobs search bar.
- **Easy Apply only**
  - Show only jobs that support LinkedIn Easy Apply.
- **Exclude positions**
  - Hide jobs whose titles contain any of your excluded terms (comma-separated).
- **Hide already applied jobs**
  - Automatically hide cards that indicate you have already applied.
- **Auto-next on empty page**
  - Automatically click “Next” when no jobs remain visible after filtering.
- **Non-destructive UI**
  - Filters are applied on the client side only; nothing is sent outside your browser.
- **Persistent settings**
  - All options are stored using `chrome.storage.sync` and reused across sessions.

## How it works ⚙️

- A **content script** runs on LinkedIn job search pages:
  - Observes the job list using `MutationObserver`.
  - Hides job cards that do not match your criteria.
  - Auto-selects the first visible job and optionally auto-advances pages.
- A **popup UI** lets you configure:
  - Keyword and location (synced from the LinkedIn Jobs search fields).
  - Easy Apply only toggle.
  - Auto-next when no jobs are visible.
  - Comma-separated list of excluded position terms.
- Settings are stored in `chrome.storage.sync` and pushed to the content script via `chrome.tabs.sendMessage`.

## Installation (from source) 🧩

1. **Clone or download** this repository.
2. Open **Google Chrome** (or another Chromium-based browser).
3. Go to `chrome://extensions/`.
4. Enable **Developer mode** (toggle in the top-right).
5. Click **“Load unpacked”**.
6. Select the folder containing:
   - manifest.json
   - content-script.js
   - popup.html
   - popup.js

The extension should now appear in your toolbar.

## Usage 🚀

1. Open a **LinkedIn Jobs search** page, e.g.  
   `https://www.linkedin.com/jobs/search`
2. Click the **LinkedIn Job Screener** extension icon to open the popup.
3. In the popup:
   - **Enable filter**: master toggle to turn filtering on/off.
   - **Position**: read-only; mirrors the LinkedIn search keyword.
   - **Location**: read-only; mirrors the LinkedIn search location.
   - **Show Easy Apply only**: hides jobs that are not Easy Apply.
   - **Auto next when page has no results**: automatically go to the next page when all jobs are filtered out.
   - **Exclude positions (comma-separated)**: e.g.  
     `mobile, senior manager, based`
4. Close the popup and browse the jobs list:
   - Jobs that don’t match your criteria are hidden.
   - Already applied jobs are hidden.
   - When a page becomes empty and auto-next is enabled, the extension will click “Next” for you.

## Development 🛠️

- **Content script logs** use the prefix `[LJF][content]`.
- **Popup logs** use the prefix `[LJF][popup]`.
- To iterate:
  1. Make changes to the source files.
  2. Go to `chrome://extensions/`.
  3. Click **“Reload”** on the LinkedIn Job Screener extension.
  4. Refresh the LinkedIn Jobs tab if needed.

### Files 📁

- manifest.json – Chrome Extension Manifest V3 configuration.
- content-script.js – main filtering logic injected into LinkedIn Jobs pages.
- popup.html – popup UI markup and styles.
- popup.js – popup logic and communication with the content script.

## License 📄

This project is open source. See the `LICENSE` file for details.