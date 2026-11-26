// Shared result types for resume parsing, ATS analysis and interview prep.
// Both the AI path (Lovable AI gateway) and the deterministic fallback engine
// return these shapes, so the UI never has to care which one produced them.

export type Engine = "ai" | "heuristic";

export interface ExperienceEntry {
  role?: string;
  company?: string;
  period?: string;
  description?: string;
}

export interface EducationEntry {
  degree?: string;
  school?: string;
  period?: string;
}

export interface ProjectEntry {
  name?: string;
  description?: string;
}

export interface ParsedResume {
  name?: string;
  email?: string;
  phone?: string;
  headline?: string;
  summary?: string;
  skills: string[];
  experience?: ExperienceEntry[];
  education?: EducationEntry[];
  certifications?: string[];
  projects?: ProjectEntry[];
  engine?: Engine;
}

export interface AtsAnalysis {
  overall_score: number;
  keyword_score: number;
  skills_score: number;
  experience_score: number;
  semantic_score: number;
  matched_keywords: string[];
  missing_keywords: string[];
  strengths: string[];
  improvements: string[];
  recommended_skills: string[];
  engine: Engine;
}

export type QuestionCategory = "technical" | "behavioral" | "project" | "hr";

export interface InterviewQuestion {
  category: QuestionCategory | string;
  question: string;
  sample_answer: string;
  tip: string;
  follow_up?: string;
}

export interface InterviewSet {
  questions: InterviewQuestion[];
  engine: Engine;
}

export interface AnswerFeedback {
  score: number;
  strengths: string[];
  improvements: string[];
  follow_up: string;
  engine: Engine;
}

export interface LearningStep {
  skill: string;
  phase: string;
  action: string;
  resource?: string;
}

export type Difficulty = "junior" | "mid" | "senior";
