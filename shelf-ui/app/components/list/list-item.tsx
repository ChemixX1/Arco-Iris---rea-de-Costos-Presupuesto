// Shelf 2.6.1 · Adaptación local de Arco Iris, 22/12/2026. Ver LICENSE.
import type React from "react";
import type { ReactNode } from "react";
import { tw } from "~/utils/tw";

export interface ListItemData {
  id: string;
  [x: string]: any;
}

export interface ListItemProps {
  item: ListItemData;
  children: ReactNode;
  navigate?: (id: string, item: ListItemData) => void;
  className?: string;
}

/**
 * Chromium-based browsers have a hover-on-scroll bug (open since 2014).
 */
const CHROMIUM_HOVER_FIX = {
  transform: "translateZ(0)",
  willChange: "transform",
  backgroundAttachment: "initial",
} as const;

export const ListItem = function ListItem({
  item,
  children,
  navigate,
  className,
}: ListItemProps) {
  const handleClick = () => navigate?.(item.id, item);

  const sharedClassName = tw(
    "hover:bg-gray-50",
    navigate ? "cursor-pointer" : "",
    className
  );

  return (
    <tr
      onClick={handleClick}
      className={sharedClassName}
      style={CHROMIUM_HOVER_FIX}
    >
      {children}
    </tr>
  );
};
