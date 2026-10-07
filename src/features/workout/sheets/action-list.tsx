import Link from "next/link";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { SheetClose, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

export interface SheetAction {
  label: string;
  /** Pictogramme décoratif, masqué aux lecteurs d'écran. */
  icon?: string;
  onSelect?: () => void;
  /** Navigation plutôt qu'action. */
  href?: string;
  destructive?: boolean;
}

const ITEM =
  "bg-secondary hover:bg-border flex min-h-13 w-full items-center gap-3 rounded-xl px-4 text-left text-base font-semibold";

/** Menu d'actions d'une feuille : exercice, série, « plus d'actions ». */
export function ActionList({ title, actions }: { title: string; actions: SheetAction[] }) {
  return (
    <>
      <SheetHeader>
        <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
          {title}
        </SheetTitle>
      </SheetHeader>
      <ul className="flex flex-col gap-2 px-4">
        {actions.map((action) => {
          const content = (
            <>
              {action.icon && <span aria-hidden="true">{action.icon}</span>}
              <span>{action.label}</span>
            </>
          );
          const className = cn(ITEM, action.destructive && "text-destructive");
          return (
            <li key={action.label}>
              {action.href ? (
                <Link href={action.href} className={className}>
                  {content}
                </Link>
              ) : (
                <button type="button" onClick={action.onSelect} className={className}>
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <SheetFooter>
        <SheetClose render={<Button variant="outline" className="h-12 text-base" />}>
          Fermer
        </SheetClose>
      </SheetFooter>
    </>
  );
}
