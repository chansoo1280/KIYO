import { useEffect } from "react";

const MIN_KEYBOARD_HEIGHT_PX = 100;
const NON_TEXT_INPUT_TYPES = new Set(["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"]);

const isEditingText = (): boolean => {
  const element = document.activeElement;
  if (element instanceof HTMLInputElement) return !NON_TEXT_INPUT_TYPES.has(element.type);
  return element instanceof HTMLTextAreaElement || (element instanceof HTMLElement && element.isContentEditable);
};

export function useKeyboardOpen(): void {
  useEffect(() => {
    const root = document.documentElement;
    let width = window.innerWidth;
    let fullHeight = window.innerHeight;

    const update = () => {
      const editing = isEditingText();
      if (!editing || window.innerWidth !== width) fullHeight = window.innerHeight;
      width = window.innerWidth;
      fullHeight = Math.max(fullHeight, window.innerHeight);
      root.toggleAttribute("data-keyboard-open", editing && fullHeight - window.innerHeight >= MIN_KEYBOARD_HEIGHT_PX);
    };

    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      root.removeAttribute("data-keyboard-open");
    };
  }, []);
}
