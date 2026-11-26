import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { friendlyError } from "@/lib/errors";
import {
  Target,
  CheckCircle2,
  XCircle,
  Lightbulb,
  Route as RouteIcon,
  ExternalLink,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { analyzeATS } from "@/lib/ai.functions";
import { buildLearningPlan } from "@/lib/career-engine";
import type { AtsAnalysis } from "@/lib/career-types";
import { useResumes, useSelectedResume } from "@/lib/resumes";
import { EngineBadge } from "@/components/engine-badge";
import { ResultEmpty, ResultError, ResultLoading } from "@/components/result-state";

export const Route = createFileRoute("/_authenticated/analyze")({
  validateSearch: (s: Record<string, unknown>) => ({
    resumeId: typeof s.resumeId === "string" ? s.resumeId : "",
  }),
  head: () => ({ meta: [{ title: "ATS Analyzer — Prestige" }] }),
  component: Analyze,
});

function Analyze() {
  const { resumeId } = Route.useSearch();
  const { resumes, loading: loadingResumes } = useResumes();
  const [selected, setSelected] = useSelectedResume(resumes, resumeId);
  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AtsAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const run = useServerFn(analyzeATS);

  // On narrow screens the results sit below the form; bring them into view.
  useEffect(() => {
    if ((loading || result || error) && window.matchMedia("(max-width: 1023px)").matches)
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loading, result, error]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const resume = resumes.find((r) => r.id === selected);
    if (!resume) return toast.error("Select a resume");
    if (!resume.raw_text || resume.raw_text.length < 20)
      return toast.error("This resume has no extracted text. Re-upload it.");
    if (jobDescription.trim().length < 20)
      return toast.error("Paste a job description (at least 20 characters).");
    setLoading(true);
    setResult(null);
    setError(null);
    try {
      const r = await run({
        data: { resumeText: resume.raw_text, jobTitle: jobTitle.trim(), jobDescription },
      });
      setResult(r);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { error } = await supabase.from("analyses").insert({
          user_id: user.id,
          resume_id: resume.id,
          job_title: jobTitle.trim() || null,
          job_description: jobDescription,
          overall_score: r.overall_score,
          keyword_score: r.keyword_score,
          skills_score: r.skills_score,
          experience_score: r.experience_score,
          semantic_score: r.semantic_score,
          matched_keywords: r.matched_keywords,
          missing_keywords: r.missing_keywords,
          strengths: r.strengths,
          improvements: r.improvements,
          recommended_skills: r.recommended_skills,
        });
        if (error) toast.warning(`Analysis not saved to history: ${error.message}`);
      }
      toast.success("Analysis complete");
    } catch (err) {
      setError(friendlyError(err, "Analysis failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const plan = result ? buildLearningPlan(result.missing_keywords, result.recommended_skills) : [];

  return (
    <div className="grid lg:grid-cols-[400px_1fr] gap-8">
      <Card className="p-6 h-fit">
        <h1 className="font-display text-2xl font-extrabold">ATS Analyzer</h1>
        <p className="text-sm text-muted-foreground mt-1">Score your resume against any job.</p>
        {!loadingResumes && resumes.length === 0 ? (
          <p className="mt-6 text-sm">
            No resumes yet.{" "}
            <Link to="/dashboard" className="text-accent underline underline-offset-4">
              Upload one on the dashboard
            </Link>
            .
          </p>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <Label htmlFor="resume">Resume</Label>
              <select
                id="resume"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                className="mt-1.5 w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.file_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="jt">Job title</Label>
              <Input
                id="jt"
                value={jobTitle}
                maxLength={200}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Senior Frontend Engineer"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="jd">Job description</Label>
              <Textarea
                id="jd"
                required
                minLength={20}
                maxLength={20000}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                rows={10}
                placeholder="Paste the full job description…"
                className="mt-1.5"
              />
            </div>
            <Button
              type="submit"
              disabled={loading || !selected}
              className="w-full bg-primary text-primary-foreground hover:bg-accent"
            >
              {loading ? "Analyzing…" : "Run ATS analysis"}
            </Button>
          </form>
        )}
      </Card>

      <div aria-live="polite" ref={resultsRef} className="scroll-mt-28">
        {!result && !loading && !error && (
          <ResultEmpty icon={<Target className="size-5" aria-hidden />} title="No analysis yet">
            Pick a resume, paste the job description, and run the analysis to see your ATS score,
            keyword gaps and a learning roadmap.
          </ResultEmpty>
        )}
        {loading && (
          <ResultLoading
            label="Reviewing your resume…"
            detail="Matching keywords, skills and experience against the job."
          />
        )}
        {error && !loading && <ResultError message={error} onRetry={() => void submit()} />}
        {result && (
          <div className="space-y-6">
            <Card className="p-8 bg-gradient-emerald text-primary-foreground">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm uppercase tracking-wider text-primary-foreground/70">
                  Overall ATS score
                </div>
                <EngineBadge engine={result.engine} />
              </div>
              <div className="font-display text-7xl font-extrabold text-gold mt-2">
                {result.overall_score}
              </div>
              <Progress
                value={result.overall_score}
                aria-label="Overall ATS score"
                className="mt-4 bg-white/15"
                indicatorClassName="bg-gold"
              />
            </Card>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(
                [
                  ["Keywords", result.keyword_score],
                  ["Skills", result.skills_score],
                  ["Experience", result.experience_score],
                  ["Semantic", result.semantic_score],
                ] as const
              ).map(([k, v]) => (
                <Card key={k} className="p-5">
                  <div className="text-xs text-muted-foreground">{k}</div>
                  <div className="font-display text-3xl font-extrabold mt-1">{v}</div>
                  <Progress value={v} aria-label={`${k} score`} className="mt-2 h-1.5" />
                </Card>
              ))}
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <ListCard
                title="Strengths"
                icon={<CheckCircle2 className="size-4 text-accent" aria-hidden />}
                items={result.strengths}
              />
              <ListCard
                title="Improvements"
                icon={<Lightbulb className="size-4 text-gold" aria-hidden />}
                items={result.improvements}
              />
              <Card className="p-6">
                <h2 className="font-display font-bold mb-3">Matched keywords</h2>
                <Chips items={result.matched_keywords} className="bg-accent/10 text-accent" />
              </Card>
              <Card className="p-6">
                <h2 className="font-display font-bold flex items-center gap-2 mb-3">
                  <XCircle className="size-4 text-destructive" aria-hidden />
                  Missing keywords
                </h2>
                <Chips
                  items={result.missing_keywords}
                  className="bg-destructive/10 text-destructive"
                />
              </Card>
              <Card className="p-6 md:col-span-2">
                <h2 className="font-display font-bold mb-3">Recommended skills to add</h2>
                <Chips items={result.recommended_skills} className="bg-gold/15 text-foreground" />
              </Card>
            </div>
            {plan.length > 0 && (
              <Card className="p-6">
                <h2 className="font-display font-bold flex items-center gap-2 mb-4">
                  <RouteIcon className="size-4 text-accent" aria-hidden />
                  Learning roadmap
                </h2>
                <ol className="space-y-3">
                  {plan.map((step) => (
                    <li key={step.skill} className="grid sm:grid-cols-[110px_1fr] gap-1 sm:gap-4">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground pt-0.5">
                        {step.phase}
                      </span>
                      <div className="text-sm">
                        <span className="font-semibold">{step.skill}</span>
                        <span className="text-muted-foreground"> — {step.action}</span>
                        {step.resource && (
                          <a
                            href={step.resource}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-1 inline-flex items-center gap-0.5 text-accent underline underline-offset-4"
                          >
                            Docs
                            <ExternalLink className="size-3" aria-hidden />
                          </a>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </Card>
            )}
            <div className="flex justify-end">
              <Link to="/interview" search={{ resumeId: selected, sessionId: "" }}>
                <Button variant="outline">Prepare for this interview</Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ListCard({
  title,
  icon,
  items,
}: {
  title: string;
  icon: React.ReactNode;
  items: string[];
}) {
  return (
    <Card className="p-6">
      <h2 className="font-display font-bold flex items-center gap-2 mb-3">
        {icon}
        {title}
      </h2>
      {items.length ? (
        <ul className="space-y-2 text-sm list-disc pl-5 text-muted-foreground">
          {items.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing to report.</p>
      )}
    </Card>
  );
}

function Chips({ items, className }: { items: string[]; className: string }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">None.</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((k) => (
        <li key={k} className={`text-xs px-2 py-1 rounded-full ${className}`}>
          {k}
        </li>
      ))}
    </ul>
  );
}
