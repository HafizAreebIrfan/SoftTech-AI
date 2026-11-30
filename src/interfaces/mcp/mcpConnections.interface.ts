import type { OpenAiExportMode, OpenAiPackagePreview, OpenAiPluginInput } from "../../adapters/api/integrationApiAdapter";
import type { OpenAiTextFieldKey } from "../../types/mcpConnections.types";

export interface OpenAiPackagePanelProps {
  companyId: string;
  companyName: string;
  listingSuggestions?: Pick<OpenAiPluginInput, "shortDescription" | "longDescription">;
  preview?: OpenAiPackagePreview;
  previewStatus: "pending" | "error" | "success";
  onRetry: () => void;
  onDownload: (payload: OpenAiPluginInput, signal: AbortSignal) => Promise<string>;
}

export interface ExportFieldProps {
  field: OpenAiTextFieldKey;
  value: string;
  limit: number;
  required?: boolean;
  error?: string;
  placeholder?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}

export interface OpenAiDownloadReceipt {
  mode: OpenAiExportMode;
  filename: string;
}
