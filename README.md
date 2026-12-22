# CARBON — Aim Telemetry & Sensitivity Finder Suite

**CARBON** (`https://github.com/dioxide-bot/carbon`) is a zero-dependency web recreation of *Oblivity — Find your perfect Sensitivity*, engineered with **Vite**, **strict TypeScript**, **Canvas 2D 3D perspective projection**, **procedural Web Audio synthesis**, and **Vanilla CSS**.

It combines an adaptive multi-round **Sensitivity Finder**, a **3D Aim Trainer** with real-time mouse path visualizers, a **3D Replay & Mistake Timeline Analyzer**, a **12-game Sensitivity & MDH ADS Converter**, and a **Valorant-style 1px Crosshair & Visuals Studio**.

---

## Download & Play (No Coding Required)

Go to **[GitHub Releases → Latest Release](https://github.com/dioxide-bot/carbon/releases/latest)** and download the build for your system:

| Platform | Download | How to Run |
| :--- | :--- | :--- |
| **Windows (Native Desktop)** | `CARBON-1.0.0-Windows-Portable.exe` or `CARBON-1.0.0-win-x64.exe` | Double-click to run (press `F11` for fullscreen) |
| **macOS (Native Desktop)** | `CARBON-1.0.0-mac-*.dmg` | Open `.dmg` and drag **CARBON** to Applications |
| **Linux (Native Desktop)** | `CARBON-1.0.0-linux-x86_64.AppImage` | `chmod +x CARBON-*.AppImage && ./CARBON-*.AppImage` |
| **Instant-Play (All OS, 52 KB)** | `CARBON-v1.0.0-InstantPlay.zip` | Unzip and double-click `Play-CARBON-Windows.bat` (or `CARBON.html`) — runs 100% offline with zero install |

---

## Core Systems

### 1. Adaptive Sensitivity Finder
- **Gaussian Kernel Regression**: Evaluates performance across your playable `[minCm360, maxCm360]` range with confidence bands (`upper` / `lower` weighted standard deviation) and automatically pinpoints your optimal `cm/360°` and converted in-game sensitivity.
- **Data Falloff (Recency Decay)**: Exponential decay weighting ($w = e^{-\lambda \cdot \text{age}}$) reduces the influence of early warmup rounds so current mechanical consistency dominates the regression curve.
- **Custom Performance Formula Engine**: Safe recursive-descent math parser (zero `eval` / `new Function`) with 4 presets (**Balanced**, **Tactical FPS**, **Tracking & Arena**, **Speed & Switching**) and live custom expressions using normalized variables:
  `score`, `accuracy`, `deviation`, `overshoot`, `undershoot`, `smoothness`, `ttk`, `efficiency`.
- **Exploration / Exploitation Sampler**: Early rounds cover the largest untested `cm/360°` gaps; later rounds alternate between tightening around the optimum and verifying unexplored regions.
- **Calibration Diagnostics**: Automatic advisories for early calibration sample size, unequal scenario distribution, and unsuitable large-target scenarios (e.g., Gridshot).

### 2. 3D Aim Trainer & Mouse Path Visualizers
- **14 Built-In Scenarios** spanning **Flicking** (*Boxed Microflicks*, *Sixshot Precision*, *Gridshot Reflex*, *Wide Angle Pokeball*), **Tracking** (*Smoothness Sphere*, *Close Fast Strafes*, *Strafe Microtrack*, *Vertical Popcorn Bounce*, *Reactive Air Strafe*), **Switching** (*Switch 360 Kinetic*, *Angle Hold Switch*, *Cluster Micro-Switch*), and **Special** (*Metronome Precision 110*, *Optimal Pathing Chain*).
- **4 Real-Time Mouse Path Visualizers**:
  - **Optimal Shortest Path**: Live vector from crosshair to the optimal target.
  - **Simple Target Line**: Direct visual cue toward active targets.
  - **Static Reality Check**: Anchors your flick origin to compare straight-line discipline against actual curve.
  - **Predict Target Movement**: Lead indicator projecting moving-target velocity vectors.
  - Plus toggleable **Player Mouse Trail**, **Metronome (60–220 BPM)**, and sinusoidal **Sens Randomizer (±%)**.
- **Smart Play Engine**: Inspects recent telemetry (smoothness, path deviation, overshoot) to adaptively recommend your highest-leverage drill while honoring Like (`▲`) / Dislike (`▼`) preferences.
- **Daily Routines**: 4 structured protocols (*TacFPS Precision Warmup*, *Tracking Smoothness Lab*, *Pathing & Tempo Protocol*, *Complete CARBON Benchmark*) with ergonomic warmup cues.
- **Custom Scenario Creator**: Configure scoring mode (`click`, `track`, `switch`), target shape (`sphere`, `headshot`, `capsule`), strafe physics (`static`, `linear`, `arc`, `reactive`, gravity-driven `popcorn`), target HP, arena dimensions, magazine size, and reload-on-kill.

### 3. Analysis & 3D Replay Space
- **Frame-Accurate 3D Replay Viewport**: Re-renders recorded yaw/pitch and 3D target snapshots at `0.1x`, `0.25x`, `0.5x`, `1x`, or `2x` playback speed with toggleable **Optimal Aim Path** and **Actual Mouse Trail** overlays.
- **Interactive Mistake Timeline Scrubber**: Visualizes timestamped markers for **Kill**, **Overshoot**, **Undershoot**, **Miss**, and **Path Deviation** — scrub anywhere or click any marker to jump directly to the mistake.
- **Mechanical Telemetry & Radar Diagnostics**: Computes Score, Accuracy %, KPM, Avg TTK, Reaction Time, Path Deviation (°), Overshoot / Undershoot %, RMS-Jerk Aiming Smoothness %, Mouse Speed (°/s), and Path Efficiency %, paired with a 5-axis SVG diagnostic radar and targeted coaching insights.

### 4. 12-Game Sensitivity & MDH ADS Converter
- **12 Supported Games**: VALORANT, Counter-Strike 2, Apex Legends, Overwatch 2, THE FINALS, Fortnite, Call of Duty / Warzone, Rainbow Six Siege, Quake / Source Engine, Battlefield 2042, PUBG: Battlegrounds, and CARBON Native (`cm/360`).
- **Universal Readouts**: Instant target in-game sensitivity, `cm/360°`, `in/360°`, `eDPI`, and `deg/mm`, plus a full 12-game quick-reference matrix and one-click **Apply to CARBON Trainer**.
- **ADS / Scope MDH Converter**: Computes zoom sensitivity multipliers using **0% Focal Length**, **75% MDH**, or **100% MDH** Monitor Distance Horizontal matching.

### 5. Crosshair Editor, Simulated Stretched Resolution & Procedural Audio
- **Valorant-Style 1px Crosshair Studio**: Dual dark/light live canvas preview with exact odd-thickness top-left pixel centering, 4 pro presets, outlines, center dot, and T-shape toggle.
- **Simulated Stretched Resolution**: Supports `16:9`, `16:10`, `4:3`, `5:4`, and `1:1` horizontal camera projection stretching while keeping HUD and menus crisp and unstretched, alongside decimal FOV precision (`valorant`, `overwatch`, `cs2`, `apex`, `vertical`).
- **Procedural Web Audio Engine**: Zero external audio files — synthesizes 5 hit sounds (`crisp`, `carbon`, `valorant`, `bubble`, `thud`), optional streak pitch-ramp, kill chime, tempo metronome, and UI click feedback.
- **Local Persistence & Portability**: Full `localStorage` persistence with one-click JSON profile export/import, demo data cleanup, and factory reset.

---

## Project Structure

```text
carbon/
├── index.html                        # Entry HTML shell & inline hex-reticle favicon
├── server.js                         # Zero-dependency Node static server (PORT=8080)
├── vite.config.ts                    # Standard build & SINGLE_FILE single-HTML bundle config
├── tsconfig.json                     # Strict ES2022 TypeScript configuration
└── src/
    ├── main.ts                       # App shell, sticky topbar, RAF-safe router & toast banner
    ├── types.ts                      # Core TypeScript interfaces (telemetry, profiles, settings)
    ├── styles/
    │   └── main.css                  # Carbon-graphite dark telemetry design system
    ├── state/
    │   └── store.ts                  # Persistent store, Smart Play engine & profile/run actions
    ├── data/
    │   ├── games.ts                  # 12 FPS yaw presets, FOV math & MDH ADS formulas
    │   └── scenarios.ts              # 14 built-in scenarios, 4 daily routines & demo replay generator
    ├── algorithms/
    │   └── SensFinder.ts             # Safe formula parser, Gaussian regression & adaptive sampler
    ├── engine/
    │   ├── ArenaEngine.ts            # 3D perspective Canvas engine, physics, path overlays & replay
    │   ├── TelemetryAnalyzer.ts      # Flick segmentation, RMS jerk smoothness & mistake markers
    │   └── AudioEngine.ts            # Procedural Web Audio synthesizer (hit sounds, chime, metronome)
    └── ui/
        ├── charts.ts                 # Responsive SVG charts (improvement, regression curve, radar)
        ├── DashboardView.ts          # Command Center KPIs, improvement chart & quick launchers
        ├── SensFinderView.ts         # Calibration curve, formula editor, falloff & round ledger
        ├── TrainerView.ts            # Live 3D arena HUD, library, Smart Play, routines & creator
        ├── AnalysisReplayView.ts     # 3D replay space, mistake timeline scrubber & diagnostics
        └── ConverterOptionsView.ts   # 12-game converter, MDH ADS calc, crosshair & audio studio
```

---

## Keyboard & Mouse Controls

| Input | Context | Action |
| --- | --- | --- |
| **Mouse Movement** | Aim Trainer (FPS Pointer Lock) | Raw 1:1 angular camera look calibrated to active `cm/360°` & DPI |
| **Mouse Movement** | Aim Trainer (Direct Cursor Mode) | Non-locked pointer fallback for touchpads or restricted sandboxes |
| **Left Click** | Click-Timing Scenarios | Fire single shot (click-to-lock does not penalize accuracy) |
| **Hold Left Click** | Tracking & Switching Scenarios | Continuous beam/burst tracking fire |
| **`R`** | Aim Trainer (Active Run) | Instant scenario restart |
| **`Esc`** | Aim Trainer (Active Run) | Release pointer lock & pause run |
| **Click Timeline / Markers** | Analysis & 3D Replay | Scrub replay timestamp or jump straight to a mistake event |

---

## Quick Start

### Development Server
```bash
npm install && npm run dev
```
Opens Vite dev server at `http://127.0.0.1:5173`.

### Production Build & Node Server
```bash
npm run build && npm start
```
Type-checks with `tsc --noEmit`, builds `dist/`, and serves CARBON at `http://localhost:8080`.

### Single-File Portable Bundle
```bash
npm run build:single
```
Outputs a self-contained single-file HTML build to `dist-single/index.html` using `vite-plugin-singlefile`.
