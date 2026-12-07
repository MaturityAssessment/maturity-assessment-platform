import { useTranslations } from "next-intl";
import { Tab, TabGroup, TabList, TabPanel, TabPanels } from "@headlessui/react";
import type { ReactNode } from "react";

type EditorTab = {
  id: string;
  label: string;
  count?: number;
  issueCount?: number;
  content: ReactNode;
};

/** The list of children opens first: it is what people edit most. */
const FIRST_TAB = { dimension: "modules", module: "practices", practice: "questions" } as const;

export default function ElementEditorTabs({
  kind,
  tabs,
  initialTab,
}: {
  kind: "dimension" | "module" | "practice";
  tabs: EditorTab[];
  initialTab?: string;
}) {
  const t = useTranslations("editor");
  const ordered = [
    ...tabs.filter((tab) => tab.id === FIRST_TAB[kind]),
    ...tabs.filter((tab) => tab.id !== FIRST_TAB[kind]),
  ];
  return (
    <TabGroup defaultIndex={Math.max(0, ordered.findIndex(tab => tab.id === initialTab))} className="@container">
      <TabList
        aria-label={t(`${kind}Settings`)}
        className="mt-4 flex gap-6 overflow-x-auto border-b border-slate-200"
      >
        {ordered.map((tab) => (
          <Tab
            key={tab.id}
            data-editor-tab={tab.id}
            className="group flex min-h-11 shrink-0 items-center justify-center gap-1.5 px-0.5 text-sm font-semibold text-slate-600 outline-none transition hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-portal-400 data-[selected]:text-portal-800 data-[selected]:shadow-[inset_0_-2px_0_rgb(var(--portal-700))]"
          >
            {tab.label}
            {!!tab.issueCount && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-red-100 px-1.5 text-[11px] font-bold text-red-800" aria-label={t("questionIssueCount", { count: tab.issueCount })}>
                {tab.issueCount}
              </span>
            )}
            {tab.count !== undefined && tab.count > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-slate-100 px-1.5 text-[11px] font-bold tabular-nums text-slate-600 group-data-[selected]:bg-portal-50 group-data-[selected]:text-portal-800">
                {tab.count}
              </span>
            )}
          </Tab>
        ))}
      </TabList>
      <TabPanels className="pt-6">
        {ordered.map((tab) => (
          <TabPanel
            key={tab.id}
            className="space-y-6 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-portal-400"
          >
            {tab.content}
          </TabPanel>
        ))}
      </TabPanels>
    </TabGroup>
  );
}

export function EditorSectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const t = useTranslations("editor");
  return (
    <div>
      <h3 className="text-[17px] font-semibold tracking-tight text-slate-900">{title}</h3>
      <p className="mt-1 max-w-2xl text-[13px] leading-5 text-slate-600">{description}</p>
    </div>
  );
}
