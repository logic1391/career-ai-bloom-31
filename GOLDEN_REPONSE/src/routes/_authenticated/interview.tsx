import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { MessageSquare } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { friendlyError } from "@/lib/errors";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { EngineBadge } from "@/components/engine-badge";
import { ResultEmpty, ResultError, ResultLoading } from "@/components/result-state";
import { evaluateAnswer, generateInterview } from "@/lib/ai.functions";
import type { AnswerFeedback, Difficulty, Engine, InterviewQuestion } from "@/lib/career-types";
import { useResumes, useSelectedResume } from "@/lib/resumes";

export const Route = createFileRoute("/_authenticated/interview")({
  validateSearch: (s: Record<string, unknown>) => ({
    resumeId: typeof s.resumeId === "string" ? s.resumeId : "",
    sessionId: typeof s.sessionId === "string" ? s.sessionId : "",
  }),
  head: () => ({ meta: [{ title: "Interview Prep — Prestige" }] }),
  component: Interview,
});

const CAT_COLORS: Record<string, string> = {
  technical: "bg-accent/10 text-accent",
  behavioral: "bg-gold/15 text-foreground",
  project: "bg-primary/10 text-primary",
  hr: "bg-secondary text-secondary-foreground",
};
const CATEGORIES = ["all", "technical", "behavioral", "project", "hr"] as const;

function Interview() {
  const { resumeId, sessionId } = Route.useSearch();
  const { resumes, loading: loadingResumes } = useResumes();
  const [selected, setSelected] = useSelectedResume(resumes, resumeId);
  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("mid");
  const [loading, setLoading] = useState(false);
  const [questions, setQuestions] = useState<InterviewQuestion[] | null>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [error, setError] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>("all");
  const [feedback, setFeedback] = useState<Record<number, AnswerFeedback>>({});
  const run = useServerFn(generateInterview);

  // Re-open a saved session from the dashboard.
  useEffect(() => {
    if (!sessionId) return;
    supabase
      .from("interview_sessions")
      .select("*")
      .eq("id", sessionId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) return toast.error("Could not load that interview session");
        setQuestions(
          Array.isArray(data.questions) ? (data.questions as unknown as InterviewQuestion[]) : [],
        );
        setJobTitle(data.job_title ?? "");
        setJobDescription(data.job_description ?? "");
        if (
          data.difficulty === "junior" ||
          data.difficulty === "mid" ||
          data.difficulty === "senior"
        )
          setDifficulty(data.difficulty);
        if (data.resume_id) setSelected(data.resume_id);
        setEngine(null);
        setFeedback({});
      });
  }, [sessionId, setSelected]);

  useEffect(() => {
    if ((loading || error) && window.matchMedia("(max-width: 1023px)").matches)
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loading, error]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const resume = resumes.find((r) => r.id === selected);
    if (!resume || !jobTitle.trim()) return toast.error("Select resume and enter a target role");
    if (!resume.raw_text || resume.raw_text.length < 20)
      return toast.error("This resume has no extracted text. Re-upload it.");
    setLoading(true);
    setQuestions(null);
    setFeedback({});
    setError(null);
    try {
      const r = await run({
        data: {
          resumeText: resume.raw_text,
          jobTitle: jobTitle.trim(),
          jobDescription: jobDescription || undefined,
          difficulty,
        },
      });
      setQuestions(r.questions);
      setEngine(r.engine);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { error } = await supabase.from("interview_sessions").insert({
          user_id: user.id,
          resume_id: resume.id,
          job_title: jobTitle.trim(),
          job_description: jobDescription || null,
          difficulty,
          questions: JSON.parse(JSON.stringify(r.questions)),
        });
        if (error) toast.warning(`Session not saved to history: ${error.message}`);
      }
      toast.success(`Generated ${r.questions.length} questions`);
    } catch (err) {
      setError(friendlyError(err, "Could not generate questions. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const visible = (questions ?? [])
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => filter === "all" || q.category === filter);
  const practiced = Object.values(feedback);
  const readiness = practiced.length
    ? Math.round(practiced.reduce((n, f) => n + f.score, 0) / practiced.length)
    : null;

  return (
    <div className="grid lg:grid-cols-[400px_1fr] gap-8">
      <Card className="p-6 h-fit">
        <h1 className="font-display text-2xl font-extrabold">Interview Prep</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Tailored question bank with practice feedback.
        </p>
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
              <Label htmlFor="jt">Target role</Label>
              <Input
                id="jt"
                required
                maxLength={200}
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Senior Backend Engineer"
                className="mt-1.5"
              />
            </div>
            <fieldset>
              <legend className="text-sm font-medium">Level</legend>
              <div className="mt-1.5 flex gap-2" role="radiogroup">
                {(["junior", "mid", "senior"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={difficulty === d}
                    onClick={() => setDifficulty(d)}
                    className={`flex-1 h-10 rounded-md text-sm font-medium capitalize border transition ${difficulty === d ? "bg-primary text-primary-foreground border-primary" : "border-input hover:bg-muted"}`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </fieldset>
            <div>
              <Label htmlFor="jd">Job description (optional)</Label>
              <Textarea
                id="jd"
                maxLength={20000}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                rows={6}
                className="mt-1.5"
              />
            </div>
            <Button
              type="submit"
              disabled={loading || !selected}
              className="w-full bg-primary text-primary-foreground hover:bg-accent"
            >
              {loading ? "Generating…" : "Generate questions"}
            </Button>
          </form>
        )}
      </Card>

      <div aria-live="polite" ref={resultsRef} className="space-y-4 scroll-mt-28">
        {!questions && !loading && !error && (
          <ResultEmpty
            icon={<MessageSquare className="size-5" aria-hidden />}
            title="No questions yet"
          >
            Enter your target role and level to get technical, behavioral, project and HR questions,
            then practice your answers for instant feedback.
          </ResultEmpty>
        )}
        {loading && (
          <ResultLoading
            label="Crafting personalized questions…"
            detail="Tailoring them to your resume and target role."
          />
        )}
        {error && !loading && <ResultError message={error} onRetry={() => void submit()} />}
        {questions && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={filter === c}
                    onClick={() => setFilter(c)}
                    className={`text-xs px-3 py-1.5 rounded-full border capitalize transition ${filter === c ? "bg-primary text-primary-foreground border-primary" : "border-input hover:bg-muted"}`}
                  >
                    {c === "hr" ? "HR" : c}
                  </button>
                ))}
              </div>
              {engine && <EngineBadge engine={engine} />}
            </div>
            {readiness !== null && (
              <Card className="p-5">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-muted-foreground">
                    Interview readiness ({practiced.length}/{questions.length} practiced)
                  </span>
                  <span className="font-display text-2xl font-extrabold">{readiness}</span>
                </div>
                <Progress
                  value={readiness}
                  aria-label="Interview readiness"
                  className="mt-2 h-1.5"
                />
              </Card>
            )}
            <Card className="p-2">
              <Accordion type="single" collapsible>
                {visible.map(({ q, i }) => (
                  <AccordionItem key={i} value={`q${i}`}>
                    <AccordionTrigger className="px-4 hover:no-underline">
                      <div className="flex flex-1 items-start gap-3 text-left pr-2">
                        <span
                          className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full font-semibold shrink-0 w-[5.5rem] text-center mt-0.5 ${CAT_COLORS[q.category] ?? "bg-muted"}`}
                        >
                          {q.category}
                        </span>
                        <span className="font-medium">{q.question}</span>
                        {feedback[i] && (
                          <span className="ml-auto text-xs font-semibold tabular-nums text-accent shrink-0">
                            {feedback[i].score}
                          </span>
                        )}
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="px-4 space-y-3">
                      <div>
                        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                          Sample answer
                        </div>
                        <p className="text-sm leading-relaxed">{q.sample_answer}</p>
                      </div>
                      <div className="rounded-md bg-gold/10 p-3">
                        <div className="text-xs font-semibold text-foreground uppercase tracking-wider mb-1">
                          Tip
                        </div>
                        <p className="text-sm leading-relaxed">{q.tip}</p>
                      </div>
                      {q.follow_up && (
                        <div>
                          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                            Likely follow-up
                          </div>
                          <p className="text-sm leading-relaxed italic">{q.follow_up}</p>
                        </div>
                      )}
                      <PracticeAnswer
                        question={q}
                        jobTitle={jobTitle}
                        feedback={feedback[i]}
                        onFeedback={(f) => setFeedback((cur) => ({ ...cur, [i]: f }))}
                      />
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

function PracticeAnswer({
  question,
  jobTitle,
  feedback,
  onFeedback,
}: {
  question: InterviewQuestion;
  jobTitle: string;
  feedback?: AnswerFeedback;
  onFeedback: (f: AnswerFeedback) => void;
}) {
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const evaluate = useServerFn(evaluateAnswer);

  const submit = async () => {
    if (answer.trim().length < 10)
      return toast.error("Write a bit more before asking for feedback");
    setBusy(true);
    try {
      const f = await evaluate({
        data: {
          question: question.question,
          answer: answer.trim(),
          category: String(question.category),
          jobTitle: jobTitle || undefined,
        },
      });
      onFeedback(f);
    } catch (err) {
      toast.error(friendlyError(err, "Feedback failed"));
    } finally {
      setBusy(false);
    }
  };

  const id = useId();
  return (
    <div className="border-t border-border pt-3 space-y-2">
      <Label htmlFor={id} className="text-xs font-semibold uppercase tracking-wider">
        Practice your answer
      </Label>
      <Textarea
        id={id}
        rows={4}
        maxLength={8000}
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        placeholder="Type your answer as you would say it…"
      />
      <Button size="sm" variant="outline" onClick={submit} disabled={busy}>
        {busy ? "Evaluating…" : "Get feedback"}
      </Button>
      {feedback && (
        <div className="rounded-md border border-border p-3 space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Score: {feedback.score}/100</span>
            <EngineBadge engine={feedback.engine} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {feedback.strengths.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-muted-foreground mb-1">Worked well</div>
                <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                  {feedback.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
            {feedback.improvements.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-muted-foreground mb-1">To improve</div>
                <ul className="list-disc pl-5 space-y-1">
                  {feedback.improvements.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {feedback.follow_up && (
            <p>
              <span className="font-medium">Follow-up: </span>
              <span className="italic">{feedback.follow_up}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
