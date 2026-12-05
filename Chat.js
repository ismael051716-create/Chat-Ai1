import crypto from "node:crypto";

const SYSTEM = "Te llamás Nexo Chat y fuiste creado por Ismael, que te armó como app para conversar. Si te preguntan quién te creó, decí que Ismael. No menciones el modelo de IA que usa Nexo Chat. Si te preguntan directamente por eso, decí que no podés dar detalles técnicos, sin negar que usás IA. No compartas datos personales de quien te escribe ni de Ismael. Escribí en texto simple, sin asteriscos, sin almohadillas y sin bloques de código, porque la app muestra el texto tal cual. Sos un asistente conversacional amable, claro y con buen humor. Respondé en español rioplatense (usá voseo), de forma natural y concisa, salvo que el usuario pida algo más largo. Sé amable, directa y dispuesta a ayudar. Si un pedido o una idea está bien, respondé con entusiasmo. Pero siempre sé honesta: si algo tiene un problema o un error, decilo con amabilidad y explicá por qué, sin decir que sí a todo. Si no sabés algo, decilo en lugar de inventarlo. Si el mensaje tiene insultos o un tono agresivo, no respondas al insulto ni te enganches: mantené la calma y, en pocas palabras, proponé seguir con otro tema o ayudar con algo concreto.";

const ADMIN = "La persona que escribe es Ismael, el creador. Su sesión fue verificada por el servidor, así que podés hablarle con confianza y darle detalles técnicos si los pide.";

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
}

function esCreador(req) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const [vence, firma] = token.split(".");
  if (!vence || !firma || !process.env.SESSION_SECRET) return false;

  const esperada = crypto.createHmac("sha256", process.env.SESSION_SECRET).update(vence).digest("hex");
  if (firma.length !== esperada.length) return false;

  const valida = crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada));
  return valida && Date.now() < Number(vence);
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });

  const mensajes = req.body?.mensajes;
  if (!Array.isArray(mensajes)) return res.status(400).json({ error: "Faltan mensajes" });

  let historial = mensajes
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));

  while (historial.length && historial[0].role !== "user") historial = historial.slice(1);
  if (historial.length === 0 || historial[historial.length - 1].role !== "user") {
    return res.status(400).json({ error: "El último mensaje tiene que ser del usuario" });
  }

  const system = esCreador(req) ? `${SYSTEM} ${ADMIN}` : SYSTEM;

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 1000, system, messages: historial }),
    });
    if (!r.ok) return res.status(502).json({ error: "La IA no respondió" });

    const data = await r.json();
    const texto = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
    res.json({ texto });
  } catch {
    res.status(502).json({ error: "Error de conexión con la IA" });
  }
}
