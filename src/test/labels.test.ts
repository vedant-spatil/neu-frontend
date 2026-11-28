import { describe, expect, it } from "vitest";
import { cleanText, displayName, partyLabel, ruleLabel } from "../lib/labels";

describe("ruleLabel", () => {
  it("replaces underscores with spaces", () => {
    expect(ruleLabel("R3_fan_in")).toBe("R3 fan in");
    expect(ruleLabel("R7_gather_scatter")).toBe("R7 gather scatter");
  });

  it("leaves a label without underscores unchanged", () => {
    expect(ruleLabel("R1")).toBe("R1");
  });
});

describe("displayName and cleanText", () => {
  it("never shows an underscore or an em dash in a name", () => {
    expect(displayName("report_writer")).toBe("Report writer");
    expect(displayName("sar_critic")).toBe("SAR critic");
    expect(displayName("awaiting_review")).toBe("Awaiting review");
    expect(displayName("from_account")).toBe("From account");
    expect(displayName("a—b")).toBe("A b");
    expect(displayName("LlmError")).toBe("LlmError");
  });

  it("cleans ids and dashes out of free text but keeps party tokens and ranges", () => {
    expect(cleanText("Not completed: flow_tracer: ReadTimeout")).toBe("Not completed: flow tracer: ReadTimeout");
    expect(cleanText("PARTY_001 sent funds — then moved them on 2022‑09‑01.")).toBe(
      "PARTY_001 sent funds, then moved them on 2022-09-01.",
    );
    expect(cleanText("rows 1–10")).toBe("rows 1-10");
    expect(partyLabel("PARTY_007")).toBe("Party 007");
  });
});
