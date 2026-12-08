import type {
  IntegrationState,
  ProviderKind,
  WidgetCapability,
} from "../../../shared/contracts.js";

export interface ProviderConfig {
  kind: ProviderKind;
  label: string;
  url?: string;
  headers: Record<string, string>;
  requiredEnvironment: string[];
  credentialFields: NonNullable<IntegrationState["credentialFields"]>;
  configured: boolean;
  apiVersion?: "v1" | "v3";
  customMetrics?: boolean;
}

export interface ProviderDetails {
  label: string;
  description: string;
  features: string[];
  credentialMode: WidgetCapability["credentialMode"];
  recommended: boolean;
}

export type JsonObject = Record<string, unknown>;
