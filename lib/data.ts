// Static reference data: geopolitical zones, states, election tiers and DEMO parties.
// Parties below are FICTIONAL placeholders so the demo stays strictly party-agnostic.
// Replace PARTIES / candidates with INEC-published data before election day.

export type Zone =
  | "North Central"
  | "North East"
  | "North West"
  | "South East"
  | "South South"
  | "South West";

export const ZONES: Zone[] = [
  "North Central",
  "North East",
  "North West",
  "South East",
  "South South",
  "South West",
];

export interface StateInfo {
  code: string;
  name: string;
  capital: string;
  zone: Zone;
  lat: number;
  lng: number;
  /** Tile-map (cartogram) grid position */
  col: number;
  row: number;
}

export const STATES: StateInfo[] = [
  { code: "SO", name: "Sokoto", capital: "Sokoto", zone: "North West", lat: 13.06, lng: 5.24, col: 1, row: 0 },
  { code: "ZA", name: "Zamfara", capital: "Gusau", zone: "North West", lat: 12.16, lng: 6.66, col: 2, row: 0 },
  { code: "KT", name: "Katsina", capital: "Katsina", zone: "North West", lat: 12.99, lng: 7.6, col: 3, row: 0 },
  { code: "KN", name: "Kano", capital: "Kano", zone: "North West", lat: 12.0, lng: 8.52, col: 4, row: 0 },
  { code: "JI", name: "Jigawa", capital: "Dutse", zone: "North West", lat: 11.76, lng: 9.34, col: 5, row: 0 },
  { code: "YO", name: "Yobe", capital: "Damaturu", zone: "North East", lat: 11.75, lng: 11.96, col: 6, row: 0 },
  { code: "BO", name: "Borno", capital: "Maiduguri", zone: "North East", lat: 11.83, lng: 13.15, col: 7, row: 0 },
  { code: "KE", name: "Kebbi", capital: "Birnin Kebbi", zone: "North West", lat: 12.45, lng: 4.2, col: 1, row: 1 },
  { code: "NI", name: "Niger", capital: "Minna", zone: "North Central", lat: 9.61, lng: 6.56, col: 2, row: 1 },
  { code: "KD", name: "Kaduna", capital: "Kaduna", zone: "North West", lat: 10.52, lng: 7.44, col: 3, row: 1 },
  { code: "BA", name: "Bauchi", capital: "Bauchi", zone: "North East", lat: 10.31, lng: 9.84, col: 4, row: 1 },
  { code: "GO", name: "Gombe", capital: "Gombe", zone: "North East", lat: 10.29, lng: 11.17, col: 5, row: 1 },
  { code: "AD", name: "Adamawa", capital: "Yola", zone: "North East", lat: 9.2, lng: 12.48, col: 6, row: 1 },
  { code: "OY", name: "Oyo", capital: "Ibadan", zone: "South West", lat: 7.38, lng: 3.95, col: 0, row: 2 },
  { code: "KW", name: "Kwara", capital: "Ilorin", zone: "North Central", lat: 8.5, lng: 4.55, col: 1, row: 2 },
  { code: "FC", name: "FCT Abuja", capital: "Abuja", zone: "North Central", lat: 9.06, lng: 7.49, col: 2, row: 2 },
  { code: "NA", name: "Nasarawa", capital: "Lafia", zone: "North Central", lat: 8.49, lng: 8.52, col: 3, row: 2 },
  { code: "PL", name: "Plateau", capital: "Jos", zone: "North Central", lat: 9.9, lng: 8.86, col: 4, row: 2 },
  { code: "TA", name: "Taraba", capital: "Jalingo", zone: "North East", lat: 8.89, lng: 11.36, col: 5, row: 2 },
  { code: "OG", name: "Ogun", capital: "Abeokuta", zone: "South West", lat: 7.15, lng: 3.35, col: 0, row: 3 },
  { code: "OS", name: "Osun", capital: "Osogbo", zone: "South West", lat: 7.77, lng: 4.56, col: 1, row: 3 },
  { code: "EK", name: "Ekiti", capital: "Ado-Ekiti", zone: "South West", lat: 7.62, lng: 5.22, col: 2, row: 3 },
  { code: "KO", name: "Kogi", capital: "Lokoja", zone: "North Central", lat: 7.8, lng: 6.74, col: 3, row: 3 },
  { code: "BE", name: "Benue", capital: "Makurdi", zone: "North Central", lat: 7.73, lng: 8.54, col: 4, row: 3 },
  { code: "LA", name: "Lagos", capital: "Ikeja", zone: "South West", lat: 6.6, lng: 3.35, col: 0, row: 4 },
  { code: "ON", name: "Ondo", capital: "Akure", zone: "South West", lat: 7.25, lng: 5.19, col: 1, row: 4 },
  { code: "ED", name: "Edo", capital: "Benin City", zone: "South South", lat: 6.34, lng: 5.62, col: 2, row: 4 },
  { code: "EN", name: "Enugu", capital: "Enugu", zone: "South East", lat: 6.45, lng: 7.51, col: 3, row: 4 },
  { code: "EB", name: "Ebonyi", capital: "Abakaliki", zone: "South East", lat: 6.32, lng: 8.11, col: 4, row: 4 },
  { code: "CR", name: "Cross River", capital: "Calabar", zone: "South South", lat: 4.95, lng: 8.32, col: 5, row: 4 },
  { code: "DE", name: "Delta", capital: "Asaba", zone: "South South", lat: 6.2, lng: 6.73, col: 1, row: 5 },
  { code: "AN", name: "Anambra", capital: "Awka", zone: "South East", lat: 6.21, lng: 7.07, col: 2, row: 5 },
  { code: "IM", name: "Imo", capital: "Owerri", zone: "South East", lat: 5.48, lng: 7.03, col: 3, row: 5 },
  { code: "AB", name: "Abia", capital: "Umuahia", zone: "South East", lat: 5.53, lng: 7.49, col: 4, row: 5 },
  { code: "AK", name: "Akwa Ibom", capital: "Uyo", zone: "South South", lat: 5.04, lng: 7.91, col: 5, row: 5 },
  { code: "BY", name: "Bayelsa", capital: "Yenagoa", zone: "South South", lat: 4.92, lng: 6.26, col: 2, row: 6 },
  { code: "RI", name: "Rivers", capital: "Port Harcourt", zone: "South South", lat: 4.82, lng: 7.03, col: 3, row: 6 },
];

export const STATE_BY_CODE: Record<string, StateInfo> = Object.fromEntries(
  STATES.map((s) => [s.code, s]),
);

export type TierId = "presidential" | "governorship" | "senate" | "reps" | "councillorship";

export interface TierInfo {
  id: TierId;
  label: string;
  short: string;
  scope: string;
}

export const TIERS: TierInfo[] = [
  { id: "presidential", label: "Presidential", short: "President", scope: "Nationwide" },
  { id: "governorship", label: "Governorship", short: "Governor", scope: "Per state" },
  { id: "senate", label: "Senate", short: "Senate", scope: "Senatorial district" },
  { id: "reps", label: "House of Representatives", short: "House of Reps", scope: "Federal constituency" },
  { id: "councillorship", label: "Councillorship", short: "Councillor", scope: "Ward" },
];

export const TIER_IDS: TierId[] = TIERS.map((t) => t.id);

export function isTier(v: unknown): v is TierId {
  return typeof v === "string" && (TIER_IDS as string[]).includes(v);
}

export interface Party {
  id: string;
  short: string;
  name: string;
  color: string;
}

// FICTIONAL demo parties (illustrative only).
export const PARTIES: Party[] = [
  { id: "dpa", short: "DPA", name: "Demo Party A", color: "#0d9488" },
  { id: "dpb", short: "DPB", name: "Demo Party B", color: "#4f46e5" },
  { id: "dpc", short: "DPC", name: "Demo Party C", color: "#d97706" },
  { id: "dpd", short: "DPD", name: "Demo Party D", color: "#e11d48" },
  { id: "dpe", short: "DPE", name: "Demo Party E", color: "#7c3aed" },
];

export const PARTY_IDS = PARTIES.map((p) => p.id);
export const PARTY_BY_ID: Record<string, Party> = Object.fromEntries(PARTIES.map((p) => [p.id, p]));
