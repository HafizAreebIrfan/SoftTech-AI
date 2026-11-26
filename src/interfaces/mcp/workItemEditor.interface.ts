import type { WidgetAction } from "../../domain/entities/GenericWidget";
import type { SemanticField } from "../../domain/widgets/recordSemantics";

export interface WorkItemEditorProps {
  record: unknown;
  fields: SemanticField[];
  action: WidgetAction;
  recordLabel: string;
  onCancel: () => void;
  onSaved: (record: unknown, message: string, confirmed: boolean) => void;
  onBusyChange?: (busy: boolean) => void;
}
