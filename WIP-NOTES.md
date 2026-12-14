# WIP: docs match host text alignment (host-text-align)

Started 2026-12-14 00:40 UTC. Fix for docs that no longer match the code: c4d484d (unreleased,
next is 0.11.0) makes `.tl-root` set `text-align: start` and fills the `md` row. Four pages said
the dashboard inherits the starter's centered text.

Checked in a fresh `npm create vite` react-ts app with the Try it file and starter CSS kept:
packed tarballs -> tiles start-aligned, title 24px (starter `h2`) above Edit; npm 0.10.0 ->
everything centered, row a column short at 1124px; `.tl-root { text-align: start; }` fixes
alignment on 0.10.0.

Done: step sentences in TryIt, Variables, Actions, Vite; Vite troubleshooting: rewrote
`centered`, added `short-row` and `big-title`. site-plan.md note + Done entry.

Review rounds: round 1 started (built site checked at 1280 light and 360 dark, deep link loads).
