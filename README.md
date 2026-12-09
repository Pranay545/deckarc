# DECKARC

**DECKARC** is a local-first desk for planning DJ sets around tempo, Camelot harmonic mixing, and an intentional energy arc. Import a folder of tracks, read BPM and key in the browser, score every transition, auto-arrange the running order, rehearse with previews, and take Markdown notes, a cue sheet, or CSV to the booth.

Built with Next.js (App Router), React 19, TypeScript, Tailwind CSS, and Vitest. No account, no backend, no uploads — audio is analysed on your machine and the planner persists to `localStorage`.

---

## Quick start

Requirements: **Node.js 18.18+** (Node 20 or 22 recommended) and npm.

```bash
cd ~/Desktop/setlist-arc-planner
npm install
npm run dev
```

Open <http://localhost:3000>.

The app opens to a blank desk: **My Crate** and **Untitled Setlist** both start with zero tracks, no example audio, and no preset suggestions. Drop your own audio into the Crate — `.mp3`, `.wav`, `.flac`, `.m4a`, or `.ogg` — or select a folder, and analysis, matching, the energy arc, scoring, phrase calculator, and exports all activate from your uploads.

Production build:

```bash
npm run build
npm run start
```

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js dev server on port 3000 |
| `npm run build` | Type-check and create an optimised production build |
| `npm run start` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint 9 flat config with `eslint-config-next` |
| `npm test` | Run the Vitest suite once |
| `npm run test:watch` | Run Vitest in watch mode |

The suite contains **51 tests across 8 files** covering Camelot relationships, BPM half/double-time matching, energy curves, transition scoring, sequencing/auto-arrange, persistence sanitisation, filename metadata parsing, and all three export formats.

---

## The workspace

DECKARC is a two-column desk:

- **Left — Crate.** Active crate selector, import controls, search/filters, and a scannable list of every track with inline BPM, Camelot key, energy, duration, preview, edit, and add controls.
- **Top right — Setlist.** The running order with per-slot transition scores, effective BPM, energy targets, inline tuning, locks, and move/remove controls. A health strip summarises the whole night.
- **Below — Arc and Inspector.** The energy/tempo chart sits under the setlist; the tabbed Inspector switches between **Scoring & Weights**, **Phrase Calculator**, and **Export** so only one tool is open at a time.

The visual language is a midnight analog deck: near-black surfaces, 1px low-opacity rules, editorial display type, amber and crimson accents, cyan key tags, and tabular mono figures. Subtle film grain and tactile dark-hardware controls keep it closer to a studio instrument than a dashboard.

### Setlist health and weak links

The setlist header reports overall score, average blend, arc fit, average energy, BPM span, Camelot key spread, and runtime. The lowest adjacent transition is called out as **Weakest link** with its index and score. If a remaining crate track would improve that slot, **Best fit from crate** shows the candidate and blend score; one click swaps it in.

### Inline tuning

Press **Tune** on any slot to edit BPM, Camelot key, energy, and cue-in without opening the full editor. BPM and cue fields commit on blur or Enter so you can clear and retype them safely. Half-time/double-time matches display an **effective BPM** next to the track’s native BPM.

### Keyboard shortcuts

Shortcuts are ignored while typing in an input, select, textarea, or content-editable field.

| Key | Action |
| --- | --- |
| `Space` | Play / pause the preview player |
| `←` / `→` | Seek the preview back / forward 8 seconds |
| `↑` / `↓` or `K` / `J` | Select the previous / next setlist slot |
| `L` | Lock or unlock the selected slot |
| `Esc` | Close the preview player or track editor |

The preview transport also exposes **Cue**, **−16s**, **+16s**, and **+32s** jumps, a directly draggable scrubber, elapsed/duration readouts, and BPM/key badges.

---

## Crate workflow

1. Put audio in any folder — for example `~/Desktop/DJ-Crate`.
2. Click **Folder** in the Crate panel and choose it, or drag a folder or individual files onto the drop zone.
3. The app walks folders recursively, filters to `.mp3`, `.wav`, `.flac`, `.m4a`, and `.ogg`, and analyses each file locally.
4. Re-select the folder after adding files to reconnect previews and reuse cached analysis.

Audio files are never copied into this repository and never uploaded. `.gitignore` blocks audio/video extensions, `.DS_Store`, and `/DJ-Crate/`.

### Why the folder must be re-selected after a reload

Browsers do not grant a page persistent read access to arbitrary local folders. DECKARC persists the metadata it derived (BPM, key, duration, cues) keyed by a fingerprint of `relative path + file name + size + last modified time`, but the audio handles themselves cannot survive a reload. Re-selecting the same folder reconnects previews and reuses analysis for unchanged files.

---

## Feature tour

### Crate

- Multiple crates with create and switch.
- Imports append to the active crate, so your own folder structure and crate naming stay under your control. Nothing is seeded or preloaded.
- Filter by text, source (`local-file`, `manual`), Camelot key, BPM range, and sort by crate order, BPM, key, energy, or title.
- Every track is editable: title, artist, BPM (20–300), Camelot key, energy (1–10), duration, cue in/out, notes, and source.
- Web Audio preview for local files: seek, cue jumps, stop-on-switch, and object URL revocation when a file is replaced or the player closes.
- **Clear all data** removes every saved crate, setlist, weight, and cached analysis after confirmation.

### Setlist

- Add tracks from the crate, tune them inline, reorder with **↑/↓**, remove, and **lock** them in place.
- The next-track suggestion ranks remaining crate tracks against the current closer and the next slot’s energy target; **Append** adds the top candidate.
- **Auto-Arrange** reorders the tracks already in the setlist (it never adds or removes tracks) and preserves locked positions.
- **Duplicate** clones the active setlist, tracks, curve, and custom targets.
- Three built-in energy curves plus per-slot **Custom** targets:
  - **Warm-up → Peak → Cool-down** (default): smooth rise to 9.4 around 68% of the set, then a release to 4.0.
  - **Steady Build**: low start to a high finish.
  - **High-Energy Roller**: four sine-wave surges around 7.6 ± 1.5.
  - **Custom per-slot targets**: position-based; targets stay with the slot when tracks move.
- Responsive SVG arc chart plotting energy, target arc, and BPM. Transitions below 60 are marked and highlighted.

### Scoring & Weights

- Live harmonic / BPM / energy weight sliders (normalised automatically), BPM tolerance (0.5–12), and a half/double-time toggle.
- Four one-click presets: Balanced, Harmonic-first, Tempo-locked, Arc-led.
- Per-transition lines show the 0–100 score, harmonic/tempo/energy sub-scores, a human-readable reason, and warnings.

### Phrase Calculator

Enter a BPM and a phrase length (8, 16, or 32 bars) to get one-bar timing, the full phrase duration, and a double-phrase duration for phrasing drops and cue points.

### Exports

- **Markdown**: setlist table, transition notes, weights, and a verify-by-ear reminder.
- **Cue sheet**: fixed-width TXT with start/end times, BPM, key, energy/target, cue points, file length, and transition notes.
- **CSV**: RFC 4180 escaping, UTF-8, generated timestamps, scores, warnings, source, and fingerprint.

Filenames use `setlist-slug-YYYY-MM-DD.md|txt|csv`. Download or copy each format independently.

---

## How the scores work

All scoring lives in `src/lib/` and is deterministic — the same tracks, order, curve, and settings always produce the same numbers. There is no randomness in evaluation or optimisation.

### Transition total

For each adjacent pair A → B:

```
total = harmonic × Hw + tempo × Bw + energy × Ew
```

Weights are clamped at zero and normalised to sum to 1.0, so `45 / 30 / 25` is effectively `0.45 / 0.30 / 0.25`.

If any component is severely bad — harmonic `< 30`, tempo `< 25`, or energy fit `< 20` — the weighted total is capped at **59.5**. Genuine clashes stay visibly below the weak-transition threshold instead of hiding inside a good average.

### Harmonic score (Camelot)

Wheel distance is the shortest signed distance in `-6..+5` positions.

| Relationship | Score |
| --- | ---: |
| Same key | 100 |
| Relative major/minor (same number, other letter) | 90 |
| ±1, same wheel letter | 94 |
| ±1, cross-wheel (diagonal mood shift) | 78 |
| ±2, same letter | 72 |
| ±2, cross-wheel (intentional jump) | 52 |
| ±3 | 48 |
| ±4 or ±5 (distant) | 34 |
| ±6 (tritone) | 16 |

Warnings are attached to tritone, three-step, and distant moves.

### Tempo score

Let `tolerance` be the BPM tolerance setting (default **±4**) and `δ` the absolute effective BPM delta.

| Range | Score |
| --- | --- |
| `δ ≤ tolerance` | `100 − (δ / tolerance) × 15` → 100 down to 85 |
| `tolerance < δ ≤ 2×tol` | `85 − ((δ − tol) / tol) × 20` → 85 down to 65 |
| `2×tol < δ ≤ 3×tol` | `65 − ((δ − 2tol) / tol) × 20` → 65 down to 45 |
| `3×tol < δ ≤ 4.5×tol` | `45 − ((δ − 3tol) / tol) × 25` → 45 down to 7.5 |
| beyond | 8 |

Half-time and double-time are evaluated as `B × 0.5` and `B × 2` and receive a slightly lower ceiling. They are only chosen when they beat direct matching and the residual gap is at most `2.5 × tolerance`. The UI surfaces the resulting **effective BPM** so a 64 BPM track matching a 128 BPM neighbour is shown as ≈ 128 BPM effective.

### Energy score

Each slot has a target from the selected curve. Two things are measured:

```
fit      = clamp(100 − |trackEnergy − targetEnergy| × 14, 0, 100)
movement = clamp(100 − |actualDelta − targetDelta| × 18, 0, 100)
energy   = fit × 0.62 + movement × 0.38
```

`fit` asks “is this track at the right intensity for this point in the night?”; `movement` asks “did the intensity move in the direction and by the amount the arc asked for?” A track can be individually on-target but still score poorly if the transition into it breaks the shape of the curve.

### Setlist statistics

- **Transition score** = mean of all adjacent transition totals.
- **Arc fit** = mean of `energyFitScore(track.energy, slotTarget)` over all slots.
- **Overall** = mean over all slots of the transition score into that slot (or its energy fit for the opener).
- **Weakest transition** = lowest adjacent score; the chart highlights anything below 60.
- Runtime uses playable duration: `cueOut − cueIn`, with cue out defaulting to file duration.

### Auto-arrange and suggestions

Auto-arrange uses a bounded beam search (`sequencing.ts`) over permutations of the current setlist, scoring complete arrangements with the same functions as the UI. Locked tracks stay at their existing absolute indexes. Because it only reorders existing tracks, it can improve blend scores but cannot fix a missing energy level — add or remove tracks yourself.

The search is deterministic: equal-scoring arrangements resolve by stable candidate ordering, and repeating it on an already-optimal order reports “Setlist already optimised”.

Suggestions score each remaining crate track by the transition from the current closer plus energy fit for the next slot, and explain the strongest candidate. Suggestions never auto-add; you choose **Append**.

---

## Audio analysis

Local files are decoded with the Web Audio API and analysed on the main thread by a small custom DSP engine (`arc-audio-v1`):

- **BPM**: mono mixdown at 22.05 kHz, onset-energy envelope, autocorrelation across a plausible tempo range, octave correction. A confidence value is stored internally.
- **Key**: FFT chroma (4096-point frames, 55 Hz–5 kHz, peak picking) correlated against Krumhansl–Schmuckler major/minor profiles; the best pitch class and mode map to Camelot.
- **Duration**: decoded buffer length, with an `<audio>` metadata fallback if decoding fails.
- Analysis reads at most the first **180 seconds**, starting at 8% into the file (capped at 30 s), to keep imports fast.

### Limitations to plan around

- **Estimates are starting points.** Sparse intros, beatless ambient sections, swung rhythms, triplet feels, and tempo changes can produce octave errors or drift.
- **Key detection is chroma-based**, so percussive tracks, atonal sound design, pitch-shifted vocals, and long modal passages can confuse it. Relative major/minor confusion is the most common failure.
- **Half/double-time scoring is a safety net, not proof.** A 174 BPM drum & bass track and an 87 BPM hip-hop track can match numerically while feeling completely different in a blend.
- **The engine analyses a window, not the whole track.** A track that changes key or tempo later may be mislabeled.
- **FLAC/M4A/OGG support depends on the browser decoder.** If `decodeAudioData` fails, the file still imports with filename-derived metadata and a duration fallback where possible, but BPM/key fall back to neutral defaults and are marked as needing verification.
- **No beatgrid, phrasing, or downbeat detection.** Cue points are manual. Use the Phrase Calculator to work out bar lengths and cue deliberately.
- **Cached analysis is keyed by path + name + size + modified time.** Re-encoding without changing size or timestamp could reuse stale results — rescan or clear site data if something looks wrong.
- Always verify BPM, key, and cues by ear before a gig. The exports repeat this reminder.

---

## Persistence and privacy

- Single `localStorage` key: **`setlist-arc-planner.state.v1`**, containing crates, tracks, setlists, active selections, scoring settings, and the analysis cache.
- Reads and writes are wrapped: malformed JSON, unknown schema versions, bad keys, non-finite numbers, and quota/privacy-mode failures are handled without crashing. Invalid persisted data falls back to defaults.
- Per-track audio `File` objects and object URLs are **never** persisted. Only derived metadata is stored.
- The header shows storage state: `Saved`, `Session only`, `Storage full`, or `Loading`.
- Clearing site data or using **Clear all data** removes everything.
- No network requests are made for your library, analysis, or exports. The app is entirely client-side after the initial page load.

---

## Project structure

```
src/
  app/
    layout.tsx        metadata, theme colour, root layout
    page.tsx          renders <Planner />
    globals.css       midnight theme, grain, hardware controls, faders, chart motion
  components/
    Planner.tsx       workspace composition, shortcut model, preview/editor orchestration
    Header.tsx        DECKARC brand, setlist name, track/runtime/score, storage state
    CratePanel.tsx    import, filters, crate management, track rows
    SetlistPanel.tsx  order, health strip, weak-link callout, auto-arrange, empty arc
    SetlistSlot.tsx   slot row, transition detail, inline tuning, cue controls
    ArcChart.tsx      responsive SVG energy/BPM chart
    ScoringPanel.tsx  weights, tolerance, presets
    ExportPanel.tsx   Markdown / cue sheet / CSV actions
    PhraseBar.tsx     phrase and bar calculator
    PreviewPlayer.tsx fixed bottom preview transport
    TrackEditor.tsx   validated metadata editor modal
    Toast.tsx         non-blocking status messages
    icons.tsx         inline SVG icons
    ui.tsx            shared buttons, badges, panels, selects, fields
  hooks/
    usePlannerState.ts  state, persistence, imports, analysis, preview
  lib/
    types.ts          domain types and constants
    camelot.ts        wheel maths, relations, musical key names
    bpm.ts            clamping, formatting, tempo scoring
    energy.ts         curves, targets, energy fit/movement
    tracks.ts         sanitisation, duration, time formatting
    scoring.ts        transition and setlist analysis, presets
    sequencing.ts     beam-search auto-arrange and suggestions
    defaults.ts       empty crate and setlist factories
    persistence.ts    localStorage schema, parsing, reset helpers
    file-metadata.ts  filename parsing, fingerprints, audio filtering
    file-drop.ts      drag/drop directory traversal
    audio-analysis.ts Web Audio BPM/key estimation
    export.ts         Markdown, cue sheet, CSV builders
    ids.ts            deterministic ids
    browser-download.ts clipboard/download helpers
    __tests__/        Vitest unit tests
```

Domain logic is deliberately framework-free: `src/lib` has no React or DOM dependencies except the browser-specific audio, download, and drop helpers. Components only render and dispatch actions.

---

## Design notes

- Midnight studio ground (`#07080B`), quiet surfaces (`#0D1016`, `#12161F`), bone text (`#F4F1EA`), muted slate (`#A1A1AA`), 1px hairlines, amber (`#F59E0B` / `#FBBF24`) for active actions and arc energy, crimson (`#E11D48`) for focal markers, and restrained cyan (`#7DD3FC`) / lime (`#A3E635`) for harmonic and health states — no neon glows or generic card chrome.
- Type pairs **Fraunces** for editorial display headings with **Space Grotesk** for human text and **JetBrains Mono** for tabular BPM, Camelot, timestamp, and score figures (loaded through `next/font`).
- A fine film-grain layer, vinyl groove rings, dark hardware dropdowns, and amber faders give the desk a tactile analog feel; the booth preview bar uses the same transport language.
- Monospace tabular numerals keep BPM columns, scores, Camelot keys, and timings aligned.
- Layout is a single column on narrow screens and an asymmetric two-column desk from `xl`; the crate becomes a narrow sticky rail and the setlist takes the wide editorial field.
- Sections are framed by scale, weight, alignment, and hairlines rather than uniform bordered cards.
- All interactive controls have visible focus states and accessible labels; the chart carries a text summary and each transition has a written reason.
- Track rows use native buttons and inputs — no drag-only reordering — and the shortcut model works alongside keyboard and assistive technology.

---

## Troubleshooting

**Folder selection does nothing / files are not analysed**
Use a current Chrome, Edge, Firefox, or Safari. Some browsers block `webkitdirectory` in private windows. Try the individual file picker instead.

**BPM or key looks wrong**
Tune the slot inline or open the track editor and type the correct value; edits persist. Analysis is a convenience, not a source of truth.

**Preview is disabled**
Manually created tracks have no audio source. Import a real file to enable preview.

**“Session only” or changes do not survive reload**
Private browsing, blocked site data, or a full quota can prevent `localStorage`. The app remains usable for the session but will not persist.

**A transition is highlighted even though the tracks look compatible**
Check the sub-scores. A severe harmonic, tempo, or energy clash caps the total at 59.5 by design. Open the transition card to see the warning and the reason.

**Auto-arrange moved my intended opener**
Targets are position-based, not track-based. Lock the opener before arranging if its slot matters musically.

---

## Verification checklist

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

There is no demo data: the checklist above confirms a clean build, and the app starts blank so you can verify the empty states, then import a small folder to watch analysis, scoring, and the arc populate from your own tracks.
