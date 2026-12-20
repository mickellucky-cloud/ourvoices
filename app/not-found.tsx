import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center text-foreground">
      <p className="font-mono text-[12px] font-semibold uppercase tracking-widest text-info">404 · Not Found</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Election page not found</h1>
      <p className="mt-2 max-w-md text-[13.5px] text-muted-foreground">
        The polling unit, state, or candidate URL you requested does not exist in the 2027 INEC register.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-[13px] font-semibold text-foreground transition-colors hover:bg-accent"
      >
        <ArrowLeft className="h-4 w-4" />
        Return to live results desk
      </Link>
    </main>
  );
}
