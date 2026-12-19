import { runCapture } from "./lib/flows";

export default async function Command() {
  await runCapture("fullscreen");
}
