import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { friendlyError } from "@/lib/errors";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Upload, FileText, Target, MessageSquare, Trash2, Eye, Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { extractResumeText } from "@/lib/resume-extract";
import { parseResume } from "@/lib/ai.functions";
import {
  asStringArray,
  parsedOf,
  safeFileName,
  useResumes,
  validateResumeFile,
  type AnalysisRow,
  type InterviewSessionRow,
  type ResumeRow,
} from "@/lib/resumes";

export const Route = createFileRoute("/_authenticated/dashboard")({ component: Dashboard });

function Dashboard() {
  const { resumes, loading: loadingResumes, reload } = useResumes();
  const [analyses, setAnalyses] = useState<AnalysisRow[]>([]);
  const [sessions, setSessions] = useState<InterviewSessionRow[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<ResumeRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ResumeRow | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const parseFn = useServerFn(parseResume);

  const loadHistory = async () => {
    const [a, s] = await Promise.all([
      supabase.from("analyses").select("*").order("created_at", { ascending: false }).limit(50),
      supabase
        .from("interview_sessions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);
    setAnalyses(a.data ?? []);
    setSessions(s.data ?? []);
  };
  useEffect(() => {
    void loadHistory();
  }, []);

  const handleUpload = async (file: File) => {
    const invalid = validateResumeFile(file);
    if (invalid) return toast.error(invalid);
    setUploading(true);
    let uploadedPath: string | null = null;
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not signed in");
      const text = await extractResumeText(file);

      const path = `${user.id}/${Date.now()}-${safeFileName(file.name)}`;
      const { error: upErr } = await supabase.storage
        .from("resumes")
        .upload(path, file, { contentType: file.type || undefined });
      if (upErr) throw upErr;
      uploadedPath = path;

      toast.info("Parsing resume…");
      const parsed = await parseFn({ data: { text } });

      const { error: insErr } = await supabase.from("resumes").insert({
        user_id: user.id,
        file_name: file.name,
        file_path: path,
        mime_type: file.type,
        raw_text: text,
        parsed: JSON.parse(JSON.stringify(parsed)),
      });
      if (insErr) throw insErr;
      uploadedPath = null;
      toast.success(
        parsed.engine === "ai" ? "Resume parsed with AI and saved" : "Resume parsed and saved",
      );
      await reload();
    } catch (err) {
      toast.error(friendlyError(err, "Upload failed"));
      // Don't leave orphaned files in storage if a later step failed.
      if (uploadedPath) await supabase.storage.from("resumes").remove([uploadedPath]);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const remove = async (r: ResumeRow) => {
    const { error } = await supabase.from("resumes").delete().eq("id", r.id);
    if (error) return toast.error(error.message);
    const { error: stErr } = await supabase.storage.from("resumes").remove([r.file_path]);
    if (stErr) console.warn("[storage] could not remove file", stErr.message);
    toast.success("Resume deleted");
    await Promise.all([reload(), loadHistory()]);
  };

  const scored = analyses.filter((a) => a.overall_score != null);
  const avg = scored.length
    ? Math.round(scored.reduce((n, a) => n + (a.overall_score ?? 0), 0) / scored.length)
    : null;
  const best = scored.length ? Math.max(...scored.map((a) => a.overall_score ?? 0)) : null;
  const chartData = [...scored].reverse().map((a, i) => ({
    n: i + 1,
    label: new Date(a.created_at).toLocaleDateString(),
    score: a.overall_score,
    job: a.job_title || "Untitled job",
  }));
  const fileName = (id: string | null) => resumes.find((r) => r.id === id)?.file_name ?? "—";

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold">Your career workspace</h1>
        <p className="text-muted-foreground mt-1">
          Upload a resume to get structured parsing, ATS scoring, and tailored interview prep.
        </p>
      </div>

      <Card
        role="button"
        tabIndex={0}
        aria-label="Upload a resume (PDF or DOCX, up to 5MB)"
        aria-busy={uploading}
        className={`p-10 border-2 border-dashed bg-card transition cursor-pointer text-center outline-none focus-visible:ring-2 focus-visible:ring-ring ${dragging ? "border-accent bg-accent/5" : "border-border hover:border-accent"} ${uploading ? "opacity-70 pointer-events-none" : ""}`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleUpload(f);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
      >
        {uploading ? (
          <Loader2 className="size-10 mx-auto text-accent animate-spin" aria-hidden />
        ) : (
          <Upload className="size-10 mx-auto text-accent" aria-hidden />
        )}
        <h2 className="mt-4 font-display text-xl font-bold">
          {uploading
            ? "Reading and parsing your resume…"
            : dragging
              ? "Release to upload"
              : "Drop your resume here or click to browse"}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {uploading
            ? "This usually takes a few seconds."
            : "PDF or DOCX · up to 5MB · text-based files only"}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleUpload(f);
          }}
        />
      </Card>

      {(analyses.length > 0 || sessions.length > 0) && (
        <section aria-labelledby="progress-h" className="space-y-4">
          <h2 id="progress-h" className="font-display text-xl font-bold">
            Progress
          </h2>
          <div className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4">
            <StatCard label="Resumes" value={resumes.length} />
            <StatCard label="ATS analyses" value={analyses.length} />
            <StatCard label="Average ATS score" value={avg ?? "—"} />
            <StatCard label="Best ATS score" value={best ?? "—"} />
          </div>
          {chartData.length > 1 && (
            <Card className="p-6">
              <h3 className="font-display font-bold mb-4">ATS score over time</h3>
              <div className="h-56" role="img" aria-label="Line chart of ATS scores over time">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ left: -20, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12 }}
                      interval="preserveStartEnd"
                      stroke="var(--muted-foreground)"
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 12 }}
                      stroke="var(--muted-foreground)"
                    />
                    <Tooltip
                      formatter={(v) => [v, "ATS score"]}
                      labelFormatter={(_, p) =>
                        p?.[0] ? `${p[0].payload.job} · ${p[0].payload.label}` : ""
                      }
                    />
                    <Line
                      type="monotone"
                      dataKey="score"
                      stroke="var(--accent)"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-6">
              <h3 className="font-display font-bold mb-3">Recent ATS analyses</h3>
              {analyses.length === 0 ? (
                <p className="text-sm text-muted-foreground">No analyses yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {analyses.slice(0, 6).map((a) => (
                    <li key={a.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{a.job_title || "Untitled job"}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {fileName(a.resume_id)} · {new Date(a.created_at).toLocaleDateString()}
                        </div>
                        {asStringArray(a.missing_keywords).length > 0 && (
                          <div className="text-xs text-muted-foreground mt-1 truncate">
                            Missing: {asStringArray(a.missing_keywords).slice(0, 4).join(", ")}
                          </div>
                        )}
                      </div>
                      <span className="font-display text-2xl font-extrabold tabular-nums">
                        {a.overall_score ?? "—"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-6">
              <h3 className="font-display font-bold mb-3">Recent interview sessions</h3>
              {sessions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No interview sessions yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {sessions.slice(0, 6).map((s) => (
                    <li key={s.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{s.job_title || "Interview"}</div>
                        <div className="text-xs text-muted-foreground">
                          <span className="capitalize">{s.difficulty}</span> ·{" "}
                          {Array.isArray(s.questions) ? s.questions.length : 0} questions ·{" "}
                          {new Date(s.created_at).toLocaleDateString()}
                        </div>
                      </div>
                      <Link to="/interview" search={{ resumeId: "", sessionId: s.id }}>
                        <Button size="sm" variant="outline">
                          Open
                        </Button>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </section>
      )}

      {loadingResumes && (
        <div className="grid md:grid-cols-2 gap-4" aria-hidden>
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
        </div>
      )}

      {!loadingResumes && resumes.length === 0 && (
        <section aria-labelledby="next-h">
          <h2 id="next-h" className="font-display text-xl font-bold mb-4">
            What happens after you upload
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {[
              {
                icon: FileText,
                t: "We parse it",
                d: "Contact details, skills, experience, education and projects are extracted so you can check them.",
              },
              {
                icon: Target,
                t: "Score it against a job",
                d: "Paste any job description for an ATS score, missing keywords and a learning roadmap.",
              },
              {
                icon: MessageSquare,
                t: "Practice the interview",
                d: "Get questions tailored to your resume and role, then practice answers for instant feedback.",
              },
            ].map((step) => (
              <li key={step.t} className="rounded-xl border border-border bg-card p-5">
                <step.icon className="size-5 text-accent" aria-hidden />
                <h3 className="mt-3 font-semibold">{step.t}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{step.d}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {resumes.length > 0 && (
        <section aria-labelledby="resumes-h">
          <h2 id="resumes-h" className="font-display text-xl font-bold mb-4">
            Your resumes
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            {resumes.map((r) => {
              const parsed = parsedOf(r);
              return (
                <Card key={r.id} className="p-5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <FileText className="size-4 text-accent shrink-0" aria-hidden />
                      <span className="font-semibold truncate">{r.file_name}</span>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleString()}
                      {parsed?.name ? ` · ${parsed.name}` : ""}
                    </div>
                    {parsed?.skills?.length ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {parsed.skills.slice(0, 6).map((s) => (
                          <span
                            key={s}
                            className="text-xs px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => setPreview(r)}>
                        <Eye className="size-3.5 mr-1" aria-hidden />
                        Details
                      </Button>
                      <Link to="/analyze" search={{ resumeId: r.id }}>
                        <Button size="sm" variant="outline">
                          <Target className="size-3.5 mr-1" aria-hidden />
                          ATS Score
                        </Button>
                      </Link>
                      <Link to="/interview" search={{ resumeId: r.id, sessionId: "" }}>
                        <Button size="sm" variant="outline">
                          <MessageSquare className="size-3.5 mr-1" aria-hidden />
                          Interview
                        </Button>
                      </Link>
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${r.file_name}`}
                    onClick={() => setPendingDelete(r)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      <ResumeDetails resume={preview} onClose={() => setPreview(null)} />

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this resume?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete?.file_name} and its ATS analyses will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingDelete) void remove(pendingDelete);
                setPendingDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <Card className="p-5">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-display text-3xl font-extrabold mt-1 tabular-nums">{value}</div>
    </Card>
  );
}

function ResumeDetails({ resume, onClose }: { resume: ResumeRow | null; onClose: () => void }) {
  const p = parsedOf(resume);
  const [fileUrl, setFileUrl] = useState<string | null>(null);

  useEffect(() => {
    setFileUrl(null);
    if (!resume) return;
    supabase.storage
      .from("resumes")
      .createSignedUrl(resume.file_path, 300)
      .then(({ data }) => setFileUrl(data?.signedUrl ?? null));
  }, [resume]);

  return (
    <Dialog open={!!resume} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{p?.name || resume?.file_name}</DialogTitle>
          <DialogDescription>
            {[p?.headline, p?.email, p?.phone].filter(Boolean).join(" · ") ||
              "Structured data extracted from your resume."}
          </DialogDescription>
        </DialogHeader>
        {!p ? (
          <p className="text-sm text-muted-foreground">No structured data for this resume.</p>
        ) : (
          <div className="space-y-5 text-sm">
            {p.summary && <p className="text-muted-foreground">{p.summary}</p>}
            <DetailSection title="Skills" show={!!p.skills?.length}>
              <div className="flex flex-wrap gap-1.5">
                {p.skills.map((s) => (
                  <span key={s} className="text-xs px-2 py-0.5 rounded-full bg-secondary">
                    {s}
                  </span>
                ))}
              </div>
            </DetailSection>
            <DetailSection title="Experience" show={!!p.experience?.length}>
              <ul className="space-y-3">
                {p.experience?.map((e, i) => (
                  <li key={i}>
                    <div className="font-medium">
                      {[e.role, e.company].filter(Boolean).join(" · ")}
                    </div>
                    {e.period && <div className="text-xs text-muted-foreground">{e.period}</div>}
                    {e.description && (
                      <p className="text-muted-foreground mt-1 line-clamp-4">{e.description}</p>
                    )}
                  </li>
                ))}
              </ul>
            </DetailSection>
            <DetailSection title="Education" show={!!p.education?.length}>
              <ul className="space-y-1">
                {p.education?.map((e, i) => (
                  <li key={i}>{[e.degree, e.school, e.period].filter(Boolean).join(" · ")}</li>
                ))}
              </ul>
            </DetailSection>
            <DetailSection title="Projects" show={!!p.projects?.length}>
              <ul className="space-y-1">
                {p.projects?.map((pr, i) => (
                  <li key={i}>
                    <span className="font-medium">{pr.name}</span>
                    {pr.description ? ` — ${pr.description}` : ""}
                  </li>
                ))}
              </ul>
            </DetailSection>
            <DetailSection title="Certifications" show={!!p.certifications?.length}>
              <ul className="list-disc pl-5">
                {p.certifications?.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </DetailSection>
          </div>
        )}
        {fileUrl && (
          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-accent underline underline-offset-4"
          >
            Open original file
          </a>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DetailSection({
  title,
  show,
  children,
}: {
  title: string;
  show: boolean;
  children: React.ReactNode;
}) {
  if (!show) return null;
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
        {title}
      </h4>
      {children}
    </div>
  );
}
