import { WorkloadInput } from "@/components/workload-form";
import { loadModelOptions } from "./_catalog/load-model-options";

export default async function Home() {
  const modelOptions = await loadModelOptions();

  return (
    <main className="flex-1">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto w-full max-w-5xl px-4 pt-6 pb-10 sm:px-6 sm:pt-8 sm:pb-12">
          <p className="text-sm font-semibold tracking-wide text-teal-800 uppercase">TokenWise</p>
          <h1 className="mt-6 max-w-3xl text-3xl font-bold tracking-tight text-zinc-900 sm:text-5xl">
            Find the cheaper LLM that does the same job
          </h1>
          <p className="mt-4 max-w-xl text-base text-zinc-600 sm:text-lg">
            See what your LLM workload costs today and how much you could save. Free, no sign-up.
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
        <WorkloadInput modelOptions={modelOptions} />
      </div>
    </main>
  );
}
