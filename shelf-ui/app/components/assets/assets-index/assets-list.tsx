// Shelf 2.6.1 · Adaptación local de Arco Iris, 22/12/2026. Ver LICENSE.
import { TriangleAlertIcon } from "lucide-react";
import { useLoaderData, useNavigate, useRevalidator, useSearchParams } from "react-router";
import { categories, lowStock, removeAsset, type Asset } from "~/inventory";
import { List } from "~/components/list";
import { Filters } from "~/components/list/filters";
import { SortBy } from "~/components/list/filters/sort-by";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "~/components/forms/select";
import { Badge } from "~/components/shared/badge";
import { Button } from "~/components/shared/button";
import { Th, Td } from "~/components/table";
import { CategoryBadge } from "../category-badge";
import { tw } from "~/utils/tw";
import { resolveQuantityCellText } from "./quantity-cell-text";

export function AssetsList({ newPath }: { newPath: string }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const lowStockActive = searchParams.get("lowStockOnly") === "true";
  const category = searchParams.get("category");
  const { totalItems } = useLoaderData();
  function setFilter(name: string, value: string) {
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { replace: true });
  }
  return (
    <div className="flex flex-col gap-4 pb-5 pt-4">
      <Filters
        searchClassName="md:w-80"
        slots={{
          "right-of-search": (
            <div className="flex items-center gap-2">
              <SortBy sortingOptions={{ createdAt: "Fecha de alta", title: "Nombre", quantity: "Cantidad" }}
                defaultSortingBy="createdAt" className="flex-1" />
              <Button
                type="button"
                variant="secondary"
                aria-pressed={lowStockActive}
                aria-label="Stock bajo"
                title="Stock bajo"
                className={tw(
                  "shrink-0 self-stretch whitespace-nowrap font-normal",
                  lowStockActive
                    ? "border-primary-500 text-primary-600"
                    : "text-gray-600"
                )}
                onClick={() => setFilter("lowStockOnly", lowStockActive ? "" : "true")}
              >
                <span className="flex items-center gap-1.5">
                  {/* strokeWidth 1.5 brings lucide's 2px stroke close to the
                      hairline Radix icons of the view toggle beside it. */}
                  <TriangleAlertIcon
                    className="size-5"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <span className="hidden lg:inline">Stock bajo</span>
                </span>
              </Button>

            </div>
          )
        }}
      >
        <div className="flex items-center justify-end gap-2">
          <Select value={category || "all"} onValueChange={value => setFilter("category", value === "all" ? "" : value)}>
            <SelectTrigger aria-label="Filtrar por categoría" className="min-w-48 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las categorías</SelectItem>
              {categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </Filters>
      <List title="Artículos" ItemComponent={ListAssetContent}
        navigate={id => navigate("/assets/" + id)}
        headerChildren={<><Th>Categoría</Th><Th>Ubicación</Th><Th>Cantidad</Th><Th>Acciones</Th></>}
        customEmptyStateContent={{
          title: "Registra tu primer artículo",
          text: "Elige la categoría y registra cada equipo por separado o por cantidad.",
          newButtonRoute: newPath,
          newButtonContent: "Añadir artículo",
          buttonProps: { icon: "plus" },
        }}
      />
    </div>
  );
}

export function ListAssetContent({ item }: { item: Asset }) {
  const category = categories.find(c => c.id === item.categoryId) ?? null;
  const editPath = "/assets/" + item.id;
  const { revalidate } = useRevalidator();
  async function discard() {
    if (!confirm("¿Eliminar «" + item.title + "» del inventario de este equipo?")) return;
    try {
      await removeAsset(item.id);
      await revalidate();
    } catch { alert("No se pudo eliminar el artículo."); }
  }
  return (
    <>
      {/* Item */}
      <Td className="w-full whitespace-normal p-0 md:p-0">
        <div
          className={tw(
            "flex justify-between gap-3 py-4  md:justify-normal",
            "md:px-6"
          )}
        >
          <div className="flex items-center gap-3">
            <div className="relative flex size-14 shrink-0 items-center justify-center">
              <img src={item.mainImage || "./static/images/asset-placeholder.jpg"}
                alt="" className="size-full rounded-[4px] border object-cover" />
            </div>
            <div className="min-w-[130px]">
              <span className="word-break mb-1 block ">
                <Button
                  to={editPath} variant="link"
                  className="text-left font-medium text-gray-900 hover:text-gray-700"
                >
                  {item.title}
                </Button>
              </span>
              
              <div className="flex flex-wrap items-center gap-2">
                <Badge color={lowStock(item) ? "#FEF3F2" : "#ECFDF3"} textColor={lowStock(item) ? "#B42318" : "#027A48"}>
                  {lowStock(item) ? "Stock bajo" : item.type === "INDIVIDUAL" ? "Individual" : item.consumptionType === "ONE_WAY" ? "Consumible" : "Retornable"}
                </Badge>
                {item.code && <span className="text-xs text-gray-500">{item.code}</span>}
              </div>
            </div>
          </div>
        </div>
      </Td>

      {/* Category */}
      <Td>
        <CategoryBadge category={category} />
      </Td>

      <Td title={item.location}>{item.location || "—"}</Td>
      {/* Quantity */}
      <Td>
        {item.type === "QUANTITY_TRACKED" ? (
          <span>
            {resolveQuantityCellText({
              quantity: item.quantity,
              unitOfMeasure: item.unitOfMeasure,
              custody: [],
            })}
          </span>
        ) : (
          1
        )}
      </Td>


      <Td>
        <div className="flex gap-2" onClick={event => event.stopPropagation()}>
          <Button to={editPath} icon="pen" variant="secondary" aria-label={"Editar " + item.title} title="Editar" />
          <Button onClick={discard} icon="trash" variant="secondary" aria-label={"Eliminar " + item.title} title="Eliminar" />
        </div>
      </Td>
    </>
  );
}
