import { useEffect, useState } from "react";
import {
  definePluginApp,
  experimental_NewThreadComposer,
  useBbContext,
  useBbNavigate,
  useRpc,
  type PluginNavPanelProps,
} from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";

type ParentInfo = { projectId: string; sectionId: string | null };

function SubthreadComposer({ subPath }: PluginNavPanelProps) {
  const rpc = useRpc<typeof rpcContract>();
  const navigate = useBbNavigate();
  const context = useBbContext();
  const [parent, setParent] = useState<ParentInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fromRoute = subPath.split("/").filter(Boolean)[0] ?? "";
  const stored = typeof window === "undefined" ? "" : window.localStorage.getItem("subthread:parent") ?? "";
  const parentThreadId = fromRoute || stored || context.threadId || "";

  useEffect(() => {
    if (!parentThreadId) return;
    let alive = true;
    setError(null);
    setParent(null);
    rpc
      .parentInfo({ threadId: parentThreadId })
      .then((info) => {
        if (alive) setParent(info);
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : "Parent thread not found");
      });
    return () => {
      alive = false;
    };
  }, [rpc, parentThreadId]);

  if (!parentThreadId) {
    return <div style={{ padding: 16 }}>Open this page from a thread’s “New subthread” action.</div>;
  }
  if (error) return <div style={{ padding: 16, color: "#f88" }}>{error}</div>;
  if (!parent) return <div style={{ padding: 16 }}>Loading parent thread…</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", padding: 12 }}>
      <div style={{ marginBottom: 8, fontSize: 13, opacity: 0.75 }}>
        New subthread · parent {parentThreadId}
      </div>
      <experimental_NewThreadComposer
        defaultProjectId={parent.projectId}
        layout="contained"
        focusRequest={1}
        onSubmit={async (request) => {
          setError(null);
          try {
            const result = await rpc.create({ request, parentThreadId });
            if (typeof window !== "undefined") window.localStorage.removeItem("subthread:parent");
            navigate.toThread(result.threadId);
          } catch (e) {
            setError(e instanceof Error ? e.message : "Failed to create subthread");
          }
        }}
      />
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.navPanel({
    id: "new-subthread",
    title: "New subthread",
    icon: "MessageSquarePlus",
    path: "new",
    component: SubthreadComposer,
  });

  (app.slots as unknown as Record<string, (registration: unknown) => void>).experimental_threadAction({
    id: "new-subthread",
    title: "New subthread",
    icon: "MessageSquarePlus",
    group: "open",
    order: 35,
    item: ({
      thread,
      navigate,
    }: {
      thread: { id: string };
      navigate: { toPluginPanel: (path: string, options?: { subPath?: string }) => void };
    }) => ({
      label: "New subthread",
      icon: "MessageSquarePlus",
      run: () => {
        if (typeof window !== "undefined") window.localStorage.setItem("subthread:parent", thread.id);
        navigate.toPluginPanel("new", { subPath: thread.id });
      },
    }),
  });
});
