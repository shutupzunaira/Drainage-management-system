import { describe, expect, it } from "vitest";
import { parseScanned } from "./ScanPage";

describe("parseScanned", () => {
  it("reads our QR URL", () => expect(parseScanned("https://aquatrace.vercel.app/log/DR-07")).toBe("DR-07"));
  it("reads a bare ID, any case", () => expect(parseScanned(" mh-102 ")).toBe("MH-102"));
  it("rejects other codes", () => {
    expect(parseScanned("https://example.com/menu")).toBeNull();
    expect(parseScanned("hello")).toBeNull();
  });
});
