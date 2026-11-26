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
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Move character / Steer & accelerate vehicle |
| **Mouse** | Look around (click window to capture pointer) |
| <kbd>Left Shift</kbd> | Sprint (speed up to $9.0\text{ m/s}$) |
| <kbd>Space</kbd> | Jump on foot / Handbrake drift in vehicle |
| <kbd>E</kbd> | **Interact** (Enter/exit cars, join mini-games) |
| <kbd>V</kbd> | Switch camera (1st / 3rd person on foot; Chase / Hood / Far in car) |
| <kbd>G</kbd> | Open **Garage & Wardrobe Shop** |
| <kbd>H</kbd> | Honk vehicle horn |
| <kbd>Enter</kbd> | Open in-game chat box |
| <kbd>F3</kbd> | Toggle debug overlay (FPS, draw calls, triangles, position) |
| <kbd>Esc</kbd> | Release mouse pointer lock |

---

## Explore the 5 City Districts

1. **Downtown Commercial (Center)**: Corporate skyscrapers, wide crossing avenues, Central Plaza with animated fountain and seating.
2. **Neon Entertainment (North-West)**: Arcade Arena, Street Racing starting arch, Street Football caged court, Boxing Pavilion.
3. **Oakwood Residential (North-East)**: Warm brick apartment blocks, courtyards, quiet residential parking stalls.
4. **Bayview Industrial (South-West)**: Freight warehouses, colorful shipping container stacks, vehicle test tracks.
5. **Emerald Lakeside Park (South-East)**: Central park lake, wooden fishing pier, rooftop parkour obstacle course, lush green lawns.

---

## Playable Mini-Games

- **Street Racing Championship**: Step up to the starting arch in the Entertainment District (<kbd>E</kbd>). Race through checkpoints across the city against the timer for cash and XP rewards.
- **Street Football**: Enter the caged court in the Entertainment District. Dribble and kick the physics soccer ball into the goal nets.
- **Parkour Rooftop Run**: Climb the obstacle pads in Emerald Park. Navigate elevated beams and jump pads to reach the final gold rooftop pad.
- **Lake Fishing**: Head to the wooden pier at the lake. Cast your line and reel in rare cyber fish.

---

## Re-generating the 3D Character Model (Optional)

The game includes a pre-built character model at `public/assets/characters/player.glb`. If you have Blender installed and wish to rebuild it:
```bash
npm run build:character
```

---

## Production Build

To build the optimized client bundle for deployment:
```bash
npm run build
```
Compiled output will be placed in `delulu-duniya-phase1/dist/`.
