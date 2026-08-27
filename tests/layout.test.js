const assert = require("node:assert/strict");
const Module = require("node:module");

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "obsidian") {
    return {
      ItemView: class {},
      Plugin: class {},
      Notice: class {},
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const { __test } = require("../main.js");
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

console.log("layout tests passed");
