import type { OpenAIChatCompletionRequest, OpenAIChatCompletionResponse, OpenAIChatCompletionChunk, OpenAIToolCall, WrapperRequest, WrapperResponse } from "../types.js";
export declare function toWrapperRequest(openaiBody: OpenAIChatCompletionRequest): WrapperRequest;
export declare function toOpenAIResponse(wrapperResponse: string | WrapperResponse, modelId: string, stream?: boolean): OpenAIChatCompletionResponse | OpenAIChatCompletionChunk[];
export declare function buildStreamChunks(content: string, id: string, created: number, modelId: string, toolCalls?: OpenAIToolCall[]): OpenAIChatCompletionChunk[];
/**
 * Detecta y extrae tool calls desde el contenido del wrapper.
 * El wrapper puede devolver un JSON con: { command: "nombre", args: {...} }
 * Lo convertimos al formato OpenAI: { id, type: "function", function: { name, arguments } }
 */
export declare function extractToolCalls(content: string): OpenAIToolCall[] | null;
//# sourceMappingURL=translator.d.ts.map