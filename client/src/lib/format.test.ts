import test from "node:test";
import assert from "node:assert/strict";

function formatCents(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

test("formats demo metric cents", () => {
  assert.equal(formatCents(2485000), "$24,850");
});
