"use client";
import { Dialog, DialogBackdrop, DialogPanel } from "@headlessui/react";
import Tippy from "@tippyjs/react";
import { Check, Flag, LayoutDashboard, PanelLeftClose, PanelLeftOpen, Pin, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";

import { cn } from "@/lib/utils";
import AssessmentNavigationMenu, { type AssessmentNavigationGroup, type AssessmentNavigationPractice } from "./AssessmentNavigationMenu";
import {
  CONTENTS_DEFAULT_WIDTH,
  CONTENTS_MAX_WIDTH,
  CONTENTS_MIN_WIDTH,
  CONTENTS_PINNED_KEY,
  CONTENTS_WIDTH_KEY,
  CONTENTS_WIDTH_STEP,
  clampContentsWidth,
  readContentsWidth,
} from "./assessmentWorkspace";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export type AssessmentContentsProps = {
  /** The assessment's name, shown above the Overview link. */
  title: string;
  overview: { done: number; total: number; onOpen: () => void };
  groups: AssessmentNavigationGroup[];
  activeModuleKey: string;
  /** Null on a module page. */
  activePracticeKey: string | null;
  liveEditors?: ReadonlyMap<string, string>;
  /** Open as a panel over the page (any width) or, on small screens, as a drawer. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onModuleSelect: (moduleKey: string) => void;
  onPracticeSelect: (practiceKey: string) => void;
};

/**
 * The assessment's contents, as an extra to the breadcrumb and the bottom bar. Closed, it is a
 * narrow strip; opened, it lays over the page and mutes it; pinned, it sits beside the page.
 * Pinned and width are remembered on this device.
 */
export default function AssessmentContents(props: AssessmentContentsProps) {
  const { open, onOpenChange, groups, activeModuleKey, activePracticeKey } = props;
  const ta = useTranslations("assessment");
  const desktop = useDesktop();
  const [pinned, setPinned] = useState(false);
  const [width, setWidth] = useState(CONTENTS_DEFAULT_WIDTH);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setPinned(readStored(CONTENTS_PINNED_KEY) === "true");
    setWidth(readContentsWidth(readStored(CONTENTS_WIDTH_KEY)));
  }, []);

  const docked = desktop && pinned;
  const changePinned = (next: boolean) => {
    setPinned(next);
    writeStored(CONTENTS_PINNED_KEY, String(next));
    onOpenChange(false);
  };
  const changeWidth = useCallback((next: number, persist: boolean) => {
    const value = clampContentsWidth(next);
    setWidth(value);
    if (persist) writeStored(CONTENTS_WIDTH_KEY, String(value));
  }, []);
  const choose = (action: () => void) => () => {
    if (!docked) onOpenChange(false);
    action();
  };
  const panelProps = {
    ...props,
    docked,
    desktop,
    closeRef,
    width,
    onWidthChange: changeWidth,
    onPin: () => changePinned(!pinned),
    onClose: () => (docked ? changePinned(false) : onOpenChange(false)),
    onModuleSelect: (key: string) => choose(() => props.onModuleSelect(key))(),
    onPracticeSelect: (key: string) => choose(() => props.onPracticeSelect(key))(),
    onOverview: choose(props.overview.onOpen),
  };
  const currentModule = groups.flatMap(group => group.modules).find(module => module.key === activeModuleKey);

  return (
    <>
      {docked ? (
        <aside aria-label={ta("workspace.contents")} style={{ width }}
          className="relative hidden min-h-0 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
          <ContentsPanel {...panelProps} />
        </aside>
      ) : (
        <ContentsRail practices={currentModule?.locked ? [] : currentModule?.practices ?? []} activePracticeKey={activePracticeKey}
          overview={props.overview} onShow={() => onOpenChange(true)} onOverview={props.overview.onOpen}
          onPracticeSelect={props.onPracticeSelect} />
      )}
      <Dialog open={open && !docked} onClose={() => onOpenChange(false)} initialFocus={closeRef} className="relative z-40">
        <DialogBackdrop transition
          className="fixed inset-x-0 bottom-0 top-[60px] bg-slate-900/45 transition-opacity duration-200 data-[closed]:opacity-0 motion-reduce:transition-none" />
        <DialogPanel transition aria-label={ta("workspace.contents")} style={desktop ? { width } : undefined}
          className="fixed bottom-0 left-0 top-[60px] flex w-[330px] max-w-[85vw] flex-col bg-white shadow-xl transition duration-200 ease-out data-[closed]:-translate-x-6 data-[closed]:opacity-0 motion-reduce:transition-none">
          <ContentsPanel {...panelProps} />
        </DialogPanel>
      </Dialog>
    </>
  );
}

function ContentsPanel({ title, overview, groups, activeModuleKey, activePracticeKey, liveEditors, docked, desktop, closeRef,
  width, onWidthChange, onPin, onClose, onModuleSelect, onPracticeSelect, onOverview }: AssessmentContentsProps & {
  docked: boolean;
  desktop: boolean;
  closeRef: RefObject<HTMLButtonElement>;
  width: number;
  onWidthChange: (width: number, persist: boolean) => void;
  onPin: () => void;
  onClose: () => void;
  onOverview: () => void;
}) {
  const ta = useTranslations("assessment");
  const scrollRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ top: false, bottom: false });

  const measure = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    const top = node.scrollTop > 1;
    const bottom = node.scrollTop + node.clientHeight < node.scrollHeight - 1;
    setEdges(current => current.top === top && current.bottom === bottom ? current : { top, bottom });
  }, []);

  // Open scrolled to where the person is.
  useIsomorphicLayoutEffect(() => {
    const current = scrollRef.current?.querySelector<HTMLElement>('[aria-current="step"], [aria-current="page"]');
    if (current && scrollRef.current) {
      const box = scrollRef.current.getBoundingClientRect();
      const item = current.getBoundingClientRect();
      if (item.top < box.top || item.bottom > box.bottom) {
        scrollRef.current.scrollTop += item.top - box.top - box.height / 2 + item.height / 2;
      }
    }
    measure();
  }, [measure]);

  useEffect(() => {
    if (!contentRef.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(contentRef.current);
    if (scrollRef.current) observer.observe(scrollRef.current);
    return () => observer.disconnect();
  }, [measure]);

  const pct = overview.total > 0 ? Math.round((overview.done / overview.total) * 100) : 0;

  return (
    <>
      <div className="flex shrink-0 items-center gap-0.5 pb-1 pl-5 pr-2 pt-2.5">
        <h2 title={title} className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-600">{title}</h2>
        {desktop && (
          <HeaderButton label={ta(docked ? "workspace.unpin" : "workspace.pin")} pressed={docked} onClick={onPin}>
            <Pin className="size-4" aria-hidden="true" />
          </HeaderButton>
        )}
        <HeaderButton ref={closeRef} label={ta(docked ? "workspace.hide" : "workspace.close")} onClick={onClose} large={!desktop}>
          {docked ? <PanelLeftClose className="size-4" aria-hidden="true" /> : <X className={desktop ? "size-4" : "size-5"} aria-hidden="true" />}
        </HeaderButton>
      </div>
      <div className="shrink-0 pl-2.5 pr-2">
        <button type="button" onClick={onOverview}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400">
          <span className="flex size-[30px] shrink-0 items-center justify-center rounded-lg bg-portal-50 text-portal-700" aria-hidden="true">
            <LayoutDashboard className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-slate-900">{ta("overview")}</span>
            <span className="mt-1 flex items-center gap-2">
              <span className="h-1 flex-1 overflow-hidden rounded-full bg-portal-100" aria-hidden="true">
                <span className="block h-full rounded-full bg-portal-600" style={{ width: `${pct}%` }} />
              </span>
              <span className="whitespace-nowrap text-xs text-slate-500">{ta("workspace.practicesDone", { done: overview.done, total: overview.total })}</span>
            </span>
          </span>
        </button>
        <div className="ml-2.5 mr-1.5 mt-2 h-px bg-slate-100" />
      </div>
      <div className="relative min-h-0 flex-1">
        <nav ref={scrollRef} aria-label={ta("workspace.contents")} onScroll={measure}
          className="h-full overflow-y-auto overscroll-contain pb-7 pl-2.5 pr-2 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-transparent hover:scrollbar-thumb-slate-300 focus-within:scrollbar-thumb-slate-300 lg:mr-1">
          <div ref={contentRef}>
            <AssessmentNavigationMenu groups={groups} activeModuleKey={activeModuleKey} activePracticeKey={activePracticeKey}
              liveEditors={liveEditors} onModuleSelect={onModuleSelect} onPracticeSelect={onPracticeSelect} />
          </div>
        </nav>
        <span aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-white to-transparent transition-opacity", edges.top ? "opacity-100" : "opacity-0")} />
        <span aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-white to-transparent transition-opacity", edges.bottom ? "opacity-100" : "opacity-0")} />
      </div>
      {desktop && <ResizeHandle width={width} onChange={onWidthChange} />}
    </>
  );
}

function ContentsRail({ practices, activePracticeKey, overview, onShow, onOverview, onPracticeSelect }: {
  practices: AssessmentNavigationPractice[];
  activePracticeKey: string | null;
  overview: AssessmentContentsProps["overview"];
  onShow: () => void;
  onOverview: () => void;
  onPracticeSelect: (key: string) => void;
}) {
  const ta = useTranslations("assessment");
  const overviewLabel = `${ta("overview")} · ${ta("workspace.practicesDone", { done: overview.done, total: overview.total })}`;
  return (
    <nav aria-label={ta("workspace.contentsClosed")} data-help-tour="assessment-navigation"
      className="hidden min-h-0 w-12 shrink-0 flex-col items-center gap-2.5 border-r border-slate-100 bg-white py-2.5 lg:flex">
      <RailButton label={ta("workspace.show")} onClick={onShow}>
        <PanelLeftOpen className="size-4" aria-hidden="true" />
      </RailButton>
      <RailButton label={overviewLabel} onClick={onOverview} className="bg-portal-50 text-portal-700 hover:bg-portal-100 hover:text-portal-800">
        <LayoutDashboard className="size-4" aria-hidden="true" />
      </RailButton>
      {practices.length > 0 && <span aria-hidden="true" className="h-px w-5 shrink-0 bg-slate-100" />}
      <ol className="flex min-h-0 flex-col items-center gap-2 overflow-y-auto px-1 py-0.5 [scrollbar-width:none]">
        {practices.map((practice, index) => {
          const current = practice.key === activePracticeKey;
          const flagged = practice.outstandingFlaggedCount > 0;
          const done = practice.isRequiredComplete && !flagged;
          const status = flagged ? ta("changesLeft", { count: practice.outstandingFlaggedCount })
            : done ? ta("requiredCompleteShort") : ta("answered", { answered: practice.answeredCount, total: practice.totalEnabledQuestions });
          return (
            <li key={practice.key}>
              <Tippy content={practice.name} placement="right" delay={[150, 0]}>
                <button type="button" onClick={() => onPracticeSelect(practice.key)} aria-current={current ? "step" : undefined}
                  aria-label={`${practice.name}, ${status}`}
                  className={cn("flex size-[26px] items-center justify-center rounded-full text-xs font-semibold tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 focus-visible:ring-offset-1",
                    current ? "bg-portal-600 text-white" : flagged ? "bg-orange-50 text-orange-700" : done ? "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                      : activePracticeKey === null && practice.answeredCount > 0 ? "text-portal-700 ring-2 ring-inset ring-portal-500"
                        : "text-slate-500 ring-[1.5px] ring-inset ring-slate-300 hover:text-slate-800 hover:ring-slate-400")}>
                  {flagged ? <Flag className="size-3" aria-hidden="true" /> : done && !current ? <Check className="size-3 stroke-[3]" aria-hidden="true" /> : index + 1}
                </button>
              </Tippy>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function RailButton({ label, onClick, className, children }: { label: string; onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <Tippy content={label} placement="right" delay={[150, 0]}>
      <button type="button" onClick={onClick} aria-label={label}
        className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400", className)}>
        {children}
      </button>
    </Tippy>
  );
}

const HeaderButton = forwardRef<HTMLButtonElement, {
  label: string; pressed?: boolean; large?: boolean; onClick: () => void; children: ReactNode;
}>(function HeaderButton({ label, pressed, large, onClick, children }, ref) {
  return (
    <button ref={ref} type="button" onClick={onClick} aria-label={label} title={label} aria-pressed={pressed}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400",
        large ? "size-11" : "size-8",
        pressed ? "bg-portal-50 text-portal-700 hover:bg-portal-100" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800")}>
      {children}
    </button>
  );
});

function ResizeHandle({ width, onChange }: { width: number; onChange: (width: number, persist: boolean) => void }) {
  const ta = useTranslations("assessment");
  const drag = useRef<{ x: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, width };
    setDragging(true);
    document.body.style.userSelect = "none";
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current) onChange(drag.current.width + event.clientX - drag.current.x, false);
  };
  const stop = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    onChange(drag.current.width + event.clientX - drag.current.x, true);
    drag.current = null;
    setDragging(false);
    document.body.style.userSelect = "";
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = event.key === "ArrowLeft" ? width - CONTENTS_WIDTH_STEP : event.key === "ArrowRight" ? width + CONTENTS_WIDTH_STEP
      : event.key === "Home" ? CONTENTS_MIN_WIDTH : event.key === "End" ? CONTENTS_MAX_WIDTH : null;
    if (next === null) return;
    event.preventDefault();
    onChange(next, true);
  };

  return (
    <div role="separator" aria-orientation="vertical" tabIndex={0} aria-label={ta("workspace.resize")} title={ta("workspace.resizeHelp")}
      aria-valuemin={CONTENTS_MIN_WIDTH} aria-valuemax={CONTENTS_MAX_WIDTH} aria-valuenow={width}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop}
      onDoubleClick={() => onChange(CONTENTS_DEFAULT_WIDTH, true)} onKeyDown={onKeyDown}
      className="group absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none focus:outline-none">
      <span aria-hidden="true" className={cn("absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 transition-colors",
        dragging ? "bg-portal-600" : "bg-transparent group-hover:bg-portal-200 group-focus-visible:bg-portal-500")} />
    </div>
  );
}

function useDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return desktop;
}

function readStored(key: string) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

function writeStored(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* Storage may be unavailable; the choice then lasts for this visit. */ }
}
