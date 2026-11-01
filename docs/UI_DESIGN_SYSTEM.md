# KumbhGo mobile design system

This document describes the shared visual foundation used by the visitor and partner React Native CLI apps. The apps share brand tokens and controls while keeping their own navigation, screen hierarchy, partner workflows, and visitor discovery flows.

## Source of truth

- Visitor theme and primitives: `KumbhGo/src/core/theme/theme.ts`, `KumbhGo/src/shared/components/Kit.tsx`
- Partner theme and primitives: `KumbhGoPartner/src/core/theme/theme.ts`, `KumbhGoPartner/src/shared/components/Kit.tsx`
- Both themes intentionally use matching palette, typography, spacing, radius, elevation, and component tokens. Keep token changes synchronized.
- Icons use the existing `lucide-react-native` package and text uses the existing Plus Jakarta Sans fonts.

## Color

The existing saffron and terracotta identity is retained. Light mode uses a warm neutral canvas and white cards; dark mode uses layered brown-black surfaces instead of pure black. Status colors have separate foreground and soft-background tokens, and every status badge includes an icon and text.

| Token | Light | Dark | Use |
|---|---|---|---|
| Background | `#FAF7F3` | `#15110F` | Screen canvas |
| Surface | `#FFFFFF` | `#211A16` | Cards and controls |
| Raised surface | `#FFFFFF` | `#2A211D` | Raised cards and overlays |
| Ink | `#321A12` | `#FFF4E5` | Primary text |
| Muted | `#6C564C` | `#CBB5A5` | Supporting text |
| Primary | `#AC320C` | `#FFA56F` | Brand actions and focus |
| Soft primary | `#F5E8DE` | `#3A2920` | Selected and quiet controls |
| Success | `#246441` | `#94D6AA` | Approved and active states |
| Warning | `#815100` | `#FFD07C` | Pending or incomplete states |
| Error | `#AD2929` | `#FFB4AB` | Rejected or failed states |
| Info | `#205E66` | `#92D2DA` | Informational states |
| Border | `#E6D7CB` | `#4B3A31` | Dividers and outlines |

Gold (`#FFC247` light, `#FFD16A` dark) remains a supporting accent. It is not used for small text on light surfaces.

## Type, spacing, and geometry

- Font family: Plus Jakarta Sans Regular, SemiBold, and Bold, already bundled in both apps.
- Type scale: 12 px eyebrow and caption, 13 px labels, 15 px body and buttons, 16 px card titles, 19 px section titles, 30 px page titles, and 34 px display titles. Line heights are defined with the scale in each theme.
- Spacing scale: 4, 8, 16, 24, 32, and 40 px. Screens use a 20 px gutter, 16 px content gap, and 760 px maximum content width.
- Radii: 12, 16, 22, and 28 px, plus a pill radius for badges.
- Buttons and inputs use a 52 px minimum height. Icon actions and clear-search actions target at least 44–48 px. Cards use subtle elevation rather than heavy shadows.

## Shared controls

`Kit.tsx` provides safe-area-aware `Page`, `Heading`, `Button`, `Field`, `SearchField`, `SearchEntry`, `Choice`, `Tile`, `CategoryTile`, `SectionHeader`, `StatusBadge`, and `Message` primitives. Inputs show a focus outline; buttons expose disabled/loading states and pressed feedback; choices expose radio checked state and a visible selected check; search has an accessible clear action; status badges pair labels with state icons and semantic colors.

Status tone selection is based on the actual status string returned by the application state. `APPROVED` and `ACTIVE` are success; pending, draft, and resubmission states are warning; rejected, expired, cancelled, and suspended states are errors; `TRIAL` is informational. Unknown values remain neutral.

## Screen coverage in this update

- Both apps: matching light/dark token systems, focus states, compact selected choices, search controls, status badges, image sizes, progress track, and bottom-tab typography/height.
- Visitor: home discovery entry, direct links to the existing food, stay, parking, bus, guide, place, and local-partner directories, plus the existing ride and journey actions. Explore and category directory now distinguish no results from request errors, with clearable search and consistent result headings. Detail photos use shared media dimensions.
- Partner: onboarding choices use full-width selection cards and an accessible multi-step progress bar. Dashboard and profile verification/subscription states are status badges populated from the current profile; partner-type dashboards retain their existing data and distinct layouts while presenting verification and subscription states consistently.

## Signature motion and depth

The visitor and partner welcome screens share a Kumbh-inspired ghat-and-river illustration, and the visitor home uses it in the primary discovery hero. It is drawn with the existing `react-native-svg` dependency and animated with React Native `Animated` transforms (`perspective`, small X/Y tilt, vertical float, and a moving orbit). This keeps the artwork resolution-independent and avoids a new native 3D runtime or large animation dependency. It is intentionally 3D-inspired vector depth rather than a real-time 3D scene. Shared `Page` containers also enter with a short native-driven fade and 10 px lift, so transitions follow the same motion language across visitor and partner screens.

Motion uses the native driver, runs only while its owning screen is active, and stops when the component unmounts or the screen loses focus. The component listens to the platform reduced-motion setting and renders a static illustration when motion is disabled. The visual is decorative and hidden from accessibility services; all actions remain regular accessible controls. The partner type picker uses compact icon cards with a visible selected state while preserving all eight existing types.

This motion treatment currently covers the welcome and visitor home surfaces. Feature-specific operational screens retain their existing layouts and are not represented as having received a full redesign in this pass.

No routes, partner types, API contracts, backend behavior, dependencies, or existing product actions were changed for this design work. The established eight partner types and each partner-specific dashboard and onboarding flow remain present.

## Validation and limits

Both app type checks and test suites pass: 23 visitor tests and 46 partner tests. Both Android debug builds succeeded. ESLint reports no errors; the visitor has two inline-style warnings and the partner app has 47 inline-style and `no-void` warnings. On a connected Redmi 8, both apps installed and their Metro bundles loaded. The partner welcome screen rendered; the visitor app restored an existing ride form, which was left untouched. No fatal React Native exception was logged. Authentication, maps, permissions, and API-backed journeys were not exercised on-device because no staging API or test credentials were configured. Custom layouts in maps, account/settings, and domain-specific detail/management screens remain feature-owned and were not individually redesigned beyond the shared components and theme tokens.
