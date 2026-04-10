import type { OpenAIToolCall } from "../types.js";
export interface ToolResult {
    success: boolean;
    result: string;
    error?: string;
}
/**
 * Ejecuta tools localmente en el servidor.
 * Compatible con herramientas de agent coding: read, write, glob, grep, bash, edit
 */
export declare class LocalToolExecutor {
    private basePath;
    constructor(basePath?: string);
    /**
     * Ejecuta un tool call y devuelve el resultado
     */
    execute(toolCall: OpenAIToolCall): Promise<ToolResult>;
    /**
     * Ejecuta múltiples tool calls secuencialmente
     */
    executeAll(toolCalls: OpenAIToolCall[]): Promise<ToolResult[]>;
    private readFile;
    private writeFile;
    /**
     * Implementación simple de glob usando fs nativo
     */
    private glob;
    private globRecursive;
    private walkDir;
    private matchPattern;
    /**
     * Implementación simple de grep usando fs nativo
     */
    private grep;
    private grepRecursive;
    private searchInFile;
    private bash;
    private editFile;
    private todoWrite;
    private resolvePath;
}
export declare const toolExecutor: LocalToolExecutor;
//# sourceMappingURL=toolExecutor.d.ts.map