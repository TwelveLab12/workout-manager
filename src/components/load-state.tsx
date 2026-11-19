import { Button } from "@/components/ui/button";

interface LoadStateProps {
  status: "loading" | "error";
  /** Texte de l'erreur : ce qui n'a pas pu être lu. */
  error: string;
  /** Relance la lecture ; sans lui, l'erreur reste sans bouton. */
  onRetry?: () => void;
}

/** Chargement et échec de lecture d'une page, identiques partout, avec « Réessayer ». */
export function LoadState({ status, error, onRetry }: LoadStateProps) {
  if (status === "loading") {
    return (
      <p role="status" className="text-muted-foreground">
        Chargement…
      </p>
    );
  }
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="alert" className="font-semibold text-destructive">
        {error}
      </p>
      {onRetry && (
        <Button variant="outline" className="h-12 text-base" onClick={onRetry}>
          Réessayer
        </Button>
      )}
    </div>
  );
}
