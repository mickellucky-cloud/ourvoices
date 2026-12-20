// Static reference data: geopolitical zones, states (with INEC state numbers),
// election tiers and the OFFICIAL INEC register of political parties.
import partiesFile from "@/data/inec/parties.json";

export type Zone = "North Central" | "North East" | "North West" | "South East" | "South South" | "South West";

export const ZONES: Zone[] = ["North Central", "North East", "North West", "South East", "South South", "South West"];

export interface StateInfo {
  code: string;
  inecId: number;
  name: string;
  capital: string;
  zone: Zone;
  lat: number;
  lng: number;
}

export const STATES: StateInfo[] = [
  { code: "AB", inecId: 1, name: "Abia", capital: "Umuahia", zone: "South East", lat: 5.53, lng: 7.49 },
  { code: "AD", inecId: 2, name: "Adamawa", capital: "Yola", zone: "North East", lat: 9.2, lng: 12.48 },
  { code: "AK", inecId: 3, name: "Akwa Ibom", capital: "Uyo", zone: "South South", lat: 5.04, lng: 7.91 },
  { code: "AN", inecId: 4, name: "Anambra", capital: "Awka", zone: "South East", lat: 6.21, lng: 7.07 },
  { code: "BA", inecId: 5, name: "Bauchi", capital: "Bauchi", zone: "North East", lat: 10.31, lng: 9.84 },
  { code: "BY", inecId: 6, name: "Bayelsa", capital: "Yenagoa", zone: "South South", lat: 4.92, lng: 6.26 },
  { code: "BE", inecId: 7, name: "Benue", capital: "Makurdi", zone: "North Central", lat: 7.73, lng: 8.54 },
  { code: "BO", inecId: 8, name: "Borno", capital: "Maiduguri", zone: "North East", lat: 11.83, lng: 13.15 },
  { code: "CR", inecId: 9, name: "Cross River", capital: "Calabar", zone: "South South", lat: 4.95, lng: 8.32 },
  { code: "DE", inecId: 10, name: "Delta", capital: "Asaba", zone: "South South", lat: 6.2, lng: 6.73 },
  { code: "EB", inecId: 11, name: "Ebonyi", capital: "Abakaliki", zone: "South East", lat: 6.32, lng: 8.11 },
  { code: "ED", inecId: 12, name: "Edo", capital: "Benin City", zone: "South South", lat: 6.34, lng: 5.62 },
  { code: "EK", inecId: 13, name: "Ekiti", capital: "Ado-Ekiti", zone: "South West", lat: 7.62, lng: 5.22 },
  { code: "EN", inecId: 14, name: "Enugu", capital: "Enugu", zone: "South East", lat: 6.45, lng: 7.51 },
  { code: "FC", inecId: 15, name: "FCT Abuja", capital: "Abuja", zone: "North Central", lat: 9.06, lng: 7.49 },
  { code: "GO", inecId: 16, name: "Gombe", capital: "Gombe", zone: "North East", lat: 10.29, lng: 11.17 },
  { code: "IM", inecId: 17, name: "Imo", capital: "Owerri", zone: "South East", lat: 5.48, lng: 7.03 },
  { code: "JI", inecId: 18, name: "Jigawa", capital: "Dutse", zone: "North West", lat: 11.76, lng: 9.34 },
  { code: "KD", inecId: 19, name: "Kaduna", capital: "Kaduna", zone: "North West", lat: 10.52, lng: 7.44 },
  { code: "KN", inecId: 20, name: "Kano", capital: "Kano", zone: "North West", lat: 12.0, lng: 8.52 },
  { code: "KT", inecId: 21, name: "Katsina", capital: "Katsina", zone: "North West", lat: 12.99, lng: 7.6 },
  { code: "KE", inecId: 22, name: "Kebbi", capital: "Birnin Kebbi", zone: "North West", lat: 12.45, lng: 4.2 },
  { code: "KO", inecId: 23, name: "Kogi", capital: "Lokoja", zone: "North Central", lat: 7.8, lng: 6.74 },
  { code: "KW", inecId: 24, name: "Kwara", capital: "Ilorin", zone: "North Central", lat: 8.5, lng: 4.55 },
  { code: "LA", inecId: 25, name: "Lagos", capital: "Ikeja", zone: "South West", lat: 6.6, lng: 3.35 },
  { code: "NA", inecId: 26, name: "Nasarawa", capital: "Lafia", zone: "North Central", lat: 8.49, lng: 8.52 },
  { code: "NI", inecId: 27, name: "Niger", capital: "Minna", zone: "North Central", lat: 9.61, lng: 6.56 },
  { code: "OG", inecId: 28, name: "Ogun", capital: "Abeokuta", zone: "South West", lat: 7.15, lng: 3.35 },
  { code: "ON", inecId: 29, name: "Ondo", capital: "Akure", zone: "South West", lat: 7.25, lng: 5.19 },
  { code: "OS", inecId: 30, name: "Osun", capital: "Osogbo", zone: "South West", lat: 7.77, lng: 4.56 },
  { code: "OY", inecId: 31, name: "Oyo", capital: "Ibadan", zone: "South West", lat: 7.38, lng: 3.95 },
  { code: "PL", inecId: 32, name: "Plateau", capital: "Jos", zone: "North Central", lat: 9.9, lng: 8.86 },
  { code: "RI", inecId: 33, name: "Rivers", capital: "Port Harcourt", zone: "South South", lat: 4.82, lng: 7.03 },
  { code: "SO", inecId: 34, name: "Sokoto", capital: "Sokoto", zone: "North West", lat: 13.06, lng: 5.24 },
  { code: "TA", inecId: 35, name: "Taraba", capital: "Jalingo", zone: "North East", lat: 8.89, lng: 11.36 },
  { code: "YO", inecId: 36, name: "Yobe", capital: "Damaturu", zone: "North East", lat: 11.75, lng: 11.96 },
  { code: "ZA", inecId: 37, name: "Zamfara", capital: "Gusau", zone: "North West", lat: 12.16, lng: 6.66 },
];

export const STATE_BY_CODE: Record<string, StateInfo> = Object.fromEntries(STATES.map((s) => [s.code, s]));
export const STATE_BY_INEC_ID: Record<number, StateInfo> = Object.fromEntries(STATES.map((s) => [s.inecId, s]));

export type TierId = "presidential" | "governorship" | "senate" | "reps" | "assembly" | "councillorship";

export interface TierInfo {
  id: TierId;
  label: string;
  short: string;
  scope: string;
  electionDate: string | null;
  conductedBy: string;
}

export const TIERS: TierInfo[] = [
  { id: "presidential", label: "Presidential", short: "President", scope: "Nationwide", electionDate: "2027-01-16", conductedBy: "INEC" },
  { id: "governorship", label: "Governorship", short: "Governor", scope: "Per state", electionDate: "2027-02-06", conductedBy: "INEC" },
  { id: "senate", label: "Senate", short: "Senate", scope: "Senatorial district", electionDate: "2027-01-16", conductedBy: "INEC" },
  { id: "reps", label: "House of Representatives", short: "House of Reps", scope: "Federal constituency", electionDate: "2027-01-16", conductedBy: "INEC" },
  { id: "assembly", label: "State House of Assembly", short: "State Assembly", scope: "State constituency", electionDate: "2027-02-06", conductedBy: "INEC" },
  { id: "councillorship", label: "Councillorship", short: "Councillor", scope: "Ward (LGA elections)", electionDate: null, conductedBy: "State Independent Electoral Commissions (SIECs)" },
];

export const TIER_IDS: TierId[] = TIERS.map((t) => t.id);
export function isTier(v: unknown): v is TierId {
  return typeof v === "string" && (TIER_IDS as string[]).includes(v);
}

export interface Party {
  acronym: string;
  name: string;
  chairman: string;
  secretary: string;
  address: string;
  inecProfile: string;
  logo: string;
  logoSource: string;
  /** Chart colour for this app's visualisations only (not an official party colour). */
  color: string;
}

/**
 * Broadcast chart colour per INEC-registered party (for high-contrast visualisations on dark surfaces).
 * Derived from each party's primary visual identity while keeping major contenders distinct.
 */
export const PARTY_COLORS: Record<string, string> = {
  APC: "#0ea5e9",  // Sky blue (All Progressives Congress)
  PDP: "#ef4444",  // Broadcast red (Peoples Democratic Party)
  NDC: "#10b981",  // Emerald green (Nigeria Democratic Congress)
  ADC: "#f59e0b",  // Amber gold (African Democratic Congress)
  LP: "#22c55e",   // Bright green (Labour Party)
  NNPP: "#3b82f6", // Royal blue (New Nigeria Peoples Party)
  APGA: "#84cc16", // Lime green (All Progressives Grand Alliance)
  SDP: "#f97316",  // Orange (Social Democratic Party)
  APM: "#a855f7",  // Violet (Allied Peoples Movement)
  AAC: "#f43f5e",  // Crimson rose (African Action Congress)
  YPP: "#06b6d4",  // Cyan (Young Progressives Party)
  PRP: "#ec4899",  // Magenta (Peoples Redemption Party)
  ZLP: "#eab308",  // Yellow (Zenith Labour Party)
  ADP: "#6366f1",  // Indigo (Action Democratic Party)
  AA: "#14b8a6",   // Teal (Action Alliance)
  APP: "#fb7185",  // Coral (Action Peoples Party)
  BP: "#8b5cf6",   // Purple (Boot Party)
  DLA: "#38bdf8",  // Light sky (Democratic Leadership Alliance)
  NDP: "#2dd4bf",  // Turquoise (National Democratic Party)
  NRM: "#c084fc",  // Lavender (National Rescue Movement)
  YP: "#fbbf24",   // Gold (Youth Party)
  A: "#94a3b8",    // Slate (Accord)
};

const FALLBACK_COLORS = [
  "#10b981", "#38bdf8", "#f59e0b", "#f43f5e", "#a78bfa", "#22d3ee", "#84cc16", "#fb7185",
];

export const PARTIES_SOURCE = { url: partiesFile.source, retrievedAt: partiesFile.retrievedAt };
export const PARTIES: Party[] = partiesFile.parties.map((p, i) => ({
  ...p,
  color: PARTY_COLORS[p.acronym] ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length],
}));
export const PARTY_IDS = PARTIES.map((p) => p.acronym);
export const PARTY_BY_ID: Record<string, Party> = Object.fromEntries(PARTIES.map((p) => [p.acronym, p]));

/** "TINUBU BOLA AHMED" -> "Tinubu Bola Ahmed" (INEC lists names in upper case). */
export function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/(^|[\s\-/'(.])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
}
