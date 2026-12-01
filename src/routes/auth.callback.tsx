import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/ui-bits";
import { Skeleton } from "@/components/ui/skeleton";
import { pageHead } from "@/lib/head";
import { completeLogin } from "@/lib/sbhs/auth";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({ meta: [...pageHead("Connecting", "Finishing your SBHS sign-in.").meta, { name: "robots", content: "noindex" }] }),
  component: Callback,
});

function Callback() {
  const navigate = useNavigate();
  const [error, setError] = useState<Error | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    if (!code || !state) {
      const reason = params.get("error");
      setError(new Error(reason === "access_denied" ? "You chose not to share your SBHS data." : "SBHS didn't send back a sign-in code."));
      return;
    }
    completeLogin(code, state).then(
      () => {
        toast.success("Your SBHS account is connected.");
        void navigate({ to: "/", replace: true });
      },
      (e: unknown) => setError(e instanceof Error ? e : new Error("Sign-in failed.")),
    );
  }, [navigate]);

  if (error) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10 text-center">
        <ErrorState error={error} />
        <Link to="/settings" className="text-sm font-medium text-info hover:underline">Back to Settings</Link>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-md space-y-3 py-10" aria-busy="true">
      <p className="text-center text-muted-foreground">Finishing your SBHS sign-in…</p>
      <Skeleton className="h-24 rounded-2xl" />
    </div>
  );
}
