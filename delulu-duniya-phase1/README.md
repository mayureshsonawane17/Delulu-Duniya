# DELULU DUNIYA — NO CAP: 100% COOKED
## Phase 2: GLB character + animation system

Vite + Three.js browser game. Phase 1 city is unchanged; the placeholder avatar is now
replaced by a GLB character (falls back to the old placeholder if the file is missing).

### Run
```bash
npm install
npm run dev      # then open the printed URL (usually http://localhost:5173)
npm run build && npm run preview
```
Requires Node 20.19+ or 22.12+.

### Controls
WASD move · Mouse look (click to capture) · Shift sprint · Space jump · V camera · Esc release mouse · gear = settings/rebinding

### Character asset
Put your model at `public/assets/characters/player.glb` (see the README in that folder).
Dev console helper: `__character.state` shows the current animation state.

### Structure
```text
public/assets/characters/player.glb      <- YOU provide this
src/main.js                              movement/camera/city (modified)
src/style.css                            (unchanged)
src/player/config.js                     all tuning: clip-name mapping, thresholds, fades, speeds
src/player/PlayerCharacter.js            GLB loading, placeholder fallback, mixer, first-person view
src/player/animationController.js        idle/walk/run/sprint/jump/fall/land state machine + crossfades
src/player/modelUtils.js                 normalise model, strip root motion, clip auto-detect, dispose
src/player/placeholderAvatar.js          the Phase 1 avatar, kept as fallback
src/player/characterLoadingUI.js + .css  small "Loading character…" chip
```
