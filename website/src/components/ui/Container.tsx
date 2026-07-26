import { cn } from "@/lib/cn";

/** The page measure. Gutter is a token so every edge lines up. */
export function Container({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-[var(--container-max)] px-[var(--gutter)]",
        className,
      )}
    >
      {children}
    </div>
  );
}
