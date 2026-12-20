import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  ASSEMBLY,
  CANDIDATES,
  assemblyStateSlates,
  buildCandidateBio,
  candidateSummary,
  getCandidateDirectory,
  raceFor,
} from "./candidates";

test("assembly directory covers 36 states totaling 993 seats and excludes FCT", () => {
  const keys = Object.keys(ASSEMBLY.states);
  assert.equal(keys.length, 36);
  assert.ok(!keys.includes("FC"));
  const sum = keys.reduce((acc, k) => acc + ASSEMBLY.states[k].seats, 0);
  assert.equal(sum, 993);
  assert.equal(ASSEMBLY.totalSeats, 993);
});

test("all presidential and governorship candidates have bios and valid portrait asset paths", () => {
  assert.equal(CANDIDATES.presidential.length, 19);
  const publicDir = path.resolve(process.cwd(), "public");

  const checkPortrait = (src: string | undefined, label: string) => {
    if (!src) return;
    const rel = src.startsWith("/") ? src.slice(1) : src;
    const abs = path.join(publicDir, rel);
    assert.ok(fs.existsSync(abs), `Missing portrait file for ${label}: ${src}`);
    assert.ok(fs.statSync(abs).size > 500, `Portrait file too small for ${label}: ${src}`);
  };

  for (const c of CANDIDATES.presidential) {
    const bio = buildCandidateBio(c, "Presidential · Federal Republic of Nigeria");
    assert.ok(bio.length > 20, `Missing presidential bio for ${c.party}`);
    checkPortrait(c.portrait?.src, `PRES ${c.party}`);
    checkPortrait(c.runningMatePortrait?.src, `PRES VP ${c.party}`);
  }

  const govStates = Object.keys(CANDIDATES.governorship);
  assert.equal(govStates.length, 28);
  let govPortraitCount = 0;
  for (const st of govStates) {
    for (const c of CANDIDATES.governorship[st]) {
      const bio = buildCandidateBio(c, `Governorship · ${st}`);
      assert.ok(bio.length > 20, `Missing governorship bio for ${st} ${c.party}`);
      if (c.portrait?.src) {
        govPortraitCount += 1;
        checkPortrait(c.portrait.src, `GOV ${st} ${c.party}`);
      }
      if (c.runningMatePortrait?.src) {
        checkPortrait(c.runningMatePortrait.src, `GOV DEP ${st} ${c.party}`);
      }
    }
  }
  assert.ok(govPortraitCount >= 15, `Expected at least 15 verified governorship portraits, found ${govPortraitCount}`);
});

test("assembly raceFor and directory return complete party slates and state metadata", () => {
  const national = raceFor("assembly");
  assert.equal(national.status, "published");
  assert.equal(national.candidates.length, 22);
  assert.ok(national.candidates.every((c) => c.isSlate && (c.bio?.length ?? 0) > 40));

  const lagos = raceFor("assembly", "LA", "IKEJA");
  assert.equal(lagos.status, "published");
  assert.equal(lagos.constituency, "IKEJA");
  assert.ok(lagos.constituencies.length >= 20);
  assert.equal(lagos.candidates[0]?.seatsCount, 40);

  const fct = raceFor("assembly", "FC");
  assert.equal(fct.status, "none");

  const summary = candidateSummary();
  assert.equal(summary.assembly.states, 36);
  assert.equal(summary.assembly.constituencies, 993);

  const dirAll = getCandidateDirectory("all");
  assert.ok(dirAll.length >= 19 + 400 + 22);
  assert.equal(assemblyStateSlates("LA").length, 22);
});

test("senate and house of representatives directory entries include constituencies and bios", () => {
  const senateAll = getCandidateDirectory("senate");
  const senateDistricts = new Set(senateAll.map((e) => `${e.stateCode}:${e.constituency}`));
  assert.equal(senateDistricts.size, 109);
  assert.ok(senateAll.every((e) => e.tier === "senate" && Boolean(e.constituency) && e.raceLabel.includes("Senatorial District")));

  const repsLagos = getCandidateDirectory("reps", "LA");
  assert.ok(repsLagos.length > 50);
  assert.ok(repsLagos.every((e) => e.tier === "reps" && e.stateCode === "LA" && Boolean(e.candidate.constituencyLabel)));

  const sampleBio = buildCandidateBio(senateAll[0].candidate, senateAll[0].raceLabel);
  assert.ok(sampleBio.length > 25);
});

