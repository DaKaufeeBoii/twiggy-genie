import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { checkRateLimit, resolveUserFromRequest } from "@/lib/auth";
import {
  buildGenieSystemPrompt,
  createGenieTools,
  getGenieModel,
  getUserOrderMemorySummary,
  recordUserApprovalFromText,
  syncUserBudgetOverrideFromText,
} from "@/lib/agent";
import { prisma } from "@/lib/db";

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

  let body: { messages?: UIMessage[]; chatId?: string };
  try {
    body = (await req.json()) as { messages?: UIMessage[]; chatId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const messages = body.messages ?? [];
  const lastUserText = extractLatestUserText(messages);

  // Verify or create chat session when chatId is supplied
  let verifiedChatId: string | null = null;
  if (body.chatId) {
    const existingSession = await prisma.chatSession.findFirst({
      where: { id: body.chatId, userId: user.id },
      select: { id: true, title: true },
    });
    if (existingSession) {
      verifiedChatId = existingSession.id;
      const lastMsg = messages[messages.length - 1];
      if (lastMsg?.role === "user") {
        await prisma.chatMessage.create({
          data: {
            sessionId: existingSession.id,
            role: "user",
            parts: lastMsg.parts as unknown as Prisma.InputJsonValue,
          },
        });
        if (existingSession.title === "New chat" && lastUserText) {
          await prisma.chatSession.update({
            where: { id: existingSession.id },
            data: { title: lastUserText.slice(0, 60) },
          });
        } else {
          await prisma.chatSession.update({
            where: { id: existingSession.id },
            data: { updatedAt: new Date() },
          });
        }
      }
    }
  }

  // Server-side approval & explicit budget override tracking from actual user reply
  await syncUserBudgetOverrideFromText(user.id, lastUserText);
  await recordUserApprovalFromText(user.id, lastUserText);
  const refreshedUser = (await prisma.user.findUnique({ where: { id: user.id } })) ?? user;
  const memorySummary = await getUserOrderMemorySummary(refreshedUser);

  const dbMessages = verifiedChatId
    ? await prisma.chatMessage.findMany({
        where: { sessionId: verifiedChatId },
        orderBy: { createdAt: "asc" },
      })
    : [];
  // Use authoritative server-side message history when chatId is tracked
  const authoritativeMessages: UIMessage[] =
    dbMessages.length > 0
      ? dbMessages.map((m) => ({
          id: m.id,
          role: m.role as UIMessage["role"],
          parts: m.parts as UIMessage["parts"],
        }))
      : messages;

  const result = streamText({
    model: getGenieModel(),
    maxOutputTokens: 1500,
    system: buildGenieSystemPrompt(refreshedUser, memorySummary),
    messages: await convertToModelMessages(authoritativeMessages),
    tools: createGenieTools(refreshedUser, true),
    stopWhen: stepCountIs(10),
  });

  return result.toUIMessageStreamResponse({
    originalMessages: messages,
    onFinish: async ({ responseMessage }) => {
      if (!verifiedChatId || !responseMessage) return;
      try {
        await prisma.$transaction([
          prisma.chatMessage.create({
            data: {
              sessionId: verifiedChatId,
              role: responseMessage.role,
              parts: responseMessage.parts as unknown as Prisma.InputJsonValue,
            },
          }),
          prisma.chatSession.update({
            where: { id: verifiedChatId },
            data: { updatedAt: new Date() },
          }),
        ]);
      } catch (err) {
        console.error("Failed to persist chat reply:", err);
      }
    },
  });
}
