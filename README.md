# D’OME — website

Bilingual (PT/EN) site for D’OME wooden geodesic domes, built with [Astro](https://astro.build).

## Run it

Needs Node.js 22.22 or newer (`node -v`). On this Mac it is installed with Homebrew as `node@22`; put it first on your `PATH`:

```sh
export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
```

```sh
npm install
npm run dev        # http://localhost:4321
npm run build      # static site in dist/
npm run preview    # serve dist/ locally
```

Keep the project out of iCloud Drive: iCloud corrupts `node_modules`. It lives in `~/Developer/dome`; GitHub is the backup.

## Promo video (Instagram Reels / TikTok)

`video/` is a separate [Remotion](https://www.remotion.dev) project: a 42 s, 1080×1920 promo in Portuguese and English, cut to the beat of `video/public/music/hazy-nature-mood.mp3` (from 0:31.8: 4 bars of groove, the big drop at 0:42, 8 bars of full beat, then the break).

```sh
cd video
npm install
npm run studio     # preview and tweak in the browser
npm run render     # out/dome-promo-pt.mp4 and out/dome-promo-en.mp4
npm run covers     # out/cover-pt.jpg and out/cover-en.jpg (end card stills)
```

On-screen text is in `video/src/copy.ts`, the beat map and scene timing in `video/src/timeline.ts`. The vertical photos (`video/public/shots/`) come from `npm run photos -- video-hero video-kit video-build video-interior`; the cover photos and drawings are imported from the site's `src/`.

## Work on it with Claude Code

Open a terminal in this folder and run `claude`. `CLAUDE.md` gives it the project context, conventions and the open TODO list.

## Where things are

| What | Where |
| --- | --- |
| All text (PT + EN) | `src/i18n/ui.ts` |
| Contact details, model specs | `src/config.ts` |
| The idea, colours, type and motion | `DESIGN.md` |
| Photos (renders of the real geometry) | `src/assets/plates/`, made by `scripts/photos/` — see `docs/images.md` |
| The dome in 3D | `src/lib/dome/`, started by `src/scripts/home.ts` |
| Photos and drawings for the video | `src/assets/photos/`, `src/illustrations/` |
| Logo files | `brand/` |
| Business notes | `docs/business-brief.md` |

## Deploy

The site is live at https://domehome.pt, hosted on Vercel. Pushing to `main` builds and publishes it:

```sh
git push
```

An older copy lives on GitHub Pages (https://miguelmalungo.github.io/dome/) and is updated with `npm run deploy`. It is served under `/dome/`, so links and assets go through `withBase()` (`src/lib/url.ts`).

The quote form is sent through [FormSubmit](https://formsubmit.co) to the address in `src/config.ts`.
