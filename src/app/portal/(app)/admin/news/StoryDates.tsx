const formatter = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
export function StoryDates({
  publishedAt,
  collectedAt,
}: {
  publishedAt: Date;
  collectedAt: Date;
}) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
      <span>
        Original publication date ·{" "}
        <time dateTime={publishedAt.toISOString()}>
          {formatter.format(publishedAt)} UTC
        </time>
      </span>
      <span>
        Collection date ·{" "}
        <time dateTime={collectedAt.toISOString()}>
          {formatter.format(collectedAt)} UTC
        </time>
      </span>
    </div>
  );
}
