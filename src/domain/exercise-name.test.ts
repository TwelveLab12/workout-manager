import { describe, expect, it } from "vitest";
import { normalize } from "./exercise-name";

describe("normalize", () => {
  it("ignore la casse, les accents et les espaces de bord", () => {
    expect(normalize("  Soulevé de TERRE ")).toBe("souleve de terre");
  });
});
