// Who the Customer is, from the token login and sign-up hand the browser. Server only.
// Routes ask here and never trust a userId the browser sends: anyone can send any id.
import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";

/** The key tokens are signed with. No fallback: a known key would let anyone make a token. */
export function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return secret;
}

export function signCustomerToken(user: { id: string; email: string; role: string }): string {
  return jwt.sign({ userId: user.id, email: user.email, role: user.role }, jwtSecret(), { expiresIn: "7d" });
}

/** The signed-in Customer's id from "Authorization: Bearer <token>", or null. */
export function customerIdFrom(request: { headers: { get(name: string): string | null } }): string | null {
  const header = request.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!token) return null;
  const secret = jwtSecret();
  try {
    const decoded = jwt.verify(token, secret) as { userId?: string; id?: string };
    // Older tokens carry "id".
    return decoded.userId || decoded.id || null;
  } catch {
    return null;
  }
}

export const signInRequired = () =>
  NextResponse.json({ success: false, error: "Please sign in to continue." }, { status: 401 });
