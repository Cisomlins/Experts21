// The "family office" floor: one desk per agent, grouped by area. During a team run,
// desks light up as agents work, monitors show a live preview, and speech bubbles fly
// between desks when Clara briefs the experts and when findings are passed on.
import { useLayoutEffect, useRef, useState } from "react";
import TEAM from "./team-public.json";
import { md } from "./md.js";

const AGENTS = TEAM.agents;
const hue = (name) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const reducedMotion = () => {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
};

// Status of each desk for the current run, derived from the run's steps.
function deskState(run, agent) {
  if (!run) return { status: "idle" };
  if (agent === "orchestrator" && !run.plan && !run.error && !run.finished) return { status: "planning" };
  const steps = run.steps.filter((s) => s.agent === agent);
  const step = steps[steps.length - 1];
  if (!step) return { status: agent === "orchestrator" && run.plan ? "done" : "idle" };
  return { status: step.status, step, final: step.final };
}

function Desk({ agent, state, onOpen, register }) {
  const a = AGENTS[agent];
  const preview = state.step?.text ? state.step.text.replace(/[#*_|`>-]/g, " ").replace(/\s+/g, " ").slice(-160) : "";
  const label = { planning: "planning…", working: state.final ? "writing the memo…" : "working…", done: "done", failed: "failed", stopped: "stopped" }[state.status] || "";
  return (
    <button ref={(el) => register(agent, el)} className={`desk desk-${state.status} ${state.final ? "desk-final" : ""}`}
      style={{ "--h": hue(agent) }} onClick={() => onOpen(agent)} aria-label={`${a.first}, ${a.role}${label ? `: ${label}` : ""}`}>
      <span className="monitor">
        <span className="screen">
          {preview ? <span className="screen-text">{preview}</span> : <span className="screen-face">{a.first[0]}</span>}
        </span>
        <span className="stand" />
      </span>
      <span className="desk-top" />
      <span className="nameplate">
        <strong>{a.first}</strong> <span className={`badge badge-${a.model}`}>{a.model}</span>
        <span className="small role">{a.role}</span>
        {label && <span className={`small state state-${state.status}`}>{label}</span>}
      </span>
    </button>
  );
}

// One speech bubble flying from one desk to another, played once.
function Flight({ msg, rects, floor, onDone }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const from = rects(msg.from), to = rects(msg.to), box = floor.current?.getBoundingClientRect();
    if (!from || !to || !box || reducedMotion()) { onDone(msg.id); return; }
    const pt = (r) => [r.left - box.left + r.width / 2, r.top - box.top + 18];
    const [x1, y1] = pt(from), [x2, y2] = pt(to);
    const anim = ref.current.animate(
      [{ transform: `translate(${x1}px, ${y1}px) scale(.6)`, opacity: 0 },
       { transform: `translate(${x1}px, ${y1 - 24}px) scale(1)`, opacity: 1, offset: 0.15 },
       { transform: `translate(${x2}px, ${y2 - 24}px) scale(1)`, opacity: 1, offset: 0.85 },
       { transform: `translate(${x2}px, ${y2}px) scale(.6)`, opacity: 0 }],
      { duration: 1600, delay: msg.delay || 0, easing: "ease-in-out", fill: "both" });
    anim.onfinish = () => onDone(msg.id);
    return () => anim.cancel();
  }, []);
  return <div ref={ref} className="flight" style={{ "--h": hue(msg.from) }}>{msg.label}</div>;
}

export default function Office({ run, busy, onChat, onShowReport }) {
  const floor = useRef(null);
  const desks = useRef({});
  const played = useRef(new Set());
  const [, force] = useState(0);
  const [open, setOpen] = useState(null);

  const register = (agent, el) => { if (el) desks.current[agent] = el; };
  const rects = (agent) => desks.current[agent]?.getBoundingClientRect();
  const pending = (run?.messages || []).filter((m) => !played.current.has(m.id));
  const done = (id) => { played.current.add(id); force((n) => n + 1); };

  const st = open ? deskState(run, open) : null;
  const a = open ? AGENTS[open] : null;
  const ticker = !run ? "Ask a question below. Clara will pick the experts, and you can watch them work."
    : run.error ? run.error
    : !run.plan ? `${AGENTS.orchestrator.first} is planning who to bring in…`
    : run.finished ? "Done. Click any desk to read its work, or open the full report."
    : `${run.steps.filter((s) => s.status === "working").map((s) => AGENTS[s.agent].first).join(", ") || "The team"} at work…`;

  // Everyone in this run, in order of appearance: quick links to their desks (handy on phones).
  const inRun = run ? [...new Set([...(run.plan ? ["orchestrator"] : []), ...run.steps.map((s) => s.agent)])] : [];
  const statusIcon = { working: "●", planning: "●", done: "✓", failed: "!", stopped: "■" };

  return (
    <div className="office">
      <div className="ticker">
        <div className="ticker-row">
          <span>{ticker}</span>
          {run?.finished && <button className="link" onClick={onShowReport}>Open the full report →</button>}
        </div>
        {inRun.length > 0 && (
          <div className="chips" aria-label="Experts in this run">
            {inRun.map((n) => {
              const s = deskState(run, n);
              return (
                <button key={n} className={`chip chip-${s.status} ${s.final ? "chip-final" : ""}`} onClick={() => setOpen(n)}
                  title={`Open ${AGENTS[n].first}'s desk`}>
                  <span className="chip-icon" aria-hidden="true">{statusIcon[s.status] || "○"}</span>
                  {AGENTS[n].first}{s.final ? " · memo" : ""}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="floor" ref={floor}>
        {TEAM.groups.map((g) => (
          <section key={g.name} className={`room room-${g.name.split(" ")[0].toLowerCase()}`}>
            <h3>{g.name}</h3>
            <div className="desks">
              {g.agents.map((n) => <Desk key={n} agent={n} state={deskState(run, n)} onOpen={setOpen} register={register} />)}
            </div>
          </section>
        ))}
        {pending.map((m) => <Flight key={m.id} msg={m} rects={rects} floor={floor} onDone={done} />)}
      </div>

      {open && (
        <aside className="drawer" role="dialog" aria-label={`${a.first}'s desk`}>
          <div className="drawer-head">
            <strong>{a.first}, {a.role}</strong> <span className={`badge badge-${a.model}`}>{a.model}</span>
            <button className="close" onClick={() => setOpen(null)} aria-label="Close">×</button>
          </div>
          <p className="muted small">{a.voice}</p>
          {st.step?.brief && <><h4>Brief</h4><div className="brief">{st.step.brief}</div></>}
          {st.step ? (
            <><h4>{st.final ? "Combined memo" : "Answer"}</h4>
              <DrawerText text={st.step.text} working={st.status === "working"} /></>
          ) : open === "orchestrator" && run?.plan ? (
            <><h4>Plan</h4><p>{run.plan.summary}</p>
              {run.plan.facts && <><h4>Facts checked before routing</h4><DrawerText text={run.plan.facts} /></>}</>
          ) : (
            <p className="muted">{a.description}</p>
          )}
          <button className="chat-btn" disabled={busy} onClick={() => { setOpen(null); onChat(open); }}>Chat with {a.first} directly</button>
        </aside>
      )}
    </div>
  );
}

function DrawerText({ text, working }) {
  if (!text) return <p className="muted">{working ? "thinking…" : "No answer."}</p>;
  return <div className="md" dangerouslySetInnerHTML={md(text)} />;
}
