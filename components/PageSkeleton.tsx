export default function PageSkeleton({ title }: { title?: string }) {
  return (
    <div className="space-y-4 animate-pulse">
      {title ? (
        <h1 className="heading-display text-2xl" style={{ color: "var(--border-warm)" }}>{title}</h1>
      ) : (
        <div className="h-8 w-32 rounded-lg" style={{ background: "var(--border-subtle)" }} />
      )}
      <div className="glass-card-static p-5 space-y-3">
        <div className="h-4 w-2/3 rounded" style={{ background: "var(--border-subtle)" }} />
        <div className="h-4 w-full rounded" style={{ background: "var(--border-subtle)" }} />
        <div className="h-4 w-4/5 rounded" style={{ background: "var(--border-subtle)" }} />
      </div>
      <div className="glass-card-static p-5 space-y-3">
        <div className="h-4 w-1/2 rounded" style={{ background: "var(--border-subtle)" }} />
        <div className="h-4 w-full rounded" style={{ background: "var(--border-subtle)" }} />
        <div className="h-4 w-3/4 rounded" style={{ background: "var(--border-subtle)" }} />
      </div>
      <div className="glass-card-static p-5 space-y-3">
        <div className="h-4 w-2/5 rounded" style={{ background: "var(--border-subtle)" }} />
        <div className="h-4 w-full rounded" style={{ background: "var(--border-subtle)" }} />
      </div>
    </div>
  );
}
