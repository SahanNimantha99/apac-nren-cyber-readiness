export const metadata = { title: "Tool access privacy notice" };
export default function Privacy() {
  return (
    <article className="container-page space-y-5 py-12">
      <h1 className="h1">Tool access privacy notice</h1>
      <p>
        The project measures use of its tools for service planning and impact
        reporting. When detailed analytics are enabled, requesting a download or
        opening an online tool records the tool, time, browser, operating system
        and device category. A request cannot establish that a file was saved.
      </p>
      <p>
        When you are signed in, the event includes your account ID, name, email,
        role and associated NREN. Public visitors can continue anonymously.
        Their network address and approximate city, region and country may be
        recorded where permitted. Location is estimated locally. A shared
        address does not identify an individual or university.
      </p>
      <p>
        Only project administrators can view these records. Addresses are masked
        by default. Full address searches and disclosures are audited. Full
        addresses are retained for up to 30 days and event details for up to 365
        days. Aggregate tool counters may remain longer. Backup copies expire
        under the project’s backup schedule.
      </p>
      <p>
        The toolkit uses no analytics cookies, GPS, device fingerprints or
        advertising trackers. Contact the project team through the{" "}
        <a className="text-brand underline" href="/contact">
          Contact page
        </a>{" "}
        to ask about a record or request deletion.
      </p>
      <h2 className="h2">AI assistant</h2>
      <p>Starting a public chat sets a signed, HTTP-only cookie that grants access to that browser’s guest conversations. The default guest session lasts seven days. Clearing the cookie ends access. To limit abuse, the service stores keyed hashes of the guest identifier and an approximate network prefix. Shared networks may share a quota. The assistant does not record raw IP addresses. Guest transcripts expire after the configured inactivity period. Guest usage identifiers are cleared during maintenance after the longer of seven days or the guest retention period.</p>
      <p>When enabled, the assistant sends your question, a limited recent conversation window and public toolkit excerpts to Groq. Keep secrets and confidential organizational information out of chat. Chats are private to their owner in the portal and expire after the configured inactivity period, initially 90 days. You can delete them in conversation history. Administrators can review usage metadata for 180 days. Backups expire on the existing backup schedule.</p>
    </article>
  );
}
