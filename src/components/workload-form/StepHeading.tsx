import type { ReactNode } from "react";

/** Numbered section heading ("1 Describe it", "2 Your workloads", "3 Your results"). */
export function StepHeading({
  step,
  id,
  title,
  children,
  as: Heading = "h2",
}: {
  step: number;
  id: string;
  title: ReactNode;
  children?: ReactNode;
  as?: "h2" | "h3";
}) {
  return (
    <div className="flex gap-3">
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-teal-800 text-sm font-semibold text-white"
      >
        {step}
      </span>
      <div className="min-w-0">
        <Heading id={id} className="text-lg font-semibold tracking-tight text-zinc-900 sm:text-xl">
          <span className="sr-only">Step {step}: </span>
          {title}
        </Heading>
        {children ? <p className="mt-1 max-w-3xl text-sm text-zinc-600">{children}</p> : null}
      </div>
    </div>
  );
}
