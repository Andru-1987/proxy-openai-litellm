export const MODELS = {
    "gemini-2.0-flash": {
        provider: "vertex",
        name: "Gemini 2.0 Flash",
        description: "Rápido y eficiente para tareas generales.",
        contextWindow: 1_000_000,
        outputTokens: 8192,
    },
    "gemini-2.5-pro": {
        provider: "vertex",
        name: "Gemini 2.5 Pro",
        description: "Razonamiento avanzado con capacidades multimodales.",
        contextWindow: 1_000_000,
        outputTokens: 65536,
    },
    "gemini-2.5-flash": {
        provider: "vertex",
        name: "Gemini 2.5 Flash",
        description: "Mejor precio/rendimiento con capacidades de razonamiento.",
        contextWindow: 1_000_000,
        outputTokens: 65536,
    },
    "gemini-2.5-flash-lite": {
        provider: "vertex",
        name: "Gemini 2.5 Flash Lite",
        description: "Optimizado para baja latencia. 1M tokens de contexto.",
        contextWindow: 1_000_000,
        outputTokens: 8192,
    },
    "llama3-8b-8192": {
        provider: "groq",
        name: "Llama 3 8B",
        description: "Excelente velocidad y rentabilidad. Ideal para alto volumen.",
        contextWindow: 8192,
        outputTokens: 8192,
    },
    "meta-llama/llama-4-maverick-17b-128e-instruct": {
        provider: "groq",
        name: "Llama 4 Maverick 17B",
        description: "Chat multimodal, visión, código y razonamiento.",
        contextWindow: 131072,
        outputTokens: 8192,
    },
    "openai/gpt-oss-20b": {
        provider: "groq",
        name: "GPT OSS 20B",
        description: "Open weights. Entrenado con RL sobre modelos OpenAI internos.",
        contextWindow: 128000,
        outputTokens: 16384,
    },
    "gemma-3-27b-it": {
        provider: "genai",
        name: "Gemma 3 27B IT",
        description: "Google Gemma 3 27B Instruct.",
        contextWindow: 131072,
        outputTokens: 8192,
    },
    "gemma-3-12b-it": {
        provider: "genai",
        name: "Gemma 3 12B IT",
        description: "Google Gemma 3 12B Instruct.",
        contextWindow: 131072,
        outputTokens: 8192,
    },
};
export function getModelsListResponse() {
    const data = Object.entries(MODELS).map(([id, meta]) => ({
        id,
        object: "model",
        created: Math.floor(Date.now() / 1000),
        owned_by: meta.provider,
        permission: [],
        root: id,
        parent: null,
        description: meta.description,
    }));
    return { object: "list", data };
}
export function isValidModel(modelId) {
    return modelId in MODELS;
}
export function getModelMeta(modelId) {
    return MODELS[modelId] ?? null;
}
//# sourceMappingURL=registry.js.map