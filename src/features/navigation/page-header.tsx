import type { Ref } from "react";
import { AppMenu, type MenuAction } from "./app-menu";

interface PageHeaderProps {
  /** Titre de la page (h1) : le libellé de `NAV_ITEMS` pour une page de l'application. */
  title: string;
  /** Pour focaliser le titre après une action qui change le contenu de la page. */
  headingRef?: Ref<HTMLHeadingElement>;
  /** À droite du titre, dans la même ligne (ex. le crayon de renommage). */
  titleAddon?: React.ReactNode;
  /** Actions de la page, au-dessus de la navigation dans le menu. */
  menuActions?: readonly MenuAction[];
  /** Voir `AppMenu` : `null` quand la page n'est aucune destination du menu. */
  current?: string | null;
  /**
   * Mode temporaire (réorganisation) : l'en-tête se réduit au titre, sans menu ni autre commande,
   * comme le plein écran. La sortie du mode est ailleurs (barre du bas).
   */
  bare?: boolean;
  /** Lignes sous le titre : retour, statut, résumé, action principale. */
  children?: React.ReactNode;
}

/**
 * L'en-tête de **toutes** les pages : le titre à gauche, le bouton de menu à droite, au même endroit
 * partout (WCAG 3.2.3). Pas collant : il prendrait trop de hauteur utile (ADR 0020).
 */
export function PageHeader({
  title,
  headingRef,
  titleAddon,
  menuActions,
  current,
  bare,
  children,
}: PageHeaderProps) {
  return (
    <header className="mx-auto w-full max-w-md px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
      <div className="flex w-full flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-h-12 min-w-0 flex-1 items-center gap-1">
            <h1
              ref={headingRef}
              tabIndex={headingRef ? -1 : undefined}
              className="min-w-0 font-heading text-2xl leading-none font-bold tracking-wide [overflow-wrap:anywhere] uppercase outline-none"
            >
              {title}
            </h1>
            {titleAddon}
          </div>
          {!bare && <AppMenu actions={menuActions} current={current} />}
        </div>
        {children}
      </div>
    </header>
  );
}
