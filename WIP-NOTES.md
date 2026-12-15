# WIP: Vite guide matches the example's server notice (vite-server-notice)

Started 2026-12-15 06:35 UTC. Fix for docs that no longer match the code: 570c7fc and 3b833b9
changed examples/vite (non-JSON 2xx is an error; "Is the example's server running?" notice with
a Try again button that keeps focus). The Vite guide's troubleshooting #preview still quoted
"This dashboard couldn't be loaded".

Done: #preview rewritten (dev / vite preview / static host), App.tsx and api.ts descriptions,
site-plan Done entry. Scratch: degit examples/vite from main, npm install, build; vite preview
shows the notice, Try again keeps focus; npm start serves /api/session.

Review rounds: 0 so far.

Todo: reviewer round 1, pnpm verify, site build + deep link check, squash to main.
