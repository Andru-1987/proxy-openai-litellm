import express from "express";
import cors from "cors";
import swaggerUi from "swagger-ui-express";
import swaggerJsdoc from "swagger-jsdoc";
import { createProxyRouter } from "./routes/proxy.js";
import { logger } from "./utils/logger.js";
import "dotenv/config";
import { fileURLToPath } from "url";
import { dirname } from "path";
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const swaggerOptions = {
    definition: {
        openapi: "3.0.0",
        info: {
            title: "OpenAI Proxy API",
            version: "1.0.0",
            description: "OpenAI-compatible proxy for Vertex/Groq (La Nacion)",
        },
        servers: [
            {
                url: "http://localhost:8080",
                description: "Local server",
            },
        ],
        paths: {
            "/health": {
                get: {
                    summary: "Health check",
                    description: "Returns the service status",
                    responses: {
                        "200": {
                            description: "Service is healthy",
                            content: {
                                "application/json": {
                                    schema: {
                                        type: "object",
                                        properties: {
                                            status: { type: "string", example: "ok" },
                                            version: { type: "string", example: "1.0.0" },
                                            timestamp: { type: "string", example: "2024-01-01T00:00:00.000Z" },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
            "/v1/models": {
                get: {
                    summary: "List models",
                    description: "Returns a list of available models",
                    responses: {
                        "200": {
                            description: "List of models",
                            content: {
                                "application/json": {
                                    schema: { $ref: "#/components/schemas/ModelsList" },
                                },
                            },
                        },
                    },
                },
            },
            "/v1/models/{model}": {
                get: {
                    summary: "Get model info",
                    description: "Returns information about a specific model",
                    parameters: [
                        {
                            name: "model",
                            in: "path",
                            required: true,
                            schema: { type: "string" },
                            example: "gemini-1.5-pro",
                        },
                    ],
                    responses: {
                        "200": {
                            description: "Model information",
                            content: {
                                "application/json": {
                                    schema: { $ref: "#/components/schemas/Model" },
                                },
                            },
                        },
                        "404": {
                            description: "Model not found",
                            content: {
                                "application/json": {
                                    schema: { $ref: "#/components/schemas/Error" },
                                },
                            },
                        },
                    },
                },
            },
            "/v1/chat/completions": {
                post: {
                    summary: "Chat completion",
                    description: "Creates a chat completion",
                    requestBody: {
                        required: true,
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ChatCompletionRequest" },
                            },
                        },
                    },
                    responses: {
                        "200": {
                            description: "Chat completion response",
                            content: {
                                "application/json": {
                                    schema: { $ref: "#/components/schemas/ChatCompletionResponse" },
                                },
                            },
                        },
                        "400": {
                            description: "Bad request",
                            content: {
                                "application/json": {
                                    schema: { $ref: "#/components/schemas/Error" },
                                },
                            },
                        },
                    },
                },
            },
            "/v1/completions": {
                post: {
                    summary: "Text completion",
                    description: "Creates a text completion",
                    requestBody: {
                        required: true,
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/CompletionRequest" },
                            },
                        },
                    },
                    responses: {
                        "200": {
                            description: "Completion response",
                            content: {
                                "application/json": {
                                    schema: { $ref: "#/components/schemas/CompletionResponse" },
                                },
                            },
                        },
                        "400": {
                            description: "Bad request",
                            content: {
                                "application/json": {
                                    schema: { $ref: "#/components/schemas/Error" },
                                },
                            },
                        },
                    },
                },
            },
        },
        components: {
            schemas: {
                Error: {
                    type: "object",
                    properties: {
                        error: {
                            type: "object",
                            properties: {
                                message: { type: "string" },
                                type: { type: "string" },
                                code: { type: "string" },
                            },
                        },
                    },
                },
                Model: {
                    type: "object",
                    properties: {
                        id: { type: "string", example: "gemini-1.5-pro" },
                        object: { type: "string", example: "model" },
                        created: { type: "integer", example: 1700000000 },
                        owned_by: { type: "string", example: "google" },
                    },
                },
                ModelsList: {
                    type: "object",
                    properties: {
                        object: { type: "string", example: "list" },
                        data: {
                            type: "array",
                            items: { $ref: "#/components/schemas/Model" },
                        },
                    },
                },
                ChatMessage: {
                    type: "object",
                    properties: {
                        role: { type: "string", enum: ["system", "user", "assistant"] },
                        content: { type: "string" },
                    },
                },
                ChatCompletionRequest: {
                    type: "object",
                    required: ["model", "messages"],
                    properties: {
                        model: { type: "string", example: "gemini-1.5-pro" },
                        messages: {
                            type: "array",
                            items: { $ref: "#/components/schemas/ChatMessage" },
                        },
                        temperature: { type: "number", minimum: 0, maximum: 2, default: 0.7 },
                        top_p: { type: "number", minimum: 0, maximum: 1 },
                        max_tokens: { type: "integer", minimum: 1 },
                        stream: { type: "boolean", default: false },
                        stop: {
                            oneOf: [
                                { type: "string" },
                                { type: "array", items: { type: "string" } },
                            ],
                        },
                    },
                    example: {
                        model: "gemini-1.5-pro",
                        messages: [
                            { role: "system", content: "You are a helpful assistant." },
                            { role: "user", content: "Hello!" },
                        ],
                        temperature: 0.7,
                        max_tokens: 1000,
                    },
                },
                ChatCompletionResponse: {
                    type: "object",
                    properties: {
                        id: { type: "string", example: "chatcmpl-abc123" },
                        object: { type: "string", example: "chat.completion" },
                        created: { type: "integer", example: 1700000000 },
                        model: { type: "string", example: "gemini-1.5-pro" },
                        choices: {
                            type: "array",
                            items: {
                                type: "object",
                                properties: {
                                    index: { type: "integer" },
                                    message: { $ref: "#/components/schemas/ChatMessage" },
                                    finish_reason: { type: "string", example: "stop" },
                                },
                            },
                        },
                        usage: {
                            type: "object",
                            properties: {
                                prompt_tokens: { type: "integer" },
                                completion_tokens: { type: "integer" },
                                total_tokens: { type: "integer" },
                            },
                        },
                    },
                },
                CompletionRequest: {
                    type: "object",
                    required: ["model", "prompt"],
                    properties: {
                        model: { type: "string", example: "gemini-1.5-pro" },
                        prompt: { type: "string" },
                        temperature: { type: "number", minimum: 0, maximum: 2, default: 0.7 },
                        max_tokens: { type: "integer", minimum: 1 },
                    },
                    example: {
                        model: "gemini-1.5-pro",
                        prompt: "Write a story",
                        temperature: 0.7,
                        max_tokens: 1000,
                    },
                },
                CompletionResponse: {
                    type: "object",
                    properties: {
                        id: { type: "string", example: "cmpl-abc123" },
                        object: { type: "string", example: "text.completion" },
                        created: { type: "integer", example: 1700000000 },
                        model: { type: "string", example: "gemini-1.5-pro" },
                        choices: {
                            type: "array",
                            items: {
                                type: "object",
                                properties: {
                                    index: { type: "integer" },
                                    text: { type: "string" },
                                    finish_reason: { type: "string", example: "stop" },
                                },
                            },
                        },
                        usage: {
                            type: "object",
                            properties: {
                                prompt_tokens: { type: "integer" },
                                completion_tokens: { type: "integer" },
                                total_tokens: { type: "integer" },
                            },
                        },
                    },
                },
            },
        },
    },
    apis: ["src/*.ts", "src/routes/*.ts"],
};
const swaggerSpec = swaggerJsdoc(swaggerOptions);
const app = express();
const PORT = process.env.PORT || 8080;
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use((req, _res, next) => {
    logger.info(`${req.method} ${req.path}`);
    next();
});
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get("/api-docs.json", (_req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.json(swaggerSpec);
});
app.get("/health", (_req, res) => {
    res.json({ status: "ok", version: "1.0.0", timestamp: new Date().toISOString() });
});
app.use("/v1", createProxyRouter());
app.use((_req, res) => {
    res.status(404).json({ error: { message: "Not found", type: "invalid_request_error" } });
});
app.listen(PORT, () => {
    logger.success(`Vertex Proxy running on http://localhost:${PORT}`);
    logger.info(`OpenAI-compatible endpoint: http://localhost:${PORT}/v1`);
});
//# sourceMappingURL=server.js.map