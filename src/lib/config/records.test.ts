import { describe, expect, it } from "bun:test";

import { de } from "~/test/setup";
import { newRecords, parseRecords, rejectedRecord } from "./records";

const a = { name: "nas.heim.internal", type: "A", value: "100.64.0.2" };

describe("parseRecords", () => {
  it("nimmt jede Schreibweise und ergänzt den Typ", () => {
    expect(
      parseRecords([
        { Name: "nas.heim.internal", Value: "100.64.0.2" },
        { name: "nas.heim.internal", value: "fd7a::2" },
      ]),
    ).toEqual({
      records: [a, { ...a, type: "AAAA", value: "fd7a::2" }],
      unknownFields: [],
    });
  });
  it("nennt Felder, die Headscale nicht kennt", () => {
    expect(parseRecords([{ ...a, ttl: 300 }])).toEqual({
      records: [a],
      unknownFields: ["ttl"],
    });
  });
  it("unterscheidet leer und unbrauchbar", () => {
    expect(parseRecords(undefined)?.records).toEqual([]);
    expect(parseRecords([])?.records).toEqual([]);
    expect(parseRecords(null)).toBeNull();
    expect(parseRecords([null])).toBeNull();
    expect(parseRecords({ name: "x" })).toBeNull();
  });
});

// Abgeglichen mit "headscale check extra-records" aus 0.30.0-beta.1.
describe("rejectedRecord", () => {
  it.each([
    a,
    { ...a, type: "AAAA" },
    { ...a, name: "*.x.y" },
    { ...a, name: "x_1.y" },
    { ...a, name: "-x.y" },
    { ...a, name: "xü.y" },
    { name: "x", type: "AAAA", value: "fd7a::1%eth0" },
  ])("lässt durch: %j", (record) => {
    expect(rejectedRecord(record, de)).toBeNull();
  });
  it.each([
    { ...a, type: "CNAME", value: "a.b" },
    { ...a, value: "a.b" },
    { ...a, value: "" },
    { ...a, name: "" },
    { ...a, name: "x y" },
    { ...a, name: "x..y" },
  ])("beanstandet: %j", (record) => {
    expect(rejectedRecord(record, de)).toBeString();
  });
});

it("newRecords lässt Vorhandenes aus", () => {
  const old = { ...a, type: "CNAME", value: "a.b" };
  const added = { ...a, name: "neu.heim.internal" };
  expect(newRecords([a, old], [{ ...old }, added])).toEqual([added]);
});
