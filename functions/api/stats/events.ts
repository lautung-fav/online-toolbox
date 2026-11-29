import { handleStatsEventRequest, type StatsBindings } from "../../../src/lib/stats-store";

interface PagesEventContext {
  request: Request;
  env: StatsBindings;
}

export async function onRequestPost(context: PagesEventContext): Promise<Response> {
  try {
    return await handleStatsEventRequest(context.request, context.env);
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "stats event pages function failed",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return Response.json({ error: "internal_error" }, { status: 500 });
  }
}
