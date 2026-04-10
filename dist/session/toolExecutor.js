import { readFile, writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import { join, dirname, relative } from "path";
import { spawn } from "child_process";
import { logger } from "../utils/logger.js";
import { readdir } from "fs/promises";
/**
 * Ejecuta tools localmente en el servidor.
 * Compatible con herramientas de agent coding: read, write, glob, grep, bash, edit
 */
export class LocalToolExecutor {
    basePath;
    constructor(basePath = process.cwd()) {
        this.basePath = basePath;
    }
    /**
     * Ejecuta un tool call y devuelve el resultado
     */
    async execute(toolCall) {
        const { name, arguments: argsStr } = toolCall.function;
        let args;
        try {
            args = JSON.parse(argsStr);
        }
        catch {
            return {
                success: false,
                result: "",
                error: "Invalid JSON in arguments",
            };
        }
        logger.debug(`Executing tool: ${name}`);
        try {
            switch (name) {
                case "Read":
                    return await this.readFile(args.filePath);
                case "write":
                    return await this.writeFile(args.filePath, args.content);
                case "glob":
                    return await this.glob(args.pattern);
                case "grep":
                    return await this.grep(args.pattern, args.include);
                case "bash":
                    return await this.bash(args.command);
                case "edit":
                    return await this.editFile(args.filePath, args.oldString, args.newString);
                case "TodoWrite":
                    return this.todoWrite(args.content);
                default:
                    return {
                        success: false,
                        result: "",
                        error: `Unknown tool: ${name}`,
                    };
            }
        }
        catch (err) {
            return {
                success: false,
                result: "",
                error: `${err.name}: ${err.message}`,
            };
        }
    }
    /**
     * Ejecuta múltiples tool calls secuencialmente
     */
    async executeAll(toolCalls) {
        const results = [];
        for (const toolCall of toolCalls) {
            const result = await this.execute(toolCall);
            results.push(result);
            // Si hay error, detener la ejecución
            if (!result.success) {
                logger.warn(`Tool ${toolCall.function.name} failed: ${result.error}`);
                break;
            }
        }
        return results;
    }
    // ============================================
    // Implementaciones de tools
    // ============================================
    async readFile(filePath) {
        const fullPath = this.resolvePath(filePath);
        if (!existsSync(fullPath)) {
            return { success: false, result: "", error: `File not found: ${filePath}` };
        }
        const content = await readFile(fullPath, "utf-8");
        // Limitar output para evitar tokens excesivos
        const truncated = content.length > 15000
            ? content.substring(0, 15000) + "\n... (truncated)"
            : content;
        return { success: true, result: truncated };
    }
    async writeFile(filePath, content) {
        const fullPath = this.resolvePath(filePath);
        const dir = dirname(fullPath);
        // Crear directorio si no existe
        if (!existsSync(dir)) {
            await mkdir(dir, { recursive: true });
        }
        await writeFile(fullPath, content, "utf-8");
        return { success: true, result: `File written: ${filePath}` };
    }
    /**
     * Implementación simple de glob usando fs nativo
     */
    async glob(pattern) {
        try {
            const files = await this.globRecursive(this.basePath, pattern);
            return { success: true, result: files.join("\n") };
        }
        catch (err) {
            return { success: false, result: "", error: err.message };
        }
    }
    async globRecursive(base, pattern) {
        const results = [];
        const parts = pattern.split("/");
        // Extraer la parte de búsqueda
        let searchDir = base;
        let searchPattern = "*";
        if (pattern.startsWith("**")) {
            // Pattern **/*.ext - buscar recursivamente
            searchDir = base;
            searchPattern = parts[parts.length - 1];
        }
        else if (pattern.includes("/")) {
            // Pattern src/*.ts - buscar en directorio específico
            const dirs = pattern.split("/").slice(0, -1);
            searchDir = join(base, ...dirs);
            searchPattern = parts[parts.length - 1];
        }
        else {
            searchPattern = pattern;
        }
        await this.walkDir(searchDir, searchPattern, results);
        return results.map(f => relative(base, f));
    }
    async walkDir(dir, pattern, results) {
        if (!existsSync(dir))
            return;
        const entries = await readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = join(dir, entry.name);
            if (entry.isDirectory()) {
                // Ignorar node_modules y directorios ocultos
                if (!entry.name.startsWith(".") && entry.name !== "node_modules") {
                    await this.walkDir(fullPath, pattern, results);
                }
            }
            else if (entry.isFile()) {
                if (this.matchPattern(entry.name, pattern)) {
                    results.push(fullPath);
                }
            }
        }
    }
    matchPattern(filename, pattern) {
        if (pattern === "*")
            return true;
        if (pattern.startsWith("*.")) {
            const ext = pattern.slice(1);
            return filename.endsWith(ext);
        }
        return filename === pattern;
    }
    /**
     * Implementación simple de grep usando fs nativo
     */
    async grep(pattern, include) {
        try {
            const results = [];
            const filePattern = include ?? "*";
            // Buscar en todos los archivos del proyecto
            await this.grepRecursive(this.basePath, pattern, filePattern, results);
            if (results.length === 0) {
                return { success: true, result: "No matches found" };
            }
            // Limitar resultados
            const truncated = results.length > 50
                ? results.slice(0, 50).join("\n") + "\n... (truncated)"
                : results.join("\n");
            return { success: true, result: truncated };
        }
        catch (err) {
            return { success: false, result: "", error: err.message };
        }
    }
    async grepRecursive(dir, pattern, include, results) {
        if (!existsSync(dir))
            return;
        const entries = await readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = join(dir, entry.name);
            if (entry.isDirectory()) {
                if (!entry.name.startsWith(".") && entry.name !== "node_modules") {
                    await this.grepRecursive(fullPath, pattern, include, results);
                }
            }
            else if (entry.isFile()) {
                if (this.matchPattern(entry.name, include)) {
                    await this.searchInFile(fullPath, pattern, results);
                }
            }
        }
    }
    async searchInFile(filePath, pattern, results) {
        try {
            const content = await readFile(filePath, "utf-8");
            const lines = content.split("\n");
            const regex = new RegExp(pattern, "i");
            for (let i = 0; i < lines.length; i++) {
                if (regex.test(lines[i])) {
                    results.push(`${filePath}:${i + 1}: ${lines[i].substring(0, 100)}`);
                }
            }
        }
        catch {
            // Ignorar archivos que no se pueden leer
        }
    }
    async bash(command) {
        return new Promise((resolve) => {
            const child = spawn(command, [], {
                cwd: this.basePath,
                shell: true,
            });
            let stdout = "";
            let stderr = "";
            child.stdout?.on("data", (data) => {
                stdout += data.toString();
            });
            child.stderr?.on("data", (data) => {
                stderr += data.toString();
            });
            child.on("close", (code) => {
                // Truncar output si es muy largo
                const truncated = stdout.length > 10000
                    ? stdout.substring(0, 10000) + "\n... (truncated)"
                    : stdout;
                if (code === 0) {
                    resolve({ success: true, result: truncated });
                }
                else {
                    resolve({
                        success: false,
                        result: truncated,
                        error: stderr || `Exit code: ${code}`
                    });
                }
            });
            child.on("error", (err) => {
                resolve({ success: false, result: "", error: err.message });
            });
            // Timeout de 30 segundos
            setTimeout(() => {
                child.kill();
                resolve({ success: false, result: "", error: "Command timeout (30s)" });
            }, 30000);
        });
    }
    async editFile(filePath, oldString, newString) {
        const fullPath = this.resolvePath(filePath);
        if (!existsSync(fullPath)) {
            return { success: false, result: "", error: `File not found: ${filePath}` };
        }
        const content = await readFile(fullPath, "utf-8");
        if (!content.includes(oldString)) {
            return { success: false, result: "", error: "String not found in file" };
        }
        const newContent = content.replace(oldString, newString);
        await writeFile(fullPath, newContent, "utf-8");
        return { success: true, result: `File edited: ${filePath}` };
    }
    todoWrite(content) {
        // Simular TodoWrite - en implementación real, usar el tool real
        // Por ahora, simplemente devolvemos success
        return { success: true, result: `Todo written: ${content.substring(0, 100)}...` };
    }
    resolvePath(filePath) {
        // Evitar path traversal
        const resolved = join(this.basePath, filePath);
        if (!resolved.startsWith(this.basePath)) {
            throw new Error("Path traversal not allowed");
        }
        return resolved;
    }
}
// Instancia singleton
export const toolExecutor = new LocalToolExecutor();
//# sourceMappingURL=toolExecutor.js.map