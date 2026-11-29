import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleStatsTopRequest } from "@/lib/stats-store";

export async function GET(request: Request): Promise<Response> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return await handleStatsTopRequest(request, env);
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "stats top route failed",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return Response.json({ error: "internal_error" }, { status: 500 });
  }
}
