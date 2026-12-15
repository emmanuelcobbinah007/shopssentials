import jwt from "jsonwebtoken";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { customerIdFrom, signCustomerToken } from "./customer";

// Made up for the test; not the site's key.
const testKey = ["test", "only", Math.random().toString(36).slice(2)].join("-");
const request = (authorization?: string) => ({
  headers: { get: (name: string) => (name.toLowerCase() === "authorization" ? (authorization ?? null) : null) },
});
const customer = { id: "customer-1", email: "ama@example.com", role: "USER" };

describe("who the Customer is", () => {
  beforeEach(() => {
    process.env.JWT_SECRET = testKey;
  });
  afterEach(() => {
    delete process.env.JWT_SECRET;
  });

  it("is the id in a token this site signed", () => {
    expect(customerIdFrom(request(`Bearer ${signCustomerToken(customer)}`))).toBe("customer-1");
  });

  it("reads older tokens that carry id rather than userId", () => {
    const older = jwt.sign({ id: "customer-2" }, testKey);
    expect(customerIdFrom(request(`Bearer ${older}`))).toBe("customer-2");
  });

  it("is nobody without a token, or with a token signed by any other key", () => {
    expect(customerIdFrom(request())).toBeNull();
    expect(customerIdFrom(request("Basic abc"))).toBeNull();
    const forged = jwt.sign({ userId: "customer-1" }, "fallback-secret");
    expect(customerIdFrom(request(`Bearer ${forged}`))).toBeNull();
  });

  it("is nobody once the token has expired", () => {
    const expired = jwt.sign({ userId: "customer-1" }, testKey, { expiresIn: -10 });
    expect(customerIdFrom(request(`Bearer ${expired}`))).toBeNull();
  });

  it("refuses to sign or check tokens when the site has no key set", () => {
    delete process.env.JWT_SECRET;
    expect(() => signCustomerToken(customer)).toThrow("JWT_SECRET is not set");
    expect(() => customerIdFrom(request("Bearer anything"))).toThrow("JWT_SECRET is not set");
  });
});
