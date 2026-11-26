# DELULU DUNIYA — NO CAP: 100% COOKED
## Phase 1: Playable city prototype

This is a runnable browser prototype built with Vite and Three.js.

### Requirements
- Node.js 20.19+ or 22.12+
- npm
- A modern desktop browser with WebGL enabled

### Run locally
1. Extract the ZIP.
2. Open a terminal in the `delulu-duniya-phase1` folder.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open the local URL printed by Vite (usually `http://localhost:5173`).

### Controls
- WASD: move
- Mouse: look around (click the game to capture the mouse)
- Left Shift: sprint
- Space: jump
- V: switch first-person / third-person camera
- Esc: release mouse
- Gear icon: settings and custom key bindings

### What is included
- Three.js 3D scene and renderer
- Procedurally generated modern city district
- Roads, lane markings, sidewalks, buildings, windows, plaza, fountain, trees, street lamps and display cars
- Third-person and first-person camera modes
- Mouse look and keyboard movement
- Sprint and jump
- Ground gravity and building collision
- Camera obstruction check
- Basic HUD and settings panel
- Custom key binding UI
- Balanced rendering defaults (pixel ratio capped at 1.5, modest shadow map)

### Important prototype limits
This is **Phase 1**, not the complete planned multiplayer game.
- The character is a temporary procedural placeholder, not a final animated character asset.
- The two display cars are scenery; driving is planned for a later phase.
- Collision currently covers the generated building footprints and ground bounds. It is not a full physics simulation.
- The city is procedural prototype geometry, not a finished hand-authored city.
- There is no multiplayer, account system, database, matchmaking, racing, FRAG or boxing yet.
- Key bindings work in the current session but are not saved after a page refresh.
- The minimap is a visual placeholder, not a live navigation map.

### Build for production
```bash
npm run build
npm run preview
```

### Project structure
```text
delulu-duniya-phase1/
├── index.html
├── package.json
├── README.md
└── src/
    ├── main.js
    └── style.css
```

### Next milestone
Phase 2 should replace the placeholder avatar with a rigged GLB character, add proper animation states, improve capsule collision and camera collision, and introduce a configurable input system with persistent settings.
