import type { Pupil } from "../../../../server/src/desk/types";
export const rupees = (amount: number) =>
  "₹" + (amount / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const pretty = (date?: string) =>
  date
    ? new Date(date.length === 10 ? date + "T12:00:00" : date).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
export const time = (date: string, zone: string) =>
  new Date(date).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: zone,
  });
export const options = (a: string[]) =>
  a.map((s) => (
    <option key={s} value={s}>
      {s.replaceAll("_", " ")}
    </option>
  ));
export const unique = (a: string[]) => Array.from(new Set(a));
export const matches = (query: string, ...values: string[]) =>
  values.join(" ").toLowerCase().includes(query.trim().toLowerCase());
export const pupilName = (a: Pupil[], id: string) =>
  a.find((s) => s.id === id)?.name || "Archived student";
export const pupilOptions = (a: Pupil[]) =>
  a.map((s) => (
    <option key={s.id} value={s.id}>
      {s.name} · {s.group} {s.code}
    </option>
  ));

export function csv(name: string, rows: (string | number)[][]) {
  const data = rows
    .map((row) =>
      row
        .map((cell) => {
          let value = String(cell);
          if (/^\s*[=+@-]/.test(value)) value = "'" + value;
          return '"' + value.replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF" + data], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
