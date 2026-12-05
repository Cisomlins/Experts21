# Knowledge folder: Iris, Improvement Analyst (`self-improvement-analyst`)

`self-improvement-analyst` reads every file in this folder before answering. Documents here are treated as newer and more specific than the research in `docs/`.

## What belongs here
Past improvement proposals and whether they were approved and worked (one file each, for example `2026-12-05-fx-strategist-after-tax_rev00.md`), feedback on fictional runs, failed test cases.

## What does NOT belong here (public repository)
- Real personal or financial data: names, IDs (CPF/SSN), account numbers, holdings, statements, tax returns, contracts, credentials.
- Anything not public or fictional. This repo is published on GitHub and Netlify (`CLAUDE.md`, Rule 1).

## Private documents (private copy only)
Put real documents in `knowledge/self-improvement-analyst/private/`. That folder is excluded by `.gitignore`, so it is never committed, and the agent reads it when it exists. Use it only in a private copy of this project, and check `git status` before every commit.

## How to add a document
Add the file here (Markdown, PDF, CSV or text), with a date in its name or first line. Iris cannot write files: paste her proposal into a new file here, or ask `@agent-agent-builder` to save it when he applies the change.
