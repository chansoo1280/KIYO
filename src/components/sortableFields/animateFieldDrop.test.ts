import { afterEach, describe, expect, it, vi } from "vitest";
import { animateFieldDrop, FIELD_DROP_DURATION_MS } from "./animateFieldDrop";

function fixture(dx: number, dy: number, reduced = false) {
  const slot = document.createElement("div");
  const card = document.createElement("div");
  slot.append(card);
  document.body.append(slot);
  vi.spyOn(card, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 60, 300, 100));
  vi.spyOn(slot, "getBoundingClientRect").mockReturnValue(new DOMRect(20 + dx, 60 + dy, 300, 100));
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
  const cancel = vi.fn();
  const animate = vi.fn().mockReturnValue({ finished: Promise.resolve(), cancel });
  Object.defineProperty(card, "animate", { value: animate, configurable: true });
  card.style.translate = "0px 100px";
  return { context: { element: card, feedbackElement: card, placeholder: null, translate: { x: 0, y: 100 } }, animate, cancel };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("field drop settle", () => {
  it.each([[0, 0], [0.5, -0.9]])("skips stationary feedback (%s, %s)", async (dx, dy) => {
    const { context, animate } = fixture(dx, dy);
    await animateFieldDrop(context);
    expect(animate).not.toHaveBeenCalled();
  });

  it("animates the actual displacement into its slot for 130ms", async () => {
    const { context, animate, cancel } = fixture(3, 28);
    await animateFieldDrop(context);
    expect(animate).toHaveBeenCalledWith({ translate: ["0px 100px", "3px 128px"] }, {
      duration: FIELD_DROP_DURATION_MS, easing: "ease-out", fill: "forwards",
    });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("skips even real displacement with reduced motion", async () => {
    const { context, animate } = fixture(0, 28, true);
    await animateFieldDrop(context);
    expect(animate).not.toHaveBeenCalled();
  });

  it("safely releases interrupted animation", async () => {
    const { context, animate, cancel } = fixture(0, 30);
    animate.mockImplementationOnce(() => ({ finished: Promise.reject(new DOMException("Animation canceled", "AbortError")), cancel }));
    await expect(animateFieldDrop(context)).resolves.toBeUndefined();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("skips if the owner card was disconnected", async () => {
    const { context, animate } = fixture(0, 30);
    context.element.remove();
    await animateFieldDrop(context);
    expect(animate).not.toHaveBeenCalled();
  });
});
