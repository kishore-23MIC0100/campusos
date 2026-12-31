import { useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { apiFetch } from "../services/api";
import { Fees, Admissions } from "../pages/desk/Office";
import { Reviews } from "../pages/desk/People";
import { Privacy } from "../pages/desk/Privacy";
import { Attendance, Visitors, Help, Resources, Duties } from "../pages/desk/Campus";
import { Lessons, Cover, Progress } from "../pages/desk/Learning";
import { BusRegister } from "../pages/desk/BusRegister";
import { type Props, type Save } from "../pages/desk/kit";
import type { Desk } from "../../../server/src/desk/types";
import { Load } from "./load";
import type { Register } from "./tools";
const pages: { [K in Register]: React.ComponentType<Props<K>> } = {
  reviews: Reviews,
  privacy: Privacy,
  duties: Duties,
  fees: Fees,
  admissions: Admissions,
  attendance: Attendance,
  visitors: Visitors,
  help: Help,
  resources: Resources,
  lessons: Lessons,
  cover: Cover,
  progress: Progress,
  bus: BusRegister,
};
export default function Registers<K extends Register>({ name }: { name: K }) {
  const location = useLocation(),
    url = "/desk/" + name + location.search;
  const [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [message, set] = useState("");
  const Page: React.ComponentType<Props<K>> = pages[name];
  return (
    <div className="desk">
      <Load id={url} read={() => apiFetch<Desk<K>>(url)}>
        {(data, refresh) => {
          const save: Save = async (action, fields) => {
            if (lock.current) throw new Error("Please wait for the current change to finish.");
            lock.current = true;
            setBusy(true);
            set("");
            try {
              const reply = await apiFetch<Awaited<ReturnType<Save>>>(url, {
                method: "POST",
                body: JSON.stringify({ ...fields, action }),
              });
              if (action !== "locate") set(reply.message);
              refresh();
              return reply;
            } finally {
              lock.current = false;
              setBusy(false);
            }
          };
          return (
            <>
              {message && (
                <button className="feedback" role="status" onClick={() => set("")}>
                  {message} · Dismiss
                </button>
              )}
              <Page data={data} save={save} busy={busy} />
            </>
          );
        }}
      </Load>
    </div>
  );
}
