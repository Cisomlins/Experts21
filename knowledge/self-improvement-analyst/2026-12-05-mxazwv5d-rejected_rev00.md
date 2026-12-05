# Improvement proposal: REJECTED by the owner (2026-12-05)

> Recorded by the web app. Fictional example investor; public repository.

- **Decision:** rejected; nothing was changed. Do not propose this again unless new evidence appears.
- **Question of the run reviewed:** What is going on with credit for neoclouds? how could it affect my SPCX and PLTR positions in 2027?
- **Feedback:** this is just a test

## The proposal

**Improvement proposal** (pending: nothing changes until the principal approves)
**Run reviewed:** "What is going on with credit for neoclouds? How could it affect my SPCX and PLTR positions in 2027?", 2026-12-05   **Feedback:** "this is just a test"

**Proposed changes: none.** My method requires two quotes for each finding: one from the feedback and one from the run (improvement-proposal, step 1). "This is just a test" does not point to any passage, so it cannot support a finding. I will not invent dissatisfaction you did not express. Tuning agents without evidence is how drift and sycophancy creep in (docs/13 §2).

| # | Problem (quote) | Type | Root cause | Layer | Target file |
|---|---|---|---|---|---|
| — | No problem identified in the feedback | — | — | — | — |

**Not changing: watch items from this run (one data point each)**
These are things I noticed myself. You did not raise them, so they stay on watch only:
1. **Paulo opened no primary source.** His brief said "Use primary sources: SEC EDGAR filings…", yet his answer says "I opened no SEC filings… Pages the tool opened: none." He flagged this honestly. If it recurs, the fix probably belongs in `source-verification` (one fix for every agent), not in Paulo's file.
2. **The SPCX price-to-sales figure went unreconciled.** Marina wrote "P/S about 56". Frank's check gave about 31, and the final memo shipped it as "roughly 31–56". The reconcile round did not catch this; the Red Team did. Watch whether figures we derive ourselves keep slipping through the reconcile round.
3. **The final memo carries placeholder probabilities.** It lists "Placeholder 0.50/0.25/0.25, unsourced" in the proposed journal entry. This is correctly labelled and the dissent is kept, but unscoreable probabilities weaken the Brier tracking (docs/13 §6.3). Watch.

**Result of earlier proposals** (knowledge/self-improvement-analyst/2026-12-05-orchestrator-reconcile-round_rev00.md)
- **Change 1, the reconcile round: worked on this run.**
  - **Handoffs were answered.** Marina answered Paulo's HANDOFF line point by point.
  - **No duplicated work.** Paulo used Marina's 10-Q data instead of re-requesting it ("I accept this and defer to her on equity impact").
  - **A double count was caught.** Both experts noticed the spread data was "one source, not two."
  - **The maturity conflict was surfaced before synthesis.** CoreWeave's 2027 maturities appeared as $6.2B versus $11bn, and the conflict was raised in the reconcile round rather than later.
  - **No sign of herding.** Each expert held their position where there was no new evidence. Paulo: "I gave no probability, and I keep it that way." Marina would not move her 0.25 "without a base rate." Dissent reached the final memo.
- **Change 2, Red Team on forecasts: worked.** Clara included Frank "to pre-mortem any 2027 probabilities." His pre-mortem appears, and the memo states the probabilities stayed as placeholders and explains why.
- **Caveat:** this is one run, the same question family as the original test, and it was not a blind rerun. Verdict: keep both changes and re-check on a different question type.

**To apply:** nothing to apply. If you want a real review, tell me in your own words what you would have wanted different. For example:
- Was the memo too long?
- Should Paulo have been made to open the filings?
- Were the probabilities useful or noise?

I will then turn that into at most 3 tested changes for Theo (`agent-builder`) to apply after your approval.

**Sources**
[1] Improvement-proposal skill (S29), steps 1–7.
[2] knowledge/self-improvement-analyst/2026-12-05-orchestrator-reconcile-round_rev00.md, approved 2026-12-05.
[3] docs/13-governance-security-limits_rev00.md §1.1, §2, §6.3.
[4] docs/expert-roster_rev03.md, rev03 note.
[5] The run under review, 2026-12-05 (provided as data).

— Iris, Improvement Analyst
