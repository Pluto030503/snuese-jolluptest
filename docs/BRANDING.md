# 지학지니

The login mark places live Korean text over the supplied department emblem: shared 지 at top left, 학 at top right, 니 beneath 지. The sidebar lockup places the emblem left of 지학지니. Korean text remains HTML for sharp rendering and accessibility.

- Emblem asset: `web/assets/brand/earth-crest-inverted.png`.
- Wordmark font: `web/assets/brand/jihakjini-wordmark.woff2`, a three-syllable subset of Gowun Batang Bold, renamed JihakJini Wordmark. Source: https://github.com/yangheeryu/Gowun-Batang . License: `web/assets/brand/OFL.txt` (SIL OFL 1.1).
- Mode: built-in imagegen edit of the user-supplied crest; dark background, inverted monochrome artwork. The selected image was copied into the project without further bitmap processing.

Image edit prompt:

> Perform a faithful pixel-style edit, not a redesign, of the provided existing department emblem. Output a square asset on a solid very dark charcoal #181818 background. First tightly crop empty paper margins around the existing whole emblem including its N E S W compass letters, with 5 percent safety padding; then do a true grayscale photographic NEGATIVE / INVERT operation: ORIGINAL BLACK INK MUST BECOME WHITE and ORIGINAL WHITE PAPER / WHITE LETTERS MUST BECOME DARK CHARCOAL. Critically, retain dark open spaces BETWEEN the white laurel leaves, and retain dark original lettering knocked out from the now white book. Do NOT draw new outlines or fill originally white areas with white; do NOT turn the wreath into a solid white disk. Preserve the exact Korean central glyph, exact compass geometry, leaf geometry and Latin typography from the original. Upscale the cropped original cleanly with smooth antialiasing. No new text and no new title; title will be added later as HTML. No paper texture, distress, glows, shadows, random dots, checkerboards, or mockup. Just the faithful inverted original on a uniform #181818 square.
