// Shelf 2.6.1 · Adaptación local de Arco Iris, 22/12/2026. Ver LICENSE.
import type { ReactNode } from "react";
import { useLoaderData } from "react-router";
import { tw } from "~/utils/tw";
import { EmptyState, type CustomEmptyState } from "./empty-state";
import { ListHeader } from "./list-header";
import { ListItem } from "./list-item";
import { Table } from "../table";

export interface IndexResponse {
  header: {
    title: string;
    subTitle?: string;
  };
  /** Page number. Starts at 1 */
  page: number;

  /** Items to be loaded per page */
  perPage: number;

  /** Items to be rendered in the list */
  items: any[];

  categoriesIds?: string[];

  /** Total items - before filtering */
  totalItems: number;

  /** Total pages */
  totalPages: number;

  /** Search string */
  search: string | null;

  /** Used so all the default actions can be generate such as empty state, creating and so on */
  modelName: {
    singular: string;
    plural: string;
  };
}


/** Simple view of Shelf's list, with local records and no server-side bulk actions. */
export function List({ title, ItemComponent, headerChildren, navigate, customEmptyStateContent, headerExtraContent }: {
  title: string;
  ItemComponent: React.ComponentType<any>;
  headerChildren: ReactNode;
  navigate: (id: string) => void;
  customEmptyStateContent: CustomEmptyState["customContent"];
  headerExtraContent?: ReactNode;
}) {
  const { items, totalItems, modelName } = useLoaderData<IndexResponse>();
  const modeIsAdvanced = false;
  return (
    <div className={tw(
      "-mx-4 border border-gray-200 bg-white md:mx-0 md:rounded",
      "overflow-auto"
    )}>
      {!items.length ? (
        <EmptyState customContent={customEmptyStateContent} />
      ) : (
        <>
          {/* The title and the total number of items. This basically acts like a fake table row */}
          <div
            className={tw(
              modeIsAdvanced ? "p-3 pb-[5px]" : "flex-col p-4 pb-2 md:flex-row",
              "flex justify-between border-b md:items-center "
            )}
          >
            <div className="flex items-center gap-3">
              <div>
                <div className="text-left text-text-sm font-semibold capitalize text-gray-900">{title}</div>
                <div className="h-7">{totalItems} {totalItems === 1 ? modelName.singular : modelName.plural}</div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">{headerExtraContent}</div>
          </div>
          <Table className="list">
            <ListHeader>{headerChildren}</ListHeader>
            <tbody>
              {items.map(item => (
                <ListItem item={item} key={item.id} navigate={navigate}>
                  <ItemComponent item={item} />
                </ListItem>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </div>
  );
}
