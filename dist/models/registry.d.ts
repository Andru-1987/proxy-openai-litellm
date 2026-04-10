import type { ModelMeta, OpenAIModelsList } from "../types.js";
export declare const MODELS: Record<string, ModelMeta>;
export declare function getModelsListResponse(): OpenAIModelsList;
export declare function isValidModel(modelId: string): boolean;
export declare function getModelMeta(modelId: string): ModelMeta | null;
//# sourceMappingURL=registry.d.ts.map