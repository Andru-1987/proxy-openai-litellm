import type { Request, Response, NextFunction } from "express";

export type { Request, Response, NextFunction };

export interface OpenAIMessage {
  role: "system" | "user" | "assistant";
  content: string | OpenAIContentPart[];
}

export interface OpenAIContentPart {
  type: "text";
  text: string;
}

export interface OpenAIChatCompletionRequest {
  model: string;
  messages: OpenAIMessage[];
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  stream?: boolean;
  stop?: string | string[];
}

export interface OpenAIChatCompletionChoice {
  index: number;
  message: OpenAIMessage;
  finish_reason: string;
}

export interface OpenAIUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface OpenAIChatCompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: OpenAIChatCompletionChoice[];
  usage: OpenAIUsage;
}

export interface OpenAIChatCompletionChunk {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: Partial<OpenAIMessage>;
    finish_reason: string | null;
  }>;
}

export interface OpenAIModel {
  id: string;
  object: string;
  created: number;
  owned_by: string;
  permission: unknown[];
  root: string;
  parent: null | string;
  description?: string;
}

export interface OpenAIModelsList {
  object: string;
  data: OpenAIModel[];
}

export interface OpenAICompletionRequest {
  model: string;
  prompt: string;
  temperature?: number;
  max_tokens?: number;
}

export interface OpenAICompletionChoice {
  index: number;
  text: string;
  finish_reason: string;
}

export interface OpenAICompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: OpenAICompletionChoice[];
  usage: OpenAIUsage;
}

export interface OpenAIError {
  message: string;
  type: string;
  code?: string;
}

export interface OpenAIErrorResponse {
  error: OpenAIError;
}

export interface WrapperRequest {
  modelo: string;
  prompt: string;
  provider: string;
  max_tokens: number;
  temperatura: number;
  top_p: number;
  top_k: number;
  think: boolean;
  response_mime_type: string;
  permisos: {
    email?: string;
    proyecto?: string;
  };
}

export interface WrapperResponse {
  data?: string;
  result?: string;
  content?: string;
  response?: string;
  text?: string;
}

export interface ModelMeta {
  provider: string;
  name: string;
  description: string;
  contextWindow: number;
  outputTokens: number;
}

export interface Logger {
  info: (msg: string) => void;
  success: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string) => void;
  debug: (msg: string) => void;
}

export class WrapperError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "WrapperError";
    this.statusCode = statusCode;
  }
}