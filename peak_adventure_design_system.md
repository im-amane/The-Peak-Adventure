---
name: "Peak Adventure — Darkrise Sci-Fi System"
description: "Mature dark sci-fi design system for Peak Adventure, a 16:9 Darkrise-inspired 3D/2D action RPG running in Telegram Bot DM and Group Chats."
---

## Overview

Peak Adventure is a mature, dark sci-fi action RPG inspired by **Darkrise**, designed for **16:9 widescreen** play inside **Telegram Mini Apps** (both Bot DM and Group Chats). The visual language uses deep obsidian-slate surfaces (`#0C1322`), razor-sharp cyan plasma accents (`#89CEFF` / `#006591`), and crimson threat highlights (`#CC003C`)—avoiding any bright cartoon aesthetic.

## Colors

Dark mode is the **default and primary theme** for Peak Adventure. Deep slate-navy surfaces replace pure black to prevent text halation while keeping 3D overworld and 2D combat lighting dramatic.

- **Primary:** Cyan Plasma (`#89CEFF` on dark surfaces, `#006591` for light/filled buttons) for main CTAs, active world nodes, and shields.
- **Secondary:** Crimson Reactor (`#FFB3B6` / `#CC003C`) for boss threats, PvP duels, and critical hits.
- **Tertiary:** Amber Relic (`#FFB86E` / `#DE8712`) for rare crystals, loot drops, and currency.

```yaml
colors:
  accent: "#0EA5E9"
  success: "#10B981"
  warning: "#F59E0B"
  light:
    primary: "#006591"
    on-primary: "#FFFFFF"
    primary-container: "#0EA5E9"
    on-primary-container: "#003751"
    secondary: "#BA0035"
    on-secondary: "#FFFFFF"
    secondary-container: "#E21E49"
    on-secondary-container: "#FFFBFF"
    tertiary: "#8A5100"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#DE8712"
    on-tertiary-container: "#4D2B00"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F9F9FF"
    on-background: "#141B2B"
    surface: "#F9F9FF"
    surface-dim: "#D3DAEF"
    surface-bright: "#F9F9FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F1F3FF"
    surface-container: "#E9EDFF"
    surface-container-high: "#E1E8FD"
    surface-container-highest: "#DCE2F7"
    on-surface: "#141B2B"
    surface-variant: "#DAE4EE"
    on-surface-variant: "#3E4850"
    outline: "#6E7881"
    outline-variant: "#BEC8D2"
    inverse-surface: "#293040"
    inverse-on-surface: "#EDF0FF"
    inverse-primary: "#89CEFF"
  dark:
    primary: "#89CEFF"
    on-primary: "#00344D"
    primary-container: "#0EA5E9"
    on-primary-container: "#003751"
    secondary: "#FFB3B6"
    on-secondary: "#68001A"
    secondary-container: "#CC003C"
    on-secondary-container: "#FFDCDC"
    tertiary: "#FFB86E"
    on-tertiary: "#492900"
    tertiary-container: "#DE8712"
    on-tertiary-container: "#4D2B00"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#0C1322"
    on-background: "#DCE2F7"
    surface: "#0C1322"
    surface-dim: "#0C1322"
    surface-bright: "#323949"
    surface-container-lowest: "#070E1D"
    surface-container-low: "#141B2B"
    surface-container: "#191F2F"
    surface-container-high: "#232A3A"
    surface-container-highest: "#2E3545"
    on-surface: "#DCE2F7"
    surface-variant: "#3E4850"
    on-surface-variant: "#BEC8D2"
    outline: "#88929B"
    outline-variant: "#3E4850"
    inverse-surface: "#DCE2F7"
    inverse-on-surface: "#293040"
    inverse-primary: "#006591"
```

## Typography

**Armata** delivers sharp, technical sci-fi authority for titles and HUD headers. **Commissioner** keeps story dialogue and mission logs crisp and readable. **Source Code Pro** renders tabular combat power, level indices (`01–25`), crystal counts, and server-verified reward metrics.

```yaml
typography:
  display-lg:
    fontFamily: "Armata"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.25px
  display-lg-mobile:
    fontFamily: "Armata"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Armata"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Armata"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Commissioner"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Commissioner"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 17px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Designed for **16:9 widescreen** (`1280×720`) inside Telegram Mini App frames. HUD controls hug the perimeter (`16px` safe margin) so the central 3D overworld or 2D combat stage remains unobstructed. Quest status is collapsed to a single compact icon button that expands on tap.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 24px
  page-margin: 16px
```

## Elevation & Depth

Surfaces step from `#0C1322` base to `#141B2B` and `#191F2F` panels framed by crisp `1px` `outline-variant` (`#3E4850`) technical borders. Buildings, HUD frames, and interactive cards use sharp `1px` borders with subtle cyan or crimson active states.

## Shapes

Sharp, tactical sci-fi geometry: `8px` (`DEFAULT`) for HUD panels and cards, `6px` (`sm`) for icon buttons and quest toggles, and `full` pills only for status indicators and crystal counters.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 10px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Snappy, mechanical sci-fi transitions: `90ms` state changes on HUD icon buttons and `200ms` drawer/quest-panel reveals.

```yaml
motion:
  state-change:
    duration: 90ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 140ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Mature, atmospheric, high-stakes sci-fi—focused on narrative weight and tactical clarity.
- **Quest HUD:** Never show long quest text on the main viewport; display a compact Quest icon button that opens the full story/mission sheet on tap.
- **Numbers:** Always `tabular-nums` for Level (`01–25`), PWR, Crystal shards, and verified reward balances.
