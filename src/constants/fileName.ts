export const NAME_MAX_LENGTH = 50;
export const NAME_FORBIDDEN = new RegExp("[/\\\\:*?\"<>|]");

export const hasControlChar = (s: string): boolean =>
  s.split("").some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127);

export const validateName = (name: string): string | null => {
  const trimmed = name.trim();
  if (!trimmed) return null;
  if (trimmed.length > NAME_MAX_LENGTH) {
    return `파일 이름은 ${NAME_MAX_LENGTH}자 이하로 입력해 주십시오.`;
  }
  if (NAME_FORBIDDEN.test(trimmed) || hasControlChar(trimmed)) {
    return "파일 이름에 다음 문자를 사용할 수 없습니다: / \\ : * ? \" < > |";
  }
  return null;
};
