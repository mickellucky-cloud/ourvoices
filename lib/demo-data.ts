// Synthetic Demo Mode dataset (100% client-side, never written to Firestore).
// Uses real INEC polling unit codes & names so inspector drawers and links work seamlessly.
import type { StoredExitSurvey, StoredPulse, StoredSubmission } from "./aggregate";

function ec8aPreview(puCode: string, state: string, rows: [string, number][], badge: string): string {
  const rowSvg = rows
    .slice(0, 5)
    .map(
      ([p, v], i) =>
        `<g transform="translate(24,${112 + i * 24})"><rect x="0" y="0" width="352" height="20" rx="4" fill="${i % 2 ? "#f8fafc" : "#eef2f6"}"/><text x="10" y="14" font-family="ui-monospace,monospace" font-size="11" font-weight="700" fill="#0f172a">${p}</text><text x="342" y="14" text-anchor="end" font-family="ui-monospace,monospace" font-size="11" font-weight="700" fill="#0f172a">${v}</text></g>`,
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="250" viewBox="0 0 400 250">
    <rect width="400" height="250" fill="#f1f5f9"/>
    <rect x="12" y="12" width="376" height="226" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="12" y="12" width="376" height="50" rx="10" fill="#0f172a"/>
    <text x="24" y="34" font-family="sans-serif" font-size="12" font-weight="700" fill="#34d399">FORM EC8A · DEMO PREVIEW SHEET</text>
    <text x="24" y="51" font-family="ui-monospace,monospace" font-size="10" fill="#cbd5e1">${state} · PU ${puCode}</text>
    <rect x="292" y="24" width="84" height="24" rx="12" fill="#f59e0b"/>
    <text x="334" y="40" text-anchor="middle" font-family="sans-serif" font-size="9.5" font-weight="700" fill="#0f172a">${badge}</text>
    <text x="24" y="96" font-family="sans-serif" font-size="10" font-weight="700" fill="#64748b">PARTY</text>
    <text x="366" y="96" text-anchor="end" font-family="sans-serif" font-size="10" font-weight="700" fill="#64748b">VOTES</text>
    ${rowSvg}
  </svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

const BASE_TIME = Date.UTC(2026, 11, 18, 15, 20, 0);
const watMs = (hour: number, min = 0) => Date.UTC(2026, 11, 18, hour - 1, min, 0);

function makeVerifiedCluster(
  prefix: string,
  pu: { code: string; name: string; stateCode: string; stateName: string; lgaCode: string; lgaName: string; wardCode: string; wardName: string },
  votes: Record<string, number>,
  accredited: number,
  rejected: number,
  offsetMin: number,
  badge = "VERIFIED",
): StoredSubmission[] {
  const valid = Object.values(votes).reduce((a, b) => a + b, 0);
  const rows = Object.entries(votes).sort((a, b) => b[1] - a[1]);
  const thumb = ec8aPreview(pu.code, pu.stateName, rows, badge);
  return [0, 1, 2].map((i) => ({
    id: `demo_${prefix}_${i}`,
    puId: pu.code,
    puName: pu.name,
    stateCode: pu.stateCode,
    stateName: pu.stateName,
    lgaCode: pu.lgaCode,
    lgaName: pu.lgaName,
    wardCode: pu.wardCode,
    wardName: pu.wardName,
    tier: "presidential",
    race: "PRES-NG",
    userId: `demo-user-${prefix}-${i}`,
    citizenTag: `Demo #${prefix}${i}a9`,
    votes,
    accredited,
    valid,
    rejected,
    hasVideo: i < 2,
    hasPhoto: true,
    videoSeconds: i < 2 ? 11 + i : null,
    gpsMatch: true,
    gpsDistanceKm: 0.08 + i * 0.06,
    weight: i < 2 ? 100 : 55,
    photoThumb: thumb,
    videoThumb: i < 2 ? thumb : null,
    photoHash: `d000${prefix}${i}9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d`,
    videoHash: i < 2 ? `e000${prefix}${i}1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d` : null,
    publicVisibility: true,
    resolvedStatus: "open",
    telegramVerified: i === 0,
    seeded: true,
    demo: true,
    createdAt: BASE_TIME - (offsetMin + i * 4) * 60_000,
    ocrTallies: i === 0 ? votes : null,
    ocrConfidence: i === 0 ? 94 : null,
    ocrMismatch: false,
    ocrMismatches: [],
  }));
}

export function getDemoSubmissions(): StoredSubmission[] {
  const lagos = { code: "25/01/01/001", name: "ST. JOSEPH SECONDARY SCHOOL, MANGORO", stateCode: "LA", stateName: "Lagos", lgaCode: "01", lgaName: "AGEGE", wardCode: "01", wardName: "ISALE/IDIMANGORO" };
  const fct = { code: "15/01/01/001", name: "UNG. MAIKANO/KOFAR MAI UNGUWA I", stateCode: "FC", stateName: "FCT Abuja", lgaCode: "01", lgaName: "ABAJI", wardCode: "01", wardName: "ABAJI CENTRAL" };
  const kano = { code: "20/01/01/001", name: "DUGWAL, NEAR H/H HOUSE I", stateCode: "KN", stateName: "Kano", lgaCode: "01", lgaName: "AJINGI", wardCode: "01", wardName: "AJINGI" };
  const rivers = { code: "33/01/01/001", name: "OGBEMA I, TOWN HALL", stateCode: "RI", stateName: "Rivers", lgaCode: "01", lgaName: "ABUA-ODUAL", wardCode: "01", wardName: "ABUA I" };
  const anambra = { code: "04/01/01/001", name: "ST. CHARLE'S SCHOOL", stateCode: "AN", stateName: "Anambra", lgaCode: "01", lgaName: "AGUATA", wardCode: "01", wardName: "ACHINA I" };
  const oyo = { code: "31/01/01/001", name: "A.U.D PRY. SCHOOL", stateCode: "OY", stateName: "Oyo", lgaCode: "01", lgaName: "AFIJIO", wardCode: "01", wardName: "ILORA I" };
  const kaduna = { code: "19/01/01/001", name: "EDUCATION OFFICE", stateCode: "KD", stateName: "Kaduna", lgaCode: "01", lgaName: "BIRNIN GWARI", wardCode: "01", wardName: "MAGAJIN GARI I" };
  const enugu = { code: "14/01/01/001", name: "COMM. SCH. ODUMA ACHARA", stateCode: "EN", stateName: "Enugu", lgaCode: "01", lgaName: "ANINRI", wardCode: "01", wardName: "ODUMA I" };
  const delta = { code: "10/01/01/001", name: "KANIDILIMA P/S - ISHIEKPE QUARTERS", stateCode: "DE", stateName: "Delta", lgaCode: "01", lgaName: "ANIOCHA NORTH", wardCode: "01", wardName: "OBIOR" };
  const ogun = { code: "28/01/01/001", name: "O.U.S PRY. SCHOOL IKEREKU I", stateCode: "OG", stateName: "Ogun", lgaCode: "01", lgaName: "ABEOKUTA NORTH", wardCode: "01", wardName: "IKEREKU" };
  const borno = { code: "08/01/01/001", name: "AREGE PRI. SCH.", stateCode: "BO", stateName: "Borno", lgaCode: "01", lgaName: "ABADAM", wardCode: "01", wardName: "AREGE" };

  // Shared SHA-256 hash on two distinct PUs to demonstrate duplicate media fraud detection in /admin
  const DUP_PHOTO_HASH = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";

  // Disputed PU (Rivers: 2 vs 2 conflicting proof-backed clusters)
  const riVotesA = { PDP: 164, APC: 122, LP: 88, NDC: 24 };
  const riVotesB = { APC: 178, PDP: 108, LP: 88, NDC: 24 };
  const riThumbA = ec8aPreview(rivers.code, rivers.stateName, Object.entries(riVotesA), "DISPUTED A");
  const riThumbB = ec8aPreview(rivers.code, rivers.stateName, Object.entries(riVotesB), "DISPUTED B");

  const disputedRivers: StoredSubmission[] = [
    { id: "demo_ri_a0", puId: rivers.code, ...rivers, puName: rivers.name, tier: "presidential", race: "PRES-NG", userId: "demo-ri-a0", citizenTag: "Demo #ri10a", votes: riVotesA, accredited: 420, valid: 398, rejected: 12, hasVideo: true, hasPhoto: true, videoSeconds: 12, gpsMatch: true, gpsDistanceKm: 0.11, weight: 100, photoThumb: riThumbA, videoThumb: riThumbA, photoHash: "aa11223344556677889900aabbccddeeff00112233445566778899aabbccddee", publicVisibility: true, resolvedStatus: "open", telegramVerified: true, seeded: true, demo: true, createdAt: BASE_TIME - 14 * 60_000, ocrMismatch: false, ocrMismatches: [] },
    { id: "demo_ri_a1", puId: rivers.code, ...rivers, puName: rivers.name, tier: "presidential", race: "PRES-NG", userId: "demo-ri-a1", citizenTag: "Demo #ri11b", votes: riVotesA, accredited: 420, valid: 398, rejected: 12, hasVideo: false, hasPhoto: true, videoSeconds: null, gpsMatch: true, gpsDistanceKm: 0.18, weight: 55, photoThumb: riThumbA, videoThumb: null, photoHash: "bb11223344556677889900aabbccddeeff00112233445566778899aabbccddee", publicVisibility: true, resolvedStatus: "open", telegramVerified: false, seeded: true, demo: true, createdAt: BASE_TIME - 12 * 60_000, ocrMismatch: false, ocrMismatches: [] },
    { id: "demo_ri_b0", puId: rivers.code, ...rivers, puName: rivers.name, tier: "presidential", race: "PRES-NG", userId: "demo-ri-b0", citizenTag: "Demo #ri20c", votes: riVotesB, accredited: 420, valid: 398, rejected: 12, hasVideo: true, hasPhoto: true, videoSeconds: 10, gpsMatch: true, gpsDistanceKm: 0.21, weight: 100, photoThumb: riThumbB, videoThumb: riThumbB, photoHash: DUP_PHOTO_HASH, publicVisibility: true, resolvedStatus: "open", telegramVerified: false, seeded: true, demo: true, createdAt: BASE_TIME - 9 * 60_000, ocrTallies: riVotesA, ocrConfidence: 87, ocrMismatch: true, ocrMismatches: [{ party: "APC", submitted: 178, ocr: 122 }, { party: "PDP", submitted: 108, ocr: 164 }] },
    { id: "demo_ri_b1", puId: rivers.code, ...rivers, puName: rivers.name, tier: "presidential", race: "PRES-NG", userId: "demo-ri-b1", citizenTag: "Demo #ri21d", votes: riVotesB, accredited: 420, valid: 398, rejected: 12, hasVideo: false, hasPhoto: true, videoSeconds: null, gpsMatch: false, gpsDistanceKm: 0.72, weight: 40, photoThumb: riThumbB, videoThumb: null, photoHash: "cc11223344556677889900aabbccddeeff00112233445566778899aabbccddee", publicVisibility: true, resolvedStatus: "open", telegramVerified: false, seeded: true, demo: true, createdAt: BASE_TIME - 7 * 60_000, ocrMismatch: false, ocrMismatches: [] },
  ];

  // OCR Mismatch flag on a pending Ogun report + reused SHA-256 photoHash + suspicious burst reporter
  const ogunVotes = { APC: 200, PDP: 150, ADC: 100, NDC: 50 };
  const ogunThumb = ec8aPreview(ogun.code, ogun.stateName, Object.entries(ogunVotes), "OCR FLAG");
  const pendingOgun: StoredSubmission[] = [
    {
      id: "demo_og_ocr0",
      puId: ogun.code,
      ...ogun,
      puName: ogun.name,
      tier: "presidential",
      race: "PRES-NG",
      userId: "demo-burst-reporter",
      citizenTag: "Demo #og88x",
      votes: ogunVotes,
      accredited: 480,
      valid: 500, // intentional over-voting demo flag (500 + 11 > 480)
      rejected: 11,
      hasVideo: false,
      hasPhoto: true,
      videoSeconds: null,
      gpsMatch: true,
      gpsDistanceKm: 0.14,
      weight: 55,
      photoThumb: ogunThumb,
      videoThumb: null,
      photoHash: DUP_PHOTO_HASH,
      publicVisibility: true,
      resolvedStatus: "open",
      telegramVerified: true,
      seeded: true,
      demo: true,
      createdAt: BASE_TIME - 5 * 60_000,
      ocrTallies: { APC: 185, PDP: 142, ADC: 64, NDC: 41 },
      ocrConfidence: 82,
      ocrMismatch: true,
      ocrMismatches: [{ party: "APC", submitted: 200, ocr: 185 }, { party: "PDP", submitted: 150, ocr: 142 }],
    },
  ];

  // Pending Delta PU (single witness, same demo-burst-reporter across states inside 30 min)
  const deVotes = { LP: 158, PDP: 132, APC: 91, NDC: 29 };
  const deThumb = ec8aPreview(delta.code, delta.stateName, Object.entries(deVotes), "PENDING");
  const pendingDelta: StoredSubmission[] = [
    {
      id: "demo_de_0",
      puId: delta.code,
      ...delta,
      puName: delta.name,
      tier: "presidential",
      race: "PRES-NG",
      userId: "demo-burst-reporter",
      citizenTag: "Demo #de41k",
      votes: deVotes,
      accredited: 430,
      valid: 410,
      rejected: 9,
      hasVideo: true,
      hasPhoto: true,
      videoSeconds: 11,
      gpsMatch: true,
      gpsDistanceKm: 0.09,
      weight: 100,
      photoThumb: deThumb,
      videoThumb: deThumb,
      photoHash: "dd11223344556677889900aabbccddeeff00112233445566778899aabbccddee",
      publicVisibility: true,
      resolvedStatus: "open",
      telegramVerified: false,
      seeded: true,
      demo: true,
      createdAt: BASE_TIME - 18 * 60_000,
      ocrMismatch: false,
      ocrMismatches: [],
    },
  ];

  return [
    ...makeVerifiedCluster("la1", lagos, { APC: 248, LP: 196, PDP: 92, NDC: 58 }, 620, 14, 4),
    ...makeVerifiedCluster("fc1", fct, { LP: 212, APC: 144, PDP: 136, ADC: 45 }, 560, 11, 8),
    ...makeVerifiedCluster("kn1", kano, { NNPP: 294, APC: 192, PDP: 84, NDC: 34 }, 630, 16, 12),
    ...makeVerifiedCluster("an1", anambra, { LP: 308, APGA: 104, PDP: 52, APC: 36 }, 520, 8, 16),
    ...makeVerifiedCluster("oy1", oyo, { APC: 204, PDP: 192, NDC: 64, ADC: 28 }, 510, 12, 20),
    ...makeVerifiedCluster("kd1", kaduna, { PDP: 236, APC: 218, LP: 96, NNPP: 44 }, 620, 15, 24),
    ...makeVerifiedCluster("en1", enugu, { LP: 264, PDP: 118, APC: 48, APGA: 32 }, 490, 9, 28),
    ...makeVerifiedCluster("bo1", borno, { APC: 274, PDP: 102, NNPP: 38, NDC: 26 }, 470, 13, 32),
    ...disputedRivers,
    ...pendingOgun,
    ...pendingDelta,
  ];
}

export function getDemoPulses(): StoredPulse[] {
  return [
    { id: "dpls_1", puCode: "25/01/01/001", puName: "ST. JOSEPH SECONDARY SCHOOL, MANGORO", stateCode: "LA", lga: "AGEGE", tag: "inec_arrived", note: "Materials opened and verified in view of voters", telegramVerified: true, gpsMatch: true, demo: true, createdAt: watMs(8, 25) },
    { id: "dpls_2", puCode: "15/01/01/001", puName: "UNG. MAIKANO/KOFAR MAI UNGUWA I", stateCode: "FC", lga: "ABAJI", tag: "inec_arrived", note: "Ballot boxes sealed publicly before 8:30 AM", telegramVerified: true, gpsMatch: true, demo: true, createdAt: watMs(8, 42) },
    { id: "dpls_3", puCode: "25/01/01/001", puName: "ST. JOSEPH SECONDARY SCHOOL, MANGORO", stateCode: "LA", lga: "AGEGE", tag: "bvas_working", note: "Two BVAS units accrediting smoothly", telegramVerified: true, gpsMatch: true, demo: true, createdAt: watMs(9, 15) },
    { id: "dpls_4", puCode: "20/01/01/001", puName: "DUGWAL, NEAR H/H HOUSE I", stateCode: "KN", lga: "AJINGI", tag: "late_materials", note: "Result sheet arrived 35 mins late", telegramVerified: false, gpsMatch: true, demo: true, createdAt: watMs(9, 50) },
    { id: "dpls_5", puCode: "04/01/01/001", puName: "ST. CHARLE'S SCHOOL", stateCode: "AN", lga: "AGUATA", tag: "queue_moving", note: "Fast queue movement with priority lane", telegramVerified: true, gpsMatch: true, demo: true, createdAt: watMs(10, 22) },
    { id: "dpls_6", puCode: "31/01/01/001", puName: "A.U.D PRY. SCHOOL", stateCode: "OY", lga: "AFIJIO", tag: "bvas_working", note: "Accreditation steady, no downtime", telegramVerified: false, gpsMatch: true, demo: true, createdAt: watMs(10, 48) },
    { id: "dpls_7", puCode: "15/01/01/001", puName: "UNG. MAIKANO/KOFAR MAI UNGUWA I", stateCode: "FC", lga: "ABAJI", tag: "queue_moving", note: "Steady queue, elderly voters assisted", telegramVerified: false, gpsMatch: true, demo: true, createdAt: watMs(11, 18) },
    { id: "dpls_8", puCode: "33/01/01/001", puName: "OGBEMA I, TOWN HALL", stateCode: "RI", lga: "ABUA-ODUAL", tag: "bvas_issue", note: "Temporary network timeout on BVAS #2", telegramVerified: false, gpsMatch: true, demo: true, createdAt: watMs(11, 55) },
    { id: "dpls_9", puCode: "19/01/01/001", puName: "EDUCATION OFFICE", stateCode: "KD", lga: "BIRNIN GWARI", tag: "queue_moving", note: "Orderly voting continuing into midday", telegramVerified: true, gpsMatch: true, demo: true, createdAt: watMs(12, 30) },
    { id: "dpls_10", puCode: "14/01/01/001", puName: "COMM. SCH. ODUMA ACHARA", stateCode: "EN", lga: "ANINRI", tag: "bvas_working", note: "BVAS battery swapped, queue uninterrupted", telegramVerified: true, gpsMatch: true, demo: true, createdAt: watMs(13, 12) },
    { id: "dpls_11", puCode: "25/01/01/001", puName: "ST. JOSEPH SECONDARY SCHOOL, MANGORO", stateCode: "LA", lga: "AGEGE", tag: "queue_moving", note: "Last voters in queue counted at 2:30 PM", telegramVerified: true, gpsMatch: true, demo: true, createdAt: watMs(14, 28) },
    { id: "dpls_12", puCode: "33/01/01/001", puName: "OGBEMA I, TOWN HALL", stateCode: "RI", lga: "ABUA-ODUAL", tag: "incident", note: "Conflicting tally figures read aloud; observers notified", telegramVerified: true, gpsMatch: true, demo: true, createdAt: watMs(15, 40) },
    { id: "dpls_13", puCode: "28/01/01/001", puName: "O.U.S PRY. SCHOOL IKEREKU I", stateCode: "OG", lga: "ABEOKUTA NORTH", tag: "late_materials", note: "Counting delayed awaiting replacement lantern", telegramVerified: false, gpsMatch: true, demo: true, createdAt: watMs(16, 10) },
  ];
}

export function getDemoSurveys(): StoredExitSurvey[] {
  return [
    { id: "dsvy_1", puCode: "25/01/01/001", stateCode: "LA", tier: "presidential", votedFor: "APC", experience: "smooth", issues: [], createdAt: watMs(11, 20), publicVisibility: true, demo: true },
    { id: "dsvy_2", puCode: "25/01/01/001", stateCode: "LA", tier: "presidential", votedFor: "LP", experience: "smooth", issues: [], createdAt: watMs(12, 10), publicVisibility: true, demo: true },
    { id: "dsvy_3", puCode: "15/01/01/001", stateCode: "FC", tier: "presidential", votedFor: "LP", experience: "smooth", issues: [], createdAt: watMs(12, 40), publicVisibility: true, demo: true },
    { id: "dsvy_4", puCode: "20/01/01/001", stateCode: "KN", tier: "presidential", votedFor: "NNPP", experience: "delayed", issues: ["late_arrival"], createdAt: watMs(13, 5), publicVisibility: true, demo: true },
    { id: "dsvy_5", puCode: "33/01/01/001", stateCode: "RI", tier: "presidential", votedFor: "PDP", experience: "poor", issues: ["bvas_failure", "intimidation"], createdAt: watMs(14, 15), publicVisibility: true, demo: true },
    { id: "dsvy_6", puCode: "04/01/01/001", stateCode: "AN", tier: "presidential", votedFor: "LP", experience: "smooth", issues: [], createdAt: watMs(14, 30), publicVisibility: true, demo: true },
    { id: "dsvy_7", puCode: "31/01/01/001", stateCode: "OY", tier: "presidential", votedFor: "PDP", experience: "delayed", issues: ["long_queue"], createdAt: watMs(14, 50), publicVisibility: true, demo: true },
    { id: "dsvy_8", puCode: "19/01/01/001", stateCode: "KD", tier: "presidential", votedFor: "APC", experience: "smooth", issues: ["long_queue"], createdAt: watMs(15, 5), publicVisibility: true, demo: true },
    { id: "dsvy_9", puCode: "14/01/01/001", stateCode: "EN", tier: "presidential", votedFor: "LP", experience: "smooth", issues: [], createdAt: watMs(15, 18), publicVisibility: true, demo: true },
    { id: "dsvy_10", puCode: "28/01/01/001", stateCode: "OG", tier: "presidential", votedFor: "APC", experience: "delayed", issues: ["bvas_failure"], createdAt: watMs(15, 35), publicVisibility: true, demo: true },
    { id: "dsvy_11", puCode: "08/01/01/001", stateCode: "BO", tier: "presidential", votedFor: "APC", experience: "smooth", issues: [], createdAt: watMs(15, 52), publicVisibility: true, demo: true },
    { id: "dsvy_12", puCode: "10/01/01/001", stateCode: "DE", tier: "presidential", votedFor: "LP", experience: "smooth", issues: ["late_arrival"], createdAt: watMs(16, 4), publicVisibility: true, demo: true },
  ];
}
