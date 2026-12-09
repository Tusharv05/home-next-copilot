---
name: "Home Next Design System"
description: "Clean, friendly, high-trust Android mobile design system for Home Next, featuring a vibrant purple palette (#6E42E5) and soft lavender highlights (#EFEAFE), crisp 1px card borders, and clear Inter typography."
---

## Overview

Home Next is a calm, trustworthy home-services booking app for Indian households (Wagholi, Pune) featuring a **Home Passport** record and a **Home Care Agent** that surfaces at most one gentle reminder card at a time. The visual language is **Minimalist & Modern**: generous white card surfaces on a soft neutral page background, crisp 1px hairline borders instead of heavy shadows, and vibrant purple accents (`#6E42E5`) paired with soft lavender highlight strips (`#EFEAFE`) matching the reference style.

- **Target audience:** Homeowners and families in urban India who want dependable, transparent home maintenance without clutter, coupons, or upsells.
- **Emotional tone:** Calm, reassuring, clear, and neighborly.

## Colors

The palette pairs a crisp neutral light-mode foundation with a vibrant purple primary accent (`#6E42E5`) and soft lavender highlight container (`#EFEAFE`), plus warm amber (`#FEF3C7` / `#B45309`) reserved strictly for the single Home Care Agent reminder card and small status tags such as "High demand" and "Due soon".

- **Primary (`#6E42E5`):** Vibrant purple for primary buttons, selected states, active tab, map pin, and links.
- **Primary Container (`#EFEAFE`):** Soft lavender for highlight strips and selected pill chips.
- **On Primary Container (`#3B1E8A`):** Deep purple for high-contrast text on lavender strips and gradient banner endpoints.
- **Page (`#F6F6F7`) & Card (`#FFFFFF`):** Subtle tonal separation with `#D9DCE1` 1px borders.
- **Semantic Status:** Success (`#1F7A4D`), Error (`#B42318`), and Amber Warning (`#FEF3C7` surface with `#B45309` text).

```yaml
colors:
  primary: "#6E42E5"
  on-primary: "#FFFFFF"
  primary-container: "#EFEAFE"
  on-primary-container: "#3B1E8A"
  surface: "#FFFFFF"
  on-surface: "#111111"
  surface-page: "#F6F6F7"
  on-surface-variant: "#6B6F76"
  outline: "#D9DCE1"
  warning-container: "#FEF3C7"
  on-warning-container: "#B45309"
  success: "#1F7A4D"
  on-success: "#FFFFFF"
  error: "#B42318"
  on-error: "#FFFFFF"
```

## Typography

All text uses **Inter** across a tight, legible mobile hierarchy tailored for a 360 x 800 Android viewport. Every level maintains at least 4.5:1 contrast against its background.

```yaml
typography:
  title-lg:
    fontFamily: "Inter"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-sm:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  caption:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
  caption-medium:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Designed for a **360 x 800 portrait Android** viewport using a single-column fluid layout with **16px side padding** and a strict **8px spacing scale** (4px half-step only for tight icon-to-label gaps). Minimum **44px tap targets** are enforced across all interactive controls.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
```

## Elevation & Depth

Cards, chips, and list rows sit flat on the `#F6F6F7` page canvas using `#FFFFFF` fill and **1px `#D9DCE1` borders** with **zero drop shadow**. Shadows are used **only** on bottom sheets, modal overlays, and the sticky bottom bar / pinned primary action bar (`0 -2px 10px rgba(17, 17, 17, 0.06)`).

## Shapes

Friendly, approachable geometry with **12px** card and primary button radius, **8px** compact action button radius (such as the 36 x 72 Add button / stepper), and **full pill** radius (`9999px`) for 40px appliance/answer chips and small status tags.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel crisp and responsive without distracting flourishes. State transitions (such as Add button morphing to `- 1 +` stepper, or pill chip selection) complete in 120ms using `ease-out`. Sheets slide smoothly in 240ms.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Warm, plain-spoken, and respectful—never pushy or salesy.
- **No promotional noise:** Never show discounts, coupons, strike-through prices, offer strips, or membership banners anywhere. Plain ₹ prices appear only in booking lists and checkout.
- **Time phrasing:** Never write a number of days anywhere (never "14 days", "90 days", or "240 days"). Always use months, weeks, seasons, or natural phrases such as `"about 8 months ago"`, `"3 weeks ago"`, or `"before monsoon"`.
- **Locale:** Authentic Indian residential context—Wagholi, Pune; Indian Rupee (`₹`); user first name `Aarav`.
- **Icons:** Simple line icons (`Material Symbols Outlined`) or soft flat illustrations; no brand logos.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
