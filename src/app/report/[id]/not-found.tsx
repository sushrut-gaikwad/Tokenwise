import Link from "next/link";

/** Shown for malformed or unknown report ids. Says nothing about whether any report exists. */
export default function ReportNotFound() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
    <section aria-labelledby="not-found-heading" className="rounded-lg border border-zinc-200 bg-white p-6">
      <h1 id="not-found-heading" className="text-2xl font-bold text-zinc-900">We couldn&apos;t find that report</h1>
      <p className="mt-2 text-zinc-700">
        The link may be incomplete or mistyped. Check that you copied the whole link, or work out your own costs in a
        couple of minutes.
      </p>
      <Link
        href="/"
        className="mt-4 inline-block rounded-md bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800"
      >
        Calculate your LLM costs
      </Link>
    </section>
    </main>
  );
}
