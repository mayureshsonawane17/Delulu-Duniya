# Player character asset

Place the character here as **`player.glb`** (exact name, lowercase):

    public/assets/characters/player.glb

Requirements / tips
- Rigged (skinned) humanoid, glTF Binary (.glb). Draco/Meshopt-compressed files are not supported by the current loader setup.
- Any scale is fine: the game rescales it to 1.8 m tall and puts the feet on the ground.
- Should face +Z (the glTF default). If it faces the other way, set `modelYawOffset: Math.PI` in `src/player/config.js`.
- Clips named like Idle / Walk / Run / Sprint / Jump / Fall / Land are detected automatically.
  Other names: set them in `CHARACTER_CONFIG.animationNames` (src/player/config.js).
- Clips should be "in place" (no forward travel). Hips drift on Mixamo-style clips is removed automatically.
- Mixamo: download with "Without Skin" for extra clips, or export a character + each animation as FBX and merge in Blender
  into one GLB. Check the browser console after load: it prints the clip names found and the state -> clip mapping.
