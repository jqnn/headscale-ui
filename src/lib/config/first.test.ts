import { describe, expect, it } from "bun:test";

import { GENERATIONS } from "~/lib/headscale-types";
import { de } from "~/test/setup";
import { readValues, unknownKeys, validate } from "./document";
import { firstConfig } from "./first";
import { needsUpgrade } from "./upgrade";

const answers = {
  serverUrl: "https://headscale.example.com",
  baseDomain: "tailnet.internal",
  port: "8080",
};

describe("firstConfig", () => {
  const text = firstConfig(answers);
  it("works with every version", () => {
    for (const generation of GENERATIONS) {
      expect(validate(text, generation, de), generation).toEqual([]);
      expect(unknownKeys(text, generation), generation).toEqual([]);
      expect(needsUpgrade(text, generation), generation).toBe(false);
    }
  });
  it("contains the answers and lets this interface change the rules", () => {
    const values = readValues(text, "0.29");
    expect(values.server_url?.value).toBe(answers.serverUrl);
    expect(values.listen_addr?.value).toBe("0.0.0.0:8080");
    expect(values["dns.base_domain"]?.value).toBe("tailnet.internal");
    expect(values["policy.mode"]?.value).toBe("database");
    expect(text).not.toContain('""');
  });
  it("cannot be given anything but values", () => {
    const evil = 'x"\npolicy:\n  mode: file';
    const values = readValues(
      firstConfig({ ...answers, baseDomain: evil }),
      "0.30",
    );
    expect(values["dns.base_domain"]?.value).toBe(evil);
    expect(values["policy.mode"]?.value).toBe("database");
  });
});
