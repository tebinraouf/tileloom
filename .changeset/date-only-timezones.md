---
'@tileloom/widgets': patch
---

Fix dates shifting by a day west of UTC. A date-only value such as `2026-01-01` showed as "Dec 31, 2025, 7:00 PM" in the table, list and chart labels for viewers in the Americas. Dates at midnight UTC now show as that calendar day everywhere; values with a time still show in the viewer's time zone.
