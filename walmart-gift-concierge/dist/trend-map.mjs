import { trendWeeks } from "./trend-observations.mjs";
import { galaxyReading, historyPoints } from "./trend-galaxy.mjs";

const positions = [
  [[72, 27]],
  [[70, 25], [29, 69]],
  [[70, 22], [73, 68], [24, 57]],
  [[72, 25], [76, 66], [32, 75], [24, 32]]
];
const directionMarks = { up: "▲", down: "▼", flat: "—", unavailable: "—" };
const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC"
});
const dates = trendWeeks.map(week => dateFormatter.format(new Date(week + "T00:00:00Z")));
let lastChartKey;
const galaxies = [];
const keywordNodes = new Map();

function changeText({ delta, direction }) {
  if (delta === null) return "No previous week in the archive";
  if (delta === 0) return "No change from previous week";
  const sign = delta > 0 ? "+" : "−";
  const unit = Math.abs(delta) === 1 ? "pt" : "pts";
  return directionMarks[direction] + " " + sign + Math.abs(delta) + " " + unit + " vs previous week";
}

function attachGalaxy(article, view, relatedProducts) {
  const title = article.querySelector(".trend-map-title");
  const interest = article.querySelector(".trend-map-interest");
  const slider = article.querySelector('input[type="range"]');
  const date = article.querySelector(".trend-date");
  const nodeLayer = article.querySelector(".galaxy-nodes");
  const nodeTemplate = document.querySelector("#galaxy-node-template");
  const termOutput = article.querySelector(".galaxy-selected-term");
  const indexOutput = article.querySelector(".galaxy-index");
  const deltaOutput = article.querySelector(".galaxy-delta");
  const status = article.querySelector(".trend-week-reading");
  const history = article.querySelector(".galaxy-history");
  const historyChart = history.querySelector("svg");
  const area = history.querySelector(".galaxy-history-area");
  const line = history.querySelector(".galaxy-history-line");
  const cursor = history.querySelector(".galaxy-history-cursor");
  const point = history.querySelector(".galaxy-history-point");
  const viewProducts = article.querySelector(".galaxy-see-products");
  const noProducts = article.querySelector(".galaxy-product-empty");
  const [start, end] = history.querySelectorAll("time");

  title.id = "trend-chart-" + view.batchId;
  title.textContent = view.title;
  article.setAttribute("aria-labelledby", title.id);
  interest.textContent = view.interests.join(" · ");
  interest.hidden = interest.textContent === view.title;
  nodeLayer.setAttribute("aria-label", "Search keywords for " + view.title);
  start.dateTime = trendWeeks[0];
  start.textContent = dates[0];
  end.dateTime = trendWeeks.at(-1);
  end.textContent = dates.at(-1);

  let weekIndex = trendWeeks.length - 1;
  let selected = view.series.findIndex(series => series.term === view.featured);
  slider.setAttribute("aria-label", "Week for " + view.title);
  slider.max = String(weekIndex);
  slider.value = String(weekIndex);

  const slots = positions[view.series.length - 1];
  const nodes = view.series.map(({ term, values }, index) => {
    const node = nodeTemplate.content.firstElementChild.cloneNode(true);
    const [x, y] = slots[index];
    node.style.setProperty("--node-x", x + "%");
    node.style.setProperty("--node-y", y + "%");
    node.querySelector(".galaxy-node-term").textContent = term;
    const select = () => {
      selected = index;
      history.open = true;
      drawHistory();
      updateWeek();
      renderRelatedAction();
    };
    node.addEventListener("click", select);
    keywordNodes.set(term, { node, article, select });
    nodeLayer.append(node);
    return {
      node, term, values,
      label: node.querySelector(".galaxy-node-reading"),
      points: historyPoints(values)
    };
  });

  function drawHistory() {
    const { term, points } = nodes[selected];
    const coordinates = points.map(([x, y]) => x.toFixed(2) + "," + y.toFixed(2));
    line.setAttribute("points", coordinates.join(" "));
    area.setAttribute("d", "M" + coordinates.join(" L") + " L350 106H32Z");
    termOutput.textContent = term;
    historyChart.setAttribute("aria-label",
      term + " weekly search interest from " + start.textContent + " to " + end.textContent + ". Use the week slider for exact values.");
  }

  function updateWeek() {
    date.dateTime = trendWeeks[weekIndex];
    date.textContent = dates[weekIndex];
    slider.setAttribute("aria-valuetext", dates[weekIndex]);
    nodes.forEach(({ node, term, values, label }, index) => {
      const reading = galaxyReading(values, weekIndex);
      node.dataset.direction = reading.direction;
      node.dataset.zero = String(reading.value === 0);
      node.style.setProperty("--orb-diameter", (reading.size * 92) + "%");
      node.setAttribute("aria-pressed", String(index === selected));
      node.setAttribute("aria-label", term + ", " + reading.value + " out of 100");
      label.textContent = reading.value + " " + directionMarks[reading.direction];
    });
    const { term, values, points } = nodes[selected];
    const reading = galaxyReading(values, weekIndex);
    const change = changeText(reading);
    indexOutput.textContent = reading.value;
    deltaOutput.dataset.direction = reading.direction;
    deltaOutput.textContent = change;
    const [x, y] = points[weekIndex];
    cursor.setAttribute("x1", x);
    cursor.setAttribute("x2", x);
    point.setAttribute("cx", x);
    point.setAttribute("cy", y);
    status.textContent = term + ", " + reading.value + " out of 100. " + change + ".";
  }

  slider.addEventListener("input", () => {
    weekIndex = Number(slider.value);
    updateWeek();
  });
  function renderRelatedAction() {
    const term = nodes[selected].term;
    const count = relatedProducts.get(term)?.size ?? 0;
    viewProducts.dataset.trendToProducts = term;
    viewProducts.textContent = "View " + count + " matching " + (count === 1 ? "gift" : "gifts");
    viewProducts.hidden = count === 0;
    noProducts.hidden = count !== 0;
  }
  drawHistory();
  updateWeek();
  renderRelatedAction();
  return products => {
    relatedProducts = products;
    renderRelatedAction();
  };
}

export function selectResultTrend(term) {
  const match = keywordNodes.get(term);
  if (match) match.select();
  return match;
}

export function renderResultTrends(views, relatedProducts) {
  const key = JSON.stringify(views.map(view =>
    [view.batchId, view.interests, view.featured, view.series.map(series => series.term)]));
  if (lastChartKey === key) {
    galaxies.forEach(update => update(relatedProducts));
    return;
  }
  lastChartKey = key;
  galaxies.length = 0;
  keywordNodes.clear();
  const list = document.querySelector("#result-trend-maps");
  list.replaceChildren();
  document.querySelector("#result-trends-empty").hidden = views.length > 0;
  document.querySelector("#result-trend-source").hidden = views.length === 0;
  const template = document.querySelector("#result-trend-template");
  for (const view of views) {
    const article = template.content.firstElementChild.cloneNode(true);
    list.append(article);
    galaxies.push(attachGalaxy(article, view, relatedProducts));
  }
}
