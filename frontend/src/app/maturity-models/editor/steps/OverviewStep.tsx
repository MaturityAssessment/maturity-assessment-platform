"use client";

import { useTranslations, useFormatter } from "next-intl";

import { FileUp, ScrollText } from "lucide-react";
import { useState, type ReactNode } from "react";
import type {
  Domain,
  MaturityModelEditorDocument,
} from "@/api/types";
import {
  Card,
  inputClass,
  labelClass,
  secondaryButtonClass,
} from "../components/FormFields";
import ImportWorkbookDialog, { WORKBOOK_TEMPLATE_HREF } from "../components/ImportWorkbookDialog";
import { TEXT_LIMITS } from "@/config/textLimits";

export default function OverviewStep({
  document,
  domains,
  editing,
  importing,
  onChange,
  onImportWorkbook,
}: {
  document: MaturityModelEditorDocument;
  domains: Domain[];
  editing: boolean;
  importing: boolean;
  onChange: (document: MaturityModelEditorDocument) => void;
  /** Imports a workbook the person chose after reading what it replaces. */
  onImportWorkbook: (file: File) => Promise<boolean>;
}) {
  const t = useTranslations("editor");
  const format = useFormatter();
  const [importOpen, setImportOpen] = useState(false);
  const [changelogImportError, setChangelogImportError] = useState<
    "markdownRequired" | "changelogTooLong" | null
  >(null);

  const importChangelog = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".md")) {
      setChangelogImportError("markdownRequired");
      return;
    }
    const markdown = await file.text();
    if (markdown.length > TEXT_LIMITS.changelog) {
      setChangelogImportError(
        "changelogTooLong"
      );
      return;
    }
    setChangelogImportError(null);
    onChange({ ...document, changelogMarkdown: markdown });
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <h1 className="sr-only">{t("overviewTitle")}</h1>
      <div className="flex min-w-0 flex-col gap-5">
        {!editing && (
          <Card title={t("aboutModel")} titleId="model-about" description={t("aboutModelHelp")}>
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem]">
              <label className={labelClass}>
                {t("modelName")}
                <input
                  id="model-name"
                  className={inputClass}
                  value={document.name}
                  maxLength={TEXT_LIMITS.name}
                  onChange={(event) =>
                    onChange({ ...document, name: event.target.value })
                  }
                />
              </label>
              <label className={labelClass}>
                {t("domain")}
                <select
                  id="model-domain"
                  className={inputClass}
                  value={document.domainId ?? ""}
                  onChange={(event) =>
                    onChange({
                      ...document,
                      domainId: event.target.value
                        ? Number(event.target.value)
                        : undefined,
                    })
                  }
                >
                  <option value="">{t("selectDomain")}</option>
                  {domains.map((domain) => (
                    <option key={domain.id} value={domain.id}>
                      {domain.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={`${labelClass} md:col-span-2`}>
                {t("descriptionRequired")}
                <textarea
                  id="model-description"
                  rows={4}
                  className={inputClass}
                  value={document.description}
                  maxLength={TEXT_LIMITS.description}
                  onChange={(event) =>
                    onChange({ ...document, description: event.target.value })
                  }
                />
              </label>
            </div>
          </Card>
        )}

        <Card
          title={<label htmlFor="model-changelog">{t("releaseNotes")}</label>}
          description={t("changelogHelp")}
          actions={
            <label className={secondaryButtonClass}>
              <FileUp className="size-4" aria-hidden="true" />
              {t("importMarkdown")}
              <input
                type="file"
                accept=".md,text/markdown,text/plain"
                className="sr-only"
                onChange={(event) => {
                  void importChangelog(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>
          }
        >
          <div className="relative">
            <ScrollText
              className="pointer-events-none absolute left-3 top-3 size-4 text-slate-400"
              aria-hidden="true"
            />
            <textarea
              id="model-changelog"
              rows={8}
              aria-describedby="model-changelog-help"
              className={`${inputClass} mt-0 resize-y pl-10 font-mono text-[13px] leading-6`}
              value={document.changelogMarkdown}
              maxLength={TEXT_LIMITS.changelog}
              placeholder={t("changelogPlaceholder")}
              onChange={(event) => {
                setChangelogImportError(null);
                onChange({
                  ...document,
                  changelogMarkdown: event.target.value,
                });
              }}
            />
          </div>
          <div className="mt-1.5 flex items-start justify-between gap-4 text-xs">
            <p
              id="model-changelog-help"
              role={changelogImportError ? "alert" : undefined}
              className={changelogImportError ? "text-red-600" : "text-slate-500"}
            >
              {changelogImportError ? t(changelogImportError, { limit: TEXT_LIMITS.changelog }) : t("markdownHelp")}
            </p>
            <span className="shrink-0 tabular-nums text-slate-500">
              {t("characterCount", {
                count: format.number(document.changelogMarkdown.length),
                limit: format.number(TEXT_LIMITS.changelog),
              })}
            </span>
          </div>
        </Card>

        <Card title={t("evaluation")} description={t("evaluationHelp")}>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-portal-200 bg-portal-50 p-4">
            <input
              id="model-auto-evaluated"
              type="checkbox"
              className="mt-0.5 size-4 rounded border-slate-300 text-portal-700 focus:ring-portal-400"
              checked={document.autoEvaluated}
              onChange={(event) =>
                onChange({
                  ...document,
                  autoEvaluated: event.target.checked,
                })
              }
            />
            <span>
              <span className="block text-sm font-semibold text-slate-900">
                {t("autoEvaluate")}
              </span>
              <span className="mt-1 block text-[13px] leading-5 text-slate-600">
                {t("autoEvaluateHelp")}
              </span>
            </span>
          </label>
        </Card>
      </div>

      <aside className="flex min-w-0 flex-col gap-4" aria-label={t("overviewSide")}>
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-lg bg-portal-50 text-portal-700">
              <FileUp className="size-[18px]" aria-hidden="true" />
            </span>
            <h2 className="text-[15px] font-semibold text-slate-900">{t("importDialogTitle")}</h2>
          </div>
          <p className="mt-2 text-[13px] leading-5 text-slate-600">{editing ? t("importCardVersion") : t("importCardModel")}</p>
          <button type="button" onClick={() => setImportOpen(true)} disabled={importing}
            className={`${secondaryButtonClass} mt-4 h-10 w-full`}>
            {importing ? t("importing") : t("importWorkbookOpen")}
          </button>
          <a href={WORKBOOK_TEMPLATE_HREF} download className="mt-3 inline-flex text-[13px] font-semibold text-portal-700 hover:underline">
            {t("downloadTemplate")}
          </a>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-[15px] font-semibold text-slate-900">{t("thisDraft")}</h2>
          <dl className="mt-2 text-[13px]">
            {editing && <DraftRow term={t("draftBasedOn")}>{document.name}</DraftRow>}
            <DraftRow term={t("draftSavesAs")}>{editing ? t("draftSavesAsVersion") : t("draftSavesAsModel")}</DraftRow>
            <DraftRow term={t("draftKept")}>{t("draftKeptValue")}</DraftRow>
          </dl>
          <p className="mt-3 text-[13px] leading-5 text-slate-600">{editing ? t("overviewEditHelp") : t("activationSeparateShort")}</p>
        </section>
      </aside>

      <ImportWorkbookDialog
        open={importOpen}
        editing={editing}
        importing={importing}
        onClose={() => setImportOpen(false)}
        onImport={onImportWorkbook}
      />
    </div>
  );
}

function DraftRow({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-slate-100 py-2 last:border-0">
      <dt className="w-24 shrink-0 text-slate-500">{term}</dt>
      <dd className="min-w-0 flex-1 break-words text-slate-800">{children}</dd>
    </div>
  );
}
