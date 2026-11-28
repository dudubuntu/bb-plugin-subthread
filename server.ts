import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

export const rpcContract = defineRpcContract({
  create: {
    input: z.object({
      request: z.any(),
      parentThreadId: z.string(),
      projectId: z.string(),
      sectionId: z.string().nullable(),
    }),
    output: z.object({ threadId: z.string() }),
  },
});

export default async function plugin(bb: BbPluginApi) {
  bb.rpc.register(rpcContract, {
    async create({ request, parentThreadId, sectionId }) {
      const parent = await bb.sdk.threads.get({ threadId: parentThreadId });
      if (!parent) throw new Error(`Parent thread ${parentThreadId} not found`);
      const thread = await bb.sdk.threads.spawn({
        ...(request as Record<string, unknown>),
        parentThreadId,
        sectionId: sectionId ?? undefined,
        pluginMetadata: { subthreadOf: parentThreadId },
      } as Parameters<typeof bb.sdk.threads.spawn>[0]);
      return { threadId: thread.id };
    },
  });
}
