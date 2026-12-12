import { useId, type ComponentProps } from "react";

type FieldProps = ComponentProps<"input"> & { label: string; hint?: string; error?: string };

export function Field({ label, hint, error, ...input }: FieldProps) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="field">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        className="input"
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        {...input}
      />
      {note && (
        <p id={`${id}-note`} className={error ? "hint bad" : "hint"} role={error ? "alert" : undefined}>
          {note}
        </p>
      )}
    </div>
  );
}

export function Notice({ tone, text }: { tone: "danger" | "success"; text?: string }) {
  if (!text) return null;
  return (
    <p className="notice" role={tone === "danger" ? "alert" : "status"}>
      <span className={`dot ${tone}`} />
      {text}
    </p>
  );
}

type SubmitProps = { pending: boolean; label: string; pendingLabel: string; disabled?: boolean };

export function Submit({ pending, label, pendingLabel, disabled }: SubmitProps) {
  return (
    <button className="btn primary" disabled={pending || disabled}>
      {pending ? pendingLabel : label}
    </button>
  );
}
