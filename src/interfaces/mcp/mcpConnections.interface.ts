import type { OpenAiTextFieldKey } from "../../types/mcpConnections.types";

export interface ExportFieldProps {
  field: OpenAiTextFieldKey;
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  multiline?: boolean;
}
