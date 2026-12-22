import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("catch missed timers and messages", { minutes: 1 }, internal.timers.sweep, {});

export default crons;
