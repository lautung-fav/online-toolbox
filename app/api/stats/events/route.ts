import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleStatsEventRequest } from "@/lib/stats-store";

export async function POST(request: Request): Promise<Response> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return await handleStatsEventRequest(request, env);
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "stats event route failed",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return Response.json({ error: "internal_error" }, { status: 500 });
  }
}
