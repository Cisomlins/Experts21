# Experts21 web app

A web page where you can talk to any of the 32 experts, or ask the whole team. The page is a React app built with Vite. The only code that talks to Claude is a Netlify Function, `netlify/functions/chat.mjs`, so your API key stays on Netlify's servers and never reaches the browser.

> Research and education, not investment, legal or tax advice. The "principal" is a fictional example investor (public academic project).

## What it does
- **Sidebar:** every agent, grouped as in `CLAUDE.md`, with first name, model badge (opus/sonnet/haiku), role and voice.
- **One expert:** pick a name and chat. The header shows the expert's voice, working style and knowledge-folder files.
- **Ask the whole team:** the same three waves as `/ask-the-team`, run from your browser one short call at a time:
  1. **Clara** (orchestrator) writes a plan, picks 2–5 specialists and writes each one's brief. With the web box ticked, a short **fact check** runs first (up to 2 web searches): for each company or asset named, is it listed or private, merged or delisted? Clara routes from those facts, not from the model's memory, which can predate recent IPOs (SpaceX listed in June 2026). The facts, with their sources, appear under her plan and go to every expert. For US-listed companies, the app also adds direct links to the latest SEC 10-Q and 10-K, and to the earnings press release (exhibit 99.1 of the latest earnings 8-K, found by its EDGAR type label). It finds the company's SEC number (CIK) in the SEC's own data, never from the model. Experts open these links before secondary sites. If SEC refuses the app's requests, set `SEC_USER_AGENT` in Netlify to a name and contact email; SEC asks automated clients for one. Without the web, she brings in both the equities and private-markets analysts whenever a company's status might have changed.
  2. The specialists answer **in parallel**. You see each brief and watch each answer stream in.
  3. **Checkers run after the specialists, on their answers:** **Victor** (forensic analyst) when Clara asks for a fact-check, and, for material decisions, **Helena** (Risk Officer) and **Frank** (Red Team).
  4. **Rafael** (CIO) writes one combined memo, keeping the Risk verdict and the dissent visible. For questions that aren't decisions, Clara combines the answers instead.
- **Office view** (default tab for "Ask the whole team"): a floor plan of the family office with one desk per agent, grouped by area. During a run, Clara's desk lights up while she plans; speech bubbles fly from her desk to each expert she briefs; working experts' monitors glow and scroll a live preview of their answer; findings fly to the checkers and then to whoever writes the final memo. Monitor screens change colour with status: **blue (animated) while working, green when done, amber for the final memo, red if a call fails**. The status bar at the top lists everyone in the run as clickable chips (● working, ✓ done), so on a phone you can jump straight to any desk. Click any desk or chip to read its brief and answer, or to chat with that expert. The **Report** tab shows the same run as text. Animations are skipped for users who ask their device to reduce motion.
- **Stop** cancels a run at any time.
- **Use the web** (checkbox under the message box, on by default, remembered in your browser): the expert you chat with, or the wave-1 specialists in a team run, may do up to 3 web searches and read up to 2 web pages each (SEC EDGAR, central banks, regulators…), and must list every URL in their sources. **Victor** (forensic analyst) may then open up to 2 of the pages the specialists cited, without searching, to check their key figures against the source. Risk, Red Team and the final memo don't use the web; they work from the findings. Every web answer ends with **"Pages the tool opened in this answer"**, taken from the API rather than the model, so you and the checkers can see which sources were really read. Page reads use the basic tool, which returns the page or PDF text directly (capped at 80,000 tokens). Progress lines in an answer show each real search or page read once; "Filtering results…" means the web tool is sorting what it found; "Search failed: …" or "Page read failed: …" gives the reason (for example the limit was reached, or an address has to come from search results before it can be opened). Untick it for faster, cheaper answers from the built-in documents only.

## How each expert is built (at deploy time)
`scripts/build-team.mjs` runs on every Netlify build and reads the repo:
- `.claude/agents/<name>.md`: the agent's instructions, model and personality.
- `.claude/skills/<skill>/SKILL.md`: every skill the agent lists.
- `knowledge/<name>/`: every file in the agent's knowledge folder. PDFs are converted to text, **capped at 250,000 characters per agent for Sonnet and Haiku agents and 100,000 for Opus agents** (Opus costs more per character), with a note where a document is cut. Example: the 93-page Palantir 10-Q is 441,000 characters; Marina gets the statements and management discussion, not the long risk-factor section.
- `docs/`: the research files the agent's instructions list, capped at 80,000 characters per agent.

The result goes into `netlify/lib/team-data.mjs` (server only) and `src/team-public.json` (names and personalities for the page). Both are generated and git-ignored. **Every push to `main` rebuilds the site**, so a new knowledge document or an edited agent shows up after about a minute.

**Limits in the app:** no code execution and no file access. Every expert is told today's date and that its training may predate recent events, so it must check or label facts that may have changed. Without the web box ticked, experts answer only from their instructions, skills, knowledge folder and research docs (dated 27–28 Nov 2026), and say so. Answers are capped at memo length so each call fits Netlify's time limit.

## Deploy on Netlify (step by step)
1. Go to [app.netlify.com](https://app.netlify.com) and sign in with GitHub. Click **Add new project → Import an existing project → GitHub**.
2. Search for **Experts21** and pick it. If it isn't listed, click "Configure the Netlify app on GitHub" and give Netlify access to the repo.
3. Give the project a name; it becomes your address, for example `experts21-familyoffice.netlify.app`. **Leave every build setting as it is.** `netlify.toml` at the repo root sets them: base `web`, build command `npm run build`, publish `dist`, functions `netlify/functions`, branch `main`.
4. Under **Environment variables → Add environment variables → Add key/value pairs**, add:
   - `ANTHROPIC_API_KEY` = your key from [platform.claude.com](https://platform.claude.com) → API keys. Tick **Contains secret values**.
   - `APP_PASSWORD` = a password you choose. Also tick **Contains secret values**. Visitors must enter it before asking anything, so strangers can't spend your credit. **If it is missing, the app stays locked** and refuses every question (it fails closed).
5. Click **Deploy**, wait about a minute, then open your new address.
6. Enter the password, pick an expert (for example Marina), and ask a short question.

If you add or change a variable later: **Project configuration → Environment variables**, then **Deploys → Trigger deploy**.

## Cost (estimates)
Every answer is billed to your API key. Each expert's prompt is large (instructions, skills, knowledge and docs: about 15,000–50,000 tokens), and it is cached, so repeated questions to the same expert within a few minutes cost much less.
- **One expert question:** roughly US$0.05–0.25 (Sonnet) or US$0.10–0.40 (Opus) on a cold cache.
- **Ask the whole team:** about 4–8 calls, so roughly US$1–3 per run.
- **With "Use the web" on:** about US$0.01 per search plus the text read, so roughly US$0.05–0.30 more per expert that searches, and about US$1–3 more per team run. The fact check before routing adds roughly US$0.01–0.05 per team run.
- **Who pays:** every answer is billed to the owner's API key, whoever is using the app. Set a monthly spend limit in the Claude Console (for example US$20–30) and share the app password only with people you trust.

These are estimates, not measurements. Check the real numbers in the Claude Console under Usage after your first questions.

## Troubleshooting
| What you see | Fix |
|---|---|
| "ANTHROPIC_API_KEY is not set" | Add the variable in Netlify, then trigger a new deploy |
| "The API key … was rejected" | Check the key at platform.claude.com, then re-paste it in Netlify |
| "Wrong password" | Re-enter it; it must match `APP_PASSWORD` exactly |
| "The app is locked" | `APP_PASSWORD` is not set: add it in Netlify, then trigger a new deploy |
| An answer stops mid-way | Netlify cut the call at its time limit; web research makes this more likely. Ask a narrower question, untick "Use the web", or ask the expert directly instead of the whole team |

## Run locally (optional)
```bash
cd web
```
```bash
npm install
```
```bash
npm test
```
`npm test` checks the function with a fake Claude client: password (including the locked state when `APP_PASSWORD` is missing), missing key, model choice, fallbacks, caching, web tools, progress lines, Victor's source check and plan filtering. It costs nothing. For a full local run with real answers, install the Netlify CLI and run `netlify dev` from the repo root with `ANTHROPIC_API_KEY` and `APP_PASSWORD` set in your shell (never in a file; `.env*` files are git-ignored anyway).

## Files
| File | What it is |
|---|---|
| `netlify/functions/chat.mjs` | The only code that calls Claude (models `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`; low effort; streamed; refusal fallbacks on Opus and Sonnet) |
| `scripts/build-team.mjs` | Builds each expert's prompt from the repo at deploy time |
| `scripts/test-functions.mjs` | Function tests with a fake client |
| `src/App.jsx`, `src/api.js`, `src/md.js`, `src/styles.css` | The page |
| `src/Office.jsx` | The office floor plan: desks, live monitors, flying speech bubbles, desk drawer |
| `../netlify.toml` | Netlify build settings |

## Office view and feedback (added 2026-12-05)

- **Office view:** a light, glass-style floor (plain CSS 3D, no extra libraries). When Clara calls experts into a team run, their monitors move from their desks to the **operations room**, light up while they work, and stay there until the next run. Motion is switched off for visitors who set "reduce motion" in their system.
- **Improve the team:** under a finished run (Report tab) there is a feedback box. It sends the run and your feedback to Iris (`self-improvement-analyst`), who writes an improvement proposal you can copy or download. Under the proposal, the owner can **Approve** or **Reject** it (see the next section). Each proposal is one Opus call on the owner's API key.
- **Reconcile round:** when two or more specialists answer, each one sees the others' findings once and confirms, corrects or explains disagreements (at most 150 words) before the checkers run. This adds one short call per specialist to every team run.

## Approve or reject a proposal (owner only)

Under Iris's proposal there are two buttons:

- **Approve: open a pull request.** The function `netlify/functions/improve.mjs` reads the agent and skill files the proposal names, asks Claude (Sonnet) for the exact text edits, commits them to a new branch `improve/<date>-...` and opens a pull request. The team changes only when you merge it on GitHub; Netlify then redeploys.
- **Reject.** Opens a pull request that only adds a "rejected" record to `knowledge/self-improvement-analyst/`, so Iris sees the decision on her next review.

Limits, enforced by the function: it edits only `.claude/agents/*.md` and `.claude/skills/*/SKILL.md` (at most 5 files); it never changes an agent's tools, model, "Decision rights" or "Rules for every agent" sections; it never edits Iris's own file or the `data-protection` and `source-verification` skills. Changes that need application code are listed as "not applied" and must be made in Claude Code. The proposal and the feedback are published in the public repository, so they must not contain real personal data.

**One-time setup** (the buttons show "not set up" until both exist):

1. On GitHub: Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token. Repository access: **Only select repositories** → this repository. Permissions: **Contents: Read and write** and **Pull requests: Read and write**. Copy the token.
2. On Netlify: Site configuration → Environment variables → add `GITHUB_TOKEN` (the token; mark it secret) and `OWNER_PASSWORD` (a new password, different from `APP_PASSWORD`). Tick "Contains secret values" on both. Netlify then asks for a value per deploy context: enter the same value under **Production** and under **Deploy Previews** (the second is needed only to use the buttons on preview links); "Branch deploys" can stay empty. Under scopes, **Functions** must be ticked.
3. Trigger a new deploy so the function sees the variables.

Optional: `GITHUB_REPO` (default `Cisomlins/Experts21`) if the repository is renamed or copied.
