import { Sidebar } from "@/components/Sidebar";

export default function Loading() {
  return (
    <div className="app-page">
      <Sidebar />
      <main className="flex flex-1 items-center justify-center p-6 pt-20 md:pt-8">
        <div className="flex flex-col items-center gap-3">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
          <p className="text-xs font-medium text-[var(--muted)]">Loading workspace…</p>
        </div>
      </main>
    </div>
  );
}
