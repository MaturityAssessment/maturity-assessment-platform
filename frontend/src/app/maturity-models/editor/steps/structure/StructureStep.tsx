import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { PanelLeftClose, PanelLeftOpen, Pin } from "lucide-react";
import type { MaturityModelEditorDocument } from "@/api/types";
import { cn } from "@/lib/utils";
import type {
  EditorIssue,
  Selection,
  StructureEditorCommands,
} from "../../model/editorTypes";
import ModelOutline from "./ModelOutline";
import SelectedItemEditor from "./SelectedItemEditor";
import { QuestionSheetSlot } from "./questionSheetSlot";

const PREFS_KEY = "maturity-model-editor:contents:v1";
const MIN_WIDTH = 240;
const MAX_WIDTH = 480;
const DEFAULT_WIDTH = 300;
type ContentsPrefs = { open: boolean; pinned: boolean; width: number };

function readPrefs(): ContentsPrefs {
  const fallback = { open: true, pinned: true, width: DEFAULT_WIDTH };
  try {
    const saved = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "null") as Partial<ContentsPrefs> | null;
    if (!saved) return fallback;
    return {
      open: saved.open ?? true,
      pinned: saved.pinned ?? true,
      width: Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Number(saved.width) || DEFAULT_WIDTH)),
    };
  } catch {
    return fallback;
  }
}

function useWideScreen() {
  const [wide, setWide] = useState(() => typeof window === "undefined" || window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const change = () => setWide(query.matches);
    change();
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return wide;
}

/**
 * Structure: the model's contents on the left, the selected element in the middle and, for a
 * question, a side sheet on the right. Contents stay beside the page when pinned on wide
 * screens; otherwise they open over it and close after choosing. Closed, only the button to
 * show them remains.
 */
export default function StructureStep({
  document,
  selection,
  issues,
  initialIssue,
  onSelect,
  commands,
}: {
  document: MaturityModelEditorDocument;
  selection: Selection | null;
  issues: EditorIssue[];
  initialIssue?: EditorIssue | null;
  onSelect: (selection: Selection) => void;
  commands: StructureEditorCommands;
}) {
  const t = useTranslations("editor");
  const wide = useWideScreen();
  const [prefs, setPrefs] = useState<ContentsPrefs>(() => {
    const saved = readPrefs();
    return { ...saved, open: saved.open && window.matchMedia("(min-width: 1024px)").matches };
  });
  const [sheetSlot, setSheetSlot] = useState<HTMLDivElement | null>(null);
  const showButton = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const resizing = useRef<{ start: number; width: number } | null>(null);
  const open = prefs.open;
  const docked = prefs.open && prefs.pinned && wide;
  const overlay = open && !docked;
  const selected =
    selection ??
    (document.dimensions[0]
      ? { type: "dimension" as const, key: document.dimensions[0].clientKey }
      : null);

  const update = useCallback((next: Partial<ContentsPrefs>) => {
    setPrefs((current) => {
      const merged = { ...current, ...next };
      try {
        window.localStorage.setItem(PREFS_KEY, JSON.stringify({ open: merged.open, pinned: merged.pinned, width: merged.width }));
      } catch {
        // Preferences are a convenience; the editor works without storage.
      }
      return merged;
    });
  }, []);

  // On narrow screens contents start closed so the element has the room.
  useEffect(() => {
    if (!wide) setPrefs((current) => ({ ...current, open: false }));
  }, [wide]);

  const hide = () => {
    update({ open: false });
    window.setTimeout(() => showButton.current?.focus(), 0);
  };
  const choose = (next: Selection) => {
    onSelect(next);
    if (overlay) update({ open: false });
    main.current?.scrollTo({ top: 0 });
  };

  const startResize = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    resizing.current = { start: event.clientX, width: prefs.width };
  };
  const moveResize = (event: PointerEvent<HTMLDivElement>) => {
    if (!resizing.current) return;
    const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, resizing.current.width + event.clientX - resizing.current.start));
    setPrefs((current) => ({ ...current, width }));
  };
  const endResize = () => {
    if (!resizing.current) return;
    resizing.current = null;
    update({});
  };
  const keyResize = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowLeft" ? -16 : event.key === "ArrowRight" ? 16 : 0;
    if (!step) return;
    event.preventDefault();
    update({ width: Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, prefs.width + step)) });
  };

  const iconButton = "grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400";

  return (
    <QuestionSheetSlot.Provider value={sheetSlot}>
      <div className="relative flex min-h-0 flex-1">
        <h1 className="sr-only">{t("structureStep")}</h1>
        {!docked && (
          <div role="region" aria-label={t("contentsHidden")} className="flex w-12 shrink-0 flex-col items-center border-r border-slate-200 bg-white pt-3">
            <button
              ref={showButton}
              type="button"
              onClick={() => update({ open: true })}
              aria-expanded={open}
              aria-label={t("showContents")}
              title={t("showContents")}
              className="grid size-9 place-items-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400"
            >
              <PanelLeftOpen className="size-[18px]" aria-hidden="true" />
            </button>
          </div>
        )}
        {overlay && (
          <div aria-hidden="true" className="absolute inset-0 z-20 bg-slate-900/20" onClick={hide} />
        )}
        {open && (
          <div
            role="region"
            aria-label={t("contentsTitle")}
            onKeyDown={(event) => { if (overlay && event.key === "Escape") hide(); }}
            style={docked ? { width: prefs.width } : undefined}
            className={cn(
              "flex min-h-0 flex-col border-r border-slate-200 bg-white",
              docked ? "relative shrink-0" : "absolute inset-y-0 left-0 z-30 w-[min(20rem,calc(100%-2.5rem))] shadow-2xl"
            )}
          >
            <ModelOutline
              document={document}
              selection={selected}
              issues={issues}
              onSelect={choose}
              commands={commands}
              headerActions={
                <>
                  {wide && (
                    <button type="button" aria-pressed={prefs.pinned} onClick={() => update({ pinned: !prefs.pinned })}
                      aria-label={t("keepContentsBeside")} title={t("keepContentsBeside")}
                      className={cn(iconButton, prefs.pinned && "bg-portal-50 text-portal-700 hover:bg-portal-100 hover:text-portal-800")}>
                      <Pin className="size-4" aria-hidden="true" />
                    </button>
                  )}
                  <button type="button" onClick={hide} aria-label={t("hideContents")} title={t("hideContents")} className={iconButton}>
                    <PanelLeftClose className="size-4" aria-hidden="true" />
                  </button>
                </>
              }
            />
            {docked && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label={t("resizeContents")}
                aria-valuemin={MIN_WIDTH}
                aria-valuemax={MAX_WIDTH}
                aria-valuenow={prefs.width}
                tabIndex={0}
                onPointerDown={startResize}
                onPointerMove={moveResize}
                onPointerUp={endResize}
                onPointerCancel={endResize}
                onKeyDown={keyResize}
                title={t("resizeContents")}
                className="absolute -right-1 inset-y-0 z-10 w-2 cursor-col-resize touch-none outline-none hover:bg-portal-200/60 focus-visible:bg-portal-300"
              />
            )}
          </div>
        )}
        <div ref={main} id="structure-main" className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[61rem] px-4 py-6 sm:px-8 sm:py-7">
            {!selected ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center text-slate-600">
                <p>{t("addDimensionHelp")}</p>
                <button type="button" onClick={() => commands.addDimension()}
                  className="mt-4 inline-flex h-10 items-center rounded-lg bg-portal-action px-4 text-sm font-semibold text-white hover:bg-portal-action-hover">
                  {t("dimensionAdd")}
                </button>
              </div>
            ) : (
              <SelectedItemEditor
                document={document}
                selection={selected}
                initialIssue={initialIssue}
                onSelect={choose}
                commands={commands}
              />
            )}
          </div>
        </div>
        <div ref={setSheetSlot} className="contents" />
      </div>
    </QuestionSheetSlot.Provider>
  );
}
