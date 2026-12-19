import {
  Action,
  ActionPanel,
  Alert,
  Clipboard,
  confirmAlert,
  Grid,
  Icon,
  Keyboard,
  showToast,
  Toast,
} from "@raycast/api";
import fs from "fs";
import path from "path";
import { useCallback, useState } from "react";
import { copyCapture } from "./lib/clipboard";
import { hasCompanion, openInCompanion, CompanionMode } from "./lib/companion";
import { errorMessage } from "./lib/exec";
import { beautifyAndCopy, uploadAndCopyLink } from "./lib/flows";
import { recognizeText } from "./lib/ocr";
import { Capture, captureDir, formatSize, listCaptures } from "./lib/storage";
import { uploadConfigured } from "./lib/upload";

type Filter = "all" | "image" | "video";

function shortcut(key: Keyboard.KeyEquivalent, shift = false): Keyboard.Shortcut {
  return {
    macOS: { modifiers: shift ? ["cmd", "shift"] : ["cmd"], key },
    Windows: { modifiers: shift ? ["ctrl", "shift"] : ["ctrl"], key },
  };
}

function relativeDay(date: Date) {
  const today = new Date();
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(today) - startOf(date)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "This Week";
  return date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

async function withToast(title: string, fn: () => Promise<string | void>) {
  const toast = await showToast({ style: Toast.Style.Animated, title });
  try {
    const message = await fn();
    toast.style = Toast.Style.Success;
    toast.title = message || "Done";
  } catch (error) {
    toast.style = Toast.Style.Failure;
    toast.title = "Failed";
    toast.message = errorMessage(error);
  }
}

export default function Command() {
  const [filter, setFilter] = useState<Filter>("all");
  const [captures, setCaptures] = useState<Capture[]>(() => listCaptures());
  const refresh = useCallback(() => setCaptures(listCaptures()), []);
  const companion = hasCompanion();

  const visible = captures.filter((c) => filter === "all" || c.kind === filter);
  const sections = new Map<string, Capture[]>();
  for (const c of visible) {
    const key = relativeDay(c.modified);
    sections.set(key, [...(sections.get(key) ?? []), c]);
  }

  function companionAction(mode: CompanionMode, capture: Capture) {
    return withToast("Opening…", async () => {
      openInCompanion(mode, capture.path);
      return "Opened in Shotkit Companion";
    });
  }

  return (
    <Grid
      columns={4}
      aspectRatio="16/9"
      fit={Grid.Fit.Fill}
      inset={Grid.Inset.Zero}
      searchBarPlaceholder="Search captures"
      searchBarAccessory={
        <Grid.Dropdown tooltip="Filter" value={filter} onChange={(v) => setFilter(v as Filter)}>
          <Grid.Dropdown.Item title="All Captures" value="all" />
          <Grid.Dropdown.Item title="Screenshots" value="image" icon={Icon.Image} />
          <Grid.Dropdown.Item title="Recordings" value="video" icon={Icon.Video} />
        </Grid.Dropdown>
      }
    >
      <Grid.EmptyView
        icon={Icon.Camera}
        title="No captures yet"
        description={`Captures are saved in ${captureDir()}`}
      />
      {[...sections.entries()].map(([title, items]) => (
        <Grid.Section key={title} title={title}>
          {items.map((capture) => {
            const isImage = capture.kind === "image";
            const isPng = path.extname(capture.path).toLowerCase() === ".png";
            return (
              <Grid.Item
                key={capture.path}
                content={isImage ? { source: capture.path } : { source: Icon.Video }}
                title={capture.name}
                subtitle={`${capture.modified.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })} · ${formatSize(capture.size)}`}
                keywords={[capture.kind, isImage ? "screenshot" : "recording"]}
                actions={
                  <ActionPanel>
                    <ActionPanel.Section>
                      <Action
                        title={isImage ? "Copy Image" : "Copy File"}
                        icon={Icon.Clipboard}
                        onAction={() =>
                          withToast("Copying…", async () => {
                            await copyCapture(capture.path);
                            return "Copied to clipboard";
                          })
                        }
                      />
                      <Action.Open title="Open" target={capture.path} shortcut={Keyboard.Shortcut.Common.Open} />
                      <Action.ShowInFinder path={capture.path} shortcut={shortcut("f", true)} />
                    </ActionPanel.Section>

                    {isImage && (
                      <ActionPanel.Section title="Edit">
                        {companion && (
                          <Action
                            title="Annotate"
                            icon={Icon.Pencil}
                            shortcut={Keyboard.Shortcut.Common.Edit}
                            onAction={() => companionAction("annotate", capture)}
                          />
                        )}
                        {companion && (
                          <Action
                            title="Pin to Screen"
                            icon={Icon.Pin}
                            shortcut={Keyboard.Shortcut.Common.Pin}
                            onAction={() => companionAction("pin", capture)}
                          />
                        )}
                        {isPng && (
                          <Action
                            title="Beautify"
                            icon={Icon.Wand}
                            shortcut={shortcut("b")}
                            onAction={() =>
                              withToast("Beautifying…", async () => {
                                const out = await beautifyAndCopy(capture.path);
                                refresh();
                                return `Copied ${path.basename(out)}`;
                              })
                            }
                          />
                        )}
                        <Action
                          title="Copy Text (OCR)"
                          icon={Icon.Text}
                          shortcut={shortcut("t", true)}
                          onAction={() =>
                            withToast("Recognising text…", async () => {
                              const text = await recognizeText(capture.path);
                              if (!text) return "No text found";
                              await Clipboard.copy(text);
                              return "Text copied";
                            })
                          }
                        />
                      </ActionPanel.Section>
                    )}

                    <ActionPanel.Section title="Share">
                      {uploadConfigured() && (
                        <Action
                          title="Upload and Copy Link"
                          icon={Icon.Upload}
                          shortcut={shortcut("u")}
                          onAction={() =>
                            withToast("Uploading…", async () => {
                              await uploadAndCopyLink(capture.path);
                              return "Link copied";
                            })
                          }
                        />
                      )}
                      <Action.CopyToClipboard
                        title="Copy Path"
                        content={capture.path}
                        shortcut={Keyboard.Shortcut.Common.CopyPath}
                      />
                    </ActionPanel.Section>

                    <ActionPanel.Section>
                      <Action title="Refresh" icon={Icon.ArrowClockwise} shortcut={shortcut("r")} onAction={refresh} />
                      <Action
                        title="Delete"
                        icon={Icon.Trash}
                        style={Action.Style.Destructive}
                        shortcut={Keyboard.Shortcut.Common.Remove}
                        onAction={async () => {
                          const ok = await confirmAlert({
                            title: "Delete capture?",
                            message: `${capture.name} will be deleted permanently.`,
                            primaryAction: { title: "Delete", style: Alert.ActionStyle.Destructive },
                          });
                          if (!ok) return;
                          fs.rmSync(capture.path, { force: true });
                          refresh();
                        }}
                      />
                    </ActionPanel.Section>
                  </ActionPanel>
                }
              />
            );
          })}
        </Grid.Section>
      ))}
    </Grid>
  );
}
