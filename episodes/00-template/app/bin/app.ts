import { App, type Environment } from "aws-cdk-lib";
import { STACK_NAME } from "../lib/episode.ts";
import { EpisodeStack } from "../lib/stack.ts";

// The account comes from the caller's AWS profile (CDK_DEFAULT_ACCOUNT), never from code:
// this repository is public.
function environment(): Environment {
  const account = process.env.CDK_DEFAULT_ACCOUNT;
  const region = process.env.CDK_DEFAULT_REGION ?? "ap-northeast-1";
  return account ? { account, region } : { region };
}

const app = new App();
new EpisodeStack(app, STACK_NAME, { env: environment() });
