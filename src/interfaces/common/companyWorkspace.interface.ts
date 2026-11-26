import type { ReactNode } from "react";

export interface FieldHelpProps {
  label: string;
  children: ReactNode;
}

export interface CompanyDataStateProps {
  loading: boolean;
  error?: unknown;
  onRetry: () => void;
}

export interface WorkspaceDialogProps {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}
