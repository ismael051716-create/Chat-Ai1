import bcrypt from "bcryptjs";
import crypto from "node:crypto";

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });

  if (!process.env.HASH_CREADOR || !process.env.SESSION_SECRET) {
    return res.status(500).json({ error: "Falta configurar el servidor" });
  }

  const clave = req.body?.clave;
  if (typeof clave !== "string" || clave.length === 0 || clave.length > 200) {
    return res.status(400).json({ error: "Falta la clave" });
  }

  const ok = await bcrypt.compare(clave, process.env.HASH_CREADOR);
  if (!ok) return res.status(401).json({ error: "Clave incorrecta" });

  // El token vence en 12 horas y tiene la forma "vencimiento.firma"
  const vence = String(Date.now() + 12 * 60 * 60 * 1000);
  const firma = crypto.createHmac("sha256", process.env.SESSION_SECRET).update(vence).digest("hex");
  res.json({ ok: true, token: `${vence}.${firma}` });
}
