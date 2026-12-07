import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin,
  useSensor, useSensors,
  type CollisionDetection, type DragMoveEvent,
} from "@dnd-kit/core";
import { Box, ClipboardList, Layers, Plus, Search, X } from "lucide-react";
import type { MaturityModelEditorDocument } from "@/api/types";
import type { EditorIssue, Selection, StructureEditorCommands } from "../../model/editorTypes";
import {
  buildOutlineTree, filterOutline, flattenOutline, matchesOutline,
  outlineId, outlineReorderTarget, type OutlineNode,
} from "../../model/outlineTree";
import OutlineRow from "./OutlineRow";

type DropPosition = { id: string; after: boolean };
const ICONS = { dimension: Box, module: Layers, practice: ClipboardList };

export default function ModelOutline({ document, selection, issues, onSelect, commands, headerActions }: {
  document: MaturityModelEditorDocument;
  selection: Selection | null;
  issues: EditorIssue[];
  onSelect: (selection: Selection) => void;
  commands: StructureEditorCommands;
  /** Panel controls shown beside the title, such as pin and hide. */
  headerActions?: ReactNode;
}) {
  const t = useTranslations("editor");
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [drop, setDrop] = useState<DropPosition | null>(null);
  const [announcement, setAnnouncement] = useState<{ key: "moved" | "movedUp" | "movedDown" | "deleted"; name: string; kind: Selection["type"] } | null>(null);
  const scrollRef = useRef<HTMLElement>(null);
  const pointerY = useRef<number | null>(null);
  const dropRef = useRef<DropPosition | null>(null);
  const previousSelection = useRef<string | null>(null);
  const tree = useMemo(() => buildOutlineTree(document, (kind) => t(`${kind}Untitled`)), [document, t]);
  const nodes = useMemo(() => flattenOutline(tree), [tree]);
  const filtered = useMemo(() => filterOutline(tree, query), [tree, query]);
  const searching = Boolean(query.trim());
  const selectedId = selection ? outlineId(selection) : null;
  const activeNode = nodes.find((node) => node.id === activeId);
  const branches = nodes.filter((node) => node.children.length > 0);
  const matches = searching ? nodes.filter((node) => matchesOutline(node, query)).length : 0;
  const issueMessages = useMemo(() => {
    const result = new Map<string, string[]>();
    for (const issue of issues) {
      if (!issue.selection) continue;
      const id = outlineId(issue.selection);
      result.set(id, [...(result.get(id) ?? []), issue.message]);
    }
    return result;
  }, [issues]);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );

  // Reveal selections made elsewhere in the editor, including newly added children.
  useEffect(() => {
    if (previousSelection.current === selectedId) return;
    previousSelection.current = selectedId;
    const parents: string[] = [];
    let node = nodes.find((candidate) => candidate.id === selectedId);
    while (node?.parentId) {
      parents.push(node.parentId);
      node = nodes.find((candidate) => candidate.id === node!.parentId);
    }
    setCollapsed((previous) => {
      if (!parents.some((id) => previous.has(id))) return previous;
      const next = new Set(previous);
      parents.forEach((id) => next.delete(id));
      return next;
    });
  }, [nodes, selectedId]);

  // Scroll the outline itself; selecting an element must not move the whole page.
  useEffect(() => {
    if (!selectedId) return;
    const frame = requestAnimationFrame(() => {
      const container = scrollRef.current;
      const row = container?.querySelector<HTMLElement>(`[data-outline-id="${CSS.escape(selectedId)}"]`);
      if (!container || !row) return;
      const bounds = container.getBoundingClientRect();
      const item = row.getBoundingClientRect();
      if (item.top < bounds.top) container.scrollTop += item.top - bounds.top;
      else if (item.bottom > bounds.bottom) container.scrollTop += item.bottom - bounds.bottom;
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedId]);

  const collisionDetection: CollisionDetection = (args) => {
    pointerY.current = args.pointerCoordinates?.y ?? null;
    const source = nodes.find((node) => node.id === args.active.id);
    return pointerWithin({
      ...args,
      droppableContainers: args.droppableContainers.filter((container) => {
        const target = nodes.find((node) => node.id === container.id);
        return source && target && source.parentId === target.parentId && source.selection.type === target.selection.type;
      }),
    });
  };

  const updateDrop = ({ active, over }: DragMoveEvent) => {
    const next = over ? {
      id: String(over.id),
      after: (pointerY.current ?? active.rect.current.translated?.top ?? 0) > over.rect.top + over.rect.height / 2,
    } : null;
    dropRef.current = next;
    setDrop((previous) => previous?.id === next?.id && previous?.after === next?.after ? previous : next);
  };

  const clearDrag = () => {
    setActiveId(null);
    setDrop(null);
    dropRef.current = null;
    pointerY.current = null;
  };

  const reorder = (source: OutlineNode, target: OutlineNode) => {
    const key = source.selection.key;
    if (source.selection.type === "dimension") commands.reorderDimension(key, target.selection.key);
    else if (source.selection.type === "module" && source.parentKey) commands.reorderModule(source.parentKey, key, target.selection.key);
    else if (source.selection.type === "practice" && source.parentKey) commands.reorderPractice(source.parentKey, key, target.selection.key);
    setAnnouncement({ key: "moved", name: source.authoredLabel, kind: source.selection.type });
  };

  const addChild = (node: OutlineNode) => {
    setQuery("");
    setCollapsed((previous) => { const next = new Set(previous); next.delete(node.id); return next; });
    if (node.selection.type === "dimension") commands.addModule(node.selection.key);
    else if (node.selection.type === "module") commands.addPractice(node.selection.key);
    else {
      commands.addQuestion(node.selection.key);
      onSelect(node.selection);
    }
  };

  const deleteNode = (node: OutlineNode) => {
    if (node.childCount && !window.confirm(t(`${node.selection.type}DeleteNamed`, { name: node.authoredLabel, kind: node.selection.type }))) return;
    if (node.selection.type === "dimension") commands.deleteDimension(node.selection.key);
    else if (node.selection.type === "module" && node.parentKey) commands.deleteModule(node.parentKey, node.selection.key);
    else if (node.selection.type === "practice" && node.parentKey) commands.deletePractice(node.parentKey, node.selection.key);
    setAnnouncement({ key: "deleted", name: node.authoredLabel, kind: node.selection.type });
  };

  const move = (node: OutlineNode, direction: -1 | 1) => {
    if (node.selection.type === "dimension") commands.moveDimension(node.selection.key, direction);
    else if (node.selection.type === "module" && node.parentKey) commands.moveModule(node.parentKey, node.selection.key, direction);
    else if (node.selection.type === "practice" && node.parentKey) commands.movePractice(node.parentKey, node.selection.key, direction);
    setAnnouncement({ key: direction === -1 ? "movedUp" : "movedDown", name: node.authoredLabel, kind: node.selection.type });
  };

  const validDrop = activeId && drop && outlineReorderTarget(nodes, activeId, drop.id, drop.after) ? drop : null;
  const insertionLine = <div aria-hidden="true" className="relative my-0.5 h-0.5 rounded-full bg-portal-600 before:absolute before:-left-1 before:-top-[3px] before:size-2 before:rounded-full before:border-2 before:border-portal-600 before:bg-white" />;

  const renderNodes = (items: OutlineNode[], parentDragging = false) => (
    <ul className="space-y-px">
      {items.map((node, index) => {
        const expanded = searching || !collapsed.has(node.id);
        const dragging = parentDragging || node.id === activeId;
        return (
          <li key={node.id}>
            {validDrop?.id === node.id && !validDrop.after && insertionLine}
            <OutlineRow
              node={node} position={index + 1} selected={node.id === selectedId} expanded={expanded}
              query={query} issues={issueMessages.get(node.id) ?? []}
              dragging={dragging} reorderDisabled={searching}
              canMoveUp={index > 0} canMoveDown={index < items.length - 1}
              canDelete={items.length > 1}
              onToggle={() => setCollapsed((previous) => {
                const next = new Set(previous);
                if (next.has(node.id)) next.delete(node.id); else next.add(node.id);
                return next;
              })}
              onToggleVisibility={node.selection.type === "module" && node.parentKey
                ? () => commands.toggleModuleVisibility(node.parentKey!, node.selection.key)
                : undefined}
              onSelect={() => onSelect(node.selection)}
              onAdd={() => addChild(node)} onDelete={() => deleteNode(node)} onMove={(direction) => move(node, direction)}
            />
            {(node.children.length > 0 || (!searching && node.selection.type !== "practice")) && (
              <div id={`outline-children-${node.id}`} hidden={!expanded} className="ml-3 border-l border-slate-100 pl-1.5">
                {expanded && node.children.length > 0 && renderNodes(node.children, dragging)}
                {expanded && !searching && node.selection.type !== "practice" && (
                  <button type="button" onClick={() => addChild(node)}
                    className="flex w-full items-center gap-2 rounded-md py-1.5 pl-2 text-left text-[13px] font-semibold text-portal-700 hover:bg-portal-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400">
                    <Plus className="size-3.5" aria-hidden="true" />{t(`${node.childLabel}Add`)}
                    <span className="sr-only">{t("inParent", { name: node.label })}</span>
                  </button>
                )}
              </div>
            )}
            {validDrop?.id === node.id && validDrop.after && insertionLine}
          </li>
        );
      })}
    </ul>
  );

  const ActiveIcon = activeNode ? ICONS[activeNode.selection.type] : Box;
  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
      <div className="shrink-0 px-2 pt-2.5">
        <div className="flex items-center gap-0.5 pl-1.5">
          <h2 className="min-w-0 flex-1 text-[13px] font-semibold text-slate-600">{t("contentsTitle")}</h2>
          <button type="button" onClick={() => { setQuery(""); commands.addDimension(); }} title={t("dimensionAdd")} aria-label={t("dimensionAdd")} className="grid size-8 place-items-center rounded-md text-portal-700 hover:bg-portal-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400"><Plus className="size-4" aria-hidden="true" /></button>
          {headerActions}
        </div>
        <div className="relative mt-1.5">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-slate-400" aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t("outlineSearch")} placeholder={t("outlineSearchPlaceholder")} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-8 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-portal-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-portal-400 [&::-webkit-search-cancel-button]:appearance-none" />
          {query && <button type="button" onClick={() => setQuery("")} aria-label={t("outlineClear")} className="absolute right-1 top-1 rounded p-1.5 text-slate-400 hover:text-slate-700"><X className="size-3.5" aria-hidden="true" /></button>}
        </div>
        <div className="flex items-center gap-1 py-1.5 text-[11px] text-slate-500">
          <button type="button" disabled={searching || !branches.length || branches.every((node) => !collapsed.has(node.id))} onClick={() => setCollapsed(new Set())} className="rounded px-1.5 py-1 hover:bg-portal-50 hover:text-portal-800 disabled:opacity-40">{t("expandAll")}</button>
          <span aria-hidden="true">·</span>
          <button type="button" disabled={searching || !branches.length || branches.every((node) => collapsed.has(node.id))} onClick={() => setCollapsed(new Set(branches.map((node) => node.id)))} className="rounded px-1.5 py-1 hover:bg-portal-50 hover:text-portal-800 disabled:opacity-40">{t("collapseAll")}</button>
        </div>
      </div>
      <p id="outline-interaction-hint" className="sr-only">{t("outlineHint")}</p>
      {searching && <p role="status" className="mb-1 shrink-0 px-3 text-[11px] text-slate-500">{t("outlineMatches", { count: matches })}</p>}
      <DndContext
        sensors={sensors} collisionDetection={collisionDetection}
        autoScroll={{ threshold: { x: 0, y: 0.15 }, canScroll: (element) => element === scrollRef.current }}
        accessibility={{
          screenReaderInstructions: { draggable: t("outlineDragInstruction") },
          announcements: {
            onDragStart: ({ active }) => t("draggingNamed", { name: nodes.find((node) => node.id === active.id)?.label ?? t("element") }),
            onDragOver: () => undefined,
            onDragEnd: ({ over }) => over ? t("dragFinished") : t("reorderCancelled"),
            onDragCancel: () => t("reorderCancelled"),
          },
        }}
        onDragStart={({ active }) => { setActiveId(String(active.id)); setAnnouncement(null); }}
        onDragMove={updateDrop} onDragOver={updateDrop}
        onDragCancel={clearDrag}
        onDragEnd={({ active, over }) => {
          const position = dropRef.current;
          const source = nodes.find((node) => node.id === active.id);
          if (source && over && position && position.id === over.id) {
            const target = outlineReorderTarget(nodes, String(active.id), position.id, position.after);
            if (target) reorder(source, target);
          }
          clearDrag();
        }}
      >
        <nav ref={scrollRef} aria-label={t("outlineTitle")} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-slate-200 hover:scrollbar-thumb-slate-300 [scrollbar-gutter:stable] [&::-webkit-scrollbar-button]:hidden">
          {filtered.length ? renderNodes(filtered) : <p className="px-3 py-8 text-center text-xs leading-5 text-slate-500">{searching ? t("outlineNoMatches") : t("addDimensionHelp")}</p>}
          {!searching && (
            <button type="button" onClick={() => commands.addDimension()}
              className="mt-1 flex w-full items-center gap-2 rounded-md py-1.5 pl-2 text-left text-[13px] font-semibold text-portal-700 hover:bg-portal-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400">
              <Plus className="size-3.5" aria-hidden="true" />{t("dimensionAdd")}
            </button>
          )}
        </nav>
        <DragOverlay dropAnimation={null}>
          {activeNode && <div className="flex -rotate-1 items-center gap-2 rounded-lg border border-portal-300 bg-white px-3 py-2 text-sm text-portal-950 shadow-lg"><ActiveIcon className="h-4 w-4 shrink-0 text-portal-700" aria-hidden="true" /><span className="min-w-0"><span className="block truncate font-medium">{activeNode.label}</span>{activeNode.childCount > 0 && <span className="block text-[11px] text-gray-500">{t(`${activeNode.childLabel}WithCount`, { count: activeNode.childCount })}</span>}</span></div>}
        </DragOverlay>
      </DndContext>
      <p className="shrink-0 border-t border-slate-100 px-3.5 py-2 text-xs text-slate-500">{t("contentsFooterHint")}</p>
      <span role="status" className="sr-only">{announcement && t(announcement.key, { name: announcement.name || t(`${announcement.kind}Untitled`) })}</span>
    </div>
  );
}
