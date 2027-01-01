/** Shared by account and template cards. Feedback uses the actual card, not a clone. */
export const FIELD_DROP_DURATION_MS = 130;
const POSITION_EPSILON_PX = 1;

interface FieldDropContext {
  element: Element;
  feedbackElement: Element;
  placeholder: Element | null | undefined;
  translate: { x: number; y: number };
}

export async function animateFieldDrop({
  element, feedbackElement, placeholder, translate,
}: FieldDropContext): Promise<void> {
  const win = feedbackElement.ownerDocument.defaultView;
  if (!win || !feedbackElement.isConnected ||
      win.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
      typeof feedbackElement.animate !== "function") return;

  // Move feedback has no library placeholder. Its parent is our reserved,
  // already reordered slot, whereas element itself is the fixed feedback card.
  const slot = placeholder ?? element.parentElement;
  if (!slot?.isConnected) return;
  const current = feedbackElement.getBoundingClientRect();
  const target = slot.getBoundingClientRect();
  const dx = target.left - current.left;
  const dy = target.top - current.top;
  if (Math.abs(dx) <= POSITION_EPSILON_PX && Math.abs(dy) <= POSITION_EPSILON_PX) return;

  // Use the rendered translate and keep the existing top/left positioning,
  // so a genuine offset eases into the slot and never changes document layout.
  const [computedX, computedY] = (win.getComputedStyle(feedbackElement).translate || "").split(" ").map(parseFloat);
  const x = Number.isFinite(computedX) ? computedX : translate.x;
  const y = Number.isFinite(computedY) ? computedY : translate.y;
  let animation: Animation | undefined;
  try {
    animation = feedbackElement.animate(
      { translate: [x + "px " + y + "px", x + dx + "px " + (y + dy) + "px"] },
      { duration: FIELD_DROP_DURATION_MS, easing: "ease-out", fill: "forwards" },
    );
    await animation.finished;
  } catch {
    // Interrupted animations must still let the dnd-kit cleanup release the slot.
  } finally {
    animation?.cancel();
  }
}
