// Мультикористувацький режим (фаза 4): анонімний uid (заголовок x-user-id)
// визначає простір ключів KV. Запит без валідного uid — "власник" (owner),
// що працює зі старими ключами `jss:*` (зворотна сумісність).

import { kvGetJSON, kvSetJSON, KV_PREFIX } from "@/lib/kv";

const UID_RE = /^[a-zA-Z0-9-]{8,64}$/;
const USERS_KEY = `${KV_PREFIX}users`;
export const MAX_USERS = 200;

// Читає й валідує x-user-id. Невалідний/відсутній заголовок → null (owner).
export function getUid(request: Request): string | null {
  const raw = request.headers.get("x-user-id");
  if (raw && UID_RE.test(raw)) return raw;
  return null;
}

// uid ? "jss:u:{uid}:{suffix}" : "jss:{suffix}" — owner лишається на старих ключах.
export function userKey(uid: string | null, suffix: string): string {
  return uid ? `${KV_PREFIX}u:${uid}:${suffix}` : `${KV_PREFIX}${suffix}`;
}

// Реєструє uid у jss:users (кап MAX_USERS, нові після капу не додаються —
// їхній стан все одно працює, просто крон їх не побачить). No-op для owner
// (null) і при помилці KV (реєстрація не критична).
export async function registerUid(uid: string | null): Promise<void> {
  if (!uid) return;
  try {
    const users = (await kvGetJSON<string[]>(USERS_KEY)) ?? [];
    if (users.includes(uid)) return;
    if (users.length >= MAX_USERS) return;
    users.push(uid);
    await kvSetJSON(USERS_KEY, users);
  } catch {
    // не критично — власний простір користувача все одно працює
  }
}

// Список зареєстрованих uid для крону (без owner — той завжди null окремо).
export async function listUserIds(): Promise<string[]> {
  try {
    return (await kvGetJSON<string[]>(USERS_KEY)) ?? [];
  } catch {
    return [];
  }
}
