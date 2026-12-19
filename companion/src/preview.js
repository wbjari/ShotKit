// Floating "quick access" preview shown after a capture.
(() => {
  const { invoke } = window.__TAURI__.core;
  const appWindow = window.__TAURI__.window.getCurrentWindow();
  const card = document.getElementById("card");
  const I = window.ICONS;
  const AUTO_CLOSE_MS = 10_000;
  let file = "";

  const label = (icon, text) => `${icon}<span>${text}</span>`;
  document.getElementById("copy").innerHTML = label(I.copy, "Copy");
  document.getElementById("annotate").innerHTML = label(I.edit, "Annotate");
  document.getElementById("pin").innerHTML = label(I.pin, "Pin");
  document.getElementById("reveal").innerHTML = label(I.folder, "Show");
  document.getElementById("close").innerHTML = I.close;
  document.getElementById("trash").innerHTML = I.trash;

  let timer;
  const armTimer = () => {
    clearTimeout(timer);
    timer = setTimeout(dismiss, AUTO_CLOSE_MS);
  };
  card.addEventListener("mouseenter", () => clearTimeout(timer));
  card.addEventListener("mouseleave", armTimer);

  async function dismiss() {
    card.classList.add("closing");
    setTimeout(() => appWindow.close(), 180);
  }

  async function act(fn) {
    try {
      await fn();
    } catch (e) {
      console.error(e);
    }
  }

  document.getElementById("copy").onclick = () =>
    act(async () => {
      await invoke("copy_image_file", { path: file });
      dismiss();
    });
  document.getElementById("annotate").onclick = () =>
    act(async () => {
      await invoke("open_mode", { mode: "annotate", path: file });
      dismiss();
    });
  document.getElementById("pin").onclick = () =>
    act(async () => {
      await invoke("open_mode", { mode: "pin", path: file });
      dismiss();
    });
  document.getElementById("reveal").onclick = () =>
    act(async () => {
      await invoke("reveal", { path: file });
      dismiss();
    });
  document.getElementById("close").onclick = dismiss;
  document.getElementById("trash").onclick = () =>
    act(async () => {
      await invoke("delete_file", { path: file });
      dismiss();
    });
  document.addEventListener("keydown", (e) => e.key === "Escape" && dismiss());

  (async () => {
    file = await invoke("window_file");
    const buffer = await invoke("read_file", { path: file });
    document.getElementById("img").src = URL.createObjectURL(new Blob([buffer]));
    armTimer();
  })().catch((e) => {
    console.error(e);
    appWindow.close();
  });
})();
