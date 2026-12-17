// Constitutional spread rules (1999 Constitution, ss. 134 & 179).
// Presidential: plurality + >= 25% of votes in at least two-thirds of the 36 states + FCT (24 of 37).
// Governorship: plurality + >= 25% of votes in at least two-thirds of the state's LGAs.
export const SPREAD_SHARE = 0.25;
export const PRESIDENTIAL_UNITS = 37;
export const PRESIDENTIAL_THRESHOLD = 24;
export const governorshipThreshold = (lgas: number) => Math.ceil((2 / 3) * lgas);

export interface SpreadUnitInput { code: string; name: string; votes: Record<string, number> }
export interface SpreadUnit { code: string; name: string; totalValid: number; leader: string | null; shares: Record<string, number> }
export interface SpreadCandidate { party: string; units: number; unitCodes: string[]; votes: number; share: number; meetsSpread: boolean; plurality: boolean }
export interface Spread {
  kind: "presidential" | "governorship";
  scopeName: string;
  stateCode: string | null;
  units: number;
  unitLabel: "states + FCT" | "LGAs";
  threshold: number;
  reportingUnits: number;
  totalValid: number;
  candidates: SpreadCandidate[];
  perUnit: SpreadUnit[];
  /** A party with plurality AND spread, or null. */
  projectedWinner: string | null;
}

export function computeSpread(kind: Spread["kind"], scopeName: string, stateCode: string | null, units: SpreadUnitInput[], threshold: number, parties: string[]): Spread {
  const perUnit: SpreadUnit[] = units.map((u) => {
    const totalValid = Object.values(u.votes).reduce((a, b) => a + b, 0);
    const shares: Record<string, number> = {};
    let leader: string | null = null;
    let best = 0;
    for (const [p, v] of Object.entries(u.votes)) {
      shares[p] = totalValid ? v / totalValid : 0;
      if (v > best) { best = v; leader = p; }
    }
    return { code: u.code, name: u.name, totalValid, leader, shares };
  });
  const totalValid = perUnit.reduce((n, u) => n + u.totalValid, 0);
  const votesBy: Record<string, number> = {};
  for (const u of units) for (const [p, v] of Object.entries(u.votes)) votesBy[p] = (votesBy[p] ?? 0) + v;
  const set = new Set([...parties, ...Object.keys(votesBy)]);
  let top: string | null = null;
  let topV = 0;
  for (const p of set) if ((votesBy[p] ?? 0) > topV) { topV = votesBy[p]; top = p; }
  const candidates: SpreadCandidate[] = [...set].map((party) => {
    const unitCodes = perUnit.filter((u) => u.totalValid > 0 && (u.shares[party] ?? 0) >= SPREAD_SHARE).map((u) => u.code);
    const votes = votesBy[party] ?? 0;
    return { party, units: unitCodes.length, unitCodes, votes, share: totalValid ? votes / totalValid : 0, meetsSpread: unitCodes.length >= threshold, plurality: top === party && topV > 0 };
  }).sort((a, b) => b.units - a.units || b.votes - a.votes);
  const winner = candidates.find((c) => c.plurality && c.meetsSpread)?.party ?? null;
  return {
    kind, scopeName, stateCode,
    units: units.length,
    unitLabel: kind === "presidential" ? "states + FCT" : "LGAs",
    threshold,
    reportingUnits: perUnit.filter((u) => u.totalValid > 0).length,
    totalValid,
    candidates,
    perUnit,
    projectedWinner: winner,
  };
}
