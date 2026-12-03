// Render a small safe Markdown subset as React nodes. Only server-supplied sources become links.
import { Fragment } from "react";
import type { Source } from "@/lib/assistant/admission";
function inline(line: string, count: number) {
  return line.split(/(\*\*[^*]+\*\*|`[^`]+`|\[\d+\])/g).map((s, i) => {
    if (s.startsWith("**") && s.endsWith("**"))
      return <strong key={i}>{s.slice(2, -2)}</strong>;
    if (s.startsWith("`") && s.endsWith("`"))
      return <code key={i}>{s.slice(1, -1)}</code>;
    if (/^\[\d+\]$/.test(s)) {
      const n = Number(s.slice(1, -1));
      return n >= 1 && n <= count ? <sup key={i}>{s}</sup> : null;
    }
    return s;
  });
}
export function Answer({ text, sources }: { text: string; sources: Source[] }) {
  const lines = text.split("\n"),
    nodes = [];
  let i = 0;
  while (i < lines.length) {
    const start = i,
      line = lines[i++];
    if (!line.trim()) continue;
    if (line.startsWith("```")) {
      const block = [];
      while (i < lines.length && !lines[i].startsWith("```"))
        block.push(lines[i++]);
      i++;
      nodes.push(
        <pre className="overflow-auto rounded bg-sunken p-3" key={start}>
          <code>{block.join("\n")}</code>
        </pre>,
      );
      continue;
    }
    if (
      line.includes("|") &&
      i < lines.length &&
      /^\s*\|?\s*:?-{3}/.test(lines[i])
    ) {
      const cells = (v: string) =>
        v
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|");
      i++;
      const rows = [];
      while (i < lines.length && lines[i].includes("|"))
        rows.push(cells(lines[i++]));
      nodes.push(
        <div key={start} className="overflow-auto">
          <table>
            <thead>
              <tr>
                {cells(line).map((v, k) => (
                  <th className="p-2 text-left" key={k}>
                    {inline(v, sources.length)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, n) => (
                <tr key={n}>
                  {row.map((v, k) => (
                    <td className="border-t border-line p-2" key={k}>
                      {inline(v, sources.length)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    const list = /^\s*(?:[-*]|\d+\.)\s+/;
    if (list.test(line)) {
      const items = [line];
      while (i < lines.length && list.test(lines[i])) items.push(lines[i++]);
      const Tag = /^\s*\d/.test(line) ? "ol" : "ul";
      nodes.push(
        <Tag
          className={Tag === "ol" ? "ml-5 list-decimal" : "ml-5 list-disc"}
          key={start}
        >
          {items.map((v, k) => (
            <li key={k}>{inline(v.replace(list, ""), sources.length)}</li>
          ))}
        </Tag>,
      );
      continue;
    }
    const part = inline(line.replace(/^#{1,6} /, ""), sources.length);
    nodes.push(
      /^#{1,6} /.test(line) ? (
        <h3 key={start} className="font-semibold">
          {part}
        </h3>
      ) : (
        <p key={start}>{part}</p>
      ),
    );
  }
  return (
    <div className="space-y-2 break-words">
      {nodes}
      {sources.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-brand">
            Retrieved toolkit sources ({sources.length})
          </summary>
          {sources.map((s, k) => (
            <Fragment key={k}>
              {/^\/(tool-downloads\/[a-z0-9-]+\.(pdf|xlsx|txt)|registry-checker\/)$/.test(
                s.url,
              ) && (
                <a
                  className="block py-1 underline"
                  href={
                    s.url +
                    (s.label.match(/^Page (\d+)/)?.[1]
                      ? "#page=" + s.label.split(" ")[1]
                      : "")
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  [{k + 1}] {s.title} · {s.label}
                </a>
              )}
            </Fragment>
          ))}
        </details>
      )}
    </div>
  );
}
