import { generateText } from "ai";
import { NextResponse } from "next/server";
import { getGenieModel } from "@/lib/agent";
import { checkRateLimit, resolveUserFromRequest } from "@/lib/auth";

export const maxDuration = 30;
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

export async function POST(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await checkRateLimit(`transcribe:${user.id}`, 20, 60_000))) {
    return NextResponse.json({ error: "Rate limit exceeded for voice transcription" }, { status: 429 });
  }

  try {
    const formData = await req.formData();
    const audio = formData.get("audio");

    if (!(audio instanceof File)) {
      return NextResponse.json({ error: "Missing audio file" }, { status: 400 });
    }
    if (audio.size === 0) {
      return NextResponse.json({ error: "No speech recorded" }, { status: 400 });
    }
    if (audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: "Audio clip is too large (max 4MB)" }, { status: 413 });
    }

    const rawType = (audio.type || "audio/webm").split(";")[0].trim().toLowerCase();
    const allowedTypes = new Set([
      "audio/webm",
      "audio/mp4",
      "audio/ogg",
      "audio/mpeg",
      "audio/wav",
      "audio/x-m4a",
    ]);
    if (!allowedTypes.has(rawType)) {
      return NextResponse.json({ error: "Unsupported audio format" }, { status: 415 });
    }
    const buffer = new Uint8Array(await audio.arrayBuffer());
    const mediaType = rawType;

    const result = await generateText({
      model: getGenieModel(),
      maxOutputTokens: 256,
      abortSignal: AbortSignal.timeout(20_000),
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Transcribe this short food-ordering voice clip accurately in English or Hinglish (Latin script). Return ONLY the exact spoken words, with no quotes, labels, or extra commentary. If no intelligible speech is heard, return an empty string.",
            },
            {
              type: "file",
              data: buffer,
              mediaType,
            },
          ],
        },
      ],
    });

    const transcript = result.text.trim();
    return NextResponse.json({ text: transcript });
  } catch (err) {
    console.error("Voice transcription error:", err);
    return NextResponse.json(
      { error: "Could not transcribe audio. Please try again or type your order." },
      { status: 500 },
    );
  }
}
