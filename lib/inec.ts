// Official INEC polling-unit directory (State -> LGA -> Ward/Registration Area -> Polling Unit),
// snapshot of INEC's public CVR API (https://cvr.inecnigeria.org/PublicApi/) stored in data/inec/states/.
import { promises as fs } from "fs";
import path from "path";
import { STATE_BY_CODE, STATE_BY_INEC_ID, STATES } from "./data";

export type PURow = [id: string, code: string, name: string, lat: number | null, lng: number | null];
export interface WardDir { id: string; code: string; name: string; pus: PURow[] }
export interface LgaDir { id: string; code: string; name: string; wards: WardDir[] }
export interface StateDir { code: string; inecId: number; name: string; lgas: LgaDir[] }
export interface DirIndex {
  source: string;
  coordinatesSource: string;
  retrievedAt: string;
  totals: { states: number; lgas: number; wards: number; pollingUnits: number; withCoordinates: number };
  states: { code: string; inecId: number; name: string; lgas: number; wards: number; pollingUnits: number; bbox: [number, number, number, number] | null }[];
}

const DIR = path.join(process.cwd(), "data", "inec");
const g = globalThis as unknown as { __inecCache?: Map<string, StateDir>; __inecIndex?: DirIndex };

export async function getIndex(): Promise<DirIndex> {
  if (!g.__inecIndex) g.__inecIndex = JSON.parse(await fs.readFile(path.join(DIR, "index.json"), "utf8")) as DirIndex;
  return g.__inecIndex;
}

export async function getStateDir(code: string): Promise<StateDir | null> {
  const st = STATE_BY_CODE[code];
  if (!st) return null;
  g.__inecCache ??= new Map();
  const hit = g.__inecCache.get(code);
  if (hit) return hit;
  const d = JSON.parse(await fs.readFile(path.join(DIR, "states", code + ".json"), "utf8")) as StateDir;
  g.__inecCache.set(code, d);
  return d;
}

export function puCode(stateInecId: number, lga: string, ward: string, pu: string) {
  return String(stateInecId).padStart(2, "0") + "/" + lga + "/" + ward + "/" + pu;
}

export interface ResolvedPU {
  code: string;
  inecId: string;
  name: string;
  lat: number | null;
  lng: number | null;
  stateCode: string;
  stateName: string;
  lga: { code: string; name: string };
  ward: { code: string; name: string };
}

export async function resolvePU(code: string): Promise<ResolvedPU | null> {
  const m = /^(\d{2})\/(\d{2})\/(\d{2})\/(\d{3})$/.exec(code);
  if (!m) return null;
  const st = STATE_BY_INEC_ID[Number(m[1])];
  if (!st) return null;
  const d = await getStateDir(st.code);
  const lga = d?.lgas.find((l) => l.code === m[2]);
  const ward = lga?.wards.find((w) => w.code === m[3]);
  const pu = ward?.pus.find((p) => p[1] === m[4]);
  if (!lga || !ward || !pu) return null;
  return { code, inecId: pu[0], name: pu[2], lat: pu[3], lng: pu[4], stateCode: st.code, stateName: st.name, lga: { code: lga.code, name: lga.name }, ward: { code: ward.code, name: ward.name } };
}

function km(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export { km as haversine };

export async function nearestPUs(lat: number, lng: number, limit = 5) {
  const idx = await getIndex();
  const pad = 0.35;
  const cand = idx.states.filter((s) => s.bbox && lat >= s.bbox[0] - pad && lat <= s.bbox[2] + pad && lng >= s.bbox[1] - pad && lng <= s.bbox[3] + pad);
  const best: { d: number; code: string; name: string; stateCode: string; lga: string; ward: string }[] = [];
  for (const s of cand) {
    const d = await getStateDir(s.code);
    if (!d) continue;
    for (const l of d.lgas)
      for (const w of l.wards)
        for (const p of w.pus) {
          if (p[3] == null || p[4] == null) continue;
          const dist = km(lat, lng, p[3], p[4]);
          if (best.length < limit || dist < best[best.length - 1].d) {
            best.push({ d: dist, code: puCode(d.inecId, l.code, w.code, p[1]), name: p[2], stateCode: d.code, lga: l.name, ward: w.name });
            best.sort((a, b) => a.d - b.d);
            if (best.length > limit) best.pop();
          }
        }
  }
  return best.map((b) => ({ ...b, distanceKm: +b.d.toFixed(3) }));
}

export const ALL_STATE_CODES = STATES.map((s) => s.code);
