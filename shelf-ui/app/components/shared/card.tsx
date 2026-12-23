// Shelf 2.6.1 · Adaptación local de Arco Iris, 22/12/2026. Ver LICENSE.
/**
 * Card
 *
 * Bordered white panel that groups one block of content, such as a settings
 * section, plus `CardTitle` for its heading.
 *
 * A card with an `id` is a linkable section: a URL whose hash names it (for
 * example `/settings/bookings#automation`) opens the page scrolled to it.
 * Inside a `SectionLinksProvider` (the settings layout), its `CardTitle` also
 * shows a copy-link button, and `useSectionHashSync` keeps the URL hash on
 * the section being read. Elsewhere the same cards render without the
 * button, because the page is not built to be linked into.
 *
 * @see {@link file://./copy-section-link-button.tsx}
 * @see {@link file://./../../hooks/use-section-hash-sync.ts}
 * @see {@link file://./../../utils/settings-card-anchors.ts}
 */
import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { SECTION_ANCHOR_ATTRIBUTE } from "~/utils/section-anchor";
import { tw } from "~/utils/tw";

/** The anchor id of the card being rendered, or null for a card without one. */
const CardAnchorContext = createContext<string | null>(null);

/** Whether anchored card titles on this page offer a copy-link button. */
const SectionLinksContext = createContext(false);

/**
 * Turns on copy-link buttons for every anchored card title below it. Wrap a
 * page whose sections are meant to be linked to, alongside
 * `useSectionHashSync`.
 *
 * @param props.children - The page content
 */
export function SectionLinksProvider({ children }: { children: ReactNode }) {
  return (
    <SectionLinksContext.Provider value={true}>
      {children}
    </SectionLinksContext.Provider>
  );
}

/**
 * Bordered white panel.
 *
 * @param props.id - Optional anchor id. It makes the card a linkable section:
 *   `scroll-mt-4` keeps a little space above it when a link scrolls to it, and
 *   arriving at it moves focus there (see `useSectionHashSync`), so it shows
 *   no focus outline of its own.
 *   Settings ids live in `~/utils/settings-card-anchors`.
 */
export const Card = ({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) => (
  <div
    id={id}
    {...(id ? { [SECTION_ANCHOR_ATTRIBUTE]: "" } : {})}
    className={tw(
      "card my-4 scroll-mt-4 overflow-hidden rounded border bg-white px-4 py-3 focus:outline-none",
      className
    )}
  >
    <CardAnchorContext.Provider value={id ?? null}>
      {children}
    </CardAnchorContext.Provider>
  </div>
);
