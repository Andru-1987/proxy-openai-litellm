import { Router, type Request, type Response } from "express";
import { getModelsListResponse, isValidModel } from "../models/registry.js";
import { chatService } from "../session/chatService.js";
import { sessionStore } from "../session/store.js";
import { buildStreamChunks, extractToolCalls } from "../utils/translator.js";
import { callWrapper, WrapperError } from "../utils/wrapperClient.js";
import { logger } from "../utils/logger.js";
import type { OpenAIChatCompletionRequest, OpenAIErrorResponse, WrapperResponse } from "../types.js";
import { toWrapperRequest, toOpenAIResponse } from "../utils/translator.js";

async function handleChatCompletions(req: Request, res: Response): Promise<void> {
  const body = req.body as OpenAIChatCompletionRequest;
  const { model, messages, stream = false, tools } = body;

  // Obtener session ID del header o query param
  const sessionId = req.headers["x-session-id"] as string | undefined 
    ?? req.query.session_id as string | undefined;

  if (!model) {
    res.status(400).json({
      error: { message: "Missing required field: model", type: "invalid_request_error" },
    } as OpenAIErrorResponse);
    return;
  }

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({
      error: { message: "Missing or empty required field: messages", type: "invalid_request_error" },
    } as OpenAIErrorResponse);
    return;
  }

  if (!isValidModel(model)) {
    res.status(400).json({
      error: {
        message: `Model '${model}' is not supported. Use GET /v1/models to see available models.`,
        type: "invalid_request_error",
        code: "model_not_found",
      },
    } as OpenAIErrorResponse);
    return;
  }

  try {
    logger.debug(`chat/completions → model=${model} stream=${stream} session=${sessionId ?? "new"}`);

    // Si hay tools definidas, usamos el ChatService con sesiones
    if (tools && tools.length > 0) {
      const result = await chatService.processRequest(body, { sessionId });
      
      // Incluir session_id en headers de respuesta
      res.setHeader("X-Session-ID", result.sessionId);
      
      // Incluir en body de respuesta para clientes que no leen headers
      const responseWithSession = {
        ...result.response,
        session_id: result.sessionId,
      };

      if (stream) {
        // Streaming requiere manejo especial
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("Transfer-Encoding", "chunked");

        // Handle streaming response from ChatService (which returns chunks array)
        if (Array.isArray(result.response)) {
          // ChatService already built the chunks for streaming
          for (const chunk of result.response) {
            res.write(`data: ${JSON.stringify(chunk)}\n\n`);
            await sleep(20);
          }
          res.end();
          logger.success(`stream done → model=${model} session=${result.sessionId}`);
          return;
        }

        // Legacy: build chunks from non-streaming response
        // Defensive: ensure choices exist
        const firstChoice = result.response.choices?.[0];
        const content = firstChoice 
          ? (typeof firstChoice.message.content === "string" ? firstChoice.message.content : "")
          : "";
        
        const toolCalls = firstChoice?.message.tool_calls;
        const id = result.response.id;
        const created = result.response.created;
        
        const chunks = buildStreamChunks(content, id, created, model, toolCalls);

        for (const chunk of chunks) {
          res.write(`data: ${JSON.stringify(chunk)}\n\n`);
          await sleep(20);
        }

        res.end();
        logger.success(`stream done → model=${model} session=${result.sessionId}`);
        return;
      }

      logger.success(`completion → model=${model} session=${result.sessionId} tools=${result.requiresToolExecution ? "pending" : "none"}`);
      res.json(responseWithSession);
      return;
    }

    // Sin tools - flujo original directo (sin sesión)
    const wrapperBody = toWrapperRequest(body);
    logger.debug(`wrapper request: ${JSON.stringify(wrapperBody)}`);

    const wrapperResponse = await callWrapper(wrapperBody);
    logger.debug(`wrapper response: ${JSON.stringify(wrapperResponse)}`);

    if (stream) {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("Transfer-Encoding", "chunked");

      const content =
        typeof wrapperResponse === "string"
          ? wrapperResponse
          : (wrapperResponse as unknown as { data?: string; result?: string })?.data ??
            (wrapperResponse as unknown as { data?: string; result?: string })?.result ??
            JSON.stringify(wrapperResponse);

      // Extraer tool_calls del contenido si existen (aunque no haya tools definidas)
      const toolCalls = extractToolCalls(content);

      const id = `chatcmpl-${Date.now()}`;
      const created = Math.floor(Date.now() / 1000);
      const chunks = buildStreamChunks(content, id, created, model, toolCalls ?? undefined);

      for (const chunk of chunks) {
        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
        await sleep(20);
      }

      res.end();
      logger.success(`stream done → model=${model}`);
      return;
    }

    const openaiResponse = toOpenAIResponse(wrapperResponse as string | unknown as WrapperResponse, model);
    const usage = (openaiResponse as { usage?: { total_tokens?: number } }).usage;
    logger.success(`completion → model=${model} tokens≈${usage?.total_tokens}`);
    res.json(openaiResponse);
  } catch (err) {
    if (err instanceof WrapperError) {
      logger.error(`WrapperError ${err.statusCode}: ${err.message}`);
      res.status(err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 502).json({
        error: {
          message: err.message,
          type: "upstream_error",
          code: "wrapper_error",
        },
      } as OpenAIErrorResponse);
      return;
    }

    const error = err as Error;
    logger.error(`Unexpected error: ${error.message}`);
    res.status(500).json({
      error: { message: "Internal server error", type: "api_error" },
    } as OpenAIErrorResponse);
  }
}

export function createProxyRouter() {
  const router = Router();

  // Endpoints de sesión
  router.get("/sessions/:sessionId", (req: Request, res: Response) => {
    const { sessionId } = req.params;
    const session = chatService.getSession(sessionId);
    
    if (!session) {
      res.status(404).json({
        error: { message: `Session '${sessionId}' not found`, type: "invalid_request_error" },
      } as OpenAIErrorResponse);
      return;
    }

    res.json({
      id: session.id,
      model: session.model,
      messages_count: session.messages.length,
      iterations: session.iterations,
      created_at: session.createdAt,
      updated_at: session.updatedAt,
    });
  });

  router.delete("/sessions/:sessionId", (req: Request, res: Response) => {
    const { sessionId } = req.params;
    const deleted = chatService.deleteSession(sessionId);
    
    if (!deleted) {
      res.status(404).json({
        error: { message: `Session '${sessionId}' not found`, type: "invalid_request_error" },
      } as OpenAIErrorResponse);
      return;
    }

    res.json({ success: true, message: `Session ${sessionId} deleted` });
  });

  // Compactar y exportar sesión (para guardar en DB externa o archivo)
  router.post("/sessions/:sessionId/export", (req: Request, res: Response) => {
    const { sessionId } = req.params;
    const json = sessionStore.exportSession(sessionId);
    
    if (!json) {
      res.status(404).json({
        error: { message: `Session '${sessionId}' not found`, type: "invalid_request_error" },
      } as OpenAIErrorResponse);
      return;
    }

    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="session-${sessionId}.json"`);
    res.send(json);
  });

  // Importar sesión desde JSON (para restaurar)
  router.post("/sessions/import", (req: Request, res: Response) => {
    const sessionJson = req.body;
    
    if (!sessionJson || typeof sessionJson !== "string") {
      res.status(400).json({
        error: { message: "Invalid session JSON", type: "invalid_request_error" },
      } as OpenAIErrorResponse);
      return;
    }

    const session = sessionStore.importSession(sessionJson);
    
    if (!session) {
      res.status(400).json({
        error: { message: "Failed to import session: invalid format", type: "invalid_request_error" },
      } as OpenAIErrorResponse);
      return;
    }

    res.json({
      success: true,
      session_id: session.id,
      message: `Session imported successfully`,
    });
  });

  // Listar todas las sesiones activas
  router.get("/sessions", (_req: Request, res: Response) => {
    const sessions = sessionStore.getAll();
    const stats = sessionStore.getStats();
    
    res.json({
      active: sessions.length,
      stats,
      sessions: sessions.map(s => ({
        id: s.id,
        model: s.model,
        messages_count: s.messages.length,
        iterations: s.iterations,
        created_at: new Date(s.createdAt).toISOString(),
        updated_at: new Date(s.updatedAt).toISOString(),
      })),
    });
  });

  router.get("/models", (_req: Request, res: Response) => {
    res.json(getModelsListResponse());
  });

  router.get("/models/:model", (req: Request, res: Response) => {
    const { model } = req.params;
    const list = getModelsListResponse();
    const found = list.data.find((m) => m.id === model);

    if (!found) {
      res.status(404).json({
        error: { message: `Model '${model}' not found`, type: "invalid_request_error", code: "model_not_found" },
      } as OpenAIErrorResponse);
      return;
    }

    res.json(found);
  });

  router.post("/chat/completions", handleChatCompletions);

  router.post("/completions", async (req: Request, res: Response) => {
    const { model, prompt } = req.body;

    if (!model || !prompt) {
      res.status(400).json({
        error: { message: "Missing required fields: model, prompt", type: "invalid_request_error" },
      } as OpenAIErrorResponse);
      return;
    }

    req.body.messages = [{ role: "user", content: prompt }];
    req.body.model = model;

    await handleChatCompletions(req, res);
  });

  return router;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}