import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  createMemoryRouter, Link, Outlet, RouterProvider, useLoaderData, useLocation, useSearchParams,
} from "react-router";
import Header from "./components/layout/header";
import { Button } from "./components/shared/button";
import { AssetsList } from "./components/assets/assets-index/assets-list";
import { AssetForm } from "./components/assets/form";
import { categories, getAsset, inventoryLoader } from "./inventory";

function Assets() {
  const [params] = useSearchParams();
  const category = params.get("category");
  const newPath = category ? "/assets/new?category=" + encodeURIComponent(category) : "/assets/new";
  return (
    <div className="relative">
      <Header>
        <Button to={newPath} icon="plus">Nuevo artículo</Button>
      </Header>
      <AssetsList newPath={newPath} />
    </div>
  );
}

function Editor() {
  const { asset, header } = useLoaderData();
  const [title, setTitle] = useState(asset?.title);
  const [params] = useSearchParams();
  const category = categories.find(c => c.id === params.get("category"))?.id ?? "epp";
  return (
    <div className="relative">
      <Header title={title?.trim() || header.title} />
      <AssetForm asset={asset} initialCategory={category} setHeading={setTitle} />
    </div>
  );
}

function EditorPage() {
  const { key } = useLocation();
  return <Editor key={key} />;
}

const router = createMemoryRouter([{
  path: "/assets",
  element: <Outlet />,
  handle: { breadcrumb: () => <Link to="/assets"><img src="./static/images/logo-full-color(x2).png" className="h-5 w-auto" alt="Shelf" /></Link> },
  errorElement: <p className="py-8" role="alert">No se pudo abrir el inventario local. <Button variant="link" to="/assets">Volver a Almacén</Button></p>,
  children: [
    { index: true, loader: inventoryLoader, element: <Assets />, handle: { breadcrumb: () => "Almacén" } },
    { path: "new", loader: () => ({ header: { title: "Nuevo artículo" } }),
      element: <EditorPage />, handle: { breadcrumb: () => "Nuevo artículo" } },
    { path: ":id", loader: async ({ params }) => {
        const asset = await getAsset(params.id!);
        if (!asset) throw new Error("Artículo no encontrado");
        return { header: { title: "Editar artículo" }, asset };
      },
      element: <EditorPage />, handle: { breadcrumb: () => "Editar artículo" } },
  ],
}], { initialEntries: ["/assets"] });
router.subscribe(state => {
  if (state.navigation.state === "idle" && state.historyAction !== "POP") window.scrollTo(0, 0);
});
createRoot(document.querySelector("#inventory")!).render(<RouterProvider router={router} />);
