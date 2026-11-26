import type { ReactNode } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/** Placeholder shown in a results column before the first run. */
export function ResultEmpty({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <Card className="p-8 sm:p-12 text-center">
      <div className="mx-auto size-11 rounded-xl bg-primary/5 grid place-items-center text-primary">
        {icon}
      </div>
      <h2 className="mt-4 font-display text-lg font-bold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">{children}</p>
    </Card>
  );
}

export function ResultLoading({ label, detail }: { label: string; detail?: string }) {
  return (
    <Card className="p-8 sm:p-12 text-center" role="status">
      <Loader2 className="size-7 mx-auto text-accent animate-spin" aria-hidden />
      <p className="mt-4 font-medium">{label}</p>
      {detail && <p className="mt-1 text-sm text-muted-foreground">{detail}</p>}
    </Card>
  );
}

export function ResultError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card className="p-8 text-center border-destructive/30 bg-destructive/5" role="alert">
      <AlertTriangle className="size-7 mx-auto text-destructive" aria-hidden />
      <p className="mt-3 font-medium">Something went wrong</p>
      <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Card>
  );
}
