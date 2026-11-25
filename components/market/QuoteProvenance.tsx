const utcTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZoneName: "short",
});

export default function QuoteProvenance({ available, source, asOf }: {
  available: boolean;
  source?: string;
  asOf?: number;
}) {
  if (!available) return <p className="mt-2 text-xs text-text-secondary">Quote temporarily unavailable</p>;

  const time = typeof asOf === "number" && asOf > 0 ? new Date(asOf) : null;
  return (
    <p className="mt-2 text-xs text-text-secondary">
      {source ?? "Reference quote"} · {time && Number.isFinite(time.valueOf())
        ? <time dateTime={time.toISOString()}>{utcTime.format(time)}</time>
        : "Update time unavailable"}
    </p>
  );
}
