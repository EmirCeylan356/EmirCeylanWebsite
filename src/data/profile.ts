/**
 * ─────────────────────────────────────────────────────────────────────────
 *  PROFILE DATA — the single source of truth for facts about Emir.
 *
 *  Two tiers, and the split is the whole point:
 *
 *  PUBLIC_*  → safe on any public page (/, /hobbies, /now, /uses, /blog).
 *              Fields, methods, tools, university, degree, grad year, and
 *              ANONYMISED capability signals with real numbers. No employer,
 *              dataset, project, course-code, professor names, no repo links.
 *
 *  PRIVATE_* → only for unlisted routes (/work-4b8b954c2493, /cv-4b8b954c2493).
 *              Full detail. Never import these into a public page. The build
 *              is grepped for leaked names before every deploy (see
 *              scripts/privacy-check.mjs).
 *
 *  Source of truth for the facts: Emir's master list "Everything I've Done"
 *  (2026-12-07) and his CV. Nothing here is invented; anything uncertain is
 *  marked TODO(emir).
 * ─────────────────────────────────────────────────────────────────────────
 */
import { SITE } from '../lib/site';
import content from './content.json';

export const contactMailto = (subject: string, body?: string) =>
  `mailto:${SITE.email}?subject=${encodeURIComponent(`${subject} — Emir Ceylan`)}` +
  (body ? `&body=${encodeURIComponent(body)}` : '');

// ══════════════════════════════════════════════════════════════════════════
//  PUBLIC
// ══════════════════════════════════════════════════════════════════════════

// All PUBLIC copy lives in src/data/content.json (edited through the CMS at
// /admin). The constants below re-export it so existing imports keep working.
// Field-by-field docs: src/data/content.schema.md.

export interface Capability {
  label: string;
  metric: string;
  unit: string;
  description: string;
  stack: string;
  /** Optional before/after pair drawn as two bars in the result console. Real numbers only. */
  compare?: CapabilityCompare;
}

export interface CapabilityCompare {
  before: number;
  after: number;
  beforeLabel: string;
  afterLabel: string;
  unit: string;
  /** Which direction is the improvement; only used for the caption. */
  better: 'lower' | 'higher';
}

/** One step of the "How I build" band. `results` are 1-based indexes into capabilities. */
export interface MethodStep { title: string; proof: string; results: number[] }

export interface SkillGroup { title: string; items: string[]; note?: string }

export interface Stat {
  value: string;
  label: string;
  /** When set, the number counts up on scroll (data-counter). */
  counter?: number;
}

/** Shape of src/data/content.json. Keep in sync with public/admin/config.yml. */
export interface SiteContent {
  hero: { status: string; subtitle: string; ctaPrimary: string; ctaSecondary: string };
  /** Marquee bar items; the last one is rendered in the accent colour. */
  marquee: string[];
  about: { lede: string; paragraphs: string[]; stats: Stat[] };
  work: {
    eyebrow: string;
    lede: string;
    body: string;
    methodEyebrow: string;
    method: MethodStep[];
    domains: string[];
    capabilities: Capability[];
    ctaEyebrow: string;
    ctaText: string;
    ctaPrimary: string;
    ctaSubject: string;
    ctaSecondary: string;
  };
  skills: { primary: SkillGroup[]; secondary: SkillGroup[] };
  contact: { eyebrow: string; title: string; copy: string; cta: string; mailSubject: string; mailBody: string };
  now: {
    updated: string;
    location: string;
    intro: string;
    /** status[0] = Where, [1] = Work, [2] = Learning, rest = Research. */
    status: string[];
    offScreen: string[];
    outro: string;
  };
}

export const CONTENT: SiteContent = content as SiteContent;

export const PUBLIC_DOMAINS: string[] = CONTENT.work.domains;

/** Anonymised, real numbers. Institution / dataset / project names omitted on purpose. */
export const PUBLIC_CAPABILITIES: Capability[] = CONTENT.work.capabilities;

export const PUBLIC_SKILLS: { primary: SkillGroup[]; secondary: SkillGroup[] } = CONTENT.skills;

/** Credentials that are fine to show publicly (no course codes tied to projects). */
export const PUBLIC_CREDENTIALS = [
  'Stanford Machine Learning (Andrew Ng, Coursera)',
  'UC San Diego Bioinformatics Specialization (Coursera)',
  'Dean’s List (Honor), Fall 2025',
  '50% merit scholarship (ranked 7,004th nationally in the YKS)',
];

/** /now page facts (from content.json → now). `updated` is bumped by the editor. */
export const NOW_UPDATED: string = CONTENT.now.updated;
export const NOW: SiteContent['now'] = CONTENT.now;

// ══════════════════════════════════════════════════════════════════════════
//  PRIVATE — unlisted routes only. Do not import from a public page.
// ══════════════════════════════════════════════════════════════════════════

export interface Experience {
  title: string;
  org: string;
  location?: string;
  period: string;
  kind: 'engineering' | 'internship' | 'research' | 'teaching' | 'leadership';
  bullets: string[];
  stack?: string[];
  current?: boolean;
}

export const PRIVATE_EXPERIENCE: Experience[] = [
  {
    title: 'Lead Developer — DanSIS Student Information System',
    org: 'Dansart Dance School',
    location: 'Gaziantep (remote)',
    period: 'Oct 2026 – present',
    kind: 'engineering',
    current: true,
    bullets: [
      'Designed and built a student information system for a dance and music school with ~500 students and 3 departments, replacing Word-based records. Live in production.',
      'Gathered requirements from management, finance and PR staff; modelled 18+ entities, including multi-guardian families, shared family billing, informal price agreements and enrolment pauses.',
      'Built a ledger-based billing engine with automated monthly charges, oldest-first payment allocation and overdue tracking, covered by 100+ automated tests.',
      "Added role-based access control and a full audit trail to protect financial data and minors' data under KVKK. Maintain it remotely and ship in iterations (SMS/email notifications, analytics dashboards).",
    ],
    stack: ['Django', 'Django REST Framework', 'PostgreSQL', 'Docker Compose', 'Linux VPS', 'pytest'],
  },
  {
    title: 'SurgEvidence — Senior Graduation Project (ENS 491/492)',
    org: 'Sabancı University · Supervisor: Dr. Polat Göktaş · team of 3',
    period: 'Sept 2026 – June 2027',
    kind: 'research',
    current: true,
    bullets: [
      'Benchmark and multimodal AI prototype for surgical-video question answering: every answer must point to supporting video segments or abstain when uncertain. Evaluated on an expert-reviewed set for accuracy, temporal grounding and unsupported claims.',
      'I own the data layer: case IDs, train/test splits, licences and label access, plus the case-level leakage check the evaluation depends on.',
    ],
    stack: ['Python', 'Multimodal models', 'Evaluation design'],
  },
  {
    title: 'Hackathon Organizing Team (IT)',
    org: 'GirCo (Girişimciler Company)',
    period: 'Nov 2026 – present',
    kind: 'leadership',
    current: true,
    bullets: [
      "Ran IT for GirCo's student-founder hackathon: presentation setups, the venue network and on-the-spot help for teams.",
      "Joined GirCo's technical team; planning its next three months of events and hackathons.",
    ],
  },
  {
    title: 'Machine Learning Intern (Erasmus+)',
    org: 'Amsterdam UMC',
    location: 'Amsterdam, Netherlands',
    period: 'Summer 2026',
    kind: 'internship',
    bullets: [
      'Built a calibrated XGBoost model on MIMIC-IV v3.1 that predicts 30-day post-discharge mortality for patients aged 70+ (172,575 admissions from 68,328 patients), to support advance-care-planning triage.',
      'Engineered 77 clinically justified features from ~22.5 GB of raw EHR tables with DuckDB and polars, then reduced them to 33 so the model can be adapted to other hospitals’ data.',
      'AUROC 0.898, beating the LACE clinical score by +0.125 AUROC under GroupKFold validation, with SHAP explainability and TRIPOD+AI reporting.',
      'Manuscript in preparation with my Amsterdam UMC supervisors. Code and results are withheld until publication; no patient data will ever be published.',
    ],
    stack: ['Python', 'XGBoost', 'DuckDB', 'polars', 'SHAP', 'scikit-learn'],
  },
  {
    title: 'Undergraduate Researcher (PURE) — Machine Learning for Biomedical Alloys',
    org: 'Sabancı University · Advisor: Dr. Azizeh Hosseinjany',
    period: 'Feb – June 2026',
    kind: 'research',
    bullets: [
      'Benchmarked Ridge, Lasso, SVR, Random Forest, Gradient Boosting, XGBoost and neural networks on 368 shape-memory-alloy records for 3 implant properties: Ni-ion release of NiTi, superelastic strain of β-Ti, and elastic modulus of low-modulus Ti.',
      'Reproduced a published neural network for NiTi nickel-ion release (test R² = 0.92) after exploratory analysis and target transforms.',
    ],
    stack: ['Python', 'scikit-learn', 'XGBoost', 'pandas'],
  },
  {
    title: 'Learning Assistant — DSA 210 Introduction to Data Science',
    org: 'Sabancı University · Supervisor: Dr. Öznur Taştan',
    period: 'Spring 2026',
    kind: 'teaching',
    bullets: [
      'Supported 23 students in Python data science: exploratory analysis and ML with scikit-learn.',
      'Graded each milestone of their term projects and answered questions on project work and course material.',
    ],
    stack: ['Python', 'scikit-learn', 'pandas', 'Matplotlib'],
  },
  {
    title: 'Head of BioTech · Hackathon Co-organizer & Technical Mentor',
    org: 'Deep Technologies Club, Sabancı University',
    period: '2026 – present', // TODO(emir): confirm Head of BioTech start date
    kind: 'leadership',
    current: true,
    bullets: [
      "Co-organised Sabancı's first hackathon (May 2026), a medical-AI startup event with ~200 applicants and 20 teams. Led its technical side and mentored teams; partners including Insider One ran mock interviews for participants.",
      'DeepMyelinAI (Teknofest 2026, AI in Healthcare): recruited and led a 7-person multidisciplinary team proposing an explainable multiple-sclerosis decision-support system. Did the paper review and gathered 3 data types (tabular blood data, MRI, CSF). The proposal was not accepted.',
    ],
  },
  {
    title: 'Undergraduate Researcher (PURE) — Human–AI Interaction in Medical Risk Prediction',
    org: 'Sabancı University · Advisor: Dr. Polat Göktaş · team of 2',
    period: '2025 – 2026',
    kind: 'research',
    bullets: [
      'Scientometric analysis of 258 Web of Science papers (2010–2025) on explainable AI, clinician trust and trustworthy-AI regulation (FDA, EU AI Act) in medical risk prediction.',
      'Mapped growth, collaboration networks and thematic clusters, and identified research gaps.',
    ],
    stack: ['R', 'bibliometrix'],
  },
];

/** Aggregate count shown on the home page ("08+ roles & research projects"). */
export const roleCount = PRIVATE_EXPERIENCE.length;

export interface Project {
  title: string;
  role: string;
  period: string;
  context?: string;
  award?: string;
  bullets: string[];
  stack: string[];
  link?: string;
  status?: 'in progress';
}

export const PRIVATE_PROJECTS: Project[] = [
  {
    title: 'Clinical Multi-Agent Assistant',
    role: 'Agent Developer (team of 4)',
    period: 'Oct 2026 – present',
    context: 'CS 48012 Agentic AI Systems',
    status: 'in progress',
    bullets: [
      'Prepares a case for a clinician through patient intake, an urgency estimate with guideline citations, and a check of the clinician’s note against the patient’s account. It never diagnoses or prescribes.',
      'Built 4 workers on the Claude API (case-state extractor, adaptive intake, triage, citation-grounded guideline retrieval) and the team’s shared model adapter: ~1,900 lines of Python with 70 automated tests.',
      'Wrote the 35-flag red-flag registry (NHS and peer-reviewed sources) behind the code gate that escalates emergencies to a clinician before any triage call. Every extracted symptom must quote the patient verbatim, checked in code, so a hallucinated symptom can’t fire the gate and “I don’t know” is never read as “no”.',
      'Co-designed a pre-registered evaluation: ~150 cases, adaptive intake vs fixed questionnaires at the same 5-question budget, Holm-corrected McNemar tests.',
    ],
    stack: ['Claude API', 'Python', 'Multi-agent orchestration', 'pytest'],
  },
  {
    title: 'Peshin — Receivables Marketplace on Avalanche',
    role: 'Technical Lead (team of 3, with Ada Derviş Sarabil and Naz Zağlı)', // TODO(emir): confirm "Technical Lead" title
    period: 'Dec 2026',
    context: '4Vision × Team1 Türkiye DeFi Hackathon',
    bullets: [
      'In 3 days shipped a B2B SaaS marketplace where licensed factoring companies fund Turkish exporters’ receivables in dollars, on our own Avalanche L1.',
      'Shipped 3 verified smart contracts with 150 tests, a live marketplace, a read-only API, and an MCP server that lets an analyst query the platform from their own AI assistant: every answer cites the on-chain block behind it, and the server refuses to move money. Plus a full security sweep with the findings published.',
      'None of us had written a smart contract before. I ran the build by directing AI coding agents in parallel and reviewing their work each morning.',
    ],
    stack: ['Smart contracts', 'Avalanche L1', 'MCP', 'AI coding agents'],
  },
  {
    title: 'peanøttsmør — Verified Financial Analysis Agent',
    role: 'Agent & Analytics Developer (team of 4)',
    period: 'Sept 2026',
    context: 'KKB Hackathon 2026',
    bullets: [
      'Built the LangGraph orchestration (plan → execute → verify → evidence) for a Turkish-language agent over Turkish banking data (BDDK, EVDS; ~54k series). The LLM plans and selects tools but never computes: an independent verifier re-derives every published number.',
      'Wrote the agent’s time-series tools (change-point detection, anomaly detection, lagged association with assumption guards) and the tool contract the team built against.',
      'Ran on a 27B open-weights model with no native tool calling, using our own structured-output layer. The team’s 1,964-test offline harness traced 95–99% of latency to the planner; switching the model cut a typical question from 34 s to 12 s.',
    ],
    stack: ['LangGraph', 'Python', 'Open-weights LLM', 'Structured outputs'],
  },
  {
    title: 'Greenwashing Litigation-Risk Scorer',
    role: 'ML Developer (team of 5)',
    period: 'April 2026',
    context: 'ELSA Lawathon 2026',
    award: '2nd place · ₺20,000 prize / seed funding',
    bullets: [
      'LLM pipeline (GPT-4o-mini, JSON output) that flags greenwashing risk in sustainability reports: a 42-term filter selects candidate sentences; the model quotes each risky phrase, matches it to one of 8 real precedents (e.g. the DWS €19M fine) and cites the relevant regulation (EU Green Claims Directive, SFDR).',
      'Added PDF/DOCX extraction, a weighted safe / grey / litigable score, and a keyword fallback for when the LLM is unavailable.',
    ],
    stack: ['OpenAI API', 'Python', 'Structured outputs', 'PDF/DOCX parsing'],
  },
  {
    title: 'FormCheck — Camera-Based Rehab Exercise Feedback',
    role: 'Developer (1-day build, team)', // TODO(emir): team size
    period: '2026', // TODO(emir): month
    context: 'Medical-AI Hackathon (Devpost)', // TODO(emir): exact hackathon name
    bullets: [
      'Browser tool that watches a home-rehabilitation exercise through a phone or laptop camera, counts reps and says right away whether form broke a specific rule.',
      'No ML judges form: MediaPipe tracks 33 body points, the code measures joint angles, and one fixed, explainable rule per exercise decides.',
      'Tested on held-out people from the REHAB24-6 lab dataset; results reported as measured. Only squat and leg abduction passed validation and give feedback; the other 4 exercises show “not validated”.',
    ],
    stack: ['MediaPipe', 'JavaScript', 'Rule-based evaluation'],
  },
  {
    title: 'OI-Pred — Variant Pathogenicity Predictor for Osteogenesis Imperfecta',
    role: 'Lead Developer',
    period: 'Sept 2025 – Jan 2026',
    context: 'ENS 210 Computational Biology',
    bullets: [
      'Random Forest that classifies COL1A1/COL1A2 variants as pathogenic or benign: 97.3% ± 0.8% accuracy and 0.98 MCC in 5-fold cross-validation, after comparing 4 ML algorithms.',
      '25 disease-specific features, including glycine substitutions in the collagen triple helix.',
      'On 154 shared missense variants it beat the generic SIFT tool on MCC (0.979 vs 0.614) and specificity (99.9% vs 46.7%).',
    ],
    stack: ['Python', 'scikit-learn', 'Biopython'],
    link: 'https://github.com/EmirC356/ENS210_Project',
  },
  {
    title: 'E-Commerce Platform',
    role: 'Full-Stack Developer (team of 5)',
    period: 'Fall 2025',
    context: 'CS 308 Software Engineering',
    bullets: [
      'Django REST Framework backend, React/Vite frontend, PostgreSQL, JWT auth: product catalogue, cart, checkout, orders, reviews and wishlist.',
      'Agile collaboration via Git and Jira.',
    ],
    stack: ['Django REST Framework', 'React', 'Vite', 'PostgreSQL', 'JWT', 'Git', 'Jira'],
  },
  {
    title: 'This website (emirceylan.com)',
    role: 'Developer',
    period: 'Spring 2024 – present',
    bullets: [
      'Originally self-hosted in Docker with persistent storage and a Firebase backend; now an Astro static site that deploys on every push to main, with a Supabase-backed visitor drawing gallery and a git-based CMS.',
    ],
    stack: ['Astro', 'Tailwind CSS', 'TypeScript', 'Supabase', 'Docker', 'Vercel'],
    link: 'https://github.com/EmirCeylan356/EmirCeylanWebsite',
  },
];

export const PRIVATE_EDUCATION = {
  school: 'Sabancı University',
  location: 'Istanbul, Türkiye',
  degree: 'B.Sc. in Computer Science and Engineering',
  period: 'Sept 2023 – June 2027',
  notes: [
    'Ranked 7,004th nationally in the YKS; 50% merit scholarship. Dean’s List (Honor), Fall 2025.',
    'AI coursework: CS 412 Machine Learning, CS 415 Introduction to Deep Learning, CS 445 Natural Language Processing, CS 48012 Agentic AI Systems, DSA 210 Introduction to Data Science, ENS 210 Computational Biology.',
    'Other coursework: Data Structures, Algorithms, Discrete Mathematics, Bioinformatics, CS 449 Human–Computer Interaction, CS 405 Computer Graphics.',
  ],
};

export const PRIVATE_LEADERSHIP = [
  'Head of BioTech, Deep Technologies Club (2026 – present)',
  'Hackathon Organizing Team (IT), GirCo (Nov 2026 – present)',
  'President, Sabancı University Archery Club (2024 – 2025)',
];

export const PRIVATE_CERTIFICATIONS = [
  'Machine Learning — Stanford / Andrew Ng (Coursera)',
  'Bioinformatics Specialization — UC San Diego (Coursera)',
];

/** One-line title under the name on the CV / recruiter page. */
export const CV_TITLE = 'Computer Science student — applied AI: LLM agents, evaluation, ML on real-world data';

/** Two-line intro for the recruiter page: who + what he is looking for. */
export const PRIVATE_INTRO = {
  who: 'Computer Science student at Sabancı University (graduating June 2027) who builds applied AI systems and the evaluation that keeps them honest. Started in medical AI (a mortality-prediction model at Amsterdam UMC, explainable-AI research, a surgical-video benchmark); now LLM agents for finance, legal-risk scoring, multi-agent clinical triage, and full-stack systems real organisations run on.',
  lookingFor: 'Looking for paid applied AI / ML / software work, in Istanbul or remote, that I can hold alongside senior year (2026–27).',
};

/** Static PDF generated by scripts/build-cv-pdf.mjs. Committed to the repo. */
export const CV_PDF_PATH = '/cv-4b8b954c2493/Emir_Ceylan_CV.pdf';

export const CV_SUMMARY =
  'Computer Science student (graduating June 2027) who builds applied AI systems and the evaluation that keeps them honest: LLM agents for financial analysis and legal-risk scoring, multi-agent clinical triage, and calibrated ML on real clinical data, plus a Django system running in production for a ~500-student school. Medical AI taught me to build where mistakes are expensive: verify outputs, calibrate, abstain when unsure, and keep safety-critical logic in code. Seeking applied AI, ML or software roles.';

/** Words that must never appear in a public page's HTML. Used by scripts/privacy-check.mjs. */
export const PRIVATE_TERMS = [
  'amsterdam', 'umc', 'mimic', 'elsa', 'lawathon', 'osteogenesis', 'imperfecta', 'göktaş', 'goktas', 'hosseinjany',
  'taştan', 'tastan', 'ens 210', 'ens210', 'cs308', 'cs 308', 'dsa 210', 'dsa210', 'cs204', 'cs300', 'lace', 'hospital score',
  'deepmyelin', 'teknofest', 'petase', 'github.com/emirc356/ens',
  'dansart', 'dansis', 'surgevidence', 'ens 491', 'ens 492', 'girco', 'girişimciler', 'insider one',
  'peshin', '4vision', 'team1', 'avalanche', 'sarabil', 'zağlı', 'peanøttsmør', 'kkb', 'bddk', 'evds',
  'formcheck', 'rehab24', 'devpost', 'oi-pred', 'cs 48012', 'cs48012', 'cs 445', 'cs 412', 'cs 415',
];
