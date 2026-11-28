import { useCallback, useEffect, useState } from "react";
import {
  definePluginApp,
  experimental_NewThreadComposer,
  useBbNavigate,
  useRealtime,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";

type Pending = {
  parentThreadId: string;
  projectId: string;
  sectionId: string | null;
  armedAt: number;
};

let armExternal: ((pending: Omit<Pending, "armedAt">) => Promise<void>) | null = null;

function SubthreadOverlay() {
  const rpc = useRpc<typeof rpcContract>();
  const navigate = useBbNavigate();
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    armExternal = async (next) => {
      setError(null);
      await rpc.arm(next);
      setPending({ ...next, armedAt: Date.now() });
    };
    return () => {
      armExternal = null;
    };
  }, [rpc]);

  useRealtime("subthread-armed", (payload) => {
    setPending(payload as Pending);
  });

  const close = useCallback(async () => {
    setPending(null);
    await rpc.cancel().catch(() => undefined);
  }, [rpc]);

  if (!pending) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10000,
        background: "rgba(0,0,0,0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        style={{
          width: "min(760px, 100%)",
          maxHeight: "90vh",
          overflow: "auto",
          background: "var(--card, #151515)",
          color: "var(--foreground, #fff)",
          border: "1px solid var(--border, #333)",
          borderRadius: 12,
          padding: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <strong>New subthread</strong>
          <button onClick={() => void close()} disabled={busy} aria-label="Close">
            ✕
          </button>
        </div>
        {error && <div style={{ color: "#f88", marginBottom: 8 }}>{error}</div>}
        <experimental_NewThreadComposer
          defaultProjectId={pending.projectId}
          layout="contained"
          focusRequest={1}
          onSubmit={async (request) => {
            setBusy(true);
            setError(null);
            try {
              const result = await rpc.create({ request });
              setPending(null);
              navigate.toThread(result.threadId);
            } catch (e) {
              setError(e instanceof Error ? e.message : "Failed to create subthread");
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.experimental_appOverlay({ id: "subthread-composer", component: SubthreadOverlay });

  (app.slots as unknown as Record<string, (registration: unknown) => void>).experimental_threadAction({
    id: "new-subthread",
    title: "New subthread",
    icon: "MessageSquarePlus",
    group: "open",
    order: 35,
    item: ({ thread }: { thread: { id: string; projectId: string; sectionId: string | null } }) => ({
      label: "New subthread",
      icon: "MessageSquarePlus",
      run: async () => {
        await armExternal?.({
          parentThreadId: thread.id,
          projectId: thread.projectId,
          sectionId: thread.sectionId ?? null,
        });
      },
    }),
  });
});
