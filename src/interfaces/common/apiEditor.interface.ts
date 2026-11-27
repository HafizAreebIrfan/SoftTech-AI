import type { SavedApi } from "../../domain/company/companySnapshot";
import type { ApiFieldRow } from "../../utils/mcp/apiFieldRows";
import type { ApiBodyMode } from "../../types/apiBody.types";

export interface ApiEditorProps {
  api?: SavedApi;
  initialDescription?: string;
  onClose: () => void;
  onSave: (changes: Record<string, unknown>) => void;
  saving: boolean;
  error: string;
}

export interface ApiFieldsEditorProps {
  label: string;
  rows: ApiFieldRow[];
  onChange: (rows: ApiFieldRow[]) => void;
  dynamic?: boolean;
  onPendingChange?: (pending: boolean) => void;
  bodyMode?: ApiBodyMode;
  onBodyModeChange?: (mode: ApiBodyMode) => void;
}
