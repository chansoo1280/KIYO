import { ConfirmDialog } from "./ConfirmDialog";

interface MoveFileConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isLoading?: boolean;
  error?: string | null;
}

export function MoveFileConfirmDialog({ open, onClose, onConfirm, isLoading, error }: MoveFileConfirmDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      title="다른 파일로 이동"
      message="현재 파일이 잠기고 닫힙니다. 이 기기의 자동완성 계정과 생체인증 설정이 해제되어, 다시 열 때 생체인증을 새로 등록해야 합니다."
      onClose={onClose}
      onConfirm={onConfirm}
      confirmLabel="이동"
      cancelLabel="취소"
      variant="primary"
      isLoading={isLoading}
      error={error}
    />
  );
}

export default MoveFileConfirmDialog;
