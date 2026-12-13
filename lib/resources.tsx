import type { ReactNode } from "react";
import { formatDate } from "@/lib/admin";

export type Row = Record<string, unknown>;

export type FieldType = "text" | "textarea" | "number" | "boolean" | "select";

export type Field = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  /** Empty text is stored as null instead of "". */
  nullable?: boolean;
  max?: number;
  min?: number;
  maxValue?: number;
  help?: string;
  placeholder?: string;
  lowercase?: boolean;
  pattern?: RegExp;
  patternMessage?: string;
  default?: string | number | boolean;
  /** For selects: the value is the id of a row in this table. */
  options?: { table: string; label: string };
  /** Shown on the detail page, never written. */
  readOnly?: boolean;
};

export type Column = {
  key: string;
  label: string;
  get?: (row: Row) => ReactNode;
  className?: string;
};

export type Related = {
  title: string;
  table: string;
  fk: string;
  select: string;
  columns: Column[];
  order: string;
  href?: (row: Row) => string;
};

export type Filter = {
  param: string;
  column: string;
  label: string;
  options: { value: string; label: string }[];
};

export type Group = "Prompt chains" | "AI setup" | "Activity" | "Sign-in rules";

export type Resource = {
  /** Set when saving here does not change what the live caption app does. */
  notLive?: boolean;
  slug: string;
  table: string;
  title: string;
  singular: string;
  group: Group;
  blurb: string;
  /** Plain-language note about whether the live app reads this. */
  note?: string;
  can: { create: boolean; update: boolean; delete: boolean };
  select: string;
  order: { column: string; ascending: boolean };
  search?: string[];
  filters?: Filter[];
  columns: Column[];
  fields: Field[];
  related?: Related[];
  deleteWarning?: string;
};

// ----------------------------------------------------------------- helpers --

/** PostgREST returns an embedded to-one relation as an object (or a 1-item array). */
export function one(value: unknown): Row | null {
  if (Array.isArray(value)) return (value[0] as Row) ?? null;
  return value && typeof value === "object" ? (value as Row) : null;
}

export function text(value: unknown, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
}

export function shorten(value: unknown, length = 90): string {
  const s = text(value, "");
  if (!s) return "—";
  const flat = s.replace(/\s+/g, " ").trim();
  return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat;
}

const when = (key: string) => (row: Row) => formatDate((row[key] as string | null) ?? null);
const yesNo = (value: unknown) => (value ? "Yes" : "No");

function count(value: unknown): number {
  const first = Array.isArray(value) ? (value[0] as Row | undefined) : undefined;
  return Number(first?.count ?? 0);
}

const ALL = { create: true, update: true, delete: true };
const READ_ONLY = { create: false, update: false, delete: false };

// --------------------------------------------------------------- resources --

export const RESOURCES: Resource[] = [
  // ------------------------------------------------------- Prompt chains --
  {
    slug: "prompt-chains",
    table: "humor_flavors",
    title: "Prompt chains",
    singular: "prompt chain",
    group: "Prompt chains",
    blurb: "The multi-step prompts that write captions (humor flavors).",
    note: "Read-only here. These mirror the prompts the caption app actually uses.",
    can: READ_ONLY,
    select: "*, humor_flavor_steps(count), humor_flavor_mix(caption_count)",
    order: { column: "slug", ascending: true },
    search: ["slug", "description"],
    columns: [
      { key: "slug", label: "Prompt chain", get: (r) => <strong>{text(r.slug)}</strong> },
      { key: "description", label: "What it does", get: (r) => shorten(r.description, 80) },
      { key: "steps", label: "Steps", className: "num", get: (r) => count(r.humor_flavor_steps) },
      {
        key: "mix",
        label: "Captions each",
        className: "num",
        get: (r) => text(one(r.humor_flavor_mix)?.caption_count),
      },
      { key: "is_pinned", label: "Pinned", get: (r) => (r.is_pinned ? <span className="pill up">Pinned</span> : "—") },
      { key: "modified_datetime_utc", label: "Updated", className: "small muted", get: when("modified_datetime_utc") },
    ],
    fields: [{ name: "description", label: "Description", type: "textarea", readOnly: true }],
    related: [
      {
        title: "Steps",
        table: "humor_flavor_steps",
        fk: "humor_flavor_id",
        select: "id, order_by, description, llm_models(name), humor_flavor_step_types(slug)",
        order: "order_by",
        href: (r) => `/data/prompt-chain-steps/${r.id}`,
        columns: [
          { key: "order_by", label: "#", className: "num" },
          { key: "description", label: "Step", get: (r) => shorten(r.description, 60) },
          { key: "model", label: "Model", get: (r) => text(one(r.llm_models)?.name) },
          { key: "type", label: "Type", get: (r) => text(one(r.humor_flavor_step_types)?.slug) },
        ],
      },
      {
        title: "Mix",
        table: "humor_flavor_mix",
        fk: "humor_flavor_id",
        select: "id, caption_count",
        order: "id",
        href: (r) => `/data/prompt-chain-mix/${r.id}`,
        columns: [{ key: "caption_count", label: "Captions per request", className: "num" }],
      },
    ],
  },
  {
    slug: "prompt-chain-steps",
    table: "humor_flavor_steps",
    title: "Prompt chain steps",
    singular: "step",
    group: "Prompt chains",
    blurb: "Each step of a prompt chain: which model, what input and output, and the prompts.",
    note: "Read-only here.",
    can: READ_ONLY,
    select:
      "*, humor_flavors(slug), llm_models(name), humor_flavor_step_types(slug), llm_input_types(slug), llm_output_types(slug)",
    order: { column: "humor_flavor_id", ascending: true },
    search: ["description", "llm_system_prompt"],
    columns: [
      { key: "chain", label: "Prompt chain", get: (r) => <strong>{text(one(r.humor_flavors)?.slug)}</strong> },
      { key: "order_by", label: "Step", className: "num" },
      { key: "description", label: "What it does", get: (r) => shorten(r.description, 70) },
      { key: "model", label: "Model", get: (r) => text(one(r.llm_models)?.name) },
      { key: "type", label: "Type", get: (r) => text(one(r.humor_flavor_step_types)?.slug) },
      {
        key: "io",
        label: "Input → output",
        get: (r) => `${text(one(r.llm_input_types)?.slug)} → ${text(one(r.llm_output_types)?.slug)}`,
      },
      { key: "is_hidden", label: "Hidden", get: (r) => yesNo(r.is_hidden) },
    ],
    fields: [
      { name: "llm_temperature", label: "Temperature", type: "number", readOnly: true },
      { name: "llm_system_prompt", label: "System prompt", type: "textarea", readOnly: true },
      { name: "llm_user_prompt", label: "User prompt template", type: "textarea", readOnly: true },
    ],
  },
  {
    slug: "prompt-chain-mix",
    notLive: true,
    table: "humor_flavor_mix",
    title: "Prompt chain mix",
    singular: "mix entry",
    group: "Prompt chains",
    blurb: "How many captions each prompt chain writes per request.",
    note: "Saved, not live: the caption app still writes 3 captions per photo and 1 per chat reply. Changing a number here records the intended mix but does not change what users get.",
    can: { create: false, update: true, delete: false },
    select: "*, humor_flavors(slug, description)",
    order: { column: "humor_flavor_id", ascending: true },
    columns: [
      { key: "chain", label: "Prompt chain", get: (r) => <strong>{text(one(r.humor_flavors)?.slug)}</strong> },
      { key: "caption_count", label: "Captions per request", className: "num" },
      { key: "modified_datetime_utc", label: "Updated", className: "small muted", get: when("modified_datetime_utc") },
    ],
    fields: [
      {
        name: "caption_count",
        label: "Captions per request",
        type: "number",
        required: true,
        min: 0,
        maxValue: 10,
        default: 3,
        help: "Between 0 and 10.",
      },
    ],
  },

  // ------------------------------------------------------------ AI setup --
  {
    slug: "llm-providers",
    table: "llm_providers",
    title: "LLM providers",
    singular: "provider",
    group: "AI setup",
    blurb: "Companies whose models the app can call.",
    can: ALL,
    select: "*",
    order: { column: "name", ascending: true },
    search: ["name"],
    columns: [
      { key: "name", label: "Provider", get: (r) => <strong>{text(r.name)}</strong> },
      { key: "id", label: "ID", className: "num" },
      { key: "modified_datetime_utc", label: "Updated", className: "small muted", get: when("modified_datetime_utc") },
    ],
    fields: [{ name: "name", label: "Name", type: "text", required: true, max: 80, placeholder: "e.g. Google" }],
    related: [
      {
        title: "Models from this provider",
        table: "llm_models",
        fk: "llm_provider_id",
        select: "id, name, provider_model_id, is_active, fallback_order",
        order: "fallback_order",
        href: (r) => `/data/llm-models/${r.id}`,
        columns: [
          { key: "name", label: "Model" },
          { key: "provider_model_id", label: "Model ID", get: (r) => <code>{text(r.provider_model_id)}</code> },
          { key: "is_active", label: "Active", get: (r) => yesNo(r.is_active) },
        ],
      },
    ],
    deleteWarning: "A provider that still has models can't be deleted. Remove or reassign its models first.",
  },
  {
    slug: "llm-models",
    table: "llm_models",
    title: "LLM models",
    singular: "model",
    group: "AI setup",
    blurb: "Specific models the app can use, and the order to try them in.",
    note: "The caption and chat routes try the active Google models in fallback order, so changes here apply from the next request.",
    can: ALL,
    select: "*, llm_providers(name)",
    order: { column: "fallback_order", ascending: true },
    search: ["name", "provider_model_id"],
    columns: [
      { key: "name", label: "Model", get: (r) => <strong>{text(r.name)}</strong> },
      { key: "provider", label: "Provider", get: (r) => text(one(r.llm_providers)?.name) },
      { key: "provider_model_id", label: "Model ID", get: (r) => <code>{text(r.provider_model_id)}</code> },
      {
        key: "is_active",
        label: "Active",
        get: (r) => (r.is_active ? <span className="pill up">Active</span> : <span className="pill">Off</span>),
      },
      { key: "fallback_order", label: "Order", className: "num" },
      { key: "is_temperature_supported", label: "Temperature", get: (r) => yesNo(r.is_temperature_supported) },
    ],
    fields: [
      { name: "name", label: "Display name", type: "text", required: true, max: 80, placeholder: "e.g. Gemini 3.8 Flash" },
      { name: "llm_provider_id", label: "Provider", type: "select", required: true, options: { table: "llm_providers", label: "name" } },
      {
        name: "provider_model_id",
        label: "Model ID",
        type: "text",
        required: true,
        max: 120,
        placeholder: "e.g. gemini-3.8-flash",
        help: "The id sent to the provider's API.",
      },
      { name: "is_temperature_supported", label: "Supports a temperature setting", type: "boolean" },
      {
        name: "is_active",
        label: "Active",
        type: "boolean",
        default: true,
        help: "Inactive models are never used by the live app.",
      },
      {
        name: "fallback_order",
        label: "Fallback order",
        type: "number",
        required: true,
        min: 0,
        maxValue: 32000,
        default: 100,
        help: "Lower numbers are tried first.",
      },
    ],
  },
  {
    slug: "caption-examples",
    table: "caption_examples",
    title: "AI generation examples",
    singular: "example",
    group: "AI setup",
    blurb: "Example captions that show the AI what good looks like.",
    note: "Reference data for now: the live app uses the examples written into its prompts.",
    can: ALL,
    select: "*",
    order: { column: "priority", ascending: false },
    search: ["image_description", "caption", "explanation"],
    columns: [
      { key: "image_description", label: "Image", get: (r) => shorten(r.image_description, 50) },
      { key: "caption", label: "Caption", get: (r) => shorten(r.caption, 70) },
      { key: "priority", label: "Priority", className: "num" },
      { key: "modified_datetime_utc", label: "Updated", className: "small muted", get: when("modified_datetime_utc") },
    ],
    fields: [
      { name: "image_description", label: "Image description", type: "textarea", required: true, max: 500, placeholder: "e.g. A WET PAINT sign" },
      { name: "caption", label: "Caption", type: "textarea", required: true, max: 500 },
      { name: "explanation", label: "Why it works", type: "textarea", max: 1000 },
      { name: "priority", label: "Priority", type: "number", required: true, min: 0, maxValue: 1000, default: 0, help: "Higher numbers come first." },
    ],
  },
  {
    slug: "terms",
    table: "terms",
    title: "Terms",
    singular: "term",
    group: "AI setup",
    blurb: "A glossary of humor terms and techniques.",
    note: "Reference data for now: the live app doesn't read this glossary yet.",
    can: ALL,
    select: "*, term_types(name)",
    order: { column: "priority", ascending: false },
    search: ["term", "definition", "example"],
    columns: [
      { key: "term", label: "Term", get: (r) => <strong>{text(r.term)}</strong> },
      { key: "type", label: "Type", get: (r) => text(one(r.term_types)?.name) },
      { key: "definition", label: "Definition", get: (r) => shorten(r.definition, 80) },
      { key: "priority", label: "Priority", className: "num" },
      { key: "modified_datetime_utc", label: "Updated", className: "small muted", get: when("modified_datetime_utc") },
    ],
    fields: [
      { name: "term", label: "Term", type: "text", required: true, max: 120 },
      { name: "term_type_id", label: "Type", type: "select", options: { table: "term_types", label: "name" } },
      { name: "definition", label: "Definition", type: "textarea", required: true, max: 2000 },
      { name: "example", label: "Example", type: "textarea", max: 1000 },
      { name: "priority", label: "Priority", type: "number", required: true, min: 0, maxValue: 1000, default: 0, help: "Higher numbers come first." },
    ],
  },

  // ------------------------------------------------------------ Activity --
  {
    slug: "generation-requests",
    table: "caption_requests",
    title: "Generation requests",
    singular: "request",
    group: "Activity",
    blurb: "Every time someone asked the AI to caption a photo.",
    note: "Read-only. Built from the app's own generation history, so it's always current.",
    can: READ_ONLY,
    select: "*",
    order: { column: "created_datetime_utc", ascending: false },
    search: ["context", "profile_name", "llm_model"],
    columns: [
      {
        key: "photo",
        label: "Photo",
        get: (r) =>
          r.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={String(r.photo_url)} alt="" className="thumb" />
          ) : (
            "—"
          ),
      },
      { key: "profile_name", label: "Requested by" },
      { key: "llm_model", label: "Model", get: (r) => <code>{text(r.llm_model)}</code> },
      { key: "context", label: "Setup line", get: (r) => shorten(r.context, 60) },
      { key: "caption_count", label: "Captions", className: "num" },
      { key: "created_datetime_utc", label: "When", className: "small muted", get: when("created_datetime_utc") },
    ],
    fields: [{ name: "context", label: "Setup line the user typed", type: "textarea", readOnly: true }],
  },
  {
    slug: "llm-responses",
    table: "llm_model_responses",
    title: "LLM responses",
    singular: "response",
    group: "Activity",
    blurb: "What the AI answered, with the exact prompts it was given.",
    note: "Read-only. Built from the app's own generation history, so it's always current.",
    can: READ_ONLY,
    select: "*",
    order: { column: "created_datetime_utc", ascending: false },
    search: ["llm_model_response", "llm_model", "profile_name"],
    filters: [
      {
        param: "kind",
        column: "kind",
        label: "Type",
        options: [
          { value: "photo", label: "Photo captions" },
          { value: "chat", label: "Chat replies" },
        ],
      },
    ],
    columns: [
      { key: "created_datetime_utc", label: "When", className: "small muted", get: when("created_datetime_utc") },
      { key: "kind", label: "Type", get: (r) => <span className="pill">{r.kind === "chat" ? "Chat" : "Photo"}</span> },
      { key: "humor_flavor_slug", label: "Prompt chain", get: (r) => text(r.humor_flavor_slug) },
      { key: "llm_model", label: "Model", get: (r) => <code>{text(r.llm_model)}</code> },
      { key: "profile_name", label: "For" },
      { key: "llm_model_response", label: "Response", get: (r) => shorten(r.llm_model_response, 90) },
    ],
    fields: [
      { name: "llm_model_response", label: "Response", type: "textarea", readOnly: true },
      { name: "llm_system_prompt", label: "System prompt", type: "textarea", readOnly: true },
      { name: "llm_user_prompt", label: "User prompt", type: "textarea", readOnly: true },
    ],
  },

  // ------------------------------------------------------- Sign-in rules --
  {
    slug: "signup-domains",
    table: "allowed_signup_domains",
    title: "Allowed signup domains",
    singular: "domain",
    group: "Sign-in rules",
    blurb: "Email domains that may sign up to the caption app.",
    note: "Enforced at sign-in on the caption app. While both this list and the whitelist are empty, anyone can sign up. Once either has an entry, only matching emails can. Admins always can.",
    can: ALL,
    select: "*",
    order: { column: "apex_domain", ascending: true },
    search: ["apex_domain"],
    columns: [
      { key: "apex_domain", label: "Domain", get: (r) => <strong>{text(r.apex_domain)}</strong> },
      { key: "created_datetime_utc", label: "Added", className: "small muted", get: when("created_datetime_utc") },
      { key: "modified_datetime_utc", label: "Updated", className: "small muted", get: when("modified_datetime_utc") },
    ],
    fields: [
      {
        name: "apex_domain",
        label: "Domain",
        type: "text",
        required: true,
        max: 253,
        lowercase: true,
        pattern: /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/,
        patternMessage: "Use a bare domain such as columbia.edu (no @ and no https://).",
        placeholder: "columbia.edu",
        help: "Subdomains match too, so columbia.edu also allows cs.columbia.edu.",
      },
    ],
  },
  {
    slug: "whitelisted-emails",
    table: "whitelist_email_addresses",
    title: "Whitelisted email addresses",
    singular: "email address",
    group: "Sign-in rules",
    blurb: "Individual emails that may sign up even if their domain isn't allowed.",
    note: "Enforced at sign-in on the caption app, together with the allowed domains.",
    can: ALL,
    select: "*",
    order: { column: "email_address", ascending: true },
    search: ["email_address"],
    columns: [
      { key: "email_address", label: "Email", get: (r) => <strong>{text(r.email_address)}</strong> },
      { key: "created_datetime_utc", label: "Added", className: "small muted", get: when("created_datetime_utc") },
      { key: "modified_datetime_utc", label: "Updated", className: "small muted", get: when("modified_datetime_utc") },
    ],
    fields: [
      {
        name: "email_address",
        label: "Email address",
        type: "text",
        required: true,
        max: 254,
        lowercase: true,
        pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        patternMessage: "Enter a full email address.",
        placeholder: "name@example.com",
      },
    ],
  },
];

export const GROUPS: Group[] = ["Prompt chains", "AI setup", "Activity", "Sign-in rules"];

export function getResource(slug: string): Resource | undefined {
  return RESOURCES.find((r) => r.slug === slug);
}

export function capabilities(resource: Resource): string[] {
  return [
    "Read",
    ...(resource.can.create ? ["Create"] : []),
    ...(resource.can.update ? ["Update"] : []),
    ...(resource.can.delete ? ["Delete"] : []),
  ];
}
