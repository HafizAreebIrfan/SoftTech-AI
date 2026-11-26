import type { SetupStep } from "../../../../interfaces/common/marketing.interface";

export const marketingFaqs = [
  {
    question: "Do I need to rebuild my application?",
    answer: "Start with the REST APIs your application already has. You need reachable endpoints, the right credentials, and clear request fields. SoftTech AI helps turn those endpoints into tools an assistant can call.",
  },
  {
    question: "What can I import?",
    answer: "Import an OpenAPI 3.0 or 3.1 specification, a Swagger 2.0 specification, or a Postman 2.0 or 2.1 collection. You can also add APIs manually. Review imported inputs and authentication before testing them.",
  },
  {
    question: "Which AI assistants can I connect?",
    answer: "The workspace provides private MCP connection settings for Claude, Cursor, Claude Code, and Gemini. ChatGPT setup is separate: prepare an OpenAI draft package and follow the host's current requirements. Connection options depend on the client you use.",
  },
  {
    question: "Can I choose what the assistant can do?",
    answer: "Choose the endpoints you register, their inputs, their audience, and their UI settings. Your backend and upstream API permissions still apply. Editable records need a configured update tool with a suitable request contract.",
  },
  {
    question: "Will every assistant show the same interface?",
    answer: "Compatible hosts can show interactive cards, tables, and document views. Clients without widget support still receive text and structured data. The available interface depends on the returned data, configured tools, and host support.",
  },
  {
    question: "Does connecting my APIs publish an app?",
    answer: "Creating a private MCP connection and preparing an OpenAI draft package are separate from publishing. A draft is not a directory submission or an approval. You review the package and complete any platform-specific requirements separately.",
  },
] as const;

export const setupSteps: readonly SetupStep[] = [
  {
    kind: "import",
    title: "Import your APIs",
    description: "Bring an OpenAPI, Swagger, or Postman file, or add an endpoint yourself. Pick the requests you want to expose.",
    detail: "Your existing backend stays in place.",
  },
  {
    kind: "configure",
    title: "Configure the tools",
    description: "Set authentication, check input fields, and choose how the returned data should appear. Keep only the actions you need.",
    detail: "You choose the endpoints and audience.",
  },
  {
    kind: "test",
    title: "Test a real request",
    description: "Run the configured tool in the workspace. Inspect the response and preview the interface before sharing the connection.",
    detail: "A configuration is not a passed test.",
  },
  {
    kind: "connect",
    title: "Connect your assistant",
    description: "Use your MCP connection in a supported client. Prepare an OpenAI draft package separately when you need that integration.",
    detail: "Client requirements still apply.",
  },
] as const;

export const useCases = [
  { kind: "tickets", title: "Support and project teams", description: "Find a ticket, check its owner, and use a configured action to update it.", link: "Explore the ticket example" },
  { kind: "products", title: "Stores and marketplaces", description: "Turn catalog responses into products people can compare inside a conversation.", link: "Explore the product example" },
  { kind: "documents", title: "Internal tools and knowledge", description: "Open a returned document with headings, lists, and tables that remain readable.", link: "Explore the document example" },
] as const;

export const planDescriptions: Record<string, string> = {
  Starter: "Set up your first MCP gateway and test your APIs.",
  "Neural Pro": "Expand the set of tools available in your workspace.",
  Enterprise: "Discuss your environment and identity requirements.",
};

