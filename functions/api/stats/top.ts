import { handleStatsTopRequest, type StatsBindings } from "../../../src/lib/stats-store";

interface PagesTopContext {
  request: Request;
  env: StatsBindings;
}

export async function onRequestGet(context: PagesTopContext): Promise<Response> {
  try {
    return await handleStatsTopRequest(context.request, context.env);
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "stats top pages function failed",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return Response.json({ error: "internal_error" }, { status: 500 });
  }
}
