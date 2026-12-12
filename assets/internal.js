"use strict";

// The fragment is consumed locally. Keep the access key out of links and storage.
(() => {
  const data = window.__MICROWORLD_BENCH__;
  const $ = selector => document.querySelector(selector);
  const form = $("#access-form");
  const dialog = $("#access-dialog");
  const status = $("#access-status");
  const toggle = $("#access-toggle");
  const media = new Map();
  let loading = false;
  let unlocked = false;
  let teamLink = "";

  function parseToken(input) {
    const value = input.trim();
    const fragment = value.includes("#") ? value.slice(value.indexOf("#") + 1) : value;
    return new URLSearchParams(fragment).get("access") || fragment;
  }

  const atlasNote = $("#atlas-note");
  const publicNote = atlasNote.textContent;
  function downloadImages() {
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("GET", "./assets/internal.bin");
      request.responseType = "arraybuffer";
      const failed = () => reject(new Error("素材下载失败，请检查网络后重新打开内部链接。"));
      request.onerror = request.onabort = failed;
      request.onprogress = ({loaded, total, lengthComputable}) => {
        const progress = lengthComputable && total
          ? Math.floor(100 * loaded / total) + "%"
          : (loaded / 1048576).toFixed(1) + " MB";
        toggle.textContent = "下载 " + progress;
        atlasNote.textContent = "正在下载 35 题的图像（" + progress + "），可先浏览问答和评分。";
        if (dialog.open) status.textContent = atlasNote.textContent;
      };
      request.onload = () => {
        if (request.status !== 200) return failed();
        toggle.textContent = "解密中…";
        status.textContent = atlasNote.textContent = "正在解密 35 题的图像…";
        resolve(new Uint8Array(request.response));
      };
      request.send();
    });
  }

  async function decrypt(token) {
    if (!/^[\w-]{43}$/.test(token)) throw new Error("请粘贴完整的内部链接或访问码。");
    const encoded = token.replaceAll("-", "+").replaceAll("_", "/") + "=";
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["decrypt"]);
    const encrypted = await downloadImages();
    const plain = await crypto.subtle.decrypt(
      {name: "AES-GCM", iv: encrypted.subarray(0, 12)}, key, encrypted.subarray(12)
    );
    const start = 4 + new DataView(plain).getUint32(0);
    const index = JSON.parse(new TextDecoder().decode(new Uint8Array(plain, 4, start - 4)));
    for (const [path, [offset, length]] of Object.entries(index.files)) {
      const image = new Blob([new Uint8Array(plain, start + offset, length)], {type: "image/jpeg"});
      media.set(path, URL.createObjectURL(image));
    }
    for (const item of data.manifest.cases) {
      const pack = index.cases[item.id];
      if (!pack) continue;
      item.frames = pack.frames;
      item.strip_image = pack.strip_image;
      item.mediaNote = pack.note;
      if (pack.reference) item.ground_truth.reference_overlay = pack.reference;
    }
    data.showcase.push(...index.showcase);
  }

  async function unlock(input) {
    if (loading || unlocked) return;
    loading = true;
    const token = parseToken(input);
    form.reset();
    toggle.textContent = "加载图像…";
    status.textContent = atlasNote.textContent = "正在连接，准备下载内部图像…";
    form.querySelector("button").disabled = true;
    try {
      await decrypt(token);
      unlocked = true;
      teamLink = location.origin + location.pathname + "#access=" + token;
      toggle.textContent = "内部图谱 · 50 题";
      atlasNote.textContent = "50 题图像已就绪。可逐帧播放、放大细节或并排对照模型回答。";
      $("#team-options").hidden = false;
      form.hidden = true;
      status.textContent = "";
      if (dialog.open) dialog.close();
      window.dispatchEvent(new Event("media-ready"));
    } catch (error) {
      atlasNote.textContent = publicNote;
      toggle.textContent = "内部访问";
      status.textContent = error.name === "OperationError" ? "访问码不匹配，请检查内部链接。" :
        error.name === "TypeError" ? "素材加载失败，请检查网络并通过 HTTPS 打开网站。" : error.message;
      if (!dialog.open) dialog.showModal();
    } finally {
      form.querySelector("button").disabled = false;
      loading = false;
    }
  }

  function readFragment() {
    if (!location.hash.startsWith("#access=")) return;
    const input = location.hash;
    history.replaceState(null, "", location.pathname + location.search);
    unlock(input);
  }

  window.microscopyMedia = media;
  toggle.addEventListener("click", () => {
    if (loading) status.textContent = atlasNote.textContent;
    dialog.showModal();
  });
  $("#close-access").addEventListener("click", () => dialog.close());
  form.addEventListener("submit", event => {
    event.preventDefault();
    unlock($("#access-value").value);
  });
  $("#team-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(teamLink);
      status.textContent = "已复制内部链接，请仅在团队内分享。";
    } catch {
      status.textContent = "浏览器未允许复制，请从内部入口文件复制链接。";
    }
  });
  $("#team-lock").addEventListener("click", () => location.reload());
  window.addEventListener("hashchange", readFragment);
  readFragment();
})();
