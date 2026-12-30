import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { MapPin } from "lucide-react";
import { apiFetch } from "../../services/api";
import { Act, Empty, Panel, Select, Tag, type Props, type Save } from "./kit";
import { time } from "./format";
import type { Desk } from "../../../../server/src/desk/types";

function location() {
  return new Promise<{ latitude: number; longitude: number }>((resolve, reject) => {
    const failed = () =>
      reject(
        new Error("Location unavailable. Allow location access or contact the school office."),
      );
    if (!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      failed,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
}
export function CheckIn({ save, geofenced }: { save: Save; geofenced: boolean }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (!geofenced)
    return (
      <Act primary save={save} action="in">
        Check in
      </Act>
    );
  return (
    <div>
      <button
        className="workspace-primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await save("in", await location());
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        Check in with location
      </button>
      <p>Your position is checked once and discarded.</p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function BusRegister({ data, save }: Props<"bus">) {
  const [selected, set] = useState(""),
    [sharing, share] = useState(""),
    [error, setError] = useState(""),
    [snapshot, update] = useState<{ base: Desk<"bus">; value: Desk<"bus"> }>();
  const [now, tick] = useState(() => Date.now());
  const live = snapshot?.base === data ? snapshot.value : data;
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  }, [data, save]);
  const route = live.routes.find((r) => r.id === selected) || live.routes[0];
  const point = live.locations.find(
    (p) => p.route === route?.id && now - Date.parse(p.seen) < 120000,
  );
  useEffect(() => {
    if (!sharing || !data.enabled || !data.operator) return;
    let active = true,
      timer: number;
    const send = async () => {
      try {
        const position = await location();
        if (!active) return;
        await latest.current("locate", { ...position, route: sharing });
        if (active) timer = window.setTimeout(send, 45000);
      } catch (err) {
        if (active) {
          setError((err as Error).message);
          share("");
        }
      }
    };
    void send();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [sharing, data.enabled, data.operator]);
  useEffect(() => {
    if (data.operator) return;
    const controller = new AbortController();
    const interval = setInterval(async () => {
      if (document.hidden) return;
      try {
        update({
          base: data,
          value: await apiFetch<Desk<"bus">>("/desk/bus", { signal: controller.signal }),
        });
        setError("");
      } catch {
        if (!controller.signal.aborted)
          setError("Could not refresh the register. Check the time of the last update.");
      }
    }, 30000);
    return () => {
      clearInterval(interval);
      controller.abort();
    };
  }, [data]);
  if (!route)
    return <Empty>No confirmed bus assignments. Contact the transport office.</Empty>;
  const riders = live.riders.filter((r) => r.route === route.id);
  return (
    <>
      <div className="desk-toolbar">
        <Select
          label="Route"
          value={route.id}
          set={(s) => {
            if (!sharing) set(s);
          }}
        >
          {live.routes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
        <Link className="workspace-secondary" to="/transport">
          View routes
        </Link>
      </div>
      {live.enabled && (
        <Panel
          title="Last shared location"
          aside={
            live.operator && (
              <button
                className="workspace-secondary"
                onClick={async () => {
                  setError("");
                  if (!sharing) {
                    share(route.id);
                    return;
                  }
                  share("");
                  try {
                    await save("stop", { route: route.id });
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }}
              >
                {sharing ? "Stop sharing" : "Share this device’s location"}
              </button>
            )
          }
        >
          {point ? (
            <a
              className="workspace-secondary"
              target="_blank"
              rel="noopener noreferrer"
              href={
                "https://www.openstreetmap.org/?mlat=" +
                point.latitude +
                "&mlon=" +
                point.longitude +
                "#map=16/" +
                point.latitude +
                "/" +
                point.longitude
              }
            >
              <MapPin size={16} />
              Open map · {time(point.seen, live.zone)}
            </a>
          ) : (
            <p>No recent position available.</p>
          )}
          {live.operator ? (
            <p>
              Share only from the bus. This page sends your position every 45 seconds to the
              school and assigned families. Stop before changing routes. Positions expire from
              view after two minutes.
            </p>
          ) : (
            <p>
              This page checks for updates every 30 seconds. Opening the map shares the bus
              position with OpenStreetMap.
            </p>
          )}
        </Panel>
      )}
      {error && <p role="alert">{error}</p>}
      <Panel title="Today’s journeys">
        {riders.map((r) => {
          const event = live.events.find((e) => e.route === r.route && e.student === r.id);
          const aboard = event?.event === "Picked up";
          return (
            <article key={r.id} className="desk-line">
              <div>
                <h3>{r.name}</h3>
                <p>{r.stop}</p>
              </div>
              <div className="desk-actions">
                {event ? (
                  <Tag good={aboard}>
                    {event.event} · {time(event.created, live.zone)}
                  </Tag>
                ) : (
                  <Tag>Awaiting pickup</Tag>
                )}
                {live.operator && (
                  <Act
                    save={save}
                    action={aboard ? "Dropped off" : "Picked up"}
                    extra={{ route: r.route, student: r.id }}
                  >
                    {aboard ? "Confirm drop-off" : "Confirm pickup"}
                  </Act>
                )}
              </div>
            </article>
          );
        })}
        {!riders.length && <Empty>Allocate students to this route in Transport.</Empty>}
      </Panel>
    </>
  );
}
