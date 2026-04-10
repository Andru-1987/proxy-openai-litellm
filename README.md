# proxy-openai-litellm

Proxy local que expone el wrapper interno de Vertex/Groq/GenAI como una API **compatible con OpenAI**, permitiendo usarlo desde **OpenCode** y cualquier herramienta que soporte el estándar `/v1/chat/completions`.

```
OpenCode ──► localhost:8080/v1 ──► [este proxy] ──► wrapper interno ──► Vertex/Groq/GenAI
```

## Arquitectura

```
src/
├── server.ts              # Entry point, Express app + Swagger
├── types.ts              # Tipos TypeScript compartidos
├── models/
│   └── registry.ts        # Catálogo de modelos disponibles
├── routes/
│   └── proxy.ts          # Endpoints OpenAI-compatibles
└── utils/
    ├── translator.ts     # Traduce OpenAI ↔ formato wrapper
    ├── wrapperClient.ts # HTTP client hacia el wrapper interno
    └── logger.ts        # Logger con colores
```

## Requisitos

- [Bun](https://bun.sh) >= 1.0.0
- Acceso al wrapper interno (API-KEY)

## Setup

### 1. Instalar Bun (si no lo tenés)

```bash
# macOS/Linux
curl -fsSL https://bun.sh/install | bash

# Windows (PowerShell)
irm https://bun.sh/install.ps1 | iex
```

### 2. Instalar dependencias

```bash
bun install
```

### 3. Configurar variables de entorno

```bash
cp .env.sample .env
```

Editar `.env` y completar:

```env
WRAPPER_BASE_URL=https://prod-orquestador-iacore-487519182712.us-central1.run.app
WRAPPER_API_KEY=tu-api-key-aqui
WRAPPER_EMAIL=tu-email@lanacion.com.ar
WRAPPER_PROJECT=nombre-de-tu-proyecto
PORT=8080
```

### 4. Levantar el proxy

```bash
# Desarrollo (hot reload)
bun run dev

# Producción (primero build)
bun run build
bun run start
```

### 5. Verificar que funciona

```bash
# Health check
curl http://localhost:8080/health

# Listar modelos
curl http://localhost:8080/v1/models | jq .

# Test de chat
curl http://localhost:8080/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gemini-2.5-flash",
    "messages": [{"role": "user", "content": "¿Cuál es la capital de Francia?"}]
  }'
```

## Documentación API

Una vez levantado el proxy, accedé a:

- **Swagger UI**: http://localhost:8080/api-docs
- **OpenAPI Spec**: http://localhost:8080/api-docs.json

## Docker

### Construir imagen

```bash
docker build -t vertex-openai-proxy .
```

### Con docker-compose

```bash
# Desarrollo (con rebuild automático)
docker-compose up --build

# Producción
docker-compose up --build -d
```

### Variables para docker-compose

Las variables se cargan automáticamente desde `.env`.

### Puertos

| Servicio | Puerto |
|----------|--------|
| Proxy | 8080 |
| Swagger UI | 8080/api-docs |

## Integración con OpenCode

Copiar el `opencode.json` incluido al directorio de tu proyecto (o a `~/.config/opencode/opencode.json` para config global):

```bash
# Config global
cp opencode.json ~/.config/opencode/opencode.json

# O config de proyecto (dentro de tu repo)
cp opencode.json ./opencode.json
```

Luego en OpenCode:

```
/models
```

Aparecerán todos los modelos bajo el provider `vertex-wrapper`.

## Modelos disponibles

| Model ID | Provider | Contexto |
|---|---|---|
| `gemini-2.5-pro` | Vertex | 1M tokens |
| `gemini-2.5-flash` | Vertex | 1M tokens |
| `gemini-2.5-flash-lite` | Vertex | 1M tokens |
| `gemini-2.0-flash` | Vertex | 1M tokens |
| `meta-llama/llama-4-maverick-17b-128e-instruct` | Groq | 131K tokens |
| `llama3-8b-8192` | Groq | 8K tokens |
| `openai/gpt-oss-20b` | Groq | 128K tokens |
| `gemma-3-27b-it` | GenAI | 131K tokens |
| `gemma-3-12b-it` | GenAI | 131K tokens |

## Endpoints

| Método | Endpoint | Descripción |
|---|---|---|
| GET | `/health` | Health check |
| GET | `/v1/models` | Lista de modelos disponibles |
| GET | `/v1/models/:model` | Info de modelo específico |
| POST | `/v1/chat/completions` | Chat completion (soporta streaming SSE) |
| POST | `/v1/completions` | Legacy completion |

## Smoke tests

```bash
# Tests unitarios (sin necesitar el wrapper real)
bun run test

# Tests de integración (necesita el proxy levantado y el wrapper accesible)
RUN_INTEGRATION=true bun run test
```

## Variables de entorno

| Variable | Descripción | Requerida |
|---|---|---|
| `WRAPPER_BASE_URL` | URL base del wrapper interno | ✅ |
| `WRAPPER_API_KEY` | API Key del wrapper (header `API-KEY`) | ✅ |
| `WRAPPER_EMAIL` | Email para permisos del wrapper | ✅ |
| `WRAPPER_PROJECT` | Proyecto para permisos del wrapper | ✅ |
| `PORT` | Puerto del proxy local (default: 8080) | ❌ |
| `DEBUG` | Habilita logs verbose (`true`/`false`) | ❌ |

## Scripts disponibles

| Script | Descripción |
|---|---|
| `bun run dev` | Desarrollo con hot reload |
| `bun run build` | Compilar TypeScript |
| `bun run start` | Ejecutar producción |
| `bun run test` | Ejecutar tests |