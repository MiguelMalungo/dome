# Photos

Every photo on the site is a render of **the same dome the site draws in 3D**: 105 triangles, 75 A + 30 B, built from `src/lib/dome/pieces.ts` at the size of a D’OME 6 and photographed in one meadow. All the outside views come from one camera. That is why a triangle can lift off the photograph: the live 3D dome lines up with the picture pixel for pixel, and each piece carries its own part of it.

They are illustrations, and the footer says so. Real photos of built domes are welcome (a gallery, a case study), but they cannot simply replace the `hero-…` and `cover-…` files: the live scenes only work with pictures taken by that camera. `inside`, `evening` and `joint` have cameras of their own, so a real photo can take their place at any time.

## The files

All in `src/assets/plates/`, each as AVIF and WebP in two widths.

| Name | What it shows | Where |
| --- | --- | --- |
| `hero-frame` | The bare timber structure, late sun | First screen |
| `hero-frame-ghost` | The meadow with the dome’s shadow, but no dome | Behind the pieces while they move |
| `hero-osb` | The finished house | End of the hero’s assembly |
| `hero-door` | Two pictures side by side: the front wall with all its panels, before the porch, and the porch cut out by itself | Hero, while the last panels and the door arrive |
| `hero-osb-night` | The house at dusk, lights on | Hero, `public/og.jpg` |
| `cover-osb`, `-cork`, `-fabric`, `-glass`, `-panes`, `-frame` | The dome in each skin; `panes` is all windows, `frame` none | Covers, by day |
| the same with `-night` | The same at dusk (not `frame`) | Covers, “Noite” |
| `inside` | The room, furnished after the D’OME 6 example plan (its bed and bathroom are left out of the picture) | After the models |
| `evening` | The same room seen from outside at dusk, through the pentagon of windows. The next pentagon to the right stays closed (`shut` in `scene.py`): edge on, its frame looked like a loose board | Footer |
| `joint` | Six triangles of the structure meeting at one point | How it works, beside the parts |
| `still-osb`, `-cork`, `-fabric`, `-glass` | The covers section, photographed | Covers without 3D |
| `manual-1` … `manual-4` | The four assembly steps, photographed | How it works, without 3D |

`wide` and `tall` in a file name are the desktop and phone crops.

## Make them again

Only needed when the dome’s geometry, the scene or a material changes.

```sh
# 1. Render (free, on this Mac; slow, so leave it running). Setup is in the header of the script.
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender sh scripts/photos/blender/render-all.sh renders

# 2. Crop, grade and export into src/assets/plates/, plus public/og.jpg (the picture shown when a link is shared)
node scripts/photos/plates.mjs renders

# 3. Photograph the live scenes for visitors without 3D (needs a running copy of the site and Playwright)
node scripts/photos/stills.mjs http://localhost:4321/
```

- The scene (meadow, cork oaks, deck, door, skins, light) is `scripts/photos/blender/scene.py`; the room, the evening view into it and the close-up of a joint are in `interior.py`.
- The porch is in `door()` in `scene.py` **and** in `src/lib/dome/porch.ts`, with the same measurements.
- The camera is `REF` in `scene.py` **and** in `src/lib/dome/plate.ts`; the crops are `CROPS` in `plates.mjs` **and** in `plate.ts`. Change both or the triangles no longer line up.
- The full-size renders are not in the repository (about 90 MB). `renders/` is ignored by git.

## Photos for the promo video

`scripts/photos/higgsfield.mjs` holds one prompt per photo and calls the Higgsfield API. It makes the four vertical shots of the promo video (`video-hero`, `video-kit`, `video-build`, `video-interior`, into `video/public/shots/`). The video also uses `src/assets/photos/cover-*.jpg` and some drawings from `src/illustrations/`. The site itself no longer uses either folder.

1. Create an API key at https://cloud.higgsfield.ai. The API is billed from its own balance, separate from a higgsfield.ai plan.
2. Put it in `.env` (gitignored): `HF_API_KEY_ID=…` and `HF_API_KEY_SECRET=…`.
3. Run:

```sh
npm run photos -- video-hero --force     # redo one
npm run photos -- --dry-run              # show the prompts, spend nothing
```
