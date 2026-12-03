import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useReorderMode } from "./use-reorder-mode";

it("une séance terminée coupe le mode ; reprise, elle y revient", () => {
  const announce = vi.fn();
  const { result, rerender } = renderHook(
    (props: { ended: boolean }) => useReorderMode({ announce, ...props }),
    { initialProps: { ended: false } },
  );
  expect(result.current.active).toBe(false);
  act(() => result.current.enter());
  expect(result.current.active).toBe(true);
  rerender({ ended: true });
  expect(result.current.active).toBe(false);
  rerender({ ended: false });
  expect(result.current.active).toBe(true);
});
