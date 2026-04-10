import { type ChatSession } from "./store.js";
import type { OpenAIChatCompletionRequest, OpenAIChatCompletionResponse } from "../types.js";
import { type ToolResult } from "./toolExecutor.js";
export interface ChatOptions {
    sessionId?: string;
    maxIterations?: number;
}
export interface ChatResult {
    response: OpenAIChatCompletionResponse;
    sessionId: string;
    requiresToolExecution?: boolean;
    toolResults?: ToolResult[];
}
/**
 * Servicio que maneja el ciclo completo de chat con ejecución de tools.
 * Mantiene el estado de la sesión y ejecuta el loop de tool calls automáticamente.
 */
export declare class ChatService {
    /**
     * Procesa un chat completion request, ejecutando tools automáticamente si es necesario.
     */
    processRequest(body: OpenAIChatCompletionRequest, options?: ChatOptions): Promise<ChatResult>;
    /**
     * Verifica si el último mensaje es un tool result
     */
    private hasToolResultMessage;
    /**
     * Construye el array de mensajes para enviar al wrapper,
     * manteniendo el contexto completo de la sesión.
     */
    private buildContextMessages;
    /**
     * Obtiene una sesión por ID
     */
    getSession(sessionId: string): ChatSession | undefined;
    /**
     * Elimina una sesión
     */
    deleteSession(sessionId: string): boolean;
}
export declare const chatService: ChatService;
//# sourceMappingURL=chatService.d.ts.map