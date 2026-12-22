# Specification: General Improvements, Date Sync, Weather & Multi-Device UX

## 1. Calendar Real-Time Synchronization & Navigation

- **Live Date Sync**:
  - The calendar view initializes to the active system date (`new Date()`).
  - The "Today" highlight dynamically matches the actual date displayed in the kiosk clock.
  - Tapping "Today" returns navigation to the current date regardless of active view.
- **Dynamic Week & Day Views**:
  - Switching to "Week" view dynamically calculates the 7 calendar days of the active week (Monday to Sunday).
  - Lateral navigation buttons (`<` and `>`) shift backward/forward by 7 days in Week view, by 1 day in Day view, and by 1 month in Month view.
  - Header displays accurate week ranges (e.g. `Sep 21 – Sep 27, 2026`).
- **Touch Swipe Gestures**:
  - Horizontal swiping on touchscreen devices triggers navigation:
    - Swipe Right-to-Left (`deltaX < -50`): triggers next period (`nextPeriod`), mirroring the forward chevron.
    - Swipe Left-to-Right (`deltaX > 50`): triggers previous period (`prevPeriod`), mirroring the backward chevron.

## 2. Ambient Weather Integration

- **Real-Time Data**:
  - Automatically fetches current temperature and WMO weather condition from Open-Meteo API.
  - Detects location via IP geolocation with fallback to Eastern Time / NYC default.
  - Maps WMO codes to Lucide icons (Sun, CloudSun, CloudRain, Snowflake, CloudLightning, Moon).
- **Weather.com Redirection**:
  - Weather readout functions as an interactive touch link.
  - On click/tap, opens `https://weather.com/weather/today/l/${lat},${lon}` in a new tab.

## 3. Database Persistence & Member Attribution

- **Chores**:
  - Chores are loaded from `/api/chores` and assigned to family members.
  - Tapping a chore toggles completion status in the database (Turso in cloud, SQLite in local dev/CI) and atomically updates the member's star balance.
  - Chores can be filtered by member chip (`Everyone` or specific member).
- **Lists**:
  - Grocery, packing, and to-do items are stored in the database and loaded from `/api/lists`.
  - Items display who added them (with member avatar/color dot and optional AI agent badge).
  - Batch "Clear Completed" deletes completed items from the database.
- **Meals**:
  - Weekly meal planner loads from `/api/meals`.
  - Dinners display assigned family cook/chef.
  - "+ Grocery List" button writes meal ingredients directly into the `list_items` table.

## 4. Multi-Device Ergonomics

- **Mobile Viewport (~Samsung Galaxy S26 / 360px–412px)**:
  - Top header is organized into two compact rows (Row 1: Weather + unified Galaxy & Account Hub switcher; Row 2: Language `EN`/`ES`, Theme Studio, Changelog, Display/Fullscreen, and Night Sleep — with Google Login/Profile and `.ics` Import/Export consolidated inside the Galaxy & Account Hub modal so every button keeps `48×48px` targets with zero clipping).
  - Central navigation tabs shift to a fixed bottom navigation bar (`MobileNavBar`) with `>= 48px` touch targets.
  - Monthly calendar cells render crisp horizontal micro-bars (`h-1.5 rounded-[2px]`) in each member's adapted color instead of wrapped text pills, paired with a live scrollable agenda pane below.
- **Tablet & Wall Kiosk (~iPad / 768px - 1280px+)**:
  - Top kiosk header retains full tab bar with archetype-aware `.theme-focus-pill` active states and the unified Galaxy & Account Hub dropdown.
  - Monthly calendar cells render full OSL Left-Lip event pills with time and title.
  - All interactive buttons maintain `>= 44px-48px` hit targets.

## 5. Material Archetype Theme Studio & Hue-Preserving Member Colors

- **10 Curated Palettes Across 2 Archetypes**:
  - **Super Creamy (Matte PBT Keycaps)**: `mocha` (Default), `matcha`, `oat`, `latte` (Daylight), and `christmas` (Nordic Yule — serene seasonal evergreen charcoal & matte holly-red with subtle CSS-only fairy-light bokeh).
  - **Cyberpunk & Holiday OSL (Fluorescent Light-Spill)**: `over-volt-blue`, `yakuza-purple`, `red-dragon`, `neon-green`, and `north-pole` (North Pole — all-out Christmas spirit with deep snowy pine night, Santa crimson, tinsel gold, candy-cane trim, ornament today badge, twinkling fairy-light garland, corner holly sprigs, and pure-CSS falling snowfall respecting `prefers-reduced-motion`).
- **Per-Device Persistence & Seasonal Migration**:
  - Stored in `localStorage` under `jlight_app_theme` (`milky-way` automatically aliases to `mocha`; retired seasonal `halloween` automatically migrates to `christmas`).
- **Hue-Preserving Member Color Adaptation**:
  - Member colors preserve their semantic hue ($H$) while adapting saturation, lightness, and Mother-Color undertone across Creamy Dark, Creamy Daylight, and Cyberpunk OSL themes.

## 6. Per-Device Localization (English & Español)

- **Client-Side i18n Engine (`src/lib/i18n.ts`)**:
  - Modeled after `src/lib/theme.ts`, supports English (`en`) and Spanish (`es`) with per-device persistence in `localStorage` under `jlight_app_locale` (default `"en"`).
  - Initializes on app mount in `Providers` (`applyLocale(getSavedLocale())`), syncing `document.documentElement.lang`, `data-locale`, and broadcasting `"jlight-locale-change"` for instant zero-reload updates across all mounted components.
- **Localized Date & Time Formatting**:
  - Calendar headers, weekday grids, week ranges, ambient clocks, Night Sleep overlay, Screensaver HUD, and Meal Planner dates format dynamically using `date-fns/locale` (`enUS` / `es`).
- **Accessible Language Switchers**:
  - `KioskHeader` provides a borderless utility switcher (`>= 48px` touch target, `data-testid="locale-switcher"`) opening a centered modal on mobile (`< md`) and a localized dropdown on desktop (`>= md`).
  - `LandingPage` provides a compact 1-tap `EN`/`ES` toggle on `<640px` phones (`data-testid="locale-switcher-mobile"`) and a segmented `EN | ES` pill on `>=640px` screens (`data-testid="locale-switcher"`).
- **Data & API Invariance**:
  - Persisted database values, category slugs, and REST API payloads remain unchanged; only display strings are translated. Automated CI tests enforce 100% key and `{{placeholder}}` parity between English and Spanish dictionaries.

