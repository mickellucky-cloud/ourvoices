"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, FlaskConical, Lock, LogIn, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useLiveData } from "@/components/LiveDataProvider";
import { NewsroomHeader } from "@/components/NewsroomHeader";
import { Button } from "@/components/ui/button";

export default function AdminLoginPage() {
  const router = useRouter();
  const { user, authReady, authBusy, authError, isAdmin, setDemoMode, signIn, signOut } = useLiveData();

  const handleAdminSignIn = async () => {
    const u = await signIn({ adminHint: true });
    if (u?.emailVerified && u.email === "lovethmykel@gmail.com") {
      setDemoMode(false);
      toast.success("Admin session verified");
      router.push("/admin");
    } else if (u) {
      toast.error(`Signed in as ${u.email}, which is not authorized for Admin moderation.`);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <NewsroomHeader active="admin" showSearch={false} />

      <main className="mx-auto flex max-w-lg flex-col px-4 py-12 sm:py-16">
        <section className="rounded-lg border border-border bg-card p-6 sm:p-8">
          <div className="flex items-center gap-2.5 text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
            <span className="label-caps text-emerald-300">weRev Moderator Authentication</span>
          </div>

          <h1 className="mt-2 text-[22px] font-bold tracking-tight text-foreground sm:text-[26px]">
            Admin Console Login
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            Authentication uses Firebase Google Sign-In verified against <span className="font-mono text-foreground">firestore.rules</span>. Only the authorized moderator Google account can resolve disputes, hide spam, or delete fraudulent submissions.
          </p>

          {authError && (
            <div className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[12.5px] text-rose-200">
              {authError}
            </div>
          )}

          {!authReady ? (
            <div className="mt-6 h-12 animate-pulse rounded-md bg-muted" />
          ) : isAdmin ? (
            <div className="mt-6 space-y-4 rounded-md border border-verified/35 bg-verified/[0.08] p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-emerald-200">
                <span className="h-2 w-2 rounded-full bg-verified" />
                Signed in as verified Admin ({user?.email})
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" asChild>
                  <Link href="/admin">
                    Open Admin Console
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button variant="outline" size="sm" onClick={() => void signOut()}>
                  <LogOut className="h-4 w-4" />
                  Sign out
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              {user && (
                <div className="rounded-md border border-warning/35 bg-warning/[0.08] px-3.5 py-2.5 text-[12.5px] text-amber-200">
                  <Lock className="mr-1.5 inline h-3.5 w-3.5" />
                  Currently signed in as <span className="font-mono font-semibold">{user.email}</span> (non-admin). Switch to the authorized moderator Google account below.
                </div>
              )}

              <Button className="w-full" size="default" disabled={authBusy} onClick={() => void handleAdminSignIn()}>
                {user ? <RefreshCw className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
                {authBusy ? "Waiting for Google Sign-In..." : user ? "Switch to Admin Google Account" : "Sign in with Google as Admin"}
              </Button>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDemoMode(true);
                    router.push("/admin");
                  }}
                >
                  <FlaskConical className="h-4 w-4 text-info" />
                  Open Demo Sandbox
                </Button>
                {user && (
                  <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                    <LogOut className="h-4 w-4" />
                    Sign out ({user.email?.split("@")[0]})
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="mt-6 border-t border-border pt-4 text-[12px] text-muted-foreground">
            <Link href="/" className="hover:text-foreground hover:underline">
              ← Return to Live Election Results Portal
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
