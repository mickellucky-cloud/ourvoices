import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { isTier } from "@/lib/data";
import { SITE_HOST, getSnapshot, isScope, type SnapStatus } from "@/lib/snapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TONE: Record<SnapStatus, { fg: string; bg: string; ring: string }> = {
  verified: { fg: "#6ee7b7", bg: "rgba(16,185,129,0.16)", ring: "rgba(52,211,153,0.45)" },
  disputed: { fg: "#fda4af", bg: "rgba(225,29,72,0.16)", ring: "rgba(251,113,133,0.45)" },
  pending: { fg: "#fcd34d", bg: "rgba(245,158,11,0.16)", ring: "rgba(251,191,36,0.45)" },
  unreported: { fg: "#cbd5e1", bg: "rgba(148,163,184,0.12)", ring: "rgba(148,163,184,0.35)" },
};

type OgFont = { name: string; data: Buffer; weight: 400 | 700; style: "normal" };
let fontsP: Promise<OgFont[]> | null = null;
/** Static Inter Regular + Bold (SIL OFL) so bold weights render crisply instead of the default regular-only face. */
function loadFonts(): Promise<OgFont[]> {
  fontsP ??= Promise.all([
    readFile(join(process.cwd(), "assets/fonts/Inter-Regular.ttf")).then((data) => ({ name: "Inter", data, weight: 400 as const, style: "normal" as const })),
    readFile(join(process.cwd(), "assets/fonts/Inter-Bold.ttf")).then((data) => ({ name: "Inter", data, weight: 700 as const, style: "normal" as const })),
  ]).catch(() => []);
  return fontsP;
}

// GET /api/share-card?scope=pu|state|national&id=...&tier=... -> 1200x630 tamper-evident PNG
export async function GET(req: Request) {
  const u = new URL(req.url);
  const scope = u.searchParams.get("scope") ?? "national";
  const id = u.searchParams.get("id") ?? "NG";
  const t = u.searchParams.get("tier") ?? "presidential";
  if (!isScope(scope)) return new Response("Unknown scope", { status: 400 });
  const snap = await getSnapshot(scope, id, isTier(t) ? t : "presidential");
  if (!snap) return new Response("Not found in INEC directory", { status: 404 });
  const tone = TONE[snap.status];
  const fp = snap.fingerprint;
  const fpShow = fp.slice(0, 16) + "…" + fp.slice(-16);
  const fonts = await loadFonts();
  const titleSize = snap.title.length > 46 ? 40 : snap.title.length > 34 ? 48 : 58;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: "#05070b", backgroundImage: "radial-gradient(900px 520px at 0% 0%, rgba(16,185,129,0.28), transparent 60%), radial-gradient(800px 520px at 100% 0%, rgba(56,120,200,0.22), transparent 60%)", color: "#f8fafc", padding: 48, fontFamily: fonts.length ? "Inter" : "sans-serif" }}>
        {/* header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div style={{ display: "flex", width: 52, height: 52, borderRadius: 26, backgroundColor: "#0b1210", border: "2px solid rgba(34,197,94,0.5)", alignItems: "flex-end", justifyContent: "center", paddingBottom: 12 }}>
              <div style={{ display: "flex", width: 7, height: 12, backgroundColor: "#22c55e", borderRadius: 2, marginRight: 3 }} />
              <div style={{ display: "flex", width: 7, height: 19, backgroundColor: "#34d399", borderRadius: 2, marginRight: 3 }} />
              <div style={{ display: "flex", width: 7, height: 26, backgroundColor: "#4ade80", borderRadius: 2 }} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", marginLeft: 16 }}>
              <div style={{ display: "flex", fontSize: 32, fontWeight: 700, letterSpacing: -1 }}>weRev</div>
              <div style={{ display: "flex", fontSize: 15, color: "#6ee7b7", letterSpacing: 3 }}>CITIZEN ELECTION PROOF · NIGERIA</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", padding: "10px 22px", borderRadius: 999, backgroundColor: tone.bg, border: "2px solid " + tone.ring, color: tone.fg, fontSize: 24, fontWeight: 700 }}>
            <div style={{ display: "flex", width: 12, height: 12, borderRadius: 6, backgroundColor: tone.fg, marginRight: 12 }} />
            {snap.statusLabel}
          </div>
        </div>

        {/* title */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 26 }}>
          <div style={{ display: "flex", fontSize: 18, color: "#94a3b8", letterSpacing: 3 }}>{snap.tierLabel.toUpperCase() + " · " + (snap.scope === "pu" ? "POLLING UNIT" : snap.scope === "state" ? "STATE" : "NATIONAL") + " SNAPSHOT"}</div>
          <div style={{ display: "flex", fontSize: titleSize, fontWeight: 700, letterSpacing: -1.5, marginTop: 8, lineHeight: 1.05 }}>{snap.title}</div>
          <div style={{ display: "flex", fontSize: 24, color: "#cbd5e1", marginTop: 10 }}>{snap.subtitle}</div>
        </div>

        {/* body */}
        <div style={{ display: "flex", flex: 1, marginTop: 22 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "18px 24px", borderRadius: 26, backgroundColor: "rgba(15,21,32,0.72)", border: "1px solid rgba(255,255,255,0.1)", marginRight: 20 }}>
            {snap.top.length === 0 ? (
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1 }}>
                <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>0 reports</div>
                <div style={{ display: "flex", fontSize: 22, color: "#94a3b8", marginTop: 6 }}>Awaiting Election Day — every INEC polling unit starts at 0 votes.</div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column" }}>
                {snap.top.slice(0, 3).map((p) => (
                  <div key={p.party} style={{ display: "flex", flexDirection: "column", marginBottom: 9 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 21 }}>
                      <div style={{ display: "flex", fontWeight: 700 }}>{p.party}</div>
                      <div style={{ display: "flex", color: "#e2e8f0" }}>{p.votes.toLocaleString("en-US") + " · " + (p.share * 100).toFixed(1) + "%"}</div>
                    </div>
                    <div style={{ display: "flex", height: 9, borderRadius: 5, backgroundColor: "rgba(255,255,255,0.08)", marginTop: 5 }}>
                      <div style={{ display: "flex", width: Math.max(2, p.share * 100) + "%", height: 9, borderRadius: 5, backgroundColor: p.color }} />
                    </div>
                  </div>
                ))}
                {(snap.provisional || snap.top.length > 3) && <div style={{ display: "flex", fontSize: 15, color: "#fcd34d" }}>{snap.provisional ? "" : "+" + (snap.top.length - 3) + " more parties · "}</div>}
                {snap.provisional && <div style={{ display: "flex", fontSize: 15, color: "#fcd34d" }}>Provisional leading cluster — not yet quorum-verified.</div>}
              </div>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", width: 300 }}>
            {[
              ["Witnesses", snap.witnesses.toLocaleString("en-US")],
              [snap.scope === "pu" ? "Valid votes" : "PUs reported", snap.scope === "pu" ? snap.totalValid.toLocaleString("en-US") : snap.reported.toLocaleString("en-US") + " / " + snap.puTotal.toLocaleString("en-US")],
            ].map(([k, v], i) => (
              <div key={k} style={{ display: "flex", flexDirection: "column", flex: 1, padding: "16px 22px", borderRadius: 22, backgroundColor: "rgba(15,21,32,0.72)", border: "1px solid rgba(255,255,255,0.1)", marginTop: i ? 14 : 0, justifyContent: "center" }}>
                <div style={{ display: "flex", fontSize: 15, color: "#94a3b8", letterSpacing: 2 }}>{k.toUpperCase()}</div>
                <div style={{ display: "flex", fontSize: 38, fontWeight: 700, marginTop: 4 }}>{v}</div>
              </div>
            ))}
          </div>
        </div>

        {/* footer */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 16, fontSize: 17, color: "#94a3b8" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", letterSpacing: 2, fontSize: 13 }}>SHA-256 SNAPSHOT FINGERPRINT</div>
            <div style={{ display: "flex", fontFamily: "monospace", color: "#6ee7b7", fontSize: 20, marginTop: 4 }}>{fpShow}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <div style={{ display: "flex" }}>{snap.timestampWAT}</div>
            <div style={{ display: "flex", color: "#f8fafc", fontWeight: 700, marginTop: 4 }}>{SITE_HOST + snap.proofPath.split("?")[0]}</div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: fonts.length ? fonts : undefined, headers: { "Cache-Control": "public, max-age=30, s-maxage=30", "X-Snapshot-Fingerprint": fp } },
  );
}
