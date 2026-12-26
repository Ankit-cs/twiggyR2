import { NextRequest, NextResponse } from "next/server";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GROQ_API_KEY = process.env.GROQ_API_KEY || "";
const SARVAM_API_KEY = process.env.SARVAM_API_KEY || "";

export async function GET() {
  return NextResponse.json({
    cloudSttAvailable: Boolean(SARVAM_API_KEY || GROQ_API_KEY || GEMINI_API_KEY),
    provider: SARVAM_API_KEY
      ? "sarvam"
      : GROQ_API_KEY
        ? "groq-whisper"
        : GEMINI_API_KEY
          ? "gemini-2.5-flash"
          : "browser-webspeech",
  });
}

export async function POST(req: NextRequest) {
  if (!SARVAM_API_KEY && !GROQ_API_KEY && !GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "NO_CLOUD_STT", message: "Using browser Web Speech API (no cloud STT key set)." },
      { status: 501 }
    );
  }

  const form = await req.formData();
  const audio = form.get("audio");
  const language = String(form.get("language") || "en");

  if (!(audio instanceof Blob)) {
    return NextResponse.json({ error: "MISSING_AUDIO", message: "Audio blob required." }, { status: 400 });
  }

  try {
    if (SARVAM_API_KEY) {
      const sarvamForm = new FormData();
      sarvamForm.append("file", audio, "voice.webm");
      sarvamForm.append("model", "saaras:v3");
      sarvamForm.append("mode", "codemix");
      const res = await fetch("https://api.sarvam.dev/speech-to-text", {
        method: "POST",
        headers: { "api-subscription-key": SARVAM_API_KEY },
        body: sarvamForm,
      });
      if (res.ok) {
        const data = (await res.json()) as { transcript?: string };
        return NextResponse.json({ transcript: data.transcript || "", provider: "sarvam" });
      }
    }

    if (GROQ_API_KEY) {
      const groqForm = new FormData();
      groqForm.append("file", audio, "voice.webm");
      groqForm.append("model", "whisper-large-v3-turbo");
      groqForm.append(
        "prompt",
        language === "hinglish"
          ? "Indian Hinglish food order: kuch teekha veg mangwa do 300 ke andar, bina pyaz lehsun jain, dosa, paneer, biryani, haan kar do."
          : "Indian English food order: order something spicy under 300 rupees in 30 minutes, vegetarian, jain, no peanuts, paneer, dosa, biryani."
      );
      const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
        body: groqForm,
      });
      if (res.ok) {
        const data = (await res.json()) as { text?: string };
        return NextResponse.json({ transcript: data.text || "", provider: "groq-whisper" });
      }
    }

    if (GEMINI_API_KEY) {
      const buf = Buffer.from(await audio.arrayBuffer());
      const base64Audio = buf.toString("base64");
      const mimeType = audio.type || "audio/webm";
      const prompt =
        language === "hinglish"
          ? "Transcribe this Indian Hinglish / English food ordering voice clip verbatim in Roman script (e.g. 'kuch teekha veg mangwa do 300 ke andar'). Output ONLY the transcript text, nothing else."
          : "Transcribe this Indian English food ordering voice clip verbatim. Output ONLY the transcript text, nothing else.";

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType, data: base64Audio } },
                ],
              },
            ],
            generationConfig: { temperature: 0.0, maxOutputTokens: 120 },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const transcript = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
        return NextResponse.json({ transcript, provider: "gemini-2.5-flash" });
      }
    }

    return NextResponse.json({ error: "STT_FAILED", message: "Cloud transcription failed." }, { status: 502 });
  } catch (err) {
    return NextResponse.json(
      { error: "STT_ERROR", message: err instanceof Error ? err.message : "Speech error" },
      { status: 500 }
    );
  }
}
