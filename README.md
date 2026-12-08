# Letters to the Stars ✦ (v6)

Write a wish. Two friends kneeling by a small fire kindle it and send it into the sky and it becomes a star.
Pure HTML/CSS/JS, deployable as-is on GitHub Pages.

## What's in the scene
- **Two friends by a small fire (pixel art)**: two pixel-art figures kneel on the hill, sitting back on their heels, bent over a little
  campfire with cupped hands (now and then one leans in to blow on it). Make a wish: the flame flares, embers rise,
  they lift the light out of the fire together, sit back and watch it fly up to become a star, then lean in again.
- **WebGL sky shader**: breathing Milky Way (drifting light inside the band), nebula clouds, dust lanes,
  a slowly turning spiral galaxy, three layers of prismatic twinkling stars with mouse parallax,
  aurora curtains, the moon in tonight's phase, vignette and dithering.
- **Sky events**: shooting stars, occasional meteor showers, a slow comet with dust + ion tails,
  random diffraction glints. Menu ⋯ → *Call the aurora* / *Call a meteor shower*.
- **Wish stars**: breathing halo, slowly rotating 8-point flare, periodic anamorphic glint,
  orbit ring with two satellites (your wishes and new ones), threads of light with travelling pulses
  between neighbouring wishes, supernova birth (flash, shock rings, sparks) and a name label.
- Hill with glowing flowers, fireflies, rising light motes, cursor stardust. Synthesised sound.
- Mobile: 30 fps and fewer particles. Pauses when hidden. Falls back to a CSS sky without WebGL.

## Where letters are kept
| Mode | How | Who sees the letters |
|---|---|---|
| **Private** (default) | `js/config.js` left empty → localStorage | Only you, in this browser. Still there when you come back. |
| **Shared** | Fill `js/config.js` with Supabase URL + anon key | **Everyone** who visits. New letters from others appear within ~45 s. |

### Turn on the shared sky (≈5 minutes, free)
1. Create a project at supabase.com.
2. SQL Editor → paste `supabase.sql` → Run.
3. Project Settings → API → copy **Project URL** and **anon public** key into `js/config.js`.
4. Push to GitHub Pages.

Notes
- The anon key is designed to be public. Row Level Security only allows reading visible letters and adding new ones.
- To remove a letter for everyone: Table Editor → `letters` → set `hidden = true` (or delete the row).
- "Let this star go" on a shared wish hides it from *your* sky only.
- If Supabase is unreachable, letters are kept in the browser and the sky says so.
- A shared, anonymous wall can attract spam; keep an eye on the table now and then.

## Run locally
    python -m http.server 8000   # http://localhost:8000

## Versioning
Bump `V` in index.html (and the `?v=` query strings) together with `version.txt`.
