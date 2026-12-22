/**
 * Bot API calls that don't send a message. Messages go through Photon in
 * sendTelegram.ts. Errors never include the URL, because it holds the token.
 */
export async function callTelegram<T = unknown>(
  method: string,
  params: Record<string, unknown> = {},
): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(params),
    });
  } catch {
    throw new Error(`Telegram ${method} failed: network error`);
  }
  const body = (await response.json().catch(() => null)) as {
    ok: boolean;
    result?: T;
    error_code?: number;
    description?: string;
  } | null;
  if (!body?.ok) {
    throw new Error(
      `Telegram ${method} failed: ${body?.error_code ?? response.status} ${body?.description ?? ""}`.trim(),
    );
  }
  return body.result as T;
}

/** Profile photos can only be sent as a new file, never by URL. */
export async function uploadBotPhoto(photo: Blob): Promise<void> {
  const form = new FormData();
  form.set("photo", JSON.stringify({ type: "static", photo: "attach://file" }));
  form.set("file", photo, "bot.jpg");
  let response: Response;
  try {
    response = await fetch(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/setMyProfilePhoto`,
      { method: "POST", body: form },
    );
  } catch {
    throw new Error("Telegram setMyProfilePhoto failed: network error");
  }
  if (!response.ok) throw new Error(`Telegram setMyProfilePhoto failed: ${response.status}`);
}

/** Downloads a file someone sent the bot. The URL holds the token, so it never leaves here. */
export async function downloadFile(fileId: string): Promise<Uint8Array> {
  const { file_path } = await callTelegram<{ file_path?: string }>("getFile", { file_id: fileId });
  if (!file_path) throw new Error("Telegram has no path for that file");
  let response: Response;
  try {
    response = await fetch(
      `https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${file_path}`,
      { signal: AbortSignal.timeout(20_000) },
    );
  } catch {
    throw new Error("Downloading a file from Telegram failed: network error");
  }
  if (!response.ok) throw new Error(`Downloading a file from Telegram failed: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}
