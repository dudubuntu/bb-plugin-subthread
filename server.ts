import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

export const rpcContract = defineRpcContract({
  parentInfo: {
    input: z.object({ threadId: z.string() }),
    output: z.object({
      projectId: z.string(),
      sectionId: z.string().nullable(),
    }),
  },
  create: {
    input: z.object({ request: z.any(), parentThreadId: z.string() }),
    output: z.object({ threadId: z.string() }),
  },
});

export default async function plugin(bb: BbPluginApi) {
  bb.rpc.register(rpcContract, {
    async parentInfo({ threadId }) {
      const parent = await bb.sdk.threads.get({ threadId });
      if (!parent) throw new Error(`Parent thread ${threadId} not found`);
      return {
        projectId: parent.projectId,
        sectionId: parent.sectionId ?? null,
      };
    },

    async create({ request, parentThreadId }) {
      const parent = await bb.sdk.threads.get({ threadId: parentThreadId });
      if (!parent) throw new Error(`Parent thread ${parentThreadId} not found`);
      const thread = await bb.sdk.threads.spawn({
        ...(request as Record<string, unknown>),
        projectId: parent.projectId,
        parentThreadId,
        sectionId: parent.sectionId ?? undefined,
        pluginMetadata: { subthreadOf: parentThreadId },
      } as Parameters<typeof bb.sdk.threads.spawn>[0]);
      return { threadId: thread.id };
    },
  });
}
