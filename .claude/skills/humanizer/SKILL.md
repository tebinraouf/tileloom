---
name: humanizer
description: Edit prose so it reads like a careful human wrote it, by removing the patterns that mark text as AI-generated. Use on READMEs, docs, changelogs, commit messages, PR descriptions, code comments and UI copy, before committing them, or when the user says "humanize" or complains about AI slop.
---

# Humanizer

Rewrite text so a reader can't tell a model wrote it. The goal is plain, specific, accurate
prose, not a "casual" voice.

## Process

1. Read the text once for meaning. Note what it actually claims.
2. Scan for the patterns below and fix each one.
3. Cut anything that survives the question "would the reader miss this if it were gone?"
4. Check every factual claim against the code. Delete claims you can't verify.
5. Read it again out loud (mentally). If a sentence sounds like a brochure, rewrite it.

## Patterns to remove

**Inflated significance.** "plays a crucial role", "a testament to", "pivotal", "game-changer",
"robust", "seamless", "powerful", "cutting-edge", "best-in-class". Say what the thing does.

**Filler and throat-clearing.** "It's worth noting that", "In order to", "When it comes to",
"Let's dive in", "In today's fast-paced world", "At its core". Delete them.

**Formulaic structures.**

- "It's not just X, it's Y" / "not only X but also Y".
- Groups of three adjectives or clauses added for rhythm ("fast, flexible, and reliable").
- A summary sentence at the end of every paragraph or section ("In short, ...", "Overall, ...").
- Rhetorical questions answered immediately ("Why does this matter? Because ...").

**Vague attribution.** "Experts say", "many developers find", "is widely regarded". Name the
source or drop the claim.

**Overused vocabulary.** delve, leverage, utilize, harness, elevate, empower, streamline, unlock,
foster, navigate (non-literally), landscape, realm, tapestry, journey, ecosystem (for small things),
comprehensive, meticulous, intricate, vibrant, nuanced. Prefer the plain word: use, help, let, area.

**Formatting tics.**

- Bold on random phrases, or a bold lead-in on every bullet.
- Emoji in headings or bullets.
- Headings in Title Case. Use sentence case.
- Em dashes used as all-purpose punctuation. Use a period, comma, colon or parentheses.
- Bullet lists for content that reads better as two sentences.
- Curly quotes in code-adjacent text.

**Hedging and sycophancy.** "might potentially", "could possibly", "Great question!",
"I hope this helps", "Feel free to". State it or don't.

**Promises the code doesn't keep.** "blazing fast", "zero-config", "production-ready",
"fully accessible". Only say these with a measurement or test behind them.

## Specific to this repo

- Code comments explain _why_, not _what_. Delete comments that restate the next line.
- No changelog entries like "Improved performance". Say what changed and by how much.
- Commit subjects: imperative, under 72 characters, no trailing period, no emoji.
- README examples must run as written. Copy them from a tested file when possible.
