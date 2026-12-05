# Improvement proposal: APPROVED by the principal (2026-12-05)

> Summary transcribed from the web app's proposal (the full text was not saved). Fictional example investor; public repository.

- **Run reviewed:** a research question on AI credit risk (a neocloud lender versus SpaceX financing, 2027 crash risk), 2026-12-05.
- **Feedback:** "the team did not debate their findings before sending their reports to the chief of staff... if they talked to each other about their findings, they could be more effective."
- **Decision:** both changes approved and applied on 2026-12-05. Recorded in `docs/expert-roster_rev03.md`.

## What the run showed
- **Disclaimer and handoffs:** one specialist wrote that the CIO and Risk/Red Team review was still pending and left three HANDOFF lines; nobody acted on them.
- **Missed finding:** the macro economist said a company had no CDS quote while the fixed-income analyst had already found one.
- **Duplicated work:** a handoff asked for filings two colleagues had already read.
- **Late correction:** a customer-concentration claim was only corrected by the forensic check, after the specialists had finished.

## Change 1 (expected effect: high): reconcile round
- **Type / layer:** Method / orchestrator "How you work".
- **After:** "After the parallel answers, run one reconcile round before synthesis. List every HANDOFF line and every contradiction or overlap between experts. Send each affected expert a short brief quoting the others' relevant findings, and ask for a revision of at most 150 words: confirm, correct or explain the disagreement. Keep the first drafts. Report unresolved disagreements as dissent. Do not average them away. One round only."
- **Risk:** more tokens and time; same-model experts may herd toward one view (docs/03). Keeping first drafts and showing dissent limits both.
- **Test:** rerun the question. Pass if no revision repeats a request another expert already answered, the missed CDS finding is picked up, and the concentration claim is corrected by the specialists before the forensic check. Scorecard (file 13 §6.3): errors found before synthesis, rework.
- **Applied in:** `.claude/agents/orchestrator.md`, `.claude/skills/ask-the-team/SKILL.md`, `web/src/App.jsx` (in the web app every specialist gets the round when two or more answered).

## Change 2 (expected effect: medium): Red Team on forecasts
- **Type / layer:** Coverage / orchestrator routing.
- **After:** "If the answer will contain probability forecasts or a proposed decision-journal entry, include red-team for a short pre-mortem of those forecasts, even when the question is research only."
- **Risk:** Opus cost on more runs; limited to runs that produce forecasts.
- **Test:** ask "Could AI credit stress cause a 2027 crash?" Pass if the Red Team's pre-mortem appears and the memo says whether the probabilities moved, and why.
- **Applied in:** `.claude/agents/orchestrator.md`, `.claude/skills/ask-the-team/SKILL.md`, `web/netlify/functions/chat.mjs` (planning prompt).

## Not changed
- The specialist's "review still pending" line: correct behaviour.
- The macro economist's base rates marked "my recall, not searched": one data point; watch.
- A forensic answer cut at the length limit: format, not raised in the feedback; watch.

## To check on the next review
Did the reconcile round work on a real run, and did it cause herding (all experts converging without new evidence)? If it did not help, propose reverting it.
