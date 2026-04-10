import { Router, type Request, type Response } from "express";
import { getModelsListResponse, isValidModel } from "../models/registry.js";
import { toWrapperRequest, toOpenAIResponse, buildStreamChunks } from "../utils/translator.js";
import { callWrapper, WrapperError } from "../utils/wrapperClient.js";
import { logger } from "../utils/logger.js";
import type { OpenAIChatCompletionRequest, OpenAIErrorResponse, WrapperResponse } from "../types.js";

async function handleChatCompletions(req: Request, res: Response): Promise<void> {
  const body = req.body as OpenAIChatCompletionRequest;
  const { model, messages, stream = false } = body;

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
    logger.debug(`chat/completions → model=${model} stream=${stream}`);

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

      const id = `chatcmpl-${Date.now()}`;
      const created = Math.floor(Date.now() / 1000);
      const chunks = buildStreamChunks(content, id, created, model);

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