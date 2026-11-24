"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Beaker,
  Loader2,
  Play,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

type Suite = {
  id: number;
  slug: string;
  name: string;
  version: string;
  scenarioCount: number;
  description?: string;
};

type RunRow = {
  id: number;
  suite: string;
  label: string;
  mode: string;
  status: string;
  aggregate?: {
    overall_score?: number;
    passed?: number;
    failed?: number;
    total?: number;
    gate_ok?: boolean;
    critical_fails?: number;
    by_category?: Record<
      string,
      { count: number; passed: number; score: number }
    >;
  };
  createdAt: string;
};

type ResultRow = {
  scenarioId: string;
  category: string;
  passed: boolean;
  score: number;
  diffs: string[];
  actual?: { intent?: string; tools?: string[] };
  criticalFail?: boolean;
};

async function readJson(res: Response) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export default function IntelligenceLabPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [suites, setSuites] = useState<Suite[]>([]);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [activeRun, setActiveRun] = useState<number | null>(null);
  const [results, setResults] = useState<ResultRow[]>([]);
  const [mode, setMode] = useState<"intent" | "full">("intent");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failsOnly, setFailsOnly] = useState(true);

  const load = useCallback(async () => {
    setError("");
    try {
      const [sRes, rRes] = await Promise.all([
        fetch("/api/niva/lab/suites", { credentials: "include" }),
        fetch("/api/niva/lab/runs?limit=15", { credentials: "include" }),
      ]);
      const sData = await readJson(sRes);
      const rData = await readJson(rRes);
      if (!sRes.ok || !sData?.success) {
        setError(sData?.detail || sData?.error || "Unable to load lab suites");
        return;
      }
      setSuites(sData.suites || []);
      if (rRes.ok && rData?.success) setRuns(rData.runs || []);
    } catch {
      setError("Unable to reach Intelligence Lab API");
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
      return;
    }
    if (user) load();
  }, [authLoading, user, router, load]);

  const startRun = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/niva/lab/runs", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, refresh: true, label: `ui-${mode}` }),
      });
      const data = await readJson(res);
      if (!res.ok || !data?.success) {
        setError(data?.error || "Eval run failed");
        return;
      }
      setActiveRun(data.run_id);
      await load();
      await openRun(data.run_id);
    } catch {
      setError("Eval run failed");
    } finally {
      setBusy(false);
    }
  };

  const openRun = async (id: number) => {
    setActiveRun(id);
    setBusy(true);
    try {
      const res = await fetch(
        `/api/niva/lab/runs/${id}?fails=${failsOnly ? "1" : "0"}`,
        { credentials: "include" }
      );
      const data = await readJson(res);
      if (res.ok && data?.success) {
        setResults(data.results || []);
      }
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--sidebar)]" />
      </div>
    );
  }

  const suite = suites[0];
  const latest = runs[0];

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground-muted)] hover:text-[var(--sidebar-end)] mb-3"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Dayflow
            </Link>
            <h1 className="font-display text-2xl font-bold text-[var(--sidebar-end)] flex items-center gap-2">
              <Beaker className="w-6 h-6 text-[var(--sidebar)]" />
              Niva Intelligence Lab
            </h1>
            <p className="text-sm text-[var(--foreground-muted)] mt-1">
              Sprint 1 developer eval harness — does not change production chat
              behavior.
            </p>
          </div>
          <button
            type="button"
            onClick={() => load()}
            className="h-9 px-3 rounded-xl border border-[var(--card-border)] bg-white text-xs font-semibold inline-flex items-center gap-1.5 df-focus-ring cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {error ? (
          <div className="rounded-2xl border border-[#f0c4c0] bg-[#fdf2f1] text-[#8a2f28] text-sm px-4 py-3">
            {error}
          </div>
        ) : null}

        <section className="rounded-3xl border border-[var(--card-border)] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wide text-[var(--foreground-muted)] font-semibold">
                Active suite
              </p>
              <p className="text-lg font-bold text-[var(--sidebar-end)]">
                {suite ? `${suite.name} @ ${suite.version}` : "Loading…"}
              </p>
              <p className="text-xs text-[var(--foreground-muted)]">
                {suite
                  ? `${suite.scenarioCount} scenarios · ${suite.slug}`
                  : "—"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[var(--foreground-muted)]">
                Mode
                <select
                  value={mode}
                  onChange={(e) =>
                    setMode(e.target.value === "full" ? "full" : "intent")
                  }
                  className="ml-2 h-9 rounded-xl border border-[var(--card-border)] bg-white px-2 text-xs font-semibold"
                >
                  <option value="intent">intent (fast)</option>
                  <option value="full">full (orchestrator + rollback)</option>
                </select>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={startRun}
                className="h-9 px-4 rounded-xl bg-[var(--sidebar)] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer df-focus-ring"
              >
                {busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                Run suite
              </button>
            </div>
          </div>

          {latest?.aggregate ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  label: "Score",
                  value: Number(latest.aggregate.overall_score ?? 0).toFixed(3),
                },
                {
                  label: "Passed",
                  value: `${latest.aggregate.passed ?? 0}/${latest.aggregate.total ?? 0}`,
                },
                {
                  label: "Gate",
                  value: latest.aggregate.gate_ok ? "OK" : "FAIL",
                },
                {
                  label: "Critical",
                  value: String(latest.aggregate.critical_fails ?? 0),
                },
              ].map((k) => (
                <div
                  key={k.label}
                  className="rounded-2xl bg-[var(--accent-mint)]/40 border border-[var(--card-border)] px-3 py-2"
                >
                  <p className="text-[10px] uppercase tracking-wide text-[var(--foreground-muted)] font-semibold">
                    {k.label}
                  </p>
                  <p className="text-lg font-bold text-[var(--sidebar-end)]">
                    {k.value}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        <section className="rounded-3xl border border-[var(--card-border)] bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[var(--sidebar-end)]">
            Recent runs
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[var(--foreground-muted)]">
                <tr>
                  <th className="py-2 font-semibold">ID</th>
                  <th className="py-2 font-semibold">Mode</th>
                  <th className="py-2 font-semibold">Status</th>
                  <th className="py-2 font-semibold">Score</th>
                  <th className="py-2 font-semibold"></th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="border-t border-[var(--card-border)]">
                    <td className="py-2 font-semibold">#{r.id}</td>
                    <td className="py-2">{r.mode}</td>
                    <td className="py-2">{r.status}</td>
                    <td className="py-2">
                      {r.aggregate?.overall_score != null
                        ? Number(r.aggregate.overall_score).toFixed(3)
                        : "—"}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        className="text-[var(--sidebar)] font-semibold cursor-pointer"
                        onClick={() => openRun(r.id)}
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
                {!runs.length ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-[var(--foreground-muted)]">
                      No runs yet — click Run suite.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        {activeRun != null ? (
          <section className="rounded-3xl border border-[var(--card-border)] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--sidebar-end)]">
                Results for run #{activeRun}
              </h2>
              <label className="text-xs font-semibold flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={failsOnly}
                  onChange={(e) => {
                    setFailsOnly(e.target.checked);
                  }}
                />
                Fails only
              </label>
            </div>
            <p className="text-[11px] text-[var(--foreground-muted)]">
              Toggle fails-only then click Open again on a run to refresh the
              filter.
            </p>
            <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-white text-[var(--foreground-muted)]">
                  <tr>
                    <th className="py-2 font-semibold">ID</th>
                    <th className="py-2 font-semibold">Cat</th>
                    <th className="py-2 font-semibold">Pass</th>
                    <th className="py-2 font-semibold">Score</th>
                    <th className="py-2 font-semibold">Actual</th>
                    <th className="py-2 font-semibold">Diffs</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr
                      key={r.scenarioId}
                      className="border-t border-[var(--card-border)] align-top"
                    >
                      <td className="py-2 font-semibold">{r.scenarioId}</td>
                      <td className="py-2">{r.category}</td>
                      <td className="py-2">
                        {r.passed ? "✓" : r.criticalFail ? "✗!" : "✗"}
                      </td>
                      <td className="py-2">{Number(r.score).toFixed(2)}</td>
                      <td className="py-2 font-mono text-[10px]">
                        {r.actual?.intent}
                        {r.actual?.tools?.length
                          ? ` · ${r.actual.tools.join(",")}`
                          : ""}
                      </td>
                      <td className="py-2 text-[var(--foreground-muted)]">
                        {(r.diffs || []).slice(0, 2).join("; ") || "—"}
                      </td>
                    </tr>
                  ))}
                  {!results.length ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-4 text-[var(--foreground-muted)]"
                      >
                        {busy ? "Loading…" : "No rows for this filter."}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <p className="text-[11px] text-[var(--foreground-muted)] pb-8">
          CLI:{" "}
          <code className="bg-white border border-[var(--card-border)] px-1.5 py-0.5 rounded">
            python manage.py niva_eval --mode intent --refresh
          </code>
          . Prod tracing stays off unless{" "}
          <code className="bg-white border border-[var(--card-border)] px-1.5 py-0.5 rounded">
            NIVA_TRACE_ENABLED=1
          </code>
          .
        </p>
      </div>
    </div>
  );
}
