import "dotenv/config";
import type { WrapperRequest, WrapperResponse, WrapperError as WrapperErrorType } from "../types.js";

const WRAPPER_BASE_URL = process.env.WRAPPER_BASE_URL;
const WRAPPER_API_KEY = process.env.WRAPPER_API_KEY;

if (!WRAPPER_BASE_URL) {
  console.error("[ERROR] WRAPPER_BASE_URL no está definida en .env");
  process.exit(1);
}

export class WrapperError extends Error implements WrapperErrorType {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "WrapperError";
    this.statusCode = statusCode;
  }
}

export async function callWrapper(body: WrapperRequest): Promise<string | unknown> {
  const url = `${WRAPPER_BASE_URL}/api/v1/consultar`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "API-KEY": WRAPPER_API_KEY ?? "",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new WrapperError(
      `Wrapper respondió ${response.status}: ${errorText}`,
      response.status
    );
  }

  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    const json = await response.json();

    // El wrapper puede devolver la respuesta en diferentes formatos.
    // Logs muestran: { success: true, data: { prompt: "...", output: "..." } }
    // Priorizamos data.output > data.result > data (objeto) > result (root) > data (root)
    const data = json?.data;
    if (data) {
      return data.output ?? data.result ?? data;
    }

    return json?.result ?? json;
  }

  const text = await response.text();
  console.log("[DEBUG] Wrapper response text:", text);
  return text;
}

export async function fetchWrapperModels(): Promise<string[] | null> {
  const url = `${WRAPPER_BASE_URL}/api/v1/modelos`;

  const response = await fetch(url, {
    headers: { "API-KEY": WRAPPER_API_KEY ?? "" },
  });

  if (!response.ok) return null;

  const json = (await response.json()) as { data?: { modelos?: string[] } };
  return json?.data?.modelos ?? null;
}