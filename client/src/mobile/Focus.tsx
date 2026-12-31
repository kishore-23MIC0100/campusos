import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Headphones, PartyPopper } from "lucide-react";
import { digits, freshClock, tick, toggleClock, restoreClock } from "./time";
import { readSetting, writeSetting } from "./tools";
export function useFocus(user: string) {
  const key = "scholaxys.focus." + user;
  const [clock, set] = useState(() => restoreClock(readSetting(key, null), Date.now()));
  // Persist transitions only. The wall-clock deadline survives app suspension.
  useEffect(() => {
    writeSetting(key, clock);
  }, [key, clock.end, clock.length, clock.completed, clock.end ? null : clock.remaining]);
  useEffect(() => {
    if (!clock.end) return;
    const update = () => set((current) => tick(current, Date.now()));
    const timer = window.setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [clock.end]);
  return { clock, set };
}
export function Focus({ clock, set }: ReturnType<typeof useFocus>) {
  const done = clock.remaining === 0,
    active = !!clock.end;
  const [confirm, ask] = useState<number>();
  function change(minutes: number) {
    if ((clock.remaining > 0 && clock.remaining < clock.length) || active) {
      ask(minutes);
      return;
    }
    set(freshClock(minutes, clock.completed));
  }
  return (
    <div className="focus-panel">
      <div className="focus-modes">
        {[5, 15, 25, 45].map((n) => (
          <button
            key={n}
            aria-pressed={clock.length === n * 60}
            onClick={() => {
              if (clock.length !== n * 60) change(n);
            }}
          >
            {n} min
          </button>
        ))}
      </div>
      <div className={"dial" + (done ? " complete" : "")}>
        <svg className="ring" viewBox="0 0 220 220" aria-hidden="true">
          <circle r="104" cx="110" cy="110" />
          <circle
            r="104"
            cx="110"
            cy="110"
            pathLength="1"
            strokeDasharray="1"
            strokeDashoffset={done ? 0 : 1 - clock.remaining / clock.length}
          />
        </svg>
        {done ? <PartyPopper size={36} /> : <Headphones size={33} />}
        <strong role="timer">{digits(clock.remaining)}</strong>
        <span role="status">
          {done
            ? "Session complete!"
            : active
              ? "In focus"
              : clock.remaining === clock.length
                ? "Ready to focus"
                : "Paused"}
        </span>
      </div>
      {confirm !== undefined ? (
        <div className="box">
          <h2>Reset this session?</h2>
          <p>The current countdown will be lost.</p>
          <button
            className="primary"
            onClick={() => {
              set(freshClock(confirm, clock.completed));
              ask(undefined);
            }}
          >
            Reset to {confirm} min
          </button>
          <button onClick={() => ask(undefined)}>Keep session</button>
        </div>
      ) : (
        <div className="focus-controls">
          <button className="primary" onClick={() => set((c) => toggleClock(c, Date.now()))}>
            {active ? <Pause size={20} /> : <Play size={20} fill="currentColor" />}
            {active
              ? "Pause"
              : done
                ? "Start another"
                : clock.remaining === clock.length
                  ? "Start focus"
                  : "Resume"}
          </button>
          <button
            className="round"
            aria-label="Reset timer"
            onClick={() => change(clock.length / 60)}
          >
            <RotateCcw size={21} />
          </button>
        </div>
      )}
      <p className="muted">
        {clock.completed} session{clock.completed === 1 ? "" : "s"} completed on this device
      </p>
      <p className="timer-note">
        You can switch tools while the timer runs. Check back here for the finish.
      </p>
    </div>
  );
}
