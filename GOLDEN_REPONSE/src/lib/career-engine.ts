// Deterministic resume / ATS / interview engine.
//
// Used as a fallback whenever the AI gateway is unavailable (no LOVABLE_API_KEY,
// rate limits, exhausted credits, network errors, malformed AI output). It is
// pure TypeScript with no network access, so results are reproducible and the
// app stays usable in local development without any AI credentials.

import type {
  AnswerFeedback,
  AtsAnalysis,
  Difficulty,
  EducationEntry,
  ExperienceEntry,
  InterviewQuestion,
  InterviewSet,
  LearningStep,
  ParsedResume,
  ProjectEntry,
} from "./career-types";

/* ------------------------------------------------------------------ */
/* Skill dictionary                                                    */
/* ------------------------------------------------------------------ */

type SkillCategory = "language" | "frontend" | "backend" | "data" | "cloud" | "practice" | "soft";

interface SkillDef {
  name: string;
  category: SkillCategory;
  aliases?: string[];
  docs?: string;
}

const SKILLS: SkillDef[] = [
  // Languages
  { name: "JavaScript", category: "language", aliases: ["js", "ecmascript", "es6"] },
  {
    name: "TypeScript",
    category: "language",
    aliases: ["ts"],
    docs: "https://www.typescriptlang.org/docs/",
  },
  { name: "Python", category: "language", docs: "https://docs.python.org/3/tutorial/" },
  { name: "Java", category: "language" },
  { name: "Kotlin", category: "language" },
  { name: "Swift", category: "language" },
  { name: "Go", category: "language", aliases: ["golang"], docs: "https://go.dev/doc/" },
  { name: "Rust", category: "language", docs: "https://doc.rust-lang.org/book/" },
  { name: "C++", category: "language", aliases: ["cpp"] },
  { name: "C#", category: "language", aliases: ["csharp"] },
  { name: "Ruby", category: "language" },
  { name: "PHP", category: "language" },
  { name: "Scala", category: "language" },
  { name: "SQL", category: "data" },
  { name: "Bash", category: "language", aliases: ["shell scripting"] },
  { name: "HTML", category: "frontend", aliases: ["html5"] },
  { name: "CSS", category: "frontend", aliases: ["css3", "sass", "scss"] },
  // Frontend
  {
    name: "React",
    category: "frontend",
    aliases: ["react.js", "reactjs"],
    docs: "https://react.dev/learn",
  },
  { name: "Next.js", category: "frontend", aliases: ["nextjs"], docs: "https://nextjs.org/docs" },
  { name: "Vue", category: "frontend", aliases: ["vue.js", "vuejs"] },
  { name: "Angular", category: "frontend" },
  { name: "Svelte", category: "frontend" },
  { name: "Redux", category: "frontend" },
  { name: "Tailwind CSS", category: "frontend", aliases: ["tailwind"] },
  { name: "React Native", category: "frontend" },
  { name: "Flutter", category: "frontend" },
  { name: "Accessibility", category: "frontend", aliases: ["a11y", "wcag"] },
  // Backend
  {
    name: "Node.js",
    category: "backend",
    aliases: ["node", "nodejs"],
    docs: "https://nodejs.org/en/learn",
  },
  { name: "Express", category: "backend", aliases: ["express.js"] },
  { name: "Django", category: "backend" },
  { name: "Flask", category: "backend" },
  { name: "FastAPI", category: "backend", docs: "https://fastapi.tiangolo.com/tutorial/" },
  { name: "Spring Boot", category: "backend", aliases: ["spring framework"] },
  { name: ".NET", category: "backend", aliases: ["dotnet", "asp.net"] },
  { name: "Ruby on Rails", category: "backend", aliases: ["rails"] },
  { name: "GraphQL", category: "backend", docs: "https://graphql.org/learn/" },
  { name: "REST APIs", category: "backend", aliases: ["rest", "restful", "rest api"] },
  { name: "gRPC", category: "backend" },
  { name: "Microservices", category: "backend", aliases: ["microservice"] },
  { name: "Kafka", category: "backend", aliases: ["apache kafka"] },
  { name: "RabbitMQ", category: "backend" },
  // Data
  {
    name: "PostgreSQL",
    category: "data",
    aliases: ["postgres"],
    docs: "https://www.postgresql.org/docs/current/tutorial.html",
  },
  { name: "MySQL", category: "data" },
  { name: "MongoDB", category: "data", aliases: ["mongo"] },
  { name: "Redis", category: "data", docs: "https://redis.io/docs/latest/" },
  { name: "Elasticsearch", category: "data" },
  { name: "DynamoDB", category: "data" },
  { name: "Snowflake", category: "data" },
  { name: "Spark", category: "data", aliases: ["apache spark", "pyspark"] },
  { name: "Airflow", category: "data", aliases: ["apache airflow"] },
  { name: "dbt", category: "data" },
  { name: "Pandas", category: "data" },
  { name: "NumPy", category: "data" },
  { name: "Machine Learning", category: "data", aliases: ["ml"] },
  { name: "Deep Learning", category: "data" },
  { name: "PyTorch", category: "data", docs: "https://pytorch.org/tutorials/" },
  { name: "TensorFlow", category: "data" },
  { name: "scikit-learn", category: "data", aliases: ["sklearn"] },
  { name: "NLP", category: "data", aliases: ["natural language processing"] },
  {
    name: "LLMs",
    category: "data",
    aliases: ["llm", "large language models", "generative ai", "genai"],
  },
  { name: "LangChain", category: "data" },
  { name: "Data Analysis", category: "data", aliases: ["data analytics"] },
  { name: "Tableau", category: "data" },
  { name: "Power BI", category: "data", aliases: ["powerbi"] },
  { name: "Excel", category: "data" },
  // Cloud & infra
  {
    name: "AWS",
    category: "cloud",
    aliases: ["amazon web services"],
    docs: "https://aws.amazon.com/getting-started/",
  },
  { name: "GCP", category: "cloud", aliases: ["google cloud", "google cloud platform"] },
  { name: "Azure", category: "cloud", aliases: ["microsoft azure"] },
  {
    name: "Docker",
    category: "cloud",
    aliases: ["containers"],
    docs: "https://docs.docker.com/get-started/",
  },
  {
    name: "Kubernetes",
    category: "cloud",
    aliases: ["k8s"],
    docs: "https://kubernetes.io/docs/tutorials/",
  },
  {
    name: "Terraform",
    category: "cloud",
    docs: "https://developer.hashicorp.com/terraform/tutorials",
  },
  {
    name: "CI/CD",
    category: "cloud",
    aliases: ["ci cd", "continuous integration", "continuous delivery"],
  },
  { name: "GitHub Actions", category: "cloud" },
  { name: "Jenkins", category: "cloud" },
  { name: "Linux", category: "cloud" },
  { name: "Serverless", category: "cloud", aliases: ["lambda"] },
  {
    name: "Observability",
    category: "cloud",
    aliases: ["monitoring", "prometheus", "grafana", "datadog"],
  },
  // Practices
  { name: "Git", category: "practice", aliases: ["github", "gitlab"] },
  {
    name: "Testing",
    category: "practice",
    aliases: ["unit testing", "jest", "pytest", "tdd", "cypress", "playwright"],
  },
  { name: "Agile", category: "practice", aliases: ["scrum", "kanban"] },
  { name: "System Design", category: "practice", aliases: ["distributed systems", "scalability"] },
  {
    name: "Security",
    category: "practice",
    aliases: ["owasp", "application security", "oauth", "jwt"],
  },
  { name: "Performance Optimization", category: "practice", aliases: ["performance tuning"] },
  { name: "Data Structures", category: "practice", aliases: ["algorithms"] },
  { name: "Figma", category: "practice" },
  // Soft skills
  { name: "Leadership", category: "soft", aliases: ["led", "mentored", "mentoring", "mentorship"] },
  { name: "Communication", category: "soft", aliases: ["stakeholder management", "presentations"] },
  { name: "Collaboration", category: "soft", aliases: ["cross-functional", "teamwork"] },
  { name: "Problem Solving", category: "soft", aliases: ["problem-solving", "troubleshooting"] },
  { name: "Project Management", category: "soft", aliases: ["roadmap", "planning"] },
];

const RELATED: Record<string, string[]> = {
  React: ["TypeScript", "Testing", "Accessibility"],
  "Next.js": ["React", "TypeScript"],
  "Node.js": ["TypeScript", "REST APIs", "Testing"],
  Python: ["Testing", "SQL"],
  Docker: ["Kubernetes", "CI/CD"],
  Kubernetes: ["Docker", "Terraform", "Observability"],
  AWS: ["Terraform", "Docker", "Serverless"],
  "Machine Learning": ["Python", "PyTorch", "scikit-learn"],
  LLMs: ["Python", "LangChain", "NLP"],
  Microservices: ["Docker", "Kubernetes", "Observability"],
  PostgreSQL: ["SQL", "Redis"],
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/#-]/g, "\\$&");
const termRegex = (term: string) =>
  new RegExp(`(?<![a-z0-9+#.])${escapeRe(term.toLowerCase())}(?![a-z0-9+#])`, "i");

const SKILL_PATTERNS = SKILLS.map((s) => ({
  def: s,
  // Short ambiguous tokens ("go", "ts", "js", "ml", "node") only count when written
  // in a technical form, so "go to market" is not counted as the Go language.
  patterns: [s.name, ...(s.aliases ?? [])]
    .filter((t) => !["go", "ts", "led", "planning", "roadmap", "rest"].includes(t.toLowerCase()))
    .map(termRegex),
}));

/** Skills from the dictionary that appear in the given text (canonical names). */
export function findSkills(text: string): string[] {
  const t = ` ${text} `;
  const found = new Set<string>();
  for (const { def, patterns } of SKILL_PATTERNS) {
    if (patterns.some((p) => p.test(t))) found.add(def.name);
  }
  // Explicit forms for ambiguous short names.
  if (/\bgolang\b|\bgo\s*(?:lang|developer|engineer|programming)\b|\bgo,|,\s*go\b/i.test(t))
    found.add("Go");
  if (/\bREST(?:ful)?\b/.test(t)) found.add("REST APIs");
  if (/\b(?:led|mentored)\b/i.test(t)) found.add("Leadership");
  return [...found];
}

const skillDef = (name: string) => SKILLS.find((s) => s.name === name);

/* ------------------------------------------------------------------ */
/* Text utilities                                                      */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set(
  `a about above after again against all also am an and any are as at be because been before being
  below between both but by can could did do does doing down during each few for from further had has
  have having he her here hers him his how i if in into is it its itself just me more most my no nor
  not now of off on once only or other our ours out over own same she should so some such than that the
  their theirs them then there these they this those through to too under until up very was we were what
  when where which while who whom why will with would you your yours etc using use used within across
  per via able ability strong excellent good great plus including include includes work working works
  experience experienced years year role team teams company job candidate candidates looking join
  responsibilities requirements required preferred qualifications skills skill knowledge understanding
  familiarity proficiency proficient must nice have well new opportunity position environment based
  help build building ensure day days time make other others like etc. we're you'll you're our.`
    .split(/\s+/)
    .filter(Boolean),
);

const stem = (w: string) =>
  w.length > 5 ? w.replace(/(ing|ers|er|ed|es|s|ly|ment|ments|ions|ion)$/, "") : w;

function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z0-9+#.]*[a-z0-9+#]|[a-z]/g) ?? [])
    .map((w) => w.replace(/\.$/, ""))
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

function termFreq(words: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const w of words) {
    const s = stem(w);
    m.set(s, (m.get(s) ?? 0) + 1);
  }
  return m;
}

function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [k, v] of a) {
    na += v * v;
    const bv = b.get(k);
    if (bv) dot += v * bv;
  }
  for (const v of b.values()) nb += v * v;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const unique = <T>(arr: T[]) => [...new Set(arr)];

/* ------------------------------------------------------------------ */
/* Resume parsing                                                      */
/* ------------------------------------------------------------------ */

const SECTION_HEADINGS: Record<string, RegExp> = {
  summary: /^(?:professional\s+)?(?:summary|profile|objective|about(?: me)?)\b/i,
  experience: /^(?:work\s+|professional\s+)?(?:experience|employment(?: history)?|work history)\b/i,
  education: /^(?:education|academic background)\b/i,
  skills: /^(?:technical\s+|core\s+)?(?:skills|technologies|tech stack|competencies)\b/i,
  projects: /^(?:personal\s+|selected\s+|key\s+)?projects\b/i,
  certifications: /^(?:certifications?|licenses?(?: & certifications)?|courses)\b/i,
  achievements: /^(?:achievements|awards|honors)\b/i,
};

function splitSections(text: string): Record<string, string[]> {
  const out: Record<string, string[]> = { header: [] };
  let current = "header";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line) continue;
    const short = line.length < 40 ? line.replace(/[:|•\-–]+$/, "").trim() : "";
    const hit = short && Object.entries(SECTION_HEADINGS).find(([, re]) => re.test(short));
    if (hit) {
      current = hit[0];
      out[current] ??= [];
      continue;
    }
    out[current] ??= [];
    out[current].push(line);
  }
  return out;
}

const DATE_RANGE =
  /((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?((?:19|20)\d{2})\s*(?:-|–|—|to)\s*((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?((?:19|20)\d{2}|present|current|now)/gi;

/** Rough total years of experience from explicit "N years" claims or date ranges. */
export function estimateYears(text: string): number {
  const claims = [...text.matchAll(/(\d{1,2})\+?\s*(?:years|yrs)/gi)].map((m) => Number(m[1]));
  const now = new Date().getFullYear();
  let earliest = Infinity;
  let latest = 0;
  for (const m of text.matchAll(DATE_RANGE)) {
    const start = Number(m[2]);
    const end = /\d/.test(m[4]) ? Number(m[4]) : now;
    if (start <= end && start > 1970) {
      earliest = Math.min(earliest, start);
      latest = Math.max(latest, end);
    }
  }
  const span = Number.isFinite(earliest) ? latest - earliest : 0;
  return Math.max(span, ...claims.filter((c) => c < 45), 0);
}

export function parseResumeHeuristic(text: string): ParsedResume {
  const sections = splitSections(text);
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0];
  const phone = text
    .match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{3,4}[\s.-]?\d{3,4}(?:[\s.-]?\d{2,4})?/g)
    ?.find((p) => p.replace(/\D/g, "").length >= 9);

  const firstLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5);
  const nameCandidate = firstLines
    .map((l) => l.split(/\s{2,}|\||,|•/)[0].trim())
    .find((l) => /^[A-Z][a-zA-Z'.-]+(?:\s+[A-Z][a-zA-Z'.-]+){1,3}$/.test(l));
  const headline = firstLines.find(
    (l) => l !== nameCandidate && !l.includes("@") && !/\d{3}/.test(l) && l.length < 80,
  );

  const experience: ExperienceEntry[] = [];
  const expLines = sections.experience ?? [];
  let currentEntry: ExperienceEntry | null = null;
  for (const line of expLines) {
    const dates = line.match(DATE_RANGE)?.[0];
    if (dates) {
      if (currentEntry) experience.push(currentEntry);
      const header = line
        .replace(dates, "")
        .replace(/[|,–—-]\s*$/, "")
        .trim();
      const [role, company] = header.split(/\s+(?:at|@|\||,|–|—|-)\s+/);
      currentEntry = {
        role: role?.trim(),
        company: company?.trim(),
        period: dates,
        description: "",
      };
    } else if (currentEntry) {
      currentEntry.description = `${currentEntry.description ?? ""} ${line}`.trim();
    } else {
      currentEntry = { role: line, description: "" };
    }
  }
  if (currentEntry) experience.push(currentEntry);

  const education: EducationEntry[] = (sections.education ?? [])
    .filter(
      (l) =>
        /\b(b\.?s\.?c?|b\.?a|b\.?tech|b\.?e|m\.?s\.?c?|m\.?a|m\.?tech|mba|ph\.?d|bachelor|master|doctor|diploma|associate)\b/i.test(
          l,
        ) || /university|college|institute|school/i.test(l),
    )
    .slice(0, 5)
    .map((l) => {
      const period = l.match(DATE_RANGE)?.[0] ?? l.match(/(?:19|20)\d{2}/)?.[0];
      const [degree, school] = l.replace(period ?? "", "").split(/\s*(?:,|\||–|—| - | at )\s*/);
      return { degree: degree?.trim(), school: school?.trim(), period };
    });

  const certifications = unique([
    ...(sections.certifications ?? []),
    ...text
      .split(/\r?\n/)
      .filter((l) => /\bcertified\b|\bcertification\b/i.test(l) && l.length < 120),
  ]).slice(0, 10);

  const projects: ProjectEntry[] = (sections.projects ?? []).slice(0, 8).map((l) => {
    const [name, ...rest] = l.split(/\s*[:|–—]\s+|\s+-\s+/);
    return { name: name.trim(), description: rest.join(" - ").trim() };
  });

  return {
    name: nameCandidate,
    email,
    phone: phone?.trim(),
    headline,
    summary: (sections.summary ?? []).join(" ").slice(0, 600) || undefined,
    skills: findSkills(text),
    experience: experience.slice(0, 10),
    education,
    certifications,
    projects,
    engine: "heuristic",
  };
}

/* ------------------------------------------------------------------ */
/* ATS analysis                                                        */
/* ------------------------------------------------------------------ */

const ACTION_VERBS =
  /\b(built|designed|developed|led|launched|shipped|improved|reduced|increased|optimized|implemented|architected|automated|migrated|delivered|owned|created|managed|scaled|mentored)\b/gi;

function extractJdKeywords(jd: string, jdSkills: string[]): string[] {
  const tf = new Map<string, number>();
  for (const w of tokens(jd)) {
    if (/^\d/.test(w)) continue;
    tf.set(w, (tf.get(w) ?? 0) + 1);
  }
  const skillLower = new Set(jdSkills.map((s) => s.toLowerCase()));
  const terms = [...tf.entries()]
    .filter(([w, n]) => n >= 2 && !skillLower.has(w))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([w]) => w);
  return unique([...jdSkills, ...terms]);
}

export function analyzeAtsHeuristic(input: {
  resumeText: string;
  jobTitle?: string;
  jobDescription: string;
}): AtsAnalysis {
  const { resumeText, jobDescription } = input;
  const jd = `${input.jobTitle ?? ""}\n${jobDescription}`;
  const resumeLower = ` ${resumeText.toLowerCase()} `;

  const jdSkills = findSkills(jd);
  const resumeSkills = new Set(findSkills(resumeText));
  const keywords = extractJdKeywords(jd, jdSkills);

  const isPresent = (k: string) =>
    resumeSkills.has(k) ||
    termRegex(k).test(resumeLower) ||
    resumeLower.includes(stem(k.toLowerCase()));
  const matched = keywords.filter(isPresent);
  const missing = keywords.filter((k) => !isPresent(k));

  const matchedSkills = jdSkills.filter((s) => resumeSkills.has(s));
  const missingSkills = jdSkills.filter((s) => !resumeSkills.has(s));

  // Keyword score: skills count double vs. generic JD terms.
  const weight = (k: string) => (jdSkills.includes(k) ? 2 : 1);
  const totalW = keywords.reduce((n, k) => n + weight(k), 0);
  const matchedW = matched.reduce((n, k) => n + weight(k), 0);
  const keyword_score = totalW ? clamp((matchedW / totalW) * 100) : 50;

  // Skills alignment: hard-skill coverage, soft skills weighted lower.
  const hard = jdSkills.filter((s) => skillDef(s)?.category !== "soft");
  const soft = jdSkills.filter((s) => skillDef(s)?.category === "soft");
  const hardCov = hard.length ? hard.filter((s) => resumeSkills.has(s)).length / hard.length : 0.6;
  const softCov = soft.length ? soft.filter((s) => resumeSkills.has(s)).length / soft.length : 0.6;
  const skills_score = clamp((hardCov * 0.85 + softCov * 0.15) * 100);

  // Experience relevance: years vs. requirement, seniority match, quantified impact.
  const required = Math.max(
    0,
    ...[...jobDescription.matchAll(/(\d{1,2})\+?\s*(?:years|yrs)/gi)].map((m) => Number(m[1])),
  );
  const years = estimateYears(resumeText);
  const yearsRatio = required ? Math.min(1, years / required) : years ? 0.85 : 0.55;
  const quantified = (
    resumeText.match(
      /\d+\s*%|\$\s?\d|\b\d+[kKmM]\b|\b\d{2,}\+?\s+(?:users|customers|requests|engineers)/g,
    ) ?? []
  ).length;
  const verbs = (resumeText.match(ACTION_VERBS) ?? []).length;
  const experience_score = clamp(
    yearsRatio * 70 + Math.min(quantified, 6) * 3 + Math.min(verbs, 10) * 1.2,
  );

  // "Semantic" score: cosine similarity over stemmed term-frequency vectors.
  // Strong matches typically land around 0.4-0.65, so the raw value is rescaled.
  const sim = cosine(termFreq(tokens(resumeText)), termFreq(tokens(jd)));
  const semantic_score = clamp((sim / 0.65) * 100);

  // Dynamic weighting: skill-heavy JDs lean on skills; JDs with explicit year
  // requirements lean more on experience.
  const w = {
    keyword: 0.25,
    skills: jdSkills.length >= 5 ? 0.35 : 0.25,
    experience: required ? 0.25 : 0.15,
    semantic: 0.2,
  };
  const wSum = w.keyword + w.skills + w.experience + w.semantic;
  const overall_score = clamp(
    (keyword_score * w.keyword +
      skills_score * w.skills +
      experience_score * w.experience +
      semantic_score * w.semantic) /
      wSum,
  );

  const sections = splitSections(resumeText);
  const strengths: string[] = [];
  const improvements: string[] = [];

  if (matchedSkills.length)
    strengths.push(
      `Covers ${matchedSkills.length} of ${jdSkills.length} skills named in the job: ${matchedSkills.slice(0, 6).join(", ")}.`,
    );
  if (required && years >= required)
    strengths.push(`Experience (~${years} yrs) meets the ${required}+ year requirement.`);
  if (quantified >= 3)
    strengths.push(`Uses ${quantified} quantified results, which ATS and recruiters reward.`);
  if (verbs >= 6) strengths.push("Bullet points lead with strong action verbs.");
  if (semantic_score >= 70) strengths.push("Overall language closely mirrors the job description.");

  if (missingSkills.length)
    improvements.push(
      `Add evidence for missing required skills: ${missingSkills.slice(0, 6).join(", ")} (only if you genuinely have them).`,
    );
  if (required && years < required)
    improvements.push(
      `The job asks for ${required}+ years; make the dates and scope of each role explicit (currently ~${years} detected).`,
    );
  if (quantified < 3)
    improvements.push(
      "Quantify impact (%, $, latency, users, time saved) in at least three bullets.",
    );
  if (verbs < 6)
    improvements.push("Start bullets with action verbs such as built, led, reduced or shipped.");
  if (!sections.summary?.length)
    improvements.push("Add a 2-3 line summary aligned with the target role title.");
  if (!sections.skills?.length)
    improvements.push("Add a dedicated Skills section so ATS parsers can find your keywords.");
  if (!sections.education?.length)
    improvements.push("Include an Education section (degree, school, year).");
  if (resumeText.length < 1200)
    improvements.push(
      "Resume looks short; expand on responsibilities and outcomes for recent roles.",
    );
  if (resumeText.length > 9000)
    improvements.push("Resume is long; trim older or less relevant roles to keep it to 1-2 pages.");
  if (input.jobTitle && !termRegex(input.jobTitle.split(/\s+/).slice(-1)[0]).test(resumeLower))
    improvements.push(`Mirror the target title "${input.jobTitle}" in your headline or summary.`);
  if (!strengths.length)
    strengths.push("Resume text was extracted successfully and is machine-readable.");

  const related = unique(matchedSkills.flatMap((s) => RELATED[s] ?? [])).filter(
    (s) => !resumeSkills.has(s) && !missingSkills.includes(s),
  );

  return {
    overall_score,
    keyword_score,
    skills_score,
    experience_score,
    semantic_score,
    matched_keywords: matched.slice(0, 30),
    missing_keywords: missing.slice(0, 30),
    strengths,
    improvements: improvements.slice(0, 8),
    recommended_skills: unique([...missingSkills, ...related]).slice(0, 10),
    engine: "heuristic",
  };
}

/* ------------------------------------------------------------------ */
/* Learning plan (derived from analysis results)                       */
/* ------------------------------------------------------------------ */

const CATEGORY_ACTION: Record<SkillCategory, string> = {
  language: "Work through the official tutorial, then rewrite a small existing project in it.",
  frontend: "Build and deploy a small UI feature end-to-end and add it to your portfolio.",
  backend: "Ship a small API using it, with tests and a short README describing the design.",
  data: "Complete a hands-on dataset or query exercise and publish the notebook or write-up.",
  cloud: "Deploy one of your projects with it and document the setup in the repository.",
  practice:
    "Apply it on a real project and capture a concrete before/after example for interviews.",
  soft: "Prepare a STAR story that demonstrates it with a measurable outcome.",
};

export function buildLearningPlan(missing: string[], recommended: string[]): LearningStep[] {
  const skills = unique([...recommended, ...missing])
    .filter((s) => s && s.length < 40)
    .slice(0, 8);
  return skills.map((skill, i) => {
    const def = skillDef(skill);
    const phase = i < 3 ? "Weeks 1-2" : i < 6 ? "Weeks 3-4" : "Weeks 5-6";
    return {
      skill,
      phase,
      action: def
        ? CATEGORY_ACTION[def.category]
        : "Research how the role uses it, then add a concrete example to your resume or portfolio.",
      resource: def?.docs,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Interview questions                                                 */
/* ------------------------------------------------------------------ */

const TECH_TEMPLATES: Record<SkillCategory, Record<Difficulty, string>> = {
  language: {
    junior: "What are the core features of {s} you use most, and why?",
    mid: "Describe a tricky bug you fixed in {s}. How did you find the root cause?",
    senior: "How would you set coding standards and tooling for a large {s} codebase?",
  },
  frontend: {
    junior: "How do you structure components and state in a {s} application?",
    mid: "How have you diagnosed and fixed a performance problem in {s}?",
    senior: "How would you architect a large {s} front end shared by several teams?",
  },
  backend: {
    junior: "Walk through how you would build a simple CRUD API with {s}.",
    mid: "How do you handle errors, validation and versioning in services built with {s}?",
    senior: "How would you scale a system built on {s} to 10x its current traffic?",
  },
  data: {
    junior: "Explain a project where you used {s}. What did the data look like?",
    mid: "How do you validate correctness and performance when working with {s}?",
    senior: "What trade-offs would you weigh when choosing {s} for a new data platform?",
  },
  cloud: {
    junior: "What problem does {s} solve, and how have you used it?",
    mid: "Describe how you set up {s} for a project, including what went wrong.",
    senior: "How would you design reliable, cost-aware infrastructure using {s}?",
  },
  practice: {
    junior: "How do you apply {s} in your day-to-day work?",
    mid: "Give an example where {s} changed the outcome of a project.",
    senior: "How have you introduced or improved {s} across a team?",
  },
  soft: {
    junior: "Tell me about a time you showed {s} early in your career.",
    mid: "Describe a situation that tested your {s}. What did you do?",
    senior: "How do you develop {s} in the people you work with?",
  },
};

const GENERIC_TECH = [
  "Explain a design decision you made with {s} and the trade-offs you considered.",
  "What are common pitfalls with {s}, and how do you avoid them?",
  "How do you test and debug code that relies on {s}?",
];

const BEHAVIORAL = [
  "Tell me about a time you disagreed with a teammate. How did you resolve it?",
  "Describe a project that failed or slipped. What did you learn?",
  "Tell me about a time you had to learn something quickly to deliver.",
  "Describe a time you took ownership of a problem outside your role.",
];

const HR = [
  "Why are you interested in this {r} role?",
  "Where do you see yourself in the next two to three years?",
  "What kind of team culture helps you do your best work?",
];

export function generateInterviewHeuristic(input: {
  resumeText: string;
  jobTitle: string;
  jobDescription?: string;
  difficulty: Difficulty;
  parsed?: ParsedResume | null;
}): InterviewSet {
  const { resumeText, jobTitle, difficulty } = input;
  const resumeSkills = findSkills(resumeText);
  const jdSkills = input.jobDescription ? findSkills(input.jobDescription) : [];
  const overlap = jdSkills.filter((s) => resumeSkills.includes(s));
  const gaps = jdSkills.filter((s) => !resumeSkills.includes(s));
  const hardSkill = (s: string) => skillDef(s)?.category !== "soft";
  const focus = unique([
    ...overlap.filter(hardSkill).slice(0, 3),
    ...gaps.filter(hardSkill).slice(0, 2),
    ...resumeSkills.filter(hardSkill),
  ]).slice(0, 6);

  const questions: InterviewQuestion[] = [];
  const usedCategories = new Set<SkillCategory>();
  let generic = 0;

  for (const skill of focus) {
    const cat = skillDef(skill)?.category ?? "practice";
    const isGap = gaps.includes(skill);
    let question: string;
    if (isGap) {
      question = `This role uses ${skill}. How would you get productive with it, and what related experience do you have?`;
    } else if (!usedCategories.has(cat)) {
      usedCategories.add(cat);
      question = TECH_TEMPLATES[cat][difficulty].replace("{s}", skill);
    } else {
      question = GENERIC_TECH[generic++ % GENERIC_TECH.length].replace("{s}", skill);
    }
    questions.push({
      category: "technical",
      question,
      sample_answer: isGap
        ? `Be honest that ${skill} is newer to you, then connect it to adjacent tools you have used, describe how you would ramp up (docs, a small spike project, pairing), and give a timeline.`
        : `Anchor the answer in one specific project from your resume where you used ${skill}: the context, the decision you made and why, the alternatives you rejected, and the measurable result.`,
      tip:
        difficulty === "senior"
          ? "Talk about trade-offs, failure modes and how you brought others along, not just implementation."
          : "Use a concrete example with numbers; avoid listing features from memory.",
      follow_up: `What would you do differently with ${skill} if you rebuilt that today?`,
    });
  }

  const projects = (input.parsed?.projects ?? []).filter((p) => p.name).slice(0, 2);
  const roles = (input.parsed?.experience ?? []).filter((e) => e.role).slice(0, 2);
  const projectTopics = projects.length
    ? projects.map((p) => `your project "${p.name}"`)
    : roles.length
      ? roles.map((r) => `your work as ${r.role}${r.company ? ` at ${r.company}` : ""}`)
      : ["the project on your resume you are most proud of"];
  for (const topic of projectTopics) {
    questions.push({
      category: "project",
      question: `Walk me through ${topic}. What was your specific contribution?`,
      sample_answer:
        "Outline the goal, the architecture or approach, the part you personally owned, one hard problem and how you solved it, and the outcome in numbers.",
      tip: 'Say "I" for what you did and "we" for the team; interviewers want to know your part.',
      follow_up: "What was the biggest technical risk, and how did you reduce it?",
    });
  }

  const nBehavioral = difficulty === "junior" ? 2 : 3;
  for (const q of BEHAVIORAL.slice(0, nBehavioral)) {
    questions.push({
      category: "behavioral",
      question: q,
      sample_answer:
        "Use STAR: Situation (one sentence of context), Task (your responsibility), Action (2-3 specific steps you took), Result (measurable outcome and what you learned).",
      tip: "Keep it under two minutes and finish with the result, not the backstory.",
      follow_up: "What would the other people involved say about how you handled it?",
    });
  }

  for (const q of HR.slice(0, 2)) {
    questions.push({
      category: "hr",
      question: q.replace("{r}", jobTitle),
      sample_answer: `Connect your recent experience (${resumeSkills.slice(0, 3).join(", ") || "your core skills"}) to what the ${jobTitle} role needs, and show you have researched the company.`,
      tip: "Be specific to this company; generic answers are a red flag.",
      follow_up: "What would make you turn down an offer from us?",
    });
  }

  return { questions, engine: "heuristic" };
}

/* ------------------------------------------------------------------ */
/* Practice answer feedback                                            */
/* ------------------------------------------------------------------ */

export function evaluateAnswerHeuristic(input: {
  question: string;
  answer: string;
  category?: string;
}): AnswerFeedback {
  const { question, answer } = input;
  const words = answer.trim().split(/\s+/).filter(Boolean);
  const n = words.length;
  const strengths: string[] = [];
  const improvements: string[] = [];

  const star = {
    situation: /\b(when|while|at my|in my|our team|the project|context|situation)\b/i.test(answer),
    action:
      /\b(i (?:built|designed|led|wrote|decided|implemented|proposed|created|fixed|reached out|organized|analy[sz]ed))\b/i.test(
        answer,
      ),
    result:
      /\b(result|outcome|reduced|increased|improved|saved|led to|so that|which meant)\b/i.test(
        answer,
      ),
  };
  const quantified = /\d/.test(answer);
  const qTerms = new Set(tokens(question).map(stem));
  const overlap = tokens(answer).filter((w) => qTerms.has(stem(w))).length;

  let score = 30;
  if (n >= 60) score += 15;
  else if (n >= 30) score += 8;
  if (n > 350) score -= 10;
  if (star.situation) score += 10;
  if (star.action) score += 15;
  if (star.result) score += 15;
  if (quantified) score += 10;
  if (overlap >= 2) score += 5;

  if (n >= 60 && n <= 350) strengths.push("Good length: detailed without rambling.");
  if (star.action) strengths.push("Clearly describes actions you personally took.");
  if (star.result) strengths.push("States an outcome.");
  if (quantified) strengths.push("Includes numbers, which makes the impact concrete.");

  if (n < 30)
    improvements.push("Too short; expand with a concrete example (aim for 60-250 words).");
  if (n > 350)
    improvements.push("Too long; cut background and lead with your action and the result.");
  if (!star.situation)
    improvements.push("Set the scene in one sentence: where, when and what was at stake.");
  if (!star.action) improvements.push('Describe your own actions with "I ..." statements.');
  if (!star.result) improvements.push("End with the result and what you learned.");
  if (!quantified)
    improvements.push("Add a number: time saved, % improvement, users affected, or team size.");
  if (overlap < 2) improvements.push("Tie the answer back explicitly to what the question asked.");
  if (!strengths.length)
    strengths.push("You attempted an answer; now give it structure with STAR.");

  return {
    score: clamp(score),
    strengths,
    improvements,
    follow_up: star.result
      ? "How did you measure that result, and what would you change next time?"
      : "What was the final outcome, and how did you know it worked?",
    engine: "heuristic",
  };
}
