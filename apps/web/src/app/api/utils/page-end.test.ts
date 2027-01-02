import { describe, expect, it } from "vitest";
import { createCanvas } from "@napi-rs/canvas";
import { pageEnd } from "./images";

function page(draw: (ctx: ReturnType<ReturnType<typeof createCanvas>["getContext"]>) => void) {
  const c = createCanvas(1100, 1556);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 1100, 1556);
  ctx.fillStyle = "#123";
  draw(ctx);
  return c.toBuffer("image/png");
}

describe("where a page's text ends", () => {
  it("is measured on the picture, without the page number", async () => {
    const text = page((c) => c.fillRect(100, 100, 700, 678));
    expect(await pageEnd(text)).toBeCloseTo(0.5, 1);
    const numbered = page((c) => {
      c.fillRect(100, 100, 700, 678);
      c.fillRect(540, 1480, 20, 22);
    });
    expect(await pageEnd(numbered)).toBeCloseTo(0.5, 1);
    const full = page((c) => {
      for (let y = 100; y < 1480; y += 40) c.fillRect(100, y, 800, 20);
    });
    expect(await pageEnd(full)).toBeGreaterThan(0.9);
    expect(await pageEnd(page(() => {}))).toBeNull();
  });
});
