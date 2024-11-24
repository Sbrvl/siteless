"use client";

import { Download, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { listExportHref, useListActions, type PlaceList } from "@/lib/api/lists";
import { showToast } from "@/lib/toast";
import { download, EXPORT_FORMATS } from "@/components/pipeline/export-menu";
import { ConfirmDialog, ListNameDialog } from "./list-dialogs";

type ListActionsMenuProps = {
  list: PlaceList;
  /** Where to go once the list is deleted. */
  afterDelete?: string;
  /** Off where the page already has its own Export button. */
  withExport?: boolean;
};

/** A list's menu: rename, export in each format, delete after a confirmation. */
export function ListActionsMenu({ list, afterDelete, withExport = true }: ListActionsMenuProps) {
  const { rename, remove } = useListActions();
  const router = useRouter();
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <Menu>
        <MenuTrigger asChild>
          <IconButton size="sm" icon={Ellipsis} label={`Actions for ${list.name}`} />
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem icon={Pencil} onSelect={() => setRenaming(true)}>
            Rename
          </MenuItem>
          {withExport && (
            <>
              <MenuSeparator />
              <MenuLabel>Export</MenuLabel>
              {(Object.keys(EXPORT_FORMATS) as (keyof typeof EXPORT_FORMATS)[]).map((format) => (
                <MenuItem
                  key={format}
                  icon={Download}
                  onSelect={() => download(listExportHref(list.id, format))}
                >
                  {EXPORT_FORMATS[format]}
                </MenuItem>
              ))}
            </>
          )}
          <MenuSeparator />
          <MenuItem icon={Trash2} onSelect={() => setDeleting(true)}>
            Delete list
          </MenuItem>
        </MenuContent>
      </Menu>
      <ListNameDialog
        open={renaming}
        onOpenChange={setRenaming}
        title="Rename list"
        submitLabel="Rename"
        initialName={list.name}
        onSubmit={async (name) => {
          await rename(list.id, name);
          showToast({ message: `Renamed to ${name}` });
        }}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${list.name}?`}
        confirmLabel="Delete list"
        onConfirm={async () => {
          await remove(list.id);
          showToast({ message: `Deleted ${list.name}` });
          if (afterDelete) router.push(afterDelete);
        }}
      >
        The list goes away; its {list.place_count === 1 ? "place stays" : `${list.place_count} places stay`}{" "}
        on the map and the board, with their stages and notes. This cannot be undone.
      </ConfirmDialog>
    </>
  );
}
