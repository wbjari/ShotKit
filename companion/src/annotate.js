// Shotkit annotation editor.
// Shapes live in image-pixel coordinates; the canvas is the full-resolution image,
// scaled down with CSS to fit the window.
(() => {
  const tauri = window.__TAURI__;
  const invoke = tauri ? tauri.core.invoke : null;
  const appWindow = tauri ? tauri.window.getCurrentWindow() : null;

  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d");
  const stage = document.getElementById("stage");
  const textInput = document.getElementById("text-input");
  const toastEl = document.getElementById("toast");

  const TOOLS = [
    ["select", "Select & move (V)", "v"],
    ["arrow", "Arrow (A)", "a"],
    ["rect", "Rectangle (R)", "r"],
    ["ellipse", "Ellipse (O)", "o"],
    ["line", "Line (L)", "l"],
    ["pen", "Pen (P)", "p"],
    ["highlight", "Highlighter (H)", "h"],
    ["text", "Text (T)", "t"],
    ["counter", "Counter (N)", "n"],
    ["pixelate", "Pixelate / blur (B)", "b"],
    ["crop", "Crop (C)", "c"],
  ];
  const COLORS = ["#ff3b30", "#ff9500", "#ffcc00", "#34c759", "#0a84ff", "#bf5af2", "#ffffff", "#1c1c1e"];
  const SIZES = [1, 2, 3.4];

  const state = {
    tool: "arrow",
    color: COLORS[0],
    size: 1,
    shapes: [],
    undo: [],
    redo: [],
    draft: null,
    selected: -1,
    drag: null,
    path: null,
    img: null,
    pixelated: null,
    dirty: false,
  };

  // ---------- helpers ----------

  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => toastEl.classList.remove("show"), 1600);
  }

  const baseWidth = () => Math.max(2, Math.round(Math.max(canvas.width, canvas.height) / 420));
  const strokeWidth = () => baseWidth() * SIZES[state.size];
  const fontSize = () => Math.round(baseWidth() * 9 * SIZES[state.size]);

  function snapshot() {
    state.undo.push(JSON.stringify(state.shapes));
    if (state.undo.length > 200) state.undo.shift();
    state.redo = [];
    state.dirty = true;
  }

  function undo() {
    if (!state.undo.length) return;
    state.redo.push(JSON.stringify(state.shapes));
    state.shapes = JSON.parse(state.undo.pop());
    state.selected = -1;
    render();
  }

  function redo() {
    if (!state.redo.length) return;
    state.undo.push(JSON.stringify(state.shapes));
    state.shapes = JSON.parse(state.redo.pop());
    state.selected = -1;
    render();
  }

  function toImage(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * canvas.width) / r.width,
      y: ((e.clientY - r.top) * canvas.height) / r.height,
    };
  }

  function norm(s) {
    return {
      x: Math.min(s.x1, s.x2),
      y: Math.min(s.y1, s.y2),
      w: Math.abs(s.x2 - s.x1),
      h: Math.abs(s.y2 - s.y1),
    };
  }

  function contrast(color) {
    const c = color.replace("#", "");
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16));
    return r * 0.299 + g * 0.587 + b * 0.114 > 160 ? "#1c1c1e" : "#ffffff";
  }

  // ---------- drawing ----------

  function drawArrow(c, s) {
    const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
    const length = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    const head = Math.min(length * 0.6, s.width * 4.2 + 6);
    const spread = Math.PI / 7;
    const bx = s.x2 - Math.cos(angle) * head * 0.8;
    const by = s.y2 - Math.sin(angle) * head * 0.8;
    c.lineWidth = s.width;
    c.beginPath();
    c.moveTo(s.x1, s.y1);
    c.lineTo(bx, by);
    c.stroke();
    c.beginPath();
    c.moveTo(s.x2, s.y2);
    c.lineTo(s.x2 - Math.cos(angle - spread) * head, s.y2 - Math.sin(angle - spread) * head);
    c.lineTo(s.x2 - Math.cos(angle + spread) * head, s.y2 - Math.sin(angle + spread) * head);
    c.closePath();
    c.fill();
  }

  function textLines(s) {
    return s.text.split("\n");
  }

  function drawShape(c, s, exporting) {
    c.save();
    c.strokeStyle = s.color;
    c.fillStyle = s.color;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineWidth = s.width;
    switch (s.type) {
      case "arrow":
        c.shadowColor = "rgba(0,0,0,0.25)";
        c.shadowBlur = s.width;
        drawArrow(c, s);
        break;
      case "line":
        c.beginPath();
        c.moveTo(s.x1, s.y1);
        c.lineTo(s.x2, s.y2);
        c.stroke();
        break;
      case "rect": {
        const r = norm(s);
        c.beginPath();
        c.roundRect(r.x, r.y, r.w, r.h, Math.min(s.width * 1.5, r.w / 2, r.h / 2));
        c.stroke();
        break;
      }
      case "ellipse": {
        const r = norm(s);
        c.beginPath();
        c.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
        c.stroke();
        break;
      }
      case "pen":
      case "highlight": {
        if (s.type === "highlight") {
          c.globalAlpha = 0.38;
          c.lineCap = "butt";
          c.globalCompositeOperation = "multiply";
        }
        c.beginPath();
        s.points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        if (s.points.length === 1) c.lineTo(s.points[0][0] + 0.1, s.points[0][1]);
        c.stroke();
        break;
      }
      case "text": {
        c.font = `600 ${s.size}px -apple-system, "Segoe UI", system-ui, sans-serif`;
        c.textBaseline = "top";
        c.lineWidth = Math.max(2, s.size / 7);
        c.strokeStyle = contrast(s.color);
        textLines(s).forEach((line, i) => {
          c.strokeText(line, s.x, s.y + i * s.size * 1.2);
          c.fillText(line, s.x, s.y + i * s.size * 1.2);
        });
        break;
      }
      case "counter": {
        c.shadowColor = "rgba(0,0,0,0.3)";
        c.shadowBlur = s.r / 3;
        c.beginPath();
        c.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        c.fill();
        c.shadowBlur = 0;
        c.fillStyle = contrast(s.color);
        c.font = `700 ${Math.round(s.r * 1.15)}px -apple-system, "Segoe UI", system-ui, sans-serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(String(s.n), s.x, s.y + s.r * 0.06);
        break;
      }
      case "pixelate": {
        const r = norm(s);
        if (r.w > 0 && r.h > 0) c.drawImage(state.pixelated, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
        if (!exporting && r.w > 0) {
          c.setLineDash([6, 4]);
          c.lineWidth = Math.max(1, baseWidth() / 2);
          c.strokeStyle = "rgba(255,255,255,0.5)";
          c.strokeRect(r.x, r.y, r.w, r.h);
        }
        break;
      }
    }
    c.restore();
  }

  function cropShape(shapes = state.shapes) {
    for (let i = shapes.length - 1; i >= 0; i--) if (shapes[i].type === "crop") return shapes[i];
    return null;
  }

  function drawScene(c, exporting) {
    c.drawImage(state.img, 0, 0);
    const all = state.draft ? [...state.shapes, state.draft] : state.shapes;
    for (const s of all) if (s.type !== "crop") drawShape(c, s, exporting);
  }

  function render() {
    if (!state.img) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawScene(ctx, false);

    // Crop: dim everything outside the crop rectangle.
    const crop = state.draft?.type === "crop" ? state.draft : cropShape();
    if (crop) {
      const r = norm(crop);
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath();
      ctx.rect(0, 0, canvas.width, canvas.height);
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.fill("evenodd");
      ctx.strokeStyle = "white";
      ctx.lineWidth = Math.max(1, baseWidth() / 1.5);
      ctx.setLineDash([baseWidth() * 4, baseWidth() * 3]);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.restore();
    }

    // Selection box.
    if (state.selected >= 0 && state.shapes[state.selected]) {
      const b = bounds(state.shapes[state.selected]);
      const pad = baseWidth() * 3;
      ctx.save();
      ctx.strokeStyle = "#0a84ff";
      ctx.lineWidth = Math.max(1, baseWidth() / 1.5);
      ctx.setLineDash([baseWidth() * 3, baseWidth() * 2]);
      ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
      ctx.restore();
    }
  }

  // ---------- geometry ----------

  function bounds(s) {
    switch (s.type) {
      case "pen":
      case "highlight": {
        const xs = s.points.map((p) => p[0]);
        const ys = s.points.map((p) => p[1]);
        const half = s.width / 2;
        const x = Math.min(...xs) - half;
        const y = Math.min(...ys) - half;
        return { x, y, w: Math.max(...xs) + half - x, h: Math.max(...ys) + half - y };
      }
      case "text": {
        ctx.save();
        ctx.font = `600 ${s.size}px -apple-system, "Segoe UI", system-ui, sans-serif`;
        const w = Math.max(...textLines(s).map((l) => ctx.measureText(l).width));
        ctx.restore();
        return { x: s.x, y: s.y, w, h: textLines(s).length * s.size * 1.2 };
      }
      case "counter":
        return { x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 };
      default:
        return norm(s);
    }
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function hitTest(p) {
    const tolerance = baseWidth() * 5;
    for (let i = state.shapes.length - 1; i >= 0; i--) {
      const s = state.shapes[i];
      if (s.type === "crop") continue;
      if (s.type === "arrow" || s.type === "line") {
        if (distToSegment(p.x, p.y, s.x1, s.y1, s.x2, s.y2) <= tolerance + s.width) return i;
        continue;
      }
      if (s.type === "pen" || s.type === "highlight") {
        for (let k = 1; k < s.points.length; k++) {
          const [a, b] = [s.points[k - 1], s.points[k]];
          if (distToSegment(p.x, p.y, a[0], a[1], b[0], b[1]) <= tolerance + s.width / 2) return i;
        }
        continue;
      }
      const b = bounds(s);
      if (p.x >= b.x - tolerance && p.x <= b.x + b.w + tolerance && p.y >= b.y - tolerance && p.y <= b.y + b.h + tolerance)
        return i;
    }
    return -1;
  }

  function translate(s, dx, dy) {
    if ("x1" in s) {
      s.x1 += dx;
      s.x2 += dx;
      s.y1 += dy;
      s.y2 += dy;
    }
    if ("x" in s) {
      s.x += dx;
      s.y += dy;
    }
    if (s.points) s.points = s.points.map(([x, y]) => [x + dx, y + dy]);
  }

  function constrain(s, e) {
    if (!e.shiftKey) return;
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    if (s.type === "rect" || s.type === "ellipse" || s.type === "pixelate" || s.type === "crop") {
      const m = Math.max(Math.abs(dx), Math.abs(dy));
      s.x2 = s.x1 + Math.sign(dx || 1) * m;
      s.y2 = s.y1 + Math.sign(dy || 1) * m;
    } else if (s.type === "arrow" || s.type === "line") {
      const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      const len = Math.hypot(dx, dy);
      s.x2 = s.x1 + Math.cos(angle) * len;
      s.y2 = s.y1 + Math.sin(angle) * len;
    }
  }

  // ---------- pointer handling ----------

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !state.img) return;
    if (!textInput.hidden) commitText();
    const p = toImage(e);
    canvas.setPointerCapture(e.pointerId);

    if (state.tool === "select") {
      state.selected = hitTest(p);
      if (state.selected >= 0) {
        snapshot();
        state.drag = { last: p, moved: false };
        canvas.classList.add("moving");
      }
      render();
      return;
    }

    state.selected = -1;
    const base = { color: state.color, width: strokeWidth() };
    switch (state.tool) {
      case "text":
        openText(p);
        return;
      case "counter": {
        snapshot();
        const n = state.shapes.filter((s) => s.type === "counter").length + 1;
        state.shapes.push({ type: "counter", x: p.x, y: p.y, n, r: baseWidth() * 7 * SIZES[state.size], color: state.color });
        render();
        return;
      }
      case "pen":
        state.draft = { type: "pen", points: [[p.x, p.y]], ...base };
        break;
      case "highlight":
        state.draft = { type: "highlight", points: [[p.x, p.y]], color: state.color, width: strokeWidth() * 6 };
        break;
      default:
        state.draft = { type: state.tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y, ...base };
    }
    render();
  });

  canvas.addEventListener("pointermove", (e) => {
    const p = toImage(e);
    if (state.drag && state.selected >= 0) {
      translate(state.shapes[state.selected], p.x - state.drag.last.x, p.y - state.drag.last.y);
      state.drag.last = p;
      state.drag.moved = true;
      render();
      return;
    }
    if (!state.draft) return;
    if (state.draft.points) {
      state.draft.points.push([p.x, p.y]);
    } else {
      state.draft.x2 = p.x;
      state.draft.y2 = p.y;
      constrain(state.draft, e);
    }
    render();
  });

  function finishPointer() {
    canvas.classList.remove("moving");
    if (state.drag) {
      if (!state.drag.moved) state.undo.pop(); // nothing changed
      state.drag = null;
      return;
    }
    const d = state.draft;
    state.draft = null;
    if (!d) return;
    const tiny = d.points ? false : Math.hypot(d.x2 - d.x1, d.y2 - d.y1) < baseWidth() * 2;
    if (!tiny) {
      snapshot();
      if (d.type === "crop") state.shapes = state.shapes.filter((s) => s.type !== "crop");
      state.shapes.push(d);
    }
    render();
  }

  canvas.addEventListener("pointerup", finishPointer);
  canvas.addEventListener("pointercancel", finishPointer);

  canvas.addEventListener("dblclick", (e) => {
    if (state.tool !== "select") return;
    const i = hitTest(toImage(e));
    if (i >= 0 && state.shapes[i].type === "text") {
      const s = state.shapes[i];
      snapshot();
      state.shapes.splice(i, 1);
      state.selected = -1;
      render();
      openText({ x: s.x, y: s.y }, s);
    }
  });

  // ---------- text ----------

  let textAnchor = null;

  function openText(p, existing) {
    const size = existing ? existing.size : fontSize();
    const color = existing ? existing.color : state.color;
    textAnchor = { x: p.x, y: p.y, size, color };
    const r = canvas.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    const scale = r.width / canvas.width;
    textInput.hidden = false;
    textInput.value = existing ? existing.text : "";
    textInput.style.left = `${r.left - s.left + stage.scrollLeft + p.x * scale}px`;
    textInput.style.top = `${r.top - s.top + stage.scrollTop + p.y * scale}px`;
    textInput.style.fontSize = `${size * scale}px`;
    textInput.style.color = color;
    textInput.style.fontFamily = '-apple-system, "Segoe UI", system-ui, sans-serif';
    autosizeText();
    setTimeout(() => textInput.focus(), 0);
  }

  function autosizeText() {
    textInput.style.width = "0px";
    textInput.style.height = "0px";
    textInput.style.width = `${textInput.scrollWidth + 12}px`;
    textInput.style.height = `${textInput.scrollHeight + 4}px`;
  }

  function commitText() {
    if (textInput.hidden || !textAnchor) return;
    const text = textInput.value.replace(/\s+$/, "");
    textInput.hidden = true;
    if (text) {
      snapshot();
      state.shapes.push({ type: "text", x: textAnchor.x, y: textAnchor.y, text, size: textAnchor.size, color: textAnchor.color });
    }
    textAnchor = null;
    render();
  }

  textInput.addEventListener("input", autosizeText);
  textInput.addEventListener("blur", commitText);
  textInput.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      textInput.value = "";
      commitText();
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      commitText();
    }
  });

  // ---------- export ----------

  async function exportPng() {
    commitText();
    const crop = cropShape();
    const r = crop ? norm(crop) : { x: 0, y: 0, w: canvas.width, h: canvas.height };
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(r.w));
    out.height = Math.max(1, Math.round(r.h));
    const c = out.getContext("2d");
    c.translate(-Math.round(r.x), -Math.round(r.y));
    drawScene(c, true);
    const blob = await new Promise((resolve) => out.toBlob(resolve, "image/png"));
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
    return dataUrl.slice(dataUrl.indexOf(",") + 1);
  }

  function siblingPath(path, suffix) {
    const dot = path.lastIndexOf(".");
    const base = dot > Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) ? path.slice(0, dot) : path;
    return `${base}${suffix}.png`;
  }

  async function copy() {
    if (!invoke) return toast("Copy needs the desktop app");
    try {
      await invoke("copy_png", { data: await exportPng() });
      toast("Copied to clipboard");
    } catch (e) {
      toast(`Copy failed: ${e}`);
    }
  }

  async function save(asCopy) {
    if (!invoke) return toast("Saving needs the desktop app");
    try {
      const target = asCopy ? siblingPath(state.path, " (annotated)") : siblingPath(state.path, "");
      await invoke("write_png", { path: target, data: await exportPng() });
      state.dirty = false;
      if (asCopy) {
        toast(`Saved ${target.split(/[\\/]/).pop()}`);
      } else {
        toast("Saved");
        setTimeout(() => appWindow.close(), 450);
      }
    } catch (e) {
      toast(`Save failed: ${e}`);
    }
  }

  // ---------- toolbar ----------

  function button(icon, title, onClick, extraClass = "") {
    const b = document.createElement("button");
    b.innerHTML = icon;
    b.title = title;
    if (extraClass) b.className = extraClass;
    b.addEventListener("click", onClick);
    return b;
  }

  function setTool(tool) {
    commitText();
    state.tool = tool;
    if (tool !== "select") state.selected = -1;
    document.querySelectorAll("#tools button").forEach((b) => b.classList.toggle("active", b.dataset.tool === tool));
    canvas.classList.toggle("tool-select", tool === "select");
    render();
  }

  function setColor(color) {
    state.color = color;
    document.querySelectorAll(".swatch").forEach((b) => b.classList.toggle("active", b.dataset.color === color));
    if (state.selected >= 0) {
      snapshot();
      state.shapes[state.selected].color = color;
      render();
    }
  }

  function setSize(i) {
    state.size = i;
    document.querySelectorAll("#sizes button").forEach((b, k) => b.classList.toggle("active", k === i));
  }

  function buildToolbar() {
    const tools = document.getElementById("tools");
    for (const [tool, title] of TOOLS) {
      const b = button(window.ICONS[tool], title, () => setTool(tool));
      b.dataset.tool = tool;
      tools.append(b);
    }
    const colors = document.getElementById("colors");
    for (const color of COLORS) {
      const b = button("", color, () => setColor(color), "swatch");
      b.style.background = color;
      b.dataset.color = color;
      colors.append(b);
    }
    const sizes = document.getElementById("sizes");
    [5, 8, 12].forEach((px, i) => {
      const b = button(`<span class="size-dot" style="width:${px}px;height:${px}px"></span>`, `Size ${i + 1} (${i + 1})`, () =>
        setSize(i),
      );
      sizes.append(b);
    });
    const history = document.getElementById("history");
    history.append(button(window.ICONS.undo, "Undo (Ctrl/Cmd+Z)", undo), button(window.ICONS.redo, "Redo (Ctrl/Cmd+Shift+Z)", redo));
    const output = document.getElementById("output");
    output.append(
      button(`${window.ICONS.copy}<span>Copy</span>`, "Copy to clipboard (Ctrl/Cmd+C)", copy),
      button(`${window.ICONS.save}<span>Save copy</span>`, "Save as a new file (Ctrl/Cmd+Shift+S)", () => save(true)),
      button(`<span>Save</span>`, "Overwrite and close (Ctrl/Cmd+S)", () => save(false), "primary"),
    );
    setTool(state.tool);
    setColor(state.color);
    setSize(state.size);
  }

  // ---------- keyboard ----------

  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === "z") {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
    } else if (mod && key === "y") {
      e.preventDefault();
      redo();
    } else if (mod && key === "c") {
      e.preventDefault();
      copy();
    } else if (mod && key === "s") {
      e.preventDefault();
      save(e.shiftKey);
    } else if ((key === "delete" || key === "backspace") && state.selected >= 0) {
      snapshot();
      state.shapes.splice(state.selected, 1);
      state.selected = -1;
      render();
    } else if (key === "escape") {
      if (state.selected >= 0) {
        state.selected = -1;
        render();
      } else if (cropShape()) {
        snapshot();
        state.shapes = state.shapes.filter((s) => s.type !== "crop");
        render();
      }
    } else if (!mod && !e.altKey) {
      const tool = TOOLS.find((t) => t[2] === key);
      if (tool) setTool(tool[0]);
      if (["1", "2", "3"].includes(key)) setSize(Number(key) - 1);
    }
  });

  // ---------- layout & loading ----------

  function fit() {
    if (!state.img) return;
    const availW = stage.clientWidth - 48;
    const availH = stage.clientHeight - 48;
    const dpr = window.devicePixelRatio || 1;
    // Show 1 image pixel per device pixel when possible, else fit.
    const scale = Math.min(1 / dpr, availW / canvas.width, availH / canvas.height);
    canvas.style.width = `${canvas.width * scale}px`;
    canvas.style.height = `${canvas.height * scale}px`;
  }

  window.addEventListener("resize", fit);

  function buildPixelated() {
    const block = Math.max(8, Math.round(Math.max(canvas.width, canvas.height) / 110));
    const small = document.createElement("canvas");
    small.width = Math.max(1, Math.ceil(canvas.width / block));
    small.height = Math.max(1, Math.ceil(canvas.height / block));
    const sc = small.getContext("2d");
    sc.imageSmoothingEnabled = true;
    sc.drawImage(state.img, 0, 0, small.width, small.height);
    const big = document.createElement("canvas");
    big.width = canvas.width;
    big.height = canvas.height;
    const bc = big.getContext("2d");
    bc.imageSmoothingEnabled = false;
    bc.drawImage(small, 0, 0, small.width * block, small.height * block);
    state.pixelated = big;
  }

  function demoImage() {
    // Used when the page is opened outside the desktop app (e.g. in a browser for development).
    const c = document.createElement("canvas");
    c.width = 1600;
    c.height = 1000;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 1600, 1000);
    grad.addColorStop(0, "#f5f7fb");
    grad.addColorStop(1, "#dfe6f3");
    g.fillStyle = grad;
    g.fillRect(0, 0, 1600, 1000);
    g.fillStyle = "#1c1c1e";
    g.font = "600 64px system-ui";
    g.fillText("Shotkit demo image", 120, 200);
    g.font = "32px system-ui";
    g.fillText("Open a real screenshot with: shotkit-companion annotate <file>", 120, 280);
    return createImageBitmap(c);
  }

  async function load() {
    buildToolbar();
    let bitmap;
    if (invoke) {
      state.path = await invoke("window_file");
      const buffer = await invoke("read_file", { path: state.path });
      bitmap = await createImageBitmap(new Blob([buffer]));
    } else {
      state.path = "demo.png";
      bitmap = await demoImage();
    }
    state.img = bitmap;
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    buildPixelated();
    fit();
    render();
  }

  load().catch((e) => toast(`Could not open image: ${e}`));
})();
