import crypto from "node:crypto";
import { readSupabaseApiConfig } from "./supabase-config.mjs";
import { applyCors } from "../src/lib/api-cors.mjs";
import { resolveEyraAiProvider } from "./eyra-ai-provider.mjs";
const uuid = (value) =>
  typeof value === "string" &&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
async function readJson(url, headers, options = {}) {
  const response = await fetch(url, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    ...options,
  });
  if (!response.ok) throw new Error("Service request failed.");
  return response.json();
}
export async function adminOperations(req, res) {
  if (applyCors(req, res, ["GET", "POST"])) return;
  res.setHeader("Cache-Control", "private, no-store");
  if (!["GET", "POST"].includes(req.method))
    return res.status(405).json({ error: "Method not allowed." });
  const config = readSupabaseApiConfig();
  if (!config.hasPublicConfig)
    return res.status(503).json({ error: "Auth configuration unavailable." });
  const authorization = req.headers?.authorization;
  if (typeof authorization !== "string" || !/^Bearer \S+$/.test(authorization))
    return res.status(401).json({ error: "Authentication required." });
  const headers = {
    apikey: config.publicKey,
    authorization,
    "content-type": "application/json",
  };
  try {
    const auth = await fetch(`${config.url}/auth/v1/user`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!auth.ok)
      return res.status(401).json({ error: "Authentication required." });
    const user = await auth.json();
    if (!uuid(user?.id))
      return res.status(401).json({ error: "Authentication required." });
    if (user?.app_metadata?.eylo_role !== "admin")
      return res
        .status(403)
        .json({ error: "Administrator permission required." });
    if (req.method === "POST") {
      const body =
        typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      if (
        !uuid(body?.id) ||
        !["submitted", "triaged", "planned", "closed"].includes(body?.status) ||
        typeof body?.updated_date !== "string" ||
        !Number.isFinite(Date.parse(body.updated_date))
      )
        return res.status(400).json({ error: "Invalid feedback update." });
      const url = new URL(`${config.url}/rest/v1/eylo_feedback`);
      url.searchParams.set("id", `eq.${body.id}`);
      url.searchParams.set("updated_date", `eq.${body.updated_date}`);
      const rows = await readJson(
        url,
        { ...headers, Prefer: "return=representation" },
        { method: "PATCH", body: JSON.stringify({ status: body.status }) },
      );
      if (!rows.length)
        return res
          .status(409)
          .json({ error: "Feedback changed; reload before updating." });
      return res.status(200).json({ feedback: rows[0] });
    }
    const feedback = await readJson(
      `${config.url}/rest/v1/eylo_feedback?select=id,category,body,status,updated_date&order=created_date.desc&limit=100`,
      headers,
    );
    const aiProvider = resolveEyraAiProvider(process.env);
    return res
      .status(200)
      .json({
        configured: {
          auth: true,
          ai: Boolean(['openai', 'gateway'].includes(aiProvider.provider) && aiProvider.apiKey),
          billing: Boolean(process.env.STRIPE_SECRET_KEY),
          meetings: Boolean(process.env.LIVEKIT_API_SECRET),
        },
        feedback,
        note: "Configuration and feedback queue only; not dependency health or release readiness.",
      });
  } catch {
    return res
      .status(503)
      .json({ error: "Administrative service unavailable." });
  }
}
export async function developerRead(req, res) {
  if (applyCors(req, res, ["GET"])) return;
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET")
    return res.status(405).json({ error: "Read-only API." });
  const raw = req.headers?.authorization;
  if (typeof raw !== "string" || !/^Bearer eylo_pat_[a-f0-9]{64}$/.test(raw))
    return res
      .status(401)
      .json({ error: "A personal EYLO API token is required." });
  const config = readSupabaseApiConfig();
  if (!config.hasServerConfig)
    return res.status(503).json({ error: "Developer API is not configured." });
  const resource = req.query?.resource,
    projectId = req.query?.project_id,
    page = String(req.query?.page || "1"),
    limit = String(req.query?.limit || "20");
  if (
    !["projects", "notes"].includes(resource) ||
    !uuid(projectId) ||
    !/^\d{1,3}$/.test(page) ||
    Number(page) < 1 ||
    Number(page) > 100 ||
    !/^\d{1,3}$/.test(limit) ||
    Number(limit) < 1 ||
    Number(limit) > 100
  )
    return res
      .status(400)
      .json({
        error:
          "Choose projects or notes, an authorized project_id and page1–100.",
      });
  const headers = {
    apikey: config.serverKey,
    authorization: `Bearer ${config.serverKey}`,
    "content-type": "application/json",
  };
  try {
    const hash = crypto.createHash("sha256").update(raw.slice(7)).digest("hex");
    const tokens = await readJson(
      `${config.url}/rest/v1/rpc/lookup_developer_token`,
      headers,
      { method: "POST", body: JSON.stringify({ p_token_hash: hash }) },
    );
    if (!Array.isArray(tokens) || tokens.length > 1) throw new Error("Ambiguous token lookup");
    const token = tokens[0];
    if (
      !token || typeof token !== "object" || Array.isArray(token) ||
      !uuid(token.id) ||
      token.revoked_at ||
      typeof token.expires_at !== "string" ||
      !Number.isFinite(Date.parse(token.expires_at)) ||
      Date.parse(token.expires_at) <= Date.now()
    )
      return res
        .status(401)
        .json({ error: "Token expired, revoked or invalid." });
    if (
      !uuid(token.user_id) ||
      !Array.isArray(token.project_ids) || token.project_ids.length > 20 ||
      Array.from(token.project_ids).some(id => !uuid(id)) ||
      new Set(token.project_ids.map(id => id.toLowerCase())).size !== token.project_ids.length ||
      !token.project_ids.includes(projectId)
    )
      return res
        .status(403)
        .json({ error: "Project is outside this token scope." });
    for (const [scope, limit, seconds] of [
      ["minute", 100, 60],
      ["day", 1000, 86400],
    ]) {
      const quota = await readJson(
        `${config.url}/rest/v1/rpc/consume_discovery_rate_limit`,
        headers,
        {
          method: "POST",
          body: JSON.stringify({
            p_subject_hash: crypto
              .createHash("sha256")
              .update(`developer-${scope}:${token.id}`)
              .digest("hex"),
            p_limit: limit,
            p_window_seconds: seconds,
          }),
        },
      );
      if (!Array.isArray(quota) || quota.length !== 1 || typeof quota[0]?.allowed !== "boolean") {
        throw new Error("Invalid quota receipt");
      }
      if (!quota[0].allowed) {
        res.setHeader(
          "Retry-After",
          String(Number.isSafeInteger(quota[0].retry_after_seconds) && quota[0].retry_after_seconds > 0
            ? Math.min(quota[0].retry_after_seconds, 86400) : 60),
        );
        return res
          .status(429)
          .json({ error: "Developer API budget exhausted." });
      }
    }
    const url = new URL(`${config.url}/rest/v1/${resource}`);
    url.searchParams.set("select", "id,user_id,data,updated_date");
    url.searchParams.set("user_id", `eq.${token.user_id}`);
    url.searchParams.set(
      resource === "projects" ? "id" : "data->>project_id",
      `eq.${projectId}`,
    );
    url.searchParams.set("order", "id.asc");
    url.searchParams.set("limit", limit);
    url.searchParams.set("offset", String((Number(page) - 1) * Number(limit)));
    const rows = await readJson(url, headers);
    if (
      !Array.isArray(rows) || rows.length > Number(limit) ||
      Array.from(rows).some(row => !row || typeof row !== "object" || Array.isArray(row)
        || !uuid(row.id) || row.user_id !== token.user_id
        || !row.data || typeof row.data !== "object" || Array.isArray(row.data)
        || (resource === "projects" ? row.id !== projectId : row.data.project_id !== projectId)) ||
      new Set(rows.map(row => row.id.toLowerCase())).size !== rows.length
    )
      throw new Error("Ownership or project scope mismatch");
    if (Buffer.byteLength(JSON.stringify(rows), "utf8") > 3145728)
      return res
        .status(413)
        .json({
          error:
            "Response budget exceeded; request a smaller limit or use an explicit workspace export.",
        });
    return res
      .status(200)
      .json({
        resource,
        project_id: projectId,
        page: Number(page),
        limit: Number(limit),
        records: rows.map(({ user_id: _owner, ...row }) => row),
        read_only: true,
      });
  } catch {
    return res.status(503).json({ error: "Developer API unavailable." });
  }
}
