export function PhysicianExplanation({
  explanation,
}: {
  explanation: {
    name: string | null;
    credentials: string | null;
    text: string | null;
    embedUrl: string | null;
    fileUrl: string | null;
  } | null;
}) {
  if (!explanation) return null;
  const attribution = [explanation.name, explanation.credentials].filter(Boolean).join(", ");
  return (
    <section className="physician-note">
      <h3>Physician explanation</h3>
      {attribution ? <p className="hint">Explained by {attribution}</p> : null}
      {explanation.text ? <p>{explanation.text}</p> : null}
      {explanation.embedUrl ? (
        <iframe
          className="explain-video"
          src={explanation.embedUrl}
          title="Physician explanation video"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : null}
      {explanation.fileUrl ? <video className="explain-video" src={explanation.fileUrl} controls /> : null}
    </section>
  );
}
