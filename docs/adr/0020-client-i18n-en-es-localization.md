# ADR 0020: Per-Device Client-Side English / Spanish Localization (`en` / `es`)

- **Status**: Accepted
- **Date**: 2026-12-22

---

## 1. Context

JlightCalendar serves bilingual households, extended families (such as grandparents sharing a wall calendar), and mixed-language friend or travel groups. Different devices connected to the same Household Galaxy or Ephemeral Comet often prefer different UI languages: for example, a kitchen wall tablet or parent's phone in English (`en`) and a grandparent's tablet or partner's phone in Spanish (`es`).

Adding localization via heavy URL-segment routing (`/[locale]/...`) or server-side middleware redirects would complicate:
- Deep links and capability-link sharing (`/?comet=CMT-...`, `/?join=GLX-...`),
- NextAuth Google OAuth callback routes,
- Zero-flicker instant toggling on mounted wall kiosks without full page reloads, and
- Dependency footprint for a lightweight Next.js 15 App Router web app.

Meanwhile, JlightCalendar already uses a clean, proven **per-device client engine** for its Material Archetype Theme Studio (`src/lib/theme.ts`), persisting preferences in `localStorage`, reflecting them on `document.documentElement`, and notifying mounted components via a `CustomEvent` + `MutationObserver`.

---

## 2. Decision

### 2.1 Per-Device Localization Engine (`src/lib/i18n.ts`)
Mirror the architecture and ergonomics of `src/lib/theme.ts`:
- Supported locales: `export type AppLocale = "en" | "es";` with `LOCALE_OPTIONS` exposing English (`en`, `EN`, `English`) and Spanish (`es`, `ES`, `Español`).
- **Per-Device Persistence**: Stored in `localStorage` under `jlight_app_locale` (default `"en"`).
- **Normalization**: `resolveLocale(raw)` normalizes regional tags (`"es-ES"`, `"es-MX"`, `"es-419"`, `"ES_ar"`, etc.) to `"es"`, `"en*"` to `"en"`, and unknown/empty values safely to `"en"`.
- **DOM & Event Synchronization**: `applyLocale(locale)` persists the choice, sets `document.documentElement.lang` and `document.documentElement.setAttribute("data-locale", option.id)`, and dispatches `new CustomEvent("jlight-locale-change", { detail: option.id })`.
- **Boot Initialization**: `src/components/providers.tsx` calls `applyLocale(getSavedLocale())` on mount directly alongside `applyTheme(getSavedTheme())`.
- **Hooks & Typed Translation Dictionary**:
  - `useActiveLocale()` subscribes to `jlight-locale-change` and a `MutationObserver` on `data-locale`.
  - `useTranslation()` returns `{ locale, setLocale, t, dateLocale }` where `t(key, params)` resolves strongly-typed `TranslationKey` entries with `{{param}}` interpolation and `dateLocale` provides `date-fns/locale`'s `enUS` or `es`.

### 2.2 Localized Dates & Natural, Warm Spanish Copy
- Date headers, weekday labels, week ranges, ambient clocks, and meal planner day headings use `date-fns` with `dateLocale` (`enUS` / `es`).
- All user-facing UI strings across authenticated views, modals, banners, and the unauthenticated landing page are translated into natural, neutral Latin American / international Spanish while preserving the `JlightCalendar` brand name and intentional proper theme/lore terms (e.g., `Mocha`, `Matcha`, `Nordic Yule`, `El Buff (∅)`).

### 2.3 Zero Database or API Schema Changes
- All persisted enum values, category identifiers, and API payloads remain invariant in English (`"groceries"`, `"packing"`, `"todo"`, `"breakfast"`, `"lunch"`, `"dinner"`, `"daily"`, `"weekly"`, `"biweekly"`, `"monthly"`, `"All Day"`, etc.).
- Only presentation labels are localized in the UI layer, preserving 100% backward compatibility with existing Turso/SQLite data, RFC 5545 `.ics` import/export, and the autonomous Agent REST API / CLI.

### 2.4 Accessible Language Switchers
- **App Shell (`KioskHeader`)**: Borderless utility language switcher (`data-testid="locale-switcher"`, `>= 48px x 48px` touch target) placed in the desktop utility strip and mobile Row 2, allowing 1-tap switching between `EN` and `ES`.
- **Landing Page (`LandingPage`)**: Matching compact `EN | ES` switcher in the top navbar so unauthenticated visitors and Ephemeral Comet guests can switch languages immediately before signing in.

### 2.5 Automated Parity Guard (`tests/unit.test.ts`)
- Unit tests enforce:
  - 100% key parity between `TRANSLATIONS.en` and `TRANSLATIONS.es`,
  - Zero empty strings in either dictionary,
  - Identical `{{placeholder}}` token sets for every translation key,
  - `resolveLocale()` regional normalization and `translate()` interpolation in both languages, and
  - Continued React Rules-of-Hooks AST compliance across all files in `src/`.

---

## 3. Consequences

- **Positive**:
  - Instant, zero-reload language toggling per device—two members of the same Household Galaxy or Comet can view the exact same shared calendar in English and Spanish simultaneously.
  - Zero runtime dependencies beyond `date-fns` (already installed) and zero changes to database schemas, OAuth flows, or shareable invite URLs.
  - TypeScript compile-time key checking plus automated CI parity tests prevent translation drift as new features are added.
- **Negative / Trade-offs**:
  - Initial SSR HTML defaults to `lang="en"` before client hydration applies a saved `"es"` preference from `localStorage` (identical to the per-device Theme Studio behavior).
  - Adding a future third language requires adding a new `Record<TranslationKey, string>` dictionary and `date-fns/locale` mapping in `src/lib/i18n.ts`, which TypeScript and the CI parity test will automatically enforce.
