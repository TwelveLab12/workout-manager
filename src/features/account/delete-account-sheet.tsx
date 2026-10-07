"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { authErrorMessage } from "./auth-error-message";

interface DeleteAccountSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => Promise<void>;
}

/** Confirmation de la suppression du compte : irréversible côté serveur, sans effet sur l'appareil. */
export function DeleteAccountSheet({ open, onOpenChange, onConfirm }: DeleteAccountSheetProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!busy) {
          setError("");
          onOpenChange(next);
        }
      }}
    >
      <SheetContent
        side="bottom"
        showCloseButton={false}
        // Après une annulation, le focus revient au bouton d'ouverture ; après une suppression réussie, ce
        // bouton n'existe plus et le focus va au titre de la section qui le remplace.
        finalFocus={() =>
          document.getElementById("delete-account-trigger") ??
          document.querySelector<HTMLElement>("[data-account-focus]")
        }
        className="mx-auto max-h-[92dvh] max-w-md gap-3 overflow-y-auto rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))] data-[side=bottom]:inset-x-0 sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
            Supprimer le compte ?
          </SheetTitle>
          <SheetDescription className="text-foreground text-base">
            Ton compte et toutes tes séances en ligne seront supprimés définitivement. Les séances
            enregistrées sur cet appareil ne sont pas touchées.
          </SheetDescription>
          <p role="alert" className="text-destructive text-sm font-semibold">
            {error}
          </p>
        </SheetHeader>
        <SheetFooter className="grid grid-cols-1 min-[420px]:grid-cols-2">
          <SheetClose
            render={
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                className="h-auto min-h-12 py-2 text-base whitespace-normal"
              />
            }
          >
            Annuler
          </SheetClose>
          <Button
            type="button"
            aria-busy={busy}
            aria-disabled={busy}
            onClick={() => void confirm()}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/95 h-auto min-h-12 py-2 text-base font-semibold whitespace-normal aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            Supprimer définitivement
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
