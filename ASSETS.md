# DELULU DUNIYA — Asset Registry & Licensing

All assets used in **DELULU DUNIYA** are either procedurally generated, authored in Blender, or synthesized via real-time WebAudio code. There are zero external proprietary or unlicensed dependencies.

---

## 1. 3D Character Model

- **File**: `delulu-duniya-phase1/public/assets/characters/player.glb`
- **Source**: Procedural Blender generator script located at [`build_delulu_player.py/build_delulu_player.py`](file:///Users/mayureshsonawane/Desktop/Delulu%20Duniya/build_delulu_player.py/build_delulu_player.py).
- **License**: CC0 / MIT (Custom project generator).
- **Technical Specs**:
  - glTF 2.0 Binary ($461\text{ KB}$).
  - $7{,}516$ polygons, $21$ bones.
  - 7 animations: `Idle`, `Walk`, `Run`, `Sprint`, `Jump`, `Fall`, `Land`.
  - 8 PBR material slots (`Mat_Skin`, `Mat_Hair`, `Mat_Eyes`, `Mat_Hoodie_Main`, `Mat_Hoodie_Accent`, `Mat_Cargo_Pants`, `Mat_Sneaker_Upper`, `Mat_Sneaker_Sole`).

---

## 2. Vehicles

- **Architecture**: Procedural modular Three.js buffer geometry and PBR materials with animated steering pivots, rotating wheels, brake lights, and headlights.
- **Models**:
  1. **Viper GT Sports Car**: Low-chassis performance coupe, dual vents, rear spoiler ($28\text{ m/s}$).
  2. **Executive Sedan**: 4-door balanced roadster ($22\text{ m/s}$).
  3. **Titan 4x4 SUV**: High-clearance heavy chassis ($19\text{ m/s}$).
- **Custom Drop-in GLB Support**: Any standard car GLB can be loaded into `public/assets/vehicles/` and referenced in `VEHICLE_CONFIGS`.
- **License**: CC0.

---

## 3. Audio & Sound Effects

- **Engine**: Procedural WebAudio API synthesis implemented in [`src/audio/AudioManager.js`](file:///Users/mayureshsonawane/Desktop/Delulu%20Duniya/delulu-duniya-phase1/src/audio/AudioManager.js).
- **Synthesized Effects**:
  - Footsteps (band-pass filtered procedural noise + pitch wobble).
  - Jump (exponential frequency sine sweep).
  - Landing (low-frequency impulse decay).
  - Vehicle engine (dual sawtooth + triangle oscillator with real-time RPM frequency modulation from $55\text{ Hz}$ idle to $260\text{ Hz}$ redline).
  - Horn (dual $420\text{ Hz} / 530\text{ Hz}$ city car tone).
  - UI clicks, countdown beeps, goal sound, and victory reward arpeggios.
- **License**: CC0 (Procedural WebAudio).
