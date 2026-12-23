// Shelf 2.6.1 · Adaptación local de Arco Iris, 22/12/2026. Ver LICENSE.
import type { ReactNode } from "react";
import { Th } from "../table";

export function ListHeader({ children }: { children: ReactNode }) {
  return (
    <thead className="border-b">
      <tr>
        <Th className="!border-b-0 border-r border-r-transparent text-left font-normal text-gray-600" data-column-name="name">
          Nombre
        </Th>
        {children}
      </tr>
    </thead>
  );
}
