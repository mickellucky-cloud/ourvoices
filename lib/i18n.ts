// Multilingual dictionary for Nigerian citizen observers:
// English (en), Nigerian Pidgin (pcm), Hausa (ha), Yoruba (yo), Igbo (ig).

export type LangCode = "en" | "pcm" | "ha" | "yo" | "ig";

export const LANGUAGES: { code: LangCode; label: string; native: string }[] = [
  { code: "en", label: "English", native: "EN" },
  { code: "pcm", label: "Pidgin", native: "PCM" },
  { code: "ha", label: "Hausa", native: "HA" },
  { code: "yo", label: "Yoruba", native: "YO" },
  { code: "ig", label: "Igbo", native: "IG" },
];

export interface Strings {
  live: string;
  demo: string;
  evidence: string;
  review: string;
  auditPdf: string;
  admin: string;
  reportShort: string;
  reportFull: string;
  searchPlaceholder: string;
  liteMode: string;
  installApp: string;
  resultsByState: string;
  stateResults: string;
  liveEvidenceTitle: string;
  openFullFeed: string;
  pulseTitle: string;
  pulseTimelineTitle: string;
  witnessTitle: string;
  exitSurveyTitle: string;
  exitSurveySub: string;
  noEvidenceYet: string;
  disputeAlertPrefix: string;
  inspectPu: string;
  dismiss: string;
  alertsOn: string;
  alertsOff: string;
}

const DICT: Record<LangCode, Strings> = {
  en: {
    live: "Live",
    demo: "Demo",
    evidence: "Evidence",
    review: "Review",
    auditPdf: "Audit PDF",
    admin: "Admin",
    reportShort: "Report",
    reportFull: "Report from your polling unit",
    searchPlaceholder: "Search PU code, name, LGA...",
    liteMode: "Lite",
    installApp: "Install",
    resultsByState: "Results by state",
    stateResults: "State results",
    liveEvidenceTitle: "Live evidence from polling units",
    openFullFeed: "Open full feed →",
    pulseTitle: "Live polling-unit field signals",
    pulseTimelineTitle: "Hourly pulse timeline (WAT)",
    witnessTitle: "Needs a second witness",
    exitSurveyTitle: "Anonymous exit survey",
    exitSurveySub: "Separate from official verified tallies · voluntary citizen responses",
    noEvidenceYet: "No evidence uploaded yet",
    disputeAlertPrefix: "New disputed polling unit",
    inspectPu: "Inspect PU",
    dismiss: "Dismiss",
    alertsOn: "Alerts on",
    alertsOff: "Dispute alerts",
  },
  pcm: {
    live: "Live",
    demo: "Demo",
    evidence: "Proof",
    review: "Check am",
    auditPdf: "PDF Report",
    admin: "Admin",
    reportShort: "Report",
    reportFull: "Send result from your polling unit",
    searchPlaceholder: "Find PU code, name, LGA...",
    liteMode: "Data Saver",
    installApp: "Install",
    resultsByState: "Result for each state",
    stateResults: "State results",
    liveEvidenceTitle: "Live proof from polling units",
    openFullFeed: "See all proof →",
    pulseTitle: "Wetin dey happen for ground",
    pulseTimelineTitle: "Pulse by hour (WAT)",
    witnessTitle: "Need second witness",
    exitSurveyTitle: "Anonymous citizen survey",
    exitSurveySub: "No be official vote count · na how voters see today",
    noEvidenceYet: "Nobody don upload proof yet",
    disputeAlertPrefix: "New wahala / dispute at PU",
    inspectPu: "Check PU",
    dismiss: "Close",
    alertsOn: "Alert on",
    alertsOff: "Alerts",
  },
  ha: {
    live: "Kai tsaye",
    demo: "Gwaji",
    evidence: "Shaida",
    review: "Bita",
    auditPdf: "Rahoton PDF",
    admin: "Gudanarwa",
    reportShort: "Aika rahoto",
    reportFull: "Aika sakamakon rumfar ka",
    searchPlaceholder: "Nemo lambar rumfa, suna, LGA...",
    liteMode: "Rage data",
    installApp: "Sanya app",
    resultsByState: "Sakamako ta jiha",
    stateResults: "Sakamakon jihohi",
    liveEvidenceTitle: "Shaidun kai tsaye daga rumfunan zabe",
    openFullFeed: "Duba duka shaidu →",
    pulseTitle: "Halin da ake ciki a rumfuna",
    pulseTimelineTitle: "Jadawalin lokaci na awa-awa (WAT)",
    witnessTitle: "Ana bukatar shaida na biyu",
    exitSurveyTitle: "Ra'ayin masu zabe (ba suna)",
    exitSurveySub: "Daban yake da kididdigar kuri'u na karshe",
    noEvidenceYet: "Har yanzu babu shaida da aka dora",
    disputeAlertPrefix: "Sabon sabani a rumfa",
    inspectPu: "Duba rumfa",
    dismiss: "Rufe",
    alertsOn: "Sanarwa a kunne",
    alertsOff: "Sanarwa",
  },
  yo: {
    live: "Laaye",
    demo: "Idanwo",
    evidence: "Ẹri",
    review: "Ayẹwo",
    auditPdf: "Iroyin PDF",
    admin: "Aṣakoso",
    reportShort: "Fi iroyin ranṣẹ",
    reportFull: "Fi esi ranṣẹ lati ibi ibo rẹ",
    searchPlaceholder: "Wa koodu PU, orukọ, LGA...",
    liteMode: "Dina data",
    installApp: "Fi sori ẹrọ",
    resultsByState: "Esi ni ipinlẹ kọọkan",
    stateResults: "Esi awọn ipinlẹ",
    liveEvidenceTitle: "Ẹri laaye lati awọn ibi ibo",
    openFullFeed: "Wo gbogbo ẹri →",
    pulseTitle: "Iṣẹlẹ lọwọlọwọ ni ibi ibo",
    pulseTimelineTitle: "Àkójọpọ̀ wákàtí-si-wákàtí (WAT)",
    witnessTitle: "Nilo ẹlẹrii keji",
    exitSurveyTitle: "Iwadi alai-fihan orukọ oludibo",
    exitSurveySub: "O yatọ si iṣiro ibo ti a fọwọsi",
    noEvidenceYet: "Ko si ẹri ti a fi ranṣẹ sibẹsibẹ",
    disputeAlertPrefix: "Ariyanjiyan tuntun ni PU",
    inspectPu: "Ṣayẹwo PU",
    dismiss: "Paade",
    alertsOn: "Itaniji ṣiṣẹ",
    alertsOff: "Itaniji",
  },
  ig: {
    live: "Ozugbo",
    demo: "Nnwale",
    evidence: "Ihe akaebe",
    review: "Nyocha",
    auditPdf: "Akụkọ PDF",
    admin: "Nchịkwa",
    reportShort: "Ziga akụkọ",
    reportFull: "Ziga nsonaazụ site na PU gị",
    searchPlaceholder: "Chọọ koodu PU, aha, LGA...",
    liteMode: "Chekwaa data",
    installApp: "Wụnye app",
    resultsByState: "Nsonaazụ na steeti",
    stateResults: "Nsonaazụ steeti",
    liveEvidenceTitle: "Ihe akaebe ozugbo sitere na PU",
    openFullFeed: "Hụ ihe akaebe niile →",
    pulseTitle: "Ihe na-eme na PU ugbu a",
    pulseTimelineTitle: "Oge kwa elekere (WAT)",
    witnessTitle: "Chọrọ onye akaebe nke abụọ",
    exitSurveyTitle: "Nnyocha nzuzo nke ndị ntuli aka",
    exitSurveySub: "Dị iche na ọnụ ọgụgụ votu akwadoro",
    noEvidenceYet: "Enweghị ihe akaebe ebugotere ugbu a",
    disputeAlertPrefix: "Esemokwu ọhụrụ na PU",
    inspectPu: "Lelee PU",
    dismiss: "Mechie",
    alertsOn: "Ọkwa dị",
    alertsOff: "Ọkwa",
  },
};

export function t(lang: LangCode): Strings {
  return DICT[lang] ?? DICT.en;
}
