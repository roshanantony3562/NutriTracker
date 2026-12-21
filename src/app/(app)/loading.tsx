export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-5 pt-6 md:pt-8">
      <span className="sr-only">Loading…</span>
      <div className="mx-auto h-7 w-48 animate-pulse rounded-full bg-line md:mx-0" />
      <div className="grid gap-5 lg:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card h-36 animate-pulse" />
        ))}
      </div>
    </div>
  );
}
