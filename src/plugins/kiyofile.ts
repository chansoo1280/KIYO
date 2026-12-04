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
  errorCode?: string;
  errorMessage?: string;
}

export interface CheckUriPermissionResult {
  hasPermission: boolean;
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