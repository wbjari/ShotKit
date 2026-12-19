// Pinned screenshot: always-on-top, draggable, scroll = opacity, Ctrl/Cmd+scroll = zoom.
(() => {
  const { invoke } = window.__TAURI__.core;
  const win = window.__TAURI__.window;
  const appWindow = win.getCurrentWindow();
  const LogicalSize = (window.__TAURI__.dpi || win).LogicalSize;
  const I = window.ICONS;
  let file = "";
  let opacity = 1;
  let natural = { w: 0, h: 0 };
  let zoom = 1;

  document.getElementById("copy").innerHTML = I.copy;
  document.getElementById("annotate").innerHTML = I.edit;
  document.getElementById("close").innerHTML = I.close;

  document.getElementById("copy").onclick = () => invoke("copy_image_file", { path: file });
  document.getElementById("annotate").onclick = () => invoke("open_mode", { mode: "annotate", path: file });
  document.getElementById("close").onclick = () => appWindow.close();

  document.addEventListener("mousedown", (e) => {
    if (e.button === 0 && e.detail === 1 && !e.target.closest("button")) appWindow.startDragging();
  });
  document.addEventListener("dblclick", (e) => !e.target.closest("button") && appWindow.close());
  document.addEventListener("keydown", (e) => e.key === "Escape" && appWindow.close());

  document.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        zoom = Math.min(3, Math.max(0.15, zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
        appWindow.setSize(new LogicalSize(Math.round(natural.w * zoom), Math.round(natural.h * zoom)));
      } else {
        opacity = Math.min(1, Math.max(0.2, opacity + (e.deltaY < 0 ? 0.08 : -0.08)));
        document.body.style.opacity = String(opacity);
      }
    },
    { passive: false },
  );

  (async () => {
    file = await invoke("window_file");
    const buffer = await invoke("read_file", { path: file });
    const img = document.getElementById("img");
    img.src = URL.createObjectURL(new Blob([buffer]));
    await img.decode();
    // Zoom is relative to the size the window opened with.
    natural = { w: window.innerWidth, h: window.innerHeight };
  })().catch((e) => {
    console.error(e);
    appWindow.close();
  });
})();
