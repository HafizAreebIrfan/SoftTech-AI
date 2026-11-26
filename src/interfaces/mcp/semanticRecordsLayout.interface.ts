import type { WidgetLayoutProps } from "./normalizedwidget.interface";
import type { RecordKind, OperationReceipt } from "../../domain/widgets/recordSemantics";

export interface SemanticRecordsProps extends WidgetLayoutProps {
  kind: RecordKind;
  receipt?: OperationReceipt;
  onBack?: () => void;
  onRecordUpdated?: (original: unknown, returned: unknown) => void;
  onOpenDocument?: (record: unknown) => void;
}
