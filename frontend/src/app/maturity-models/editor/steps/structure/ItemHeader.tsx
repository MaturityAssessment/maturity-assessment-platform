import { useTranslations } from "next-intl";
import { Fragment, type ReactNode } from "react";
import ItemRowActions from "./ItemRowActions";

/** The top of the element being edited: where it sits, what it is, and its order and delete actions. */
export default function ItemHeader({
  kind,
  code,
  name,
  context,
  status,
  crumbs = [],
  canDelete,
  canMoveUp = true,
  canMoveDown = true,
  onMoveUp,
  onMoveDown,
  onDelete,
}: {
  kind: "dimension" | "module" | "practice";
  code: string;
  name?: string;
  context?: string;
  status?: ReactNode;
  /** The element's parents, from the dimension down, each opening that parent. */
  crumbs?: { label: string; onSelect: () => void }[];
  canDelete: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("editor");
  return (
    <div className="mb-1 flex items-start gap-4">
      <div className="min-w-0 flex-1">
        {crumbs.length > 0 && (
          <nav aria-label={t("elementLocation")} className="mb-2 text-[13px]">
            <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              {crumbs.map((crumb, index) => (
                <Fragment key={index}>
                  {index > 0 && <li aria-hidden="true" className="text-slate-400">›</li>}
                  <li className="min-w-0">
                    <button type="button" onClick={crumb.onSelect}
                      className="max-w-[16rem] truncate rounded text-slate-600 hover:text-portal-800 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400">
                      {crumb.label}
                    </button>
                  </li>
                </Fragment>
              ))}
            </ol>
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-portal-50 px-2.5 py-0.5 text-[11px] font-semibold text-portal-800">
            {t(`${kind}Kind`)}
          </span>
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600 [overflow-wrap:anywhere]">
            {code}
          </code>
          {status}
        </div>
        {name !== undefined && (
          <h2 className="mt-1.5 text-2xl font-bold leading-8 tracking-tight text-slate-900 [overflow-wrap:anywhere] sm:text-[26px]">
            {name || t(`${kind}Untitled`)}
          </h2>
        )}
        {context && (
          <p className="mt-1 text-sm leading-6 text-slate-600 [overflow-wrap:anywhere]">
            {context}
          </p>
        )}
      </div>
      <div className="pt-6">
        <ItemRowActions
          name={name || t(`${kind}Kind`)}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          canDelete={canDelete}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
          onDelete={onDelete}
        />
      </div>
    </div>
  );
}
