import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  describeSchedule,
  formatTaxPercent,
  parseTaxPercent,
  planPaymentsWithTax,
  STUDIO_SESSION_SCHEDULE,
} from "../src/lib/payments-schedule";

const session = new Date("2027-03-06T21:00:00Z");

describe("sales tax", () => {
  it("matches Sprout's invoices for a Half Session at 8.25%", () => {
    const priced = planPaymentsWithTax(89_500, 825, STUDIO_SESSION_SCHEDULE, session);
    assert.equal(priced.taxCents, 7_384);
    assert.equal(priced.totalCents, 96_884);
    assert.deepEqual(
      priced.payments.map((p) => [p.kind, p.amountCents]),
      [
        ["retainer", 27_063],
        ["final", 69_821],
      ],
    );
    assert.equal(priced.payments[1]!.dueAt?.toISOString(), session.toISOString());
  });

  it("matches Sprout's invoices for a Full Session at 8.25%", () => {
    const priced = planPaymentsWithTax(125_000, 825, STUDIO_SESSION_SCHEDULE, session);
    assert.deepEqual(
      priced.payments.map((p) => p.amountCents),
      [27_063, 108_250],
    );
    assert.equal(
      priced.payments.reduce((sum, p) => sum + p.amountCents, 0),
      priced.totalCents,
    );
  });

  it("leaves totals alone with no tax", () => {
    const priced = planPaymentsWithTax(125_000, 0, STUDIO_SESSION_SCHEDULE, session);
    assert.equal(priced.totalCents, 125_000);
    assert.equal(priced.taxCents, 0);
  });

  it("parses and shows the tax percent", () => {
    assert.equal(parseTaxPercent("8.25"), 825);
    assert.equal(parseTaxPercent("8.25%"), 825);
    assert.equal(parseTaxPercent(""), 0);
    assert.equal(parseTaxPercent("abc"), null);
    assert.equal(parseTaxPercent("30"), null);
    assert.equal(formatTaxPercent(825), "8.25");
    assert.equal(formatTaxPercent(1000), "10");
    assert.equal(formatTaxPercent(0), "0");
  });

  it("describes a balance due by the session date", () => {
    assert.equal(
      describeSchedule(STUDIO_SESSION_SCHEDULE),
      "$250 retainer, balance due by the session date (can be paid early)",
    );
  });
});
