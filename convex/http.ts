import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { safeEqual } from "./lib/safeEqual";

const http = httpRouter();

// Served at /api/telegram (see convex.config.ts).
http.route({
  path: "/telegram",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
    const received = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
    if (!expected || !received || !safeEqual(received, expected)) {
      return new Response("Unauthorized", { status: 401 });
    }

    let update: unknown;
    try {
      update = await request.json();
    } catch {
      return new Response("Bad request", { status: 400 });
    }
    const updateId = (update as { update_id?: unknown } | null)?.update_id;
    if (typeof updateId !== "number") {
      return new Response("Bad request", { status: 400 });
    }

    await ctx.runMutation(internal.updates.receive, { updateId, update });
    return new Response(null, { status: 200 });
  }),
});

export default http;
