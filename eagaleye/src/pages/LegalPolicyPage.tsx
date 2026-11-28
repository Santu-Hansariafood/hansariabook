import { useEffect } from "react";
import policies from "../data/legalPolicies.json";

type LegalPolicySlug = keyof typeof policies;

interface LegalPolicyPageProps {
  slug: LegalPolicySlug;
}

const LegalPolicyPage = ({ slug }: LegalPolicyPageProps) => {
  const policy = policies[slug];

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${policy.title} | Hansaria Book`;
    return () => {
      document.title = previousTitle;
    };
  }, [policy.title]);

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-4 py-10 sm:px-8 sm:py-16">
      <header className="mb-8 border-b border-primary-900/10 pb-7 dark:border-night-line">
        <p className="page-kicker">Hansaria Book · Attendance Management</p>
        <h1 className="page-title">{policy.title}</h1>
        <p className="page-subtitle">{policy.summary}</p>
        <p className="mt-4 text-xs text-primary-500 dark:text-ink-muted">
          Effective date: {policy.effectiveDate}
        </p>
      </header>

      <aside
        className="mb-8 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100"
        role="note"
      >
        Draft for review: replace bracketed placeholders, confirm the legal
        entity and jurisdiction, and have the responsible organization review
        this document before publication.
      </aside>

      <div className="space-y-8">
        {policy.sections.map((section) => (
          <section
            key={section.heading}
            aria-labelledby={`policy-${section.heading
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")}`}
          >
            <h2
              id={`policy-${section.heading
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")}`}
              className="font-heading text-xl font-semibold text-primary-900 dark:text-ink"
            >
              {section.heading}
            </h2>
            {section.paragraphs?.map((paragraph) => (
              <p
                key={paragraph}
                className="mt-3 text-sm leading-7 text-primary-700 dark:text-ink-soft"
              >
                {paragraph}
              </p>
            ))}
            {section.bullets && (
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7 text-primary-700 dark:text-ink-soft">
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </main>
  );
};

export default LegalPolicyPage;
