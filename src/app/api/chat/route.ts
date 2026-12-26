import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { NextResponse } from "next/server";
import { checkRateLimit, resolveUserFromRequest } from "@/lib/auth";
import {
  buildGenieSystemPrompt,
  createGenieTools,
  getGenieModel,
  getUserOrderMemorySummary,
  recordUserApprovalFromText,
} from "@/lib/agent";

export const maxDuration = 60;

function extractLatestUserText(messages: UIMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role === "user") {
      return m.parts
        .filter((p): p is { type: "text"; text: string } => p.type === "text")
        .map((p) => p.text)
        .join(" ")
        .trim();
    }
  }
  return "";
}

export async function POST(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await checkRateLimit(`chat:${user.id}`, 40, 60_000))) {
    return NextResponse.json({ error: "Rate limit exceeded for chat" }, { status: 429 });
  }

  let body: { messages?: UIMessage[] };
  try {
    body = (await req.json()) as { messages?: UIMessage[] };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const messages = body.messages ?? [];
  const lastUserText = extractLatestUserText(messages);

  // Server-side approval tracking from actual user reply
  await recordUserApprovalFromText(user.id, lastUserText);
  const memorySummary = await getUserOrderMemorySummary(user);

  const result = streamText({
    model: getGenieModel(),
    system: buildGenieSystemPrompt(user, memorySummary),
    messages: await convertToModelMessages(messages),
    tools: createGenieTools(user, true),
    stopWhen: stepCountIs(10),
  });

  return result.toUIMessageStreamResponse();
}
