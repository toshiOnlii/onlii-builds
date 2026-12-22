import { Stack, type StackProps, Tags } from "aws-cdk-lib";
import type { Construct } from "constructs";
import { EPISODE } from "./episode.ts";

/**
 * Everything this episode deploys. Start empty and add resources as the episode
 * is built. Deploying costs money and needs approval: this repository only synthesizes.
 */
export class EpisodeStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);
    Tags.of(this).add("project", "onlii-builds");
    Tags.of(this).add("episode", EPISODE);
  }
}
