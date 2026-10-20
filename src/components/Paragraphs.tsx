/** Renders admin-edited plain text: blank lines separate paragraphs. */
export function Paragraphs({ text }: { text: string }) {
  return (
    <div className="prose-plain">
      {text
        .split(/\n\s*\n/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p.trim()}
          </p>
        ))}
    </div>
  );
}
