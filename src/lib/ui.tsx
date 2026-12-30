import { STATUS_FOLGE } from "./domain";

export const STATUS_ANZEIGE: Record<string, string> = {
  Neu: "Neu",
  Geprueft: "Geprüft",
  InArbeit: "In Arbeit",
  Erledigt: "Erledigt",
};

export function BadgeDringlichkeit({ value }: { value: string }) {
  const klasse = { Kritisch: "b-kritisch", Hoch: "b-hoch", Normal: "b-normal", Gering: "b-gering" }[value] ?? "b-gering";
  return <span className={`badge ${klasse}`}>{value}</span>;
}

export function BadgeStatus({ value }: { value: string }) {
  const klasse = {
    Neu: "b-neu", Geprueft: "b-geprueft", InArbeit: "b-inarbeit", Erledigt: "b-erledigt",
  }[value] ?? "b-normal";
  return <span className={`badge ${klasse}`}>{STATUS_ANZEIGE[value] ?? value}</span>;
}

export function Flash({ ok, fehler }: { ok?: string; fehler?: string }) {
  return (
    <>
      {fehler && <div className="fehler" role="alert"><strong>Regel geprüft:</strong> {fehler}</div>}
      {ok && <div className="erfolg" role="status">{ok}</div>}
    </>
  );
}

export function datum(iso: Date | string): string {
  const d = new Date(iso);
  return d.toLocaleString("de-DE", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

export function naechsterStatus(status: string): string | null {
  const i = STATUS_FOLGE.indexOf(status as (typeof STATUS_FOLGE)[number]);
  return i >= 0 && i < STATUS_FOLGE.length - 1 ? STATUS_FOLGE[i + 1] : null;
}
