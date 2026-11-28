import { useState } from "react";
import {
  definePluginApp,
  experimental_NewThreadComposer,
  useBbNavigate,
  useRpc,
  type PluginNavPanelProps,
} from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";

type Parent = {
  parentThreadId: string;
  projectId: string;
  sectionId: string | null;
};

function decodeParent(subPath: string): Parent | null {
  try {
    return JSON.parse(decodeURIComponent(subPath)) as Parent;
  } catch {
    return null;
  }
}

function SubthreadComposer({ subPath }: PluginNavPanelProps) {
  const rpc = useRpc<typeof rpcContract>();
  const navigate = useBbNavigate();
  const [error, setError] = useState<string | null>(null);
  const parent = decodeParent(subPath);

  if (!parent) {
    return <div style={{ padding: 16 }}>Open this page from a thread’s “New subthread” action.</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", padding: 12 }}>
      <div style={{ marginBottom: 8, fontSize: 13, opacity: 0.75 }}>
        New subthread · parent {parent.parentThreadId}
      </div>
      {error && <div style={{ color: "#f88", marginBottom: 8 }}>{error}</div>}
      <experimental_NewThreadComposer
        defaultProjectId={parent.projectId}
        layout="contained"
        focusRequest={1}
        onSubmit={async (request) => {
          setError(null);
          try {
            const result = await rpc.create({ request, ...parent });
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
      thread: { id: string; projectId: string; sectionId: string | null };
      navigate: { toPluginPanel: (path: string, options?: { subPath?: string }) => void };
    }) => ({
      label: "New subthread",
      icon: "MessageSquarePlus",
      run: () => {
        const parent: Parent = {
          parentThreadId: thread.id,
          projectId: thread.projectId,
          sectionId: thread.sectionId ?? null,
        };
        navigate.toPluginPanel("new", { subPath: encodeURIComponent(JSON.stringify(parent)) });
      },
    }),
  });
});
