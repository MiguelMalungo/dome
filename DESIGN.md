# Design

What the site is trying to be, and the rules that keep it that way. Facts about the business are in `docs/business-brief.md`; how to work on the code is in `CLAUDE.md`.

## The idea

**One dome, built in front of you from its real 105 triangles.** Everything on the page is that same dome, drawn from the kit’s own geometry. Three times it is live:

1. **As a photograph** (hero): the bare structure stands in a meadow. As you scroll, the 105 panels fly in and lock on one by one, and the counter runs from 0 to 105. The last of them close the front wall, and the porch with the door docks against it. Then the light goes on inside.
2. **As a manual** (how it works): the same dome as a drawing, on a sheet that stays put while its four pages turn. It changes size, comes apart into the stacks it ships in, waits while the base goes down, and goes up again ring by ring. The page numbers are a strip of triangles.
3. **As something to try** (covers): choose a skin and the panels flip over. Click any triangle and it becomes a window. Switch to night. What you chose goes into the quote form.

And three times it holds still, to show what the live scenes cannot: the room inside, from wall to wall (after the models); six triangles meeting at one point, bolted together (beside the parts sheet); and the house half open and half clad between forest and soil, with the sustainability notes standing around it.

What someone should feel in the first three seconds: *I could build that.* The picture people share: panels in mid-air around a half-clad dome.

It would not work for another company. The triangle count, the two shapes, the order of the rings and the photographs all come from this kit.

## Motion

- **The verb is “lock into place”.** Things travel, turn and seat themselves, with the slightest overshoot, like a part clicking home: `--lock`. Big moves glide: `--glide`. Both are in `src/styles/global.css`.
- **Buttons are flooded by a triangle.** A point grows out of the button’s mark until its sides have crossed the whole button; the mark turns over but goes on pointing the same way. Ochre buttons flood with paper, the others with ochre.
- **Other small things turn over** too, like a panel: the triangle at the end of a cover’s name, the logo’s apostrophe.
- **Links draw a line** under themselves. Links inside a sentence have one already, and it thickens.
- **From page to page** the new page is uncovered along the slope of a triangle’s side. The menu on a phone opens the same way.
- Two things move by themselves. The manual’s drawing swings slowly, as if on a turntable. In the covers, one triangle lifts now and then to show that it can be picked, until somebody picks one.
- Words and drawing change together: a page of the manual turns where its step begins, never before or after.
- No fade-ins on sections. If something moves, it is part of the dome or it answers the visitor.
- One clock (`src/lib/clock.ts`) drives it all, and one canvas moves between the three scenes.

**Without motion** (reduced motion, data saver, no graphics chip, no JavaScript) the page is complete: every scene has its own still picture, and choosing a cover still works.

## Colour

| Name | Value | Used for |
| --- | --- | --- |
| Pine | `#1E3D34` | Headings, lines, buttons |
| Deep pine | `#142A22` | Dark grounds, text plates on photos |
| Paper | `#F2F3EF` | Page ground |
| White | `#FBFBF8` | The manual’s sheet, form fields |
| Ochre | `#D49A2A` | Triangles, the sustainability ground, numbers on deep pine. Never text on a light ground |
| Ochre, for text | `#85570C` | Ochre words on light grounds |
| Wood, dark wood | `#C99A66`, `#5E3F25` | The drawings |

- In the drawings, type A triangles are wood and type B are ochre. It is the same code everywhere: manual, parts sheet, elevations.
- Each section owns its ground: photo, deep pine, white, paper, photo, deep pine, ochre, paper, white, paper, night photo.
- On ochre, white is for what is measured, pointed at or missing: the box-shaped house, the triangles it takes on top, the lines of the notes, the panel still to come.
- The focus ring is pine on light grounds and ochre on dark ones (`--focus`).

## Type

One family, Archivo, at two widths. **Wide and heavy speaks** (headings: weight 800, 112–115 % wide, tight). **Condensed annotates** (`.note`: measurements, captions, labels), the way a technical drawing is lettered. Running text is regular width.

## Composition

- Everything hangs on one left edge, `--gutter`.
- No two neighbouring sections share a layout.
- Words never sit straight on grass or trees. They go in the sky, on a deep-pine plate, or on solid ground below the picture. On wide, short windows the hero’s intro moves to a plate because there is not enough sky.
- Corners are square, 2 px at most. The only shape is the triangle.
- Models, plans and people are drawn to one scale, and the page says so. Each model’s dome, name, figures and plan share one left edge, and the figures are as wide as the dome.
- What you are changing stays in sight: the covers fit in one view on a computer, and on a phone the dome is pinned above the choices.
- The header takes the colour of the ground it lies on, and marks the section you are in: a line under its name, an ochre triangle in the phone menu.
- The manual’s title stays above its four pages, so the sheet never has an empty top.
- Notes on a drawing stand in columns, each with one straight line to its spot. The drawing is turned and sized to meet the lines, not the other way round. On a phone each note brings its own detail of the drawing instead.
- The thank-you page says back what was chosen, and its dome wears the chosen cover.

## Words

- European Portuguese first, English as a real second language, not a mirror.
- Short sentences, concrete nouns, no numbers without a source. “Triângulos de estrutura” are the frames; “painéis” are only the cover.
- The pictures are renders, and the footer says so.

## How the photographs come alive

The photos are Blender renders of the same 105 pieces, taken by one camera. The live three.js camera stands in exactly the same place, so a 3D triangle can wear its own part of the photograph and lift off it. While pieces are in the air, a second photo of the empty meadow (with the dome’s shadow still on it) stands behind them. How to make the photos again: `docs/images.md`.
