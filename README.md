# Kai Po Che! — Uttarayan Physics Duel

**Live Demo:** [https://kai-po-che-mocha.vercel.app](https://kai-po-che-mocha.vercel.app)

An atmospheric, physics-driven 2D kite-cutting duel built with **Vite**, **Vanilla TypeScript**, and **HTML5 Canvas** — celebrating India's vibrant **Makar Sankranti (Uttarayan)** rooftop kite festival in Ahmedabad. With zero heavy external image or audio assets, every kite, skyline silhouette, catenary string, spark shower, firework, and *dhol* beat is generated procedurally in real time for instant load times on Vercel or Netlify.

---

## Uttarayan Festival Theme & Cultural Concept

Every January 14, the rooftops (*agaasis*) of Ahmedabad transform into lively duel arenas against a changing winter sky. Flyers grip handcrafted wooden spools (*firkis*) wrapped in glass-coated fighting thread (*manjha*) and duel over the Old City's heritage domes and *pols*:

- **Patang:** Traditional diamond fighter kite built from tissue paper and bowed bamboo (*kaman* and *tadda*).
- **Kheench:** Pulling the string razor-tight to gain speed, lift, and slicing edge.
- **Dheel:** Releasing slack to glide with the wind, dodge incoming attacks, and cool tension.
- **Pench:** The tense mid-air crossing where two *manjha* strings grind together in a shower of golden-orange sparks.
- **"Kai Po Che!":** The iconic Gujarati victory shout echoing across the terraces the instant a rival's string snaps free!

---

## Gameplay Mechanics

| Mechanic | Control / Trigger | Effect |
| --- | --- | --- |
| **Dual Steering** | Mouse / Trackpad (smoothed) · Touch Drag · Arrow Keys / WASD | Crisp aerodynamic flight across the shifting wind field |
| **Kheench (Pull & Cut)** | Hold `Left Click`, `Spacebar`, or Touch `KHEENCH` button | Pulls the catenary curve taut into a glowing golden blade, surges speed and cutting power, and fills the **Tension Meter** (vibrates & flashes red above **80%**, snaps at **100%**!) |
| **Dheel (Release & Cool)** | Release Click / `Spacebar` / button | Slackens the *manjha*, glides gracefully with the wind, dodges attacks, and cools down Tension faster downwind |
| **Pench Physics** | String-to-string intersection | Emits escalating golden-orange sparks and crackling friction pops; higher **Active Tension + Relative Speed** slices the opponent with `100ms` slow-mo hitstop, directional shake, confetti, and tumbling cut-kite trail |
| **Dynamic Wind & Birds** | Shifts every 15–20s / periodic flocks | Shown by a rotating HUD compass, countdown arc, and wind streaks; bird flocks briefly stun kites (both player and rivals!) |
| **Shortcuts** | `P` / `Esc` Pause · `B` Dhol Beat · `M` Mute | Instant pause overlay and persistent audio/rhythm toggles |

### Game Modes

#### 1. Festival Campaign (5 Levels)
- **Level 1 — Morning Rooftops (*Agaasi Dawn*):** Bright morning sky, gentle wind. Goal: Cut **3 Patang** kites.
- **Level 2 — Pols of Ahmedabad (*Midday Gusts*):** Stronger shifting winds, introduces aggressive **Fighter** kites. Goal: Cut **5 kites**.
- **Level 3 — Golden Hour Pench (*Sunset Duel*):** Deep orange sunset, faster winds, introduces rare **Golden Tukkal** kites (`3×` points). Goal: Cut **7 kites**.
- **Level 4 — Night Tukkals (*Lantern Sky*):** Night Uttarayan with rising paper lanterns (*Tukkals*) and blazing rooftop string lights. Goal: Cut **8 kites + Mini-Boss** (2-clash Golden Tukkal).
- **Level 5 — The Grand Finale (*Raja Patang Showdown*):** Dramatic crimson-gold sky. Defeat the **Raja Patang** (**3 Pench clashes**) to unlock the **UTTARAYAN CHAMPION!** Victory Screen with fireworks and a button to continue into Endless Mode.

#### 2. Endless Uttarayan
- Transitions seamlessly across **Bright Morning → Golden Afternoon → Deep Orange Sunset → Night Uttarayan** as your score climbs.
- Spawns a **Raja Patang** Royal Boss every **5 kites cut**.

### Rival Kite Archetypes & Power-Ups
- **Patang:** Agile, colorful traditional diamond kite that dodges charged *Kheench* swings.
- **Fighter:** Aggressive red/black kite that stalks your string midpoint to force a *Pench*.
- **Golden Tukkal:** Rare glowing kite worth **3× points** with crown filigree, twin ribbon tails, and a shimmering gold trail.
- **Raja Patang (Boss):** Large imperial kite with floating diamond HP pips (`2` clashes in Endless / `3` in Finale), war-horn entrance, crimson warning border, and massive confetti + fireworks climax.
- **Golden Firki (Power-Up):** Instantly cools Tension to **0%** and grants **5 seconds** of an unbreakable, glowing white-gold string.
- **Wind Gust (Power-Up):** Grants **6 seconds** of speed (`+38%`) and cutting-power boost.

### Dynamic Voices & Procedural Audio
Strictly respects the global Mute toggle (`M`) and unlocks cleanly on first click/tap:
- **Rhythmic Indian Dhol Pulse:** Toggleable 8-step *Dhol* groove (`B`) that speeds up gently from `110` toward `144 BPM` on high streaks.
- **3×+ Combo Flourish:** Warm detuned brass/*shehnai* swell + sparkling bell cascade.
- **Raja Patang Danger Entrance:** Ominous Web Audio war-horn/dhol rumble + deep `speechSynthesis` announcement (**"Warning! Raja Patang approaches!"**) paired with a flashing crimson screen border.
- **Raja Patang Defeated:** Crowd-cheer synth swell, brass/dhol fanfare, fireworks, and a hyped **`"KAI PO CHE!"`** shout.

---

## Tech Stack & Tools Used

- **Vite 6** — Instant HMR dev server and optimized static production bundle
- **TypeScript 5 (Strict Mode)** — Strictly typed physics, entity state, and UI contracts
- **HTML5 2D Canvas** — Retina DPR rendering, 5-stage sky gradients, Old Ahmedabad skyline silhouettes, catenary strings, Verlet tails, and fireworks/particles
- **Web Audio API & Web Speech API** — Zero-asset procedural sound synthesis, *dhol* sequencer, crowd cheer, and dramatic voice cues
- **localStorage** — High score, first-run tutorial status, mute state, and *dhol* rhythm preference

---

## System Architecture

```mermaid
flowchart TD
    Main["src/main.ts (Entry & RAF Loop)"] --> Game["src/engine/Game.ts (State Machine, Campaign & Endless)"]

    Game --> Physics["src/engine/Physics.ts (Wind, Catenary, Verlet, Pench Math)"]
    Game --> Entities["src/entities/Kite.ts (Patang, Fighter, Tukkal, Raja, PowerUps, Birds)"]
    Game --> Particles["src/entities/ParticleSystem.ts (Sparks, Confetti, Fireworks, Lanterns)"]
    Game --> Audio["src/audio/SoundManager.ts (Dhol Pulse, War-Horn, Voices & SFX)"]
    Game --> Renderer["src/ui/Renderer.ts (5-Stage Sky, Rooftops, Kites & Warning Border)"]
    Game --> HUD["src/ui/HUD.ts (Mode Selector, Goal HUD, Tutorial & Overlays)"]

    Entities --> Physics
    Particles --> Physics
    Renderer --> Entities
    Renderer --> Particles
    Game --> Storage["localStorage (High Score, Tutorial, Mute & Dhol)"]
```

---

## Folder Structure

```text
KaiPoChe/
├── index.html                  # Responsive viewport shell, overlays & inline SVG favicon
├── package.json                # Vite + TypeScript scripts
├── tsconfig.json               # Strict ES2022 TypeScript configuration
├── vite.config.ts              # Static build config (relative base)
├── LICENSE                     # MIT License
├── README.md                   # Documentation & architecture diagram
├── screenshots/                # Gameplay captures for showcase
│   ├── title.png
│   ├── gameplay.png
│   └── night-mode.png
└── src/
    ├── main.ts                 # Bootstrap & requestAnimationFrame loop
    ├── style.css               # Responsive festival UI, mode selector, modals & touch button
    ├── vite-env.d.ts           # Vite client ambient types
    ├── engine/
    │   ├── Game.ts             # MENU / PLAYING / PAUSED / GAMEOVER / VICTORY coordinator
    │   └── Physics.ts          # Wind field, catenary curve, Verlet tails & Pench math
    ├── entities/
    │   ├── Kite.ts             # Patang, Fighter, Golden Tukkal, Raja Patang, Birds & PowerUps
    │   └── ParticleSystem.ts   # Sparks, shockwaves, confetti, fireworks, banners & Tukkals
    ├── audio/
    │   └── SoundManager.ts     # Web Audio procedural synthesizer & SpeechSynthesis cues
    └── ui/
        ├── Renderer.ts         # 5-stage Ahmedabad sky, rooftops, flyers, kites & power-ups
        └── HUD.ts              # HUD goals, compass, tension bar, tutorial, 8 lore facts & modals
```

---

## Screenshots

| Title Screen & Mode Selector | Active *Pench* Duel | Night Uttarayan (*Tukkals*) |
| :---: | :---: | :---: |
| ![Title Screen](screenshots/title.png) | ![Gameplay Duel](screenshots/gameplay.png) | ![Night Mode](screenshots/night-mode.png) |

---

## Local Installation & Setup

### Prerequisites
- **Node.js 18+** and **npm**

### Run Locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite (defaults to `http://localhost:5173`).

### Type Check & Production Build
```bash
npm run typecheck && npm run build
npm run preview
```

### Deployment (Vercel / Netlify)
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- Zero environment variables or external asset hosting required.

---

## Credits

Inspired by the artistry, heritage, and rooftop camaraderie of **Uttarayan (Makar Sankranti)** in Ahmedabad, Gujarat. Built procedurally with TypeScript, HTML5 Canvas, Web Audio API, and Web Speech API.

## License

Released under the [MIT License](LICENSE).
