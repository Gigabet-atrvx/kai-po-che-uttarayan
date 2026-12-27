# Kai Po Che! — Uttarayan Physics Duel

**Live Demo:** [https://kai-po-che-mocha.vercel.app](https://kai-po-che-mocha.vercel.app)

A competition-grade, physics-driven 2D kite-cutting game built with **Vite**, **Vanilla TypeScript**, and **HTML5 Canvas** — celebrating Ahmedabad's iconic **Makar Sankranti (Uttarayan)** rooftop kite festival. Zero heavy external image or audio assets: every kite, mandala pattern, skyline silhouette, catenary string, spark shower, firework, spectator, crowd cheer, and *dhol* beat is synthesized procedurally in real time.

---

## Game Modes (Top Glassmorphic Menu Bar)

Select any mode directly from the sleek Title Screen menu bar before clicking **Fly Now**:
- **Festival Campaign:** 10-Level Royal Journey from *Agaasi Dawn* to the *Samrat Showdown*.
- **Endless Uttarayan:** High-score survival transitioning smoothly through Morning → Afternoon → Sunset → Lantern Night skies, with Royal Bosses rotating every 5 cuts.
- **Royal Boss Rush:** Fight **Yuvraj → Rani → Raja → Samrat** back-to-back in pure duel intensity.
- **Daily Challenge:** Deterministic date-seeded (`YYYY-MM-DD`) Uttarayan challenge with identical wind shifts, wave biases, and boss order worldwide — plus one-click **Copy Challenge Score** sharing.
- **2P Rooftop Duel:** Local 2-player keyboard clash (**P1:** `WASD` + `Space` Kheench · **P2:** `Arrow Keys` + `Enter` Kheench; first to **3 cuts** claims the rooftop crown; *best on Desktop Keyboard*).
- **Free Fly Sandbox:** Zero-stress practice sky with infinite sparring targets and live **Physics Telemetry** (wind vector, tension %, relative speed, cut power, lift, and FPS).

---

## 10-Level Royal Campaign & 4 Royal Bosses

| Level | Title | Sky Stage | Goal / Boss |
| --- | --- | --- | --- |
| **1** | Agaasi Dawn | Bright morning sky w/ sunbeams | Cut **3 Patang** kites |
| **2** | Pols of Ahmedabad | Warm morning sun | Cut **4 kites** (introduces Fighters) |
| **3** | **YUVRAJ DUEL** | Crisp midday sky | Defeat **Yuvraj Patang** (royal blue/silver, **2 Pench clashes**) |
| **4** | Midday Gusts | Strong shifting winds | Cut **5 kites** (Golden Firki drops) |
| **5** | Golden Tukkal Skies | Late afternoon glow | Cut **6 kites** (introduces Golden Tukkals, 3× points) |
| **6** | **RANI DUEL** | Magenta-orange sunset | Defeat **Rani Patang** (crimson-magenta mandala + 2 escorts, **2 clashes**) |
| **7** | Twilight Pench | Deep purple-orange dusk | Cut **7 kites** (faster Fighters) |
| **8** | **RAJA DUEL** | Lantern-lit night sky | Defeat **Raja Patang** (royal crimson/gold, **3 clashes**) |
| **9** | Festival of Tukkals | Full Night Uttarayan | Cut **8 kites** (intense shifts & rising Tukkals) |
| **10** | **SAMRAT SHOWDOWN** | Starry night finale | Defeat **Samrat Patang** (obsidian-gold Emperor w/ wind-shift power & triple-ribbon tails, **4 clashes**) → **Victory Screen + Fireworks Show!** |

---

## Core Mechanics & Features

### Kheench vs Dheel & Pench Physics
- **Kheench (Hold Click / `Space` / Touch Button):** Pulls the hyperbolic catenary string taut into a glowing golden blade, surging speed & cutting power. Tension builds toward **100%** (vibrates & flashes crimson red above **80%**; snaps at **100%**).
- **Dheel (Release):** Slackens the string to drift smoothly with the wind and cool tension faster downwind.
- **Perfect Dheel:** Releasing *Kheench* between **75%–90%** tension flashes **`PERFECT DHEEL!`**, instantly resets tension to **0%**, and grants a `1.5s` speed burst.
- **Thumka (Dodge Flick):** Double-tap `Space`, Right-Click, or tap **`THUMKA`** (swipe-up gesture also supported on touch) for a sharp corkscrew upward flick with brief invulnerability frames (`3s` cooldown), wind-whoosh SFX, and a spiral trail.
- **Agni Manjha (Night Lantern Ignition):** In Night skies (Levels 8–10 & Night Endless), flying your string through a glowing floating *Tukkal* ignites it into **Agni Manjha** for `4s` — emitting golden-orange embers and dealing **2× clash damage**.
- **Firki Holder Assist (`Shift` or `E`, 20s CD):** Rooftop partner spins the spool for `4s` of ultra-fast turning and cutting power.
- **Thermal Updrafts:** Rising vertical air currents boost upward lift for kites flying through them.
- **Power-Ups:** **Golden Firki** (0% tension + 5s unbreakable glowing string) & **Wind Gust** (6s speed & cut boost).
- **Agaasi Mini-Events (10s random events):** *Kite Loot (Lootna)*, *Dhol Fever* (faster rhythm + 2× points), and *Undhiyu & Jalebi Drop* (tension reset + shield).

### Patang Bazaar Loadout (`localStorage`)
- **Kite Shapes:** *Classic Patang* (balanced), *Chand Tara* (faster turning), *Gedi* (extra stability in high winds).
- **Manjha Threads:** *Cotton Saddi* (`25%` slower tension buildup), *Bareilly Manjha* (`25%` stronger cutting power), *Neon Night Thread* (high-vis glow in dusk/night levels).

### Boss Voices, Crowd Cheer & Procedural Audio
Strictly respects the global Mute toggle (`M`) and unlocks cleanly on first user interaction:
- **Agaasi Terrace DJ Switcher (`B`):** Live procedural Web Audio music pill switching between **Garba Dhol** (energetic festival beat accelerating on streaks & *Dhol Fever*), **Sunset Bansuri** (chill Bhupali-raga Indian flute synth with tanpura drone), and **Minimal SFX Only**.
- Deep ominous **war-horn/dhol rumble** + crimson pulse + **`speechSynthesis` boss entrance voices**:
  - Yuvraj: *"Warning! Yuvraj Patang enters the sky!"*
  - Rani: *"Warning! Rani Patang approaches!"*
  - Raja: *"Warning! Raja Patang approaches!"*
  - Samrat: *"Danger! Samrat Patang, the Emperor of the Skies, has arrived!"*
- Royal Boss defeats trigger **fireworks**, **confetti storms**, brass/dhol fanfare, layered **crowd-cheer synth swell**, and an energetic **`"KAI PO CHE!"`** shout.

### Visual Polish, Achievements, Postcard Export & Accessibility
- **Animated Agaasi Rooftop Crowd:** Spectators along silhouetted terraces cheer and wave glowing sparklers on cuts, or duck when a Royal Boss enters.
- **6 Persistent Achievements:** *First Pench*, *Cool Hand*, *Perfect Dheel Master*, *Yuvraj Victor*, *Raja Slayer*, and *Samrat of the Skies* with slide-in toast popups.
- **Performance Rank Grades (`S`, `A`, `B`, `C`)** on Level Complete, Game Over, and Victory screens.
- **Instant Uttarayan Postcard Export:** **Save Victory Card** renders and downloads a crisp `1200×630` PNG postcard (`canvas.toDataURL`) featuring Score, Rank Grade, Bosses Defeated, and a *"Kai Po Che!"* stamp.
- **Accessibility & Judge Telemetry (Settings ⚙):** **Colorblind String Mode** (high-contrast cyan/yellow), **Reduced Screen Shake**, and **Physics Telemetry Overlay**.
- **Uttarayan Codex (`Festival Guide`):** Interactive scrollable cultural glossary on the Title Screen explaining *Kheench, Dheel, Pench, Thumka, Firki, Manjha, Tukkal, Agaasi*, and *Kai Po Che!* behind the gameplay.
- **Mobile & Tablet Landscape Optimization:** Viewport-locked fullscreen layout (`viewport-fit=cover`, safe-area insets), automatic portrait-mode **Rotate to Landscape** guard with auto-pause, compact `@media (max-height: 520px)` landscape scaling, and **true multi-touch controls** (left-thumb relative drag steering + right-thumb `KHEENCH` hold button with `>80%` crimson flash, `THUMKA` & `FIRKI` buttons with radial SVG cooldown rings).
- **8 Rotating Cultural Lore Facts** on Title & Game Over screens (Pols, Undhiyu, Firki, Manjha, Tukkals, Makar Sankranti, Sabarmati Riverfront, and "Kai Po Che!").

---

## System Architecture

```mermaid
flowchart TD
    Main["src/main.ts (Entry & RAF Loop)"] --> Game["src/engine/Game.ts (5 Modes, 10-Level Campaign, Events & Achievements)"]

    Game --> Catalog["src/data/Catalog.ts (Modes, Levels, Bosses, Bazaar & Storage)"]
    Game --> Physics["src/engine/Physics.ts (Wind, Catenary, Verlet & Pench Math)"]
    Game --> Entities["src/entities/Kite.ts (Kites, 4 Royal Bosses, PowerUps, Thermals, Birds)"]
    Game --> Particles["src/entities/ParticleSystem.ts (Sparks, Confetti, Fireworks, Sparklers)"]
    Game --> Audio["src/audio/SoundManager.ts (Dhol Groove, War-Horn, Voices & Cheer)"]
    Game --> Renderer["src/ui/Renderer.ts (6-Stage Sky, Mandalas, Crowd & Telemetry)"]
    Game --> HUD["src/ui/HUD.ts (Mode Bar, Bazaar, Settings, Toasts & Overlays)"]
    HUD --> Postcard["src/ui/PostcardExporter.ts (1200x630 PNG Postcard Download)"]

    Entities --> Physics
    Particles --> Physics
    Renderer --> Entities
    Renderer --> Particles
    Game --> Storage["localStorage (High Score, Loadout, Settings, Achievements, Audio)"]
```

---

## Folder Structure

```text
KaiPoChe/
├── index.html                  # Viewport shell, modal mounts & SVG favicon
├── package.json                # Vite + TypeScript scripts
├── tsconfig.json               # Strict ES2022 TypeScript config
├── vite.config.ts              # Static bundle config
├── LICENSE                     # MIT License
├── README.md                   # Competition documentation
└── src/
    ├── main.ts                 # Entry point & RAF loop
    ├── style.css               # Responsive sunset UI, top mode bar, modals & toasts
    ├── vite-env.d.ts           # Vite client ambient types
    ├── data/
    │   └── Catalog.ts          # 5 modes, 10 levels, 4 bosses, Bazaar, settings, achievements
    ├── engine/
    │   ├── Game.ts             # Simulation coordinator & all mode/event state machines
    │   └── Physics.ts          # Wind vectors, catenary curve, Verlet tails & Pench math
    ├── entities/
    │   ├── Kite.ts             # Patang, Fighter, Tukkal, 4 Royal Bosses, P2, PowerUps, Thermals
    │   └── ParticleSystem.ts   # Sparks, shockwaves, confetti, fireworks, sparklers, lanterns
    ├── audio/
    │   └── SoundManager.ts     # Web Audio procedural synth & SpeechSynthesis boss voices
    └── ui/
        ├── Renderer.ts         # 6-stage sky, mandalas, crowd, updrafts, telemetry & effects
        ├── HUD.ts              # Mode bar, Bazaar, Settings, tutorial, rank badges & toasts
        └── PostcardExporter.ts # Offscreen canvas PNG victory postcard generator
```

---

## Local Setup & Deployment

```bash
npm install
npm run dev
```

Verify types and build for Vercel / Netlify (`dist/` output):
```bash
npm run typecheck && npm run build
npm run preview
```

---

## Credits & License

Inspired by the vibrant rooftop spirit of **Uttarayan (Makar Sankranti)** in Ahmedabad, Gujarat. Built procedurally with TypeScript, HTML5 Canvas, Web Audio API, and Web Speech API. Released under the [MIT License](LICENSE).
