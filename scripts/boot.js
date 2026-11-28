/* ================= 启动 ================= */
load();
if (!S.settings.prefix) {
  const recent = S.scripts.slice().sort((a, b) => b.updated - a.updated).find(s => s.title);
  S.settings.prefix = recent ? recent.title : '';
}
ASSET.prefix = S.settings.prefix || '';
bindText();
bindAudio();
render();
