export function moveItem<T>(items: T[], from: number, to: number): T[] | null {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) return null;
  const reordered = [...items];
  const [moved] = reordered.splice(from, 1);
  reordered.splice(to, 0, moved);
  return reordered;
}

export const fieldMovedMessage = (label: string, index: number) =>
  `${label.trim() || "이름 없는 항목"}: ${index + 1}번째 항목으로 이동했습니다.`;
