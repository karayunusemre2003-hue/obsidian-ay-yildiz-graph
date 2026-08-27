const assert = require("node:assert/strict");
const Module = require("node:module");

const originalLoad = Module._load;
const pluginRegistrations = [];
const notices = [];
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "obsidian") {
    return {
      ItemView: class {},
      Plugin: class {
        constructor(app) {
          this.app = app;
        }

        registerView(type, factory) {
          this.registeredView = { type, factory };
        }

        addRibbonIcon(icon, title, callback) {
          this.ribbon = { icon, title, callback };
        }

        addCommand(command) {
          this.command = command;
        }

        registerEvent(event) {
          pluginRegistrations.push(event);
        }

        register(cleanup) {
          this.cleanup = cleanup;
        }
      },
      Notice: class {
        constructor(message) {
          notices.push(message);
        }
      },
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const AyYildizGraphPlugin = require("../main.js");
const { __test } = AyYildizGraphPlugin;
Module._load = originalLoad;

const files = ["A.md", "B.md", "C.md", "D.md", "E.md"].map((path) => ({
  path,
  basename: path.replace(".md", ""),
}));
const links = {
  "A.md": { "B.md": 1 },
  "B.md": { "C.md": 1 },
  "D.md": { "E.md": 1 },
};

const graph = __test.buildGraph(files, links);
assert.equal(graph.nodes.length, 5);
assert.equal(graph.edges.length, 3);

const largest = __test.largestConnectedComponent(graph.nodes, graph.edges);
assert.deepEqual([...largest].sort(), ["A.md", "B.md", "C.md"]);

const counts = __test.assignAyYildizLayout(graph.nodes, graph.edges);
assert.deepEqual(counts, { starCount: 3, moonCount: 2 });
for (const node of graph.nodes) {
  assert.ok(Number.isFinite(node.x));
  assert.ok(Number.isFinite(node.y));
  assert.ok(node.region === "star" || node.region === "moon");
}

const star = __test.makeStarPolygon(0, 0, 1, 0.4);
assert.equal(star.length, 10);
assert.equal(__test.pointInPolygon(0, 0, star), true);

const crescent = __test.sampleCrescent(105);
assert.equal(crescent.length, 105);
assert.ok(crescent.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)));
assert.ok(crescent.every((point) => __test.hasStarClearance(point.x, point.y)));

const outlinedStar = __test.samplePolygonWithOutline(star, 197, {
  minX: -1,
  maxX: 1,
  minY: -1,
  maxY: 1,
}, 31);
assert.equal(outlinedStar.length, 197);

// Graph edge cases: empty vault, orphan fallback, duplicate/self/missing links.
const empty = __test.buildGraph([], {});
assert.deepEqual(__test.assignAyYildizLayout(empty.nodes, empty.edges), { starCount: 0, moonCount: 0 });

const orphanFiles = ["C.md", "A.md", "B.md", "D.md"].map((path) => ({
  path,
  basename: path.replace(".md", ""),
}));
const orphanGraph = __test.buildGraph(orphanFiles, {});
assert.deepEqual(__test.assignAyYildizLayout(orphanGraph.nodes, orphanGraph.edges), {
  starCount: 1,
  moonCount: 3,
});

const defensiveGraph = __test.buildGraph(files, {
  "A.md": { "A.md": 1, "B.md": 1, "Missing.md": 1 },
  "B.md": { "A.md": 1 },
});
assert.equal(defensiveGraph.edges.length, 1);
assert.equal(defensiveGraph.nodes.find((node) => node.id === "A.md").degree, 1);

// Plugin lifecycle smoke test: registration, automatic opening, and cleanup.
const scheduled = [];
const cleared = [];
global.window = {
  setTimeout(callback, delay) {
    scheduled.push({ callback, delay });
    return 42;
  },
  clearTimeout(id) {
    cleared.push(id);
  },
};

const workspace = {
  onLayoutReady(callback) {
    callback();
  },
  getLeavesOfType() {
    return [];
  },
  getLeaf() {
    return { setViewState: async () => {} };
  },
  revealLeaf: async () => {},
  detachLeavesOfType(type) {
    this.detachedType = type;
  },
};
const vault = { on: (event) => `vault:${event}` };
const metadataCache = { on: (event) => `metadata:${event}` };

(async () => {
  const plugin = new AyYildizGraphPlugin({ workspace, vault, metadataCache });
  await plugin.onload();
  assert.equal(plugin.registeredView.type, "ay-yildiz-graph-view");
  assert.equal(plugin.command.id, "open-graph-view");
  assert.deepEqual(pluginRegistrations, [
    "vault:create",
    "vault:delete",
    "vault:rename",
    "metadata:resolved",
  ]);
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0].delay, 150);

  plugin.cleanup();
  plugin.onunload();
  assert.deepEqual(cleared, [42, 42]);
  assert.equal(workspace.detachedType, "ay-yildiz-graph-view");
  assert.equal(notices.at(-1), "Ay-Yıldız Grafik kapatıldı; normal grafik görünümü değişmedi.");

  delete global.window;
  console.log("layout and lifecycle tests passed");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
