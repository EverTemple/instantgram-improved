# AGENTS Guide

This file defines practical constraints for coding agents working in this repository.

## Context

- Project type: Chrome extension (Manifest V3)
- Language: plain JavaScript + HTML
- No package manager or build tooling required for normal edits

## Key Files

- `manifest.json`: extension metadata, permissions, script wiring
- `background.js`: command entrypoint and download orchestration
- `content.js`: content-script messaging and in-page trigger handling
- `instantgram.js`: main extractor logic for visible media
- `instantgram_bundle.js`: fallback extraction bundle
- `options.html` + `options.js`: extension settings UI and storage

## Editing Rules

- Keep changes minimal and targeted.
- Preserve manifest version and permission discipline.
- Prefer defensive checks when touching extraction logic.
- Avoid adding dependencies unless explicitly requested.

## Validation Checklist

After behavior changes, manually verify:

1. Shortcut command still fires on `https://www.instagram.com/*`.
2. Extraction works on feed posts, reels, and stories.
3. Downloads start without blocking the active tab.
4. Temporary tabs close as expected.

## Commit Convention

Use Conventional Commits, for example:

- `feat: add fallback for missing video currentSrc`
- `fix: guard against null tab id in command handler`
- `docs: document shortcut setup in readme`
