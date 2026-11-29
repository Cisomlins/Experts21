import { useEffect, useMemo, useRef, useState } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";
import TEAM from "./team-public.json";
import { askExpert, getConfig, getPlan, savePassword, savedPassword } from "./api.js";

const TEAM_ID = "__team__";
const AGENTS = TEAM.agents;
const REVIEWERS = ["risk-officer", "red-team"];
const CLIP = 10_000; // characters of each expert's answer passed to the next wave

const md = (text) => ({ __html: DOMPurify.sanitize(marked.parse(text || "")) });
const hue = (name) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const clip = (t) => (t.length > CLIP ? t.slice(0, CLIP) + "\n[... clipped for length]" : t);

function Avatar({ agent, size = 32 }) {
  const a = AGENTS[agent];
  return <span className="avatar" style={{ "--h": hue(agent), width: size, height: size }}>{a.first[0]}</span>;
}
const Badge = ({ model }) => <span className={`badge badge-${model}`}>{model}</span>;
const who = (agent) => `${AGENTS[agent].first}, ${AGENTS[agent].role}`;

// ---------- one expert's card inside a team run ----------
function ExpertCard({ step }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`card ${step.final ? "card-final" : ""}`}>
      <div className="card-head">
        <Avatar agent={step.agent} size={26} />
        <strong>{AGENTS[step.agent].first}</strong>
        <span className="muted">{AGENTS[step.agent].role}</span>
        <Badge model={AGENTS[step.agent].model} />
        <span className={`status status-${step.status}`}>{step.status}</span>
      </div>
      {step.brief && (
        <button className="link" onClick={() => setOpen(!open)}>{open ? "Hide brief" : "Show brief"}</button>
      )}
      {open && <div className="brief">{step.brief}</div>}
      {step.text ? <div className="md" dangerouslySetInnerHTML={md(step.text)} /> : step.status === "working" && <div className="muted">thinking…</div>}
      {step.error && <div className="error">{step.error}</div>}
    </div>
  );
}

function TeamRun({ run }) {
  return (
    <div className="run">
      <div className="bubble user">{run.question}</div>
      {run.plan && (
        <div className="card plan">
          <div className="card-head"><Avatar agent="orchestrator" size={26} /><strong>{AGENTS.orchestrator.first}'s plan</strong>
            {run.plan.decision && <span className="pill">material decision: Risk + Red Team review</span>}</div>
          <div className="md" dangerouslySetInnerHTML={md(run.plan.summary)} />
        </div>
      )}
      {run.steps.map((s) => <ExpertCard key={s.id} step={s} />)}
      {run.error && <div className="error">{run.error}</div>}
    </div>
  );
}

// ---------- password gate ----------
function PasswordGate({ onDone, error }) {
  const [p, setP] = useState("");
  return (
    <div className="gate">
      <form onSubmit={(e) => { e.preventDefault(); onDone(p); }}>
        <h1>Experts21 Family Office</h1>
        <p className="muted">This app spends the owner's API credit, so it is password-protected.</p>
        <input type="password" autoFocus placeholder="Password" value={p} onChange={(e) => setP(e.target.value)} />
        <button type="submit">Enter</button>
        {error && <div className="error">{error}</div>}
      </form>
    </div>
  );
}

export default function App() {
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState("");
  const [password, setPassword] = useState(savedPassword());
  const [gateError, setGateError] = useState("");
  const [selected, setSelected] = useState(TEAM_ID);
  const [chats, setChats] = useState({});   // agent -> [{role, content}]
  const [runs, setRuns] = useState([]);     // team runs
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const abortRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => { getConfig().then(setConfig).catch((e) => setConfigError(e.message)); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [chats, runs, selected]);

  const needGate = config?.passwordRequired && !password;
  const isTeam = selected === TEAM_ID;
  const agent = isTeam ? null : AGENTS[selected];

  function handleAuthError(e) {
    if (e.status === 401) { savePassword(""); setPassword(""); setGateError("Wrong password."); return true; }
    return false;
  }

  async function sendExpert(text) {
    const history = [...(chats[selected] || []), { role: "user", content: text }];
    setChats((c) => ({ ...c, [selected]: [...history, { role: "assistant", content: "" }] }));
    const ctrl = new AbortController(); abortRef.current = ctrl;
    const setLast = (content) => setChats((c) => {
      const list = [...c[selected]]; list[list.length - 1] = { role: "assistant", content }; return { ...c, [selected]: list };
    });
    try {
      await askExpert(selected, history, password, ctrl.signal, setLast);
    } catch (e) {
      if (!handleAuthError(e)) setLast(e.name === "AbortError" ? "[Stopped.]" : `[Error: ${e.message}]`);
    }
  }

  async function sendTeam(question) {
    const id = Date.now();
    const update = (fn) => setRuns((rs) => rs.map((r) => (r.id === id ? fn(r) : r)));
    const setStep = (sid, patch) => update((r) => ({ ...r, steps: r.steps.map((s) => (s.id === sid ? { ...s, ...patch } : s)) }));
    setRuns((rs) => [...rs, { id, question, plan: null, steps: [], error: "" }]);
    const ctrl = new AbortController(); abortRef.current = ctrl;
    const run = async (step, content) => {
      update((r) => ({ ...r, steps: [...r.steps, { ...step, status: "working", text: "" }] }));
      try {
        const text = await askExpert(step.agent, [{ role: "user", content }], password, ctrl.signal, (t) => setStep(step.id, { text: t }));
        setStep(step.id, { status: "done" });
        return { agent: step.agent, text };
      } catch (e) {
        if (handleAuthError(e)) throw e;
        setStep(step.id, { status: e.name === "AbortError" ? "stopped" : "failed", error: e.name === "AbortError" ? "" : e.message });
        if (e.name === "AbortError") throw e;
        return { agent: step.agent, text: `[${who(step.agent)} failed: ${e.message}]` };
      }
    };
    try {
      const plan = await getPlan(question, password, ctrl.signal);
      update((r) => ({ ...r, plan }));

      // Wave 1: specialists in parallel
      const wave1 = await Promise.all(plan.experts.map((e, i) => run({ id: `w1-${i}`, agent: e.agent, brief: e.brief }, e.brief)));
      const findings = wave1.map((w) => `### ${who(w.agent)} (${w.agent})\n${clip(w.text)}`).join("\n\n");

      // Wave 2: Risk Officer and Red Team in parallel, for material decisions
      let reviews = [];
      if (plan.decision) {
        const tasks = {
          "risk-officer": "Give your risk sign-off: APPROVE / APPROVE WITH CONDITIONS / VETO, with reasons, key risk measures and conditions. Max ~400 words.",
          "red-team": "Argue against the emerging view: pre-mortem (top 5 failure reasons), the opposite case, ranked objections, re-check the key numbers, kill criteria. Max ~400 words.",
        };
        reviews = await Promise.all(REVIEWERS.map((a, i) => {
          const brief = `Question: ${question}\n\nPlan: ${plan.summary}\n\nSpecialist findings (separate agents):\n\n${findings}\n\nYour task: ${tasks[a]}`;
          return run({ id: `w2-${i}`, agent: a, brief: `Review the specialists' findings. ${tasks[a]}` }, brief);
        }));
      }

      // Wave 3: one combined answer
      const synth = plan.decision ? "chief-investment-officer" : "orchestrator";
      const all = [findings, ...reviews.map((w) => `### ${who(w.agent)} (${w.agent})\n${clip(w.text)}`)].join("\n\n");
      const brief = `Write ONE combined answer for the principal (fictional example investor) to this question.

Question: ${question}

Plan: ${plan.summary}

Findings from the experts (each ran as a separate agent):

${all}

Format (Markdown):
**Answer:** 2-4 sentences.
**What the experts found:** one line per expert, by first name and agent, with their key number.
**Where they disagreed and how it was resolved**${plan.decision ? " (keep the Risk Officer's verdict and the Red Team's dissent visible)" : ""}.
**Key numbers** (table if useful).
**Risks:** top 3.
**Next steps:** numbered, each with an owner.
**Open questions for you:** decisions only the principal can make.
**Proposed decision-journal entry:** pending, not saved until approved.
Do not invent findings the experts did not give. Research and education, not advice.`;
      await run({ id: "w3", agent: synth, brief: "Combine every expert's findings into one answer.", final: true }, brief);
    } catch (e) {
      if (!handleAuthError(e)) update((r) => ({ ...r, error: e.name === "AbortError" ? "Stopped." : e.message }));
    }
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setInput(""); setBusy(true);
    try { await (isTeam ? sendTeam(text) : sendExpert(text)); } finally { setBusy(false); abortRef.current = null; }
  }

  const header = useMemo(() => {
    if (isTeam) {
      return (
        <div className="head">
          <Avatar agent="orchestrator" size={40} />
          <div>
            <h2>Ask the whole team <Badge model={AGENTS.orchestrator.model} /></h2>
            <p className="muted">{AGENTS.orchestrator.first} (orchestrator) picks the experts and briefs them. They answer in parallel. For material
              decisions, {AGENTS["risk-officer"].first} (Risk Officer) and {AGENTS["red-team"].first} (Red Team) review, and {AGENTS["chief-investment-officer"].first} (CIO) writes one combined memo.</p>
          </div>
        </div>
      );
    }
    return (
      <div className="head">
        <Avatar agent={selected} size={40} />
        <div>
          <h2>{agent.first}, {agent.role} <Badge model={agent.model} /></h2>
          <p className="muted"><strong>Voice:</strong> {agent.voice}</p>
          <p className="muted"><strong>Working style:</strong> {agent.style}</p>
          <p className="muted"><strong>Knowledge folder:</strong> {agent.knowledge.length ? agent.knowledge.join(", ") : "no documents yet"}</p>
        </div>
      </div>
    );
  }, [selected]);

  if (configError) return <div className="gate"><div className="error">Could not reach the server: {configError}</div></div>;
  if (!config) return <div className="gate muted">Loading…</div>;
  if (needGate) return <PasswordGate error={gateError} onDone={(p) => { savePassword(p); setPassword(p); setGateError(""); }} />;

  const pick = (id) => { setSelected(id); setMenuOpen(false); };
  const messages = chats[selected] || [];

  return (
    <div className="app">
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="brand"><strong>Experts21</strong><span className="muted">AI family office · 31 experts</span></div>
        <button className={`item team ${isTeam ? "active" : ""}`} onClick={() => pick(TEAM_ID)}>
          <Avatar agent="orchestrator" />
          <span><span className="row"><strong>Ask the whole team</strong><Badge model={AGENTS.orchestrator.model} /></span>
            <span className="muted small">{AGENTS.orchestrator.first} routes your question to the right experts</span></span>
        </button>
        {TEAM.groups.map((g) => (
          <div key={g.name}>
            <div className="group">{g.name}</div>
            {g.agents.map((n) => (
              <button key={n} className={`item ${selected === n ? "active" : ""}`} onClick={() => pick(n)}>
                <Avatar agent={n} />
                <span><span className="row"><strong>{AGENTS[n].first}</strong><Badge model={AGENTS[n].model} /></span>
                  <span className="small">{AGENTS[n].role}</span>
                  <span className="muted small clamp">{AGENTS[n].voice}</span></span>
              </button>
            ))}
          </div>
        ))}
      </aside>

      <main className="main">
        <div className="topbar"><button className="menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Experts list">☰ Experts</button></div>
        {header}
        <div className="feed">
          {isTeam && !runs.length && (
            <div className="empty muted">
              <p>Ask a question that spans several areas. For example:</p>
              <p>"Should the example investor move 20% of a R$10m portfolio from CDI to US Treasuries, given US$150k a year of USD spending?"</p>
              <p>"What would a Brazilian fiscal shock mean for an investor with BRL businesses and a CDI-heavy portfolio?"</p>
            </div>
          )}
          {isTeam && runs.map((r) => <TeamRun key={r.id} run={r} />)}
          {!isTeam && !messages.length && <div className="empty muted">Ask {agent.first} a question. {agent.description}</div>}
          {!isTeam && messages.map((m, i) => (
            <div key={i} className={`bubble ${m.role}`}>
              {m.role === "assistant" ? (m.content ? <div className="md" dangerouslySetInnerHTML={md(m.content)} /> : <span className="muted">thinking…</span>) : m.content}
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <div className="composer">
          <textarea value={input} rows={2} placeholder={isTeam ? "Ask the whole team… (Enter to send, Shift+Enter for a new line)" : `Ask ${agent.first}… (Enter to send, Shift+Enter for a new line)`}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
          {busy ? <button className="stop" onClick={() => abortRef.current?.abort()}>Stop</button>
                : <button onClick={send} disabled={!input.trim()}>Send</button>}
        </div>
        <footer className="muted small">Research and education, not investment, legal or tax advice. Fictional example investor. Research dated 27–28 Nov 2026. Each answer is billed to the owner's API key.</footer>
      </main>
    </div>
  );
}
