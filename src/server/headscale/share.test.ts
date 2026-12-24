import { beforeEach, describe, expect, it } from "bun:test";

import type { Http } from "./http";
import { forgetAnswers, share } from "./share";

let asked = 0;
let answer = () => Promise.resolve(asked);
const request = (() => {
  asked++;
  return answer();
}) as Http;
const { direct, shared } = share(request, "a");

beforeEach(() => {
  asked = 0;
  answer = () => Promise.resolve(asked);
  forgetAnswers();
});

describe("Shared answers", () => {
  it("are for everyone who asks for the same thing", async () => {
    const same = await Promise.all([shared("/x"), shared("/x"), shared("/x")]);
    expect(same).toEqual([1, 1, 1]);
    expect(await shared<number>("/x")).toBe(1);
    expect(await shared<number>("/x", { query: { page: "2" } })).toBe(2);
    expect(await share(request, "b").shared<number>("/x")).toBe(3);
  });

  it("are not used for decisions", async () => {
    await shared("/x");
    expect(await direct<number>("/x")).toBe(2);
  });

  it("end with every change, even while they are still on their way", async () => {
    let arrive = (_: number) => undefined as void;
    answer = () => new Promise((resolve) => (arrive = resolve));
    const before = shared<number>("/x");
    const late = arrive;
    answer = () => Promise.resolve(0);
    await direct("/x", { method: "PATCH" });
    answer = () => Promise.resolve(42);
    expect(await shared<number>("/x")).toBe(42);
    late(7);
    expect(await before).toBe(7);
    expect(await shared<number>("/x")).toBe(42);
  });

  it("do not keep an error", async () => {
    answer = () => Promise.reject(new Error("gone"));
    await expect(shared("/x")).rejects.toThrow("gone");
    answer = () => Promise.resolve(1);
    expect(await shared<number>("/x")).toBe(1);
  });
});
