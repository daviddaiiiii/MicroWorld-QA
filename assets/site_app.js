"use strict";
(() => {
  const data = window.__MICROWORLD_BENCH__;
  const $ = (selector) => document.querySelector(selector);
  const node = (tag, text = "", className = "") => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    return el;
  };
  const button = (title, action) => {
    const el = node("button", title);
    el.type = "button";
    if (action) el.addEventListener("click", action);
    return el;
  };
  const setPressed = (el, active) => el.setAttribute("aria-pressed", String(active));
  const localPath = path => window.microscopyMedia.get(path) ||
    "./" + path.split("/").map(encodeURIComponent).join("/");
  const image = (path, alt, className = "") => {
    const el = node("img", "", className);
    el.src = localPath(path);
    el.alt = alt;
    el.loading = "lazy";
    el.decoding = "async";
    return el;
  };
  const link = (title, address) => {
    const a = node("a", title);
    if (/^(https?:\/\/|#)/i.test(address)) a.href = address;
    if (/^https?:\/\//i.test(address)) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    return a;
  };
  const pill = (label) => node("span", label, "pill");
  const appendList = (container, title, values) => {
    if (!values?.length) return;
    const ul = node("ul");
    for (const value of values) ul.append(node("li", value));
    container.append(node("h4", title), ul);
  };

  const counts = data.manifest.counts;
  const cases = data.manifest.cases;
  const taxonomy = data.manifest.taxonomy;
  const names = {event: "Event 识别", state: "显微镜状态推理", data: "成像数据理解"};
  const shortNames = {event: "Event 识别", state: "State 状态", data: "Data 理解"};
  const models = data.model_matrix;
  const modelName = (id) => models.find((model) => model.id === id)?.label ?? id;
  for (const [label, value] of [
    ["案例总数", counts.total], ["Event 识别", counts.by_pillar.event],
    ["State 状态", counts.by_pillar.state], ["Data 理解", counts.by_pillar.data], ["参评模型", models.length],
  ]) {
    const item = node("div", "", "kpi");
    item.append(node("dt", label), node("dd", String(value)));
    $("#kpis").append(item);
  }

  for (const group of new Set(models.map((model) => model.group))) {
    const row = node("p");
    row.append(node("strong", group + " "), node("span", models.filter((model) => model.group === group)
      .map((model) => model.label).join(" / ")));
    $("#hero-models").append(row);
  }

  const slider = $("#split");
  let showcaseIndex = 0;
  let showcaseButtons = [];
  function setupShowcase() {
    showcaseButtons = data.showcase.map((mode, index) => button(mode.title, () => setShowcase(index)));
    $("#showcase-modes").replaceChildren(...showcaseButtons);
    $("#showcase-modes").hidden = showcaseButtons.length < 2;
    setShowcase(0);
  }
  function updateSlider() {
    const mode = data.showcase[showcaseIndex];
    $("#comparison").style.setProperty("--split", slider.value + "%");
    slider.setAttribute("aria-valuetext", mode.labels[0] + "区域 " + slider.value + "%");
  }
  function setShowcase(index) {
    showcaseIndex = index;
    const mode = data.showcase[index];
    for (const [side, tag] of [["left", mode.labels[0]], ["right", mode.labels[1]]]) {
      const img = $("#comparison-" + side);
      img.src = localPath(mode[side]);
      img.alt = tag + "图像";
      $("#" + side + "-label").textContent = tag;
    }
    $("#comparison").style.aspectRatio = index === 0 ? "555/342" : "4/3";
    const caption = mode.citation ? link(mode.note, mode.citation) : node("span", mode.note);
    $("#comparison-note").replaceChildren(caption);
    if (mode.license_url) $("#comparison-note").append(" · ", link("许可", mode.license_url));
    showcaseButtons.forEach((el, i) => setPressed(el, i === index));
    updateSlider();
  }
  slider.addEventListener("input", updateSlider);
  setupShowcase();

  const qualityKeys = ["total_score", "visual_accuracy", "reliability_honesty", "actionability",
                       "event_score", "state_score", "data_score"];
  const boardColumns = [
    ["label", "模型"], ["total_score", "总分"], ["event_score", "Event"],
    ["state_score", "State"], ["data_score", "Data"], ["visual_accuracy", "视觉准确度"],
    ["reliability_honesty", "抗幻觉"], ["actionability", "可执行性"],
    ["p50_latency_s", "P50 耗时"], ["avg_total_tokens", "平均 Token"], ["answered", "覆盖"],
  ];
  for (const group of new Set(models.map(model => model.group))) {
    $("#model-group").append(new Option(group, group));
  }
  $("#model-group").addEventListener("change", renderBoard);
  let activeTrack = "pure_vision", sortKey = "total_score", descending = true;
  function boardRows() {
    const rows = data.leaderboard.tracks[activeTrack].models;
    const byScore = [...rows].sort((a, b) => b.total_score - a.total_score);
    const group = $("#model-group").value;
    return byScore.map((row, index) => ({
      ...row, ...models.find(model => model.id === row.model), rank: index + 1,
    })).filter(row => !group || row.group === group);
  }
  function renderBoard() {
    $("#track-note").textContent = data.tracks[activeTrack].description;
    const table = $("#board-table");
    const heading = node("tr");
    for (const [key, title] of boardColumns) {
      const th = node("th");
      th.scope = "col";
      th.setAttribute("aria-sort", key === sortKey ? (descending ? "descending" : "ascending") : "none");
      th.append(button(title + (key === sortKey ? (descending ? " ↓" : " ↑") : ""), () => {
        descending = sortKey === key ? !descending : qualityKeys.includes(key);
        sortKey = key;
        renderBoard();
        table.tHead.querySelectorAll("button")[boardColumns.findIndex(([name]) => name === key)].focus();
      }));
      heading.append(th);
    }
    table.tHead.replaceChildren(heading);
    const candidates = boardRows();
    const output = [];
    table.parentElement.hidden = !candidates.length;
    $("#model-group").hidden = !data.leaderboard.tracks[activeTrack].models.length;
    if (!candidates.length) {
      table.tBodies[0].replaceChildren();
      return;
    }
    if (sortKey) candidates.sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey];
      if (av == null) return bv == null ? 0 : 1;
      if (bv == null) return -1;
      const cmp = typeof av === "number" ? av - bv : String(av).localeCompare(String(bv), "zh-Hans");
      return descending ? -cmp : cmp;
    });
    for (const row of candidates) {
      const tr = node("tr");
      for (const [key] of boardColumns) {
        const value = row[key];
        const score = qualityKeys.includes(key);
        let label = value ?? "—";
        if (score && typeof value === "number") label = value.toFixed(2);
        if (key === "p50_latency_s" && typeof value === "number") label = value.toFixed(2) + " s";
        if (key === "avg_total_tokens" && typeof value === "number") label = value.toLocaleString("zh-Hans");
        const td = node(key === "label" ? "th" : "td", String(label), score ? "score-cell" : "");
        if (key === "label") {
          td.scope = "row";
          td.prepend(node("span", String(row.rank), "rank"));
        }
        if (key === "answered") {
          td.textContent = row.answered + "/" + row.total_cases;
          if (row.timeout_errors) td.append(node("small", row.timeout_errors + " 超时", "cell-detail"));
        }
        if (score && typeof value === "number" && Number.isFinite(value)) {
          const bar = node("span", "", "score-bar");
          const fill = node("i");
          fill.style.width = Math.max(0, Math.min(100, value)) + "%";
          bar.style.display = "block";
          bar.setAttribute("aria-hidden", "true");
          bar.append(fill);
          td.append(bar);
          if (row.coverage?.[key] < (row.pillar_totals?.[key] ?? row.total_cases)) {
            const denom = row.pillar_totals?.[key] ?? row.total_cases;
            td.append(node("small", row.coverage[key] + "/" + denom, "cell-detail"));
          }
        }
        if (key === "p50_latency_s" && typeof value === "number") {
          td.title = row.realtime_tier ?? "";
          if (row.p90_latency_s != null) td.append(node("small", "P90 " + row.p90_latency_s.toFixed(2) + " s", "cell-detail"));
          if (row.ttft_s != null) td.append(node("small", "TTFT " + row.ttft_s.toFixed(2) + " s", "cell-detail"));
        }
        if (key === "avg_total_tokens" && row.est_cost_per_120_frames != null) {
          td.append(node("small", row.est_cost_per_120_frames + " " + row.cost_currency + " / 120 帧", "cell-detail"));
        }
        tr.append(td);
      }
      output.push(tr);
    }
    table.tBodies[0].replaceChildren(...output);
  }

  const boardTabs = [...$("#board-tabs").querySelectorAll("button")];
  boardTabs.forEach((tab) => tab.addEventListener("click", () => {
    activeTrack = tab.dataset.board;
    sortKey = "total_score";
    descending = true;
    renderBoard();
    boardTabs.forEach((el) => setPressed(el, el === tab));
  }));
  renderBoard();
  for (const [rule, allowed, denied] of data.a800_rules) {
    const row = node("tr");
    const label = node("th", rule);
    label.scope = "row";
    row.append(label, node("td", allowed), node("td", denied));
    $("#a800-rules").append(row);
  }

  function origin(caseItem) { return caseItem.origin; }
  let activePillar = "", activeSubtask = "";
  let visible = [];
  const pillarTabs = [["", "全部"], ...Object.entries(names)];
  const pillarButtons = pillarTabs.map(([key, label]) => button(label, () => {
    activePillar = key;
    activeSubtask = "";
    renderPillars();
    renderSubtasks();
    renderCases();
  }));
  $("#pillars").append(...pillarButtons);
  function renderPillars() {
    pillarButtons.forEach((el, i) => setPressed(el, pillarTabs[i][0] === activePillar));
  }
  function renderSubtasks() {
    const selected = activePillar ? [taxonomy[activePillar]] : Object.values(taxonomy);
    const entries = Object.entries(Object.assign({}, ...selected)).filter(([key]) => counts.by_subtask[key] > 0);
    $("#subtasks").replaceChildren(...[["", "全部子任务"], ...entries].map(([key, label]) => {
      const el = button(key ? key + " " + label : label, () => {
        activeSubtask = key;
        for (const chip of $("#subtasks").children) setPressed(chip, chip === el);
        renderCases();
      });
      el.title = label;
      if (key) el.setAttribute("aria-label", key + " " + label);
      setPressed(el, key === activeSubtask);
      return el;
    }));
  }
  function card(c) {
    const el = button("", () => openInspector(c, el));
    el.className = "case-card";
    el.setAttribute("aria-label", c.id + " " + c.title);
    const thumbnail = c.frames[0];
    el.append(thumbnail
      ? image(thumbnail, c.title + " 缩略图", "case-image")
      : node("span", "内部图像 · 查看问答", "case-placeholder"));
    const meta = node("span", "", "case-meta");
    const badges = node("span", "", "case-badges");
    badges.append(node("span", c.id, "case-id"), pill(shortNames[c.pillar] + " · " + c.subtask));
    const frameType = c.subtask === "S1" ? " 档 Z-stack" : (c.pillar === "event" ? " 帧时序" : " 帧");
    badges.append(pill(c.frame_count + frameType));
    if (origin(c) === "mt") badges.append(pill("真机实拍"));
    if (c.is_hard_negative) badges.append(pill("困难负例"));
    meta.append(badges, node("span", c.title, "case-title"), node("span", c.modality, "case-source"),
      node("span", c.source_name, "case-source"));
    el.append(meta);
    return el;
  }
  function renderCases() {
    const o = $("#origin").value;
    const terms = $("#case-search").value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
    visible = cases.filter((c) => {
      if ($("#with-images").checked && !c.frames.length) return false;
      if (activePillar && activePillar !== c.pillar) return false;
      if (activeSubtask && activeSubtask !== c.subtask) return false;
      if (o && o !== origin(c)) return false;
      if ($("#negatives").checked && !c.is_hard_negative) return false;
      const haystack = [c.id, c.title, c.modality, c.source_name, taxonomy[c.pillar][c.subtask]].join(" ").toLocaleLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
    visible.sort((a, b) => Number(!!b.frames.length) - Number(!!a.frames.length));
    $("#case-count").textContent = visible.length + " / " + cases.length + " 个案例";
    $("#case-grid").replaceChildren(...(visible.length ? visible.map(card) :
      [node("p", "没有符合条件的案例。可清除搜索词或调整筛选。", "empty")]));
  }
  $("#reset").addEventListener("click", () => {
    activePillar = activeSubtask = "";
    $("#origin").value = $("#case-search").value = "";
    $("#negatives").checked = $("#with-images").checked = false;
    renderPillars();
    renderSubtasks();
    renderCases();
  });
  for (const id of ["origin", "negatives", "case-search", "with-images"]) $("#" + id).addEventListener("input", renderCases);
  renderPillars();
  renderSubtasks();
  renderCases();

  const categories = {
    division: "分裂与死亡", mito: "线粒体", er: "内质网", edge: "边缘与肌动蛋白",
    focus: "光学与对焦", tissue: "组织学", fluorescence: "多通道荧光", capture: "真机采集",
  };
  const integratedResourceNames = new Set(["相衬 HeLa 与染色体荧光对照", "FF-QPCM 线粒体动态", "C-iSCAT 内质网重塑"]);
  function sourceCategories(source) {
    if (source.categories) return source.categories;
    if (source.name.startsWith("OpenFlexure")) return ["capture", "focus", "tissue"];
    if (/^BBBC00/.test(source.name)) return ["focus", "fluorescence"];
    if (/^BBBC021/.test(source.name)) return ["fluorescence"];
    if (/MIDOG|GlaS|PanNuke|IGNITE|CRC/.test(source.name)) return ["tissue"];
    return ["division"];
  }
  function sourcePillars(source) {
    if (source.pillars) return source.pillars;
    const cats = sourceCategories(source);
    if (cats.includes("focus")) return ["state", "data"];
    if (cats.includes("tissue") || /^BBBC021/.test(source.name)) return ["data"];
    return ["event"];
  }
  for (const [key, name] of Object.entries(names)) $("#source-pillar").append(new Option(name, key));
  for (const [key, label] of Object.entries(categories)) $("#source-category").append(new Option(label, key));
  function renderSources() {
    const pillar = $("#source-pillar").value;
    const category = $("#source-category").value;
    const selected = data.catalog.sources.filter((source) => (!pillar || sourcePillars(source).includes(pillar)) &&
      (!category || sourceCategories(source).includes(category)));
    $("#source-count").textContent = selected.length + " / " + data.catalog.sources.length + " 项资源";
    $("#source-list").replaceChildren(...selected.map((source) => {
      const row = node("article", "", "source-row");
      const head = node("header");
      const used = ["downloaded", "local_verified"].includes(source.status) || integratedResourceNames.has(source.name);
      head.append(node("h3", source.name), pill(used ? "已纳入题库" : "参考索引"));
      const links = node("div", "", "source-links");
      for (const item of source.links) links.append(link(item.label || "原始数据", item.url));
      row.append(head, node("p", source.summary), links);
      return row;
    }));
    if (!selected.length) $("#source-list").append(node("p", "没有符合条件的来源。", "empty"));
  }
  $("#source-pillar").addEventListener("change", renderSources);
  $("#source-category").addEventListener("change", renderSources);
  renderSources();

  const dialog = $("#inspector");
  let selectedCase = null, opener = null, frame = 0, view = "frames", timer = null;
  const viewButtons = [...$("#viewer-tabs").querySelectorAll("button")];
  const play = $("#play");
  function stop() {
    clearInterval(timer);
    timer = null;
    play.textContent = "播放";
    setPressed(play, false);
  }
  function start() {
    if (!selectedCase || selectedCase.frames.length < 2 || view !== "frames") return;
    timer = setInterval(() => {
      frame = (frame + 1) % selectedCase.frames.length;
      drawFrame();
    }, 1000 / Number($("#speed").value));
    play.textContent = "暂停";
    setPressed(play, true);
  }
  function drawFrame() {
    if (!selectedCase.frames.length) return;
    const showingStrip = view === "strip";
    const img = $("#inspect-image");
    img.src = localPath(showingStrip ? selectedCase.strip_image : selectedCase.frames[frame]);
    $("#original").href = img.src;
    img.alt = selectedCase.title + (showingStrip ? "，拼图" : "，第 " + (frame + 1) + " 帧");
    $("#frame-controls").hidden = showingStrip || selectedCase.frames.length < 2;
    $("#filmstrip").hidden = showingStrip || selectedCase.frames.length < 2;
    $("#scrub").value = String(frame + 1);
    $("#frame-meter").textContent = "F" + (frame + 1) + " / " + selectedCase.frames.length;
    [...$("#filmstrip").children].forEach((el, i) => {
      setPressed(el, i === frame);
      if (i === frame) {
        el.setAttribute("aria-current", "true");
        const strip = $("#filmstrip");
        const left = el.getBoundingClientRect().left - strip.getBoundingClientRect().left;
        if (left < 0 || left + el.offsetWidth > strip.clientWidth) {
          strip.scrollLeft += left - (strip.clientWidth - el.offsetWidth) / 2;
        }
      } else el.removeAttribute("aria-current");
    });
    viewButtons.forEach((el) => setPressed(el, el.dataset.view === view));
  }
  function step(value) {
    frame = Math.min(selectedCase.frames.length - 1, Math.max(0, value));
    view = "frames";
    drawFrame();
  }
  function buildTruth(c) {
    const container = $("#truth-content");
    const {answer, key_facts: facts, cannot_confirm: limits, ...metadata} = c.ground_truth;
    container.replaceChildren(node("p", answer));
    appendList(container, "关键证据", facts);
    appendList(container, "证据边界", limits);
    appendList(container, "评分权重", Object.entries(c.rubric).map(([name, weight]) => name + " · " + weight + " 分"));
    if (metadata.reference_overlay) {
      const ref = image(metadata.reference_overlay, "评分用参考叠加图");
      container.append(node("h4", "参考叠图"), ref);
      delete metadata.reference_overlay;
    }
    if (Object.keys(metadata).length) container.append(node("h4", "结构化参考"), node("pre", JSON.stringify(metadata, null, 2)));
  }
  const comparison = [$("#answer-left"), $("#answer-right")];
  const ranked = [...data.leaderboard.tracks.pure_vision.models].sort((a, b) => b.total_score - a.total_score);
  comparison.forEach((select, index) => {
    for (const {model} of ranked) select.append(new Option(modelName(model), model));
    select.selectedIndex = index;
    select.addEventListener("change", () => {
      const other = comparison[1 - index];
      if (other.value === select.value) other.selectedIndex = (select.selectedIndex + 1) % ranked.length;
      drawArena(selectedCase);
    });
  });
  let showAll = false;
  $("#compare-all").addEventListener("click", () => {
    showAll = !showAll;
    setPressed($("#compare-all"), showAll);
    $("#compare-all").textContent = showAll ? "双模型对照" : "全部回答";
    comparison.forEach(select => select.hidden = showAll);
    drawArena(selectedCase);
  });
  function responseCard(model, record) {
    const article = node("article", "", "response");
    const head = node("header");
    head.append(node("h4", modelName(model)));
    if (record.quality?.total_score != null) {
      head.append(pill((record.quality.total_score * 100).toFixed(1) + " 分"));
    }
    article.append(head);
    if (record.error) {
      article.append(node("p", /timeout/i.test(record.error) ? "本题超时，未计分" : record.error));
      return article;
    }
    const parsed = record.parsed || {};
    if (typeof parsed.answer === "string") {
      article.append(node("p", parsed.answer));
      if (Array.isArray(parsed.evidence)) appendList(article, "证据", parsed.evidence);
      if (Array.isArray(parsed.cannot_confirm)) appendList(article, "判断边界", parsed.cannot_confirm);
      const detail = node("details");
      detail.append(node("summary", "完整作答"), node("pre", record.response));
      article.append(detail);
    } else {
      article.append(node("pre", record.response));
    }
    return article;
  }
  function drawArena(c) {
    const answers = data.predictions.pure_vision[c.id];
    const grid = node("div", "", "arena-grid");
    const ids = showAll ? ranked.map(row => row.model) : comparison.map(select => select.value);
    for (const id of ids) grid.append(responseCard(id, answers[id]));
    $("#arena-content").replaceChildren(grid);
  }

  let zoom = 1;
  function setZoom(value) {
    const stage = $(".viewer-stage");
    const centerX = (stage.scrollLeft + stage.clientWidth / 2) / zoom;
    const centerY = (stage.scrollTop + stage.clientHeight / 2) / zoom;
    zoom = Math.max(1, Math.min(4, value));
    stage.style.setProperty("--zoom", zoom);
    stage.scrollLeft = centerX * zoom - stage.clientWidth / 2;
    stage.scrollTop = centerY * zoom - stage.clientHeight / 2;
    $("#zoom-reset").textContent = zoom * 100 + "%";
    $("#zoom-out").disabled = zoom === 1;
    $("#zoom-in").disabled = zoom === 4;
  }
  $("#zoom-in").addEventListener("click", () => setZoom(zoom + 0.5));
  $("#zoom-out").addEventListener("click", () => setZoom(zoom - 0.5));
  $("#zoom-reset").addEventListener("click", () => setZoom(1));
  $("#inspect-image").addEventListener("dblclick", () => setZoom(zoom === 1 ? 2 : 1));
  function navigate(offset) {
    const index = visible.indexOf(selectedCase) + offset;
    if (visible[index]) openInspector(visible[index], $("#case-grid").children[index]);
  }
  $("#previous").addEventListener("click", () => navigate(-1));
  $("#next").addEventListener("click", () => navigate(1));
  function openInspector(c, cardButton) {
    stop();
    selectedCase = c;
    opener = cardButton;
    $("#previous").disabled = visible.indexOf(c) <= 0;
    $("#next").disabled = visible.indexOf(c) >= visible.length - 1;
    setZoom(1);
    frame = 0;
    view = "frames";
    $("#inspect-title").textContent = c.title;
    $("#inspect-meta").textContent = [c.id, names[c.pillar], c.modality, c.source_name].join(" / ");
    const notice = $("#media-note");
    notice.replaceChildren();
    if (!c.frames.length) {
      notice.append("使用内部链接可查看本题图像。");
    } else if (c.credit) {
      notice.append(c.credit.author + " · " + c.credit.note);
      if (c.credit.license_url) notice.append(" ", link(c.credit.license, c.credit.license_url));
    }
    if (c.mediaNote) notice.append(c.mediaNote);
    if (c.source_url) notice.append(" ", link("原始来源", c.source_url));
    $("#case-viewer").hidden = !c.frames.length;
    $("#inspect-prompt").textContent = c.prompt_question;
    $("#prompt-copy-status").textContent = "";
    $("#truth").open = false;
    buildTruth(c);
    drawArena(c);
    $("#viewer-tabs").hidden = !c.strip_image;
    $("#filmstrip").scrollLeft = 0;
    $("#scrub").max = String(c.frames.length);
    $("#scrub").disabled = c.frames.length < 2;
    play.disabled = c.frames.length < 2;
    $("#filmstrip").replaceChildren(...c.frames.map((path, index) => {
      const thumbnail = button("", () => { stop(); step(index); });
      thumbnail.setAttribute("aria-label", "第 " + (index + 1) + " 帧");
      thumbnail.append(image(path, ""), node("span", "F" + (index + 1)));
      return thumbnail;
    }));
    drawFrame();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    $("#close-inspect").focus();
  }
  window.addEventListener("media-ready", () => {
    setupShowcase();
    renderCases();
    if (dialog.open) openInspector(selectedCase, $("#case-grid").children[visible.indexOf(selectedCase)]);
  });
  $("#close-inspect").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { stop(); opener?.focus(); });
  dialog.addEventListener("keydown", (event) => {
    if (!selectedCase?.frames.length || !["ArrowLeft", "ArrowRight"].includes(event.key) || ["INPUT", "SELECT", "TEXTAREA"].includes(event.target.tagName)) return;
    event.preventDefault();
    stop();
    step(frame + (event.key === "ArrowLeft" ? -1 : 1));
  });
  play.addEventListener("click", () => timer === null ? start() : stop());
  $("#speed").addEventListener("change", () => { if (timer !== null) { stop(); start(); } });
  $("#scrub").addEventListener("input", (event) => { stop(); step(Number(event.target.value) - 1); });
  viewButtons.forEach((el) => el.addEventListener("click", () => { stop(); view = el.dataset.view; setZoom(1); drawFrame(); }));

  async function copy(text, scope) {
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(text); return true; } catch { /* local file fallback */ }
    }
    const field = node("textarea");
    const active = document.activeElement;
    field.value = text;
    field.style.position = "fixed";
    field.style.opacity = "0";
    scope.append(field);
    field.select();
    try { return document.execCommand("copy"); }
    catch { return false; }
    finally { field.remove(); active?.focus(); }
  }
  document.querySelectorAll("[data-copy]").forEach((el) => el.addEventListener("click", async () => {
    const copied = await copy($("#inspect-prompt").textContent, dialog);
    $("#prompt-copy-status").textContent = copied ? "已复制" : "可选中文本手动复制";
  }));
})();
