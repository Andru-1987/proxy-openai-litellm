import { logger } from "./logger.js";
export function toWrapperRequest(openaiBody) {
    const { model, messages, temperature, max_tokens, top_p, tools } = openaiBody;
    const prompt = messagesToPrompt(messages);
    // Convertir tools de formato OpenAI al formato que espera el wrapper
    const wrapperTools = tools ? convertToolsToWrapper(tools) : undefined;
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
        tools: wrapperTools,
    };
}
export function toOpenAIResponse(wrapperResponse, modelId, stream = false) {
    const content = extractContent(wrapperResponse);
    // Handle empty/undefined content - return a safe response instead of crashing
    if (!content || content === "{}" || content.trim() === "") {
        logger.warn(`Wrapper returned empty content, returning default response`);
        return createEmptyResponse(modelId);
    }
    const toolCalls = extractToolCalls(content); // <-- mover aqui, antes del if(stream)
    const id = `chatcmpl-${Date.now()}`;
    const created = Math.floor(Date.now() / 1000);
    if (stream) {
        return buildStreamChunks(content, id, created, modelId, toolCalls ?? undefined); // <-- pasar toolCalls
    }
    // Si hay tool_calls, devolverlos en lugar del contenido
    if (toolCalls && toolCalls.length > 0) {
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
                        content: null, // Content es null cuando hay tool_calls
                        tool_calls: toolCalls,
                    },
                    finish_reason: "tool_calls",
                },
            ],
            usage: {
                prompt_tokens: estimateTokens(content) * 2,
                completion_tokens: estimateTokens(content),
                total_tokens: estimateTokens(content) * 3,
            },
        };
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
function messagesToPrompt(messages) {
    return messages
        .map((msg) => {
        if (msg.role === "tool") {
            const content = typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);
            return `Tool Result (${msg.tool_call_id ?? "unknown"}): ${content}`;
        }
        const role = msg.role === "user" ? "Usuario"
            : msg.role === "assistant" ? "Asistente"
                : "Sistema";
        // manejo de assistant con tool_calls previos
        if (msg.role === "assistant" && msg.tool_calls?.length) {
            const calls = msg.tool_calls.map(tc => `[llamada a ${tc.function.name}(${tc.function.arguments})]`).join(", ");
            return `${role}: ${calls}`;
        }
        const content = typeof msg.content === "string" ? msg.content : extractMultipartContent(msg.content);
        return `${role}: ${content}`;
    })
        .join("\n\n");
}
function extractMultipartContent(contentArray) {
    if (!Array.isArray(contentArray))
        return String(contentArray);
    return contentArray
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join(" ");
}
function resolveProvider(modelId) {
    if (modelId.startsWith("gemini") || modelId.startsWith("gemma")) {
        if (modelId.includes("image"))
            return "genai";
        return "vertex";
    }
    if (modelId.startsWith("llama") || modelId.startsWith("meta-llama") || modelId.startsWith("openai/gpt-oss")) {
        return "groq";
    }
    return "vertex";
}
function extractContent(response) {
    if (typeof response === "string")
        return response;
    return (response?.data ??
        response?.result ??
        response?.content ??
        response?.response ??
        response?.text ??
        JSON.stringify(response));
}
function estimateTokens(text) {
    return Math.ceil((text?.length ?? 0) / 4);
}
function createEmptyResponse(modelId) {
    const id = `chatcmpl-${Date.now()}`;
    const created = Math.floor(Date.now() / 1000);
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
                    content: "",
                },
                finish_reason: "stop",
            },
        ],
        usage: {
            prompt_tokens: 0,
            completion_tokens: 0,
            total_tokens: 0,
        },
    };
}
export function buildStreamChunks(content, id, created, modelId, toolCalls) {
    const chunks = [];
    // Si hay tool_calls, enviarlos en chunks de streaming
    if (toolCalls && toolCalls.length > 0) {
        // Chunk inicial con role
        chunks.push({
            id,
            object: "chat.completion.chunk",
            created,
            model: modelId,
            choices: [
                {
                    index: 0,
                    delta: { role: "assistant", content: null },
                    finish_reason: null,
                },
            ],
        });
        // Enviar cada tool_call como chunk
        for (const toolCall of toolCalls) {
            chunks.push({
                id,
                object: "chat.completion.chunk",
                created,
                model: modelId,
                choices: [
                    {
                        index: 0,
                        delta: {
                            tool_calls: [
                                {
                                    id: toolCall.id,
                                    type: "function",
                                    function: {
                                        name: toolCall.function.name,
                                        arguments: toolCall.function.arguments,
                                    },
                                },
                            ],
                        },
                        finish_reason: null,
                    },
                ],
            });
        }
        // Chunk final con finish_reason
        chunks.push({
            id,
            object: "chat.completion.chunk",
            created,
            model: modelId,
            choices: [
                {
                    index: 0,
                    delta: {},
                    finish_reason: "tool_calls",
                },
            ],
        });
        return chunks;
    }
    // Streaming normal de texto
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
// ============================================
// Tool Calls - Extracción de commands del wrapper
// ============================================
/**
 * Detecta y extrae tool calls desde el contenido del wrapper.
 * El wrapper puede devolver un JSON con: { command: "nombre", args: {...} }
 * Lo convertimos al formato OpenAI: { id, type: "function", function: { name, arguments } }
 */
export function extractToolCalls(content) {
    if (!content)
        return null;
    // Limpiar el contenido de markdown code blocks si los hay
    const cleanedContent = content
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/```$/g, "")
        .trim();
    // Intentar parsear como JSON
    let parsed;
    try {
        parsed = JSON.parse(cleanedContent);
    }
    catch {
        // No es JSON válido, buscar patrón de command en texto
        return extractToolCallsFromText(content);
    }
    // Caso 1: Es un objeto directo con command
    if (isWrapperCommandObject(parsed)) {
        return [convertWrapperCommandToToolCall(parsed)];
    }
    // Caso 2: Es un array de commands
    if (Array.isArray(parsed)) {
        const toolCalls = [];
        for (const item of parsed) {
            if (isWrapperCommandObject(item)) {
                toolCalls.push(convertWrapperCommandToToolCall(item));
            }
        }
        return toolCalls.length > 0 ? toolCalls : null;
    }
    return null;
}
/**
 * Verifica si el objeto parseado tiene formato de command del wrapper
 */
function isWrapperCommandObject(obj) {
    if (typeof obj !== "object" || obj === null)
        return false;
    const o = obj;
    return typeof o.command === "string" || typeof o.name === "string";
}
/**
 * Convierte el formato del wrapper al formato de tool call de OpenAI
 */
function convertWrapperCommandToToolCall(command) {
    const toolName = command.command || command.name || "unknown_tool";
    const args = command.args || command.arguments || {};
    return {
        id: `call_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        type: "function",
        function: {
            name: toolName,
            arguments: JSON.stringify(args),
        },
    };
}
/**
 * Extrae tool calls de texto plano cuando no es JSON válido
 * Busca patrones como: { "command": "...", "args": {...} }
 */
function extractToolCallsFromText(content) {
    // Buscar objetos JSON embebidos en texto
    const jsonPattern = /\{[^{}]*"command"[^{}]*\}/gi;
    const matches = content.match(jsonPattern);
    if (!matches)
        return null;
    const toolCalls = [];
    for (const match of matches) {
        try {
            const parsed = JSON.parse(match);
            if (isWrapperCommandObject(parsed)) {
                toolCalls.push(convertWrapperCommandToToolCall(parsed));
            }
        }
        catch {
            // Skip invalid JSON
        }
    }
    return toolCalls.length > 0 ? toolCalls : null;
}
// ============================================
// Conversión de tools OpenAI → Wrapper
// ============================================
/**
 * Convierte el formato de tools de OpenAI al formato que espera el wrapper.
 * El wrapper espera un formato más simple.
 */
function convertToolsToWrapper(tools) {
    if (!tools || tools.length === 0)
        return undefined;
    // El wrapper interno espera un formato simplificado de tools
    // Basado en el patrón que usa el wrapper: { command: "...", args: {...} }
    return tools.map((tool) => ({
        type: "function",
        function: {
            name: tool.function.name,
            description: tool.function.description ?? "",
            parameters: tool.function.parameters ?? {},
        },
    }));
}
//# sourceMappingURL=translator.js.map