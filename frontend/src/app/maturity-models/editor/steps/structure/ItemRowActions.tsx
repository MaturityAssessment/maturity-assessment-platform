import { useTranslations } from "next-intl";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { ArrowDownIcon, ArrowUpIcon, EllipsisHorizontalIcon, TrashIcon } from "@heroicons/react/24/outline";

export default function ItemRowActions({ name, canMoveUp, canMoveDown, canDelete, onMoveUp, onMoveDown, onDelete }: {
  name: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canDelete: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("editor");
  return (
    <Menu as="div" className="relative col-start-3 row-start-1 justify-self-end @lg:col-start-auto">
      <MenuButton aria-label={t("actionsFor", { name })} className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-portal-400">
        <EllipsisHorizontalIcon className="h-5 w-5" />
      </MenuButton>
      <MenuItems anchor="bottom end" portal className="z-[60] w-44 rounded-xl border border-gray-200 bg-white p-1 shadow-lg outline-none [--anchor-gap:4px]">
        {[
          { id: "up", label: t("moveUp"), Icon: ArrowUpIcon, disabled: !canMoveUp, action: onMoveUp },
          { id: "down", label: t("moveDown"), Icon: ArrowDownIcon, disabled: !canMoveDown, action: onMoveDown },
          { id: "delete", label: t("delete"), Icon: TrashIcon, disabled: !canDelete, action: onDelete },
        ].map(({ id, label, Icon, disabled, action }) => (
          <MenuItem key={id} disabled={disabled}>
            <button type="button" disabled={disabled} onClick={action} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm data-[focus]:bg-gray-50 data-[disabled]:opacity-30 ${id === "delete" ? "text-red-600" : "text-gray-700"}`}>
              <Icon className="h-4 w-4" />{label}
            </button>
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
}
