import type { OpenAIMessage, OpenAIToolCall } from "../types.js";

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
  sessionTtlMs: number; // 0 = infinito (solo se limpia manualmente)
  inactiveCleanupMs: number; // tiempo después del cual se limpia si no hay actividad
}

const DEFAULT_CONFIG: SessionStoreConfig = {
  maxIterations: 20, // aumentado para sesiones largas
  sessionTtlMs: 0, // 0 = sin límite de tiempo
  inactiveCleanupMs: 30 * 60 * 1000, // 30 min de inactividad = cleanup
};

export class SessionStore {
  private sessions = new Map<string, ChatSession>();
  private config: SessionStoreConfig;
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor(config: Partial<SessionStoreConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    
    // Iniciar cleanup automático cada 5 minutos
    if (this.config.inactiveCleanupMs > 0) {
      this.cleanupInterval = setInterval(() => {
        const cleaned = this.cleanup();
        if (cleaned > 0) {
          console.log(`[SessionStore] Cleaned ${cleaned} inactive sessions`);
        }
      }, 5 * 60 * 1000);
    }
  }

  /**
   * Crea una nueva sesión o retorna la existente
   */
  getOrCreate(sessionId: string | undefined, model: string): ChatSession {
    if (sessionId && this.sessions.has(sessionId)) {
      const session = this.sessions.get(sessionId)!;
      
      // Verificar si expiró (solo si TTL > 0)
      if (this.config.sessionTtlMs > 0) {
        if (Date.now() - session.updatedAt > this.config.sessionTtlMs) {
          this.sessions.delete(sessionId);
          return this.createNewSession(model);
        }
      }
      
      return session;
    }

    return this.createNewSession(model);
  }

  private createNewSession(model: string): ChatSession {
    const id = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const session: ChatSession = {
      id,
      model,
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      iterations: 0,
    };
    this.sessions.set(id, session);
    return session;
  }

  /**
   * Actualiza una sesión con nuevos mensajes
   */
  update(sessionId: string, messages: OpenAIMessage[], tools?: unknown[]): ChatSession | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;

    session.messages = messages;
    session.updatedAt = Date.now();
    
    if (tools) {
      session.tools = tools;
    }

    return session;
  }

  /**
   * Incrementa el contador de iteraciones
   */
  incrementIterations(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    session.iterations += 1;
    return session.iterations <= this.config.maxIterations;
  }

  /**
   * Obtiene una sesión por ID
   */
  get(sessionId: string): ChatSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Elimina una sesión
   */
  delete(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  /**
   * Serializa una sesión para guardado externo (compact)
   */
  exportSession(sessionId: string): string | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    
    return JSON.stringify({
      id: session.id,
      model: session.model,
      messages: session.messages,
      tools: session.tools,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      iterations: session.iterations,
      metadata: session.metadata,
    });
  }

  /**
   * Importa una sesión desde JSON (para restaurar)
   */
  importSession(json: string): ChatSession | null {
    try {
      const data = JSON.parse(json) as ChatSession;
      
      // Validar que tenga los campos mínimos
      if (!data.id || !data.model || !Array.isArray(data.messages)) {
        return null;
      }

      // Crear nueva sesión con los datos importados
      const session: ChatSession = {
        id: data.id,
        model: data.model,
        messages: data.messages,
        tools: data.tools,
        createdAt: data.createdAt ?? Date.now(),
        updatedAt: Date.now(),
        iterations: data.iterations ?? 0,
        metadata: data.metadata,
      };

      this.sessions.set(session.id, session);
      return session;
    } catch {
      return null;
    }
  }

  /**
   * Obtiene todas las sesiones activas
   */
  getAll(): ChatSession[] {
    return Array.from(this.sessions.values());
  }

  /**
   * Limpia sesiones inactivas (para llamado periódico)
   * @returns número de sesiones limpiadas
   */
  cleanup(): number {
    if (this.config.inactiveCleanupMs <= 0) return 0;
    
    const now = Date.now();
    let cleaned = 0;

    for (const [id, session] of this.sessions) {
      if (now - session.updatedAt > this.config.inactiveCleanupMs) {
        this.sessions.delete(id);
        cleaned++;
      }
    }

    return cleaned;
  }

  /**
   * Detiene el cleanup automático
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Obtiene estadísticas de sesiones
   */
  getStats(): { active: number; oldest: number | null; newest: number | null } {
    const sessions = Array.from(this.sessions.values());
    if (sessions.length === 0) {
      return { active: 0, oldest: null, newest: null };
    }

    const timestamps = sessions.map(s => s.updatedAt);
    return {
      active: sessions.length,
      oldest: Math.min(...timestamps),
      newest: Math.max(...timestamps),
    };
  }
}

// Instancia singleton con configuración por defecto
export const sessionStore = new SessionStore();