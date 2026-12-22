import type { SavedApi } from "../../domain/company/companySnapshot";
import type { BulkAuthChanges, BulkAuthTarget, BulkAuthTypeOption } from "../../types/bulkAuth.types";

export interface BulkAuthFormState {
  auth: BulkAuthTypeOption;
  authHeader: string;
  basicUsername: string;
  secret: string;
  clientId: string;
  tokenUrl: string;
  authorizationUrl: string;
  scopes: string;
  clearCredentials: boolean;
}

export interface BulkAuthModalProps {
  apis: SavedApi[];
  saving: boolean;
  error: string;
  onClose: () => void;
  onSave: (targets: BulkAuthTarget[], authChanges: BulkAuthChanges) => void | Promise<void>;
}
