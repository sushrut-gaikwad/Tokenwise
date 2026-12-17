import { WorkloadInput } from "@/components/workload-form";
import { loadModelOptions } from "./_catalog/load-model-options";

export default async function Home() {
  const { options, source } = await loadModelOptions();

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      <header className="mb-8">
        <p className="text-sm font-semibold tracking-wide text-teal-800 uppercase">TokenWise</p>
        <h1 className="mt-1 text-2xl font-bold text-zinc-900 sm:text-3xl">
          Describe your LLM workload
        </h1>
        <p className="mt-2 max-w-2xl text-zinc-700">
          Tell us which models you use and how much. We&apos;ll show what it costs today and where
          you could save.
        </p>
      </header>

      {source === "placeholder" ? (
        <p
          role="note"
          className="mb-6 rounded-md border border-dashed border-purple-500 bg-purple-50 p-3 text-sm text-purple-950"
        >
          <strong>Development only:</strong> the model list uses placeholder models, not real
          ones. This notice and these models never appear in production builds.
        </p>
      ) : null}

      <WorkloadInput modelOptions={options} />
    </main>
  );
}
