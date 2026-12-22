import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const tripStatus = v.union(
  v.literal("draft"),
  v.literal("active"),
  v.literal("checking"),
  v.literal("alerted"),
  v.literal("safe"),
  v.literal("cancelled"),
);

export const contactStatus = v.union(
  v.literal("invited"),
  v.literal("active"),
  v.literal("stopped"),
  v.literal("blocked"),
);

export default defineSchema({
  users: defineTable({
    telegramUserId: v.string(),
    chatId: v.string(),
    name: v.string(),
    timeZone: v.string(),
    // Missing until they confirm their zone. No trip can be planned before that.
    zoneSetAt: v.optional(v.number()),
    zoneToken: v.optional(v.string()),
    zoneTokenExpiresAt: v.optional(v.number()),
  }).index("by_telegramUserId", ["telegramUserId"])
    .index("by_zoneToken", ["zoneToken"]),

  contacts: defineTable({
    ownerId: v.id("users"),
    telegramUserId: v.optional(v.string()),
    chatId: v.optional(v.string()),
    name: v.optional(v.string()),
    status: contactStatus,
    inviteToken: v.optional(v.string()),
    inviteExpiresAt: v.optional(v.number()),
  })
    .index("by_ownerId_and_status", ["ownerId", "status"])
    .index("by_telegramUserId", ["telegramUserId"])
    .index("by_inviteToken", ["inviteToken"]),

  trips: defineTable({
    userId: v.optional(v.id("users")),
    contactId: v.optional(v.id("contacts")),
    status: tripStatus,
    // Goes up whenever status or dueAt changes. Timers made for an older
    // version do nothing.
    version: v.number(),
    from: v.optional(v.string()),
    to: v.optional(v.string()),
    vehicle: v.optional(v.string()),
    dueAt: v.optional(v.number()),
    graceUntil: v.optional(v.number()),
    extensions: v.number(),
    // The message whose "15 more minutes" button was last used.
    lastExtendMessageId: v.optional(v.number()),
    nudgedAt: v.optional(v.number()),
    alertKind: v.optional(v.union(v.literal("missed"), v.literal("help"))),
    alertedAt: v.optional(v.number()),
    alertCount: v.number(),
    nextAlertAt: v.optional(v.number()),
    acknowledgedAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
    voiceFileId: v.optional(v.string()),
    voiceSentAt: v.optional(v.number()),
    transcript: v.optional(v.string()),
    lastLocation: v.optional(
      v.object({ lat: v.number(), lng: v.number(), at: v.number() }),
    ),
    // The secret link to the page that sends the location.
    locationToken: v.optional(v.string()),
    shareToken: v.string(),
    isDemo: v.boolean(),
    // Set when private details are deleted. The trip page closes at the same time.
    purgedAt: v.optional(v.number()),
  })
    .index("by_status", ["status"])
    .index("by_userId_and_status", ["userId", "status"])
    .index("by_contactId_and_status", ["contactId", "status"])
    .index("by_status_and_dueAt", ["status", "dueAt"])
    .index("by_status_and_graceUntil", ["status", "graceUntil"])
    .index("by_status_and_nextAlertAt", ["status", "nextAlertAt"])
    .index("by_purgedAt_and_endedAt", ["purgedAt", "endedAt"])
    .index("by_shareToken", ["shareToken"])
    .index("by_locationToken", ["locationToken"]),

  // One row per Telegram update, so a redelivered update is handled only once.
  // The payload is cleared as soon as it has been handled.
  updates: defineTable({
    updateId: v.number(),
    receivedAt: v.number(),
    payload: v.optional(v.any()),
  }).index("by_updateId", ["updateId"]),

  // Live sound after a help request. Kept apart from trips so that a write
  // every second can't slow the trip's timers.
  calls: defineTable({
    tripId: v.id("trips"),
    micToken: v.string(),
    listenToken: v.string(),
    nextSeq: v.number(),
    rings: v.number(),
    until: v.optional(v.number()),
    startedAt: v.optional(v.number()),
    lastSoundAt: v.optional(v.number()),
    listenerAt: v.optional(v.number()),
    stoppedAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
  }).index("by_tripId", ["tripId"])
    .index("by_micToken", ["micToken"])
    .index("by_listenToken", ["listenToken"]),

  // One second each, deleted after about a minute.
  sound: defineTable({
    callId: v.id("calls"),
    seq: v.number(),
    bytes: v.bytes(),
    at: v.number(),
  }).index("by_callId_and_seq", ["callId", "seq"])
    .index("by_at", ["at"]),

  outbox: defineTable({
    key: v.string(),
    tripId: v.optional(v.id("trips")),
    chatId: v.string(),
    kind: v.string(),
    // Cleared once the message is sent or given up on.
    payload: v.optional(
      v.object({
        method: v.union(v.literal("sendMessage"), v.literal("sendVoice")),
        params: v.any(),
        // The same words without formatting, in case Telegram refuses it.
        plain: v.optional(v.any()),
      }),
    ),
    status: v.union(
      v.literal("pending"),
      v.literal("sending"),
      v.literal("sent"),
      v.literal("failed"),
    ),
    attempts: v.number(),
    // While "sending", this is when the attempt is assumed lost.
    nextTryAt: v.number(),
    lastError: v.optional(v.string()),
  })
    .index("by_key", ["key"])
    .index("by_tripId", ["tripId"])
    .index("by_status_and_nextTryAt", ["status", "nextTryAt"]),

  events: defineTable({
    tripId: v.id("trips"),
    type: v.string(),
    at: v.number(),
    dueAt: v.optional(v.number()),
  }).index("by_tripId_and_at", ["tripId", "at"]),
});
