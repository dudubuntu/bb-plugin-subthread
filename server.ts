import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

const pendingSchema = z.object({
  parentThreadId: z.string(),
  projectId: z.string(),
  sectionId: z.string().nullable(),
  armedAt: z.number(),
});

const CHANNEL_ARMED = "subthread-armed";
const PENDING_KEY = "pending";

export const rpcContract = defineRpcContract({
  arm: {
    input: z.object({
      parentThreadId: z.string(),
      projectId: z.string(),
      sectionId: z.string().nullable(),
    }),
    output: z.object({ ok: z.boolean() }),
  },
  getPending: {
    input: z.null(),
    output: pendingSchema.nullable(),
  },
  cancel: {
    input: z.null(),
    output: z.object({ ok: z.boolean() }),
  },
  create: {
    input: z.object({ request: z.any() }),
    output: z.object({ threadId: z.string() }),
  },
});

export default async function plugin(bb: BbPluginApi) {
  bb.rpc.register(rpcContract, {
    async arm(input) {
      const pending = { ...input, armedAt: Date.now() };
      await bb.storage.kv.set(PENDING_KEY, pending);
      bb.realtime.publish(CHANNEL_ARMED, pending);
      return { ok: true };
    },

    async getPending() {
      const pending = await bb.storage.kv.get<pendingOutput>(PENDING_KEY);
      if (!pending || Date.now() - pending.armedAt > 10 * 60_000) return null;
      return pending;
    },

    async cancel() {
      await bb.storage.kv.delete(PENDING_KEY);
      return { ok: true };
    },

    async create({ request }) {
      const pending = await bb.storage.kv.get<pendingOutput>(PENDING_KEY);
      if (!pending) throw new Error("No parent thread selected");
      const thread = await bb.sdk.threads.spawn({
        ...(request as Record<string, unknown>),
        parentThreadId: pending.parentThreadId,
        sectionId: pending.sectionId ?? undefined,
        pluginMetadata: { subthreadOf: pending.parentThreadId },
      } as Parameters<typeof bb.sdk.threads.spawn>[0]);
      await bb.storage.kv.delete(PENDING_KEY);
      return { threadId: thread.id };
    },
  });
}

type pendingOutput = z.infer<typeof pendingSchema>;
