"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import AuthModal from "@/components/AuthModal";
import { useAppSession } from "@/utils/sessionManager";

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const session = useAppSession();
  const [showModal, setShowModal] = useState(true);
  const reason = searchParams.get("reason");

  const nextPath = useMemo(() => {
    const nextParam = searchParams.get("next") ?? searchParams.get("callbackUrl");
    if (!nextParam || !/^\/(?![\/\\])/.test(nextParam) || /[\\\s]/.test(nextParam)) return "/";
    const destination = new URL(nextParam, "https://tasally.invalid");
    return destination.origin === "https://tasally.invalid" && !destination.pathname.startsWith("//")
      ? destination.pathname + destination.search + destination.hash
      : "/";
  }, [searchParams]);

  useEffect(() => {
    if (!session) return;

    if (nextPath.startsWith("/admin")) {
      router.replace(`/admin/login?redirect=${encodeURIComponent(nextPath)}`);
      return;
    }

    if (session.role === "USER") {
      router.replace(nextPath);
    }
  }, [session, nextPath, router]);

  return (
    <div className="min-h-screen bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      <SiteHeader />
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <h1 className="text-3xl font-bold mb-3">Sign In</h1>
        <p className="text-[hsl(var(--muted-foreground))] mb-6">
          Continue to your account to access leaderboards and saved progress.
        </p>
        {reason === "deleted" && (
          <div className="mb-6 rounded-lg border border-wordle-absent/40 bg-wordle-absent/10 px-4 py-3 text-sm text-wordle-absent">
            Your account was deleted by an admin. Please contact support if this is unexpected.
          </div>
        )}
        <button
          onClick={() => setShowModal(true)}
          className="
            inline-flex items-center justify-center
            px-5 py-2.5 rounded-lg
            text-sm font-semibold
            bg-[hsl(var(--accent))]
            text-[hsl(var(--accent-foreground))]
            hover:bg-[hsl(var(--accent))]/90
            transition-all duration-200
          "
        >
          Open Sign In
        </button>
      </div>
      <AuthModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        onSuccess={() => {
          if (nextPath.startsWith("/admin")) return;
          router.replace(nextPath);
        }}
        initialView="login"
      />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[hsl(var(--background))]" />}>
      <LoginPageContent />
    </Suspense>
  );
}
