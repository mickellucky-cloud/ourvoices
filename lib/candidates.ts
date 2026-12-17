// Official INEC final lists of candidates for the 2027 general elections,
// parsed from the PDFs published on inecnigeria.org (see data/inec/candidates.json "sources").
import candidatesFile from "@/data/inec/candidates.json";
import { PARTY_IDS, STATE_BY_CODE, type TierId } from "./data";

export interface Portrait {
  src: string;
  commonsPage: string;
  artist: string;
  license: string;
}

export interface InecCandidate {
  party: string;
  name: string;
  age: string;
  gender: string;
  remarks: string;
  runningMate?: string;
  runningMateAge?: string;
  runningMateGender?: string;
  portrait?: Portrait;
  runningMatePortrait?: Portrait;
}

interface CandidatesFile {
  sources: Record<string, string>;
  retrievedAt: string;
  electionDates: Record<string, string>;
  presidential: InecCandidate[];
  governorship: Record<string, InecCandidate[]>;
  senate: Record<string, Record<string, InecCandidate[]>>;
  reps: Record<string, Record<string, InecCandidate[]>>;
}

export const CANDIDATES = candidatesFile as unknown as CandidatesFile;

export type RaceStatus = "published" | "pending" | "none" | "siec" | "select-state" | "select-constituency";

export interface Race {
  raceId: string | null;
  tier: TierId;
  stateCode: string | null;
  constituency: string | null;
  label: string;
  status: RaceStatus;
  note: string;
  source: string | null;
  parties: string[];
  candidates: InecCandidate[];
  constituencies: string[];
}

export function constituenciesFor(tier: TierId, stateCode: string): string[] {
  if (tier === "senate") return Object.keys(CANDIDATES.senate[stateCode] ?? {});
  if (tier === "reps") return Object.keys(CANDIDATES.reps[stateCode] ?? {});
  return [];
}

export function raceFor(tier: TierId, stateCode?: string | null, constituency?: string | null): Race {
  const st = stateCode ? STATE_BY_CODE[stateCode] : undefined;
  const base = { tier, stateCode: st?.code ?? null, constituency: null as string | null, constituencies: [] as string[], candidates: [] as InecCandidate[], parties: [] as string[], source: null as string | null };
  if (tier === "presidential") {
    const c = CANDIDATES.presidential;
    return { ...base, stateCode: null, raceId: "PRES-NG", label: "Presidential · Federal Republic of Nigeria", status: "published", note: "INEC final list of presidential candidates (election: 16 January 2027).", source: CANDIDATES.sources.presidential, candidates: c, parties: c.map((x) => x.party) };
  }
  if (tier === "councillorship") {
    return { ...base, raceId: st ? "LG-" + st.code : null, label: "Councillorship" + (st ? " · " + st.name : ""), status: "siec", note: "Local government (councillorship) elections are conducted by State Independent Electoral Commissions (SIECs), not INEC. Official candidate lists pending from the SIEC.", parties: [...PARTY_IDS] };
  }
  if (!st) {
    return { ...base, raceId: null, label: "Select a state", status: "select-state", note: "Select a state to see its official INEC candidates." };
  }
  if (tier === "governorship") {
    const c = CANDIDATES.governorship[st.code];
    if (!c) {
      return { ...base, raceId: null, label: "Governorship · " + st.name, status: "none", note: st.code === "FC" ? "The FCT has no governorship election." : "INEC has not published a 2027 governorship list for " + st.name + " (off-cycle governorship state; not part of the 6 February 2027 governorship elections)." };
    }
    return { ...base, raceId: "GOV-" + st.code, label: "Governorship · " + st.name + " State", status: "published", note: "INEC final list of governorship candidates (election: 6 February 2027).", source: CANDIDATES.sources.governorship, candidates: c, parties: c.map((x) => x.party) };
  }
  const book = tier === "senate" ? CANDIDATES.senate : CANDIDATES.reps;
  const consList = Object.keys(book[st.code] ?? {});
  if (consList.length === 0) {
    return { ...base, raceId: null, label: (tier === "senate" ? "Senate · " : "House of Reps · ") + st.name, status: "pending", note: "Official INEC Candidate List Pending — INEC's published National Assembly lists page does not include " + st.name + " for this office yet." };
  }
  if (!constituency || !book[st.code][constituency]) {
    return { ...base, raceId: null, label: (tier === "senate" ? "Senate · " : "House of Reps · ") + st.name, status: "select-constituency", note: "Select a " + (tier === "senate" ? "senatorial district" : "federal constituency") + ".", constituencies: consList, source: CANDIDATES.sources[tier] };
  }
  const c = book[st.code][constituency];
  return { ...base, raceId: (tier === "senate" ? "SEN-" : "REP-") + st.code + "-" + constituency, constituency, label: constituency + " · " + (tier === "senate" ? "Senatorial District" : "Federal Constituency"), status: "published", note: "INEC final list of candidates (election: 16 January 2027).", source: CANDIDATES.sources[tier], candidates: c, parties: c.map((x) => x.party), constituencies: consList };
}

export function candidateSummary() {
  const count = (b: Record<string, Record<string, InecCandidate[]>>) => ({
    states: Object.keys(b).length,
    constituencies: Object.values(b).reduce((n, v) => n + Object.keys(v).length, 0),
    candidates: Object.values(b).reduce((n, v) => n + Object.values(v).reduce((m, x) => m + x.length, 0), 0),
  });
  return {
    retrievedAt: CANDIDATES.retrievedAt,
    sources: CANDIDATES.sources,
    presidential: CANDIDATES.presidential.length,
    governorship: { states: Object.keys(CANDIDATES.governorship).length, candidates: Object.values(CANDIDATES.governorship).reduce((n, v) => n + v.length, 0) },
    senate: count(CANDIDATES.senate),
    reps: count(CANDIDATES.reps),
  };
}
