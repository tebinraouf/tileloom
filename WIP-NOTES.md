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

Round 1 (completed both pages, Vite steps 1-3 and Try it, all snippets built; XSS escaped; no
secrets). Fixed: title is level with Edit, not above it (heading reworded); short row comes from
the dashboard's width, not `#root`, and still happens after step 1 (reworded with window widths,
heading says "right edge" since step 2 has no Edit); Try it notes the gap; "centered" heading
narrowed to tile titles and numbers; dropped the `dir="rtl"` claim. ROADMAP: RTL KPI change line
garbled and chart axis overlap. Left: deep links answer 404 (shell item in site-plan.md);
ECharts message is console.log not warn (minor, not ours).

Round 2 (completed all pages; snippets, copy buttons, links, XSS, secrets all fine). Fixed:
short-row entry now covers the starter CSS (every window above ~1130px) and the example;
"24px" -> "enlarge" (starter's h2 is 20px at 1024px and below); "center the text in every tile"
-> "titles and numbers" (KPI change line stays left); Try it and Variables say to skip the
index.css step in an app with its own styles. Left: ECharts message is console.log (not ours).

Round 3 (completed all four pages; snippets, links, XSS, secrets fine). Fixed: short row with
the starter CSS starts at ~1000px windows (1030 in the example), not 1130; Variables and Actions
mention the short row like Try it; "titles and numbers" -> "most of the text" (labels, table
cells and the dashboard title are centered too). Left for later (pre-existing, not about this
change): create-vite prompt wording differs between pages; Vite page gives no Node version in
step 1; Vite example and Try it both use `my-dashboard`; ECharts message is console.log.
Todo: squash to main.

After round 3: main gained 615728b (page element rules like `h2 {}` no longer reach tileloom's
elements, 0.11.0). Merged origin/main; checked in the scratch app with new tarballs (title stays
20.25px under the starter CSS; `:root .tl-root h2 { font-size: 1.25rem }` gives 22.5px). Step
sentences now say 0.10.0 also enlarges the title; big-title entry split into 0.10.0 and 0.11.0
with the `:root .tl-root` rule. Site-plan follow-up item for the create-vite wording. Todo: squash.

**DONE.** Squashed onto main as 6d2d0e0 on 2026-12-14. The branch could not be deleted from the
scheduled run (the delete was refused). Nothing here is left to do: delete this branch, and do
not continue it.
