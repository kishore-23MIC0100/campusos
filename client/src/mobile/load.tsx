import { useState, useEffect, type ReactNode } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
export function Loading() {
  return (
    <p role="status" className="load">
      <LoaderCircle size={20} /> Loading…
    </p>
  );
}
export function Retry({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="box">
      <p role="alert">{message}</p>
      <button className="plain" onClick={retry}>
        <RefreshCw size={16} />
        Try again
      </button>
    </div>
  );
}
// Callers identify the data by its request key. A changed key never renders stale records.
export function Load<T>({
  id,
  read,
  children,
  fallback,
}: {
  fallback?: ReactNode;
  id: string;
  read: () => Promise<T>;
  children: (value: T, refresh: () => void) => ReactNode;
}) {
  const [revision, change] = useState(0);
  const [result, set] = useState<{ id: string; data: T } | { id: string; error: string }>();
  const refresh = () => change((n) => n + 1);
  useEffect(() => {
    let current = true;
    read()
      .then((data) => {
        if (current) set({ id, data });
      })
      .catch((e) => {
        if (current) set({ id, error: e.message });
      });
    return () => {
      current = false;
    };
  }, [id, revision]);
  if (!result || result.id !== id) return <Loading />;
  if ("error" in result)
    return (
      <>
        <Retry message={result.error} retry={refresh} />
        {fallback}
      </>
    );
  return children(result.data, refresh);
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="box muted">{children}</p>;
}
