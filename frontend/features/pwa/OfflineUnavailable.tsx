export function OfflineUnavailable({ children }: { children: React.ReactNode }) {
  return (
    <p className="mx-auto my-8 w-[91%] max-w-md rounded-2xl border border-[var(--brand-border)] bg-white p-6 text-center text-sm font-bold leading-7 text-[var(--brand-muted)]">
      {children}
    </p>
  );
}
