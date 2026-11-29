#!/usr/bin/env node
// Ask one Experts21 agent a question from the command line with the Claude Agent SDK.
//
//   node ask-marina.mjs "What drives Palantir's growth in the Q3 2026 10-Q?"
//   node ask-marina.mjs --check      (proves the agent loads; makes no model call, costs nothing)
//
// The agent is loaded from the project's .claude/agents/ folder (settingSources: ["project"])
// and runs as the MAIN agent (option `agent`), so it reads its own knowledge folder,
// its skills, docs/ and CLAUDE.md exactly as in Claude Code.
// To ask a different expert, change AGENT below (e.g. "fixed-income-analyst").

import { query } from "@anthropic-ai/claude-agent-sdk";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AGENT = "equities-analyst"; // Marina
const PROJECT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// Read-only by default: Marina can read files and search the web, but cannot run code or edit files.
// To let her run Python for calculations (skill `tool-based-numbers`), add "Bash(python3 *)" here.
const ALLOWED_TOOLS = ["Read", "Grep", "Glob", "WebSearch", "WebFetch"];

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const question = args.filter((a) => a !== "--check").join(" ").trim();

// --- Local checks (no model call) -------------------------------------------
const agentFile = join(PROJECT_ROOT, ".claude", "agents", `${AGENT}.md`);
if (!existsSync(agentFile)) {
  console.error(`Agent file not found: ${agentFile}`);
  process.exit(1);
}
const frontmatter = readFileSync(agentFile, "utf8").split("---")[1];
const skills = [...frontmatter.matchAll(/^ {2}- (\S+)$/gm)].map((m) => m[1]);
const missingSkills = skills.filter((s) => !existsSync(join(PROJECT_ROOT, ".claude", "skills", s, "SKILL.md")));
const knowledgeDir = join(PROJECT_ROOT, "knowledge", AGENT);
const knowledgeFiles = existsSync(knowledgeDir) ? readdirSync(knowledgeDir) : [];

if (checkOnly) {
  console.log(`Agent file:      .claude/agents/${AGENT}.md`);
  console.log(`Model:           ${(frontmatter.match(/^model: (\S+)/m) || [])[1] ?? "inherit"}`);
  console.log(`Skills (${skills.length}):      ${skills.join(", ")}`);
  console.log(`Missing skills:  ${missingSkills.length ? missingSkills.join(", ") : "none"}`);
  console.log(`Knowledge files: ${knowledgeFiles.join(", ") || "(none)"}`);

  // Start the SDK without sending a prompt and ask which agents it registered.
  // An input stream that never yields means no message reaches the model.
  let release;
  const idle = new Promise((r) => (release = r));
  async function* noPrompt() { await idle; }
  const q = query({
    prompt: noPrompt(),
    options: { cwd: PROJECT_ROOT, settingSources: ["project"], agent: AGENT, allowedTools: ALLOWED_TOOLS },
  });
  try {
    const agents = await q.supportedAgents();
    const found = agents.find((a) => a.name === AGENT);
    console.log(`SDK registered ${agents.length} agents; ${AGENT}: ${found ? "FOUND" : "NOT FOUND"}`);
    if (found?.description) console.log(`Description:     ${found.description}`);
    process.exitCode = found && !missingSkills.length ? 0 : 1;
  } finally {
    release();
    q.close?.();
  }
  process.exit(process.exitCode);
}

if (!question) {
  console.error('Usage: node ask-marina.mjs "your question"   (or --check)');
  process.exit(1);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error("Set ANTHROPIC_API_KEY first (see README.md). Each question is billed to that key.");
  process.exit(1);
}

// --- Ask the question ---------------------------------------------------------
for await (const message of query({
  prompt: question,
  options: {
    cwd: PROJECT_ROOT,            // run from the project root so .claude/, docs/ and knowledge/ resolve
    settingSources: ["project"],  // load .claude/agents, .claude/skills and CLAUDE.md from the project
    agent: AGENT,                 // run Marina as the main agent
    allowedTools: ALLOWED_TOOLS,  // auto-approved tools
    permissionMode: "dontAsk",    // anything not allowed is denied instead of prompting
    maxTurns: 40,
  },
})) {
  if (message.type === "result") {
    if (message.subtype === "success") {
      console.log(message.result);
    } else {
      console.error(`Run ended without an answer: ${message.subtype}`);
      process.exitCode = 1;
    }
    console.error(
      `\n[cost US$${message.total_cost_usd?.toFixed(4)} | turns ${message.num_turns} | ${(message.duration_ms / 1000).toFixed(1)}s]`,
    );
  }
}
