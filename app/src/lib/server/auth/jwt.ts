import { SignJWT, jwtVerify } from "jose";
import { JWT_SECRET } from "$env/static/private";
import { readSessionEpoch } from "./session-epoch";

const secretKey = new TextEncoder().encode(JWT_SECRET);

export async function generateToken(payload) {
  // La época se centraliza aquí para que todo token de sesión (login y
  // configuración) quede atado a la base vigente. Los tokens de recuperación
  // usan generateRecoveryToken y NO llevan esta marca.
  return await new SignJWT({ ...payload, sessionEpoch: readSessionEpoch() })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1d")
    .sign(secretKey);
}

export async function verifyToken(token){
  try{
    const {payload} = await jwtVerify(token, secretKey)
    return payload
  }catch(err){
    return null
  }
}

export async function generateRecoveryToken(userId: string) {
  return await new SignJWT({ sub: userId, purpose: "password-recovery" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(secretKey);
}

export async function verifyRecoveryToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey);
    if (payload.purpose !== "password-recovery" || typeof payload.sub !== "string") {
      return null;
    }
    return payload.sub;
  } catch {
    return null;
  }
}
