import type { OpenAiFormField } from "../../../types/mcpConnections.types";

export const OPENAI_FIELD_HELP = {
  name: "A stable technical identifier, such as cedar-search. Use lowercase letters, numbers and single hyphens. Leaving this blank uses your registered MCP identifier; it does not rename your server.",
  version: "The package release number in major.minor.patch format, such as 0.1.0. Increase it for a new release. It is not your API version or subscription plan.",
  displayName: "The product name people will see in the directory. Use the name you are authorized to list, not the publisher name unless the two really are the same.",
  developerName: "This becomes the package author. Copy the exact publisher name for the verified individual or business identity you will select in OpenAI. Your workspace name is only an editable suggestion.",
  shortDescription: "Describe the main task in one line of up to 30 characters, such as Search company records. This limit also applies to drafts.",
  longDescription: "Explain who the product is for, what its tools do, prerequisites and limitations. Never paste passwords, API keys, tokens or private API responses.",
  category: "Choose the supported directory category that best describes your product. The exporter does not infer one from your tools.",
  websiteURL: "The public HTTPS page that identifies this product or its publisher. Use a page you are authorized to list, without a query string, fragment or credentials.",
  supportURL: "A public HTTPS help or contact page for this product. Use a working web page, not an email address or placeholder.",
  privacyPolicyURL: "The public HTTPS privacy policy that covers this integration’s actual data collection, use, sharing and retention. Supply your approved page; the exporter does not create a policy.",
  termsOfServiceURL: "The public HTTPS terms governing use of your service. Supply your approved page, not OpenAI’s terms or your MCP endpoint.",
  logoPng: "Supply one static square PNG you own or are authorized to use, 48–1,024 pixels per side and up to 1 MiB. The same asset is used for the listing logo and composer icon. Only a draft may omit it.",
  demoRecordingUrl: "A reviewer-accessible HTTPS recording of the real workflow. A public video path or common video parameters (v, t, start) are supported. Do not use a private, credential-bearing or signed link.",
  releaseNotes: "Describe what this release adds or changes and any known limitations. OpenAI can import these notes with the ZIP; review them in the portal before submitting.",
  publishingRightsConfirmed: "Confirm permission to use the publisher identity, public links and logo in this release. This is your declaration, not verification by SoftTech or OpenAI. A draft does not require it.",
} as const satisfies Record<OpenAiFormField, string>;
