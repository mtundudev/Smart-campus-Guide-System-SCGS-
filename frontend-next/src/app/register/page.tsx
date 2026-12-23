"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { register } from "@/lib/api";
import { IconBack, IconPin } from "@/lib/icons";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "STUDENT" as "STUDENT" | "VISITOR",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await register(form);
      router.push("/login?registered=1");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-[#0B2545] p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_15%,rgba(29,111,216,0.28),transparent_55%)]"
      />
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-float">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <Link
            href="/map"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B2545] hover:text-[#1D6FD8]"
          >
            <IconBack size={16} />
            Rudi Ramani
          </Link>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#0B2545] text-[#F59E0B]">
            <IconPin size={16} />
          </span>
        </div>

        <div className="p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#1D6FD8]">
            SMART MUST Campus Location
          </p>
          <h1 className="mt-1.5 font-heading text-2xl font-bold text-[#0B2545]">Jisajili</h1>
          <p className="mt-1 text-sm text-slate-600">
            Fungua akaunti ya mwanafunzi au mgeni (visitor).
          </p>

          <form onSubmit={onSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                Jina kamili
              </label>
              <input
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none transition focus:border-[#1D6FD8] focus:bg-white focus:ring-4 focus:ring-blue-100"
                placeholder="Mfano: Asha Juma"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                Email
              </label>
              <input
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none transition focus:border-[#1D6FD8] focus:bg-white focus:ring-4 focus:ring-blue-100"
                type="email"
                placeholder="jina@must.ac.tz"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                Password
              </label>
              <input
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none transition focus:border-[#1D6FD8] focus:bg-white focus:ring-4 focus:ring-blue-100"
                type="password"
                minLength={8}
                placeholder="Angalau herufi 8"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                Aina ya akaunti
              </label>
              <select
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium outline-none focus:border-[#1D6FD8] focus:bg-white"
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as "STUDENT" | "VISITOR" })
                }
              >
                <option value="STUDENT">Mwanafunzi (Student)</option>
                <option value="VISITOR">Mgeni (Visitor)</option>
              </select>
            </div>
            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {error}
              </p>
            )}
            <button
              disabled={loading}
              className="h-12 w-full rounded-2xl bg-[#1D6FD8] px-4 text-sm font-bold text-white shadow-soft transition hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? "Inasajili..." : "Jisajili / Create Account"}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between text-sm">
            <Link href="/login" className="font-bold text-[#0B2545] hover:underline">
              Nina akaunti tayari
            </Link>
            <Link href="/" className="text-xs font-medium text-slate-500 hover:text-slate-700">
              Karibu
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
