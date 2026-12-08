import { describe, expect, it } from "vitest";
import { loginSchema, logFormSchema, registerSchema, siteFormSchema } from "./schemas";

const blob = new Blob(["x"], { type: "image/jpeg" });
const validLog = {
  colour_abnormal: false,
  smell: true,
  floating_waste: false,
  blockage: false,
  stagnation: false,
  larvae: false,
  ph_value: 7.2,
  turbidity: "Clear" as const,
  remarks: "",
  photo: blob,
  original_size: 1024,
};

describe("register schema", () => {
  const schema = registerSchema(["bmsit.in"]);
  const base = { name: "Ananya Rao", email_id: "a@bmsit.in", password: "abc12345", confirm: "abc12345", accept_privacy: true };
  it("accepts a valid college student", () => expect(schema.safeParse(base).success).toBe(true));
  it("rejects other domains", () => {
    const r = schema.safeParse({ ...base, email_id: "a@gmail.com" });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain("college email");
  });
  it("lower-cases the email", () => expect(schema.parse({ ...base, email_id: "A@BMSIT.IN" }).email_id).toBe("a@bmsit.in"));
  it("needs a letter + digit password of 8+", () => {
    expect(schema.safeParse({ ...base, password: "short1", confirm: "short1" }).success).toBe(false);
    expect(schema.safeParse({ ...base, password: "nonumbers", confirm: "nonumbers" }).success).toBe(false);
  });
  it("requires matching confirmation and privacy", () => {
    expect(schema.safeParse({ ...base, confirm: "different1" }).success).toBe(false);
    expect(schema.safeParse({ ...base, accept_privacy: false }).success).toBe(false);
  });
});

describe("login schema", () => {
  it("requires both fields", () => {
    expect(loginSchema.safeParse({ email_id: "", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email_id: "x@bmsit.in", password: "p" }).success).toBe(true);
  });
});

describe("log form schema (same rules as the API)", () => {
  it("accepts a complete log", () => expect(logFormSchema.safeParse(validLog).success).toBe(true));
  it("requires pH 0–14", () => {
    expect(logFormSchema.safeParse({ ...validLog, ph_value: 15 }).success).toBe(false);
    expect(logFormSchema.safeParse({ ...validLog, ph_value: undefined }).success).toBe(false);
  });
  it("requires turbidity and photo", () => {
    expect(logFormSchema.safeParse({ ...validLog, turbidity: undefined }).success).toBe(false);
    expect(logFormSchema.safeParse({ ...validLog, photo: undefined }).success).toBe(false);
  });
  it("rejects originals over 5 MB", () => {
    expect(logFormSchema.safeParse({ ...validLog, original_size: 5 * 1024 * 1024 + 1 }).success).toBe(false);
  });
  it("remarks are optional but capped at 500", () => {
    expect(logFormSchema.safeParse({ ...validLog, remarks: undefined }).success).toBe(true);
    expect(logFormSchema.safeParse({ ...validLog, remarks: "x".repeat(501) }).success).toBe(false);
  });
});

describe("site schema", () => {
  it("validates type and coordinates", () => {
    const ok = { site_name: "Canteen drain", site_type: "Open drain", location: "Canteen", latitude: 13.13, longitude: 77.56 };
    expect(siteFormSchema.safeParse(ok).success).toBe(true);
    expect(siteFormSchema.safeParse({ ...ok, site_type: "Lake" }).success).toBe(false);
    expect(siteFormSchema.safeParse({ ...ok, latitude: 200 }).success).toBe(false);
  });
});
