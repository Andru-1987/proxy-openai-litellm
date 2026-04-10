import type {
  OpenAIChatCompletionRequest,
  OpenAIChatCompletionResponse,
  OpenAIChatCompletionChunk,
  OpenAIMessage,
  OpenAIContentPart,
  WrapperRequest,
  WrapperResponse,
} from "../types.js";

export function toWrapperRequest(openaiBody: OpenAIChatCompletionRequest): WrapperRequest {
  const { model, messages, temperature, max_tokens, top_p } = openaiBody;

  const prompt = messagesToPrompt(messages);

  return {
    modelo: model,
    prompt,
    provider: resolveProvider(model),
    max_tokens: max_tokens ?? 1000,
    temperatura: temperature ?? 0.7,
    top_p: top_p ?? 0.9,
    top_k: 40,
    think: false,
    response_mime_type: "text/plain",
    permisos: {
      email: process.env.WRAPPER_EMAIL,
      proyecto: process.env.WRAPPER_PROJECT,
    },
  };
}

export function toOpenAIResponse(
  wrapperResponse: string | WrapperResponse,
  modelId: string,
  stream = false
): OpenAIChatCompletionResponse | OpenAIChatCompletionChunk[] {
  const content = extractContent(wrapperResponse);

  const id = `chatcmpl-${Date.now()}`;
  const created = Math.floor(Date.now() / 1000);

  if (stream) {
    return buildStreamChunks(content, id, created, modelId);
  }

  return {
    id,
    object: "chat.completion",
    created,
    model: modelId,
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content,
        },
        finish_reason: "stop",
      },
    ],
    usage: {
      prompt_tokens: estimateTokens(content) * 2,
      completion_tokens: estimateTokens(content),
      total_tokens: estimateTokens(content) * 3,
    },
  };
}

function messagesToPrompt(messages: OpenAIMessage[]): string {
  if (!Array.isArray(messages) || messages.length === 0) return "";

  return messages
    .map((msg) => {
      const role = msg.role === "user" ? "Usuario" : msg.role === "assistant" ? "Asistente" : "Sistema";
      const content = typeof msg.content === "string" ? msg.content : extractMultipartContent(msg.content);
      return `${role}: ${content}`;
    })
    .join("\n\n");
}

function extractMultipartContent(contentArray: OpenAIMessage["content"]): string {
  if (!Array.isArray(contentArray)) return String(contentArray);
  return (contentArray as OpenAIContentPart[])
    .filter((c) => c.type === "text")
    .map((c) => c.text)
    .join(" ");
}

function resolveProvider(modelId: string): string {
  if (modelId.startsWith("gemini") || modelId.startsWith("gemma")) {
    if (modelId.includes("image")) return "genai";
    return "vertex";
  }
  if (modelId.startsWith("llama") || modelId.startsWith("meta-llama") || modelId.startsWith("openai/gpt-oss")) {
    return "groq";
  }
  return "vertex";
}

function extractContent(response: string | WrapperResponse): string {
  if (typeof response === "string") return response;
  return (
    response?.data ??
    response?.result ??
    response?.content ??
    response?.response ??
    response?.text ??
    JSON.stringify(response)
  );
}

function estimateTokens(text: string | undefined): number {
  return Math.ceil((text?.length ?? 0) / 4);
}

export function buildStreamChunks(
  content: string,
  id: string,
  created: number,
  modelId: string
): OpenAIChatCompletionChunk[] {
  const chunks: OpenAIChatCompletionChunk[] = [];
  const words = content.split(" ");

  chunks.push({
    id,
    object: "chat.completion.chunk",
    created,
    model: modelId,
    choices: [
      {
        index: 0,
        delta: { role: "assistant", content: "" },
        finish_reason: null,
      },
    ],
  });

  for (const word of words) {
    chunks.push({
      id,
      object: "chat.completion.chunk",
      created,
      model: modelId,
      choices: [
        {
          index: 0,
          delta: { content: word + " " },
          finish_reason: null,
        },
      ],
    });
  }

  chunks.push({
    id,
    object: "chat.completion.chunk",
    created,
    model: modelId,
    choices: [
      {
        index: 0,
        delta: {},
        finish_reason: "stop",
      },
    ],
  });

  return chunks;
}