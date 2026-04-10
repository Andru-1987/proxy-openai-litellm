import type { OpenAIMessage } from "../types.js";
export interface ChatSession {
    id: string;
    model: string;
    messages: OpenAIMessage[];
    tools?: unknown[];
    createdAt: number;
    updatedAt: number;
    iterations: number;
    metadata?: Record<string, unknown>;
}
export interface SessionStoreConfig {
    maxIterations: number;
    sessionTtlMs: number;
    inactiveCleanupMs: number;
}
export declare class SessionStore {
    private sessions;
    private config;
    private cleanupInterval;
    constructor(config?: Partial<SessionStoreConfig>);
    /**
     * Crea una nueva sesión o retorna la existente
     */
    getOrCreate(sessionId: string | undefined, model: string): ChatSession;
    private createNewSession;
    /**
     * Actualiza una sesión con nuevos mensajes
     */
    update(sessionId: string, messages: OpenAIMessage[], tools?: unknown[]): ChatSession | null;
    /**
     * Incrementa el contador de iteraciones
     */
    incrementIterations(sessionId: string): boolean;
    /**
     * Obtiene una sesión por ID
     */
    get(sessionId: string): ChatSession | undefined;
    /**
     * Elimina una sesión
     */
    delete(sessionId: string): boolean;
    /**
     * Serializa una sesión para guardado externo (compact)
     */
    exportSession(sessionId: string): string | null;
    /**
     * Importa una sesión desde JSON (para restaurar)
     */
    importSession(json: string): ChatSession | null;
    /**
     * Obtiene todas las sesiones activas
     */
    getAll(): ChatSession[];
    /**
     * Limpia sesiones inactivas (para llamado periódico)
     * @returns número de sesiones limpiadas
     */
    cleanup(): number;
    /**
     * Detiene el cleanup automático
     */
    destroy(): void;
    /**
     * Obtiene estadísticas de sesiones
     */
    getStats(): {
        active: number;
        oldest: number | null;
        newest: number | null;
    };
}
export declare const sessionStore: SessionStore;
//# sourceMappingURL=store.d.ts.map