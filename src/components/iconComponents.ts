import { lazy } from "react";

// 결정: docs/decisions/0005-no-microsoft-icon.md
export const ICON_COMPONENTS: Record<string, ReturnType<typeof lazy>> = {
  google: lazy(() => import("@/assets/icons/google.svg?react")),
  naver: lazy(() => import("@/assets/icons/naver.svg?react")),
  kakao: lazy(() => import("@/assets/icons/kakaotalk.svg?react")),
  apple: lazy(() => import("@/assets/icons/apple.svg?react")),
  github: lazy(() => import("@/assets/icons/github.svg?react")),
  discord: lazy(() => import("@/assets/icons/discord.svg?react")),
  instagram: lazy(() => import("@/assets/icons/instagram.svg?react")),
  facebook: lazy(() => import("@/assets/icons/facebook.svg?react")),
  twitter: lazy(() => import("@/assets/icons/x.svg?react")),
  netflix: lazy(() => import("@/assets/icons/netflix.svg?react")),
  steam: lazy(() => import("@/assets/icons/steam.svg?react")),
  amazon: lazy(() => import("@/assets/icons/amazon.svg?react")),
  dropbox: lazy(() => import("@/assets/icons/dropbox.svg?react")),
};
