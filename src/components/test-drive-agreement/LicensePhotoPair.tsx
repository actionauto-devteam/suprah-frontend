"use client";

export function LicensePhotoPair({
  frontUrl,
  backUrl,
}: {
  frontUrl?: string | null;
  backUrl?: string | null;
}) {
  if (!frontUrl && !backUrl) {
    return <p className="text-xs text-muted-foreground">No license photos were saved with this agreement.</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-2" data-testid="tda-license-photos">
      <figure className="space-y-1">
        <figcaption className="text-[11px] font-semibold">Front</figcaption>
        {frontUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={frontUrl} alt="Front of driver's license" className="h-28 w-full rounded-md border bg-white object-contain" />
        ) : (
          <p className="text-[11px] text-muted-foreground">Front photo missing</p>
        )}
      </figure>
      <figure className="space-y-1">
        <figcaption className="text-[11px] font-semibold">Back</figcaption>
        {backUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={backUrl} alt="Back of driver's license" className="h-28 w-full rounded-md border bg-white object-contain" />
        ) : (
          <p className="text-[11px] text-muted-foreground">Back photo missing</p>
        )}
      </figure>
    </div>
  );
}
