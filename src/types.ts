import type { Request, Response, NextFunction } from "express";

export type { Request, Response, NextFunction };

export interface OpenAIMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | OpenAIContentPart[] | null;
  tool_calls?: OpenAIToolCall[];
  tool_call_id?: string;
  name?: string;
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
  tools?: OpenAITool[];
  tool_choice?: string | { type: "function"; function: { name: string } };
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

// ============================================
// Tool Calls - para soporte de funciones/herramientas
// ============================================

export interface OpenAIToolFunction {
  name: string;
  arguments: string; // JSON string con los argumentos
  description?: string;
}

export interface OpenAIToolCall {
  id: string;
  type: "function";
  function: OpenAIToolFunction;
}

export interface OpenAITool {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>; // JSON Schema
  };
}

// Wrapper command - formato que devuelve el wrapper interno
export interface WrapperCommand {
  command: string;
  args?: Record<string, unknown>;
  name?: string;
  arguments?: Record<string, unknown>;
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
  tools?: OpenAITool[];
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