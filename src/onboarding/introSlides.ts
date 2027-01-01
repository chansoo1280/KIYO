import { FolderLock, LayoutList, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface IntroSlide {
  title: string;
  summary: string;
  body: string[];
  Icon: LucideIcon;
}

export const INTRO_SLIDES: IntroSlide[] = [
  {
    title: "KIYO를 소개합니다",
    summary: "내 기기에서, 투명하게 관리하십시오.",
    body: [
      "KIYO는 클라우드나 외부 서버에 의존하지 않습니다.",
      "PIN을 설정하면 모든 정보가 암호화되어 기기에 저장되며, 인터넷 연결 없이 사용할 수 있습니다.",
      "또한 완전한 오픈소스로 공개되어 누구나 소스 코드를 확인하고 검증할 수 있습니다.",
    ],
    Icon: ShieldCheck,
  },
  {
    title: "파일 관리",
    summary: "나만의 파일에 정보를 보관하십시오.",
    body: [
      "계정 정보와 각종 보안 정보를 하나의 파일에 모아 관리합니다.",
      "파일은 기기 안에 보관되고, 내보내기나 자동 백업으로 원하는 곳에 저장해 두었다가 필요할 때 언제든 불러올 수 있습니다.",
    ],
    Icon: FolderLock,
  },
  {
    title: "다양한 정보 관리",
    summary: "메모장에 보관하던 정보를 더 편리하게",
    body: [
      "로그인 정보, API 키, 카드 정보, 계좌 정보, Wi-Fi 비밀번호까지.",
      "다양한 정보를 KIYO에서 안전하고 편리하게 관리하십시오.",
    ],
    Icon: LayoutList,
  },
];
