# Experts21
Build a team of synthetic employees with Claude Code - FAU ISM6427C

## Current state (2026-12-05)

An **AI family office**: 32 synthetic employees (Claude Code subagents) with their own models, names, personalities, skills and knowledge folders, plus 29 shared skills and the `/ask-the-team` team-run skill. The principal is a fictional example investor. This is research and education, not investment, legal or tax advice.

**What the team does**

- **Ask one expert** (for example the Brazil tax specialist or the equities analyst), or **ask the whole team**: Clara (orchestrator) briefs the specialists, they compare findings and revise once (the reconcile round), checkers review their work (forensic check, Risk Officer sign-off, Red Team dissent), and the CIO writes one combined memo.
- **Improve the team from feedback** (recursive self-improvement, new): Iris (`self-improvement-analyst`) reads what the team produced and your feedback on it, and proposes specific, testable changes to the agents' skills, specialties and personalities. She only proposes: nothing changes until the owner approves, and then Theo (`agent-builder`) applies the change and records it in a new roster revision.

**Web app**

- **Address:** https://myaifamilyoffice.netlify.app (password-protected; the "About this project" link works without it). The app is rebuilt from the `main` branch.
- **Office view (new look):** a light, glass-style floor with 3D monitors, one per agent. When Clara calls experts into a run, their monitors move from their desks to the operations room and light up while they work.
- **Feedback box (new):** under each finished team run, on the Report tab. It sends the run and your feedback to Iris and shows her proposal. The owner can then **Approve** it (the app opens a GitHub pull request with the edits to the agent and skill files; the team changes when it is merged) or **Reject** it (recorded so Iris does not propose it again). Setup is in [web/README.md](web/README.md).

**Where things are**

- **How the team works and how to use it:** [CLAUDE.md](CLAUDE.md)
- **Agents:** [.claude/agents/](.claude/agents/) · **Skills:** [.claude/skills/](.claude/skills/) · **Knowledge folders:** [knowledge/](knowledge/)
- **Research base:** [docs/](docs/README.md) · **Roster:** [docs/expert-roster_rev03.md](docs/expert-roster_rev03.md) · **Models and personalities:** [docs/agent-brains_rev01.md](docs/agent-brains_rev01.md)
- **Web app source and deploy steps:** [web/README.md](web/README.md)
- **Version 1 release notes** (architecture, the build team's security review and test results; written before the new look and Iris): [docs/release-v1_rev03.md](docs/release-v1_rev03.md)
