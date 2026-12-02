export function AdminShellSkeleton() {
  return (
    <div className="flex h-screen w-full overflow-hidden bg-white">
      <div className="hidden w-60 shrink-0 border-r border-neutral-200 p-4 lg:block">
        <div className="mb-8 flex items-center gap-2.5">
          <div className="h-8 w-8 animate-pulse rounded-lg bg-neutral-200" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-24 animate-pulse rounded bg-neutral-200" />
            <div className="h-2.5 w-16 animate-pulse rounded bg-neutral-100" />
          </div>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-9 w-full animate-pulse rounded-lg bg-neutral-100"
            />
          ))}
        </div>
      </div>

      <div className="flex flex-1 flex-col">
        <div className="flex h-14 items-center justify-between border-b border-neutral-200 px-6">
          <div className="h-9 w-72 animate-pulse rounded-lg bg-neutral-100" />
          <div className="flex items-center gap-3">
            <div className="h-9 w-32 animate-pulse rounded-lg bg-neutral-100" />
            <div className="h-8 w-8 animate-pulse rounded-full bg-neutral-200" />
          </div>
        </div>
        <div className="flex-1 space-y-3 p-6">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-14 w-full animate-pulse rounded-lg border border-neutral-100 bg-neutral-50"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
