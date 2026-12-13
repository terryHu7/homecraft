# Avatar, Accessories, and Skin

Opening a website directly uses its configured character. Visiting another website through a portal keeps the departure skin, including across reloads and further portal visits. Opening a website directly again uses that website's character.

## 3D Hairstyles, Hats, and Wearables

By default, Homecraft uses the plain square base avatar with no 3D hair or accessories attached (`plugins: []`). When you want to add a hairstyle, hat, scarf, or other wearable, build it as separate 3D meshes attached to the avatar's joints, reserving the 64×64 PNG skin for colors and flat surface details. The skin's second head layer is still a flat cube and cannot represent projecting fringes, hat brims, tapered crowns, or draped parts.

![3D hat and scarf wearable example in front, side, and rear views](images/avatar-accessories.webp)

### Quick Start (Reference Example)

[examples/avatar-accessories/](../examples/avatar-accessories/) demonstrates attaching a 3D Santa hat and scarf to `avatar.head` and `avatar.body` with walking motion. Use it as a starting point for custom hairstyles, hats, or wearables:

1. Copy [examples/avatar-accessories/](../examples/avatar-accessories/) to `world/plugins/avatar-accessories/`.
2. Enable it in `home.config.js`:

   ```js
   plugins: ['avatar-accessories'],
   ```

3. Reload the site and replace or tune the box coordinates, colors, and motion parameters in the copied `index.js`.

### Attachment, Coordinates, and Motion

- **Joints and batching**: Attach head wearables to `host.avatar.head` and torso wearables (scarves, backpacks, or shoulder-draped parts) to `host.avatar.body` inside [plugin setup](plugins.md). Child meshes follow animations and hide automatically in first person. Batch static boxes into `THREE.InstancedMesh`, call `host.world.lighting.apply(mesh)` so custom `MeshLambertMaterial` parts receive baked interior lighting, and dispose of meshes, geometries, and materials when the plugin stops.
- **Pixel coordinates**: One skin pixel is `1.8 / 32` meters, with +Y up and +Z forward.
  - `avatar.head`: origin at the neck; head spans `±4` px in X/Z and `0–8` px in Y (add `0.5` px per face for the second layer).
  - `avatar.body`: origin at the feet; torso spans `±4` px in X, `12–24` px in Y, and `±2` px in Z (neck sits at `y = 24` px).
- **Secondary motion**: Split soft or hanging parts (such as a hat tip, scarf tail, or long hair) into a pivoted child mesh and animate them in `setup().update(dt)` with zero per-frame allocations. Skip animation when `prefers-reduced-motion: reduce` matches.
- **Portal visitors**: Only the 64×64 PNG travels across portals. Check `(await wornSkin()).carried` from `@engine/traveller.js` to keep personal accessories on the site's own character; shared seasonal or event wearables may omit this check to apply to visitors as well.
- **Verification**: Check front, side, and rear views on desktop and mobile—including walking and head turns—for silhouette, clearance, and unobstructed eyes. Run `npm run check` with the plugin enabled.

## Skin Requirements

1. For a custom skin, use a **64×64 PNG with standard four-pixel-wide arms**. Save it as `assets/me.png` and set `skin: 'assets/me.png'` in `home.config.js`. Use `assets/skin-template.png` as a reference. The 64×32 and slim three-pixel-arm formats are not supported.
2. Keep the engine's 1.8 m base model, UVs, joints and animations intact. For a skin-only request, paint the PNG within the existing UV layout.
3. Load custom skins through configuration and keep the released `engine/world/skin.js`. On every receiver, `skin=default` means Homecraft's default green-hoodie character.
4. PNG files are capped at **18,000 bytes**, at most 24,000 characters when encoded. The engine checks the PNG signature, the IHDR size and the decoded image, then redraws it without metadata before carrying it.
5. The player model uses the result of `traveller.wornSkin()`. The about card, phone profile and Dock avatar retain the website author's information. `setup()` must not replace the received visitor skin.
6. Use [portal protocol v1](protocol.md). Set `homecraft: true` only after the destination integrates the protocol, and verify that it receives the skin correctly.

If a file fails to load, times out or has an unsupported format, use the default character and carry it on subsequent visits. Received skins are used only for local rendering; no visitor scripts run.

## Adding to an Existing Three.js Site

`engine/door-protocol.js` has no Three.js dependency. Host the file and call `createTravelSession(ownerSkinURL, defaultGreenHoodieSkinURL)` to create a session. At startup, call `arrive()`, then `await wornSkin()` to get the skin `url` for your model. To leave, generate a link with `await link({ url, homecraft: true })`, then call `navigateDoor(href)`.

Existing websites and blogs can use the [portal plugin](../plugin/). The plugin also provides `visitorSkin()`, letting a 3D website read the visitor's skin.

## Checking

Run `npm run check:site` to check skin format, unexpected transparency and arm width. Run `npm run check:portal` to check cross-site visits.
