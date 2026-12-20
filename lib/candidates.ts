// Official INEC final lists of candidates for the 2027 general elections,
// parsed from the PDFs published on inecnigeria.org (see data/inec/candidates.json "sources").
import assemblyFile from "@/data/inec/assembly.json";
import candidatesFile from "@/data/inec/candidates.json";
import { PARTIES, PARTY_BY_ID, PARTY_IDS, STATE_BY_CODE, titleCase, type TierId } from "./data";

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
  bio?: string;
  bioSource?: string;
  runningMate?: string;
  runningMateAge?: string;
  runningMateGender?: string;
  runningMateBio?: string;
  portrait?: Portrait;
  runningMatePortrait?: Portrait;
  isSlate?: boolean;
  constituencyLabel?: string;
  seatsCount?: number;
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

export interface AssemblyStateMeta {
  chamber: string;
  seats: number;
  lgas: number;
  constituencyAreas: string[];
  electionDate: string;
}

interface AssemblyFile {
  source: string;
  electionDate: string;
  totalSeats: number;
  states: Record<string, AssemblyStateMeta>;
}

export const CANDIDATES = candidatesFile as unknown as CandidatesFile;
export const ASSEMBLY = assemblyFile as unknown as AssemblyFile;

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

export function buildCandidateBio(c: InecCandidate, contextLabel: string): string {
  if (c.bio && c.bio.trim().length > 0) return c.bio;
  const p = PARTY_BY_ID[c.party];
  const partyDesc = p ? `${p.name} (${c.party})` : c.party;
  if (!c.name) {
    return `${partyDesc} ballot slot for ${contextLabel} is pending court order on the INEC final register.`;
  }
  const bits = [`${titleCase(c.name)} is the ${partyDesc} nominee for ${contextLabel} on INEC's 2027 register.`];
  if (c.age || c.gender) {
    const d = [c.age ? `aged ${c.age}` : null, c.gender === "F" ? "female" : c.gender === "M" ? "male" : null]
      .filter(Boolean)
      .join(", ");
    if (d) bits.push(`INEC filing details: ${d}.`);
  }
  if (c.runningMate) bits.push(`Running mate: ${titleCase(c.runningMate)}.`);
  if (p?.chairman) bits.push(`National party chair: ${titleCase(p.chairman)}.`);
  return bits.join(" ");
}

export function assemblyStateSlates(stateCode?: string | null, constituency?: string | null): InecCandidate[] {
  const st = stateCode ? STATE_BY_CODE[stateCode] : undefined;
  const meta = stateCode ? ASSEMBLY.states[stateCode] : undefined;
  const chamberLabel = meta?.chamber ?? (st ? `${st.name} State House of Assembly` : "36 State Houses of Assembly");
  const seatCount = meta?.seats ?? ASSEMBLY.totalSeats;
  const areaLabel = constituency ? `${titleCase(constituency)} Constituency · ${st?.name ?? ""}` : chamberLabel;

  return PARTIES.map((p) => ({
    party: p.acronym,
    name: `${p.name} (${p.acronym})`,
    age: "",
    gender: "",
    remarks: "INEC-registered party slate · Assembly ballot active",
    isSlate: true,
    constituencyLabel: areaLabel,
    seatsCount: seatCount,
    bioSource: "INEC Register & Assembly Directory",
    bio: `${p.name} (${p.acronym}) is an INEC-registered political party contesting seats in the ${areaLabel} (${seatCount} ${
      meta ? "state assembly seats" : "total constituencies nationwide"
    }; election: 6 Feb 2027). National Chairman: ${titleCase(p.chairman)}; National Secretary: ${titleCase(
      p.secretary,
    )}. Headquarters: ${p.address.replace(/\.+$/, "")}. Individual state-constituency candidate names are populated as INEC publishes state-level schedules.`,
  }));
}

export function constituenciesFor(tier: TierId, stateCode: string): string[] {
  if (tier === "senate") return Object.keys(CANDIDATES.senate[stateCode] ?? {});
  if (tier === "reps") return Object.keys(CANDIDATES.reps[stateCode] ?? {});
  if (tier === "assembly") return ASSEMBLY.states[stateCode]?.constituencyAreas ?? [];
  return [];
}

export function raceFor(tier: TierId, stateCode?: string | null, constituency?: string | null): Race {
  const st = stateCode ? STATE_BY_CODE[stateCode] : undefined;
  const base = {
    tier,
    stateCode: st?.code ?? null,
    constituency: null as string | null,
    constituencies: [] as string[],
    candidates: [] as InecCandidate[],
    parties: [] as string[],
    source: null as string | null,
  };

  if (tier === "presidential") {
    const c = CANDIDATES.presidential;
    return {
      ...base,
      stateCode: null,
      raceId: "PRES-NG",
      label: "Presidential · Federal Republic of Nigeria",
      status: "published",
      note: "INEC final list of presidential candidates (election: 16 January 2027).",
      source: CANDIDATES.sources.presidential,
      candidates: c,
      parties: c.map((x) => x.party),
    };
  }

  if (tier === "councillorship") {
    return {
      ...base,
      raceId: st ? "LG-" + st.code : null,
      label: "Councillorship" + (st ? " · " + st.name : ""),
      status: "siec",
      note: "Local government (councillorship) elections are conducted by State Independent Electoral Commissions (SIECs), not INEC. Official candidate lists pending from the SIEC.",
      parties: [...PARTY_IDS],
    };
  }

  if (tier === "assembly") {
    if (!st) {
      const slates = assemblyStateSlates(null, null);
      return {
        ...base,
        raceId: "HOA-NG",
        label: "State House of Assembly · 36 States (993 seats)",
        status: "published",
        note: "993 State House of Assembly constituencies across 36 states (election: 6 February 2027; FCT has no State Assembly). All 22 INEC-registered party ballots and state seat profiles are loaded.",
        source: ASSEMBLY.source,
        parties: [...PARTY_IDS],
        candidates: slates,
      };
    }
    if (st.code === "FC") {
      return {
        ...base,
        raceId: null,
        label: "State House of Assembly · FCT Abuja",
        status: "none",
        note: "The Federal Capital Territory (FCT) has no State House of Assembly.",
      };
    }
    const meta = ASSEMBLY.states[st.code];
    const consList = meta?.constituencyAreas ?? [];
    const activeConstituency = constituency && consList.includes(constituency) ? constituency : null;
    const slates = assemblyStateSlates(st.code, activeConstituency);
    return {
      ...base,
      raceId: "HOA-" + st.code + (activeConstituency ? "-" + activeConstituency : ""),
      constituency: activeConstituency,
      constituencies: consList,
      label: (activeConstituency ? titleCase(activeConstituency) + " · " : "") + (meta?.chamber ?? st.name + " State House of Assembly"),
      status: "published",
      note: `${meta?.seats ?? 24} state assembly seats across ${meta?.lgas ?? 0} LGAs in ${st.name} State (election: 6 February 2027, conducted by INEC). All ${slates.length} INEC-registered party assembly tickets loaded.`,
      source: ASSEMBLY.source,
      parties: [...PARTY_IDS],
      candidates: slates,
    };
  }

  if (!st) {
    return {
      ...base,
      raceId: null,
      label: "Select a state",
      status: "select-state",
      note: "Select a state to see its official INEC candidates.",
    };
  }

  if (tier === "governorship") {
    const c = CANDIDATES.governorship[st.code];
    if (!c) {
      return {
        ...base,
        raceId: null,
        label: "Governorship · " + st.name,
        status: "none",
        note:
          st.code === "FC"
            ? "The FCT has no governorship election."
            : "INEC has not published a 2027 governorship list for " +
              st.name +
              " (off-cycle governorship state; not part of the 6 February 2027 governorship elections).",
      };
    }
    return {
      ...base,
      raceId: "GOV-" + st.code,
      label: "Governorship · " + st.name + " State",
      status: "published",
      note: "INEC final list of governorship candidates (election: 6 February 2027).",
      source: CANDIDATES.sources.governorship,
      candidates: c,
      parties: c.map((x) => x.party),
    };
  }

  const book = tier === "senate" ? CANDIDATES.senate : CANDIDATES.reps;
  const consList = Object.keys(book[st.code] ?? {});
  if (consList.length === 0) {
    return {
      ...base,
      raceId: tier === "reps" ? "REP-" + st.code : "SEN-" + st.code,
      label: (tier === "senate" ? "Senate · " : "House of Reps · ") + st.name,
      status: "pending",
      note:
        "Official INEC Candidate List Pending — " +
        (tier === "reps" && st.code === "NI"
          ? "Niger State's 10 federal constituencies are not yet included in the bundled INEC National Assembly list. Party vote reporting is enabled."
          : "INEC's published National Assembly lists page does not include " + st.name + " for this office yet."),
      parties: [...PARTY_IDS],
    };
  }
  if (!constituency || !book[st.code][constituency]) {
    return {
      ...base,
      raceId: null,
      label: (tier === "senate" ? "Senate · " : "House of Reps · ") + st.name,
      status: "select-constituency",
      note: "Select a " + (tier === "senate" ? "senatorial district" : "federal constituency") + ".",
      constituencies: consList,
      source: CANDIDATES.sources[tier],
    };
  }
  const c = book[st.code][constituency];
  return {
    ...base,
    raceId: (tier === "senate" ? "SEN-" : "REP-") + st.code + "-" + constituency,
    constituency,
    label: constituency + " · " + (tier === "senate" ? "Senatorial District" : "Federal Constituency"),
    status: "published",
    note: "INEC final list of candidates (election: 16 January 2027).",
    source: CANDIDATES.sources[tier],
    candidates: c,
    parties: c.map((x) => x.party),
    constituencies: consList,
  };
}

export interface DirectoryEntry {
  id: string;
  tier: "presidential" | "governorship" | "senate" | "reps" | "assembly";
  stateCode: string | null;
  stateName: string;
  constituency?: string | null;
  raceLabel: string;
  candidate: InecCandidate;
}

export type DirectoryTierFilter = DirectoryEntry["tier"] | "all";

export function getCandidateDirectory(tierFilter?: DirectoryTierFilter, stateCode?: string | null): DirectoryEntry[] {
  const out: DirectoryEntry[] = [];
  if (!tierFilter || tierFilter === "all" || tierFilter === "presidential") {
    for (const c of CANDIDATES.presidential) {
      out.push({
        id: `PRES-${c.party}-${c.name || "CO"}`,
        tier: "presidential",
        stateCode: null,
        stateName: "Nationwide",
        constituency: null,
        raceLabel: "Presidential · Federal Republic of Nigeria",
        candidate: c,
      });
    }
  }
  if (!tierFilter || tierFilter === "all" || tierFilter === "governorship") {
    const codes = stateCode ? (CANDIDATES.governorship[stateCode] ? [stateCode] : []) : Object.keys(CANDIDATES.governorship);
    for (const sc of codes.sort((a, b) => (STATE_BY_CODE[a]?.name ?? a).localeCompare(STATE_BY_CODE[b]?.name ?? b))) {
      const stName = STATE_BY_CODE[sc]?.name ?? sc;
      for (const c of CANDIDATES.governorship[sc] ?? []) {
        out.push({
          id: `GOV-${sc}-${c.party}-${c.name || "CO"}`,
          tier: "governorship",
          stateCode: sc,
          stateName: stName,
          constituency: null,
          raceLabel: `Governorship · ${stName} State`,
          candidate: c,
        });
      }
    }
  }
  if (!tierFilter || tierFilter === "all" || tierFilter === "senate") {
    const codes = stateCode ? (CANDIDATES.senate[stateCode] ? [stateCode] : []) : Object.keys(CANDIDATES.senate);
    for (const sc of codes.sort((a, b) => (STATE_BY_CODE[a]?.name ?? a).localeCompare(STATE_BY_CODE[b]?.name ?? b))) {
      const stName = STATE_BY_CODE[sc]?.name ?? sc;
      const districts = CANDIDATES.senate[sc] ?? {};
      for (const dist of Object.keys(districts).sort((a, b) => a.localeCompare(b))) {
        const distLabel = titleCase(dist);
        for (const c of districts[dist] ?? []) {
          out.push({
            id: `SEN-${sc}-${dist}-${c.party}-${c.name || "CO"}`,
            tier: "senate",
            stateCode: sc,
            stateName: stName,
            constituency: dist,
            raceLabel: `${distLabel} · Senatorial District (${stName})`,
            candidate: c.constituencyLabel ? c : { ...c, constituencyLabel: distLabel },
          });
        }
      }
    }
  }
  if (!tierFilter || tierFilter === "all" || tierFilter === "reps") {
    const codes = stateCode ? (CANDIDATES.reps[stateCode] ? [stateCode] : []) : Object.keys(CANDIDATES.reps);
    for (const sc of codes.sort((a, b) => (STATE_BY_CODE[a]?.name ?? a).localeCompare(STATE_BY_CODE[b]?.name ?? b))) {
      const stName = STATE_BY_CODE[sc]?.name ?? sc;
      const consMap = CANDIDATES.reps[sc] ?? {};
      for (const cons of Object.keys(consMap).sort((a, b) => a.localeCompare(b))) {
        const consLabel = titleCase(cons);
        for (const c of consMap[cons] ?? []) {
          out.push({
            id: `REP-${sc}-${cons}-${c.party}-${c.name || "CO"}`,
            tier: "reps",
            stateCode: sc,
            stateName: stName,
            constituency: cons,
            raceLabel: `${consLabel} · Federal Constituency (${stName})`,
            candidate: c.constituencyLabel ? c : { ...c, constituencyLabel: consLabel },
          });
        }
      }
    }
  }
  if (!tierFilter || tierFilter === "all" || tierFilter === "assembly") {
    if (stateCode && stateCode !== "FC" && ASSEMBLY.states[stateCode]) {
      const stName = STATE_BY_CODE[stateCode]?.name ?? stateCode;
      for (const c of assemblyStateSlates(stateCode, null)) {
        out.push({
          id: `HOA-${stateCode}-${c.party}`,
          tier: "assembly",
          stateCode,
          stateName: stName,
          constituency: null,
          raceLabel: ASSEMBLY.states[stateCode].chamber,
          candidate: c,
        });
      }
    } else if (!stateCode || stateCode !== "FC") {
      for (const c of assemblyStateSlates(null, null)) {
        out.push({
          id: `HOA-NG-${c.party}`,
          tier: "assembly",
          stateCode: null,
          stateName: "36 States (993 Seats)",
          constituency: null,
          raceLabel: "State House of Assembly · Nationwide",
          candidate: c,
        });
      }
    }
  }
  return out;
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
    governorship: {
      states: Object.keys(CANDIDATES.governorship).length,
      candidates: Object.values(CANDIDATES.governorship).reduce((n, v) => n + v.length, 0),
    },
    senate: count(CANDIDATES.senate),
    reps: count(CANDIDATES.reps),
    assembly: {
      states: Object.keys(ASSEMBLY.states).length,
      constituencies: ASSEMBLY.totalSeats,
      parties: PARTY_IDS.length,
    },
  };
}
