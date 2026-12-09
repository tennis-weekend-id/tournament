# Tournament by Tennis Weekend

A mobile-first Progressive Web App (PWA) for organizing racket sports tournaments — supporting **Table Tennis**, **Tennis**, and **Padel** — built with the same architecture, tech stack, and Slate + Emerald design system as [MatchUp by Tennis Weekend](https://github.com/tennis-weekend-id/matchup).

---

## Tech Stack

- **Frontend:**
  - **React `19`** (`react`, `react-dom`)
  - **TypeScript `5.7`** (`strict: true`, `ES2022`, `react-jsx`)
  - **Vite `6`** (`@vitejs/plugin-react`, `base: './'`, manual chunk splitting for React, Firebase, and icons)
  - **Tailwind CSS v4** (`tailwindcss`, `@tailwindcss/vite`) with class-based dark mode (`@custom-variant dark (&:where(.dark, .dark *));`)
  - **React Router v7** (`react-router-dom`, `HashRouter` for static & GitHub Pages compatibility)
  - **Lucide Icons** (`lucide-react`)
- **Backend & Offline Sync:**
  - **Firebase `11`**:
    - **Firebase Authentication** (Email/Password with verification, Google, Apple, and Anonymous/Guest)
    - **Cloud Firestore** with `persistentLocalCache` + `persistentMultipleTabManager`
    - **Firebase Analytics** (optional, initialized when `VITE_FIREBASE_MEASUREMENT_ID` is set)
- **PWA & Versioning:**
  - **`vite-plugin-pwa` v2** (Workbox `autoUpdate` service worker + relative-path `manifest.webmanifest`)
  - Single-source-of-truth app version in `package.json`, injected at build time via `__APP_VERSION__` in `vite.config.ts`
- **Testing & CI/CD:**
  - **Vitest `5`** (`vitest run`)
  - **GitHub Pages** deployment via GitHub Actions (`.github/workflows/deploy.yml`, Node.js `22`)

---

## Color Design System

This project reuses **MatchUp's Slate + Emerald** color system with full **Light / Dark / System** theme support and sport-specific accents.

### 1. Theme Setup & Root Canvas

Tailwind CSS v4 dark mode is driven by `.dark` / `.light` classes on `<html>` (persisted in `localStorage`, defaulting to `system` via `prefers-color-scheme`):

```css
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

@layer base {
  html {
    color-scheme: light;
    background-color: #f8fafc; /* slate-50 */
  }

  html.dark {
    color-scheme: dark;
    background-color: #020617; /* slate-950 */
  }
}
```

| Token | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| **App Background / `theme-color`** | `#f8fafc` (`bg-slate-50`) | `#020617` (`dark:bg-slate-950`) | Root `<html>` / `<body>` canvas, PWA `theme-color` meta |
| **Primary Card / Surface** | `bg-white` (`#ffffff`) | `dark:bg-slate-900` (`#0f172a`) | Cards, modals, nav bars (`border-slate-200 dark:border-slate-800`) |
| **Inset / Secondary Surface** | `bg-slate-50` / `bg-slate-100` | `dark:bg-slate-800/70` / `dark:bg-slate-800` | Table headers, matchup boxes, secondary buttons |
| **Segmented Track / Active Tab** | Track `bg-slate-200/70`, Active `bg-white text-slate-900` | Track `dark:bg-slate-800`, Active `dark:bg-slate-700 dark:text-white` | Mode switchers, tab toggles |
| **Frosted Glass Chrome** | `bg-white/95 backdrop-blur-md` | `dark:bg-slate-900/95 backdrop-blur-md` | Sticky bottom navigation & safe-area top bar (`bg-slate-50/90 dark:bg-slate-950/90`) |
| **Modal Backdrop** | `bg-slate-950/60` | `dark:bg-black/75` | Confirmation dialogs & sheets |
| **Text Selection** | `selection:bg-emerald-200 selection:text-slate-900` | `dark:selection:bg-emerald-800 dark:selection:text-slate-100` | Global text highlight |

### 2. Typography & Neutral Hierarchy (`slate`)

| Role | Light Mode | Dark Mode |
| :--- | :--- | :--- |
| **Primary Heading & Titles** | `text-slate-900` (`#0f172a`) | `dark:text-slate-100` (`#f1f5f9`) |
| **Body & Secondary Labels** | `text-slate-700` / `text-slate-600` | `dark:text-slate-300` / `dark:text-slate-400` |
| **Muted Metadata & Placeholders** | `text-slate-500` / `text-slate-400` | `dark:text-slate-400` / `dark:text-slate-500` |
| **Borders & Dividers** | `border-slate-200` / `divide-slate-100` | `dark:border-slate-800` / `dark:divide-slate-800` |
| **Input Borders & Surfaces** | `border-slate-300 bg-white` | `dark:border-slate-700 dark:bg-slate-800` |

### 3. Brand Primary & Accent (`emerald` + `slate-900`)

- **Primary Brand CTA (`emerald-600` / `emerald-700`):**
  `bg-emerald-600 text-white hover:bg-emerald-700` (`#059669` → `#047857`)
- **Adaptive High-Contrast Action Button:**
  `bg-slate-900 text-white hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500`
- **Active Nav & Brand Subtitle:**
  `text-emerald-600 dark:text-emerald-400` (subtitle: `text-emerald-700 dark:text-emerald-400`)
- **Input Focus Ring:**
  `focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:focus:ring-emerald-900/60`
- **Brand Highlight Banner Gradient:**
  `border border-emerald-200 bg-linear-to-br from-slate-900 via-slate-900 to-emerald-950 text-white dark:border-emerald-800/70`

### 4. Sport-Specific Accents

Each sport has a dedicated hue across badges, filter pills, card left-accent borders (`border-l-4`), and soft surfaces:

| Sport | Hue | Badge / Pill (Light) | Badge / Pill (Dark) | Solid Active Pill | Card Accent Border |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Table Tennis** | `indigo` | `bg-indigo-50 text-indigo-700 border-indigo-200` | `dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800/80` | `bg-indigo-600 text-white border-indigo-600` | `border-l-indigo-500` (`bg-indigo-500` dot) |
| **Tennis** | `orange` | `bg-orange-50 text-orange-800 border-orange-200` | `dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-800/80` | `bg-orange-600 text-white border-orange-600` | `border-l-orange-500` (`bg-orange-500` dot) |
| **Padel** | `cyan` | `bg-cyan-50 text-cyan-800 border-cyan-200` | `dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-800/80` | `bg-cyan-700 text-white border-cyan-700` | `border-l-cyan-500` (`bg-cyan-500` dot) |

### 5. Semantic & Match-State Colors

| State / Meaning | Hue | Light Mode Classes | Dark Mode Classes |
| :--- | :--- | :--- | :--- |
| **Live / Completed / Joined / Win** | `emerald` | `border-emerald-200 bg-emerald-50 text-emerald-800` (card tint `bg-emerald-50/20`) | `dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300` (card tint `dark:bg-emerald-950/25`) |
| **On Court / Active Match / Confirmed** | `sky` | `border-sky-400 bg-sky-50/25 ring-1 ring-sky-200` · CTA `bg-sky-600 text-white` | `dark:border-sky-500 dark:bg-sky-950/30 dark:ring-sky-800/70` |
| **Upcoming / Scheduled** | `cyan` | `bg-cyan-50 text-cyan-800` | `dark:bg-cyan-950/70 dark:text-cyan-300` |
| **Waitlist / Conflict / Warning / Pending** | `amber` | `border-amber-300 bg-amber-50 text-amber-800` · CTA `bg-amber-500 text-white` | `dark:border-amber-700/80 dark:bg-amber-950/50 dark:text-amber-300` |
| **Error / Delete / Loss / Unread Dot** | `rose` | `border-rose-200 bg-rose-50 text-rose-700` · CTA `bg-rose-600 text-white` · Dot `bg-rose-500` | `dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300` |
| **Manual Seed / Special Tag** | `violet` | `bg-violet-50 text-violet-700` | `dark:bg-violet-950/70 dark:text-violet-300` |
| **Custom Tag / Neutral Accent** | `teal` | `border-teal-200 bg-teal-50 text-teal-800` | `dark:border-teal-800 dark:bg-teal-950/70 dark:text-teal-300` |

### 6. Leaderboard Podium & Export Hex Reference

- **Podium Rank Badges:**
  - **#1 (Gold):** `bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-700`
  - **#2 (Silver):** `bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600`
  - **#3 (Bronze):** `bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-700`
- **Hex / RGB Tokens (for PWA manifest, `<meta>`, and PDF exports):**
  - `slate950`: `#020617` (`rgb(2, 6, 23)`)
  - `slate900`: `#0F172A` (`rgb(15, 23, 42)`)
  - `slate700`: `#334155` (`rgb(51, 65, 85)`)
  - `slate500`: `#64748B` (`rgb(100, 116, 139)`)
  - `slate200`: `#E2E8F0` (`rgb(226, 232, 240)`)
  - `slate100`: `#F1F5F9` (`rgb(241, 245, 249)`)
  - `slate50`: `#F8FAFC` (`rgb(248, 250, 252)`)
  - `emerald700`: `#047857` (`rgb(4, 120, 87)`)
  - `emerald600`: `#059669` (`rgb(5, 150, 105)`)
  - `emerald50`: `#ECFDF5` (`rgb(236, 253, 245)`)
  - `rose600`: `#E11D48` (`rgb(225, 29, 72)`)

### 7. Layout & Mobile-First Ergonomics

- **Container Width:** `mx-auto max-w-lg px-4 pb-24 pt-4` (`max-w-md` on auth screens)
- **Corner Radii:** `rounded-3xl` (major cards/dialogs), `rounded-2xl` (feed cards & tab tracks), `rounded-xl` (buttons, inputs, inset boxes), `rounded-lg` (micro badges), `rounded-full` (status pills & avatars)
- **Touch Targets:** Minimum `min-h-[44px]` for primary controls, `min-h-[48px]` for OAuth buttons, `min-h-[56px]` for bottom navigation tabs
- **iOS / Android Safe Areas:** `viewport-fit=cover` with `.pt-safe` (`env(safe-area-inset-top)`) and `.pb-safe` (`max(0.5rem, env(safe-area-inset-bottom))`)

---

## Local Setup

### Prerequisites

- **Node.js `22+`** and npm
- **Git `2.42+`** (this repository uses Git **SHA-256** object format: `extensions.objectformat = sha256`)

### Steps

1. **Clone the repository**
   ```bash
   git clone https://github.com/tennis-weekend-id/tournament.git
   cd tournament
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure Firebase environment variables**
   Copy `.env.example` to `.env` and fill in your Firebase web app credentials:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   # Optional:
   VITE_FIREBASE_MEASUREMENT_ID=G-XXXXXXXXXX
   ```
   In Firebase Console:
   - **Authentication:** Enable Email/Password, Google, Apple (if used), and Anonymous sign-in providers.
   - **Cloud Firestore:** Deploy `firestore.rules` and `firestore.indexes.json`.

4. **Run locally**
   ```bash
   npm run dev
   ```

5. **Run typecheck, tests & production build**
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

---

## GitHub Pages Deployment

1. In your GitHub repository **Settings → Pages**, set **Source** to **GitHub Actions**.
2. Add the required `VITE_FIREBASE_*` keys (and optional `VITE_FIREBASE_MEASUREMENT_ID`) under **Settings → Secrets and variables → Actions**.
3. Push to `main` (or trigger manually via `workflow_dispatch`) to run `.github/workflows/deploy.yml`.
