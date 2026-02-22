# Contributing

## Workflow

1. Create a branch from `main`.
2. Make focused changes.
3. Validate manually in Chrome (see Testing section).
4. Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages.
5. Open a pull request with clear test notes.

## Commit Message Convention

Use this format:

`<type>: <short imperative summary>`

Common types:

- `feat:` new features
- `fix:` bug fixes
- `docs:` documentation-only changes
- `refactor:` internal code changes without behavior change
- `test:` tests added or changed
- `chore:` maintenance/config changes
- `ci:` CI/CD related updates

Examples:

- `feat: improve story media detection in extractor`
- `fix: avoid running shortcut outside instagram.com`
- `docs: add local extension setup guide`

## Pull Request Expectations

- Keep PR scope narrow and reviewable.
- Explain behavior changes and edge cases tested.
- Include screenshots for options page UI changes.
- Note permission changes in `manifest.json` explicitly.

## Testing (Manual)

Before opening a PR:

1. Load extension in Chrome (`chrome://extensions`).
2. Verify hotkey works on feed post, modal post, reel, and story.
3. Confirm download starts and tabs are cleaned up.
4. Confirm options page saves and restores shortcut preferences.
