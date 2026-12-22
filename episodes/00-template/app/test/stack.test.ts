import { App } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import { EPISODE, STACK_NAME } from "../lib/episode.ts";
import { EpisodeStack } from "../lib/stack.ts";
import { health } from "../src/index.ts";

describe(`episode ${EPISODE}`, () => {
  it("synthesizes the stack", () => {
    const stack = new EpisodeStack(new App(), STACK_NAME);
    const template = Template.fromStack(stack);
    expect(template.toJSON()).toBeTypeOf("object");
  });

  it("does not hardcode an AWS account", () => {
    const stack = new EpisodeStack(new App(), STACK_NAME);
    expect(stack.account).toMatch(/^\$\{Token\[/);
  });

  it("answers health", () => {
    expect(health()).toEqual({ status: "ok", episode: EPISODE });
  });
});
