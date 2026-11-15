import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { serve } from "inngest/node";
import { telemetryIngestEnabled } from '../../../lib/bot-trading/telemetry-policy.ts';
import { handleTelemetry } from './telemetry.ts';
import { inngest, resolveInngestAppId } from "../../../lib/inngest/client.ts";
import {
    normalizeInngestScope,
    resolveInngestFunctions,
    type InngestServeScope,
} from "../../../lib/inngest/registry.ts";

export interface InngestWorkerConfig {
    port: number;
    appId: string;
    scope: InngestServeScope;
    functionIds: string[];
    signingKey?: string;
    signingKeyFallback?: string;
    nodeEnv: string;
    allowUnsignedInngest: boolean;
    telemetryEnabled: boolean;
}

export function resolveWorkerConfig(env: NodeJS.ProcessEnv = process.env): InngestWorkerConfig {
    const port = Number(env.PORT || 8080);
    const appId = resolveInngestAppId(env);
    const scope = normalizeInngestScope(env.INNGEST_SERVE_SCOPE);
    const functions = resolveInngestFunctions(scope, env);
    const functionIds = functions.map((fn) => fn.id(appId));
    const signingKey = env.INNGEST_SIGNING_KEY?.trim() || undefined;
    const signingKeyFallback = env.INNGEST_SIGNING_KEY_FALLBACK?.trim() || undefined;
    const nodeEnv = env.NODE_ENV || "development";
    const allowUnsignedInngest = /^(1|true|yes)$/i.test(env.ALLOW_UNSIGNED_INNGEST ?? "");

    return {
        port,
        appId,
        scope,
        functionIds,
        signingKey,
        signingKeyFallback,
        nodeEnv,
        allowUnsignedInngest,
        telemetryEnabled: telemetryIngestEnabled(env),
    };
}

export function assertProductionSigningConfig(config: InngestWorkerConfig): void {
    if (config.nodeEnv === "production" && !config.signingKey && !config.allowUnsignedInngest) {
        throw new Error(
            "[inngest-worker] INNGEST_SIGNING_KEY is required when NODE_ENV=production. " +
            "Configure INNGEST_SIGNING_KEY on the Cloud Run service before starting.",
        );
    }
}

export function createInngestWorkerServer(env: NodeJS.ProcessEnv = process.env) {
    const config = resolveWorkerConfig(env);
    const functions = resolveInngestFunctions(config.scope, env);

    const inngestHandler = serve({
        client: inngest,
        functions,
        signingKey: config.signingKey,
        signingKeyFallback: config.signingKeyFallback,
        servePath: "/api/inngest",
    });

    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
        try {
            const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

            if (req.method === "GET" && (url.pathname === "/health" || url.pathname === "/health/live")) {
                res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
                res.end(
                    JSON.stringify({
                        status: "ok",
                        service: "inngest-worker",
                        appId: config.appId,
                        scope: config.scope,
                        functionCount: config.functionIds.length,
                        functions: config.functionIds,
                        signingConfigured: Boolean(config.signingKey),
                        telemetryEnabled: config.telemetryEnabled,
                        time: new Date().toISOString(),
                    }),
                );
                return;
            }

            if (config.telemetryEnabled && url.pathname === '/api/webhooks/bot/telemetry') {
                await handleTelemetry(req, res, env.BOT_API_KEY);
                return;
            }

            if (url.pathname === "/api/inngest" || url.pathname === "/api/inngest/") {
                if (req.method === "GET" || req.method === "POST" || req.method === "PUT") {
                    await inngestHandler(req, res);
                    return;
                }
                res.writeHead(405, { "Content-Type": "application/json; charset=utf-8" });
                res.end(JSON.stringify({ error: "Method not allowed" }));
                return;
            }

            res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ error: "Not found" }));
        } catch (error) {
            console.error("[inngest-worker] Unhandled request error:", error);
            if (!res.headersSent) {
                res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
            }
            if (!res.writableEnded) {
                res.end(JSON.stringify({ error: "Internal server error" }));
            }
        }
    });

    return { server, config };
}

export async function runCli(argv: string[] = process.argv, env: NodeJS.ProcessEnv = process.env): Promise<void> {
    const isCheckOnly = argv.includes("--check");
    const { server, config } = createInngestWorkerServer(env);

    if (config.functionIds.length === 0) {
        // Syncing an app with zero functions makes Inngest archive every
        // function under this App ID — never boot in that state.
        throw new Error(
            `[inngest-worker] 0 functions registered (INNGEST_SERVE_SCOPE=${config.scope}); refusing to start`,
        );
    }

    if (isCheckOnly) {
        console.log(
            `[inngest-worker] check ok: appId=${config.appId} scope=${config.scope} functions=${config.functionIds.join(",")}`,
        );
        return;
    }

    assertProductionSigningConfig(config);

    await new Promise<void>((resolveListen, rejectListen) => {
        server.once("error", rejectListen);
        server.listen(config.port, "0.0.0.0", () => {
            server.removeListener("error", rejectListen);
            resolveListen();
        });
    });

    console.log(
        `[inngest-worker] listening on port ${config.port} (appId=${config.appId}, scope=${config.scope}, functions=${config.functionIds.length})`,
    );

    const shutdown = (signal: string) => {
        console.log(`[inngest-worker] ${signal} received, draining in-flight requests...`);
        server.close((err) => {
            if (err) {
                console.error("[inngest-worker] error closing HTTP server:", err);
                process.exit(1);
            }
            process.exit(0);
        });
    };

    process.once("SIGTERM", () => shutdown("SIGTERM"));
    process.once("SIGINT", () => shutdown("SIGINT"));
}

const isMain = Boolean(
    process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url),
);

if (isMain) {
    runCli().catch((error) => {
        console.error("[inngest-worker] Fatal startup error:", error);
        process.exit(1);
    });
}

