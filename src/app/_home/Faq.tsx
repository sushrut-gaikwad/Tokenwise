/** Short answers to the questions people ask before trusting the numbers. Server-rendered, no JS. */
const QUESTIONS = [
  {
    q: "Is my data stored?",
    a: "Only if you choose to save. The form is kept in your browser, and calculating doesn't store anything. If you share or email a report, we store the workload and results with any names removed. Your email, company and role are kept separately and never shown on a shared report. Text you type into the plain-English box is sent to Groq to fill in the form; we don't store it.",
  },
  {
    q: "How accurate is this?",
    a: "The maths is exact for the prices and assumptions shown. Every price comes from the provider's official pricing page, with the date it was checked, and no AI is used in any calculation. Estimates depend on your inputs and a few stated assumptions, such as cache hit rates and a 30% routing share. Test any recommended model on your own prompts before switching.",
  },
  {
    q: "Why should I trust the model recommendations?",
    a: "A model is only recommended for a task if a public benchmark, leaderboard or provider document places it at or above the quality you chose. Every rating links to its source, and models without evidence for a task aren't recommended for it.",
  },
  {
    q: "What's Meterline, and why is this free?",
    a: "Meterline sells committed-use LLM capacity at a discount and runs a routing gateway. TokenWise is free because teams with large bills are the teams Meterline helps. Its discount is always shown separately from the savings you can get on your own.",
  },
  {
    q: "What if my setup is already efficient?",
    a: "Then TokenWise says so and doesn't invent savings. You can leave your email to hear when prices drop for the models you use.",
  },
] as const;

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-16 border-t border-zinc-200 bg-white">
      <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6">
        <h2 id="faq-heading" className="text-center text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
          Questions
        </h2>
        <div className="mt-8 divide-y divide-zinc-200 border-y border-zinc-200">
          {QUESTIONS.map(({ q, a }) => (
            <details key={q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm text-base font-medium text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800 [&::-webkit-details-marker]:hidden">
                {q}
                <span aria-hidden="true" className="text-xl leading-none text-zinc-400 transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-zinc-600">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
