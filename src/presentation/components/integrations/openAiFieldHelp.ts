export const OPENAI_FIELD_HELP = {
  name: "A stable technical identifier, such as cedar-labs. Use lowercase letters, numbers and single hyphens. Leaving this blank uses your registered MCP identifier; it does not rename your server.",
  version: "The package release number in major.minor.patch format, such as 0.1.0. Increase it when preparing a new release. This is not your API version or subscription plan.",
  displayName: "The public product name people see in OpenAI. Use your approved brand name, for example Cedar Labs. Aim for 30 characters or fewer for final submission.",
  developerName: "The company or team publishing this plugin. Use the real approved publisher name; OpenAI separately verifies publisher identity in its portal.",
  shortDescription: "One short line explaining the main task, for example Search company records. Final directory subtitles are limited to 30 characters; longer draft text is reported in the ZIP.",
  longDescription: "Explain what the plugin does, who it is for, prerequisites and limitations. Use accurate public information, not instructions to the AI. Never paste passwords, API keys, tokens or private API responses.",
  websiteURL: "Your public HTTPS product or company website. Example: https://company.example. It should identify the service this plugin represents.",
  supportURL: "A public HTTPS help or contact page where users can get support. Enter a web page, not an email address or placeholder link.",
  privacyPolicyURL: "The public HTTPS privacy policy covering this integration: data collected, use, sharing and retention. Supply your company's approved policy; the exporter does not create legal documents.",
  termsOfServiceURL: "The public HTTPS terms governing use of your service. This is your company's terms page, not OpenAI's terms or your MCP endpoint.",
  logoPng: "An optional logo that your company owns or may use: square PNG, 48–1,024 pixels, up to 1 MiB. It is included as both the listing logo and composer icon. It is not stored as a server asset.",
} as const;
