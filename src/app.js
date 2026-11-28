import { createProject, validateProject, clone, line, rectangle, floodFill, flipCel, addLayer, addFrame, composite, History } from './model.js';
import { demoProject } from './demo.js';
const $ = (id) => document.getElementById(id), canvas = $('art-canvas'), ctx = canvas.getContext('2d'), overlay = $('overlay'), ox = overlay.getContext('2d');
const STORAGE = 'pixel-loom-project-v1';
let p = demoProject(), frame = 0, layer = 1, tool = 'pencil', color = '#a5d39b', zoom = 6, history = new History(), stroke = null, playing = false, timer, toastTimer, saveTimer;
let restoreFailed = false;
try {
    const saved = localStorage.getItem(STORAGE);
    if (saved)
        p = validateProject(JSON.parse(saved));
}
catch {
    restoreFailed = true;
}
layer = Math.min(layer, p.layers.length - 1);
function toast(msg) { $('toast').textContent = msg; $('toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 3600); }
function autosave() { clearTimeout(saveTimer); $('save-status').textContent = 'Saving in this browser…'; saveTimer = setTimeout(() => { try {
    localStorage.setItem(STORAGE, JSON.stringify(p));
    $('save-status').textContent = 'Saved in this browser';
}
catch {
    $('save-status').textContent = 'Save a project backup';
    toast('Browser storage is full or unavailable. Save a project file to keep your work.');
} }, 350); }
function clampSelection() { frame = Math.min(frame, p.frames.length - 1); layer = Math.min(layer, p.layers.length - 1); }
function transact(fn) { finishStroke(); pause(); const before = clone(p); try {
    fn();
    if (JSON.stringify(before) !== JSON.stringify(p)) {
        history.push(before);
        clampSelection();
        autosave();
    }
    render();
}
catch (e) {
    p = before;
    toast(e.message);
    render();
} }
function putImage(target, sourceFrame) { target.width = p.width; target.height = p.height; target.getContext('2d').putImageData(new ImageData(composite(p, sourceFrame), p.width, p.height), 0, 0); }
function renderArt() {
    canvas.width = p.width;
    canvas.height = p.height;
    canvas.style.width = `${p.width * zoom}px`;
    canvas.style.height = `${p.height * zoom}px`;
    $('canvas-wrap').style.width = `${p.width * zoom}px`;
    $('canvas-wrap').style.height = `${p.height * zoom}px`;
    if ($('onion').checked && !playing && frame > 0) {
        const temp = document.createElement('canvas');
        putImage(temp, frame - 1);
        ctx.globalAlpha = .22;
        ctx.drawImage(temp, 0, 0);
        ctx.globalAlpha = 1;
        const current = document.createElement('canvas');
        putImage(current, frame);
        ctx.drawImage(current, 0, 0);
    }
    else
        ctx.putImageData(new ImageData(composite(p, frame), p.width, p.height), 0, 0);
    overlay.width = p.width * zoom;
    overlay.height = p.height * zoom;
    if ($('grid').checked && zoom >= 5) {
        ox.strokeStyle = '#e5f1de22';
        ox.lineWidth = 1;
        ox.beginPath();
        for (let x = 0; x <= p.width; x++) {
            ox.moveTo(x * zoom + .5, 0);
            ox.lineTo(x * zoom + .5, overlay.height);
        }
        for (let y = 0; y <= p.height; y++) {
            ox.moveTo(0, y * zoom + .5);
            ox.lineTo(overlay.width, y * zoom + .5);
        }
        ox.stroke();
    }
    if ($('mirror').checked && !playing) {
        ox.strokeStyle = '#eed49b70';
        ox.setLineDash([3, 3]);
        ox.beginPath();
        ox.moveTo(overlay.width / 2, 0);
        ox.lineTo(overlay.width / 2, overlay.height);
        ox.stroke();
        ox.setLineDash([]);
    }
    putImage($('preview'), frame);
    $('preview-frame').textContent = `${String(frame + 1).padStart(2, '0')} / ${String(p.frames.length).padStart(2, '0')}`;
    $('zoom-label').textContent = `${zoom * 100}%`;
}
function renderPalette() { const root = $('palette'); root.replaceChildren(); p.palette.forEach(c => { const b = document.createElement('button'); b.className = `swatch${c === color ? ' selected' : ''}`; b.style.backgroundColor = c; b.title = c; b.setAttribute('aria-label', `Use color ${c}`); b.setAttribute('aria-pressed', String(c === color)); b.onclick = () => chooseColor(c); root.append(b); }); }
function chooseColor(c) { if (!/^#[0-9a-f]{6}$/i.test(c)) {
    toast('Use a six-digit hexadecimal color, like #a5d39b.');
    $('hex-input').value = color;
    return;
} color = c.toLowerCase(); $('color-input').value = color; $('hex-input').value = color; renderPalette(); }
function renderFrames() { const root = $('frames'); root.replaceChildren(); p.frames.forEach((_, i) => { const b = document.createElement('button'); b.className = `frame${i === frame ? ' active' : ''}`; b.setAttribute('aria-label', `Select frame ${i + 1}`); b.setAttribute('aria-pressed', String(i === frame)); const thumb = document.createElement('canvas'); putImage(thumb, i); b.append(thumb); const label = document.createElement('span'); label.innerHTML = `<span>${String(i + 1).padStart(2, '0')}</span><span>●</span>`; b.append(label); b.onclick = () => { finishStroke(); pause(); frame = i; render(); }; root.append(b); }); $('frame-count').textContent = `${p.frames.length} frame${p.frames.length === 1 ? '' : 's'}`; $('delete-frame').disabled = p.frames.length === 1; }
function renderLayers() { const root = $('layers'); root.replaceChildren(); for (let i = p.layers.length - 1; i >= 0; i--) {
    const l = p.layers[i], row = document.createElement('div');
    row.className = `layer${i === layer ? ' active' : ''}`;
    const vis = document.createElement('button');
    vis.className = 'visibility';
    vis.textContent = l.visible ? '◉' : '○';
    vis.setAttribute('aria-label', `${l.visible ? 'Hide' : 'Show'} layer ${l.name}`);
    vis.onclick = () => transact(() => { l.visible = !l.visible; });
    const thumb = document.createElement('canvas');
    thumb.width = p.width;
    thumb.height = p.height;
    const tc = thumb.getContext('2d');
    p.frames[frame].cels[i].forEach((c, n) => { if (c) {
        tc.fillStyle = c;
        tc.fillRect(n % p.width, Math.floor(n / p.width), 1, 1);
    } });
    const select = document.createElement('button');
    select.className = 'select-layer';
    select.textContent = l.name;
    select.title = l.name;
    select.setAttribute('aria-label', `Select layer ${l.name}`);
    select.setAttribute('aria-pressed', String(i === layer));
    select.onclick = () => { finishStroke(); layer = i; render(); };
    const count = document.createElement('span');
    count.textContent = String(i + 1).padStart(2, '0');
    row.append(vis, thumb, select, count);
    root.append(row);
} $('opacity').value = String(p.layers[layer].opacity); $('opacity-value').value = `${p.layers[layer].opacity}%`; $('layer-up').disabled = layer === p.layers.length - 1; $('layer-down').disabled = layer === 0; $('delete-layer').disabled = p.layers.length === 1; }
function render() { clampSelection(); renderArt(); renderFrames(); renderLayers(); renderPalette(); $('document-name').textContent = p.name; $('dimensions').textContent = `${p.width} × ${p.height}`; $('canvas-label').textContent = `${p.width} × ${p.height} PIXELS`; $('fps').value = String(p.fps); $('undo').disabled = !history.undo.length; $('redo').disabled = !history.redo.length; }
function fit() { const r = $('stage').getBoundingClientRect(); zoom = Math.max(1, Math.min(16, Math.floor(Math.min((r.width - 42) / p.width, Math.min(r.height - 90, Math.max(240, window.innerHeight - 280)) / p.height)))); renderArt(); }
function setTool(value) { finishStroke(); pause(); tool = value; document.querySelectorAll('[data-tool]').forEach(b => { b.classList.toggle('active', b.dataset.tool === tool); b.setAttribute('aria-pressed', String(b.dataset.tool === tool)); }); }
function point(e) { const r = canvas.getBoundingClientRect(); return { x: Math.max(0, Math.min(p.width - 1, Math.floor((e.clientX - r.left) / r.width * p.width))), y: Math.max(0, Math.min(p.height - 1, Math.floor((e.clientY - r.top) / r.height * p.height))) }; }
function applyStroke(pos) {
    const c = tool === 'eraser' ? null : color, size = Number($('brush-size').value), mirror = $('mirror').checked;
    if (tool === 'line' || tool === 'rectangle') {
        p.frames[frame].cels[layer] = clone(stroke.before.frames[frame].cels[layer]);
        if (tool === 'line')
            line(p, frame, layer, stroke.start.x, stroke.start.y, pos.x, pos.y, c, size, mirror);
        else
            rectangle(p, frame, layer, stroke.start, pos, c, $('filled').checked);
    }
    else
        line(p, frame, layer, stroke.last.x, stroke.last.y, pos.x, pos.y, c, size, mirror);
    stroke.last = pos;
    renderArt();
}
canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || playing)
        return;
    e.preventDefault();
    finishStroke();
    canvas.focus();
    const pos = point(e);
    if (tool === 'picker') {
        const data = composite(p, frame), n = (pos.y * p.width + pos.x) * 4;
        if (data[n + 3])
            chooseColor('#' + [data[n], data[n + 1], data[n + 2]].map(v => v.toString(16).padStart(2, '0')).join(''));
        else
            toast('That pixel is transparent.');
        return;
    }
    if (!p.layers[layer].visible || p.layers[layer].opacity === 0) {
        toast('Show the active layer and raise its opacity before drawing.');
        return;
    }
    if (tool === 'fill') {
        transact(() => floodFill(p, frame, layer, pos.x, pos.y, color));
        return;
    }
    stroke = { before: clone(p), start: pos, last: pos, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
    applyStroke(pos);
});
canvas.addEventListener('pointermove', e => { const pos = point(e); $('coordinates').textContent = `X ${String(pos.x).padStart(2, '0')}   Y ${String(pos.y).padStart(2, '0')}   ·   ${p.layers[layer].name}`; if (stroke && stroke.id === e.pointerId)
    applyStroke(pos); });
function finishStroke(cancel = false) { if (!stroke)
    return; const before = stroke.before; stroke = null; if (cancel)
    p = before;
else if (JSON.stringify(before) !== JSON.stringify(p)) {
    history.push(before);
    autosave();
} render(); }
canvas.addEventListener('pointerup', () => finishStroke());
canvas.addEventListener('pointercancel', () => finishStroke(true));
canvas.addEventListener('lostpointercapture', () => finishStroke());
function pause() { if (!playing)
    return; clearInterval(timer); playing = false; document.body.classList.remove('playing'); $('play').innerHTML = '▶ <span>Play</span>'; $('play').setAttribute('aria-label', 'Play animation'); $('preview-mode').textContent = 'LIVE PREVIEW'; renderArt(); }
function play() { finishStroke(); if (playing) {
    pause();
    return;
} if (p.frames.length < 2) {
    toast('Add another frame to play a flipbook.');
    return;
} playing = true; document.body.classList.add('playing'); $('play').innerHTML = 'Ⅱ <span>Pause</span>'; $('play').setAttribute('aria-label', 'Pause animation'); $('preview-mode').textContent = `PLAYING · ${p.fps} FPS`; timer = setInterval(() => { frame = (frame + 1) % p.frames.length; renderArt(); document.querySelectorAll('.frame').forEach((b, i) => { b.classList.toggle('active', i === frame); b.setAttribute('aria-pressed', String(i === frame)); }); }, 1000 / p.fps); }
function undo() { finishStroke(); pause(); const restored = history.back(p); if (restored) {
    p = restored;
    clampSelection();
    autosave();
    render();
} }
function redo() { finishStroke(); pause(); const restored = history.forward(p); if (restored) {
    p = restored;
    clampSelection();
    autosave();
    render();
} }
function loadProject(project) { finishStroke(); pause(); p = project; frame = 0; layer = Math.min(1, p.layers.length - 1); history = new History(); $('coordinates').textContent = 'Move your cursor onto the canvas'; render(); fit(); autosave(); }
function filename() { return p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pixel-loom'; }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }
function save() { finishStroke(); download(new Blob([JSON.stringify(p)], { type: 'application/json' }), `${filename()}.pixel-loom.json`); toast('Editable project downloaded. Keep this file as your backup.'); }
function exportPNG(sheet = false) { finishStroke(); pause(); const scale = Number($('export-scale').value), count = sheet ? p.frames.length : 1, w = p.width * scale * count, h = p.height * scale; if (w > 16384 || w * h > 16777216) {
    toast('This sheet is too large at that scale. Choose a smaller PNG scale.');
    return;
} const out = document.createElement('canvas'); out.width = w; out.height = h; const c = out.getContext('2d'); c.imageSmoothingEnabled = false; for (let n = 0; n < count; n++) {
    const img = document.createElement('canvas');
    putImage(img, sheet ? n : frame);
    c.drawImage(img, n * p.width * scale, 0, p.width * scale, p.height * scale);
} out.toBlob(blob => { if (!blob) {
    toast('PNG export failed. Try a smaller scale.');
    return;
} download(blob, `${filename()}-${sheet ? 'sheet' : `frame-${frame + 1}`}${scale > 1 ? `-${scale}x` : ''}.png`); toast(`${sheet ? 'Sprite sheet' : 'Frame'} exported as transparent PNG.`); }, 'image/png'); }
function confirmReplace() { return window.confirm('Replace the current project? Save a project file first if you want to keep it.'); }
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
$('color-input').oninput = e => chooseColor(e.target.value);
$('hex-input').oninput = e => { if (/^#[0-9a-f]{6}$/i.test(e.target.value))
    chooseColor(e.target.value); };
$('hex-input').onchange = e => chooseColor(e.target.value);
$('add-color').onclick = () => { if (p.palette.includes(color)) {
    toast('That color is already in your palette.');
    return;
} if (p.palette.length >= 48) {
    toast('The palette holds up to 48 colors.');
    return;
} transact(() => p.palette.push(color)); };
$('undo').onclick = undo;
$('redo').onclick = redo;
$('play').onclick = play;
$('fit').onclick = fit;
$('zoom-in').onclick = () => { zoom = Math.min(24, zoom + 1); renderArt(); };
$('zoom-out').onclick = () => { zoom = Math.max(1, zoom - 1); renderArt(); };
$('grid').onchange = renderArt;
$('onion').onchange = renderArt;
$('mirror').onchange = renderArt;
$('flip').onclick = () => transact(() => flipCel(p, frame, layer));
$('fps').onchange = () => transact(() => { p.fps = Math.max(1, Math.min(24, Math.round(Number($('fps').value) || 1))); });
$('add-frame').onclick = () => transact(() => { frame = addFrame(p, frame, true); });
$('blank-frame').onclick = () => transact(() => { frame = addFrame(p, frame, false); });
$('delete-frame').onclick = () => { if (p.frames.length > 1)
    transact(() => p.frames.splice(frame, 1)); };
$('add-layer').onclick = () => transact(() => { layer = addLayer(p, `Layer ${p.layers.length + 1}`); });
$('delete-layer').onclick = () => { if (p.layers.length > 1)
    transact(() => { p.layers.splice(layer, 1); p.frames.forEach(f => f.cels.splice(layer, 1)); }); };
$('opacity').oninput = () => { $('opacity-value').value = `${$('opacity').value}%`; };
$('opacity').onchange = () => { const v = Number($('opacity').value); transact(() => { p.layers[layer].opacity = v; }); };
function moveLayer(delta) { transact(() => { const next = layer + delta; if (next < 0 || next >= p.layers.length)
    return; [p.layers[next], p.layers[layer]] = [p.layers[layer], p.layers[next]]; p.frames.forEach(f => { [f.cels[next], f.cels[layer]] = [f.cels[layer], f.cels[next]]; }); layer = next; }); }
$('layer-up').onclick = () => moveLayer(1);
$('layer-down').onclick = () => moveLayer(-1);
$('rename-layer').onclick = () => { pause(); $('layer-name').value = p.layers[layer].name; $('rename-dialog').showModal(); };
$('rename-form').onsubmit = e => { if (e.submitter.value === 'rename')
    transact(() => { p.layers[layer].name = $('layer-name').value.trim() || 'Layer'; }); };
$('new-btn').onclick = () => { finishStroke(); pause(); $('new-dialog').showModal(); };
$('new-form').onsubmit = e => { if (e.submitter.value !== 'create')
    return; try {
    loadProject(createProject(Number($('new-width').value), Number($('new-height').value), $('new-name').value.trim()));
    toast('Fresh canvas ready.');
}
catch (error) {
    e.preventDefault();
    toast(error.message);
} };
$('help-btn').onclick = () => { $('help-dialog').showModal(); };
$('close-help').onclick = () => $('help-dialog').close();
$('save-btn').onclick = save;
$('open-btn').onclick = () => $('project-file').click();
$('import-btn').onclick = () => $('image-file').click();
$('export-png').onclick = () => exportPNG(false);
$('export-sheet').onclick = () => exportPNG(true);
$('project-file').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f)
    return; try {
    if (f.size > 12000000)
        throw new Error('Project files must be smaller than 12 MB.');
    const next = validateProject(JSON.parse(await f.text()));
    if (confirmReplace()) {
        loadProject(next);
        toast('Project opened.');
    }
}
catch (error) {
    toast(`Could not open project: ${error.message}`);
} };
$('image-file').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f)
    return; let bitmap; try {
    if (f.type !== 'image/png')
        throw new Error('Choose a PNG image.');
    if (f.size > 12000000)
        throw new Error('PNG files must be smaller than 12 MB.');
    bitmap = await createImageBitmap(f);
    if (bitmap.width > 128 || bitmap.height > 128)
        throw new Error('Use a PNG up to 128 × 128 pixels. Resize larger art before importing.');
    const next = createProject(bitmap.width, bitmap.height, f.name.replace(/\.png$/i, '')), temp = document.createElement('canvas');
    temp.width = bitmap.width;
    temp.height = bitmap.height;
    const c = temp.getContext('2d');
    c.drawImage(bitmap, 0, 0);
    const data = c.getImageData(0, 0, bitmap.width, bitmap.height).data;
    next.frames[0].cels[0] = Array.from({ length: next.width * next.height }, (_, n) => data[n * 4 + 3] ? '#' + [...data.slice(n * 4, n * 4 + 4)].map(v => v.toString(16).padStart(2, '0')).join('') : null);
    if (confirmReplace()) {
        loadProject(next);
        toast('PNG imported with its transparency intact.');
    }
}
catch (error) {
    toast(error.message);
}
finally {
    bitmap?.close();
} };
$('demo-btn').onclick = () => { if (confirmReplace()) {
    loadProject(demoProject());
    toast('Mosslight cottage is back. Make it your own.');
} };
document.addEventListener('keydown', e => { if (document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))
    return; const k = e.key.toLowerCase(); if (e.ctrlKey || e.metaKey) {
    if (k === 'z') {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
    }
    else if (k === 'y') {
        e.preventDefault();
        redo();
    }
    else if (k === 's') {
        e.preventDefault();
        save();
    }
    return;
} const keys = { b: 'pencil', e: 'eraser', f: 'fill', i: 'picker', l: 'line', r: 'rectangle' }; if (keys[k]) {
    e.preventDefault();
    setTool(keys[k]);
}
else if (k === ' ') {
    e.preventDefault();
    play();
}
else if (k === 'escape') {
    finishStroke(true);
    pause();
} });
window.addEventListener('beforeunload', () => { if (saveTimer) {
    try {
        localStorage.setItem(STORAGE, JSON.stringify(p));
    }
    catch { }
} });
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(fit, 150); });
render();
requestAnimationFrame(fit);
if (restoreFailed)
    toast('Saved browser data could not be restored. The demo is open; your project backup can be opened above.');
