"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BASE_AMOUNT_PIASTERS, MIN_PIASTER_OFFSET, MAX_PIASTER_OFFSET, RENEWAL_DAYS, formatPiastersToEgp, type PaymentProvider } from "@/lib/payments/constants";

const priceRange = `${formatPiastersToEgp(BASE_AMOUNT_PIASTERS + MIN_PIASTER_OFFSET)}–${formatPiastersToEgp(BASE_AMOUNT_PIASTERS + MAX_PIASTER_OFFSET)} EGP`;

export interface PaymentOrderView {
  id: string;
  baseAmount: string;
  expectedAmount: string;
  status: string;
  provider: string | null;
  externalTxId: string | null;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
}

export interface MembershipView {
  isPremium: boolean;
  premiumUntil: string | null;
}

interface PremiumCheckoutClientProps {
  isAuthenticated: boolean;
  loginHref: string;
  entryPoint: { path: string; label: string } | null;
  userEmail: string | null;
  initialMembership: MembershipView;
  initialActiveOrder: PaymentOrderView | null;
  initialRecentPayments: PaymentOrderView[];
  initialPhoneNumber: string | null;
}

const PREMIUM_DESTINATIONS = [
  { href: "/groups", label: "Groups", labelAr: "المجموعات", icon: "👥" },
  { href: "/games/connections", label: "Groups / Connections", labelAr: "الروابط", icon: "🧩" },
  { href: "/games/crossword", label: "Mini Crossword", labelAr: "الكلمات المتقاطعة", icon: "✏️" },
  { href: "/games/spelling", label: "Spelling Bee", labelAr: "خلية الحروف", icon: "🐝" },
  { href: "/games/strands", label: "Strands", labelAr: "الخيوط", icon: "🧵" },
];

function formatCairoDate(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-EG", {
    timeZone: "Africa/Cairo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function providerLabel(provider: string | null): string {
  if (provider === "VF_CASH") return "Vodafone Cash";
  if (provider === "INSTAPAY") return "InstaPay";
  return "Wallet Transfer";
}

export default function PremiumCheckoutClient({
  isAuthenticated,
  loginHref,
  entryPoint,
  userEmail,
  initialMembership,
  initialActiveOrder,
  initialRecentPayments,
  initialPhoneNumber,
}: PremiumCheckoutClientProps) {
  const [membership, setMembership] = useState<MembershipView>(initialMembership);
  const [activeOrder, setActiveOrder] = useState<PaymentOrderView | null>(initialActiveOrder);
  const [recentPayments, setRecentPayments] = useState<PaymentOrderView[]>(initialRecentPayments);
  const [phoneNumber, setPhoneNumber] = useState<string | null>(initialPhoneNumber);
  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider>(
    initialActiveOrder?.provider === "INSTAPAY" ? "INSTAPAY" : "VF_CASH"
  );
  const [isCreating, setIsCreating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSlotsFull, setIsSlotsFull] = useState(false);
  const [copiedField, setCopiedField] = useState<"amount" | "phone" | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [justConfirmed, setJustConfirmed] = useState(false);

  const msRemaining = useMemo(() => {
    if (!activeOrder || activeOrder.status !== "PENDING") return 0;
    return Math.max(0, new Date(activeOrder.expiresAt).getTime() - nowMs);
  }, [activeOrder, nowMs]);

  // Live 1-second countdown ticker while PENDING
  useEffect(() => {
    if (!activeOrder || activeOrder.status !== "PENDING") return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [activeOrder]);

  // Flip to EXPIRED locally when countdown hits 0
  useEffect(() => {
    if (activeOrder && activeOrder.status === "PENDING" && msRemaining <= 0) {
      setActiveOrder((prev) => (prev ? { ...prev, status: "EXPIRED" } : null));
    }
  }, [activeOrder, msRemaining]);

  const refreshOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/payments/overview", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.ok && json.data) {
        setMembership(json.data.membership);
        setRecentPayments(json.data.recentPayments ?? []);
        if (json.data.phoneNumber !== undefined) {
          setPhoneNumber(json.data.phoneNumber);
        }
      }
    } catch {
      // Ignore transient network errors during background refresh
    }
  }, []);

  // Poll order status every 4 seconds while PENDING
  useEffect(() => {
    if (!isAuthenticated || !activeOrder || activeOrder.status !== "PENDING") return;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/payments/status?orderId=${encodeURIComponent(activeOrder.id)}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const json = await res.json();
        if (!json?.ok || !json.data || cancelled) return;

        const nextOrder = json.data.order as PaymentOrderView;
        const nextMembership = json.data.membership as MembershipView;

        setActiveOrder(nextOrder);
        setMembership(nextMembership);

        if (nextOrder.status === "PAID") {
          setJustConfirmed(true);
          await refreshOverview();
        }
      } catch {
        // Keep polling on transient network hiccups
      }
    };

    const intervalId = setInterval(poll, 4000);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [isAuthenticated, activeOrder, refreshOverview]);

  const handleSelectMethod = async (provider: PaymentProvider) => {
    setSelectedProvider(provider);
    setErrorMessage(null);
    setIsSlotsFull(false);
    setJustConfirmed(false);
    setIsCreating(true);

    try {
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });

      const json = await res.json();
      if (!res.ok || !json?.ok) {
        const code = json?.error?.code;
        if (code === "SLOTS_FULL" || res.status === 409) {
          setIsSlotsFull(true);
        }
        setErrorMessage(
          json?.error?.message || "Could not reserve a payment amount. Please try again."
        );
        return;
      }

      setActiveOrder(json.data.order);
      if (json.data.phoneNumber !== undefined) {
        setPhoneNumber(json.data.phoneNumber);
      }
      setNowMs(Date.now());
    } catch {
      setErrorMessage("Network error while creating your payment reservation. Please retry.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = async (value: string, field: "amount" | "phone") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
      {/* Header */}
      <header className="text-center space-y-3">
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold tracking-wide uppercase bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
          Tasally Premium • 30 Days
        </span>
        <h1 className="text-3xl sm:text-4xl font-serif font-bold text-[hsl(var(--foreground))]">
          Instant Vodafone Cash &amp; InstaPay Upgrade
        </h1>
        <p className="text-sm sm:text-base text-[hsl(var(--muted-foreground))] max-w-xl mx-auto">
          Unlock Groups, Mini Crossword, Spelling Bee, and Strands for 30 days with zero gateway fees.
        </p>
        <p
          dir="rtl"
          className="text-sm text-[hsl(var(--muted-foreground))] max-w-xl mx-auto font-medium"
        >
          اشترك لمدة ٣٠ يوم عبر فودافون كاش أو إنستاباي بتفعيل تلقائي فوري بدون أي رسوم إضافية.
        </p>
        <p className="text-lg font-semibold text-foreground">{priceRange} for {RENEWAL_DAYS} days</p>
        <p className="text-sm text-muted-foreground">An exact transfer amount is assigned at checkout.</p>
        {entryPoint && membership.isPremium && (
          <Link href={entryPoint.path} className="inline-flex min-h-11 items-center rounded-xl bg-button-primary px-5 font-semibold text-button-text">
            Continue to {entryPoint.label}
          </Link>
        )}
      </header>

      {/* Unauthenticated Gate */}
      {!isAuthenticated ? (
        <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-8 text-center space-y-4 shadow-sm">
          <h2 className="text-xl font-semibold text-[hsl(var(--foreground))]">
            Sign in to upgrade your account
          </h2>
          <p className="text-sm text-[hsl(var(--muted-foreground))]">
            Your 30-day Premium membership is linked directly to your Tasally account.
          </p>
          <p dir="rtl" className="text-sm text-[hsl(var(--muted-foreground))]">
            سجّل الدخول أولاً لحجز مبلغ التحويل وتفعيل اشتراكك تلقائياً.
          </p>
          <div className="pt-2">
            <Link
              href={loginHref}
              className="inline-flex items-center justify-center px-6 py-3 rounded-xl font-semibold bg-amber-500 hover:bg-amber-600 text-slate-950 transition-colors"
            >
              Sign in / Create Account
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* Active Membership Banner */}
          {membership.isPremium && (
            <section className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Active Membership
                  </p>
                  <h2 className="text-xl font-bold text-[hsl(var(--foreground))]">
                    Tasally Premium is Active
                  </h2>
                  <p className="text-sm text-[hsl(var(--muted-foreground))]">
                    {userEmail ? `Account: ${userEmail} • ` : ""}
                    Valid until{" "}
                    <span className="font-semibold text-[hsl(var(--foreground))]">
                      {formatCairoDate(membership.premiumUntil)}
                    </span>{" "}
                    (Cairo time)
                  </p>
                </div>
                <span className="self-start sm:self-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  ✓ Verified
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
                {PREMIUM_DESTINATIONS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:border-amber-500/60 transition-colors text-sm font-medium text-[hsl(var(--foreground))]"
                  >
                    <span>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Confirmed State Banner (just paid via polling) */}
          {justConfirmed && activeOrder?.status === "PAID" && (
            <section className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-6 space-y-3">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-lg">
                <span>✓</span>
                <span>Payment Confirmed! Welcome to Tasally Premium</span>
              </div>
              <p className="text-sm text-[hsl(var(--muted-foreground))]">
                Received <span className="font-semibold">{activeOrder.expectedAmount} EGP</span> via{" "}
                {providerLabel(activeOrder.provider)}. Your 30-day membership is now active.
              </p>
              <p dir="rtl" className="text-sm text-emerald-700 dark:text-emerald-300 font-medium">
                تم تأكيد التحويل بنجاح وتفعيل اشتراك بريميوم لمدة ٣٠ يوم!
              </p>
            </section>
          )}

          {/* Payment Method Selector */}
          <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 space-y-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[hsl(var(--foreground))]">
                  {membership.isPremium ? "Extend Membership (+30 Days)" : "1. Choose Payment Method"}
                </h2>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  Unique piaster amount assigned between 32.01 and 32.99 EGP for instant auto-matching.
                </p>
              </div>
              <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-[hsl(var(--muted))] text-[hsl(var(--foreground))]">
                {priceRange} / {RENEWAL_DAYS} days
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isCreating}
                onClick={() => handleSelectMethod("VF_CASH")}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 ${
                  selectedProvider === "VF_CASH" && activeOrder?.status === "PENDING"
                    ? "border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/50"
                    : "border-[hsl(var(--border))] bg-[hsl(var(--background))] hover:border-amber-500/60"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[hsl(var(--foreground))]">Vodafone Cash</span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-400">
                    VF-Cash
                  </span>
                </div>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                  Transfer from any Vodafone Cash wallet
                </p>
                <p dir="rtl" className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                  التحويل من محفظة فودافون كاش
                </p>
              </button>

              <button
                type="button"
                disabled={isCreating}
                onClick={() => handleSelectMethod("INSTAPAY")}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 ${
                  selectedProvider === "INSTAPAY" && activeOrder?.status === "PENDING"
                    ? "border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/50"
                    : "border-[hsl(var(--border))] bg-[hsl(var(--background))] hover:border-amber-500/60"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[hsl(var(--foreground))]">InstaPay</span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    Instant
                  </span>
                </div>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                  Transfer via InstaPay app to mobile number
                </p>
                <p dir="rtl" className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                  التحويل عبر تطبيق إنستاباي لرقم الهاتف
                </p>
              </button>
            </div>

            {isCreating && (
              <div className="text-sm text-amber-600 dark:text-amber-400 font-medium animate-pulse">
                Reserving your unique payment amount...
              </div>
            )}

            {errorMessage && (
              <div
                className={`rounded-xl border p-4 text-sm ${
                  isSlotsFull
                    ? "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400"
                }`}
              >
                <p className="font-semibold">{errorMessage}</p>
                {isSlotsFull && (
                  <p dir="rtl" className="text-xs mt-1">
                    جميع الخانات المؤقتة مشغولة حالياً (٩٩ طلب متزامن). برجاء المحاولة بعد دقائق قليلة.
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Active Pending Order Transfer Instructions */}
          {activeOrder && activeOrder.status === "PENDING" && (
            <section className="rounded-2xl border-2 border-amber-500/50 bg-[hsl(var(--card))] p-6 space-y-5 shadow-md">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-[hsl(var(--border))] pb-4">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    2. Complete Transfer ({providerLabel(activeOrder.provider)})
                  </span>
                  <h3 className="text-lg font-bold text-[hsl(var(--foreground))]">
                    Send the exact amount below
                  </h3>
                </div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30">
                  <span className="text-xs text-[hsl(var(--muted-foreground))]">Expires in</span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {formatCountdown(msRemaining)}
                  </span>
                </div>
              </div>

              {!phoneNumber ? (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-700 dark:text-amber-300">
                  <p className="font-semibold">
                    Destination phone number is not configured yet (PHONE_NUMBER environment variable is missing).
                  </p>
                  <p className="text-xs mt-1">
                    Please configure <code>PHONE_NUMBER</code> in your deployment environment before accepting live transfers.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Exact Amount Box */}
                  <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-4 space-y-2">
                    <p className="text-xs font-medium text-[hsl(var(--muted-foreground))]">
                      Exact Amount to Send / المبلغ المطلوب بالظبط
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-2xl font-mono font-bold text-amber-600 dark:text-amber-400">
                        {activeOrder.expectedAmount} EGP
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(activeOrder.expectedAmount, "amount")}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-slate-950 transition-colors cursor-pointer"
                      >
                        {copiedField === "amount" ? "✓ Copied" : "Copy"}
                      </button>
                    </div>
                  </div>

                  {/* Recipient Phone Number Box */}
                  <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-4 space-y-2">
                    <p className="text-xs font-medium text-[hsl(var(--muted-foreground))]">
                      Recipient Number / رقم التحويل
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xl font-mono font-bold text-[hsl(var(--foreground))]">
                        {phoneNumber}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(phoneNumber, "phone")}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[hsl(var(--muted))] hover:bg-[hsl(var(--surface-hover))] text-[hsl(var(--foreground))] transition-colors cursor-pointer"
                      >
                        {copiedField === "phone" ? "✓ Copied" : "Copy"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Bilingual Instructions */}
              <div className="rounded-xl bg-[hsl(var(--background))] border border-[hsl(var(--border))] p-4 space-y-2 text-xs sm:text-sm">
                <p className="text-[hsl(var(--foreground))]">
                  <strong>Important:</strong> Transfer the exact amount including piasters (
                  <span className="font-mono font-bold">{activeOrder.expectedAmount} EGP</span>). Do
                  not round to 32.00 EGP — your account unlocks automatically as soon as the transfer
                  notification arrives.
                </p>
                <p dir="rtl" className="text-[hsl(var(--muted-foreground))]">
                  <strong>هام:</strong> يرجى تحويل المبلغ بالكامل بالقرش (
                  <span className="font-mono font-bold">{activeOrder.expectedAmount} جنيه</span>) بدون
                  تقريب ليتم تأكيد اشتراكك وتفعيله تلقائياً فور وصول التحويل.
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))]">
                <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                <span>Waiting for automatic confirmation... Keep this page open or return anytime.</span>
              </div>
            </section>
          )}

          {/* Expired Order State */}
          {activeOrder && activeOrder.status === "EXPIRED" && (
            <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 text-center space-y-3">
              <h3 className="text-lg font-bold text-[hsl(var(--foreground))]">
                Reservation Expired
              </h3>
              <p className="text-sm text-[hsl(var(--muted-foreground))]">
                Your 30-minute window for{" "}
                <span className="font-mono font-semibold">{activeOrder.expectedAmount} EGP</span> has
                expired. Request a fresh unique amount before transferring.
              </p>
              <p dir="rtl" className="text-sm text-[hsl(var(--muted-foreground))]">
                انتهت مهلة الـ ٣٠ دقيقة لهذا المبلغ. اضغط لطلب مبلغ جديد قبل التحويل.
              </p>
              <button
                type="button"
                disabled={isCreating}
                onClick={() => handleSelectMethod(selectedProvider)}
                className="px-5 py-2.5 rounded-xl font-semibold bg-amber-500 hover:bg-amber-600 text-slate-950 transition-colors cursor-pointer disabled:opacity-60"
              >
                Request New Amount
              </button>
            </section>
          )}

          {/* Recent Verified Payments */}
          <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 space-y-4">
            <h2 className="text-base font-bold text-[hsl(var(--foreground))]">
              Recent Verified Payments
            </h2>
            {recentPayments.length === 0 ? (
              <p className="text-sm text-[hsl(var(--muted-foreground))]">
                No verified payments yet.
              </p>
            ) : (
              <div className="divide-y divide-[hsl(var(--border))]">
                {recentPayments.map((payment) => (
                  <div
                    key={payment.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-sm"
                  >
                    <div>
                      <span className="font-semibold text-[hsl(var(--foreground))]">
                        {payment.expectedAmount} EGP
                      </span>{" "}
                      <span className="text-[hsl(var(--muted-foreground))]">
                        • {providerLabel(payment.provider)}
                      </span>
                      {payment.externalTxId && (
                        <span className="ml-2 text-xs font-mono px-2 py-0.5 rounded bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]">
                          Ref: {payment.externalTxId}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[hsl(var(--muted-foreground))]">
                      {formatCairoDate(payment.paidAt || payment.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
