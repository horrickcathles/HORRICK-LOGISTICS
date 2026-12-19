import { ArrowLeft, Clock, Lightbulb, Smartphone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExplainBox } from "@/components/intel/explain-box";
import { Badge } from "@/components/ui";
import { getLang } from "@/lib/i18n-server";
import { LESSONS, lessonBySlug } from "@/lib/intel/learn";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return { title: lessonBySlug((await params).slug)?.title ?? "Lesson" };
}

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const lesson = lessonBySlug((await params).slug);
  if (!lesson) notFound();
  const lang = await getLang();
  const i = LESSONS.findIndex((l) => l.slug === lesson.slug);
  const next = LESSONS[i + 1];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,720px)_1fr]">
      <article>
        <Link href="/intelligence/learn" className="mb-4 inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg">
          <ArrowLeft size={15} /> All lessons
        </Link>
        <h2 className="display text-2xl font-semibold text-fg">{lesson.title}</h2>
        <p className="mt-2 flex items-center gap-2 text-xs text-muted">
          <Badge tone={lesson.level === "Beginner" ? "pos" : lesson.level === "Intermediate" ? "accent" : "warn"}>{lesson.level}</Badge>
          <Clock size={12} /> {lesson.minutes} min read
        </p>
        <p className="mt-4 text-[15px] leading-relaxed text-fg-2">{lesson.summary}</p>
        <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-fg">
          {lesson.body.map((b, n) =>
            "p" in b ? (
              <p key={n}>{b.p}</p>
            ) : "list" in b ? (
              <ul key={n} className="space-y-2">
                {b.list.map((x) => (
                  <li key={x} className="flex gap-2.5">
                    <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                    <span>{x}</span>
                  </li>
                ))}
              </ul>
            ) : "example" in b ? (
              <div key={n} className="flex gap-3 rounded-lg border border-line bg-surface-2 px-4 py-3 text-sm">
                <Lightbulb size={16} className="mt-0.5 shrink-0 text-warn" />
                <p>
                  <span className="font-semibold">Example with made-up numbers: </span>
                  {b.example}
                </p>
              </div>
            ) : (
              <div key={n} className="flex gap-3 rounded-lg border border-accent/25 bg-accent-soft/50 px-4 py-3 text-sm">
                <Smartphone size={16} className="mt-0.5 shrink-0 text-accent-fg" />
                <p>
                  <span className="font-semibold">In Horrick Logistics: </span>
                  {b.inApp}
                </p>
              </div>
            ),
          )}
        </div>
        <p className="mt-6 text-xs text-muted">General education, not legal, tax or customs advice. Rules and prices differ by country and change over time.</p>
        {next && (
          <Link href={`/intelligence/learn/${next.slug}`} className="mt-6 block rounded-xl border border-line bg-surface p-4 shadow-card hover:border-accent/50">
            <span className="text-xs text-muted">Next lesson</span>
            <span className="block font-semibold text-fg">{next.title} →</span>
          </Link>
        )}
      </article>
      <aside className="xl:pt-10">
        <ExplainBox lang={lang} suggestions={lesson.ask} initialLevel={lesson.level} />
      </aside>
    </div>
  );
}
