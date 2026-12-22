# ADR 0016: Material Archetype Theme Engine, OSL Light-Spill & Hue-Preserving Member Colors

- **Status**: Accepted
- **Date**: 2026-10-20
- **Reference**: [Visual Aesthetic & Interface Design Reference](https://docs.tomasmed.dev/docs/visual-aesthetic.md)

## Context

Previously, `JlightCalendar` supported only two hardcoded themes (`milky-way` and `halloween`). The legacy `halloween` theme relied on full-screen animated SVG spiders/webs (`HalloweenWhimsy`), novelty `Creepster` display typography, and uncoordinated neon borders. Additionally, several UI surfaces suffered from visual noise identified in our Visual Aesthetic Reference:
1. Header utility buttons (Weather, Theme, Info, Sleep) were boxed inside pill borders, competing with primary view switcher tabs.
2. Active states mixed disparate pill styles across views.
3. Selected calendar cells stacked an outer ring *and* an inner circular badge ("double-hatting").
4. Mobile month cells used blurry circular glowing dots instead of crisp architectural indicators.
5. Family member colors were applied as raw saturated hex values, which clashed when switching between warm matte themes, daylight themes, and high-contrast OSL dark themes—yet families are attached to their personal semantic colors (e.g., "Green", "Pink", "Purple").

## Decision

1. **Two Material Archetypes & 9 Curated Palettes (`src/lib/theme.ts`, `src/app/globals.css`)**:
   - **Archetype A ("Super Creamy" — Matte PBT Keycaps, `data-archetype="creamy"`)**:
     - `mocha` (Default — Warm Cocoa & Espresso, aliases legacy `milky-way`)
     - `matcha` (Earthy Botanical Slate & Roasted Matcha)
     - `oat` (Nordic Warm Stone & Terracotta Clay)
     - `latte` (Daylight Alabaster & Espresso Ink)
   - **Archetype B ("Cyberpunk & Seasonal OSL" — Object Source Lighting, `data-archetype="osl"`)**:
     - `over-volt-blue` (Abyssal Navy & Electric Cyan)
     - `yakuza-purple` (Obsidian Violet & Neon Magenta)
     - `red-dragon` (Carbon Crimson & Laser Red)
     - `neon-green` (Deep Matrix Slate & Acid Phosphor Green)
     - `halloween` ("All Hallows" — Reworked Obsidian Violet-Black, Pumpkin Phosphor `#ff7518`, & Witchcraft Violet `#b026ff`, replacing `<HalloweenWhimsy />` and `Creepster`).
   - **Mother-Color Rule**: Every palette mixes 5–8% of its primary ambient hue into its void, deep, surface, card, and border tokens. Zero pure `#000000` or `#FFFFFF` values are permitted.
   - **Per-Device Persistence**: Active theme selection remains stored per-device in `localStorage` (`jlight_app_theme`).

2. **Hue-Preserving Member Color Adaptation (`adaptMemberColor`)**:
   - Inhabitant hex colors remain untouched in SQLite (`inhabitants.color`).
   - At render time, `adaptMemberColor(rawHex, activeTheme)` converts the member's color to HSL, strictly locks the semantic Hue ($H$), and adapts Saturation ($S$), Lightness ($L$), and a subtle 8–10% RGB undertone blend of the active theme's Mother-Color:
     - **Creamy Dark**: Desaturates harsh neons into chalky pastel keycap pigments ($S \in [48\%, 65\%], L \in [66\%, 76\%]$).
     - **Creamy Daylight (`latte`)**: Deepens lightness for crisp contrast on warm alabaster paper ($S \in [50\%, 68\%], L \in [36\%, 46\%]$).
     - **Cyberpunk / Seasonal OSL**: Boosts phosphor vibrancy ($S \in [82\%, 95\%], L \in [60\%, 70\%]$).

3. **OSL Left-Lip Cards & Single-Anchor Focus States**:
   - Event pills, Chore cards, Meal cards, and List items use a `3px solid` left border in the adapted member color with a directional horizontal glaze (`22%` opacity at the left lip fading to `4%` across the card body).
   - `.theme-focus-pill` automatically switches between a raised matte PBT keycap (`1px solid` top highlight + `2px` bottom lip) in `creamy` themes and a 3-layer fluorescent OSL light-spill (`inset` source + ambient drop shadow) in `osl` themes.

## Consequences

- Switching between any of the 9 themes immediately transforms surface materiality, focus physics, and member color harmony without altering any database records or confusing users about which color belongs to which family member.
- Removing `HalloweenWhimsy` and `Creepster` reduces DOM/animation overhead on low-power wall kiosks while keeping seasonal themes cohesive within the archetype system.

## Amendment (2026-12-22): Winter Seasonal Rotation — Nordic Yule (`christmas`)

- **Retired**: `halloween` ("All Hallows") has been phased out of Theme Studio. Devices with `jlight_app_theme="halloween"` saved in `localStorage` automatically resolve to `christmas` via `resolveTheme()`, and `[data-theme="halloween"]` aliases to `[data-theme="christmas"]` in `globals.css`.
- **Added**: `christmas` ("Nordic Yule — Evergreen & Holly") joins **Archetype A ("Super Creamy" — Matte PBT Keycaps)** with deep evergreen charcoal & pine-needle surfaces (`#141D1A`–`#2E423B`), warm birch-cream text (`#F0E8DC`), matte holly-berry keycaps (`#E26D6F`), champagne-gold tension (`#E8C57B`), and a subtle CSS-only fairy-light bokeh background gradient (zero JS/DOM animation overhead).

## Amendment (2026-12-22): All-Out Christmas Spirit Theme — North Pole (`north-pole`)

- **Added**: `north-pole` ("North Pole — All-Out Holiday") joins **Archetype B ("Fluorescent OSL")**, creating a symmetric **5 Creamy + 5 OSL (10 palettes)** Theme Studio alongside the restrained `christmas` ("Nordic Yule") palette.
- **Explicitly Approved Festive Deviation**: Unlike the minimalist restraint applied to all other themes, `north-pole` intentionally adds scoped seasonal flair when `[data-theme="north-pole"]` is active: candy-cane diagonal trim, glowing ornament-style `.theme-today-badge`, golden starlight clock/heading text glow, multi-layered hearth/pine/gold radial gradients, and a lightweight `ChristmasSpiritOverlay` (twinkling SVG/CSS fairy-light garland, 20 pure-CSS GPU-composited falling snowflakes, and desktop corner holly sprigs).
- **Guardrails Preserved**: Zero pure `#000000`/`#FFFFFF` palette tokens (Mother-Color rule intact), `pointer-events-none` and `aria-hidden="true"` on all decorative layers, `z-[35]` snow / `z-[45]` top garland (below `z-50` modals and Night Sleep OLED mode), zero `requestAnimationFrame` loops, and full `@media (prefers-reduced-motion: reduce)` calm static fallback.

