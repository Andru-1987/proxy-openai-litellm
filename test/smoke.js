/**
 * Smoke test — verifica que el proxy responde correctamente.
 * Uso: node test/smoke.js
 *
 * NO requiere que el wrapper real esté disponible si usás MOCK_MODE=true
 */

const BASE_URL = process.env.PROXY_URL || "http://localhost:8080";

async function run() {
  console.log(`\n🧪 Smoke test → ${BASE_URL}\n`);
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✅ ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ ${name}: ${err.message}`);
      failed++;
    }
  }

  // ── Health check ──────────────────────────────────────────
  await test("GET /health → 200", async () => {
    const res = await fetch(`${BASE_URL}/health`);
    if (!res.ok) throw new Error(`Status ${res.status}`);
    const body = await res.json();
    if (body.status !== "ok") throw new Error("status != ok");
  });

  // ── Models list ───────────────────────────────────────────
  await test("GET /v1/models → lista modelos", async () => {
    const res = await fetch(`${BASE_URL}/v1/models`);
    if (!res.ok) throw new Error(`Status ${res.status}`);
    const body = await res.json();
    if (!Array.isArray(body.data)) throw new Error("body.data no es array");
    if (body.data.length === 0) throw new Error("lista vacía");
    console.log(`       → ${body.data.length} modelos encontrados`);
  });

  // ── Model inválido ────────────────────────────────────────
  await test("POST /v1/chat/completions con modelo inválido → 400", async () => {
    const res = await fetch(`${BASE_URL}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "modelo-que-no-existe", messages: [{ role: "user", content: "hola" }] }),
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
  });

  // ── Chat completion real (requiere proxy levantado + wrapper accesible) ─────
  if (process.env.RUN_INTEGRATION === "true") {
    await test("POST /v1/chat/completions → respuesta válida", async () => {
      const res = await fetch(`${BASE_URL}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gemini-2.0-flash",
          messages: [{ role: "user", content: "¿Cuál es la capital de Francia? Responde en una sola palabra." }],
          max_tokens: 50,
        }),
      });
      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Status ${res.status}: ${err}`);
      }
      const body = await res.json();
      if (!body.choices?.[0]?.message?.content) throw new Error("Sin content en respuesta");
      console.log(`       → "${body.choices[0].message.content.trim()}"`);
    });
  } else {
    console.log("  ⏭️  Integration test omitido (RUN_INTEGRATION=true para ejecutar)");
  }

  console.log(`\n${passed + failed} tests: ${passed} ✅  ${failed} ❌\n`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error("Test runner falló:", err);
  process.exit(1);
});
