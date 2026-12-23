/** How far something longer has got: a bar, and in words what is happening. */
export function Progress({
  at,
  of,
  children,
}: {
  at: number;
  of: number;
  children: React.ReactNode;
}) {
  return (
    <div className="appear-late space-y-2" role="status">
      <p className="text-sm wrap-anywhere">{children}</p>
      <div
        aria-hidden
        className="h-1.5 overflow-hidden rounded-full bg-current/15"
      >
        <div
          className="bg-primary h-full rounded-full transition-[width] duration-500"
          style={{ width: `${Math.min(100, (at / of) * 100)}%` }}
        />
      </div>
    </div>
  );
}
