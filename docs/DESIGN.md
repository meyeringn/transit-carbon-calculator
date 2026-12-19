# Transit Carbon Calculator design

**Idea:** every ride is a seed. EPA says how much CO₂ a city tree seedling takes up, so a commute has an honest number of trees in it. The page plants them.

**Feeling:** green, sunny, hopeful. A cut-paper landscape on a good day in Philadelphia, not a dashboard and not a startup landing page.

## The page is one landscape, top to bottom

1. **Sky.** The question, under a big sun. The ride you pick is the one on the hill.
2. **Field.** The form.
3. **Grove.** One drawn tree per seedling, or per 5, 10, 50 and so on, and the caption always says which. Moving the years slider plants more. Nothing is drawn if nothing is saved.
4. **Ground.** The path, with stops at a week, a month, a year, and the years you choose.
5. **Roots.** How we calculate, underground.

## Decisions and why

| Choice | Value | Why |
| --- | --- | --- |
| Body type | Atkinson Hyperlegible Next, variable 200 to 800 | Designed by the Braille Institute for low-vision readers. Distinct letterforms (its slashed zero is a feature). Self-hosted. |
| Display type | Shrikhand | Fat, leaning, hand-painted lettering that feels like a seed packet or a produce crate. Headings and big numbers only, never sentences. Self-hosted. Never Inter. |
| Deep leaf | `--ink #0f3d2a` | Text, buttons, the underground. |
| Sunshine | `--yellow #ffd02e`, `--sun #ffec9c` | The sky, the checked ride, the seed packet. As text, yellow goes only on deep leaf. |
| Field | `--leaf #8ccf4d`, `--paper #f4fbd9` | The ground you plant in. |
| Your ride / the car | `--ride #17643a`, `--car #c2371f` with hatching | The comparison bars. Each bar also has a text label and a number, and the car bar is hatched, so color is never the only cue. |

## Signature elements
- **The grove.** `plantingSpots()` in `js/app.js` is a fixed, evenly spread list of 200 spots, so the same commute always grows the same grove. The scale is set from 40 years of riding (`groveScale()` in `js/core.js`), so adding years never makes the grove shrink.
- **The seed packet.** The share image, 1080 by 1350, pinked edges and all. It shows one year of seedlings, to match the numbers printed on it.
- **The drawings.** SVG symbols at the top of `index.html`, with their colors written in so the share image can reuse them. "Walk or roll" shows a wheelchair user and a person on foot, together.

## Rules
- No decorative gradients, soft drop shadows, glassmorphism, emoji, or confetti. Depth comes from overlapping flat shapes.
- Every tree means something. Don't add trees to the grove for looks. (The hill in the sky is scenery and is drawn the same for everyone.)
- Body text 4.5:1 or better; borders, bars, and focus rings 3:1 or better. `npm test` checks every token pair.
- Three animations, each an answer to something the rider did: the ride rolls in, trees grow, the path draws. All are off under reduced motion.
- The form stays conventional: a real form, real radios, a real table.

## Family resemblance
Each of Nico's tools has its own object (BallotGap: the poll placard; Open Door Index: the rowhouse door; Elevator Watch: the shut elevator with a notice taped to it; this one: the seed packet). They share a plain-language headline question, an accessibility statement, the cookie-free GoatCounter note, and a footer link back to https://meyeringn.github.io/.
