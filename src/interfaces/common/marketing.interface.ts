import type { ReactNode } from "react";
import type { ExampleKind, SetupStepKind, WalkthroughKind } from "../../types/marketing.types";

export interface SetupStep {
  kind: SetupStepKind;
  title: string;
  description: string;
  detail: string;
}

export interface ProductExampleProps {
  kind: ExampleKind;
  onKindChange: (kind: ExampleKind) => void;
  branded?: boolean;
}

export interface WalkthroughPreviewProps {
  kind: WalkthroughKind;
  title: string;
  compact?: boolean;
}

export interface PublicAnchorProps {
  hash: string;
  children: ReactNode;
  className?: string;
  onNavigate?: () => void;
}

export interface PublicScrollDriver {
  scrollTo: (target: HTMLElement | number) => void;
}
