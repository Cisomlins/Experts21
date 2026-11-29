# Ask Marina from code (Claude Agent SDK)

`ask-marina.mjs` lets any program ask one Experts21 expert a question: **Marina, Equities Analyst** (`equities-analyst`). It uses the [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview) to load her from `.claude/agents/` (`settingSources: ["project"]`) and run her as the main agent (option `agent`). She therefore reads her `knowledge/equities-analyst/` folder, her 9 skills, `docs/` and `CLAUDE.md` exactly as she does in Claude Code.

## Requirements
- Node.js 18 or later (tested with Node 22).
- An Anthropic API key from [platform.claude.com](https://platform.claude.com) → API keys. Each real question is billed to that key. Marina runs on Sonnet. **Estimate:** a question that makes her read the 93-page 10-Q may cost roughly US$0.50–2; short questions cost less. The script prints the exact cost after each answer.

## Commands

**Mac / Linux**
```bash
cd sdk
```
```bash
npm install
```
```bash
export ANTHROPIC_API_KEY="your-key"
```
```bash
npm run check
```
```bash
node ask-marina.mjs "From your Q3 2026 10-Q, what drives Palantir's growth and what is the biggest risk?"
```

**Windows PowerShell**
```powershell
cd sdk
npm install
$env:ANTHROPIC_API_KEY = "your-key"
npm run check
node ask-marina.mjs "From your Q3 2026 10-Q, what drives Palantir's growth and what is the biggest risk?"
```

- `npm run check` proves Marina loads (her file, model, skills, knowledge files, and that the SDK registers her). It makes **no model call** and costs nothing; it does not need the API key.
- The answer prints to the screen. The cost, number of turns and time print separately, so `node ask-marina.mjs "..." > answer.md` saves only the answer (`answer.md` is git-ignored).

## What Marina can and cannot do here
- **Allowed:** read files (Read, Grep, Glob) and search the web (WebSearch, WebFetch). Everything else is denied (`permissionMode: "dontAsk"`), so she cannot edit files or run commands.
- **Calculations:** her `tool-based-numbers` skill says to compute with code. To let her run Python, add `"Bash(python3 *)"` to `ALLOWED_TOOLS` in `ask-marina.mjs`. Without it, she does arithmetic by hand and should say so.
- **Never put your API key in a file.** This repository is public. Use the environment variable only.

## Ask a different expert
Change `const AGENT = "equities-analyst"` at the top of `ask-marina.mjs` to any agent name in `.claude/agents/` (for example `fixed-income-analyst` or `risk-officer`). Then run `npm run check`.

## Test status (2026-11-29)
- `npm run check`: **passed.** It found the agent file, model `sonnet`, 9 skills with none missing, 2 knowledge files (README and the Palantir 10-Q), and the SDK registered `equities-analyst` among 38 agents (31 project agents plus built-ins).
- **A real question was not run**, because no API key is available in the build environment. Run the last command above on your computer to complete the test.
