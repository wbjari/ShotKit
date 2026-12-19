import { runCompanionOnLast } from "./lib/flows";

export default async function Command() {
  await runCompanionOnLast("annotate");
}
