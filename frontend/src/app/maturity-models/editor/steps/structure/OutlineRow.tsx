import { useTranslations } from "next-intl";
import { useRef } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import {
  ArrowDown, ArrowUp, ChevronRight,
  MoreHorizontal, Plus, Trash2, TriangleAlert, Eye, EyeOff, Link2, Ban,
} from "lucide-react";
import type { OutlineNode } from "../../model/outlineTree";

export function Highlight({ text, query }: { text: string; query: string }) {
  const t = useTranslations("editor");
  const term = query.trim();
  const index = term ? text.toLocaleLowerCase().indexOf(term.toLocaleLowerCase()) : -1;
  if (index < 0) return <>{text}</>;
  return <>{text.slice(0, index)}<mark className="rounded-sm bg-amber-100 text-inherit">{text.slice(index, index + term.length)}</mark>{text.slice(index + term.length)}</>;
}

export default function OutlineRow({
  node, position, selected, expanded, query, issues, dragging, reorderDisabled,
  canMoveUp, canMoveDown, canDelete, onToggle, onSelect, onAdd, onDelete, onMove, onToggleVisibility,
}: {
  node: OutlineNode;
  /** The node's place among its siblings, shown on practices. */
  position: number;
  selected: boolean;
  expanded: boolean;
  query: string;
  issues: string[];
  dragging: boolean;
  reorderDisabled: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canDelete: boolean;
  onToggle: () => void;
  onSelect: () => void;
  onAdd: () => void;
  onDelete: () => void;
  onMove: (direction: -1 | 1) => void;
  onToggleVisibility?: () => void;
}) {
  const t = useTranslations("editor");
  const { attributes, listeners, setNodeRef: setDraggableRef, setActivatorNodeRef } = useDraggable({
    id: node.id, disabled: reorderDisabled,
  });
  const { setNodeRef: setDroppableRef } = useDroppable({ id: node.id, disabled: reorderDisabled });
  const menuButton = useRef<HTMLButtonElement>(null);
  const kind = node.selection.type;
  const empty = node.childCount === 0;
  const warning = empty ? t(`${node.selection.type}EmptyWarning`) : issues.join("\n");

  return (
    <div
      ref={(element) => { setDraggableRef(element); setDroppableRef(element); }}
      data-outline-id={node.id}
      // Right-click opens the same actions as the ⋯ button.
      onContextMenu={(event) => {
        if (!menuButton.current) return;
        event.preventDefault();
        menuButton.current.click();
      }}
      className={`group flex min-w-0 items-center rounded-md pr-1 transition-colors ${dragging ? "opacity-40" : ""} ${selected ? "bg-portal-50 text-portal-950" : "text-slate-700 hover:bg-slate-100"}`}
    >
      {node.children.length ? (
        <button
          type="button" onClick={onToggle}
          aria-label={t(expanded ? "collapseNamed" : "expandNamed", { name: node.label })}
          aria-expanded={expanded} aria-controls={`outline-children-${node.id}`}
          disabled={Boolean(query.trim())}
          className="shrink-0 rounded p-1 text-slate-400 hover:text-portal-700 focus-visible:outline-portal-500"
        >
          <ChevronRight className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-90" : ""}`} aria-hidden="true" />
        </button>
      ) : <span className="w-[22px] shrink-0" />}
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        // The drag sensor suppresses the click after activation; ordinary clicks navigate.
        onClick={onSelect}
        aria-disabled={undefined}
        aria-roledescription={reorderDisabled ? undefined : t("draggableElement")}
        aria-current={selected ? "true" : undefined}
        aria-describedby="outline-interaction-hint"
        aria-label={t("outlineNode", { kind: t(`${node.selection.type}Kind`), name: node.label, code: node.code })}
        title={`${node.label}${node.code ? ` · ${node.code}` : ""}`}
        className={`flex min-w-0 flex-1 select-none items-center gap-1.5 rounded-md py-1.5 text-left focus-visible:outline-portal-500 ${reorderDisabled ? "" : "cursor-grab active:cursor-grabbing"}`}
      >
        {kind === "practice" && (
          <span aria-hidden="true" className={`grid size-[18px] shrink-0 place-items-center rounded-[5px] text-[11px] font-bold ${selected ? "bg-portal-700 text-white" : "bg-slate-100 text-slate-600"}`}>
            {position}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[13px] ${kind === "dimension" ? "font-bold text-slate-900" : kind === "module" ? "font-semibold" : selected ? "font-semibold" : ""}`}><Highlight text={node.label} query={query} /></span>
          {query.trim() && <span className="block truncate text-[11px] text-slate-500"><Highlight text={node.code} query={query} /></span>}
        </span>
      </button>
      {!!node.coRequisites?.length && <span tabIndex={0} title={t("coRequisitesSummary", { names: node.coRequisites.join(t("listSeparator")) })} aria-label={t("coRequisitesSummary", { names: node.coRequisites.join(t("listSeparator")) })} className="ml-1 shrink-0 rounded text-portal-600 focus-visible:outline-portal-500"><Link2 className="h-3.5 w-3.5" aria-hidden="true" /></span>}
      {!!node.mutuallyExclusive?.length && <span tabIndex={0} title={t("mutexSummary", { names: node.mutuallyExclusive.join(t("listSeparator")) })} aria-label={t("mutexSummary", { names: node.mutuallyExclusive.join(t("listSeparator")) })} className="ml-1 shrink-0 rounded text-amber-600 focus-visible:outline-portal-500"><Ban className="h-3.5 w-3.5" aria-hidden="true" /></span>}
      {node.visible === false && <span title={t("hidden")} aria-label={t("hidden")} className="ml-1 text-slate-400"><EyeOff className="h-3.5 w-3.5" aria-hidden="true" /></span>}
      {(empty || issues.length > 0) && (
        <span tabIndex={0} title={warning} aria-label={warning} className="ml-1 shrink-0 rounded p-0.5 focus-visible:outline-portal-500">
          <TriangleAlert className={`h-3.5 w-3.5 ${empty ? "text-amber-600" : "text-red-500"}`} aria-hidden="true" />
        </span>
      )}
      <Menu>
        <MenuButton
          ref={menuButton}
          aria-label={t("actionsFor", { name: node.label })} title={t("actionsFor", { name: node.label })}
          className={`ml-0.5 shrink-0 rounded-md p-1 text-slate-500 hover:bg-portal-100 hover:text-portal-800 focus-visible:outline-portal-500 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 ${selected ? "[@media(hover:hover)]:opacity-100" : ""}`}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </MenuButton>
        <MenuItems anchor="bottom end" className="z-50 w-52 rounded-lg border border-slate-200 bg-white p-1 shadow-lg [--anchor-gap:4px] focus:outline-none">
          <MenuItem><button type="button" onClick={onAdd} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-slate-700 data-[focus]:bg-slate-100"><Plus className="h-4 w-4" aria-hidden="true" /> {t(`${node.childLabel}Add`)}</button></MenuItem>
          <MenuItem disabled={!canMoveUp || reorderDisabled}><button type="button" disabled={!canMoveUp || reorderDisabled} onClick={() => onMove(-1)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-slate-700 data-[focus]:bg-slate-100 disabled:opacity-40"><ArrowUp className="h-4 w-4" aria-hidden="true" /> {t("moveUp")}</button></MenuItem>
          <MenuItem disabled={!canMoveDown || reorderDisabled}><button type="button" disabled={!canMoveDown || reorderDisabled} onClick={() => onMove(1)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-slate-700 data-[focus]:bg-slate-100 disabled:opacity-40"><ArrowDown className="h-4 w-4" aria-hidden="true" /> {t("moveDown")}</button></MenuItem>
          {onToggleVisibility && <MenuItem><button type="button" onClick={onToggleVisibility} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-slate-700 data-[focus]:bg-slate-100">{node.visible === false ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}{node.visible === false ? t("showAssessments") : t("hideAssessments")}</button></MenuItem>}
          <div className="my-1 border-t border-slate-100" />
          <MenuItem disabled={!canDelete}><button type="button" disabled={!canDelete} onClick={onDelete} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-red-600 data-[focus]:bg-red-50 disabled:opacity-40"><Trash2 className="h-4 w-4" aria-hidden="true" /> {t("delete")}</button></MenuItem>
        </MenuItems>
      </Menu>
    </div>
  );
}
