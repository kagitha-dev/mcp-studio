import type { ReactNode } from "react";

/** Pretty-printed, colour-coded JSON on ink. Built from React nodes (no innerHTML). */
export function JsonView({ value, label, tall }: { value: unknown; label?: string; tall?: boolean }) {
  return (
    <pre className={`code${tall ? " tall" : ""}`} aria-label={label} tabIndex={0}>
      {render(value, 0)}
    </pre>
  );
}

function render(value: unknown, depth: number): ReactNode {
  const pad = "  ".repeat(depth + 1);
  const end = "  ".repeat(depth);
  if (value === null) return <span className="b">null</span>;
  if (typeof value === "string") return <span className="s">{JSON.stringify(value)}</span>;
  if (typeof value === "number") return <span className="n">{String(value)}</span>;
  if (typeof value === "boolean") return <span className="b">{String(value)}</span>;
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="p">[]</span>;
    const simple = value.every((v) => v === null || typeof v !== "object");
    if (simple && JSON.stringify(value).length < 60) {
      return (
        <>
          [
          {value.map((v, i) => (
            <span key={i}>
              {i > 0 ? ", " : ""}
              {render(v, depth + 1)}
            </span>
          ))}
          ]
        </>
      );
    }
    return (
      <>
        {"[\n"}
        {value.map((v, i) => (
          <span key={i}>
            {pad}
            {render(v, depth + 1)}
            {i < value.length - 1 ? ",\n" : "\n"}
          </span>
        ))}
        {end}]
      </>
    );
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return <span className="p">{"{}"}</span>;
    return (
      <>
        {"{\n"}
        {entries.map(([k, v], i) => (
          <span key={k}>
            {pad}
            <span className="k">{JSON.stringify(k)}</span>: {render(v, depth + 1)}
            {i < entries.length - 1 ? ",\n" : "\n"}
          </span>
        ))}
        {end}
        {"}"}
      </>
    );
  }
  return <span>{String(value)}</span>;
}
