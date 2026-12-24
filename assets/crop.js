// Floriqa — crop a photo to the platform frame before upload (uses Cropper.js)
(function () {
  const CSS = "https://cdn.jsdelivr.net/npm/cropperjs@1.6.2/dist/cropper.min.css";
  const JS = "https://cdn.jsdelivr.net/npm/cropperjs@1.6.2/dist/cropper.min.js";
  let ready = null;
  const load = () => ready ||= new Promise((res, rej) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = CSS; document.head.appendChild(l);
    const s = document.createElement("script"); s.src = JS; s.onload = res; s.onerror = rej; document.head.appendChild(s);
  });

  // aspect: 1 = square. Returns a File (JPEG) or null if cancelled.
  window.Floriqa.cropImage = async function (file, { aspect = 1, title = "Crop the photo", maxSize = 1400, start = null } = {}) {
    if (!file || !file.type.startsWith("image/")) return file;
    await load();
    const url = URL.createObjectURL(file);
    return new Promise((resolve) => {
      const box = document.createElement("div");
      box.className = "card modal";
      box.style.cssText = "display:flex;flex-direction:column;gap:.8rem";
      box.innerHTML = `
        <div class="toolbar" style="margin:0"><h3 class="grow">${title}</h3></div>
        <p class="muted" style="margin:0">Drag to move · scroll or pinch to zoom · the frame is the exact shape shown on floriqa.xyz</p>
        <div style="flex:1;min-height:0;background:rgba(0,0,0,.4);border-radius:10px;overflow:hidden"><img src="${url}" style="display:block;max-width:100%"></div>
        <div class="toolbar" style="margin:0">
          <button class="btn small" data-z="0.1">Zoom +</button><button class="btn small" data-z="-0.1">Zoom −</button>
          <button class="btn small" data-r="90">Rotate</button><button class="btn small" data-reset>Reset</button>
          <span class="grow"></span>
          <button class="btn" data-cancel>Cancel</button><button class="btn primary" data-ok>Use this crop</button>
        </div>`;
      document.body.appendChild(box);
      const img = box.querySelector("img");
      const cropper = new window.Cropper(img, {
        aspectRatio: aspect, viewMode: 1, dragMode: "move", autoCropArea: 1,
        background: false, guides: false, center: true, cropBoxMovable: false, cropBoxResizable: false, toggleDragModeOnDblclick: false,
        ready() { // repart du dernier cadrage : même zoom, même endroit
          if (!start?.w) return; if (start.r) cropper.rotateTo(start.r);
          const n = cropper.getCanvasData(), b = cropper.getCropBoxData(), k = b.width / (start.w * n.naturalWidth);
          cropper.zoomTo(k); const c = cropper.getCanvasData(); cropper.setCanvasData({ left: b.left - start.x * c.width, top: b.top - start.y * c.height });
        },
      });
      const done = (val) => { cropper.destroy(); box.remove(); URL.revokeObjectURL(url); resolve(val); };
      box.querySelectorAll("[data-z]").forEach((b) => b.onclick = () => cropper.zoom(+b.dataset.z));
      box.querySelector("[data-r]").onclick = () => cropper.rotate(90);
      box.querySelector("[data-reset]").onclick = () => cropper.reset();
      box.querySelector("[data-cancel]").onclick = () => done(null);
      box.querySelector("[data-ok]").onclick = () => {
        const w = aspect >= 1 ? maxSize : Math.round(maxSize * aspect);
        const h = Math.round(w / aspect), d = cropper.getData(), n = cropper.getCanvasData();
        const at = { x: d.x / n.naturalWidth, y: d.y / n.naturalHeight, w: d.width / n.naturalWidth, r: d.rotate || 0 }; // en proportion de la photo entière
        cropper.getCroppedCanvas({ width: w, height: h, imageSmoothingQuality: "high", fillColor: "#000" }).toBlob((blob) => {
          const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
          done(blob ? Object.assign(new File([blob], name, { type: "image/jpeg" }), { crop: at }) : null);
        }, "image/jpeg", 0.88);
      };
    });
  };

  // retrouve où une photo carrée déjà recadrée se trouve dans la photo entière (photos recadrées avant que la position soit gardée)
  window.Floriqa.findCrop = async function (full, cut) {
    const [A, B] = await Promise.all([full, cut].map((f) => createImageBitmap(f, { imageOrientation: "from-image" }))), min = Math.min(A.width, A.height);
    const grey = (im, w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; return o; };
    const search = (size, grid, sizes, near) => {
      const k = size / Math.max(A.width, A.height), W = Math.round(A.width * k), H = Math.round(A.height * k), F = grey(A, W, H); let best = { e: 1e9 };
      for (const f of sizes) {
        const n = Math.round(f * min * k); if (n < 12 || n > W || n > H) continue;
        const T = grey(B, n, n), pt = []; for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) { const x = Math.floor((i + .5) * n / grid), y = Math.floor((j + .5) * n / grid); pt.push([x, y, T[y * n + x]]); }
        const x0 = near ? Math.max(0, Math.round(near.x * W) - 5) : 0, x1 = near ? Math.min(W - n, Math.round(near.x * W) + 5) : W - n, y0 = near ? Math.max(0, Math.round(near.y * H) - 5) : 0, y1 = near ? Math.min(H - n, Math.round(near.y * H) + 5) : H - n;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { let e = 0; const lim = best.e * pt.length; for (const p of pt) { e += Math.abs(F[(y + p[1]) * W + x + p[0]] - p[2]); if (e > lim) break; } e /= pt.length; if (e < best.e) best = { e, f, x: x / W, y: y / H, w: n / W }; }
      }
      return best;
    };
    const range = (a, b, s) => { const o = []; for (let v = a; v <= b + 1e-9; v += s) o.push(v); return o; };
    let r = search(150, 14, range(.16, 1, .02)); if (r.e > 40) return null;
    r = search(420, 24, range(Math.max(.1, r.f - .03), Math.min(1, r.f + .03), .005), r); r = search(900, 32, range(Math.max(.1, r.f - .006), Math.min(1, r.f + .006), .002), r);
    return r.e < 14 ? { x: r.x, y: r.y, w: r.w, r: 0 } : null;
  };
})();
