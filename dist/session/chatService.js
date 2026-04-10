import { sessionStore } from "./store.js";
import { toWrapperRequest, toOpenAIResponse } from "../utils/translator.js";
import { callWrapper, WrapperError } from "../utils/wrapperClient.js";
import { logger } from "../utils/logger.js";
import { extractToolCalls } from "../utils/translator.js";
import { toolExecutor } from "./toolExecutor.js";
// Tools que se ejecutan localmente en el servidor
const LOCAL_TOOLS = {
    "Read": true,
    "write": true,
    "glob": true,
    "grep": true,
    "bash": true,
    "edit": true,
    "TodoWrite": true,
};
/**
 * Servicio que maneja el ciclo completo de chat con ejecución de tools.
 * Mantiene el estado de la sesión y ejecuta el loop de tool calls automáticamente.
 */
export class ChatService {
    /**
     * Procesa un chat completion request, ejecutando tools automáticamente si es necesario.
     */
    async processRequest(body, options = {}) {
        const { sessionId, maxIterations = 10 } = options;
        const { model, messages, tools, stream = false } = body;
        // Obtener o crear sesión
        const session = sessionStore.getOrCreate(sessionId, model);
        logger.debug(`Session ${session.id}: processing request`);
        // Determinar si es una continuación (con tool_result) o una nueva sesión
        const isContinuation = this.hasToolResultMessage(messages);
        if (isContinuation) {
            // Agregar el tool result a la sesión existente
            const lastMessage = messages[messages.length - 1];
            session.messages.push(lastMessage);
            session.updatedAt = Date.now();
        }
        else {
            // Es una nueva sesión - guardar los mensajes iniciales
            session.messages = [...messages];
            session.tools = tools;
        }
        // Verificar límite de iteraciones
        const canContinue = sessionStore.incrementIterations(session.id);
        if (!canContinue) {
            logger.warn(`Session ${session.id}: max iterations reached`);
            throw new Error("Maximum tool execution iterations reached");
        }
        // Construir el request para el wrapper
        const wrapperBody = toWrapperRequest({
            ...body,
            messages: this.buildContextMessages(session),
        });
        logger.debug(`Session ${session.id}: calling wrapper`);
        try {
            const wrapperResponse = await callWrapper(wrapperBody);
            const wrapperContent = typeof wrapperResponse === "string"
                ? wrapperResponse
                : wrapperResponse.data ?? wrapperResponse.result ?? JSON.stringify(wrapperResponse);
            // Extraer tool calls de la respuesta
            const toolCalls = extractToolCalls(wrapperContent);
            // Generar respuesta OpenAI
            const rawResponse = toOpenAIResponse(wrapperContent, model, stream);
            // Handle streaming - returns array of chunks, not single response object
            if (stream) {
                // For streaming, return the chunks array directly
                // The route handler will convert to SSE format
                return {
                    response: rawResponse, // This is an array of chunks for streaming
                    sessionId: session.id,
                    requiresToolExecution: false,
                };
            }
            // For non-streaming, rawResponse should be OpenAIChatCompletionResponse
            const openaiResponse = rawResponse;
            // Defensive check - ensure response is valid for non-streaming
            if (!openaiResponse || !openaiResponse.choices || openaiResponse.choices.length === 0) {
                // Try to create a safe response instead of crashing
                logger.warn(`Session ${session.id}: wrapper returned invalid response, creating fallback`);
                const fallbackResponse = {
                    id: `chatcmpl-${Date.now()}`,
                    object: "chat.completion",
                    created: Math.floor(Date.now() / 1000),
                    model: model,
                    choices: [
                        {
                            index: 0,
                            message: {
                                role: "assistant",
                                content: "Lo siento, hubo un problema al procesar la respuesta del modelo. Por favor, intenta de nuevo.",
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
                return {
                    response: fallbackResponse,
                    sessionId: session.id,
                    requiresToolExecution: false,
                };
            }
            if (!stream && toolCalls && toolCalls.length > 0) {
                // Hay tool calls - verificar si son locales o externos
                const localToolCalls = toolCalls.filter(tc => LOCAL_TOOLS[tc.function.name]);
                const externalToolCalls = toolCalls.filter(tc => !LOCAL_TOOLS[tc.function.name]);
                if (localToolCalls.length > 0 && externalToolCalls.length === 0) {
                    // Solo tools locales - ejecutar automáticamente y continuar el loop
                    logger.debug(`Session ${session.id}: executing ${localToolCalls.length} local tools`);
                    const toolResults = await toolExecutor.executeAll(localToolCalls);
                    // Agregar tool_calls del assistant al historial
                    session.messages.push({
                        role: "assistant",
                        content: null,
                        tool_calls: toolCalls,
                    });
                    // Agregar resultados de tools como mensajes
                    for (let i = 0; i < toolResults.length; i++) {
                        const result = toolResults[i];
                        const toolCall = localToolCalls[i];
                        session.messages.push({
                            role: "tool",
                            content: result.success
                                ? result.result
                                : `Error: ${result.error}`,
                            tool_call_id: toolCall.id,
                            name: toolCall.function.name,
                        });
                    }
                    logger.success(`Session ${session.id}: ${localToolCalls.length} tools executed, continuing loop`);
                    // Hacer otra llamada al wrapper con los resultados
                    return this.processRequest({ ...body, messages: this.buildContextMessages(session) }, { sessionId: session.id, maxIterations });
                }
                // Hay tools externos o mixtos - devolver al cliente para ejecución
                session.messages.push({
                    role: "assistant",
                    content: null,
                    tool_calls: toolCalls,
                });
                // Actualizar la respuesta con finish_reason "tool_calls"
                // Defensive: ensure choices exist before accessing
                if (openaiResponse.choices && openaiResponse.choices.length > 0) {
                    openaiResponse.choices[0].finish_reason = "tool_calls";
                }
                logger.success(`Session ${session.id}: returning ${toolCalls.length} tool calls (${localToolCalls.length} local, ${externalToolCalls.length} external)`);
                return {
                    response: openaiResponse,
                    sessionId: session.id,
                    requiresToolExecution: true,
                    toolResults: localToolCalls.length > 0 ? await toolExecutor.executeAll(localToolCalls) : undefined,
                };
            }
            // No hay tool calls - es la respuesta final
            // Agregar respuesta del assistant al historial
            const assistantContent = openaiResponse.choices[0].message.content;
            if (assistantContent === null) {
                logger.warn(`Session ${session.id}: wrapper returned null content`);
            }
            const assistantMessage = {
                role: "assistant",
                content: assistantContent ?? "",
            };
            session.messages.push(assistantMessage);
            logger.success(`Session ${session.id}: completed successfully`);
            return {
                response: openaiResponse,
                sessionId: session.id,
                requiresToolExecution: false,
            };
        }
        catch (err) {
            if (err instanceof WrapperError) {
                throw err;
            }
            throw new Error(`Chat service error: ${err.message}`);
        }
    }
    /**
     * Verifica si el último mensaje es un tool result
     */
    hasToolResultMessage(messages) {
        if (messages.length === 0)
            return false;
        const last = messages[messages.length - 1];
        return last.role === "tool";
    }
    /**
     * Construye el array de mensajes para enviar al wrapper,
     * manteniendo el contexto completo de la sesión.
     */
    buildContextMessages(session) {
        return session.messages.map((msg) => {
            // El wrapper espera el formato de texto, no el formato OpenAI completo
            if (msg.role === "tool") {
                return {
                    role: msg.role,
                    content: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content),
                    tool_call_id: msg.tool_call_id,
                    name: msg.name,
                };
            }
            return msg;
        });
    }
    /**
     * Obtiene una sesión por ID
     */
    getSession(sessionId) {
        return sessionStore.get(sessionId);
    }
    /**
     * Elimina una sesión
     */
    deleteSession(sessionId) {
        return sessionStore.delete(sessionId);
    }
}
// Instancia singleton
export const chatService = new ChatService();
//# sourceMappingURL=chatService.js.map