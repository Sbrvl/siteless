// Seeds a believable CRM on a fresh demo stack (DEMO_MODE=true, empty database), through the API,
// for the README's screenshots. Follow-ups are relative to today, so the shots never look stale.
// Usage: node scripts/seed-demo.mjs ; BASE_URL defaults to http://localhost:3000.
// It refuses a CRM that already holds places: shots must never show what e2e or a person left.

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function call(method, path, body) {
  const response = await fetch(`${BASE}/api${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  return response.status === 204 ? null : response.json();
}

/** The local date `days` from today, as YYYY-MM-DD. */
function day(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function demoRun(niche, region) {
  const plan = await call("POST", "/plans", { niche, region });
  const run = await call("POST", "/runs", { plan_id: plan.id });
  for (let tries = 0; tries < 60; tries += 1) {
    const { status } = await call("GET", `/runs/${run.id}`);
    if (status === "done") return;
    if (["failed", "cancelled"].includes(status)) throw new Error(`The ${niche} run ended ${status}`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`The ${niche} run did not finish in 30 seconds; is the worker running?`);
}

async function placeId(name) {
  const { places } = await call("GET", `/places?presence=any&q=${encodeURIComponent(name)}`);
  const place = places.find((entry) => entry.name === name);
  if (!place) throw new Error(`No demo place named ${name}; is the stack in demo mode?`);
  return place.id;
}

/** Each lead: its name, then the changes to make, in the order a person would make them. */
const LEADS = [
  {
    name: "Plomberie Dubois",
    list: "Laval, to call",
    call: {
      outcome: "talked",
      note: "Spoke with the owner. Gets most jobs by word of mouth and Facebook; open to a simple site before spring.",
    },
    pitches: ["email", "call"],
    change: { status: "contacted", note: "Prefers calls after 4 pm.", follow_up_at: day(2) },
  },
  {
    name: "Les Tuyaux Gagnon",
    list: "Laval, to call",
    change: {
      status: "meeting",
      note: "Meeting at the shop, bring two sample sites.",
      follow_up_at: day(0),
    },
  },
  {
    name: "Plomberie Ste-Rose",
    list: "Laval, to call",
    call: { outcome: "voicemail", note: "Left a message with the office." },
    change: { status: "contacted", follow_up_at: day(-2) },
  },
  { name: "Chauffe-Eau Rivière Express", list: "Laval, to call", change: { in_crm: true } },
  {
    name: "Laval Drain Pros",
    change: { status: "won", note: "Signed for a five-page site; launch planned next month." },
  },
  { name: "Drain Vert Laval", list: "After the holidays", change: { status: "new", follow_up_at: day(5) } },
  {
    name: "Plomberie Auteuil",
    call: { outcome: "talked", note: "A relative already builds their site." },
    change: { status: "lost" },
  },
  { name: "Vortex Débouchage inc", list: "After the holidays", change: { in_crm: true } },
];

const crm = await call("GET", "/crm/leads");
if (crm.length) {
  console.error(`The CRM already holds ${crm.length} places; seed a fresh demo stack (empty database).`);
  process.exit(1);
}
await demoRun("plumber", "Montreal");

const lists = new Map();
for (const lead of LEADS) {
  const id = await placeId(lead.name);
  if (lead.list) {
    lists.set(lead.list, lists.get(lead.list) ?? (await call("POST", "/lists", { name: lead.list })).id);
    await call("POST", `/lists/${lists.get(lead.list)}/places`, { ids: [id] });
  }
  if (lead.call) await call("POST", `/places/${id}/activity`, { kind: "call", ...lead.call });
  for (const channel of lead.pitches ?? []) await call("POST", `/places/${id}/pitch`, { channel });
  await call("PATCH", `/places/${id}`, lead.change);
}

console.log(`Seeded ${LEADS.length} places in the CRM on ${BASE}.`);
