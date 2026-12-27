# Kai Po Che! — Uttarayan Physics Duel

An atmospheric, physics-driven 2D kite-cutting duel built with **Vite**, **Vanilla TypeScript**, and **HTML5 Canvas** — celebrating India's vibrant **Makar Sankranti (Uttarayan)** rooftop kite festival in Ahmedabad. Zero heavy external images or audio assets: every kite, skyline silhouette, catenary string, spark burst, and *dhol* beat is generated procedurally in real time for instant deployment on Vercel or Netlify.

---

## Festival Theme: Uttarayan in Ahmedabad

Every January 14, the rooftops (*agaasis*) of Ahmedabad transform into lively battlegrounds against a glowing golden-hour sky. Flyers grip wooden spools (*firkis*) wrapped in glass-coated fighting string (*manjha*) and duel over the Old City's heritage domes and *pols*:

- **Patang:** Traditional diamond fighter kite built from tissue paper and bowed bamboo (*kaman* and *tadda*).
- **Kheench:** Pulling the string razor-tight to gain speed and cutting edge.
- **Dheel:** Releasing slack to drift with the wind, dodge incoming attacks, and cool tension.
- **Pench:** The tense mid-air crossing where two *manjha* strings grind together in a shower of sparks.
- **"Kai Po Che!":** The iconic Gujarati victory shout echoing across the terraces the instant a rival's string snaps!

As your score rises, the Ahmedabad sky transitions smoothly through four Uttarayan phases — **Bright Morning Sky → Golden Afternoon → Deep Orange Sunset → Night Uttarayan** — revealing twinkling stars, a crescent moon, glowing rooftop string lights, and rising paper sky lanterns (*Tukkals*).

---

## Core Mechanics

| Mechanic | Control / Trigger | Effect |
| --- | --- | --- |
| **Steering (Dual)** | Mouse / Touch Drag **or** Arrow Keys / WASD | Smooth aerodynamic pursuit across the wind field |
| **Kheench (Pull / Cut)** | Hold `Left Click`, `Spacebar`, or Touch `KHEENCH` button | Tightens catenary curve into a glowing golden blade, boosts speed and cutting power, and fills the **Tension Meter** (snaps your own string at **100%**!) |
| **Dheel (Release / Cool)** | Release Click / `Spacebar` / button | Slackens the *manjha*, glides gracefully with the wind, dodges rival dives, and cools down Tension (faster downwind) |
| **Pench (Line Cutting)** | String-to-string intersection | Emits live sparks at the exact crossing point; higher **Active Tension + Relative Speed** slices the opponent free with 120ms slow-mo hitstop, confetti, screen shake, and *dhol* fanfare |
| **Dynamic Wind** | Shifts every **15–20 seconds** | Shown via rotating HUD compass, shift countdown arc, drifting wind streaks, and kite drift |
| **Bird Flocks** | Periodic sky hazard | Hitting a pigeon flock briefly stuns the kite (applies to both player and rivals!) |
| **Pause / Audio / Dhol** | `P` or `Esc` / `M` / `B` | Pause overlay, master audio mute, and toggleable Indian *Dhol* rhythm pulse |

### Escalating Rival Archetypes & Royal Boss
- **Patang:** Agile, colorful diamond kite that surfs wind currents and dodges charged *Kheench* swings.
- **Fighter:** Aggressive red/black fighter kite that actively chases your string, flashes a telegraph glow, and launches *Kheench* dives to force a *Pench*.
- **Golden Tukkal:** Rare high-value glowing kite worth **3× points** (`300`), crowned with a gilded filigree emblem, forked twin ribbon tail, and shimmering gold particle trail.
- **Raja Patang (Boss Event):** Approaches every **5 kites cut** with a dramatic warning banner and war-dhol entrance! This large ornate Royal Kite requires **2 successful *Pench* clashes** to sever (armor-crack knockback + 2-pip diamond HP bar) and erupts in a massive confetti storm and brass/chime flourish for massive points (`600 × streak`).

### Collectible Power-Ups
- **Golden Firki:** Instantly cools Tension to **0%** and grants **5 seconds** of an unbreakable, radiant golden string.
- **Wind Gust:** Grants a temporary **6-second** speed (`+38%`) and cutting-power boost with cyan slipstream glow.

---

## Tech Stack

- **Bundler:** Vite 6
- **Language:** TypeScript 5 (strict mode, zero unused symbols)
- **Rendering:** HTML5 2D Canvas (retina DPR scaling, procedural layered Ahmedabad skyline, hyperbolic catenary strings, Verlet ribbon tails, particle system)
- **Audio:** Procedural Web Audio API synthesizer (pink-noise wind whoosh, tension creak/hum, metallic *pench* scrape, elastic snap, layered *dhol* + pentatonic bell chime, bird flutter)
- **Persistence:** `localStorage` for High Score and Mute preference
- **Zero External Assets:** Instant load time, offline-friendly, no external fonts or sprites

---

## System Architecture

```mermaid
flowchart TD
    Main["src/main.ts (Entry & RAF Loop)"] --> Game["src/engine/Game.ts (State Machine & Wave Manager)"]

    Game --> Physics["src/engine/Physics.ts (Wind, Catenary, Verlet, Intersection)"]
    Game --> Entities["src/entities/Kite.ts (Player, AI Rivals & Bird Flocks)"]
    Game --> Particles["src/entities/ParticleSystem.ts (Sparks, Confetti, Banners, Streaks)"]
    Game --> Audio["src/audio/SoundManager.ts (Procedural Web Audio Synthesizer)"]
    Game --> Renderer["src/ui/Renderer.ts (Ahmedabad Sky, Rooftops, Kites & Tails)"]
    Game --> HUD["src/ui/HUD.ts (HUD, Wind Compass, Tension Meter & Overlays)"]

    Entities --> Physics
    Particles --> Physics
    Renderer --> Entities
    Renderer --> Particles
    HUD --> Storage["localStorage (High Score & Audio Mute)"]
    Game --> Storage
```

---

## Folder Structure

```text
Kai Po Che !!/
├── index.html                  # Responsive viewport shell & inline SVG favicon
├── package.json                # Vite + TypeScript scripts
├── tsconfig.json               # Strict ES2022 TypeScript configuration
├── vite.config.ts              # Static build configuration (relative base)
├── LICENSE                     # MIT License
├── README.md                   # Documentation & architecture diagram
└── src/
    ├── main.ts                 # Bootstrap & requestAnimationFrame loop
    ├── style.css               # Responsive sunset UI, modals & tension meter styling
    ├── engine/
    │   ├── Game.ts             # MENU / PLAYING / PAUSED / GAMEOVER state machine
    │   └── Physics.ts          # Wind field, catenary curve, Verlet tails & Pench math
    ├── entities/
    │   ├── Kite.ts             # Player, Drifter, Cutter, Boss AI & BirdFlock classes
    │   └── ParticleSystem.ts   # Sparks, confetti, feathers, banners, wind streaks, lanterns
    ├── audio/
    │   └── SoundManager.ts     # Web Audio procedural sound & mute control
    └── ui/
        ├── Renderer.ts         # Layered Ahmedabad sunset skyline, strings, kites & flyers
        └── HUD.ts              # HUD counters, wind compass, lore facts & overlays
```

---

## Local Setup & Deployment

### Run Locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite (defaults to `http://localhost:5173`).

### Type Check & Production Build
```bash
npm run typecheck
npm run build
npm run preview
```

### Deploy to Vercel or Netlify
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- No environment variables or external asset configuration required.

---

## Credits

Inspired by the warmth, artistry, and rooftop camaraderie of **Uttarayan / Makar Sankranti** in Ahmedabad, Gujarat. Built completely procedurally with TypeScript, HTML5 Canvas, and the Web Audio API.

## License

Released under the [MIT License](LICENSE).
