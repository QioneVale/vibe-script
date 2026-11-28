/* ================= Vibe 脚本 · 界面 ================= */
let VIEW = 'list';
let EDIT_ID = null;
let RAW_OPEN = false;
let EXPORT_FMT = 'md';
let ASSET = { uri: '', name: '', files: [], prefix: '', filter: '全部', sel: new Set(), busy: false };

const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  out: '<svg viewBox="0 0 24 24"><path d="M12 15V4m0 0L8 8m4-4 4 4"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg>',
  wave: '<svg viewBox="0 0 24 24"><path d="M4 12h2l2-5 3 12 3-16 3 12 2-3h1"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h3.4l2 2.4h7.6a2 2 0 0 1 2 2v7.6a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2z"/></svg>'
};

function go(v) {
  VIEW = v;
  closeSheet();
  if (v !== 'editor') EDIT_ID = null;
  render();
  window.scrollTo(0, 0);
}

function render() {
  const app = $('#app');
  const tab = $('#tabbar');
  if (VIEW === 'editor') {
    app.classList.add('nobar');
    app.style.paddingBottom = 'calc(86px + env(safe-area-inset-bottom))';
    tab.style.display = 'none';
    $('#tb-list').classList.remove('on');
    $('#tb-assets').classList.remove('on');
    renderEditor();
    return;
  }
  app.classList.remove('nobar');
  app.style.paddingBottom = '';
  tab.style.display = 'flex';
  $('#tb-list').classList.toggle('on', VIEW === 'list');
  $('#tb-assets').classList.toggle('on', VIEW === 'assets');
  if (VIEW === 'assets') renderAssets(); else renderList();
}

/* ================= 列表 ================= */
function renderList() {
  const list = S.scripts.slice().sort((a, b) => b.updated - a.updated);
  $('#main').innerHTML = `
  <div class="appbar">
    <div style="flex:1;min-width:0">
      <h1>脚本</h1>
      <div class="sub">${list.length ? list.length + ' 个脚本 · 文稿配音频，出手填时间轴' : '文稿 + 音频 → 带时间戳的分镜脚本'}</div>
    </div>
    <button class="icon-btn pri" onclick="newScript()" aria-label="新建">${ICON.plus}</button>
  </div>
  ${list.length ? `<div class="wrap" style="margin-top:4px">${list.map(scriptCard).join('')}</div>` : `
  <div class="empty">
    <div class="ic">${ICON.doc}</div>
    <h3>还没有脚本</h3>
    <p>新建一个，把口播文稿粘进去、选上配好的音频，<br>分句后一镜一镜填时间，导出给 AI。</p>
    <button class="btn pri" onclick="newScript()">新建脚本</button>
  </div>`}`;
}

function scriptCard(s) {
  const st = statsOf(s);
  return `<div class="sitem" onclick="openScript('${s.id}')">
    <div class="mini">${pad2(st.n)}</div>
    <div class="body">
      <h3>${esc(s.title || '未命名脚本')}</h3>
      <div class="meta">
        <span>${st.n ? st.n + ' 镜' : '未分镜'}</span>
        ${st.end ? `<i>·</i><span>${fmtDur(st.end)}${s.audio ? ' / ' + fmtDur(s.audio.duration) : ''}</span>` : ''}
        ${s.audio ? `<i>·</i><span>${esc(s.audio.name)}</span>` : '<i>·</i><span>没选音频</span>'}
        ${st.bad ? `<i>·</i><span class="badge warn">${st.bad} 处时间</span>` : ''}
      </div>
    </div>
    <button class="del" onclick="delScript('${s.id}',event)" aria-label="删除">${ICON.trash}</button>
  </div>`;
}

function newScript() {
  const s = blankScript('');
  S.scripts.unshift(s);
  save();
  EDIT_ID = s.id;
  VIEW = 'editor';
  RAW_OPEN = true;
  render();
  setTimeout(() => toast('先粘文稿、选音频，再点「分句」'), 260);
}

function openScript(id) {
  EDIT_ID = id;
  VIEW = 'editor';
  RAW_OPEN = false;
  render();
}

function delScript(id, ev) {
  if (ev) ev.stopPropagation();
  const s = S.scripts.find(x => x.id === id);
  if (!s) return;
  askConfirm({
    title: '删除这个脚本？',
    desc: '「' + (s.title || '未命名脚本') + '」和它的 ' + s.shots.length + ' 个镜头都会被删掉，不能恢复。',
    ok: '删除', danger: true,
    onOk: () => {
      S.scripts = S.scripts.filter(x => x.id !== id);
      if (EDIT_ID === id) { EDIT_ID = null; VIEW = 'list'; }
      save(); render(); toast('已删除');
    }
  });
}

function backToList() {
  const s = curScript();
  if (s) { s.updated = Date.now(); save(); }
  VIEW = 'list';
  EDIT_ID = null;
  render();
  window.scrollTo(0, 0);
}

/* ================= 编辑器 ================= */
function renderEditor() {
  const s = curScript();
  if (!s) { VIEW = 'list'; return render(); }
  const st = statsOf(s);
  const y = window.scrollY;
  const openRaw = RAW_OPEN || !s.shots.length;

  $('#main').innerHTML = `
  <div class="appbar solid">
    <button class="icon-btn plain" onclick="backToList()" aria-label="返回">${ICON.back}</button>
    <div class="ed-title" onclick="editTitle()">${s.title ? esc(s.title) : '<span class="ph">未命名脚本</span>'}</div>
    <button class="icon-btn pri" onclick="openExport()" aria-label="导出">${ICON.out}</button>
  </div>

  <div class="panel">
    <div class="panel-h" onclick="pickAudio()">
      <div class="ico">${ICON.wave}</div>
      <div class="grow">${s.audio ? esc(s.audio.name) : '选择配好的音频'}</div>
      <div class="val">${s.audio ? fmtDur(s.audio.duration) : ''}</div>
    </div>
  </div>

  <div class="panel">
    <div class="panel-h" onclick="toggleRaw()">
      <div class="ico">${ICON.doc}</div>
      <div class="grow">原文</div>
      <span class="badge">${clen(s.raw)} 字</span>
      <div class="val" style="margin-left:8px">${openRaw ? '收起' : '展开'}</div>
    </div>
    ${openRaw ? `<div class="panel-b">
      <textarea id="rawTx" rows="7" placeholder="把口播文稿粘在这里，一段一换行也可以…"
        oninput="setRaw(this.value)">${esc(s.raw)}</textarea>
      <div style="display:flex;gap:8px;margin-top:10px">
        <button class="btn sm ghost" onclick="pickTextFile()">导入 txt</button>
        <button class="btn sm pri" style="flex:1" onclick="doSplit()">${s.shots.length ? '重新分句' : '分句成镜头'}</button>
      </div>
    </div>` : ''}
  </div>

  ${s.shots.length ? `<div class="tools">
    <button class="btn sm ghost" onclick="estimateAll()">按字数铺满音频</button>
    <button class="btn sm ghost" onclick="clearTimes()">清空时间</button>
    <button class="btn sm ghost" onclick="addShot()">末尾加一镜</button>
  </div>` : `<div class="empty" style="padding:26px 24px 10px">
      <p style="margin-bottom:0">上面粘好文稿，点「分句成镜头」，就会按句号一镜一句切开。</p>
    </div>`}

  <div style="height:6px"></div>
  ${s.shots.map((x, i) => shotHTML(x, i, st.issues[x.id])).join('')}
  <div style="height:88px"></div>

  <div class="footbar">
    <div class="stat">
      <b>${st.n}</b> 镜 · 已排 <b>${fmtDur(st.end)}</b><br>
      <span style="font-size:12px">${s.audio ? '音频 ' + fmtDur(s.audio.duration) : '没选音频'}${st.bad ? ` · <span class="w">${st.bad} 处没接上</span>` : ''}</span>
    </div>
    <button class="btn pri" onclick="openExport()">导出</button>
  </div>`;

  $$('.shot textarea.tx').forEach(autosize);
  if (openRaw && !s.shots.length) {
    const t = $('#rawTx');
    if (t) setTimeout(() => { t.style.height = Math.min(320, Math.max(140, t.scrollHeight)) + 'px'; }, 0);
  }
  window.scrollTo(0, y);
}

function autosize(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = Math.max(24, el.scrollHeight) + 'px';
}

function shotHTML(x, i, issue) {
  const dur = (x.start != null && x.end != null && x.end > x.start) ? (x.end - x.start) : 0;
  const lb = { bad: '时间反了', over: '超出音频', overlap: '和上一镜重叠', gap: '和上一镜有空档' }[issue] || '';
  return `<div class="shot ${issue ? 'bad' : ''}">
    <div class="shot-h">
      <span class="shot-no">${pad2(i + 1)}</span>
      ${dur ? `<span class="shot-dur">${dur.toFixed(1)}s</span>` : ''}
      ${issue ? `<span class="badge err">${lb}</span>` : ''}
      <span class="sp"></span>
      ${i > 0 ? `<button class="ibtn" onclick="mergeUp('${x.id}')" title="并入上一镜">并</button>` : ''}
      <button class="ibtn" onclick="splitShot('${x.id}')" title="在光标处拆开">拆</button>
      <button class="ibtn" onclick="delShot('${x.id}')" title="删除">×</button>
    </div>
    <div class="time">
      <input id="t-${x.id}" value="${fmtT(x.start)}" placeholder="0:00.0" inputmode="decimal"
        onchange="setTime('${x.id}','start',this.value)">
      <span class="arw">→</span>
      <input id="e-${x.id}" value="${fmtT(x.end)}" placeholder="0:03.2" inputmode="decimal"
        onchange="setTime('${x.id}','end',this.value)">
      <button class="pick" onclick="fillStart('${x.id}')">接上句</button>
    </div>
    <textarea class="tx" id="x-${x.id}" rows="1" placeholder="这一镜的口播"
      oninput="setText('${x.id}',this);">${esc(x.text)}</textarea>
    <div class="lbl">画面</div>
    <input class="mini-in" value="${esc(x.visual)}" placeholder="镜头怎么拍、画面里有什么"
      oninput="setField('${x.id}','visual',this.value)">
    <div class="lbl" style="margin-top:7px">素材</div>
    <input class="mini-in" value="${esc(x.asset)}" placeholder="分句01_图片_001.jpg"
      oninput="setField('${x.id}','asset',this.value)">
  </div>`;
}

/* ---------- 编辑动作 ---------- */
function touch(s) { s.updated = Date.now(); saveSoon(); }
function setRaw(v) { const s = curScript(); if (!s) return; s.raw = v; touch(s); }
function setText(id, el) {
  const s = curScript(); if (!s) return;
  const x = s.shots.find(a => a.id === id); if (!x) return;
  x.text = el.value; touch(s); autosize(el);
}
function setField(id, k, v) {
  const s = curScript(); if (!s) return;
  const x = s.shots.find(a => a.id === id); if (!x) return;
  x[k] = v; touch(s);
}
function setTime(id, k, v) {
  const s = curScript(); if (!s) return;
  const x = s.shots.find(a => a.id === id); if (!x) return;
  const raw = String(v || '').trim();
  if (!raw) { x[k] = null; touch(s); renderEditor(); return; }
  const t = parseTime(raw);
  if (t == null) { toast('时间填成 0:03.4 这样'); renderEditor(); return; }
  x[k] = Math.round(t * 10) / 10;
  touch(s);
  renderEditor();
}
function fillStart(id) {
  const s = curScript(); if (!s) return;
  const i = s.shots.findIndex(a => a.id === id); if (i < 0) return;
  const x = s.shots[i];
  const prev = i > 0 ? s.shots[i - 1] : null;
  const st = prev && prev.end != null ? prev.end : 0;
  x.start = Math.round(st * 10) / 10;
  if (x.end != null && x.end <= x.start) x.end = null;
  touch(s); renderEditor();
}
function mergeUp(id) {
  const s = curScript(); if (!s) return;
  const i = s.shots.findIndex(a => a.id === id);
  if (i <= 0) return;
  const a = s.shots[i - 1], b = s.shots[i];
  a.text = (a.text + (/[。！？!?…]$/.test(a.text) ? '' : '') + b.text).trim();
  if (b.end != null) a.end = b.end;
  if (b.visual) a.visual = a.visual ? a.visual + '；' + b.visual : b.visual;
  if (b.asset) a.asset = a.asset || b.asset;
  s.shots.splice(i, 1);
  touch(s); renderEditor(); toast('已并入上一镜');
}
function splitShot(id) {
  const s = curScript(); if (!s) return;
  const i = s.shots.findIndex(a => a.id === id); if (i < 0) return;
  const x = s.shots[i];
  const ta = document.getElementById('x-' + id);
  let pos = ta && typeof ta.selectionStart === 'number' ? ta.selectionStart : 0;
  if (!pos || pos >= x.text.length) pos = Math.floor(x.text.length / 2);
  let a = x.text.slice(0, pos).trim(), b = x.text.slice(pos).trim();
  if (!a || !b) {
    const half = Math.floor(x.text.length / 2);
    a = x.text.slice(0, half).trim(); b = x.text.slice(half).trim();
  }
  if (!a || !b) return toast('这句太短，拆不开');
  const ratio = clen(a) / Math.max(1, clen(a) + clen(b));
  const ns = { id: uid(), text: b, visual: '', asset: x.asset, start: null, end: x.end };
  if (x.start != null && x.end != null && x.end > x.start) {
    const cut = Math.round((x.start + (x.end - x.start) * ratio) * 10) / 10;
    x.end = cut;
    ns.start = cut;
  } else if (x.end != null) {
    ns.start = x.end;
    x.end = null;
  }
  x.text = a;
  s.shots.splice(i + 1, 0, ns);
  touch(s); renderEditor(); toast('已拆成两镜，时间可再调');
}
function delShot(id) {
  const s = curScript(); if (!s) return;
  const i = s.shots.findIndex(a => a.id === id); if (i < 0) return;
  s.shots.splice(i, 1);
  touch(s); renderEditor(); toast('已删除这一镜');
}
function addShot() {
  const s = curScript(); if (!s) return;
  const last = s.shots[s.shots.length - 1];
  s.shots.push({ id: uid(), text: '', visual: '', asset: '', start: last && last.end != null ? last.end : null, end: null });
  touch(s); renderEditor();
  setTimeout(() => {
    const last = s.shots[s.shots.length - 1];
    const el = last && document.getElementById('x-' + last.id);
    if (el) { el.focus(); autosize(el); }
  }, 80);
}
function clearTimes() {
  const s = curScript(); if (!s) return;
  askConfirm({
    title: '清空所有时间？',
    desc: '只清时间，文字和画面都保留。', ok: '清空', danger: true,
    onOk: () => { s.shots.forEach(x => { x.start = null; x.end = null; }); touch(s); renderEditor(); toast('时间已清空'); }
  });
}
function estimateAll() {
  const s = curScript(); if (!s) return;
  const dur = s.audio && s.audio.duration;
  if (!dur) return toast('先选音频，才知道总长');
  if (!s.shots.length) return;
  const total = s.shots.reduce((a, x) => a + Math.max(1, clen(x.text)), 0);
  let t = 0;
  s.shots.forEach((x, i) => {
    const share = dur * Math.max(1, clen(x.text)) / total;
    x.start = Math.round(t * 10) / 10;
    t += share;
    x.end = i === s.shots.length - 1 ? Math.round(dur * 10) / 10 : Math.round(t * 10) / 10;
  });
  touch(s); renderEditor(); toast('按字数铺满了，逐镜再微调');
}

/* ---------- 分句 ---------- */
function doSplit() {
  const s = curScript(); if (!s) return;
  const list = splitSentences(s.raw);
  if (!list.length) return toast('先粘一点文稿进来');
  const run = () => {
    const old = s.shots;
    s.shots = list.map((t, i) => ({
      id: uid(), text: t,
      visual: old[i] ? old[i].visual : '',
      asset: old[i] ? old[i].asset : '',
      start: null, end: null
    }));
    touch(s); RAW_OPEN = false; renderEditor();
    toast('切成 ' + s.shots.length + ' 镜，填时间就能导出');
  };
  if (s.shots.length) {
    askConfirm({
      title: '重新分句？',
      desc: '现在有 ' + s.shots.length + ' 个镜头，已填的时间和画面会按位置保留在原来的第几镜上，文字会按新分句重排。',
      ok: '重新分句',
      onOk: run
    });
  } else run();
}
function toggleRaw() {
  RAW_OPEN = !RAW_OPEN;
  renderEditor();
}
function editTitle() {
  const s = curScript(); if (!s) return;
  openSheet(`
    <div class="grab"></div>
    <h2>脚本名字</h2>
    <p class="desc">素材重命名会拿它当前缀，起短一点。</p>
    <div class="sbody">
      <input type="text" id="titleIn" value="${esc(s.title)}" placeholder="比如：洗澡时想到的一个观点" maxlength="40">
    </div>
    <div class="sfoot">
      <button class="btn pri block" onclick="saveTitle()">保存</button>
    </div>`);
  setTimeout(() => { const el = $('#titleIn'); if (el) { el.focus(); el.select(); } }, 120);
}
function saveTitle() {
  const s = curScript(); if (!s) return;
  const v = ($('#titleIn').value || '').trim();
  s.title = v; touch(s); closeSheet(); renderEditor();
}

/* ---------- 音频 / 文稿文件 ---------- */
function pickAudio() {
  const el = $('#fileAudio');
  el.value = '';
  el.click();
}
function bindAudio() {
  $('#fileAudio').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const s = curScript(); if (!s) return;
    toast('读取音频时长…');
    try {
      const dur = await audioDuration(f);
      s.audio = { name: f.name, duration: Math.round(dur * 10) / 10 };
      touch(s); renderEditor();
      toast('音频 ' + fmtDur(dur) + '，可以填时间了');
    } catch (err) {
      toast('这个音频读不出时长，换 mp3 试试');
    }
  });
}
function audioDuration(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    let done = false;
    const fin = v => { if (done) return; done = true; URL.revokeObjectURL(url); v instanceof Error ? rej(v) : res(v); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => fin(a.duration && isFinite(a.duration) ? a.duration : new Error('no duration'));
    a.onerror = () => fin(new Error('decode fail'));
    setTimeout(() => fin(new Error('timeout')), 15000);
    a.src = url;
  });
}
function pickTextFile() {
  const el = $('#fileText');
  el.value = '';
  el.click();
}
function bindText() {
  $('#fileText').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const s = curScript(); if (!s) return;
      s.raw = String(r.result || '');
      touch(s); RAW_OPEN = true; renderEditor();
      toast('读入 ' + clen(s.raw) + ' 字');
    };
    r.readAsText(f, 'utf-8');
  });
}

/* ================= 导出 ================= */
function openExport() {
  const s = curScript(); if (!s) return;
  if (!s.shots.length) return toast('还没有镜头，先分句');
  EXPORT_FMT = S.settings.fmt || 'md';
  drawExport();
}
function drawExport() {
  const s = curScript(); if (!s) return;
  const text = buildByFmt(s, EXPORT_FMT);
  const optHTML = (k, t) => `<button class="opt ${EXPORT_FMT === k ? 'on' : ''}" style="flex:1;margin:0;padding:11px 8px;justify-content:center"
      onclick="setFmt('${k}')"><span class="ot" style="flex:none"><b style="font-size:13px">${t}</b></span></button>`;
  openSheet(`
    <div class="grab"></div>
    <h2>导出脚本</h2>
    <p class="desc">复制给 AI，或存成文件。${s.audio ? '' : '（没选音频，总长会缺）'}</p>
    <div class="sbody">
      <div style="display:flex;gap:7px;margin-bottom:12px">
        ${optHTML('md', 'Markdown')}${optHTML('txt', '纯文本')}${optHTML('json', 'JSON')}
      </div>
      <pre class="code">${esc(text)}</pre>
    </div>
    <div class="sfoot">
      <button class="btn pri block" onclick="copyExport()">复制到剪贴板</button>
      <button class="btn ghost block" onclick="saveExport()">保存成文件</button>
    </div>`);
}
function setFmt(f) {
  EXPORT_FMT = f;
  S.settings.fmt = f; save();
  const s = curScript();
  const text = buildByFmt(s, f);
  const pre = document.querySelector('.sheet pre.code');
  if (pre) pre.textContent = text;
  $$('.sheet .opt').forEach((el, i) => el.classList.toggle('on', ['md', 'txt', 'json'][i] === f));
}
function copyExport() {
  const s = curScript(); if (!s) return;
  const text = buildByFmt(s, EXPORT_FMT);
  const done = () => toast('已复制，去粘给 AI');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else fallbackCopy(text, done);
}
function fallbackCopy(text, cb) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.top = '-100px';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); cb(); } catch (e) { toast('复制失败，长按预览手动复制'); }
  document.body.removeChild(ta);
}
async function saveExport() {
  const s = curScript(); if (!s) return;
  const text = buildByFmt(s, EXPORT_FMT);
  const ext = EXPORT_FMT === 'md' ? 'md' : (EXPORT_FMT === 'json' ? 'json' : 'txt');
  const name = (safeName(s.title) || '脚本') + '.' + ext;
  const mime = EXPORT_FMT === 'json' ? 'application/json' : (EXPORT_FMT === 'md' ? 'text/markdown' : 'text/plain');
  const ft = plugin('FileTools');
  if (ft && ft.saveText) {
    try {
      await ft.saveText({ filename: name, mime, text });
      toast('已保存');
      return;
    } catch (e) {
      const m = String((e && e.message) || e);
      if (m.indexOf('cancel') < 0) toast('保存失败：' + m);
      return;
    }
  }
  // 浏览器兜底
  const blob = new Blob([text], { type: mime + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('已下载 ' + name);
}

/* ================= 素材重命名 ================= */
function plugin(name) {
  const C = window.Capacitor;
  if (!C) return null;
  try { if (typeof C.registerPlugin === 'function') return C.registerPlugin(name); } catch (e) { }
  try { if (C.Plugins && C.Plugins[name]) return C.Plugins[name]; } catch (e) { }
  return null;
}

function renderAssets() {
  const titles = S.scripts.map(s => s.title).filter(Boolean);
  ASSET.titles = titles;
  const catCount = { 图片: 0, 视频: 0, 音频: 0, 其他: 0 };
  ASSET.files.forEach(f => catCount[catOf(f.name)]++);
  const filt = ASSET.filter;
  const shown = ASSET.files.filter(f => filt === '全部' || catOf(f.name) === filt);
  const plan = planNames();
  const selCount = plan.filter(p => ASSET.sel.has(p.file.docId)).length;

  $('#main').innerHTML = `
  <div class="appbar">
    <div style="flex:1;min-width:0">
      <h1>素材重命名</h1>
      <div class="sub">${ASSET.uri
        ? esc(ASSET.name) + ' · ' + ASSET.files.length + ' 个文件'
        : '按 脚本名 + 分类 + 序号 批量改名'}</div>
    </div>
    ${ASSET.files.length ? `<button class="btn sm pri" id="renBtn" onclick="runRename()" disabled>改名</button>` : ''}
  </div>
  <div class="wrap">
    <div class="card" style="margin-bottom:12px">
      <div class="field" style="margin-bottom:${titles.length ? '10px' : '0'}">
        <label>名字前缀</label>
        <input type="text" id="prefixIn" value="${esc(ASSET.prefix)}" placeholder="一般直接用脚本名"
          oninput="setPrefix(this.value)">
      </div>
      ${titles.length ? `<div class="chips pfx" style="margin:0;padding:0">
        ${titles.slice(0, 12).map((t, i) => `<button class="chip ${ASSET.prefix === t ? 'on' : ''}"
          onclick="useTitle(${i})">${esc(t)}</button>`).join('')}
      </div>` : ''}
    </div>

    <button class="btn ${ASSET.uri ? 'ghost' : 'pri'} block" onclick="pickFolder()">
      ${ASSET.uri ? '换一个文件夹' : '选择素材文件夹'}
    </button>

    ${ASSET.files.length ? `
      <div class="chips" style="margin:16px -16px 8px">
        ${['全部', '图片', '视频', '音频', '其他'].map(c => `<button class="chip ${filt === c ? 'on' : ''}"
          onclick="setFilter('${c}')">${c}${c === '全部' ? '' : ' ' + catCount[c]}</button>`).join('')}
      </div>
      <div class="card" style="padding:6px 14px 8px">
        ${shown.length ? shown.map(f => rowHTML(f, plan)).join('') : '<div style="padding:22px 0;text-align:center;color:var(--muted);font-size:13px">这个分类下没有文件</div>'}
      </div>
      <div style="height:8px"></div>` : `
      <div class="empty" style="padding:40px 20px">
        <div class="ic">${ICON.folder}</div>
        <h3>还没选文件夹</h3>
        <p>选一个装着图片、视频、音频的文件夹。<br>会按 图片 / 视频 / 音频 / 其他 分开编号，<br>只改文件名，不动内容。</p>
      </div>`}
  </div>`;

  updateRenameBtn();
}

function rowHTML(f, plan) {
  const p = plan.find(x => x.file.docId === f.docId);
  const on = ASSET.sel.has(f.docId);
  const cat = catOf(f.name);
  const i = ASSET.files.indexOf(f);
  return `<div class="frow ${on ? 'on' : ''}" data-docid="${esc(f.docId)}" onclick="toggleSel(${i},this)">
    <div class="ck"></div>
    <div class="name">
      <span class="old">${esc(f.name)}</span>
      <span class="new">${esc(p ? p.newName : f.name)}</span>
    </div>
    <span class="ext">${cat === '其他' ? (extOf(f.name).replace('.', '') || '?') : cat}</span>
  </div>`;
}

function naturalSort(arr, key) {
  return arr.slice().sort((a, b) => String(a[key]).localeCompare(String(b[key]), 'zh', { numeric: true, sensitivity: 'base' }));
}

// 生成改名计划：按分类分组，组内按原文件名自然排序编号
function planNames() {
  const out = [];
  const counters = { 图片: 0, 视频: 0, 音频: 0, 其他: 0 };
  const prefix = safeName((ASSET.prefix || '').trim()).replace(/\s+/g, '') || '素材';
  const groups = { 图片: [], 视频: [], 音频: [], 其他: [] };
  ASSET.files.forEach(f => groups[catOf(f.name)].push(f));
  ['图片', '视频', '音频', '其他'].forEach(c => {
    naturalSort(groups[c], 'name').forEach(f => {
      const n = String(++counters[c]).padStart(3, '0');
      out.push({ file: f, cat: c, newName: prefix + '_' + c + '_' + n + extOf(f.name) });
    });
  });
  return out;
}

function useTitle(i) {
  const t = (ASSET.titles || [])[i];
  if (!t) return;
  ASSET.prefix = t;
  const el = $('#prefixIn');
  if (el) el.value = t;
  $$('.chips.pfx .chip').forEach(c => c.classList.toggle('on', c.textContent.trim() === t));
  setPrefix(t);
}

function setPrefix(v) {
  ASSET.prefix = v;
  S.settings.prefix = v; saveSoon();
  const plan = planNames();
  $$('.frow[data-docid]').forEach(el => {
    const id = el.getAttribute('data-docid');
    const p = plan.find(x => x.file.docId === id);
    const nn = el.querySelector('.new');
    if (nn) nn.textContent = p ? p.newName : '';
  });
  updateRenameBtn();
}

function updateRenameBtn() {
  const plan = planNames();
  const n = plan.filter(p => ASSET.sel.has(p.file.docId)).length;
  const btn = $('#renBtn');
  if (btn) {
    const ready = n > 0 && !!ASSET.prefix.trim();
    btn.disabled = !ready;
    btn.textContent = n ? '改名 ' + n : '改名';
  }
}

function setFilter(c) {
  ASSET.filter = c;
  renderAssets();
}

function toggleSel(i, el) {
  const f = ASSET.files[i];
  if (!f) return;
  if (ASSET.sel.has(f.docId)) ASSET.sel.delete(f.docId); else ASSET.sel.add(f.docId);
  if (el) el.classList.toggle('on');
  updateRenameBtn();
}

async function pickFolder() {
  const ft = plugin('FileTools');
  if (!ft) return toast('这个功能要在手机上用');
  try {
    const r = await ft.pickFolder();
    ASSET.uri = r.uri;
    ASSET.name = r.name || '文件夹';
    ASSET.files = [];
    ASSET.sel = new Set();
    ASSET.lastMap = null;
    await reloadFiles();
    if (!ASSET.prefix) {
      const recent = S.scripts.slice().sort((a, b) => b.updated - a.updated).find(s => s.title);
      ASSET.prefix = S.settings.prefix || (recent ? recent.title : '');
    }
    renderAssets();
    toast('读到 ' + ASSET.files.length + ' 个文件');
  } catch (e) {
    const m = String((e && e.message) || e);
    if (m.indexOf('cancel') < 0) toast('没选成：' + m);
  }
}

async function reloadFiles() {
  const ft = plugin('FileTools');
  const r = await ft.listFiles({ uri: ASSET.uri });
  ASSET.files = (r.files || []).filter(f => f.name && !f.isDir);
  ASSET.sel = new Set(ASSET.files.map(f => f.docId));
}

async function runRename() {
  const plan = planNames().filter(p => ASSET.sel.has(p.file.docId));
  if (!plan.length) return;
  if (!ASSET.prefix.trim()) return toast('先填名字前缀');
  askConfirm({
    title: '改这 ' + plan.length + ' 个名字？',
    desc: '只改文件名，不动内容。改完可以导出对照表，记着原名叫什么。',
    ok: '开始改名',
    onOk: async () => {
      const ft = plugin('FileTools');
      if (!ft) return toast('这个功能要在手机上用');
      let res;
      try {
        res = await ft.renameFiles({
          uri: ASSET.uri,
          items: plan.map(p => ({ docId: p.file.docId, newName: p.newName }))
        });
      } catch (e) {
        return toast('改名失败：' + ((e && e.message) || e));
      }
      const results = res.results || [];
      const ok = results.filter(r => r.ok).length;
      const fail = results.filter(r => !r.ok);
      results.forEach(r => {
        if (!r.ok) return;
        const f = ASSET.files.find(x => x.docId === r.docId);
        if (f) f.name = r.newName;
      });
      ASSET.lastMap = results;
      renderAssets();
      openSheet(`
        <div class="grab"></div>
        <h2>${fail.length ? '改完了，' + fail.length + ' 个没成功' : '全部改好'}</h2>
        <p class="desc">成功 ${ok} 个${fail.length ? '，失败 ' + fail.length + ' 个' : ''}。${fail.length ? '同名冲突或没权限的会失败，换个前缀再试。' : '原来的名字记在对照表里，需要就导出来。'}</p>
        <div class="sbody">${fail.length ? fail.map(f => `<div class="frow"><div class="name">
          <span class="old">${esc(f.oldName || '')}</span><span class="new" style="color:var(--danger)">${esc(f.error || '失败')}</span>
        </div></div>`).join('') : ''}</div>
        <div class="sfoot">
          <button class="btn pri block" onclick="exportMap()">导出改名对照表</button>
          <button class="btn ghost block" onclick="closeSheet()">知道了</button>
        </div>`);
    }
  });
}

function exportMap() {
  const map = (ASSET.lastMap && ASSET.lastMap.length)
    ? ASSET.lastMap
    : planNames().filter(p => ASSET.sel.has(p.file.docId)).map(p => ({
        ok: true, docId: p.file.docId, oldName: p.file.name, newName: p.newName
      }));
  const lines = ['素材改名对照表', '前缀：' + (ASSET.prefix || ''), '时间：' + exportDate(), ''];
  map.forEach(r => lines.push((r.oldName || '') + '\t→\t' + (r.newName || '')));
  const text = lines.join('\n');
  const ft = plugin('FileTools');
  const name = (safeName(ASSET.prefix) || '素材') + '_改名对照表.txt';
  if (ft && ft.saveText) {
    ft.saveText({ filename: name, mime: 'text/plain', text }).then(() => toast('已保存')).catch(() => { });
  } else {
    fallbackCopy(text, () => toast('对照表已复制'));
  }
}

/* ================= 弹层 / 提示 ================= */
function openSheet(html) {
  $('#sheetWrap').innerHTML = `<div class="scrim" onclick="closeSheet()"></div><div class="sheet">${html}</div>`;
  document.body.style.overflow = 'hidden';
}
function closeSheet() {
  $('#sheetWrap').innerHTML = '';
  document.body.style.overflow = '';
}
let TOAST_T = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(TOAST_T);
  TOAST_T = setTimeout(() => el.classList.remove('on'), 2200);
}
function askConfirm(o) {
  openSheet(`
    <div class="grab"></div>
    <h2>${esc(o.title)}</h2>
    <p class="desc">${esc(o.desc || '')}</p>
    <div class="sfoot" style="border-top:0;padding-top:0">
      <button class="btn ${o.danger ? 'danger' : 'pri'} block" id="cfmOk">${esc(o.ok || '确定')}</button>
      <button class="btn ghost block" onclick="closeSheet()">取消</button>
    </div>`);
  $('#cfmOk').onclick = () => { closeSheet(); o.onOk && o.onOk(); };
}
