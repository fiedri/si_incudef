import { verifyToken } from "$lib/server/auth/jwt";
import { readSessionEpoch } from "$lib/server/auth/session-epoch";
import { findUserById } from "$lib/server/db/repositories/users.repositories";
import { redirect } from "@sveltejs/kit";

export async function handle({ event, resolve }) {
  const session = event.cookies.get("session");
  if (!session) {
    event.locals.user = null;
    return await resolve(event);
  }

  const payload = await verifyToken(session);
  const hasSessionClaims =
    payload !== null &&
    payload.purpose === undefined &&
    (typeof payload.id === "string" || typeof payload.id === "number") &&
    typeof payload.username === "string" &&
    (payload.role === "administrador" || payload.role === "operador") &&
    typeof payload.mustChangePassword === "boolean" &&
    typeof payload.sessionEpoch === "number" &&
    payload.sessionEpoch === readSessionEpoch();

  const userId = hasSessionClaims && payload ? Number(payload.id) : NaN;
  const dbUser =
    hasSessionClaims && Number.isInteger(userId)
      ? await findUserById(userId)
      : null;

  if (hasSessionClaims && dbUser && dbUser.estado === true) {
    event.locals.user = {
      id: userId,
      username: String(payload?.username),
      role: payload?.role as "administrador" | "operador",
      mustChangePassword: dbUser.mustChangePassword,
      passwordChanged: payload?.passwordChanged === true,
    };
  } else {
    // Token inválido, expirado, de otro propósito o usuario dado de baja.
    event.cookies.delete("session", { path: "/" });
    event.locals.user = null;
  }

  if (event.url.pathname === "/auth/login" && event.locals.user) {
    throw redirect(302, event.locals.user.mustChangePassword ? "/auth/config" : "/app");
  }

  const enApp =
    event.url.pathname === "/app" || event.url.pathname.startsWith("/app/");
  if (event.locals.user?.mustChangePassword && enApp) {
    throw redirect(303, "/auth/config");
  }

  return await resolve(event);
}
