import { Mark } from "~/components/app/shell";

// Depends on sign-in and database, so it must never be generated at build time.
export const dynamic = "force-dynamic";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="bg-sidebar grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3 px-1">
          <Mark className="size-9" />
          <span className="text-xl font-bold tracking-tight">Headscale</span>
        </div>
        <div className="bg-card rounded-2xl border p-6 sm:p-8">{children}</div>
      </div>
    </main>
  );
}
