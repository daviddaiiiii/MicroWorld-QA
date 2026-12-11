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
  const localPath = (path) => "./" + path.split("/").map(encodeURIComponent).join("/");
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
    ["已验证案例", counts.total], ["Event 识别", counts.by_pillar.event],
    ["State 状态", counts.by_pillar.state], ["Data 理解", counts.by_pillar.data], ["目标模型", models.length],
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
  const showcaseButtons = data.showcase.map((mode, index) => button(mode.title, () => setShowcase(index)));
  $("#showcase-modes").append(...showcaseButtons);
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
  setShowcase(0);

  const qualityKeys = ["total_score", "visual_accuracy", "reliability_honesty", "actionability",
                       "event_score", "state_score", "data_score"];
  const boardColumns = [
    ["label", "模型"], ["total_score", "总分"], ["visual_accuracy", "视觉准确度"],
    ["reliability_honesty", "可靠性抗幻觉"], ["actionability", "具身可执行性"],
    ["event_score", "Event"], ["state_score", "State"], ["data_score", "Data"],
    ["p50_latency_s", "P50 耗时 & 分级"], ["avg_total_tokens", "Token 消耗"], ["status", "覆盖状态"],
  ];
  let activeTrack = "pure_vision", sortKey = "total_score", descending = true;
  function boardRows() {
    const results = new Map((data.leaderboard.tracks?.[activeTrack]?.models ?? []).map((row) => [row.model, row]));
    return models.map((model) => {
      const result = results.get(model.id) ?? {};
      const total = result.total_cases ?? counts.total;
      let status = "就绪待跑批";
      if (result.answered > 0) {
        if (result.answered === total && result.total_score != null) {
          status = "已完成 " + result.answered + "/" + total;
        } else if (result.answered < total) {
          const reasons = [];
          if (result.quota_errors) reasons.push(result.quota_errors + " 限流剔除");
          if (result.timeout_errors) reasons.push(result.timeout_errors + " 超时");
          status = result.answered + "/" + total + (reasons.length ? " (" + reasons.join("·") + ")" : "");
        } else {
          status = "待补评分";
        }
      } else if (result.errors) status = "请求待重试";
      return {...result, ...model, status};
    });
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
    const rows = boardRows();
    const output = [];
    for (const group of new Set(models.map((m) => m.group))) {
      const candidates = rows.filter((row) => row.group === group);
      if (sortKey) candidates.sort((a, b) => {
        const av = a[sortKey], bv = b[sortKey];
        if (av == null) return bv == null ? 0 : 1;
        if (bv == null) return -1;
        const cmp = typeof av === "number" ? av - bv : String(av).localeCompare(String(bv), "zh-Hans");
        return descending ? -cmp : cmp;
      });
      const banner = node("tr", "", "group-row");
      const th = node("th", group);
      th.colSpan = boardColumns.length;
      banner.append(th);
      output.push(banner);
      for (const row of candidates) {
        const tr = node("tr");
        for (const [key] of boardColumns) {
          const value = row[key];
          const score = qualityKeys.includes(key);
          let label = value ?? "—";
          if (score && typeof value === "number") label = value.toFixed(1);
          if (key === "p50_latency_s" && typeof value === "number") label = value.toFixed(2) + " s";
          if (key === "avg_total_tokens" && typeof value === "number") label = value.toLocaleString("zh-Hans");
          const td = node(key === "label" ? "th" : "td", String(label), score ? "score-cell" : "");
          if (key === "label") td.scope = "row";
          if (score && typeof value === "number" && Number.isFinite(value)) {
            const bar = node("span", "", "score-bar");
            const fill = node("i");
            fill.style.width = Math.max(0, Math.min(100, value)) + "%";
            bar.style.display = "block";
            bar.setAttribute("aria-hidden", "true");
            bar.append(fill);
            td.append(bar);
            if (row.coverage?.[key] != null) {
              const denom = row.pillar_totals?.[key] ?? row.total_cases;
              td.append(node("small", row.coverage[key] + "/" + denom, "cell-detail"));
            }
          }
          if (key === "p50_latency_s" && typeof value === "number") {
            td.append(node("small", row.realtime_tier ?? "", "cell-detail"));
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
    const entries = Object.entries(Object.assign({}, ...selected));
    $("#subtasks").replaceChildren(...[["", "全部子任务"], ...entries].map(([key, label]) => {
      const el = button(key || label, () => {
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
    const thumbnail = c.strip_image || c.frames[0];
    el.append(thumbnail
      ? image(thumbnail, c.title + " 缩略图", "case-image" + (c.strip_image ? " strip" : ""))
      : node("span", "图像未公开", "case-placeholder"));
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
    const visible = cases.filter((c) => {
      if (activePillar && activePillar !== c.pillar) return false;
      if (activeSubtask && activeSubtask !== c.subtask) return false;
      if (o && o !== origin(c)) return false;
      if ($("#negatives").checked && !c.is_hard_negative) return false;
      const haystack = [c.id, c.title, c.modality, c.source_name, taxonomy[c.pillar][c.subtask]].join(" ").toLocaleLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
    $("#case-count").textContent = visible.length + " / " + cases.length + " 个案例";
    $("#case-grid").replaceChildren(...(visible.length ? visible.map(card) :
      [node("p", "没有符合条件的案例。可清除搜索词或调整筛选。", "empty")]));
  }
  for (const id of ["origin", "negatives", "case-search"]) $("#" + id).addEventListener("input", renderCases);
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
    img.alt = selectedCase.title + (showingStrip ? "，拼图" : "，第 " + (frame + 1) + " 帧");
    $("#frame-controls").hidden = showingStrip;
    $("#filmstrip").hidden = showingStrip || selectedCase.frames.length < 2;
    $("#scrub").value = String(frame + 1);
    $("#frame-meter").textContent = "F" + (frame + 1) + " / " + selectedCase.frames.length;
    [...$("#filmstrip").children].forEach((el, i) => {
      setPressed(el, i === frame);
      if (i === frame) el.setAttribute("aria-current", "true");
      else el.removeAttribute("aria-current");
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
  function responseCard(label, channel, record) {
    const article = node("article", "", "response");
    article.append(node("h4", label), pill(channel));
    if (record.rating || record.state) article.append(node("p", record.rating || record.state, "fineprint"));
    if (record.review) article.append(node("p", record.review, "fineprint"));
    if (record.quality?.total_score != null) {
      article.append(node("p", "单题总分 " + (record.quality.total_score * 100).toFixed(1), "fineprint"));
    }
    const response = record.parsed && Object.keys(record.parsed).length ? record.parsed : (record.response ?? record.error ?? record);
    article.append(node("pre", typeof response === "string" ? response : JSON.stringify(response, null, 2)));
    return article;
  }
  function drawArena(c) {
    const mixed = [];
    for (const [model, response] of Object.entries(data.predictions[activeTrack]?.[c.id] ?? {})) {
      mixed.push(responseCard(modelName(model), data.tracks[activeTrack].label, typeof response === "string" ? {response} : response));
    }
    const arena = $("#arena-content");
    arena.replaceChildren();
    if (mixed.length) {
      const grid = node("div", "", "arena-grid");
      grid.append(...mixed);
      arena.append(grid);
    } else arena.append(node("p", "该案例的模型回答将在跑批后显示。", "fineprint"));
  }
  function openInspector(c, cardButton) {
    stop();
    selectedCase = c;
    opener = cardButton;
    frame = 0;
    view = "frames";
    $("#inspect-title").textContent = c.title;
    $("#inspect-meta").textContent = [c.id, names[c.pillar], c.modality, c.source_name].join(" / ");
    const notice = $("#media-note");
    notice.replaceChildren();
    if (!c.frames.length) {
      notice.append("原图未随本次发布公开，可查看题目、参考答案和模型回答。");
    } else if (c.credit) {
      notice.append(c.credit.author + " · " + c.credit.note);
      if (c.credit.license_url) notice.append(" ", link(c.credit.license, c.credit.license_url));
    }
    if (c.source_url) notice.append(" ", link("原始来源", c.source_url));
    $("#case-viewer").hidden = !c.frames.length;
    $("#inspect-prompt").textContent = c.prompt_question;
    $("#prompt-copy-status").textContent = "";
    $("#truth").open = false;
    buildTruth(c);
    drawArena(c);
    $("#viewer-tabs").hidden = !c.strip_image;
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
    dialog.showModal();
    dialog.scrollTop = 0;
    $("#close-inspect").focus();
  }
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
  viewButtons.forEach((el) => el.addEventListener("click", () => { stop(); view = el.dataset.view; drawFrame(); }));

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
