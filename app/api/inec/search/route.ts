import { NextResponse } from "next/server";
import { STATE_BY_CODE, STATE_BY_INEC_ID, STATES } from "@/lib/data";
import { getStateDir, puCode } from "@/lib/inec";

export const runtime = "nodejs";
export const revalidate = 3600;

export interface PUSearchHit {
  code: string;
  name: string;
  ward: string;
  lga: string;
  stateCode: string;
  stateName: string;
  hasGps: boolean;
}

/**
 * GET /api/inec/search?q=<query>&limit=12&state=LA
 * Searches all 177,299 INEC polling units by delimitation code, PU name, ward, or LGA.
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const raw = (u.searchParams.get("q") ?? "").trim();
  const stateFilter = u.searchParams.get("state")?.toUpperCase() || null;
  const limit = Math.max(1, Math.min(25, Number(u.searchParams.get("limit") || 12)));

  if (raw.length < 2) {
    return NextResponse.json({ query: raw, results: [] as PUSearchHit[], truncated: false });
  }

  const q = raw.toLowerCase();
  const codePrefix = /^(\d{2})/.exec(raw);
  const isCodeQuery = /^[\d/]+$/.test(raw);

  // Determine which states to scan (fast path when user types a state prefix like 25/01...)
  let targetStates = STATES.map((s) => s.code);
  if (stateFilter && STATE_BY_CODE[stateFilter]) {
    targetStates = [stateFilter];
  } else if (isCodeQuery && codePrefix) {
    const st = STATE_BY_INEC_ID[Number(codePrefix[1])];
    if (st) targetStates = [st.code];
  }

  const exactHits: PUSearchHit[] = [];
  const nameHits: PUSearchHit[] = [];
  const areaHits: PUSearchHit[] = [];
  let truncated = false;

  for (const sc of targetStates) {
    const dir = await getStateDir(sc);
    if (!dir) continue;
    const stateName = STATE_BY_CODE[sc]?.name ?? dir.name;

    for (const l of dir.lgas) {
      const lgaLower = l.name.toLowerCase();
      const lgaMatches = !isCodeQuery && lgaLower.includes(q);
      for (const w of l.wards) {
        const wardLower = w.name.toLowerCase();
        const wardMatches = !isCodeQuery && wardLower.includes(q);
        for (const p of w.pus) {
          const code = puCode(dir.inecId, l.code, w.code, p[1]);
          const codeLower = code.toLowerCase();
          const nameLower = p[2].toLowerCase();

          if (codeLower === q || codeLower.startsWith(q)) {
            exactHits.push({
              code,
              name: p[2],
              ward: w.name,
              lga: l.name,
              stateCode: sc,
              stateName,
              hasGps: p[3] != null && p[4] != null,
            });
          } else if (nameLower.includes(q) || codeLower.includes(q)) {
            if (nameHits.length < limit * 2) {
              nameHits.push({
                code,
                name: p[2],
                ward: w.name,
                lga: l.name,
                stateCode: sc,
                stateName,
                hasGps: p[3] != null && p[4] != null,
              });
            }
          } else if ((wardMatches || lgaMatches) && areaHits.length < limit) {
            areaHits.push({
              code,
              name: p[2],
              ward: w.name,
              lga: l.name,
              stateCode: sc,
              stateName,
              hasGps: p[3] != null && p[4] != null,
            });
          }

          if (exactHits.length >= limit) {
            truncated = true;
            break;
          }
        }
        if (truncated) break;
      }
      if (truncated) break;
    }
    if (truncated) break;
  }

  const combined = [...exactHits, ...nameHits, ...areaHits];
  const seen = new Set<string>();
  const results: PUSearchHit[] = [];
  for (const h of combined) {
    if (seen.has(h.code)) continue;
    seen.add(h.code);
    results.push(h);
    if (results.length >= limit) break;
  }

  return NextResponse.json({
    query: raw,
    results,
    truncated: combined.length > limit || truncated,
  });
}
