import { runRecordingToggle } from "./lib/flows";

export default async function Command() {
  await runRecordingToggle("video");
}
