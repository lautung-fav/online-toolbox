import openNextWorker, { DOQueueHandler } from "./.open-next/worker.js";
import { pruneExpiredUsageEvents } from "./src/lib/stats-store.ts";

export { DOQueueHandler };

const worker = {
  async fetch(request, env, ctx) {
    return openNextWorker.fetch(request, env, ctx);
  },
  async scheduled(_controller, env) {
    if (!env.DB) {
      console.error(JSON.stringify({ message: "stats cron skipped: DB binding missing" }));
      return;
    }
    await pruneExpiredUsageEvents(env.DB);
  },
};

export default worker;
