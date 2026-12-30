# D’OME website

Marketing site for **D’OME**, a business selling wooden geodesic dome kits (DIY) with an optional build-for-a-fee service. The kit's structure is 105 easy-to-assemble wooden triangle frames (2 shapes: 75 A + 30 B) that bolt together; cover panels of the same shapes go on top. Say "triângulos de estrutura" for the frames and "painéis" only for the cover. Covers: OSB, cork, technical fabric, glass. Sustainability is a core message. Business context: `docs/business-brief.md`.

## Stack

- Astro 7 static site, no UI framework. Node ≥ 22.22.
- `npm run dev` (http://localhost:4321) · `npm run build` → `dist/` · `npm run preview` · `npm run photos` (Higgsfield, for the video only)
- three.js + Lenis, both loaded on demand. No GSAP: all motion runs on one small clock, `src/lib/clock.ts`.
- System Node is 20; use Homebrew's `node@22` (`/opt/homebrew/opt/node@22/bin`).
- The project lives in `~/Developer/dome`, outside iCloud Drive (iCloud corrupted `node_modules`). Don't move it back.
- Fonts: `@fontsource-variable/archivo` (width + weight axes), self-hosted.
- Quote form: FormSubmit (`business.formAction` in `src/config.ts` → formsubmit.co, CC + subject there too). Empty `formAction` falls back to Netlify Forms (`data-netlify`).
- Hosting: https://domehome.pt on Vercel. **Pushing to `main` publishes.** `npm run deploy` only updates the older GitHub Pages copy at https://miguelmalungo.github.io/dome/, which is served under `/dome`: build every internal link or `public/` asset URL with `withBase()` (`src/lib/url.ts`) or `paths` / `pathOf()` (`src/i18n/ui.ts`), never a bare `/…`.
- `docs/business-brief.md` is internal: kept out of the public repo via `.git/info/exclude`.

## Languages

- Portuguese (pt-PT, European Portuguese) is the default at `/`; English at `/en/`.
- **All copy lives in `src/i18n/ui.ts`.** Never hard-code text in components. Every key must exist in both `pt` and `en` (the `en` object is typed from `pt`).
- Print sentences through `typeset()` (`src/lib/typeset.ts`, with `set:html`) where they can hold “CO₂” or a hyphenated word such as “mantém-no”.
- Use European Portuguese spelling and vocabulary (equipa, telemóvel, contacto, registo…), never Brazilian.

## Structure

- `DESIGN.md`: the idea behind the site, the palette, type and motion rules. Read it before changing how something looks or moves.
- `src/components/HomePage.astro`: the one-page home, sections in order: Hero, Facts, HowItWorks, Models, Inside, Covers, Sustainability (with Cutaway, the drawing its notes point at), Services, Faq (with AnswerDrawing, one drawing per answer, chosen by the item’s `id` in `ui.ts`), QuoteForm (with YourDome, the drawing of the dome being asked for, also on the thank-you page). Other pages: privacy, thanks, 404.
- Section anchors are Portuguese in both languages: `#como-funciona #modelos #revestimentos #sustentabilidade #construimos #perguntas #orcamento`. The manual's four pages are `#passo-1` … `#passo-4`.
- `src/config.ts`: contact details (empty = hidden) and model specs.
- `src/components/Logo.astro`: the D’OME wordmark as inline SVG (`lattice` | `solid`), coloured by `currentColor`.
- `src/assets/plates/` + `src/lib/plates.ts`: the photos. They are Blender renders of the site's own dome, made and exported by `scripts/photos/` (how: `docs/images.md`). Don't swap one for another picture: the live 3D lines up with them pixel for pixel.
- `src/lib/drawing.ts`: dome elevations and plans as SVG (cladding, timber frames, bolts, outline, the wall in plan), drawn at build time from the same geometry. `src/lib/plans.ts`: the example floor plans, in metres. `src/lib/dome/person.ts`: the one 1.75 m person in every drawing. Their colours are tokens in `global.css` (`--frame-…`, `--osb-…`, `--cork-…`, `--fabric-…`, `--glass-…`).
- `src/assets/photos/`, `src/illustrations/*.svg` and `scripts/photos/higgsfield.mjs` are only used by the promo video. The drawings come from `python3 scripts/illustrations/render.py`; don't hand-edit them.
- `brand/`: logo files (SVG + PNG) for use outside the site.
- 3D + motion (progressive enhancement): `Base.astro` adds `html.stage` only with WebGL 2 on a real GPU, no reduced motion and no data saver; without it every section has its own still pictures, and the page is complete. If the 3D fails later, `src/scripts/home.ts` removes the class.
- `src/lib/dome/`: `geometry.ts` (3V 5/8, 105 faces: 75 A + 30 B, and `envelope()` for the 18 % claim) → `pieces.ts` (one timber frame + one panel per face, shared with Blender) → three scenes, one canvas that moves between them (`stage.ts`): `HeroAct.ts` (all 105 panels fly onto the photographed structure one by one, then the four parts of the porch, `porch.ts`), `ManualAct.ts` (the drawing; its `target` runs from 0 to 4, one whole number per page; `VIEWS` is how each page looks at it), `CoversAct.ts` (panels flip to another skin; click one to make it a window). `flight.ts` holds every panel’s way through the air: after a change there or in `porch.ts`, run `node scripts/flights.mjs` to check that no two pieces touch (`--search` finds new ways). `plate.ts` keeps the live camera and the photos in register.
- `src/scripts/`: `home.ts` starts the hero, turns the manual's pages (with or without the 3D) and loads the other two scenes when they come near; `manual.ts`, `covers.ts` (also hands the chosen dome to the quote form, windows included), `your-dome.ts` (the drawing beside the form), `smooth-scroll.ts`. The quote form leaves the chosen model, cover, windows and service (never personal data) in `sessionStorage` for the thank-you page. Keep motion to these moments: no generic fade-ins on every section.
- `video/`: separate Remotion project (own `package.json`) for the 9:16 Reels/TikTok promo, PT + EN. Copy in `video/src/copy.ts` (same rules: European Portuguese, no invented numbers). Every scene starts on a bar of the beat map in `video/src/timeline.ts`; keep cuts on the grid (`bar(n)`; 90.75 BPM, so a beat is 19.83 frames; video starts on the downbeat at 0:31.8, big drop at `bar(4)`, break and end card from `bar(12)`). Text stays inside `SAFE` (Reels/TikTok UI).

## Brand

- Colours: pine `#1E3D34` (ink), paper `#F2F3EF`, ochre accent `#D49A2A` (decorative only; use `#85570C` for ochre text on light backgrounds), wood `#C99A66`, wood dark `#5E3F25`. Tokens in `src/styles/global.css`.
- Type: Archivo Variable; headings at `font-stretch: 112–115%`, weight 800.
- Motif: the ochre triangle (the logo’s apostrophe) for bullets, step numbers and the mark in every button (`.btn` in `global.css`; `--on`, `--back`, `--light`, `--ochre` variants, coloured through its `--btn-*` variables).
- The logo’s D is the dome seen from the side, the O is the dome seen from above. Don’t redraw it with a font.

## Content rules

- Don’t invent numbers. Specs come from the geometry (see the brief). Sustainability claims must keep their footnoted source.
- The FSC/PEFC line and the delivery area are unconfirmed: check `docs/business-brief.md` before changing them.

## Open TODOs

- [ ] Phone / Instagram in `src/config.ts` (email is set).
- [ ] Privacy page (`/privacidade/`, `/en/privacy/`): the owner must check it, above all who is responsible for the data and how long requests are kept.
- [ ] Quote form: send one real request from https://domehome.pt and check that it arrives (FormSubmit asks the inbox to confirm a new sender once).
- [ ] FSC®/PEFC line and delivery area: still unconfirmed (see the brief).
- [ ] The GitHub Pages copy is still online and competes with domehome.pt in search. Take it down when nobody needs it.
