import { WorkloadInput } from "@/components/workload-form";
import { loadModelOptions } from "./_catalog/load-model-options";

const STEPS = ["Describe your workload", "Check the details", "See what you could save"] as const;

export default async function Home() {
  const modelOptions = await loadModelOptions();

  return (
    <main className="flex-1">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto w-full max-w-5xl px-4 pt-6 pb-10 sm:px-6 sm:pt-8 sm:pb-14">
          <p className="text-sm font-semibold tracking-wide text-teal-800 uppercase">TokenWise</p>
          <h1 className="mt-6 max-w-3xl text-3xl font-bold tracking-tight text-zinc-900 sm:text-5xl">
            Find the cheaper LLM that does the same job
          </h1>
          <p className="mt-4 max-w-2xl text-base text-zinc-600 sm:text-lg">
            Describe your workload and see what it costs today, which rated models meet your quality
            bar, and what prompt caching and batch pricing would save.
          </p>
          <ol className="mt-6 flex flex-col gap-2 text-sm text-zinc-700 sm:flex-row sm:flex-wrap sm:gap-x-6">
            {STEPS.map((step, index) => (
              <li key={step} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="flex size-6 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-900 ring-1 ring-teal-200"
                >
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
          <p className="mt-6 text-xs text-zinc-500">
            Free, no sign-up. Every price links to the provider&apos;s pricing page, and no AI is used in
            the calculation.
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
        <WorkloadInput modelOptions={modelOptions} />
      </div>
    </main>
  );
}
