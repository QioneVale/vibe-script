/* ================= Vibe 脚本 · 核心 ================= */
const KEY = 'vibescript.v1';
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* ---------- 状态 ---------- */
let S = { scripts: [], settings: { fmt: 'md', prefix: '' } };

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const o = JSON.parse(raw);
    S.scripts = (o.scripts || []).map(normalizeScript);
    S.settings = Object.assign(S.settings, o.settings || {});
  } catch (e) { console.warn('load fail', e); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('存储空间不足'); }
}
const saveSoon = debounce(save, 500);

function normalizeScript(s) {
  return {
    id: s.id || uid(),
    title: s.title || '',
    raw: s.raw || '',
    audio: s.audio || null,
    shots: (s.shots || []).map(x => ({
      id: x.id || uid(), text: x.text || '', visual: x.visual || '',
      asset: x.asset || '', start: x.start == null ? null : x.start, end: x.end == null ? null : x.end
    })),
    created: s.created || Date.now(),
    updated: s.updated || Date.now()
  };
}
function blankScript(title) {
  return normalizeScript({ title: title || '', shots: [] });
}
function curScript() {
  return S.scripts.find(x => x.id === EDIT_ID) || null;
}

/* ---------- 文本工具 ---------- */
// 中文字数（不含空白与标点）
const clen = s => String(s || '').replace(/[\s]/g, '').replace(/[\p{P}\p{S}]/gu, '').length;

function splitSentences(raw) {
  const t = String(raw || '').replace(/\r/g, '').replace(/[ \t\u3000]+/g, ' ').trim();
  if (!t) return [];
  const parts = t.split(/(?<=[。！？!?；;…])\s*|\n+/).map(x => x.trim()).filter(Boolean);
  const merged = [];
  parts.forEach(p => {
    if (merged.length && clen(p) < 6) merged[merged.length - 1] += p;
    else merged.push(p);
  });
  const out = [];
  merged.forEach(p => out.push(...splitLong(p, 56)));
  return out;
}

function splitLong(s, max) {
  const out = [];
  let rest = String(s || '').trim();
  let guard = 0;
  while (clen(rest) > max && guard++ < 80) {
    let cnt = 0, hard = -1, soft = -1;
    for (let i = 0; i < rest.length; i++) {
      const c = rest[i];
      if ('，,、：:；;'.includes(c)) soft = i + 1;
      if (!/\s/.test(c)) cnt++;
      if (cnt >= max) { hard = i + 1; break; }
    }
    if (hard < 0) break;
    const cut = (soft > 0 && soft >= hard * 0.55) ? soft : hard;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/* ---------- 时间 ---------- */
function parseTime(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const s = String(v == null ? '' : v).trim().replace(/：/g, ':').replace(/[–—~～]/g, '');
  if (!s) return null;
  let m = s.match(/^(\d+):(\d+(?:\.\d+)?)$/);
  if (m) return (+m[1]) * 60 + (+m[2]);
  m = s.match(/^(\d+(?:\.\d+)?)$/);
  if (m) return +m[1];
  m = s.match(/^(\d+):(\d+):(\d+(?:\.\d+)?)$/);
  if (m) return (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]);
  return null;
}
function fmtT(t) {
  if (t == null || !isFinite(t)) return '';
  const r = Math.max(0, Math.round(t * 10) / 10);
  const m = Math.floor(r / 60), s = r - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
function fmtDur(t) {
  if (t == null || !isFinite(t)) return '—';
  const r = Math.max(0, Math.round(t));
  const m = Math.floor(r / 60), s = r % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

/* ---------- 统计 ---------- */
function shotIssues(s) {
  const out = {};
  const dur = s.audio && s.audio.duration;
  s.shots.forEach(x => {
    if (x.start == null || x.end == null) return;
    if (x.end <= x.start) { out[x.id] = 'bad'; return; }
    if (dur && x.end > dur + 0.15) out[x.id] = 'over';
  });
  // 相邻接缝单独算，重叠优先于「超出音频」显示
  for (let i = 0; i < s.shots.length - 1; i++) {
    const a = s.shots[i], b = s.shots[i + 1];
    if (a.end == null || b.start == null) continue;
    const d = b.start - a.end;
    if (d < -0.15) out[b.id] = 'overlap';
    else if (d > 0.35 && !out[b.id]) out[b.id] = 'gap';
  }
  return out;
}
function statsOf(s) {
  const issues = shotIssues(s);
  const end = s.shots.reduce((a, x) => Math.max(a, x.end || 0), 0);
  const chars = s.shots.reduce((a, x) => a + clen(x.text), 0);
  const timed = s.shots.filter(x => x.start != null && x.end != null && x.end > x.start).length;
  return { n: s.shots.length, end, chars, timed, issues, bad: Object.keys(issues).length };
}

/* ---------- 导出 ---------- */
function pad2(n) { return String(n).padStart(2, '0'); }
function exportDate() {
  const d = new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function cell(v) {
  return String(v == null ? '' : v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim() || '—';
}
function safeName(s) {
  return String(s || '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
}

function buildMarkdown(s) {
  const st = statsOf(s);
  const head = [
    '# ' + (s.title || '未命名脚本'),
    '',
    '> 音频：' + (s.audio ? s.audio.name + '（' + fmtDur(s.audio.duration) + '）' : '未指定') +
      ' · 共 ' + st.n + ' 个镜头 · 导出于 ' + exportDate(),
    '',
    '| # | 时间 | 口播 | 画面 | 素材 |',
    '| --- | --- | --- | --- | --- |'
  ];
  const rows = s.shots.map((x, i) => {
    const t = (x.start != null && x.end != null) ? fmtT(x.start) + '–' + fmtT(x.end) : '待填';
    return '| ' + pad2(i + 1) + ' | ' + t + ' | ' + cell(x.text) + ' | ' + cell(x.visual) + ' | ' + cell(x.asset) + ' |';
  });
  const tail = [
    '',
    '## 给 AI 的生成要求',
    '',
    '按上表逐镜生成短视频素材，严格对齐时间戳：',
    '',
    '- 每镜时长以「时间」列为准' + (s.audio ? '，总长不超过音频 ' + fmtDur(s.audio.duration) : ''),
    '- 画面按「画面」列执行，全片风格统一、转场自然',
    '- 「素材」列是已重命名的实拍素材，优先使用；缺的镜头再生成',
    '- 不要改写「口播」列的文字，配音与字幕都用原句'
  ];
  return head.concat(rows, tail).join('\n');
}

function buildText(s) {
  const st = statsOf(s);
  const L = [];
  L.push('【' + (s.title || '未命名脚本') + '】');
  L.push('音频：' + (s.audio ? s.audio.name + '（' + fmtDur(s.audio.duration) + '）' : '未指定') +
    ' ｜ 镜头 ' + st.n + ' 个 ｜ 导出于 ' + exportDate());
  L.push('');
  s.shots.forEach((x, i) => {
    const t = (x.start != null && x.end != null) ? fmtT(x.start) + ' → ' + fmtT(x.end) : '时间待填';
    L.push('镜头 ' + pad2(i + 1) + ' ｜ ' + t);
    L.push('口播：' + (x.text || '—'));
    if (x.visual) L.push('画面：' + x.visual.replace(/\n/g, ' '));
    if (x.asset) L.push('素材：' + x.asset);
    L.push('');
  });
  L.push('生成要求：按上面的时间戳逐镜出画面，风格统一；口播不要改字，配音照原句念。');
  return L.join('\n');
}

function buildJSON(s) {
  const o = {
    title: s.title || '未命名脚本',
    exportedAt: new Date().toISOString(),
    audio: s.audio ? { file: s.audio.name, duration: +(s.audio.duration || 0).toFixed(2) } : null,
    shotCount: s.shots.length,
    shots: s.shots.map((x, i) => ({
      index: i + 1,
      start: x.start == null ? null : +Number(x.start).toFixed(2),
      end: x.end == null ? null : +Number(x.end).toFixed(2),
      startText: fmtT(x.start),
      endText: fmtT(x.end),
      line: x.text,
      visual: x.visual,
      asset: x.asset
    }))
  };
  return JSON.stringify(o, null, 2);
}

function buildByFmt(s, fmt) {
  if (fmt === 'txt') return buildText(s);
  if (fmt === 'json') return buildJSON(s);
  return buildMarkdown(s);
}

/* ---------- 素材分类 ---------- */
const EXT_CAT = {
  图片: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif', 'avif', 'tif', 'tiff'],
  视频: ['mp4', 'mov', 'm4v', 'mkv', 'avi', 'webm', '3gp', 'flv', 'wmv', 'mpg', 'mpeg'],
  音频: ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus', 'amr', 'wma', 'aiff']
};
function catOf(name) {
  const m = String(name || '').match(/\.([a-z0-9]+)$/i);
  const ext = m ? m[1].toLowerCase() : '';
  for (const k in EXT_CAT) if (EXT_CAT[k].includes(ext)) return k;
  return '其他';
}
function extOf(name) {
  const m = String(name || '').match(/\.([a-z0-9]+)$/i);
  return m ? '.' + m[1].toLowerCase() : '';
}
function baseOf(name) {
  return String(name || '').replace(/\.[a-z0-9]+$/i, '');
}
