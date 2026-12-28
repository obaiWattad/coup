# COUP Online — Permanent UI & Mobile-First Rules

Always follow these rules for every UI, CSS, layout, and feature change in this repository.

## 1. Mobile-First Zero-Scroll Gameplay
- `#screen-game` MUST fit completely inside a single mobile portrait viewport (`375×667` iPhone SE and `390×844` standard phones) with **zero page scroll**, **zero horizontal overflow**, and **zero scrollbar on `#players-seats-grid`**.
- This invariant applies to **every** player count (`2` through `10` players), including Inquisitor mode, Royal Decrees, Series, and Reformation Factions.
- Only modals, popovers, event logs, and the end-of-game podium (`GAME_OVER`) may scroll internally. Active turn play and reaction panels MUST be immediately visible and thumb-reachable without scrolling.

## 2. Simple, Calm, Uncrowded Seat Cards
- Opponent names MUST remain readable at a glance — never crushed into fragments like `...va` or `...per`. Always wrap rendered player names in `.seat-name-text` with `dir="auto"` (`unicode-bidi: plaintext`) for clean Arabic/English bidi display.
- Never crowd mobile in-game seat headers with redundant indicators:
  - Omit the duplicate `.seat-color-bar` dot on mobile seats (the colored `border-top` already identifies each player's color).
  - Hide `.bot-personality-pill` inside mobile in-game seats (keep personality pills visible in Lobby and on Desktop only).
- Keep secondary details on demand (Lobby, Desktop, modals/popovers) instead of crowding active mobile play.
- Use concise singular faction labels on seats (`موالٍ` / `إصلاحي` in Arabic, `Loyalist` / `Reformist` in English), and icon-only faction pills (`🛡️` / `🔥`) in ultra-compact `7–10` player mobile layouts.
- Hidden opponent mini cards MUST use the dark-royal CSS card back (`.card-back-royal`) rather than cropped white `back.jpg`, dead mini cards MUST keep their role pill legible without an oversized overlapping stamp, and `#players-seats-grid` MUST center odd last rows cleanly via Flexbox.

## 3. Deterministic Adaptive Density
- Drive mobile grid density from explicit data attributes rather than fragile heuristics:
  - `#players-seats-grid[data-opponents]`: `1` centered, `2`/`4` in 2 columns, `3`/`5–6` in 3 columns, `7–10` in ultra-compact 3-column mode with no scrollbar.
  - `#actions-buttons-grid[data-action-count]`: `10–11` actions (Reformation enabled) use a compact 3-column grid on mobile with no full-width button spanning (except `.must-coup-banner`), keeping every button visible without scrolling.
- Never add `max-height` + `overflow-y: auto` to `#players-seats-grid` on mobile.
- Keep `#my-coins-pill` and `#my-faction-pill` side-by-side inside `.my-meta-row` in the bottom hand dock.

## 4. Mandatory Mobile Visual Verification Gate
- Every UI or layout change MUST be visually verified in a real browser across:
  - Mobile `390×844` — both 4-player and 8-player (Reformation + Inquisitor) tables.
  - Mobile `375×667` (iPhone SE) — 8-player Reformation stress test.
  - Desktop `1280×800` — confirm full personality pills, color dots, and spacious layout remain intact.
- Confirm `0` console errors, `0` failed network requests, `scrollWidth <= innerWidth + 1`, `scrollHeight <= innerHeight + 1`, zero opponent-grid scrollbar, and readable opponent names before committing.
- Always bump `?v=` cache-busting query strings in `public/index.html` for modified CSS/JS files.
