import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type { ParsedResume } from "./career-types";

export type ResumeRow = Tables<"resumes">;
export type AnalysisRow = Tables<"analyses">;
export type InterviewSessionRow = Tables<"interview_sessions">;

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = ["pdf", "docx"] as const;

/** Validate a file before any upload or parsing work happens. Returns an error message or null. */
export function validateResumeFile(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(ext))
    return "Unsupported file type. Please upload a PDF or DOCX.";
  if (file.size === 0) return "The file is empty.";
  if (file.size > MAX_RESUME_BYTES) return "File is larger than 5MB.";
  return null;
}

/** Storage-safe object name: keeps the extension, drops anything unusual. */
export function safeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(-100);
  return cleaned || "resume";
}

export const parsedOf = (r: Pick<ResumeRow, "parsed"> | undefined | null): ParsedResume | null =>
  r?.parsed && typeof r.parsed === "object" && !Array.isArray(r.parsed)
    ? (r.parsed as unknown as ParsedResume)
    : null;

export const asStringArray = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

/** Load the signed-in user's resumes (RLS restricts rows to the owner). */
export function useResumes() {
  const [resumes, setResumes] = useState<ResumeRow[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const { data, error } = await supabase
      .from("resumes")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) console.error("[resumes]", error.message);
    setResumes(data ?? []);
    setLoading(false);
    return data ?? [];
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { resumes, loading, reload };
}

/** Pick the requested resume id if it exists, otherwise the most recent one. */
export function useSelectedResume(resumes: ResumeRow[], initialId: string) {
  const [selected, setSelected] = useState(initialId);
  useEffect(() => {
    if (!resumes.length) return;
    setSelected((cur) => (cur && resumes.some((r) => r.id === cur) ? cur : resumes[0].id));
  }, [resumes]);
  return [selected, setSelected] as const;
}
