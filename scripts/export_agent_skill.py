#!/usr/bin/env python3
"""Package one project agent as a standalone Claude skill (.zip) for Customize > Skills.

Usage:  python3 scripts/export_agent_skill.py <agent-name> <skill-name> [rev]
Example: python3 scripts/export_agent_skill.py equities-analyst marina-equities-analyst rev00

Builds exports/<skill-name>/ (SKILL.md + skills/ + knowledge/ + research/) and
exports/<skill-name>_<rev>.zip. Never includes knowledge/<agent>/private/.
"""
import pathlib, re, shutil, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
agent, skill_name = sys.argv[1], sys.argv[2]
rev = sys.argv[3] if len(sys.argv) > 3 else "rev00"
assert re.fullmatch(r"[a-z0-9-]{1,64}", skill_name), "skill name: lowercase letters, digits, hyphens, max 64"

src = (ROOT / ".claude/agents" / f"{agent}.md").read_text()
_, fm, body = src.split("---", 2)
desc = re.search(r'^description: "?(.*?)"?$', fm, re.M).group(1)
skills = re.findall(r"^  - (\S+)$", fm, re.M)
first = re.search(r"Your name is \*\*(\w+)\*\*", body).group(1)
role = re.search(r"sign every answer `— \w+, ([^`]+)`", body).group(1)

out = ROOT / "exports" / skill_name
if out.exists():
    shutil.rmtree(out)
(out / "skills").mkdir(parents=True)
(out / "knowledge").mkdir()
(out / "research").mkdir()

# Skills: copy without frontmatter; collect the docs they cite
docs = set(re.findall(r"docs/([\w.-]+\.md)", body))
for s in skills:
    t = (ROOT / ".claude/skills" / s / "SKILL.md").read_text().split("---", 2)[2].lstrip()
    docs |= set(re.findall(r"docs/([\w.-]+\.md)", t))
    t = re.sub(r"`docs/([\w.-]+\.md)`", r"`research/\1`", t)
    (out / "skills" / f"{s}.md").write_text(t)

# Knowledge folder (public files only; private/ is never exported)
kdir = ROOT / "knowledge" / agent
for f in kdir.iterdir():
    if f.is_file():
        shutil.copy2(f, out / "knowledge" / f.name)

# Research docs the agent and its skills rely on
for d in sorted(docs):
    if (ROOT / "docs" / d).exists():
        shutil.copy2(ROOT / "docs" / d, out / "research" / d)

# Rewrite paths in the agent body for the packaged layout
b = body.replace(f"knowledge/{agent}/", "knowledge/")
b = re.sub(r"`docs/([\w.-]+\.md)`", r"`research/\1`", b)
b = b.replace(" (including `private/` if it exists)", "").replace("more specific than `docs/`", "more specific than `research/`")
b = re.sub(r"skill `([\w-]+)`", r"skill [`\1`](skills/\1.md)", b)
b = b.replace("(preloaded)", "(in `skills/`; read the relevant one before using it)")
b = b.replace("full list in `CLAUDE.md`", "full list in `research/13-governance-security-limits_rev00.md`")

# Claude.ai caps skill descriptions at 200 characters: use the one-line job only
job = desc.split(". ")[0].rstrip(".") + "."
short = f"{first}, {role} (Experts21). {job}"
if len(short) > 200:
    short = short[:197].rstrip() + "..."

skill_md = f"""---
name: {skill_name}
description: "{short}"
---

> **Packaged from** `.claude/agents/{agent}.md` of the Experts21 project (a public academic project). Snapshot: rebuild with `python3 scripts/export_agent_skill.py {agent} {skill_name}` after changing the agent or its knowledge folder.
>
> **In a Claude account:** the person you are talking to is the principal. The `data-protection` rule about the public repository applies to repository files, not to this chat. Never put the user's personal data or holdings into web searches. Files in `skills/`, `knowledge/` and `research/` are part of this skill; open them with the file tools when needed.
{b}"""
(out / "SKILL.md").write_text(skill_md)

zpath = ROOT / "exports" / f"{skill_name}_{rev}.zip"
with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(out.rglob("*")):
        if f.is_file():
            z.write(f, f.relative_to(out.parent))
print(f"{zpath.relative_to(ROOT)}: {len(skills)} skills, "
      f"{len(list((out/'knowledge').iterdir()))} knowledge files, {len(docs)} research docs")
