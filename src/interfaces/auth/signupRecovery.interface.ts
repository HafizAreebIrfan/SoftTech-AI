import type { ApiConnection } from "./signup.interface";

export interface SignupApiIssue {
  apiIndex: number;
  message: string;
}

export interface SignupApiIssueListProps {
  issues: SignupApiIssue[];
  apis: ApiConnection[];
  onSelect: (apiIndex: number) => void;
}

export interface SignupApiFailure {
  message: string;
  issues: SignupApiIssue[];
}

export interface SignupProvisioningFailure extends SignupApiFailure {
  apis: ApiConnection[];
  apiRelated: boolean;
}

export type SignupStepStatus = "pending" | "active" | "completed" | "failed";

export interface SignupProvisioningCallbacks {
  isMounted: () => boolean;
  updateStep: (index: number, status: SignupStepStatus, detail?: string) => void;
  onSuccess: (apis: ApiConnection[]) => void;
  onFailure: (failure: SignupProvisioningFailure) => void;
}

export interface SignupProvisioningStep {
  title: string;
  desc: string;
  status: SignupStepStatus;
  detail?: string;
}
