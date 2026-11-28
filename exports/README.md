# Exports: agents packaged as Claude skills

Each export packages one project agent as a standalone skill you can upload to a Claude account (**Customize → Skills → Add → Upload skill**) and use in any Claude chat.

| Skill | Agent | Zip | Contents |
|---|---|---|---|
| `marina-equities-analyst` | Marina, Equities Analyst (`equities-analyst`) | [marina-equities-analyst_rev01.zip](marina-equities-analyst_rev01.zip) (use this one) | `SKILL.md` (persona and instructions), 9 skills, knowledge folder (README + Palantir Q3 2026 10-Q, a public SEC filing), 7 research docs |

## How to use
1. On GitHub, open the newest `.zip` and click the download button.
2. In Claude (claude.ai): **Customize → Skills → "+" → Create skill → Upload a skill**, and choose the zip ([Claude help: using skills](https://support.claude.com/en/articles/12512180-using-skills-on-claude-ai)). Menu labels change over time; on Team or Enterprise plans, an owner may need to enable skills first.
3. In any chat: "Marina, from your 10-Q, what drives Palantir's growth?", or attach a new filing.

## Rebuild after changes
The package is a snapshot. After changing the agent, its skills or its knowledge folder:

```bash
python3 scripts/export_agent_skill.py equities-analyst marina-equities-analyst rev01
```

Use a new rev number each time; the script never includes `knowledge/<agent>/private/`. To export another agent: `python3 scripts/export_agent_skill.py <agent-name> <firstname-role> rev00`.

## Revision history
- **rev01 (2026-11-28):** description shortened to 118 characters, because Claude.ai rejects skill descriptions longer than 200 ([Claude docs](https://claude.com/docs/skills/how-to)). Content otherwise unchanged.
- **rev00:** first build; its 356-character description is too long for Claude.ai upload. Kept for history; do not upload.

## Before uploading
Everything in the zip goes into your Claude account. Check the knowledge folder for anything you don't want there.

**Tested 2026-11-28:** unzipped into an empty folder and used on its own. Marina answered from the 10-Q in character (Q3 revenue +95.9%, nine-month free-cash-flow margin about 56%) and listed her files. All paths inside the package resolve. Known limits: the 93-page PDF has no page index; the package has no live price data, so valuation calls need a current price supplied in chat; the copied knowledge README still mentions repository paths (`docs/`, `private/`) that don't exist in a Claude account.
