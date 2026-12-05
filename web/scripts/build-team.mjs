// Build step: read the team from this repo and write two generated files.
//   netlify/lib/team-data.mjs  - server-only: every agent's full system prompt (instructions,
//                                skills, knowledge-folder text, research docs). Never sent to the browser.
//   src/team-public.json       - browser: names, roles, models, personalities, groups, knowledge file names.
// Runs on every Netlify build, so a push to main (new knowledge document, edited agent) updates the app.

import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { extractText, getDocumentProxy } from "unpdf";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = join(WEB, "..");
// characters of knowledge-folder text per agent: higher for Sonnet/Haiku (cheaper), lower for Opus
const KNOWLEDGE_CAP = { opus: 100_000, sonnet: 250_000, haiku: 250_000 };
const DOCS_CAP = 80_000;       // characters of research docs per agent

const GROUPS = [
  ["Coordination", ["orchestrator", "agent-builder", "self-improvement-analyst"]],
  ["Investment", ["chief-investment-officer", "equities-analyst", "fixed-income-analyst", "real-estate-analyst",
    "private-markets-analyst", "commodities-energy-analyst", "digital-assets-analyst", "fx-strategist", "quant-portfolio-analyst"]],
  ["Research, risk & challenge", ["macro-economist", "geopolitical-analyst", "risk-officer", "red-team"]],
  ["Advisory", ["tax-regulatory-brazil", "tax-regulatory-us", "legal-estate-planner", "governance-analyst",
    "forensic-analyst", "operating-businesses-analyst"]],
  ["Operations", ["reporting-accountant", "data-librarian"]],
  ["Build team", ["agent-architect", "prompt-eval-engineer", "data-integration-engineer", "security-privacy-engineer",
    "br-securities-counsel-prep", "br-tax-advisor-prep", "us-tax-advisor-prep", "investment-reviewer-prep"]],
];

const APP_NOTE = `## Running inside the Experts21 web app
- You have no code execution and no file access here. Web search is available only when a note at the end of this prompt says web access is ON. Everything you would normally read is included below: your knowledge folder, your skills and your research docs. Cite them by path, for example (knowledge/<agent>/<file>) or (docs/<file>).
- Where a skill says "compute with a tool", do the arithmetic carefully by hand, show the formula, and say it was not tool-checked. You have no calculator or code tool here: never write that a figure was "tool-checked", "re-checked with a tool" or "computed with code"; write "hand-calculated, not tool-checked".
- Mention your knowledge folder only when a document in it was used or its absence matters to the answer; never add a line just to say it is empty (in the app this replaces the instruction above to note "Knowledge folder: no documents yet").
- Research and market snapshots are dated 27-28 November 2026; say so when timing matters, and say what should be refreshed.
- The principal is a fictional example investor (public academic project). Research and education, not investment, legal or tax advice.
- You are in the web app, not in Claude Code: never tell the user to run terminal commands (claude --agent ..., /ask-the-team, @agent-...). Suggest ticking "Use the web" only if no "Web access is ON" or "Source check" note appears at the end of this prompt; when web access was already on, do not tell the user to ask again to retry the same checks; say what is blocked and who should resolve it.
- Keep answers to memo length (about 400-700 words) unless asked for more, and always sign with your name and role.`;

function frontmatter(text) {
  const [, fm, body] = text.split(/^---$/m);
  const get = (k) => (fm.match(new RegExp(`^${k}: "?(.*?)"?$`, "m")) || [])[1];
  return {
    name: get("name"), description: get("description"), model: get("model") || "sonnet",
    skills: [...fm.matchAll(/^ {2}- (\S+)$/gm)].map((m) => m[1]), body: body.trim(),
  };
}

function cap(parts, limit, label) {
  let out = "", used = 0;
  for (const { path, text } of parts) {
    const room = limit - used;
    if (room <= 0) { out += `\n\n### ${path}\n[Not included: the ${label} limit of ${limit.toLocaleString()} characters was reached.]`; continue; }
    const t = text.length > room ? text.slice(0, room) + `\n[... truncated: ${label} limit of ${limit.toLocaleString()} characters reached]` : text;
    out += `\n\n### ${path}\n${t}`; used += Math.min(text.length, room);
  }
  return out;
}

async function readKnowledge(agent) {
  const dir = join(ROOT, "knowledge", agent);
  if (!existsSync(dir)) return { files: [], parts: [] };
  const files = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isFile()).map((d) => d.name).sort();
  const parts = [];
  for (const f of files) {
    const p = join(dir, f);
    let text;
    if (f.toLowerCase().endsWith(".pdf")) {
      const pdf = await getDocumentProxy(new Uint8Array(readFileSync(p)));
      const { text: pages } = await extractText(pdf, { mergePages: true });
      text = `[Text extracted from PDF at build time]\n${pages.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n")}`;
    } else if (/\.(md|txt|csv|json)$/i.test(f)) {
      text = readFileSync(p, "utf8");
    } else {
      text = `[Binary file ${f}: not readable in the web app]`;
    }
    // README first: it describes the folder
    parts.push({ path: `knowledge/${agent}/${f}`, text, readme: f === "README.md" });
  }
  parts.sort((a, b) => Number(b.readme) - Number(a.readme));
  return { files, parts };
}

const agentsDir = join(ROOT, ".claude", "agents");
const names = readdirSync(agentsDir).filter((f) => f.endsWith(".md")).map((f) => f.replace(/\.md$/, ""));
const grouped = new Set(GROUPS.flatMap(([, a]) => a));
const extra = names.filter((n) => !grouped.has(n));
if (extra.length) GROUPS.push(["Other", extra]); // agents added later by agent-builder still appear

const server = {}; const pub = { groups: [], agents: {} };
for (const [group, list] of GROUPS) {
  const present = list.filter((n) => names.includes(n));
  pub.groups.push({ name: group, agents: present });
  for (const name of present) {
    const a = frontmatter(readFileSync(join(agentsDir, `${name}.md`), "utf8"));
    const first = (a.body.match(/Your name is \*\*(\w+)\*\*/) || [])[1] || name;
    const role = (a.body.match(/sign every answer `— \w+, ([^`]+)`/) || [])[1] || name;
    const voice = (a.body.match(/- \*\*Voice:\*\* (.*)/) || [])[1] || "";
    const style = (a.body.match(/- \*\*Working style:\*\* (.*)/) || [])[1] || "";
    const skills = a.skills.map((s) => {
      const f = join(ROOT, ".claude", "skills", s, "SKILL.md");
      return existsSync(f) ? `### Skill: ${s}\n${readFileSync(f, "utf8").split(/^---$/m).slice(2).join("---").trim()}` : "";
    }).join("\n\n");
    const k = await readKnowledge(name);
    const docPaths = [...new Set([...a.body.matchAll(/`docs\/([\w.-]+\.md)`/g)].map((m) => m[1]))]
      .filter((d) => existsSync(join(ROOT, "docs", d)));
    const docs = docPaths.map((d) => ({ path: `docs/${d}`, text: readFileSync(join(ROOT, "docs", d), "utf8") }));

    server[name] = {
      model: a.model,
      system: [
        a.body, APP_NOTE,
        `## Your skills\n${skills}`,
        `## Your knowledge folder (knowledge/${name}/)${cap(k.parts, KNOWLEDGE_CAP[a.model] ?? 100_000, "knowledge")}`,
        `## Your research docs${docs.length ? cap(docs, DOCS_CAP, "research docs") : "\n(none listed)"}`,
      ].join("\n\n"),
    };
    pub.agents[name] = {
      name, first, role, model: a.model, description: a.description, voice, style, group,
      knowledge: k.files.filter((f) => f !== "README.md"),
    };
  }
}

mkdirSync(join(WEB, "netlify", "lib"), { recursive: true });
writeFileSync(join(WEB, "netlify", "lib", "team-data.mjs"),
  `// GENERATED by scripts/build-team.mjs - do not edit.\nexport default ${JSON.stringify(server)};\n`);
writeFileSync(join(WEB, "src", "team-public.json"), JSON.stringify(pub, null, 1));
const sizes = Object.entries(server).map(([n, v]) => [n, v.system.length]).sort((x, y) => y[1] - x[1]);
console.log(`team: ${Object.keys(server).length} agents in ${pub.groups.length} groups; ` +
  `largest prompt ${sizes[0][0]} ${sizes[0][1].toLocaleString()} chars, smallest ${sizes.at(-1)[0]} ${sizes.at(-1)[1].toLocaleString()} chars`);
