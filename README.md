# DELULU DUNIYA — NO CAP: 100% COOKED
### Complete Open-World Multiplayer 3D Browser Game

**DELULU DUNIYA** is a desktop-first, browser-based open-world multiplayer social arcade game built with Three.js, Vite, and Node.js WebSockets. Explore a 5-district modern metropolis, customize your character, drive vehicles, compete in mini-games, and play with friends online.

---

## Quick Start (Mac / Windows / Linux)

### Prerequisites
- [Node.js](https://nodejs.org/) version 20.19+ or 22.12+
- npm (comes with Node.js)
- A modern desktop web browser (Chrome, Firefox, Safari, Edge)

### 1. Installation
In your terminal, navigate to the project directory and install dependencies:
```bash
npm install
cd delulu-duniya-phase1 && npm install && cd ..
cd server && npm install && cd ..
```

### 2. Start the Game
Run the unified development command:
```bash
npm run dev
```
This starts both:
- **Game Server** on `http://localhost:2567` (WebSocket + REST API)
- **Frontend Game Client** on `http://localhost:5173`

Open **`http://localhost:5173`** in your browser.

---

## How to Test Multiplayer (2–3 Players)

1. Open **`http://localhost:5173`** in your browser.
2. Open a second window or tab (or an Incognito window) at **`http://localhost:5173`**.
3. You will see both players in the world with real-time movement, animations, overhead username tags, and vehicle driving replication.
4. Press <kbd>Enter</kbd> to type in the live in-game chat.

---

## Game Controls

| Control | Action |
|---------|--------|
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Move character / Steer & accelerate vehicle / Drone pitch & yaw |
| **Mouse Look** | Look around (click window to capture pointer) |
| **Left Click** | Punch / Jab in Boxing & Combat Arena |
| **Right Click** / <kbd>F</kbd> | Guard / Block incoming strikes (reduces damage by 75%) |
| <kbd>Left Shift</kbd> | Sprint on foot / Drone descend |
| <kbd>Space</kbd> | Jump on foot / Handbrake drift in vehicle / Drone ascend / Bowling power charge |
| <kbd>E</kbd> | **Interact** (Talk to NPCs, view Daily Bounties, accept/deliver packages, drive cars, join mini-games, use doors) |
| <kbd>V</kbd> | Switch camera (1st / 3rd person on foot; Chase / Cockpit / Far in vehicle) |
| <kbd>M</kbd> | Open **Full-Screen Interactive City Map & GPS** |
| <kbd>R</kbd> | Cycle **In-Vehicle Radio Stations** (5 procedural music channels) |
| <kbd>P</kbd> | Open **Game Settings Menu** (Audio, Graphics, Controls, Mouse) |
| <kbd>G</kbd> | Open **Garage & Wardrobe Shop** |
| <kbd>H</kbd> | Honk vehicle horn |
| <kbd>Enter</kbd> | Open in-game chat box |
| <kbd>F3</kbd> | Toggle debug overlay (FPS, draw calls, triangles, position) |
| <kbd>Esc</kbd> | Close dialogue / bounty board / forfeit active mini-game / release mouse pointer lock |

---

## The Living City: Missions, NPCs & Daily Bounties

### 1. Interactive NPCs with Dynamic Dialogue
Seven unique non-player characters inhabit Delulu Duniya, featuring overhead 3D billboard badges, natural head-tracking within 8m, and branching dialogue choices:
- **Marcus Vance (Delivery Manager)**: Downtown Delulu Tower Plaza — Offers courier delivery contracts.
- **Roxie Spark (Racing Enthusiast)**: Neon Entertainment Race Arch — Guides racers to the starting grid.
- **Coach Briggs (Football Coach)**: Entertainment Football Court — Runs street football drills.
- **Dexter Pixel (Arcade Manager)**: Neon Arcade Pavilion — Manages combat training and scoreboards.
- **Old Man Finn (Fisherman)**: Emerald Lake Pier — Shares fishing tips and lake secrets.
- **Maya Lin (City Guide)**: Downtown Civic Center Plaza — Welcomes newcomers to the 5 districts.
- **Commander Vance (Daily Quest Coordinator)**: Downtown Civic Plaza — Stations at the electronic Bounty Board.

### 2. Courier Delivery Missions & GPS Tracking
Take on six delivery contracts across the city with dynamic difficulties:
- **Downtown Corporate Dispatches** (Easy, 75s): Delulu Tower Lobby $\rightarrow$ Civic Offices Reception.
- **Oakwood Gourmet Express** (Easy, 90s): Central Plaza Kiosk $\rightarrow$ Oakwood Residences Block A.
- **Neon VIP Lounge Parcel** (Medium, 90s): Arcade Arena Ticket Booth $\rightarrow$ Bowling Lounge VIP Desk.
- **Bayview Drone Replacement Cores** (Medium, 100s): Customs Garage Tool Bay $\rightarrow$ Drone Circuit Pit Launch.
- **Emerald Lake Angler Tackle** (Medium, 110s): Plaza Supply Bench $\rightarrow$ Lake Fishing Pier.
- **Grand Metropolis Multi-Stop Courier** (Hard, 180s): 3-stop courier route through Oakwood, Race Hub, and Bayview Freight.
- **Active Quest Tracker HUD**: Displays live countdown timer, target destination, distance in meters, and abandon button.
- **3D World Markers & Minimap GPS**: Hovering animated 3D package, vertical cyan light pillar, and live pulsing GPS waypoint on the minimap.

### 3. Downtown Daily Bounty Board
Approach the physical electronic kiosk in Downtown Civic Plaza (`x: -10, z: 15`):
- Features 3 generated daily challenges linked to activities (Street Racing, Courier Deliveries, Street Football, Bowling, Drone Racing, Parkour).
- Real-time progress bars and 24-hour reset countdown.
- Server-authoritative anti-cheat validation and instant XP/Coin claim rewards.

---

## Vehicles Fleet

1. **Viper GT Sports**: High-speed racing car, rear spoiler, sharp drift dynamics.
2. **Executive Sedan**: Balanced commuter sedan, smooth suspension.
3. **Titan 4x4 SUV**: Heavy-duty off-road truck with wide track and high clearance.
4. **Cyber Phantom 1200 Motorcycle**: Agile 2-wheeled motorcycle with lean roll physics into turns and 32 m/s top speed.
5. **Delulu City Turbo Hatch**: Compact urban hatchback with high agility and rear roof spoiler.

---

## Explore the 5 City Districts

1. **Downtown Commercial (Center)**: Corporate skyscrapers, wide crossing avenues, Central Plaza with animated fountain and seating.
2. **Neon Entertainment (North-West)**: Arcade Arena, Street Racing starting arch, Street Football caged court, Boxing Club ring, Neon Strike Bowling alley.
3. **Oakwood Residential (North-East)**: Warm brick apartment blocks, courtyards, quiet residential parking stalls.
4. **Bayview Industrial (South-West)**: Freight warehouses, colorful shipping container stacks, vehicle test tracks, Cyber Drone Circuit launch pad.
5. **Emerald Lakeside Park (South-East)**: Central park lake, wooden fishing pier, rooftop parkour obstacle course, lush green lawns.

---

## Living City: Missions, Interactive NPCs & Daily Bounties

- **7 Interactive NPCs**:
  - **Malik (Logistics Dispatcher)** — Downtown Civic Plaza (`x: 12, z: 20`): Contracts delivery runs and parcel logistics.
  - **Viper (Street Racing Organizer)** — Entertainment District (`x: -160, z: -150`): Launches high-stakes street races.
  - **Coach Jax (Street Football Coach)** — Park District (`x: 65, z: 90`): Oversees matches in the caged football court.
  - **Pixel (Arcade Champion)** — Entertainment Arcade (`x: -120, z: -115`): Manages the Neon Arcade holographic arena.
  - **Old Man Finn (Lake Angler)** — Emerald Lake Pier (`x: 140, z: 110`): Offers fishing tips and tranquil lake advice.
  - **Aria (Metropolis Guide)** — Downtown Central Square (`x: 0, z: 18`): Welcomes newcomers and provides city orientation.
  - **Kavya (Civic Bounty Coordinator)** — Civic Plaza Kiosk (`x: -12, z: 17`): Manages the Daily Bounty Board and community challenges.
- **Courier Delivery Mission System**:
  - 6 multi-district delivery contracts across Easy, Medium, and Hard tiers.
  - Active Quest Tracker HUD widget displaying live countdown timer, objective details, distance in meters, and abandon option.
  - 3D visual markers: hovering animated package mesh for pickup, vertical glowing light pillar and ground ring for dropoff.
  - Minimap GPS waypoint: pulsing neon beacon with directional diamond icon guiding player to the active target.
- **Downtown Daily Bounty Board**:
  - Physical 3D electronic kiosk with neon marquee and billboard in Downtown Civic Plaza (`x: -10, z: 15`).
  - 3 generated daily challenges linked to minigames, racing, and deliveries with server-side tracking, daily reset, and claimable rewards.
- **Server-Authoritative Anti-Cheat**:
  - Validates package pickup and dropoff coordinates against player position ($dist \le 10.0\text{ m}$).
  - Enforces strict elapsed timer validation ($elapsed \le timeLimit + 10\text{s}$).

---

## World Interface & Immersion Systems

- **Full-Screen Interactive City Map & GPS Navigation (<kbd>M</kbd>)**:
  - Full-screen satellite map rendering all 5 districts, road arteries, Emerald Lake, and building blocks.
  - Interactive mouse pan (click & drag), zoom (mouse wheel / floating controls), and Center on Player (<kbd>C</kbd>).
  - POI & NPC category filters (All, Minigames, NPCs, Services).
  - Click anywhere on the map to place/clear a Custom GPS Waypoint.
  - Live 3D vertical beacon light pillar in the game world with ground glow rings and auto-arrival detection within 5.5m.
- **Complete Settings & Controls Rebinding Menu (<kbd>P</kbd>)**:
  - Glassmorphism tabbed modal with 4 configuration panels:
    - **Audio**: Master, Music, SFX, Engine, and Ambient volume bus sliders + Mute All toggle.
    - **Graphics**: Low, Medium, High, Ultra presets, Shadow resolution (Off/Med/High), View Distance (160m to 420m), Resolution Scale.
    - **Controls**: Interactive key rebinding with conflict swapping and Reset to Defaults.
    - **Mouse**: Sensitivity slider, Invert Y-axis pitch toggle, camera smoothing toggle.
  - Persistent settings stored in browser `localStorage`.
- **In-Vehicle Radio System (<kbd>R</kbd>)**:
  - 5 procedural radio stations: DELULU LO-FI, CYBER SYNTHWAVE, STREET BEATS, NIGHT DRIVE, RADIO OFF.
  - Real-time procedural WebAudio step sequencer synthesizing drums, arpeggios, 808 subs, and chill chords with zero external audio assets.
  - Animated HUD Radio Widget with real-time bouncing equalizer bars, station name, track title, and hotkey hints.
  - Automatically turns on upon entering a vehicle and pauses on exit.
- **Location-Aware Ambient City Soundscapes**:
  - Procedural WebAudio ambient layers cross-fading dynamically based on coordinates:
    - Downtown: urban traffic rumble and street hum.
    - Emerald Lake Park: gentle water ripples and breeze.
    - Neon Entertainment: arcade synth resonance and neon buzz.
    - Bayview Industrial: low mechanical hum and deep factory drone.
    - Nocturnal: soft nighttime crickets active during night cycle.

---

## Playable Mini-Games

- **1v1 Physics Boxing**: Step into the elevated boxing ring in the Entertainment District (<kbd>E</kbd>). Fight the AI brawler "Iron Delulu" with punches, blocks, stamina management, and knockout mechanics for +300 XP and +180 Coins.
- **Arcade Arena Wave Survival**: Step into the Arcade pavilion (<kbd>E</kbd>) to battle holographic training bots, practice punch combos, and clear survival waves.
- **Neon Strike Bowling**: Approach the hardwood lane in the Entertainment District (<kbd>E</kbd>). Aim with <kbd>A</kbd>/<kbd>D</kbd>, charge roll power with <kbd>Space</kbd>, and knock down all 10 pins for a STRIKE!
- **Cyber Drone Circuit**: Step onto the Industrial District launch pad (<kbd>E</kbd>) to pilot a 3D quadcopter drone through 6 high-speed aerial checkpoint rings.
- **Street Racing Championship**: Step up to the starting arch in the Entertainment District (<kbd>E</kbd>). Race through checkpoints across the city against the timer for cash and XP rewards.
- **Street Football**: Enter the caged court in the Entertainment District. Dribble and kick the physics soccer ball into the goal nets.
- **Parkour Rooftop Run**: Climb the obstacle pads in Emerald Park. Navigate elevated beams and jump pads to reach the final gold rooftop pad.
- **Lake Fishing**: Head to the wooden pier at the lake. Cast your line and reel in rare cyber fish.

---

## Docker & Container Deployment

To launch the entire production stack (Vite Client + WebSocket Game Server + PostgreSQL Database) in Docker:

```bash
docker compose up --build
```

- **Game Application**: Accessible at `http://localhost:2567`
- **PostgreSQL Database**: Accessible on port `5432`
- **Data Persistence**: Backed by named volumes `delulu-game-data` and `delulu-pgdata`.
- **Offline / Fallback Mode**: If PostgreSQL is not running, the server seamlessly runs using local DEV JSON persistence (`server/data/delulu_db.json`).

---

## Re-generating the 3D Character Model (Optional)

The game includes a pre-built character model at `public/assets/characters/player.glb`. If you have Blender installed and wish to rebuild it:
```bash
npm run build:character
```

---

## Automated Testing

To run the complete automated 22-test multiplayer E2E suite:
```bash
npm test
```
Verifies concurrent client connections, player movement synchronization, vehicle driving sync, real-time chat, minigame rewards, 1v1 boxing matches, arcade combat, multi-car street races, delivery mission lifecycles, and daily bounty reward claims.

---

## Production Build

To build the optimized client bundle for deployment:
```bash
npm run build
```
Compiled output will be placed in `delulu-duniya-phase1/dist/`.
