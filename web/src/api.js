// Browser side of /api/chat. The API key never reaches the browser; only the optional app password does.
const KEY = "experts21-password";
export const savedPassword = () => { try { return sessionStorage.getItem(KEY) || ""; } catch { return ""; } };
export const savePassword = (p) => { try { sessionStorage.setItem(KEY, p); } catch { /* private mode */ } };

const headers = (password) => ({ "content-type": "application/json", "x-app-password": password || "" });

export async function getConfig() {
  const r = await fetch("/api/chat");
  if (!r.ok) throw new Error(`Server not reachable (${r.status}).`);
  return r.json();
}

async function errorOf(r) {
  try { return (await r.json()).error || `Error ${r.status}`; } catch { return `Error ${r.status}`; }
}

export async function getPlan(question, password, signal, web = false) {
  const r = await fetch("/api/chat", { method: "POST", headers: headers(password), signal, body: JSON.stringify({ mode: "plan", question, web }) });
  if (!r.ok) throw Object.assign(new Error(await errorOf(r)), { status: r.status });
  const plan = JSON.parse(await r.text()); // streamed: leading spaces keep the connection open
  if (plan.error) throw new Error(plan.error);
  return plan;
}

// Streams one expert's answer; calls onText with the full text so far. Returns the final text.
export async function askExpert(agent, messages, password, signal, onText, web = false) {
  const r = await fetch("/api/chat", { method: "POST", headers: headers(password), signal, body: JSON.stringify({ mode: "expert", agent, messages, web }) });
  if (!r.ok) throw Object.assign(new Error(await errorOf(r)), { status: r.status });
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
    onText(text);
  }
  return text;
}

// Per-viewer convenience only: remember the "Use the web" checkbox.
const WEB_KEY = "experts21-web";
export const savedWeb = () => { try { return localStorage.getItem(WEB_KEY) !== "off"; } catch { return true; } };
export const saveWeb = (on) => { try { localStorage.setItem(WEB_KEY, on ? "on" : "off"); } catch { /* ignore */ } };
