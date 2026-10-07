"use client";

import * as React from "react";
import { cn } from "cn";

function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    // Ce composant est un simple habillage de <label> : l'association au champ (htmlFor ou
    // imbrication) est fournie par l'appelant, et `Label` est déclaré dans les settings jsx-a11y de
    // eslint.config.mjs pour que chaque usage soit contrôlé comme un <label> natif.
    // eslint-disable-next-line jsx-a11y/label-has-associated-control
    <label
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
