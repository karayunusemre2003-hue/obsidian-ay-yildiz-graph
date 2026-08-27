const { ItemView, Plugin, Notice } = require("obsidian");

const VIEW_TYPE = "ay-yildiz-graph-view";

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function halton(index, base) {
  let result = 0;
  let fraction = 1 / base;
  let value = index;
  while (value > 0) {
    result += fraction * (value % base);
    value = Math.floor(value / base);
    fraction /= base;
  }
  return result;
}

function pointInPolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    const crosses = (a.y > y) !== (b.y > y)
      && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function makeStarPolygon(cx, cy, outerRadius, innerRadius) {
  return Array.from({ length: 10 }, (_, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
  });
}

function sampleShape(count, accepts, bounds, seedOffset) {
  const points = [];
  let index = 1 + (seedOffset % 997);
  const maxAttempts = Math.max(5000, count * 80);
  for (let attempts = 0; points.length < count && attempts < maxAttempts; attempts += 1) {
    const x = bounds.minX + halton(index, 2) * (bounds.maxX - bounds.minX);
    const y = bounds.minY + halton(index, 3) * (bounds.maxY - bounds.minY);
    index += 1;
    if (accepts(x, y)) points.push({ x, y });
  }
  return points;
}

function samplePolygonWithOutline(polygon, count, bounds, seedOffset) {
  if (count === 0) return [];
  const outlineCount = Math.min(count, Math.max(10, Math.round(count * 0.32)));
  const points = [];
  for (let index = 0; index < outlineCount; index += 1) {
    const progress = (index / outlineCount) * polygon.length;
    const edgeIndex = Math.floor(progress) % polygon.length;
    const edgeProgress = progress - Math.floor(progress);
    const a = polygon[edgeIndex];
    const b = polygon[(edgeIndex + 1) % polygon.length];
    points.push({
      x: a.x + (b.x - a.x) * edgeProgress,
      y: a.y + (b.y - a.y) * edgeProgress,
    });
  }
  return points.concat(sampleShape(
    count - outlineCount,
    (x, y) => pointInPolygon(x, y, polygon),
    bounds,
    seedOffset,
  ));
}

function hasStarClearance(x, y) {
  return ((x - 0.43) / 0.50) ** 2 + (y / 0.50) ** 2 >= 1;
}

function sampleCrescent(count) {
  if (count === 0) return [];
  const outer = { cx: -0.20, cy: 0, rx: 0.63, ry: 0.83 };
  const inner = { cx: 0.015, cy: 0, rx: 0.48, ry: 0.68 };
  const outerCount = Math.min(count, Math.max(12, Math.round(count * 0.28)));
  const innerCount = Math.min(count - outerCount, Math.max(10, Math.round(count * 0.24)));
  const points = [];

  // Trace the two visible curves first. This keeps the crescent legible even
  // in small vaults with only a few dozen notes outside the main component.
  for (let index = 0; index < outerCount; index += 1) {
    const angle = 0.34 + (index / Math.max(1, outerCount - 1)) * (Math.PI * 2 - 0.68);
    const point = {
      x: outer.cx + Math.cos(angle) * outer.rx,
      y: outer.cy + Math.sin(angle) * outer.ry,
    };
    if (hasStarClearance(point.x, point.y)) points.push(point);
  }
  for (let index = 0; index < innerCount; index += 1) {
    const angle = Math.PI * 0.68 + (index / Math.max(1, innerCount - 1)) * Math.PI * 0.64;
    const point = {
      x: inner.cx + Math.cos(angle) * inner.rx,
      y: inner.cy + Math.sin(angle) * inner.ry,
    };
    if (hasStarClearance(point.x, point.y)) points.push(point);
  }

  return points.concat(sampleShape(
    count - points.length,
    (x, y) => {
      const insideOuter = ((x - outer.cx) / outer.rx) ** 2 + ((y - outer.cy) / outer.ry) ** 2 <= 1;
      const insideInner = ((x - inner.cx) / inner.rx) ** 2 + ((y - inner.cy) / inner.ry) ** 2 < 1;
      return insideOuter && !insideInner && hasStarClearance(x, y);
    },
    { minX: -0.84, maxX: 0.43, minY: -0.84, maxY: 0.84 },
    79,
  ));
}

function buildGraph(files, resolvedLinks) {
  const nodes = files.map((file) => ({
    id: file.path,
    file,
    degree: 0,
    x: 0,
    y: 0,
    color: null,
  }));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const edges = [];
  const seen = new Set();

  for (const [source, targets] of Object.entries(resolvedLinks || {})) {
    if (!byId.has(source)) continue;
    for (const target of Object.keys(targets || {})) {
      if (!byId.has(target) || source === target) continue;
      const key = source < target ? `${source}\u0000${target}` : `${target}\u0000${source}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const a = byId.get(source);
      const b = byId.get(target);
      a.degree += 1;
      b.degree += 1;
      edges.push({ source: a, target: b });
    }
  }

  return { nodes, edges };
}

function largestConnectedComponent(nodes, edges) {
  const adjacency = new Map(nodes.map((node) => [node.id, []]));
  for (const edge of edges) {
    adjacency.get(edge.source.id).push(edge.target.id);
    adjacency.get(edge.target.id).push(edge.source.id);
  }

  let largest = [];
  const visited = new Set();
  for (const node of nodes) {
    if (visited.has(node.id) || node.degree === 0) continue;
    const component = [];
    const stack = [node.id];
    visited.add(node.id);
    while (stack.length) {
      const id = stack.pop();
      component.push(id);
      for (const neighbor of adjacency.get(id)) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          stack.push(neighbor);
        }
      }
    }
    if (component.length > largest.length) largest = component;
  }
  return new Set(largest);
}

function assignAyYildizLayout(nodes, edges) {
  const starIds = largestConnectedComponent(nodes, edges);
  if (starIds.size === 0) {
    nodes
      .slice()
      .sort((a, b) => b.degree - a.degree || a.id.localeCompare(b.id, "tr"))
      .slice(0, Math.max(1, Math.round(nodes.length * 0.28)))
      .forEach((node) => starIds.add(node.id));
  }

  const starNodes = nodes.filter((node) => starIds.has(node.id)).sort((a, b) => a.id.localeCompare(b.id, "tr"));
  const moonNodes = nodes.filter((node) => !starIds.has(node.id)).sort((a, b) => a.id.localeCompare(b.id, "tr"));

  const star = makeStarPolygon(0.43, 0, 0.36, 0.155);
  const starPoints = samplePolygonWithOutline(
    star,
    starNodes.length,
    { minX: 0.06, maxX: 0.80, minY: -0.38, maxY: 0.38 },
    31,
  );

  const moonPoints = sampleCrescent(moonNodes.length);

  starNodes.forEach((node, index) => Object.assign(node, starPoints[index] || { x: 0.43, y: 0 }, { region: "star" }));
  moonNodes.forEach((node, index) => Object.assign(node, moonPoints[index] || { x: -0.65, y: 0 }, { region: "moon" }));
  return { starCount: starNodes.length, moonCount: moonNodes.length };
}

class AyYildizGraphView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.graph = { nodes: [], edges: [] };
    this.transform = { x: 0, y: 0, scale: 1 };
    this.pointer = null;
    this.hovered = null;
    this.frame = null;
    this.resizeObserver = null;
  }

  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return "Ay-Yıldız Grafik"; }
  getIcon() { return "star"; }

  async onOpen() {
    const root = this.containerEl.children[1];
    root.empty();
    root.addClass("ay-yildiz-root");

    const toolbar = root.createDiv({ cls: "ay-yildiz-toolbar" });
    this.summaryEl = toolbar.createSpan({ cls: "ay-yildiz-summary" });
    const fitButton = toolbar.createEl("button", { text: "Görünümü sığdır", cls: "ay-yildiz-fit" });
    fitButton.addEventListener("click", () => this.fit());

    this.canvas = root.createEl("canvas", { cls: "ay-yildiz-canvas" });
    this.context = this.canvas.getContext("2d");
    this.canvas.addEventListener("wheel", (event) => this.onWheel(event), { passive: false });
    this.canvas.addEventListener("pointerdown", (event) => this.onPointerDown(event));
    this.canvas.addEventListener("pointermove", (event) => this.onPointerMove(event));
    this.canvas.addEventListener("pointerup", (event) => this.onPointerUp(event));
    this.canvas.addEventListener("pointerleave", () => { this.hovered = null; this.requestDraw(); });

    this.resizeObserver = new ResizeObserver(() => { this.resize(); this.fit(); });
    this.resizeObserver.observe(root);
    this.rebuild();
  }

  async onClose() {
    if (this.frame) cancelAnimationFrame(this.frame);
    if (this.resizeObserver) this.resizeObserver.disconnect();
  }

  rebuild() {
    const files = this.app.vault.getMarkdownFiles();
    this.graph = buildGraph(files, this.app.metadataCache.resolvedLinks);
    const counts = assignAyYildizLayout(this.graph.nodes, this.graph.edges);
    this.applyColors();
    this.summaryEl.setText(`Yıldız ${counts.starCount} · Hilal ${counts.moonCount}`);
    this.fit();
  }

  applyColors() {
    for (const node of this.graph.nodes) {
      node.color = node.region === "star" ? "#fffaf5" : "#e30a17";
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.floor(rect.width * ratio));
    this.canvas.height = Math.max(1, Math.floor(rect.height * ratio));
    this.requestDraw();
  }

  fit() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.transform.scale = Math.max(80, Math.min(rect.width / 2.05, rect.height / 1.9));
    this.transform.x = rect.width / 2;
    this.transform.y = rect.height / 2;
    this.requestDraw();
  }

  graphToScreen(node) {
    return {
      x: this.transform.x + node.x * this.transform.scale,
      y: this.transform.y + node.y * this.transform.scale,
    };
  }

  pickNode(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let closest = null;
    let distance = 11;
    for (const node of this.graph.nodes) {
      const point = this.graphToScreen(node);
      const current = Math.hypot(point.x - x, point.y - y);
      if (current < distance) {
        closest = node;
        distance = current;
      }
    }
    return closest;
  }

  onWheel(event) {
    event.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;
    const factor = Math.exp(-event.deltaY * 0.001);
    const next = Math.max(35, Math.min(1800, this.transform.scale * factor));
    const ratio = next / this.transform.scale;
    this.transform.x = mouseX - (mouseX - this.transform.x) * ratio;
    this.transform.y = mouseY - (mouseY - this.transform.y) * ratio;
    this.transform.scale = next;
    this.requestDraw();
  }

  onPointerDown(event) {
    this.canvas.setPointerCapture(event.pointerId);
    this.pointer = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: this.transform.x,
      originY: this.transform.y,
    };
  }

  onPointerMove(event) {
    if (this.pointer && this.pointer.id === event.pointerId) {
      this.transform.x = this.pointer.originX + event.clientX - this.pointer.startX;
      this.transform.y = this.pointer.originY + event.clientY - this.pointer.startY;
    } else {
      this.hovered = this.pickNode(event.clientX, event.clientY);
      this.canvas.style.cursor = this.hovered ? "pointer" : "grab";
    }
    this.requestDraw();
  }

  async onPointerUp(event) {
    if (!this.pointer || this.pointer.id !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - this.pointer.startX, event.clientY - this.pointer.startY);
    this.pointer = null;
    if (moved < 5) {
      const node = this.pickNode(event.clientX, event.clientY);
      if (node && node.file) await this.app.workspace.getLeaf(false).openFile(node.file);
    }
    this.requestDraw();
  }

  requestDraw() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.draw();
    });
  }

  draw() {
    const context = this.context;
    const ratio = window.devicePixelRatio || 1;
    const width = this.canvas.width / ratio;
    const height = this.canvas.height / ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const styles = getComputedStyle(this.containerEl);
    context.lineWidth = Math.max(0.3, Math.min(0.85, this.transform.scale / 650));
    for (const edge of this.graph.edges) {
      const sameRegion = edge.source.region === edge.target.region;
      if (!sameRegion) continue;
      const a = this.graphToScreen(edge.source);
      const b = this.graphToScreen(edge.target);
      context.strokeStyle = edge.source.region === "star"
        ? "rgba(255, 250, 245, 0.14)"
        : "rgba(227, 10, 23, 0.18)";
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }

    for (const node of this.graph.nodes) {
      const point = this.graphToScreen(node);
      const baseRadius = node.region === "moon" ? 2.65 : 2.35;
      const radius = Math.min(4.4, baseRadius + Math.sqrt(node.degree) * 0.28);
      context.beginPath();
      context.arc(point.x, point.y, node === this.hovered ? radius + 2 : radius, 0, Math.PI * 2);
      context.fillStyle = node.color;
      context.shadowColor = node.region === "star" ? "rgba(255, 255, 255, 0.48)" : "rgba(227, 10, 23, 0.52)";
      context.shadowBlur = node === this.hovered ? 12 : 5;
      context.fill();
    }
    context.shadowBlur = 0;

    if (this.hovered) {
      const point = this.graphToScreen(this.hovered);
      const label = this.hovered.file.basename;
      context.font = "12px var(--font-interface)";
      const padding = 7;
      const metrics = context.measureText(label);
      const boxWidth = metrics.width + padding * 2;
      const boxHeight = 25;
      const x = Math.min(width - boxWidth - 8, point.x + 12);
      const y = Math.max(8, point.y - boxHeight - 8);
      context.fillStyle = styles.getPropertyValue("--background-secondary").trim() || "#262626";
      context.fillRect(x, y, boxWidth, boxHeight);
      context.fillStyle = styles.getPropertyValue("--text-normal").trim() || "#eeeeee";
      context.fillText(label, x + padding, y + 17);
    }
  }
}

class AyYildizGraphPlugin extends Plugin {
  async onload() {
    this.graphColorGroups = [];
    await this.loadGraphColors();
    this.registerView(VIEW_TYPE, (leaf) => new AyYildizGraphView(leaf, this));

    this.addRibbonIcon("star", "Ay-Yıldız Grafik", () => this.activateView());
    this.addCommand({
      id: "open-ay-yildiz-graph",
      name: "Ay-Yıldız grafiğini aç",
      callback: () => this.activateView(),
    });

    const refresh = () => {
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
        if (leaf.view instanceof AyYildizGraphView) leaf.view.rebuild();
      }
    };
    this.registerEvent(this.app.vault.on("create", refresh));
    this.registerEvent(this.app.vault.on("delete", refresh));
    this.registerEvent(this.app.vault.on("rename", refresh));
    this.registerEvent(this.app.metadataCache.on("resolved", refresh));

    // Enabling a community plugin and opening its custom view are separate
    // actions in Obsidian. Open the view once the workspace is ready so the
    // user immediately sees the visual change after enabling the plugin.
    this.app.workspace.onLayoutReady(() => {
      window.setTimeout(() => this.activateView(true), 150);
    });
  }

  async loadGraphColors() {
    try {
      const raw = await this.app.vault.adapter.read(".obsidian/graph.json");
      const data = JSON.parse(raw);
      this.graphColorGroups = (data.colorGroups || []).flatMap((group) => {
        const match = /^path:\"([^\"]+)\"$/.exec(group.query || "");
        if (!match || !group.color || typeof group.color.rgb !== "number") return [];
        return [{ path: match[1], color: `#${group.color.rgb.toString(16).padStart(6, "0")}` }];
      });
    } catch (error) {
      this.graphColorGroups = [];
    }
  }

  async activateView(showNotice = false) {
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      leaf = this.app.workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    await this.app.workspace.revealLeaf(leaf);
    if (showNotice) new Notice("Ay-Yıldız Grafik açıldı.");
  }

  onunload() {
    this.app.workspace.detachLeavesOfType(VIEW_TYPE);
    new Notice("Ay-Yıldız Grafik kapatıldı; normal grafik görünümü değişmedi.");
  }
}

module.exports = AyYildizGraphPlugin;
module.exports.__test = {
  assignAyYildizLayout,
  buildGraph,
  hasStarClearance,
  largestConnectedComponent,
  makeStarPolygon,
  pointInPolygon,
  sampleCrescent,
  samplePolygonWithOutline,
};
