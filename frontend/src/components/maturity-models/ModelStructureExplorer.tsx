"use client";

import { useTranslations, useFormatter } from "next-intl";

import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCheck2,
  Layers3,
  Link2,
  Search,
  X,
} from "lucide-react";
import type {
  Dimension,
  MaturityModel,
  Module,
  Practice,
  Question,
} from "@/api/types";
import { cn } from "@/lib/utils";

export type ModelStructureCounts = {
  dimensions: number;
  modules: number;
  practices: number;
  questions: number;
  levels: number;
};

export function countModelStructure(
  model: MaturityModel
): ModelStructureCounts {
  return model.dimensions.reduce<ModelStructureCounts>(
    (counts, dimension) => {
      counts.dimensions += 1;
      counts.modules += dimension.modules.length;
      dimension.modules.forEach((module) => {
        counts.practices += module.practices.length;
        counts.questions += module.practices.reduce(
          (total, practice) => total + practice.questions.length,
          0
        );
      });
      return counts;
    },
    {
      dimensions: 0,
      modules: 0,
      practices: 0,
      questions: 0,
      levels: model.levels?.length ?? 0,
    }
  );
}

export function formatQuestionType(type: Question["type"], t: ReturnType<typeof useTranslations<never>>): string {
  const labels: Record<Question["type"], string> = {
    boolean: t("models.boolean"),
    likert: t("models.likert"),
    multiple_choice: t("models.multipleChoice"),
    multiple_selection: t("models.multipleSelection"),
    numeric: t("models.numeric"),
    percentage: t("models.percentage"),
    open_answer: t("models.openAnswer"),
  };
  return labels[type];
}

function hasCustomWeight(weight?: number) {
  return weight != null && Math.abs(Number(weight) - 1) > 1e-9;
}

function practiceKey(
  dimensionIndex: number,
  moduleIndex: number,
  practiceIndex: number
) {
  return `${dimensionIndex}-${moduleIndex}-${practiceIndex}`;
}

function moduleKey(dimensionIndex: number, moduleIndex: number) {
  return `${dimensionIndex}-${moduleIndex}`;
}

function moduleQuestionCount(module: Module) {
  return module.practices.reduce(
    (total, practice) => total + practice.questions.length,
    0
  );
}

function dimensionQuestionCount(dimension: Dimension) {
  return dimension.modules.reduce(
    (total, module) => total + moduleQuestionCount(module),
    0
  );
}

function normalizeQuery(value: string) {
  return value.trim().toLocaleLowerCase();
}

function includesQuery(value: string | null | undefined, query: string) {
  return Boolean(value) && value!.toLocaleLowerCase().includes(query);
}

function practiceMatches(practice: Practice, query: string) {
  return (
    includesQuery(practice.name, query) ||
    includesQuery(practice.description, query) ||
    practice.questions.some(
      (question) =>
        includesQuery(question.text, query) ||
        includesQuery(question.help, query) ||
        includesQuery(question.code, query)
    )
  );
}

function CollapsiblePanel({
  id,
  expanded,
  children,
}: {
  id: string;
  expanded: boolean;
  children: ReactNode;
}) {
  return (
    <div
      ref={(node) => {
        if (node) node.inert = !expanded;
      }}
      id={id}
      aria-hidden={!expanded}
      className={cn(
        "grid overflow-hidden transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
        expanded
          ? "grid-rows-[1fr] opacity-100"
          : "grid-rows-[0fr] opacity-0"
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

function parentQuestionText(practice: Practice, question: Question) {
  const parentById =
    question.dependsOnQuestionId != null
      ? practice.questions.find(
          (candidate) => candidate.id === question.dependsOnQuestionId
        )
      : undefined;
  const parentByCode = question.dependsOnQuestionCode
    ? practice.questions.find(
        (candidate) =>
          candidate.code?.toLocaleLowerCase() ===
          question.dependsOnQuestionCode?.toLocaleLowerCase()
      )
    : undefined;
  const parent = parentById ?? parentByCode;
  return parent?.text;
}

function QuestionRow({
  question,
  questionIndex,
  practice,
}: {
  question: Question;
  questionIndex: number;
  practice: Practice;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const isDependent =
    question.dependsOnQuestionId != null ||
    Boolean(question.dependsOnQuestionCode);
  const parentText = parentQuestionText(practice, question);
  const typeLabel = question.type === "likert"
    ? t("models.scaleSummary", { count: question.scalePointCount ?? 5, maximum: (question.scaleHighPointIsMaximum ?? true) ? question.scalePointCount ?? 5 : 1 })
    : question.type === "numeric" || question.type === "percentage"
      ? t("models.rangeSummary", { type: formatQuestionType(question.type, t), min: format.number(question.rangeMin ?? 0, { maximumFractionDigits: 20 }), max: format.number(question.rangeMax ?? 100, { maximumFractionDigits: 20 }), maximum: format.number((question.rangeHighValueIsMaximum ?? true) ? question.rangeMax ?? 100 : question.rangeMin ?? 0, { maximumFractionDigits: 20 }) })
      : formatQuestionType(question.type, t);
  const facts = [
    typeLabel,
    question.required ? t("models.required") : null,
    hasCustomWeight(question.weight)
      ? t("models.weight", { weight: format.number(question.weight!, { maximumFractionDigits: 20 }) })
      : null,
  ].filter(Boolean);

  return (
    <li className="flex gap-3 border-t border-slate-200/70 py-3 first:border-t-0">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-200/60 text-xs font-bold tabular-nums text-slate-600">
        {questionIndex + 1}
      </span>
      <div className="min-w-0">
        {isDependent && (
          <p className="mb-1 flex items-start gap-1.5 text-xs font-medium leading-5 text-portal-700">
            <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {t("models.follows", { question: parentText ?? question.dependsOnQuestionCode ?? t("models.linkedQuestion") })}
            </span>
          </p>
        )}
        <p className="text-sm leading-6 text-slate-900">{question.text}</p>
        {question.help?.trim() && (
          <p className="mt-1 text-[13px] leading-5 text-slate-500">
            {question.help}
          </p>
        )}
        {question.type === "likert" &&
          (question.scaleMinLabel?.trim() || question.scaleMaxLabel?.trim()) && (
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {t("models.scaleEndpoints", { minLabel: question.scaleMinLabel?.trim() || t("models.minimum"), maxLabel: question.scaleMaxLabel?.trim() || t("models.maximum"), count: question.scalePointCount ?? 5 })}
            </p>
          )}
        <p className="mt-1.5 text-xs text-slate-500">{facts.join(" · ")}</p>
      </div>
    </li>
  );
}

function PracticeRow({
  practice,
  disclosureKey,
  expanded,
  onToggle,
}: {
  practice: Practice;
  disclosureKey: string;
  expanded: boolean;
  onToggle: (key: string) => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const contentId = `practice-content-${disclosureKey}`;
  const nameId = `practice-name-${disclosureKey}`;
  const facts = [
    t("models.questionCount", { count: practice.questions.length }),
    hasCustomWeight(practice.weight)
      ? t("models.weight", { weight: format.number(practice.weight!, { maximumFractionDigits: 20 }) })
      : null,
  ].filter(Boolean);

  return (
    <div className="border-t border-slate-100">
      <button
        type="button"
        onClick={() => onToggle(disclosureKey)}
        aria-labelledby={nameId}
        aria-expanded={expanded}
        aria-controls={contentId}
        className={cn(
          "flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-portal-300 sm:px-5",
          expanded && "bg-slate-50"
        )}
      >
        <ChevronRight
          className={cn(
            "h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none",
            expanded && "rotate-90"
          )}
          aria-hidden="true"
        />
        <span id={nameId} className="min-w-0 text-sm font-semibold text-slate-800">
          {practice.name}
        </span>
        {practice.requiresEvidence && (
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t("models.evidenceRequired")}
          </span>
        )}
        <span className="ml-auto pl-7 text-[13px] tabular-nums text-slate-500 sm:pl-0">
          {facts.join(" · ")}
        </span>
      </button>

      <CollapsiblePanel id={contentId} expanded={expanded}>
        <div className="bg-slate-50 pb-2 pl-11 pr-4 sm:pl-12 sm:pr-5">
          {practice.description?.trim() && (
            <p className="pb-2 text-[13px] leading-5 text-slate-600">
              {practice.description}
            </p>
          )}
          {practice.questions.length === 0 ? (
            <p className="py-3 text-sm text-slate-500">{t("models.noQuestions")}</p>
          ) : (
            <ol>
              {practice.questions.map((question, questionIndex) => (
                <QuestionRow
                  key={question.id ?? question.code ?? questionIndex}
                  question={question}
                  questionIndex={questionIndex}
                  practice={practice}
                />
              ))}
            </ol>
          )}
        </div>
      </CollapsiblePanel>
    </div>
  );
}

type VisibleModule = {
  module: Module;
  moduleIndex: number;
  practices: { practice: Practice; practiceIndex: number }[];
};

function ModuleCard({
  item,
  dimensionIndex,
  expanded,
  expandedPractices,
  onToggle,
  onTogglePractice,
}: {
  item: VisibleModule;
  dimensionIndex: number;
  expanded: boolean;
  expandedPractices: Set<string>;
  onToggle: (key: string) => void;
  onTogglePractice: (key: string) => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const { module, moduleIndex } = item;
  const key = moduleKey(dimensionIndex, moduleIndex);
  const contentId = `module-content-${key}`;
  const nameId = `module-name-${key}`;
  const facts = [
    t("models.practiceCount", { count: module.practices.length }),
    t("models.questionCount", { count: moduleQuestionCount(module) }),
    hasCustomWeight(module.weight)
      ? t("models.weight", { weight: format.number(module.weight!, { maximumFractionDigits: 20 }) })
      : null,
  ].filter(Boolean);

  return (
    <section
      id={`structure-module-${key}`}
      data-structure-module={key}
      aria-labelledby={nameId}
      className="scroll-mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <h4>
        <button
          type="button"
          onClick={() => onToggle(key)}
          aria-labelledby={nameId}
          aria-expanded={expanded}
          aria-controls={contentId}
          className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-portal-300 sm:px-5"
        >
          <span className="mt-0.5 shrink-0 rounded-md bg-portal-50 px-2 py-0.5 text-xs font-bold tabular-nums text-portal-700">
            {dimensionIndex + 1}.{moduleIndex + 1}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span id={nameId} className="text-base font-bold text-slate-900">
                {module.name}
              </span>
              <span className="text-[13px] font-normal tabular-nums text-slate-500">
                {facts.join(" · ")}
              </span>
            </span>
            {module.description?.trim() && (
              <span
                title={module.description}
                className="mt-1 block truncate text-[13px] font-normal text-slate-500"
              >
                {module.description}
              </span>
            )}
          </span>
          <ChevronDown
            className={cn(
              "mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform duration-300 motion-reduce:transition-none",
              expanded && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>
      </h4>

      <CollapsiblePanel id={contentId} expanded={expanded}>
        {item.practices.length === 0 ? (
          <p className="border-t border-slate-100 px-5 py-4 text-sm text-slate-500">
            {t("models.noPractices")}
          </p>
        ) : (
          item.practices.map(({ practice, practiceIndex }) => {
            const practiceDisclosureKey = practiceKey(dimensionIndex, moduleIndex, practiceIndex);
            return (
              <PracticeRow
                key={practice.code ?? practice.id ?? practiceDisclosureKey}
                practice={practice}
                disclosureKey={practiceDisclosureKey}
                expanded={expandedPractices.has(practiceDisclosureKey)}
                onToggle={onTogglePractice}
              />
            );
          })
        )}
      </CollapsiblePanel>
    </section>
  );
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Read-only outline of a model version: dimensions as headings, modules as
 * cards, practices as rows that open to show their questions. With contents,
 * a list on the left jumps to each module.
 */
export default function ModelStructureExplorer({
  model,
  contents = true,
}: {
  model: MaturityModel;
  contents?: boolean;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const rootRef = useRef<HTMLElement>(null);
  // A module chosen in the contents stays highlighted while it is on screen,
  // even when the page cannot scroll it to the top.
  const jumpedModuleRef = useRef<{ key: string; at: number } | null>(null);
  const counts = useMemo(() => countModelStructure(model), [model]);
  const allModuleKeys = useMemo(
    () =>
      model.dimensions.flatMap((dimension, dimensionIndex) =>
        dimension.modules.map((_, moduleIndex) =>
          moduleKey(dimensionIndex, moduleIndex)
        )
      ),
    [model]
  );
  const allPracticeKeys = useMemo(
    () =>
      model.dimensions.flatMap((dimension, dimensionIndex) =>
        dimension.modules.flatMap((module, moduleIndex) =>
          module.practices.map((_, practiceIndex) =>
            practiceKey(dimensionIndex, moduleIndex, practiceIndex)
          )
        )
      ),
    [model]
  );
  const [query, setQuery] = useState("");
  const [expandedModules, setExpandedModules] = useState<Set<string>>(
    () => new Set(allModuleKeys)
  );
  const [expandedPractices, setExpandedPractices] = useState<Set<string>>(
    () => new Set(allPracticeKeys.slice(0, 1))
  );
  const [currentModule, setCurrentModule] = useState<string | null>(
    allModuleKeys[0] ?? null
  );

  const normalizedQuery = normalizeQuery(query);
  const visibleDimensions = useMemo(
    () =>
      model.dimensions
        .map((dimension, dimensionIndex) => {
          const dimensionMatches = includesQuery(dimension.name, normalizedQuery);
          const modules = dimension.modules
            .map<VisibleModule>((module, moduleIndex) => {
              const showAll =
                !normalizedQuery || dimensionMatches || includesQuery(module.name, normalizedQuery);
              return {
                module,
                moduleIndex,
                practices: module.practices
                  .map((practice, practiceIndex) => ({ practice, practiceIndex }))
                  .filter(({ practice }) => showAll || practiceMatches(practice, normalizedQuery)),
              };
            })
            .filter(
              (item) =>
                !normalizedQuery ||
                item.practices.length > 0 ||
                dimensionMatches ||
                includesQuery(item.module.name, normalizedQuery)
            );
          return { dimension, dimensionIndex, modules };
        })
        .filter((item) => !normalizedQuery || item.modules.length > 0),
    [model, normalizedQuery]
  );
  const visiblePracticeKeys = visibleDimensions.flatMap(({ dimensionIndex, modules }) =>
    modules.flatMap(({ moduleIndex, practices }) =>
      practices.map(({ practiceIndex }) => practiceKey(dimensionIndex, moduleIndex, practiceIndex))
    )
  );
  const allPracticesOpen =
    visiblePracticeKeys.length > 0 &&
    visiblePracticeKeys.every(
      (key) =>
        expandedPractices.has(key) &&
        expandedModules.has(key.split("-").slice(0, 2).join("-"))
    );

  const changeQuery = (value: string) => {
    setQuery(value);
    const nextQuery = normalizeQuery(value);
    if (!nextQuery) return;
    // Open what the search found, so the matching questions are visible.
    const practices = new Set<string>();
    const modules = new Set<string>();
    model.dimensions.forEach((dimension, dimensionIndex) =>
      dimension.modules.forEach((module, moduleIndex) =>
        module.practices.forEach((practice, practiceIndex) => {
          if (practiceMatches(practice, nextQuery)) {
            practices.add(practiceKey(dimensionIndex, moduleIndex, practiceIndex));
            modules.add(moduleKey(dimensionIndex, moduleIndex));
          }
        })
      )
    );
    setExpandedPractices(practices);
    setExpandedModules((current) => new Set([...current, ...modules]));
  };

  const toggle = (setter: typeof setExpandedModules) => (key: string) => {
    setter((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleAllPractices = () => {
    if (allPracticesOpen) {
      setExpandedPractices(new Set());
      return;
    }
    setExpandedPractices(new Set(visiblePracticeKeys));
    setExpandedModules(new Set(allModuleKeys));
  };

  const jumpToModule = (event: MouseEvent<HTMLAnchorElement>, key: string) => {
    event.preventDefault();
    setExpandedModules((current) => new Set([...current, key]));
    const target = document.getElementById(`structure-module-${key}`);
    target?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    target?.querySelector<HTMLButtonElement>("h4 button")?.focus({ preventScroll: true });
    jumpedModuleRef.current = { key, at: Date.now() };
    setCurrentModule(key);
  };

  // Highlight the module being read in the contents list.
  useEffect(() => {
    if (!contents) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const nodes = Array.from(
        rootRef.current?.querySelectorAll<HTMLElement>("[data-structure-module]") ?? []
      );
      const jump = jumpedModuleRef.current;
      const jumped = jump
        ? nodes.find((node) => node.dataset.structureModule === jump.key)
        : undefined;
      if (jump && jumped) {
        const box = jumped.getBoundingClientRect();
        // Smooth scrolling takes a moment to bring the module on screen.
        const scrolling = Date.now() - jump.at < 1000;
        if (scrolling || (box.top < window.innerHeight && box.bottom > 0)) {
          setCurrentModule(jump.key);
          return;
        }
      }
      jumpedModuleRef.current = null;
      let current = nodes[0]?.dataset.structureModule ?? null;
      for (const node of nodes) {
        if (node.getBoundingClientRect().top > 160) break;
        current = node.dataset.structureModule ?? current;
      }
      setCurrentModule(current);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [contents, normalizedQuery]);

  const totals = t("models.structureTotals", {
    dimensions: t("models.dimensionCount", { count: counts.dimensions }),
    modules: t("models.moduleCount", { count: counts.modules }),
    practices: t("models.practiceCount", { count: counts.practices }),
    questions: t("models.questionCount", { count: counts.questions }),
  });

  if (model.dimensions.length === 0) {
    return (
      <section aria-labelledby="model-structure-heading" className="min-w-0">
        <h2 id="model-structure-heading" className="sr-only">
          {t("models.structureTitle")}
        </h2>
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <Layers3 className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
          <h3 className="mt-3 text-sm font-semibold text-slate-800">
            {t("models.noStructure")}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {t("models.addDimension")}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={rootRef}
      aria-labelledby="model-structure-heading"
      className={cn(
        "min-w-0",
        contents && "lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-6"
      )}
    >
      <h2 id="model-structure-heading" className="sr-only">
        {t("models.structureTitle")}
      </h2>

      {contents && (
        <nav
          aria-label={t("models.contents")}
          className="sticky top-6 hidden max-h-[calc(100vh-3rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm lg:block"
        >
          <p className="px-2.5 pb-1.5 pt-1 text-[13px] font-bold text-slate-900">
            {t("models.contents")}
          </p>
          <ol className="space-y-0.5">
            {model.dimensions.map((dimension, dimensionIndex) => (
              <li key={dimension.id ?? dimensionIndex} className={dimensionIndex > 0 ? "pt-2" : undefined}>
                <p className="flex gap-2 px-2.5 py-1.5 text-[13px] font-semibold text-slate-900">
                  <span className="min-w-0 flex-1">
                    {dimensionIndex + 1} · {dimension.name}
                  </span>
                  <span className="font-normal tabular-nums text-slate-500">
                    {format.number(dimensionQuestionCount(dimension))}
                  </span>
                </p>
                <ol className="space-y-0.5">
                  {dimension.modules.map((module, moduleIndex) => {
                    const key = moduleKey(dimensionIndex, moduleIndex);
                    const isCurrent = currentModule === key;
                    return (
                      <li key={module.code ?? moduleIndex}>
                        <a
                          href={`#structure-module-${key}`}
                          onClick={(event) => jumpToModule(event, key)}
                          aria-current={isCurrent ? "location" : undefined}
                          className={cn(
                            "flex gap-2 rounded-lg py-1.5 pl-5 pr-2.5 text-[13px] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300",
                            isCurrent
                              ? "bg-portal-50 font-semibold text-portal-800"
                              : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          )}
                        >
                          <span className="tabular-nums text-slate-400">
                            {dimensionIndex + 1}.{moduleIndex + 1}
                          </span>
                          <span className="min-w-0 flex-1">{module.name}</span>
                          <span className="font-normal tabular-nums text-slate-500">
                            {format.number(moduleQuestionCount(module))}
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ol>
              </li>
            ))}
          </ol>
          <p className="mx-2.5 mt-2 border-t border-slate-100 pb-1 pt-2 text-xs leading-5 text-slate-500">
            {t("models.contentsHint")}
          </p>
        </nav>
      )}

      <div className="min-w-0 space-y-4">
        <div className="space-y-1.5">
          <label className="relative flex w-full items-center">
            <span className="sr-only">{t("models.findInStructure")}</span>
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => changeQuery(event.target.value)}
              placeholder={t("models.findInStructure")}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-portal-400 focus:ring-2 focus:ring-portal-100 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => changeQuery("")}
                aria-label={t("common.actions.clearSearch")}
                className="absolute right-2 rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-portal-300"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </label>
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <p className="py-2 text-[13px] text-slate-500">{totals}</p>
            {visiblePracticeKeys.length > 0 && (
              <button
                type="button"
                onClick={toggleAllPractices}
                className="-mr-2 rounded-md px-2 py-2 text-[13px] font-semibold text-portal-action transition hover:bg-portal-50 hover:text-portal-800 focus:outline-none focus:ring-2 focus:ring-portal-300"
              >
                {allPracticesOpen ? t("models.closeAllPractices") : t("models.openAllPractices")}
              </button>
            )}
          </div>
        </div>

        {visibleDimensions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            <p className="text-sm text-slate-600">
              {t("models.noStructureMatches", { query: query.trim() })}
            </p>
            <button
              type="button"
              onClick={() => changeQuery("")}
              className="mt-3 rounded-md px-2 py-1.5 text-sm font-semibold text-portal-action transition hover:bg-portal-50 focus:outline-none focus:ring-2 focus:ring-portal-300"
            >
              {t("common.actions.clearSearch")}
            </button>
          </div>
        ) : (
          visibleDimensions.map(({ dimension, dimensionIndex, modules }) => {
            const headingId = `dimension-heading-${dimensionIndex}`;
            const facts = [
              t("models.moduleCount", { count: dimension.modules.length }),
              t("models.questionCount", { count: dimensionQuestionCount(dimension) }),
              hasCustomWeight(dimension.weight)
                ? t("models.weight", { weight: format.number(dimension.weight!, { maximumFractionDigits: 20 }) })
                : null,
            ].filter(Boolean);
            return (
              <section
                key={dimension.id ?? dimensionIndex}
                id={`dimension-${dimensionIndex + 1}`}
                aria-labelledby={headingId}
                className={cn("scroll-mt-6 space-y-3", dimensionIndex > 0 && "pt-4")}
              >
                <header className="px-0.5 pt-1">
                  <p className="text-[13px] font-semibold text-portal-action">
                    {t("models.dimensionNumber", { number: dimensionIndex + 1 })}
                  </p>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                    <h3 id={headingId} className="text-xl font-bold tracking-tight text-slate-950">
                      {dimension.name}
                    </h3>
                    <p className="text-[13px] text-slate-500">{facts.join(" · ")}</p>
                  </div>
                  {dimension.description?.trim() && (
                    <p
                      title={dimension.description}
                      className="mt-1 max-w-3xl truncate text-sm leading-6 text-slate-600"
                    >
                      {dimension.description}
                    </p>
                  )}
                </header>

                {modules.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-500">
                    {t("models.noModules")}
                  </p>
                ) : (
                  modules.map((item) => {
                    const key = moduleKey(dimensionIndex, item.moduleIndex);
                    return (
                      <ModuleCard
                        key={item.module.code ?? item.moduleIndex}
                        item={item}
                        dimensionIndex={dimensionIndex}
                        expanded={expandedModules.has(key)}
                        expandedPractices={expandedPractices}
                        onToggle={toggle(setExpandedModules)}
                        onTogglePractice={toggle(setExpandedPractices)}
                      />
                    );
                  })
                )}
              </section>
            );
          })
        )}
      </div>
    </section>
  );
}
