import { isLowStock } from "./quantity-control";

export const categories = [
  { id: "epp", name: "EPP", color: "#12B76A" },
  { id: "andamios", name: "Andamios", color: "#2E90FA" },
  { id: "otros", name: "Otros objetos", color: "#9E77ED" },
];

export type Asset = {
  id: string;
  createdAt: number;
  title: string;
  type: "INDIVIDUAL" | "QUANTITY_TRACKED";
  categoryId: string;
  code: string;
  mainImage?: string;
  quantity: number;
  unitOfMeasure: string;
  minQuantity: number | null;
  consumptionType?: "ONE_WAY" | "TWO_WAY";
  location: string;
  description: string;
};

const db = new Promise<IDBDatabase>((resolve, reject) => {
  const open = indexedDB.open("arco-iris.shelf", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("assets", { keyPath: "id" });
  open.onerror = () => reject(open.error);
  open.onsuccess = () => resolve(open.result);
});

async function transaction<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const local = await db;
  return new Promise((resolve, reject) => {
    const tx = local.transaction("assets", mode);
    const req = operation(tx.objectStore("assets"));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}

export const getAsset = (id: string) => transaction<Asset | undefined>("readonly", store => store.get(id));
export const removeAsset = (id: string) => transaction("readwrite", store => store.delete(id));
export const lowStock = (item: Asset) => isLowStock({ available: item.quantity, minQuantity: item.minQuantity });

export function readPhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!["image/jpeg", "image/webp", "image/png"].includes(file.type) || file.size > 4 * 1024 * 1024) {
      reject(new Error("Imagen no válida"));
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const image = new Image();
      image.src = String(reader.result);
      try { await image.decode(); resolve(image.src); } catch (error) { reject(error); }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function saveAsset(data: FormData, categoryId: string, mainImage?: string, previous?: Asset) {
  const text = (key: string) => String(data.get(key) ?? "").trim();
  const tracked = text("type") === "QUANTITY_TRACKED";
  const record: Asset = {
    id: previous?.id ?? crypto.randomUUID(),
    createdAt: previous?.createdAt ?? Date.now(),
    title: text("title"), categoryId, code: text("code"), mainImage,
    type: tracked ? "QUANTITY_TRACKED" : "INDIVIDUAL",
    quantity: tracked ? Number(text("quantity")) : 1,
    minQuantity: tracked && text("minQuantity") ? Number(text("minQuantity")) : null,
    unitOfMeasure: tracked ? text("unitOfMeasure") : "",
    consumptionType: tracked ? (text("consumptionType") === "ONE_WAY" ? "ONE_WAY" : "TWO_WAY") : undefined,
    location: text("location"), description: text("description"),
  };
  if (!record.title || !Number.isSafeInteger(record.quantity) || record.quantity < 0) throw new Error("Datos no válidos");
  await transaction("readwrite", store => store.put(record));
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export async function inventoryLoader({ request }: { request: Request }) {
  const params = new URL(request.url).searchParams;
  const all = await transaction<Asset[]>("readonly", store => store.getAll());
  const search = params.get("s") || "";
  const category = params.get("category");
  const low = params.get("lowStockOnly") === "true";
  const items = all.filter(item => {
    if (category && item.categoryId !== category) return false;
    if (low && !lowStock(item)) return false;
    const group = categories.find(c => c.id === item.categoryId);
    const haystack = [item.title, item.location, item.description, item.code, group?.name].join(" ");
    return normalize(haystack).includes(normalize(search.trim()));
  });
  const asc = params.get("orderDirection") === "asc" ? 1 : -1;
  const order = params.get("orderBy");
  items.sort((a, b) => asc * (order === "title" ? a.title.localeCompare(b.title, "es", { numeric: true })
    : order === "quantity" ? a.quantity - b.quantity : a.createdAt - b.createdAt));
  return {
    items, totalItems: items.length, search, hasActiveFilters: Boolean(category || low),
    modelName: { singular: "artículo", plural: "artículos" },
    header: { title: "Inventario", subHeading: "Equipos de protección personal, andamios y otros objetos del almacén." },
    searchFieldLabel: "Buscar por nombre, código o ubicación",
    searchFieldTooltip: { title: "Buscar en el almacén", text: "También puedes buscar por categoría y descripción." },
  };
}
