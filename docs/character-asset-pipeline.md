# Arin Vale — Character Asset Pipeline

Current state (Phase 3.1.1): Arin is an articulated placeholder built from
primitives in `src/player/character.ts`. It is **not** a finished sculpted
model. The rig is the stable interface; a real model can replace the meshes
without touching movement/animation code.

## Drop-in GLB requirements

- Format: binary glTF (`.glb`), single skinned mesh (or a few), textures
  embedded, total download ideally < 2 MB for low-end Android.
- Scale/origin: total height **5.4 world units**, origin at ground level
  between the feet, faces **+Z** at rotation 0 (matches `ArinRig.root`).
- Bones/joints must expose these names (see `CHARACTER_ASSET_SPEC` in
  `src/player/character.ts`): hips, torso, head, upperArmL, forearmL,
  upperArmR, forearmR, thighL, shinL, footL, thighR, shinR, footR,
  scarfTail, prism.
- Joint pivots must match the placeholder: hips at y≈2.62, shoulders at
  torso-local (±0.78, 1.24), elbows 0.95 below shoulders, knees 1.18 below
  hips, ankles 1.12 below knees. The procedural animator
  (`src/player/animation.ts`) rotates these joints directly, so pivot
  placement matters more than mesh detail.
- Prism: separate small mesh named `prism` at chest (torso-local
  ≈ (-0.52, 1.18, 0.54)); it is Arin's personal shard and must stay
  visually distinct from the five Key Shards.
- Materials: MeshStandardMaterial-compatible PBR, no transparency except
  the Prism halo. Keep draw calls low (merge by material where possible).

## Integration steps (future phase)

1. Add the GLB under `public/models/arin.glb` (Vite copies it to `dist/`).
2. Load with `GLTFLoader` from `three/addons/loaders/GLTFLoader.js` in a
   new `src/player/characterAsset.ts`; map loaded bones onto `ArinRig`.
3. Keep `buildArin()` as the instant placeholder/fallback while loading
   and on load failure, so gameplay never blocks on the asset.
4. Verify idle/walk/run/jump/fall/land poses and Prism placement in the
   browser on a low-end Android profile before removing the placeholder.
