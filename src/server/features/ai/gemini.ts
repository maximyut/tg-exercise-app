type GeminiGenerateTextInput = {
  apiKey: string;
  generationConfig?: Record<string, unknown>;
  maxAttempts?: number;
  model: string;
  prompt: string;
  retryDelaysMs?: number[];
};

const DEFAULT_MAX_ATTEMPTS = 4;
const DEFAULT_RETRY_DELAYS_MS = [800, 1600, 3200];

export class GeminiServiceError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "GeminiServiceError";
    this.status = status;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isRetryableGeminiStatus(status: number) {
  return status === 429 || status === 500 || status === 503 || status === 504;
}

function buildGeminiServiceMessage(status: number) {
  if (status === 429 || status === 503) {
    return "Gemini временно перегружен. Мы автоматически повторили запрос несколько раз, но сервис пока недоступен. Попробуй ещё раз чуть позже.";
  }

  return "Gemini временно недоступен. Попробуй повторить запрос через минуту.";
}

export async function generateGeminiText({
  apiKey,
  generationConfig,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
  model,
  prompt,
  retryDelaysMs = DEFAULT_RETRY_DELAYS_MS
}: GeminiGenerateTextInput) {
  let lastStatus: number | null = null;
  let lastErrorText = "";

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }]
            }
          ],
          generationConfig
        })
      }
    );

    if (response.ok) {
      const payload = await response.json();
      const text = payload?.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part.text ?? "")
        .join("\n")
        .trim();

      if (!text) {
        throw new GeminiServiceError("Gemini returned an empty response", 502);
      }

      return text;
    }

    lastStatus = response.status;
    lastErrorText = await response.text();

    if (isRetryableGeminiStatus(response.status) && attempt < maxAttempts) {
      const delayMs = retryDelaysMs[Math.min(attempt - 1, retryDelaysMs.length - 1)] ?? 0;
      await sleep(delayMs);
      continue;
    }

    if (response.status === 429 || response.status === 503) {
      throw new GeminiServiceError(buildGeminiServiceMessage(response.status), response.status);
    }

    throw new GeminiServiceError(
      `Gemini request failed with status ${response.status}${lastErrorText ? `: ${lastErrorText}` : ""}`,
      response.status
    );
  }

  throw new GeminiServiceError(
    buildGeminiServiceMessage(lastStatus ?? 503),
    lastStatus ?? 503
  );
}
