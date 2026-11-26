import type { WidgetAction } from "../../domain/entities/GenericWidget";
import type { SemanticField, SemanticRecord } from "../../domain/widgets/recordSemantics";

export interface DocumentBodyProps {
  record: unknown;
  fields: SemanticField[];
  baseUrl?: string;
}

export interface DocumentEditorProps extends DocumentBodyProps {
  action: WidgetAction;
  onCancel: () => void;
  onSaved: (record: unknown, message: string) => void;
  onBusyChange: (busy: boolean) => void;
}

export interface SemanticRecordTableProps {
  items: SemanticRecord[];
  onOpen: (index: number) => void;
  editable?: boolean;
}
