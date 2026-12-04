import { registerPlugin } from "@capacitor/core";

export interface SaveFileResult {
  success: boolean;
  uri: string;
  cancelled: boolean;
}

export interface OpenFileResult {
  success: boolean;
  uri: string;
  data: string;
  cancelled: boolean;
}

export interface WriteToUriResult {
  success: boolean;
  errorCode?: string;
  errorMessage?: string;
}

export interface ReadFromUriResult {
  success: boolean;
  data: string;
}

export interface PickBackupFolderResult {
  success: boolean;
  uri?: string;
  cancelled?: boolean;
  /** PERSIST_FAILED: 폴더를 골랐지만 영구 권한을 받지 못함 */
  errorCode?: string;
  errorMessage?: string;
}

export interface CheckUriPermissionResult {
  /** 영구 권한 기록에 이 URI의 쓰기 권한이 있는지 */
  hasPermission: boolean;
  /** 폴더가 실제로 있고 쓸 수 있는지. 확인하지 못했으면 null/undefined (클라우드 폴더 네트워크 문제 등) */
  folderAccessible?: boolean | null;
}

export interface KiyoFilePlugin {
  saveFile(options: {
    fileName: string;
    mimeType: string;
    data: string;
  }): Promise<SaveFileResult>;

  openFile(options: {
    mimeType: string;
  }): Promise<OpenFileResult>;

  writeToUri(options: {
    uri: string;
    data: string;
    fileName?: string;
    /** true면 쓰기 전에 이전 세대를 민다: prev1 → prev2, 현재 → prev1 */
    rotate?: boolean;
  }): Promise<WriteToUriResult>;

  readFromUri(options: {
    uri: string;
  }): Promise<ReadFromUriResult>;

  pickBackupFolder(): Promise<PickBackupFolderResult>;

  checkUriPermission(options: { uri: string }): Promise<CheckUriPermissionResult>;

  releaseUriPermission(options: { uri: string }): Promise<void>;
}

const KiyoFile = registerPlugin<KiyoFilePlugin>("KiyoFile", {
  web: () => import("./kiyofile.web").then((m) => new m.KiyoFileWeb()),
});

export { KiyoFile };