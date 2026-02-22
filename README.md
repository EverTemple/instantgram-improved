# Instantgram Improved

Chrome extension for extracting Instagram media with a hotkey, opening the media URL in a background tab, and downloading it automatically.

## Features

- Hotkey-driven extraction for Instagram posts, reels, and stories
- Background service worker command (`grab-media`) via Chrome extension shortcuts
- In-page shortcut configuration in `options.html`
- Download flow through Chrome Downloads API

## Requirements

- Google Chrome (Manifest V3 support)
- Access to `https://www.instagram.com/*`

## Local Setup

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this project directory.
5. Optional: set the global shortcut at `chrome://extensions/shortcuts` for `grab-media`.

## Usage

1. Open Instagram in Chrome.
2. Navigate to a post, reel, or story.
3. Trigger the extension shortcut (default: `Ctrl+Shift+Y`, macOS: `Command+Shift+Y`).
4. The extension extracts media, opens the media URL in a background tab, and starts download.

## Project Structure

- `manifest.json`: Chrome extension manifest and permissions
- `background.js`: command handling and download orchestration
- `content.js`: page messaging bridge and in-page hotkey logic
- `instantgram.js`: media extraction logic
- `instantgram_bundle.js`: bundled extraction fallback
- `options.html` / `options.js`: settings page UI and persistence

## Development Notes

- This repository is plain JavaScript (no build step required).
- Keep extension permissions minimal and aligned to feature needs.
- When editing extractor logic, test on feed posts, modal posts, reels, and stories.

## Contributing

See `CONTRIBUTING.md` for branch, commit, and review conventions.
