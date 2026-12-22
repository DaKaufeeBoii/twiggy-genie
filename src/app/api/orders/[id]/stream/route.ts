import { resolveUserFromRequest } from "@/lib/auth";
import { trackOrder } from "@/lib/commerce";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await context.params;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      const poll = async () => {
        try {
          const status = await trackOrder(user, id);
          send(status);
          if (status.status === "DELIVERED" || status.status === "CANCELLED") {
            closed = true;
            controller.close();
            return true;
          }
        } catch {
          closed = true;
          controller.close();
          return true;
        }
        return false;
      };

      const done = await poll();
      if (done) return;

      const interval = setInterval(async () => {
        if (closed) {
          clearInterval(interval);
          return;
        }
        const finished = await poll();
        if (finished) {
          clearInterval(interval);
        }
      }, 5000);

      req.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(interval);
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
