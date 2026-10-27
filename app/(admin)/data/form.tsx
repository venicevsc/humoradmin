import type { Field, Resource, Row } from "@/lib/resources";
import { removeRow, saveRow } from "./actions";

export type OptionMap = Record<string, { id: number; label: string }[]>;

function FieldInput({
  field,
  value,
  options,
}: {
  field: Field;
  value: unknown;
  options?: { id: number; label: string }[];
}) {
  const current = value ?? field.default;
  const help = field.help ? <span className="small muted">{field.help}</span> : null;

  if (field.type === "boolean") {
    return (
      <label className="check">
        <input type="checkbox" name={field.name} defaultChecked={Boolean(current)} />
        <span>
          {field.label} {help && <>— {help}</>}
        </span>
      </label>
    );
  }

  return (
    <label className="field">
      <span>
        {field.label}
        {field.required && " *"}
      </span>
      {field.type === "textarea" ? (
        <textarea
          name={field.name}
          required={field.required}
          maxLength={field.max}
          placeholder={field.placeholder}
          defaultValue={current === undefined || current === null ? "" : String(current)}
        />
      ) : field.type === "number" ? (
        <input
          type="number"
          name={field.name}
          required={field.required}
          min={field.min}
          max={field.maxValue}
          step={1}
          defaultValue={current === undefined || current === null ? "" : String(current)}
        />
      ) : field.type === "select" ? (
        <select name={field.name} required={field.required} defaultValue={current === null || current === undefined ? "" : String(current)}>
          {!field.required && <option value="">— none —</option>}
          {field.required && current === undefined && <option value="">Choose…</option>}
          {(options ?? []).map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          type="text"
          name={field.name}
          required={field.required}
          maxLength={field.max}
          placeholder={field.placeholder}
          autoCapitalize={field.lowercase ? "none" : undefined}
          spellCheck={field.lowercase ? false : undefined}
          defaultValue={current === undefined || current === null ? "" : String(current)}
        />
      )}
      {help}
    </label>
  );
}

export function ResourceForm({
  resource,
  row,
  options,
  submitLabel,
}: {
  resource: Resource;
  row?: Row;
  options: OptionMap;
  submitLabel: string;
}) {
  return (
    <form action={saveRow} className="card">
      <input type="hidden" name="resource" value={resource.slug} />
      {row && <input type="hidden" name="id" value={String(row.id)} />}
      {resource.fields
        .filter((f) => !f.readOnly)
        .map((field) => (
          <FieldInput key={field.name} field={field} value={row?.[field.name]} options={options[field.name]} />
        ))}
      <div className="toolbar">
        <button className="button primary" type="submit">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

// Two-step delete without a browser confirm() dialog.
export function DeleteResource({ resource, id }: { resource: Resource; id: number }) {
  return (
    <details className="card" style={{ borderColor: "color-mix(in srgb, var(--danger) 40%, transparent)" }}>
      <summary style={{ cursor: "pointer", color: "var(--danger)", fontWeight: 600 }}>
        Delete this {resource.singular}…
      </summary>
      <form action={removeRow} style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
        <input type="hidden" name="resource" value={resource.slug} />
        <input type="hidden" name="id" value={id} />
        <p className="small muted">{resource.deleteWarning ?? "This can't be undone."}</p>
        <button className="button danger" type="submit">
          Yes, permanently delete {resource.singular} #{id}
        </button>
      </form>
    </details>
  );
}
