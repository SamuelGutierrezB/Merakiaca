---
name: ship-ticket
description: Use when the user asks to work on, implement, or ship an MRK-* ticket for Merakiaca or an AGD-* ticket for Agendadita, or says things like "empecemos con el ticket", "shipea esto", "saca el PDF de este cambio" — the end-to-end process from a documented MerakiVault ticket to a deployed, QA'd, client-reported change.
---

# Ship a Merakiaca ticket

## Overview

Merakiaca tickets live in `C:\projects\MERAKI\MerakiVault\wiki\tickets\MRK-*.md`, prioritized in `board.md`. This skill takes one ticket from "documented" to "deployed, verified, and the client knows what changed" — in that order, never skipping a step under time pressure.

## When NOT to use

Pure investigation/documentation (no code change) — just read/write the vault directly. One-line typo fixes don't need the full PDF step, but still need tests + QA before calling it done.

## Steps

1. **Read the ticket.** Open the `MRK-*.md` file in the vault — subtasks, "qué ya existe vs qué falta", explicit out-of-scope notes. Don't start from memory of the conversation; the ticket is the source of truth.
2. **Investigate the real code** before writing anything — confirm the ticket's claims still match current source (files move, prior sessions sometimes already fixed part of it).
2b. **UI/UX design phase — mandatory before building any new screen or visual redesign** (both projects; skip for pure logic or small visual fixes).
   1. Write a demanding, self-contained design prompt for a separate Claude session (Windows app, Opus, high effort, Artifacts, local repo access). It must list the exact paths of the current styles, layouts, key components, assets and data model, ask to keep the brand's identity and palette while raising it (micro-interactions, fluid animation, hover/focus states), cover mobile and empty/loading/error states, use fictional data and not modify the repo. Save it in `MerakiVault/raw/projects/<slug>/prompt-diseno.md` and open the folder with the file selected.
   2. The user runs it, reviews the Artifact and either asks for changes there or approves it.
   3. The user brings the approved code back. Extract tokens, classes and structure from it and implement them following repo conventions; do not paste the Artifact as is.
   Logic, data model, services, security rules and route guards do not wait for this phase. No final UI is built before the approval.
3. **Implement.** Follow existing patterns in the touched files (components, services, Cloud Functions). Small, focused diffs — don't refactor unrelated code.
4. **Typecheck + lint** on every touched file (`npx tsc -b`, `npx eslint <files>`). Fix anything your change introduced before moving on.
5. **Unit tests — write them, don't skip them.** Any pure logic (pricing, templates, filters, utils) gets a `*.test.ts`/`*.test.js` next to the file, `node:test` convention (see existing `*.test.ts` files for the pattern — relative imports only, path aliases don't resolve under the test runner). Run the full suite (`npm run test` at repo root, and `npm test` inside `functions/` if Cloud Functions changed) — all green, not just the new ones.
6. **QA — local first, both viewports.** Use the `browser-automation` skill: exercise the changed flow with a real desktop viewport AND a mobile viewport (390×844), screenshot and actually look at the screenshots. This is "planned" QA, not an afterthought — before implementing, know what you'll check (the ticket's subtasks are the checklist); after implementing, check every one of them, not just the happy path.
7. **Commit locally, and keep committing as you go — don't batch everything into one commit at the end.** Once a logically-complete slice of the change is done (e.g. one subtask, one file group) and typechecks/lints clean, commit it before moving to the next slice, so history stays readable and work isn't lost if something goes wrong later in the same ticket. Only in repos authorized for direct commit (see the user's global rules). Never wait for or ask about push — that's the user's call, always, on their own schedule.
8. **Hand the running app to the user for their own check — always, before deploying.** Start the local dev server (`npm run dev`), then use the `claude-in-chrome` tools (the user's real, visible browser — not the headless `browser-automation` skill) to open and navigate to the exact page/scroll position of the change, so the user sees it the moment they look at their screen. Don't just say "it's up at localhost:5173" and leave it to them to click around. Leave both the server and the tab open. This is a standing part of the process, not something to ask permission for each time — do it automatically after every ticket's own QA passes.
9. **Wait for the user's explicit approval of what they saw**, then deploy immediately — no second "¿despliego?" question. Their approval of the localhost check *is* the deploy authorization for this ticket. (A prior approval never carries over to the *next* ticket — repeat steps 8-9 every time.)
10. **Stop the dev server**, deploy, then **repeat the QA from step 6 against the real production URL** — local passing is not enough, this is a live store with real clientas.
11. **Document in the vault**: update the ticket (status, `verified_in_prod`, what was done, how it was verified), `board.md`, and append an entry to `wiki/log.md`. Commit the vault (the vault's own rules allow push after commit, but the user's global no-push-ever rule overrides that — commit only, tell the user to push).
12. **Generate the client-facing PDF** (see below) and tell the user the exact path.
13. **Report back**: one or two sentences — what shipped, what's still open, and the next item in `board.md` by priority.

## The client-facing PDF (step 12)

Always the last step, never skipped for a shipped ticket. Build it the same way as prior session summaries in this project:

1. Write an HTML file (Spanish, simple inline CSS, one section per ticket shipped in this round) to the scratchpad directory. Structure per ticket:
   - What the client asked for (1-2 lines, plain language, not jargon).
   - What changed (bullets, plain language — "se agregó...", "ahora se ve...", not file names or code).
   - Current status (done/deployed/verified, or what's still pending and why).
2. Print it to PDF with Playwright via the `browser-automation` skill's `--script` mode (`page.goto` the local HTML file, `page.pdf({ path, format: "A4", printBackground: true })`).
3. Save directly to `C:\Users\<user>\Downloads\Merakiaca - <short description> - <date>.pdf` — never leave the final PDF in the scratchpad, only the HTML source can live there.

## Quick reference — gates that always require a fresh explicit yes

| Action | Rule |
|---|---|
| `git push` (any repo, including the vault) | Never — the user always pushes themself |
| `firebase deploy` / `npm run deploy` | Needs the user's explicit approval of the localhost check for *this* ticket (step 8-9) — a past approval never carries over to the next ticket |
| Completing a real checkout / payment flow in production | Needs explicit authorization — even "just to verify a price," use unit tests to prove the number instead when possible |
| Secrets (API keys, tokens) | Never read them yourself (clipboard, env dump); have the user paste them straight into the CLI prompt or a `--data-file` the user writes |

## Common mistakes

- Deploying before tests are green — a green `tsc`/`eslint` is not the same as a passing test suite.
- QA'ing only desktop, or only local — both viewports, both environments.
- Skipping the PDF because "the chat summary already explains it" — the PDF is for the client, who doesn't read this chat.
- Treating a prior deploy confirmation as blanket approval for the next change.
