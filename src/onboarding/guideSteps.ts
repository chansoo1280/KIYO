import type { EditGuideStep } from "@/onboarding/onboardingStore";

export type GuideStepId =
  | "create-vault"
  | "vault-name"
  | "vault-pin"
  | "add-account"
  | "template-list"
  | "account-fields"
  | "account-save"
  | "done";

export function resolveGuideStep(input: {
  pathname: string;
  present: (id: string) => boolean;
  accountCount: number;
  editStep: EditGuideStep;
}): GuideStepId | null {
  const { pathname, present, accountCount, editStep } = input;
  if (pathname === "/home") {
    return present("create-vault") ? "create-vault" : null;
  }
  if (pathname === "/create-vault") {
    if (present("vault-pin")) return "vault-pin";
    if (present("vault-name")) return "vault-name";
    return null;
  }
  if (pathname === "/accounts") {
    if (accountCount > 0) return "done";
    if (present("template-list")) return "template-list";
    if (present("add-account")) return "add-account";
    return null;
  }
  if (pathname === "/accounts/new") {
    if (editStep === "save" && present("account-save")) return "account-save";
    if (present("account-fields")) return "account-fields";
    return null;
  }
  if (/^\/accounts\/[^/]+$/.test(pathname) && pathname !== "/accounts/new") {
    return accountCount > 0 ? "done" : null;
  }
  return null;
}

export const GUIDE_STEP_TEXT: Record<GuideStepId, string> = {
  "create-vault":
    "먼저 정보를 담을 파일을 만들어요. '파일 만들기'를 눌러 보세요.",
  "vault-name":
    "파일 이름을 정하고 '다음'을 눌러요. 이름은 나중에 설정에서 바꿀 수 있어요.",
  "vault-pin":
    "PIN은 파일을 암호화하는 열쇠예요. 잊으면 되찾을 수 없으니 꼭 기억해 두세요. PIN 없이 만들 수도 있어요.",
  "add-account": "이제 첫 정보를 넣어 볼까요? '계정 추가'를 눌러요.",
  "template-list":
    "어떤 정보를 넣을지 골라요. 항목을 누르면 바로 입력 화면으로 넘어가요. 잘 모르겠으면 '직접 입력'을 골라요. 로그인, 카드, Wi-Fi 같은 양식을 골라도 돼요.",
  "account-fields":
    "여기에 제목과 내용을 적어요. 지금은 비워 둔 채 이 안내의 '다음'을 눌러도 돼요. 빈 계정도 저장되고, 나중에 채울 수 있어요.",
  "account-save": "위의 '저장'을 눌러 첫 계정을 저장해요.",
  done: "첫 계정이 저장됐어요. 계정 목록에서 언제든 다시 열고 고칠 수 있어요. 준비가 끝났어요! 이제 KIYO에 정보를 하나씩 모아 보세요.",
};
