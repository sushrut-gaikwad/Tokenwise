import { WorkloadInput } from "@/components/workload-form";
import { PROVIDER_LABELS, providersWithModels } from "@/components/workload-form/model-options";
import { PRODUCTION_PRICING_SOURCES, PRODUCTION_QUALITY_TIERS } from "@/engine/production-inputs";
import { loadModelOptions } from "./_catalog/load-model-options";
import { Faq } from "./_home/Faq";

const TRUST_POINTS = [
  "Free, no sign-up",
  "No API keys needed",
  "Official list prices",
  "No AI in the maths",
] as const;

function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="size-5 shrink-0 text-teal-700">
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export default async function Home() {
  const modelOptions = await loadModelOptions();
  const providers = providersWithModels(modelOptions);
  // Every figure below is counted from the shipped catalogue and tier files, not claimed.
  const stats = [
    { value: providers.length, label: "providers" },
    { value: modelOptions.length, label: "models priced" },
    { value: PRODUCTION_QUALITY_TIERS.length, label: "sourced quality ratings" },
    { value: new Set(Object.values(PRODUCTION_PRICING_SOURCES).map((s) => s.url)).size, label: "official pricing pages" },
  ];

  return (
    <main className="flex-1">
      <nav
        aria-label="Main"
        className="sticky top-0 z-20 border-b border-zinc-200/80 bg-white/85 backdrop-blur supports-[backdrop-filter]:bg-white/70"
      >
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
          <a href="#top" className="text-base font-bold tracking-tight text-zinc-900">
            Token<span className="text-teal-700">Wise</span>
          </a>
          <div className="flex items-center gap-1 text-sm">
            <a href="#faq" className="rounded-full px-3 py-1.5 font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900">
              FAQ
            </a>
            <a
              href="#workloads"
              className="rounded-full bg-zinc-900 px-4 py-1.5 font-semibold text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              Calculate
            </a>
          </div>
        </div>
      </nav>

      <header
        id="top"
        className="relative overflow-hidden border-b border-zinc-200 bg-white [background-image:linear-gradient(to_right,rgb(228_228_231/0.6)_1px,transparent_1px),linear-gradient(to_bottom,rgb(228_228_231/0.6)_1px,transparent_1px)] [background-size:48px_48px]"
      >
        <div className="relative mx-auto flex w-full max-w-5xl flex-col items-center px-4 pt-12 pb-12 text-center sm:px-6 sm:pt-16 sm:pb-14">
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight text-zinc-900 sm:text-6xl">
            Find the <span className="text-teal-700">cheaper LLM</span> that does the same job
          </h1>
          <p className="mt-5 max-w-xl text-base text-zinc-600 sm:text-lg">
            See what your LLM workload costs today and how much you could save.
          </p>

          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
            <a
              href="#workloads"
              className="rounded-full bg-zinc-900 px-6 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              Calculate my savings
            </a>
            <a
              href="#describe"
              className="rounded-full px-5 py-3 text-base font-semibold text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              Describe it in plain English
            </a>
          </div>

          <ul aria-label="Providers covered" className="mt-10 flex max-w-2xl flex-wrap justify-center gap-2">
            {providers.map((provider) => (
              <li
                key={provider}
                className="rounded-full border border-zinc-200 bg-white px-3 py-1 text-sm font-medium text-zinc-700 shadow-xs"
              >
                {PROVIDER_LABELS[provider]}
              </li>
            ))}
          </ul>

          <ul className="mt-8 flex max-w-3xl flex-col items-center gap-x-6 gap-y-2 text-sm text-zinc-700 sm:flex-row sm:flex-wrap sm:justify-center">
            {TRUST_POINTS.map((point) => (
              <li key={point} className="flex items-center gap-1.5">
                <CheckIcon />
                {point}
              </li>
            ))}
          </ul>
        </div>
      </header>

      <section aria-label="What's covered" className="border-b border-zinc-200 bg-white">
        <dl className="mx-auto grid w-full max-w-5xl grid-cols-2 gap-y-6 px-4 py-8 sm:grid-cols-4 sm:px-6">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col text-center">
              <dt className="text-sm text-zinc-500">{stat.label}</dt>
              <dd className="order-first text-3xl font-bold tracking-tight text-zinc-900 tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <WorkloadInput modelOptions={modelOptions} />
      </div>

      <Faq />
    </main>
  );
}
