import { runUploadLast } from "./lib/flows";

export default async function Command() {
  await runUploadLast();
}
