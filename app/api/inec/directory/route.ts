import { NextResponse } from "next/server";
import { STATE_BY_CODE } from "@/lib/data";
import { getIndex, getStateDir, puCode } from "@/lib/inec";

export const runtime = "nodejs";
export const revalidate = 3600;

const CVR = "https://cvr.inecnigeria.org/PublicApi/";

// Live pass-through to INEC's public CVR API (cached 24h). Returns null on any failure so callers fall back to the snapshot.
async function live(endpoint: string, field: string, id: string): Promise<{ id: string; code: string; name: string }[] | null> {
  try {
    const r = await fetch(CVR + endpoint + "?data[Search][" + field + "]=" + encodeURIComponent(id), {
      headers: { "User-Agent": "weRev-OurVoice/1.0 (+https://github.com/lovethmykel-ui/Ourvoice)" },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return null;
    const j = (await r.json()) as Record<string, string>[] | Record<string, string>;
    const d = Array.isArray(j) ? j[0] : j;
    return Object.entries(d)
      .filter(([k]) => k !== "0" && k !== "selected")
      .map(([k, label]) => {
        const m = /^(\d+)\s*-\s*(.*)$/.exec(String(label).trim());
        return { id: k, code: m ? m[1] : "", name: m ? m[2].trim() : String(label) };
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  } catch {
    return null;
  }
}

// GET /api/inec/directory                          -> states with LGA / ward / PU counts
// GET /api/inec/directory?state=LA                 -> LGAs
// GET /api/inec/directory?state=LA&lga=01          -> wards (registration areas)
// GET /api/inec/directory?state=LA&lga=01&ward=01  -> polling units with INEC delimitation codes + coordinates
// add &live=1 to query INEC's CVR API directly (falls back to the bundled INEC snapshot)
export async function GET(req: Request) {
  const u = new URL(req.url);
  const idx = await getIndex();
  const meta = { source: idx.source, coordinatesSource: idx.coordinatesSource, snapshot: idx.retrievedAt };
  const state = u.searchParams.get("state")?.toUpperCase();
  const lga = u.searchParams.get("lga");
  const ward = u.searchParams.get("ward");
  const wantLive = u.searchParams.get("live") === "1";
  if (!state) return NextResponse.json({ ...meta, totals: idx.totals, states: idx.states.map(({ bbox: _b, ...s }) => s) });
  const st = STATE_BY_CODE[state];
  const dir = st ? await getStateDir(st.code) : null;
  if (!st || !dir) return NextResponse.json({ error: "Unknown state code" }, { status: 404 });
  if (!lga) {
    let mode = "snapshot";
    let lgas = dir.lgas.map((l) => ({ code: l.code, name: l.name, wards: l.wards.length, pollingUnits: l.wards.reduce((n, w) => n + w.pus.length, 0) }));
    if (wantLive) {
      const lv = await live("lgas/1/Search", "state_id", String(dir.inecId));
      if (lv) { mode = "live"; lgas = lv.map((x) => { const s = lgas.find((y) => y.code === x.code); return { code: x.code, name: x.name, wards: s?.wards ?? 0, pollingUnits: s?.pollingUnits ?? 0 }; }); }
    }
    return NextResponse.json({ ...meta, mode, state: { code: st.code, inecId: dir.inecId, name: st.name }, lgas });
  }
  const l = dir.lgas.find((x) => x.code === lga);
  if (!l) return NextResponse.json({ error: "Unknown LGA code" }, { status: 404 });
  if (!ward) {
    let mode = "snapshot";
    let wards = l.wards.map((w) => ({ code: w.code, name: w.name, pollingUnits: w.pus.length }));
    if (wantLive) {
      const lv = await live("wards/1/Search", "local_government_id", l.id);
      if (lv) { mode = "live"; wards = lv.map((x) => ({ code: x.code, name: x.name, pollingUnits: wards.find((y) => y.code === x.code)?.pollingUnits ?? 0 })); }
    }
    return NextResponse.json({ ...meta, mode, state: { code: st.code, name: st.name }, lga: { code: l.code, name: l.name }, wards });
  }
  const w = l.wards.find((x) => x.code === ward);
  if (!w) return NextResponse.json({ error: "Unknown ward code" }, { status: 404 });
  let mode = "snapshot";
  let pus = w.pus.map((p) => ({ code: puCode(dir.inecId, l.code, w.code, p[1]), name: p[2], lat: p[3], lng: p[4] }));
  if (wantLive) {
    const lv = await live("pus/1/Search", "registration_area_id", w.id);
    if (lv) { mode = "live"; pus = lv.map((x) => { const c = puCode(dir.inecId, l.code, w.code, x.code); const s = pus.find((y) => y.code === c); return { code: c, name: x.name, lat: s?.lat ?? null, lng: s?.lng ?? null }; }); }
  }
  return NextResponse.json({ ...meta, mode, state: { code: st.code, name: st.name }, lga: { code: l.code, name: l.name }, ward: { code: w.code, name: w.name }, pollingUnits: pus });
}
