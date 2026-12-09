---
name: grill-me
description: Interview the user relentlessly about a plan or design until every branch of the decision tree is resolved. Use when the user says "grill me", asks to stress-test a plan, or before starting a large build where requirements are ambiguous.
---

# Grill me

Interview the user about every aspect of the plan until you reach a shared understanding.

## How to run it

1. **Explore first.** Before asking anything, read whatever the codebase, docs, or prior
   conversation already answer. Never ask a question you could answer yourself.
2. **Walk the decision tree.** List the open decisions, then order them so that decisions
   which constrain others come first (e.g. public API shape before implementation details).
3. **Ask in small batches.** One to four tightly related questions at a time, using the
   AskUserQuestion tool when available.
4. **Always recommend.** For every question, give your recommended answer first, marked
   "(Recommended)", with a one-line reason. Offer real alternatives with their trade-offs.
5. **Push back.** If an answer conflicts with an earlier one, is vague, or hides a cost
   (scope, maintenance, bundle size, accessibility, security), say so and ask again.
6. **Follow branches.** Each answer can open new questions. Keep going until no branch is
   unresolved, or the user says stop.
7. **Write it down.** When done, summarize every decision as a numbered list (decision +
   reason) and save it where the project keeps design notes (e.g. `docs/decisions.md`).

## Don'ts

- Don't ask about things with an obvious conventional default; state the default instead.
- Don't start implementation mid-grill unless the user asks.
- Don't bundle unrelated questions into one prompt.
