// The "family office" floor: one glass desk per agent, grouped by area, plus an operations room.
// During a team run, Clara calls experts in: their monitors leave their desks and gather around the
// operations-room table, light up as they work, show a live preview, and speech bubbles fly between
// them when Clara briefs the experts and when findings are passed on.
import { useLayoutEffect, useRef, useState } from "react";
import TEAM from "./team-public.json";
import { md } from "./md.js";

const AGENTS = TEAM.agents;
export const IMPROVER = "self-improvement-analyst";
const hue = (name) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const reducedMotion = () => {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
};

// Status of each desk for the current run, derived from the run's steps.
function deskState(run, agent) {
  if (!run) return { status: "idle" };
  if (agent === IMPROVER && run.improve) {
    return { status: run.improve.status, step: { text: run.improve.text, brief: `Review this run and the principal's feedback: "${run.improve.feedback}"` } };
  }
  if (agent === "orchestrator" && !run.plan && !run.error && !run.finished) return { status: "planning" };
  const steps = run.steps.filter((s) => s.agent === agent);
  const step = steps[steps.length - 1];
  if (!step) return { status: agent === "orchestrator" && run.plan ? "done" : "idle" };
  // An expert who answered and then revised in the reconcile round: show both in the drawer.
  const text = steps.length > 1 ? steps.map((x) => x.text).filter(Boolean).join("\n\n---\n**Reconcile round:**\n\n") : step.text;
  return { status: step.status, step: { ...step, text, brief: steps[0].brief }, final: step.final };
}

// Everyone called into this run, in order of appearance: they sit in the operations room.
function attendeesOf(run) {
  if (!run) return [];
  return [...new Set(["orchestrator", ...run.steps.map((s) => s.agent), ...(run.improve ? [IMPROVER] : [])])].filter((n) => AGENTS[n]);
}

function Desk({ agent, state, onOpen, register, ops, turn = -18 }) {
  const a = AGENTS[agent];
  const preview = state.step?.text ? state.step.text.replace(/[#*_|`>-]/g, " ").replace(/\s+/g, " ").slice(ops ? -260 : -160) : "";
  const label = { planning: "planning…", working: state.final ? "writing the memo…" : "working…", done: "done", failed: "failed", stopped: "stopped" }[state.status] || "";
  return (
    <button ref={(el) => register(agent, el)} className={`desk desk-${state.status} ${state.final ? "desk-final" : ""} ${ops ? "desk-ops" : ""}`}
      style={{ "--h": hue(agent), "--ry": `${turn}deg` }} onClick={() => onOpen(agent)} aria-label={`${a.first}, ${a.role}${label ? `: ${label}` : ""}`}>
      <span className="rig">
        <span className="screen">
          {preview ? <span className="screen-text">{preview}</span> : <span className="screen-face">{a.first[0]}</span>}
        </span>
        <span className="stand" /><span className="base" />
      </span>
      <span className="slab" />
      <span className="nameplate">
        <strong>{a.first}</strong> <span className={`badge badge-${a.model}`}>{a.model}</span>
        <span className="small role">{a.role}</span>
        {label && <span className={`small state state-${state.status}`}>{label}</span>}
      </span>
    </button>
  );
}

// The empty desk an agent leaves behind while in the operations room.
function Away({ agent, onOpen }) {
  const a = AGENTS[agent];
  return (
    <button className="desk desk-away" style={{ "--h": hue(agent) }} onClick={() => onOpen(agent)} aria-label={`${a.first}, ${a.role}: in the operations room`}>
      <span className="rig"><span className="screen"><span className="screen-face" aria-hidden="true">↑</span></span></span>
      <span className="slab" />
      <span className="nameplate"><strong>{a.first}</strong><span className="small away-note">in the ops room</span></span>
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
    const lift = Math.min(70, 24 + Math.abs(x2 - x1) / 8);
    const anim = ref.current.animate(
      [{ transform: `translate(${x1}px, ${y1}px) scale(.6)`, opacity: 0 },
       { transform: `translate(${x1}px, ${y1 - 24}px) scale(1)`, opacity: 1, offset: 0.15 },
       { transform: `translate(${(x1 + x2) / 2}px, ${(y1 + y2) / 2 - lift}px) scale(1.06)`, opacity: 1, offset: 0.5 },
       { transform: `translate(${x2}px, ${y2 - 24}px) scale(1)`, opacity: 1, offset: 0.85 },
       { transform: `translate(${x2}px, ${y2}px) scale(.6)`, opacity: 0 }],
      // starts after the monitors have reached the operations room
      { duration: 1700, delay: 700 + (msg.delay || 0), easing: "ease-in-out", fill: "both" });
    anim.onfinish = () => onDone(msg.id);
    return () => anim.cancel();
  }, []);
  return <div ref={ref} className="flight" style={{ "--h": hue(msg.from) }}>{msg.label}</div>;
}

export default function Office({ run, busy, onChat, onShowReport }) {
  const floor = useRef(null);
  const desks = useRef({});
  const played = useRef(new Set());
  const spots = useRef({});          // last known position of each monitor, relative to the floor
  const lastIn = useRef("");         // who was in the operations room at the last render
  const [, force] = useState(0);
  const [open, setOpen] = useState(null);

  const register = (agent, el) => { if (el) desks.current[agent] = el; };
  const rects = (agent) => desks.current[agent]?.getBoundingClientRect();
  const pending = (run?.messages || []).filter((m) => !played.current.has(m.id));
  const done = (id) => { played.current.add(id); force((n) => n + 1); };
  const inRun = attendeesOf(run);
  const live = !!run && (!run.finished || run.improve?.status === "working");

  // Monitors glide between their desk and the operations room: when someone joins or leaves, animate
  // that monitor from where it was to where it now is ("FLIP": measure, then play the difference).
  useLayoutEffect(() => {
    const key = inRun.join(","), box = floor.current?.getBoundingClientRect();
    if (!box) return;
    const was = new Set(lastIn.current ? lastIn.current.split(",") : []), now = new Set(inRun);
    const moved = key === lastIn.current ? [] : Object.keys(desks.current).filter((n) => was.has(n) !== now.has(n));
    lastIn.current = key;
    for (const [name, el] of Object.entries(desks.current)) {
      if (!el.isConnected) continue;
      const walking = el.getAnimations().filter((a) => a.id === "walk");
      if (walking.length && !moved.includes(name)) continue; // still gliding: keep its target position
      walking.forEach((a) => a.cancel());
      const r = el.getBoundingClientRect();
      const at = { x: r.left - box.left, y: r.top - box.top };
      const from = spots.current[name];
      spots.current[name] = at;
      if (!moved.includes(name) || !from || reducedMotion()) continue;
      const dx = from.x - at.x, dy = from.y - at.y;
      if (Math.abs(dx) + Math.abs(dy) < 6) continue;
      const anim = el.animate(
        [{ transform: `translate(${dx}px, ${dy}px) scale(.8)`, zIndex: 4 },
         { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 46}px) scale(1.12)`, zIndex: 4, offset: 0.55 },
         { transform: "translate(0, 0) scale(1)", zIndex: 4 }],
        { duration: 1000, delay: moved.indexOf(name) * 90, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
      anim.id = "walk";
    }
  });

  const st = open ? deskState(run, open) : null;
  const a = open ? AGENTS[open] : null;
  const ticker = !run ? `Ask a question below. ${AGENTS.orchestrator.first} will call the experts into the operations room, and you can watch them work.`
    : run.error ? run.error
    : !run.plan ? `${AGENTS.orchestrator.first} is planning who to call into the operations room…`
    : run.improve?.status === "working" ? `${AGENTS[IMPROVER]?.first || "The improvement analyst"} is reviewing the run and your feedback…`
    : run.finished ? "Done. Click any monitor to read its work, or open the full report."
    : `${run.steps.filter((s) => s.status === "working").map((s) => AGENTS[s.agent].first).join(", ") || "The team"} at work…`;
  const statusIcon = { working: "●", planning: "●", done: "✓", failed: "!", stopped: "■" };

  return (
    <div className="office">
      <div className="ticker">
        <div className="ticker-row">
          <span>{ticker}</span>
          {run?.finished && (
            <span className="ticker-links">
              <button className="link" onClick={onShowReport}>Open the full report →</button>
              {AGENTS[IMPROVER] && !run.error && <button className="link" onClick={onShowReport}>Give feedback to improve the team →</button>}
            </span>
          )}
        </div>
        {run && inRun.length > 0 && (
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
        <section className={`ops ${live ? "ops-live" : ""}`} aria-label="Operations room">
          <div className="ops-head">
            <h3>Operations room</h3>
            <span className="ops-pill"><i aria-hidden="true" />{live ? `Live · ${inRun.length} in the room` : inRun.length ? `${inRun.length} in the room` : "Empty"}</span>
          </div>
          {inRun.length ? (
            <div className="ops-seats">
              {inRun.map((n, i) => (
                // monitors on the left turn right, monitors on the right turn left: everyone faces the middle
                <Desk key={n} agent={n} state={deskState(run, n)} onOpen={setOpen} register={register} ops
                  turn={inRun.length > 1 ? 22 - (44 * i) / (inRun.length - 1) : 0} />
              ))}
            </div>
          ) : (
            <p className="ops-empty ops-seats">Nobody here yet. Ask the team a question and {AGENTS.orchestrator.first} will call the experts in.</p>
          )}
          <div className="ops-table" aria-hidden="true"><span /><span /><span /></div>
        </section>
        <div className="rooms">
          {TEAM.groups.map((g) => (
            <section key={g.name} className={`room room-${g.name.split(" ")[0].toLowerCase()}`}>
              <h3>{g.name}</h3>
              <div className="desks">
                {g.agents.map((n) => (inRun.includes(n)
                  ? <Away key={n} agent={n} onOpen={setOpen} />
                  : <Desk key={n} agent={n} state={deskState(run, n)} onOpen={setOpen} register={register} />))}
              </div>
            </section>
          ))}
        </div>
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
            <><h4>{st.final ? "Combined memo" : open === IMPROVER ? "Improvement proposal" : "Answer"}</h4>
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
