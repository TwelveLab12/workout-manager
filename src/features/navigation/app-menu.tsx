"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Check, Menu, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { focusWhenReady } from "@/lib/focus";
import { MENU_LINKS } from "./nav-items";

/** Une action de la page affichée (ex. « Enregistrer comme modèle »), au-dessus de la navigation. */
export interface MenuAction {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
}

interface AppMenuProps {
  /** Actions propres à la page, avant la navigation. */
  actions?: readonly MenuAction[];
  /**
   * Destination à marquer `aria-current="page"`. Par défaut le chemin courant ; `null` quand la
   * page affichée n'est aucune des destinations (séance passée ouverte sur `/`).
   */
  current?: string | null;
}

const ITEM =
  "bg-secondary hover:bg-border flex min-h-13 w-full items-center gap-3 rounded-xl px-4 text-left text-base font-semibold";

/**
 * Le menu de l'application : un seul bouton, **toujours au même endroit** de l'en-tête, qui ouvre
 * la navigation entre les pages (WCAG 3.2.3). Feuille Base UI : Échap ferme et rend le focus au
 * bouton. Le nom du bouton est constant ; l'état passe par `aria-expanded`.
 */
export function AppMenu({ actions = [], current }: AppMenuProps) {
  const [open, setOpen] = useState(false);
  /** Une action de page ouvre une autre feuille qui prend le focus : le menu ne le reprend pas. */
  const actionChosen = useRef(false);
  const pathname = usePathname();
  const currentHref = current === undefined ? pathname : current;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        data-focus="app-menu"
        aria-label="Menu de l'application"
        render={
          <button
            type="button"
            className="border-input bg-card hover:bg-secondary grid size-12 shrink-0 place-items-center rounded-[10px] border"
          />
        }
      >
        <Menu size={22} strokeWidth={2} aria-hidden="true" />
      </SheetTrigger>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        finalFocus={() => {
          const keep = actionChosen.current;
          actionChosen.current = false;
          return keep ? false : true;
        }}
        className="mx-auto max-h-[92dvh] max-w-md gap-3 overflow-y-auto rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))] data-[side=bottom]:inset-x-0 sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
            Menu
          </SheetTitle>
        </SheetHeader>
        {actions.length > 0 && (
          <div className="px-4">
            <ul aria-label="Actions de la page" className="flex flex-col gap-2">
              {actions.map(({ label, icon: Icon, onSelect }) => (
                <li key={label}>
                  <button
                    type="button"
                    className={ITEM}
                    onClick={() => {
                      actionChosen.current = true;
                      setOpen(false);
                      onSelect();
                    }}
                  >
                    {Icon && <Icon size={20} aria-hidden="true" />}
                    <span>{label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <nav aria-label="Navigation principale" className="px-4">
          <ul className="flex flex-col gap-2">
            {MENU_LINKS.map(({ href, label, icon: Icon }) => {
              const isCurrent = href === currentHref;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={isCurrent ? "page" : undefined}
                    onClick={() => {
                      // Le lien mène ailleurs (ou à une ancre) : le menu ne reprend pas le focus.
                      actionChosen.current = true;
                      setOpen(false);
                      // Ancre d'une section de la page déjà ouverte : le focus va à son titre.
                      const [path, hash] = href.split("#");
                      if (hash && path === pathname) {
                        focusWhenReady(() => document.getElementById(hash));
                      }
                    }}
                    className={cn(
                      ITEM,
                      isCurrent && "bg-accent text-accent-foreground border-primary border-2",
                    )}
                  >
                    <Icon size={20} aria-hidden="true" />
                    <span className="flex-1">{label}</span>
                    {/* Page courante : coche et bordure, jamais la couleur seule (RGAA 3.1). */}
                    {isCurrent && <Check size={20} aria-hidden="true" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <SheetFooter>
          <SheetClose render={<Button variant="outline" className="h-12 text-base" />}>
            Fermer
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
