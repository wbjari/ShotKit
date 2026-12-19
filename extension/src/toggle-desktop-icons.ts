import { closeMainWindow, showHUD } from "@raycast/api";
import { errorMessage } from "./lib/exec";
import { toggleDesktopIcons } from "./lib/desktop";

export default async function Command() {
  await closeMainWindow();
  try {
    const hidden = await toggleDesktopIcons();
    await showHUD(hidden ? "🙈 Desktop icons hidden" : "👀 Desktop icons visible");
  } catch (error) {
    await showHUD(`❌ ${errorMessage(error)}`);
  }
}
