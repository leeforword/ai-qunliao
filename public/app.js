const $ = (id) => document.getElementById(id);
const APK_URL = 'https://github.com/leeforword/ai-qunliao/releases/download/v1.0.0/ai-qunliao.apk';
const IS_APP = /AIQunApp/.test(navigator.userAgent) || !!window.AndroidBridge;
const isNarrow = () => window.innerWidth <= 960;

const state = {
  personas: [],
  groups: [],
  settings: {},
  sessions: [],
  lan: [],
  groupId: null,
  session: null,
  members: [],
  busy: false,
  queue: [],
  auto: false,
  tab: 'chat',
  installPrompt: null,
};

async function api(path, options = {}) {
  if (window.StaticAPI) return window.StaticAPI.request(path, options);
  const res = await fetch(path, {
    method: options.method || 'GET',
    headers: { 'content-type': 'application/json' },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `请求失败（${res.status}）`);
  return data;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

const persona = (id) => state.personas.find((p) => p.id === id);
const currentGroup = () => state.groups.find((g) => g.id === state.groupId);
const setStatus = (t) => ($('status').textContent = t || '');

function avatarHtml(p) {
  const name = p ? p.name : '?';
  return `<div class="avatar" data-field="${esc(p?.field || '')}">${esc(name.slice(0, 1))}</div>`;
}

/* ---------- 底部导航 ---------- */
function setTab(tab) {
  state.tab = tab;
  $('app').dataset.tab = tab;
  document.querySelectorAll('#tabbar .tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  closeDrawers();
  if (tab === 'settings') {
    fillSettingsForm();
    renderThemeRow();
  }
  if (tab === 'chat') renderMessages();
  if (tab === 'study') renderSummary();
}

/* ---------- 抽屉 ---------- */
function syncBackdrop() {
  const open = $('app').classList.contains('show-side');
  $('backdrop').hidden = !open;
}
function closeDrawers() {
  $('app').classList.remove('show-side');
  syncBackdrop();
}

/* ---------- 启动 ---------- */
async function load() {
  const d = await api('/api/data');
  state.personas = d.personas;
  state.groups = d.groups;
  state.settings = d.settings;
  state.sessions = d.sessions;
  state.lan = d.lan || [];
  fillSettingsForm();
  renderThemeRow();
  renderInstall();
  renderSide();
}

function fillSettingsForm() {
  const s = state.settings || {};
  if (!$('s_provider')) return;
  $('s_provider').value = s.provider === 'anthropic' ? 'anthropic' : 'openai';
  $('s_base').value = s.baseUrl || '';
  $('s_model').value = s.model || '';
  $('s_temp').value = Number(s.temperature ?? 0.8);
  $('s_key').value = '';
  $('s_key').placeholder = s.apiKey ? '已保存，留空则不改' : 'sk-...';
}

function collectSettings() {
  return {
    provider: $('s_provider').value,
    baseUrl: $('s_base').value,
    apiKey: $('s_key').value,
    model: $('s_model').value,
    temperature: Number($('s_temp').value),
  };
}

/* ---------- 皮肤 ---------- */
const THEMES = [
  { id: 'crimson', name: '朱砂', d1: '#c0394f', d2: '#e26a5f', meta: '#f9e3e0' },
  { id: 'orange', name: '暖橙', d1: '#d96a22', d2: '#f2a14b', meta: '#fdeedd' },
  { id: 'pink', name: '樱粉', d1: '#d4518c', d2: '#f08bb4', meta: '#fbe4ee' },
  { id: 'green', name: '青绿', d1: '#1f8a63', d2: '#4fc195', meta: '#e2f4ea' },
];
function applyTheme(id, save = true) {
  if (!THEMES.some((t) => t.id === id)) id = 'crimson';
  if (id === 'crimson') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = id;
  if (save) {
    try { localStorage.setItem('aiqun.theme', id); } catch {}
  }
  const t = THEMES.find((x) => x.id === id);
  const meta = document.getElementById('metaThemeLight');
  if (meta && t) meta.setAttribute('content', t.meta);
  document.querySelectorAll('#themeRow .swatch').forEach((b) => b.classList.toggle('active', b.dataset.theme === id));
}
function renderThemeRow() {
  const row = $('themeRow');
  if (!row) return;
  let cur = 'crimson';
  try { cur = localStorage.getItem('aiqun.theme') || 'crimson'; } catch {}
  row.innerHTML = THEMES.map((t) => `<button class="swatch ${t.id === cur ? 'active' : ''}" data-theme="${t.id}">
      <span class="dot" style="--d1:${t.d1};--d2:${t.d2}"></span>${esc(t.name)}</button>`).join('');
  row.onclick = (e) => {
    const b = e.target.closest('.swatch');
    if (b) applyTheme(b.dataset.theme);
  };
}

function renderInstall() {
  const box = $('installArea');
  if (!box) return;
  if (IS_APP) {
    box.innerHTML = `<div class="badge-ok">✓ 已安装版 · 正在独立应用中运行</div>
      <div class="hint" style="margin-top:8px">没有浏览器框架与地址栏，也没有点击高光。返回键回到上一屏。</div>`;
    return;
  }
  const pwa = state.installPrompt;
  box.innerHTML = `
    <div class="install-actions">
      ${pwa ? '<button class="btn-apk" id="btnPwaInstall">安装为应用</button>' : ''}
      <a class="btn-apk ${pwa ? 'secondary' : ''}" href="${APK_URL}" target="_blank" rel="noopener">⬇ 下载安卓安装包（APK）</a>
      <a class="btn-apk secondary" href="${APK_URL}" download="ai-qunliao.apk">直接下载 APK 文件</a>
    </div>
    <div class="hint" style="margin-top:10px">
      <b>安卓 / VIVO：</b>下载后点开安装（首次会提示「允许安装未知应用」，允许即可）。装好后桌面出现「群」字图标，点开就是独立应用，没有浏览器上下边框。<br>
      <b>iPhone：</b>用 Safari 打开本站 → 分享 →「添加到主屏幕」。
    </div>`;
  $('btnPwaInstall')?.addEventListener('click', async () => {
    const e = state.installPrompt;
    if (!e) return;
    e.prompt();
    try { await e.userChoice; } catch {}
    state.installPrompt = null;
    renderInstall();
  });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  state.installPrompt = e;
  renderInstall();
});
window.addEventListener('appinstalled', () => {
  state.installPrompt = null;
  renderInstall();
});

/* ---------- 左侧 ---------- */
function renderSide() {
  $('groupList').innerHTML = state.groups
    .map(
      (g) => `<li data-g="${esc(g.id)}" class="${g.id === state.groupId ? 'active' : ''}">
        <b>${esc(g.name)}</b><small>${esc(g.theme)}</small></li>`
    )
    .join('');
  $('sessionList').innerHTML = state.sessions.length
    ? state.sessions
        .slice(0, 40)
        .map(
          (s) => `<li data-s="${esc(s.id)}" class="${s.id === state.session?.id ? 'active' : ''}">
            <b>${esc(s.topic)}</b><small>${esc(s.groupName)} · ${s.count} 条${s.hasSummary ? ' · 有纪要' : ''}</small></li>`
        )
        .join('')
    : '<li class="empty-item">还没有场次</li>';
}

$('groupList').onclick = (e) => {
  const li = e.target.closest('li[data-g]');
  if (li) openGroup(li.dataset.g);
};
$('sessionList').onclick = (e) => {
  const li = e.target.closest('li[data-s]');
  if (li) openSession(li.dataset.s);
};
$('btnMenu').onclick = () => {
  $('app').classList.toggle('show-side');
  syncBackdrop();
};
$('backdrop').onclick = closeDrawers;
document.querySelectorAll('#tabbar .tab').forEach((b) => {
  b.onclick = () => setTab(b.dataset.tab);
});

function show(section) {
  for (const id of ['startPanel', 'chat', 'empty']) $(id).hidden = id !== section;
}

function setHead(g) {
  $('groupName').textContent = g.name;
  $('groupTheme').innerHTML = g.theme ? `<em>主线</em>${esc(g.theme)}` : '';
  $('btnEditGroup').hidden = false;
}

/* ---------- 群聊开场 ---------- */
function openGroup(id) {
  state.groupId = id;
  state.session = null;
  const g = currentGroup();
  setHead(g);
  $('topicChips').innerHTML = (g.topics || [])
    .map((t, i) => `<div class="topic-card" data-t="${esc(t)}"><i>${i + 1}</i><span>${esc(t)}</span></div>`)
    .join('');
  $('topicInput').value = '';
  $('memberChips').innerHTML = g.members
    .map(persona)
    .filter(Boolean)
    .map((p) => `<div class="pcard" data-p="${esc(p.id)}">${avatarHtml(p)}<div><b>${esc(p.name)}</b><span>${esc(p.field)}</span></div></div>`)
    .join('');
  $('speakList').innerHTML = '<span class="speak-list-hint">开始讨论后可点名。</span>';
  $('summary').innerHTML = '<p class="muted">讨论结束后点「生成纪要」，这里会出现要点、概念、自测题与书单。</p>';
  $('btnExport').hidden = true;
  show('startPanel');
  renderSide();
  setTab('chat');
}

$('topicChips').onclick = (e) => {
  const c = e.target.closest('.topic-card');
  if (!c) return;
  document.querySelectorAll('.topic-card').forEach((x) => x.classList.remove('selected'));
  c.classList.add('selected');
  $('topicInput').value = c.dataset.t;
};
$('memberChips').onclick = (e) => {
  const c = e.target.closest('.pcard');
  if (c) showDossier(c.dataset.p);
};

$('btnEditGroup').onclick = () => groupModal(currentGroup());
$('btnNewGroup').onclick = () => groupModal(null);

$('btnStart').onclick = async () => {
  const g = currentGroup();
  const topic = $('topicInput').value.trim() || (g.topics || [])[0] || g.theme;
  try {
    const d = await api('/api/sessions', { method: 'POST', body: { groupId: g.id, topic } });
    state.session = d.session;
    enterChat();
    renderSide();
    enqueue({ kind: 'host' });
  } catch (e) {
    alert(e.message);
  }
};

async function openSession(id) {
  try {
    const d = await api('/api/sessions/' + id);
    state.session = d.session;
    state.groupId = d.group.id;
    setHead(d.group);
    enterChat();
    renderSide();
    setTab('chat');
  } catch (e) {
    alert(e.message);
  }
}

function enterChat() {
  const s = state.session;
  const g = currentGroup() || { members: [] };
  state.members = g.members.map(persona).filter(Boolean);
  $('topicBar').innerHTML = `<em>本场议题</em><b>${esc(s.topic)}</b>`;
  $('speakList').innerHTML = state.members
    .map((p) => `<span class="speak-chip" data-p="${esc(p.id)}">${avatarHtml(p)}${esc(p.name)}</span>`)
    .join('');
  show('chat');
  renderMessages();
  renderSummary();
  closeDrawers();
}

function renderMessages() {
  const box = $('messages');
  const s = state.session;
  if (!s || !box) return;
  box.innerHTML = s.messages
    .map((m, i) => {
      if (m.role === 'host') {
        return `<div class="msg host"><div class="hostbox"><span class="hostmark">${esc(m.name)}</span>${esc(m.content)}</div></div>`;
      }
      if (m.role === 'user') {
        return `<div class="msg user"><div class="avatar">你</div><div class="body">
          <div class="who">你</div><div class="text">${esc(m.content)}</div></div></div>`;
      }
      const p = persona(m.personaId);
      return `<div class="msg member">${avatarHtml(p)}<div class="body">
        <div class="who" data-i="${i}">${esc(m.name)}<span class="tag">${esc(p?.field || '')}</span></div>
        <div class="text">${esc(m.content)}</div></div></div>`;
    })
    .join('');
  box.scrollTop = box.scrollHeight;
}

$('messages').onclick = (e) => {
  const who = e.target.closest('.who[data-i]');
  if (!who) return;
  const m = state.session.messages[Number(who.dataset.i)];
  if (m && m.personaId) showDossier(m.personaId);
};

/* ---------- 发言调度 ---------- */
function thinkingHtml(task) {
  if (task.kind === 'host') return `<div class="msg host" id="thinking"><div class="hostbox"><span class="hostmark">主持人</span><span class="dots"><i></i><i></i><i></i></span></div></div>`;
  if (task.kind === 'summary') return `<div class="msg host" id="thinking"><div class="hostbox"><span class="hostmark">正在撰写纪要</span><span class="dots"><i></i><i></i><i></i></span></div></div>`;
  const p = persona(task.personaId);
  return `<div class="msg member thinking" id="thinking">${avatarHtml(p)}<div class="body">
    <div class="who">${esc(p?.name || '')}<span class="tag">思考中</span></div>
    <div class="text"><span class="dots"><i></i><i></i><i></i></span></div></div></div>`;
}

function enqueue(task) {
  state.queue.push(task);
  pump();
}

async function pump() {
  if (state.busy) return;
  state.busy = true;
  while (state.queue.length) {
    const task = state.queue.shift();
    setStatus(task.kind === 'member' ? `${persona(task.personaId)?.name} 正在思考……` : task.kind === 'host' ? '主持人正在串场……' : '正在生成纪要……');
    const box = $('messages');
    box.insertAdjacentHTML('beforeend', thinkingHtml(task));
    box.scrollTop = box.scrollHeight;
    try {
      const d = await api(`/api/sessions/${state.session.id}/turn`, { method: 'POST', body: task });
      state.session = d.session;
    } catch (e) {
      alert(e.message);
      state.queue = [];
      state.auto = false;
      updateAutoBtn();
    }
    $('thinking')?.remove();
    renderMessages();
    renderSummary();
    if (task.kind === 'summary') {
      const d = await api('/api/data');
      state.sessions = d.sessions;
      renderSide();
      if (isNarrow() && state.session?.summary) setTab('study');
    }
  }
  state.busy = false;
  setStatus('');
}

$('speakList').onclick = (e) => {
  const c = e.target.closest('.speak-chip');
  if (!c || !state.session) return;
  state.auto = false;
  updateAutoBtn();
  enqueue({ kind: 'member', personaId: c.dataset.p });
};

$('btnHost').onclick = () => {
  if (!state.session) return;
  state.auto = false;
  updateAutoBtn();
  enqueue({ kind: 'host' });
};

$('btnSummary').onclick = () => {
  if (!state.session) return;
  state.auto = false;
  updateAutoBtn();
  enqueue({ kind: 'summary' });
};

function updateAutoBtn() {
  $('btnAuto').textContent = state.auto ? '停止' : '自动讨论';
}

const idle = () => new Promise((res) => {
  const t = setInterval(() => {
    if (!state.busy && !state.queue.length) {
      clearInterval(t);
      res();
    }
  }, 200);
});

$('btnAuto').onclick = async () => {
  if (!state.session) return;
  if (state.auto) {
    state.auto = false;
    state.queue = [];
    updateAutoBtn();
    return;
  }
  const rounds = Number($('autoRounds').value || 2);
  state.auto = true;
  updateAutoBtn();
  for (let r = 0; r < rounds; r++) {
    if (!state.auto) break;
    if (r > 0 || state.session.messages.length) enqueue({ kind: 'host' });
    for (const p of state.members) {
      if (!state.auto) break;
      enqueue({ kind: 'member', personaId: p.id });
      await idle();
    }
  }
  state.auto = false;
  updateAutoBtn();
};

async function sendUser() {
  const text = $('input').value.trim();
  if (!text || !state.session) return;
  $('input').value = '';
  $('input').style.height = '';
  try {
    const d = await api(`/api/sessions/${state.session.id}/message`, { method: 'POST', body: { content: text } });
    state.session = d.session;
    renderMessages();
  } catch (e) {
    alert(e.message);
  }
}

$('btnSend').onclick = sendUser;
$('input').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendUser();
  }
};
$('input').oninput = () => {
  const el = $('input');
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
};

/* ---------- 纪要 ---------- */
function renderSummary() {
  const sm = state.session?.summary;
  $('btnExport').hidden = !sm;
  if (!sm) {
    $('summary').innerHTML = '<p class="muted">讨论结束后点「生成纪要」，这里会出现要点、概念、自测题与书单。</p>';
    return;
  }
  const list = (arr) => (arr || []).map((x) => `<li>${esc(x)}</li>`).join('');
  const terms = (sm.terms || []).map((t) => `<div class="term"><b>${esc(t.term)}</b>：${esc(t.plain)}</div>`).join('');
  const quiz = (sm.quiz || []).map((q, i) => `<div class="quiz-item" data-a="${Number(q.answer) || 0}">
      <div class="quiz-q">${i + 1}. ${esc(q.q)}</div>
      ${(q.options || []).map((o, j) => `<button class="quiz-opt" data-j="${j}">${'ABCD'[j] || j}. ${esc(o)}</button>`).join('')}
      <div class="quiz-explain" hidden>答案：${'ABCD'[q.answer] ?? q.answer}。${esc(q.explain || '')}</div>
    </div>`).join('');
  const reading = (sm.reading || []).map((r) => `<div class="reading-item"><b>《${esc(r.title)}》</b><span class="muted">${esc(r.author || '')}</span>${esc(r.why || '')}</div>`).join('');
  $('summary').innerHTML = `
    <div class="core">${esc(sm.core || '')}</div>
    ${(sm.takeaways || []).length ? `<h4>带走</h4><ul>${list(sm.takeaways)}</ul>` : ''}
    ${terms ? `<h4>概念</h4>${terms}` : ''}
    ${quiz ? `<h4>自测（点选项看解析）</h4>${quiz}` : ''}
    ${(sm.consensus || []).length ? `<h4>共识</h4><ul>${list(sm.consensus)}</ul>` : ''}
    ${(sm.disputes || []).length ? `<h4>分歧</h4><ul>${(sm.disputes || []).map((d) => `<li><b>${esc(d.issue)}</b>：${esc(d.sides)}</li>`).join('')}</ul>` : ''}
    ${(sm.quotes || []).length ? `<h4>值得记住</h4>${(sm.quotes || []).map((q) => `<blockquote>${esc(q.text)}<br><span class="muted">—— ${esc(q.who)}</span></blockquote>`).join('')}` : ''}
    ${(sm.open || []).length ? `<h4>待续</h4><ul>${list(sm.open)}</ul>` : ''}
    ${(sm.portraits || []).length ? `<h4>人物档案补记</h4><ul>${(sm.portraits || []).map((x) => `<li><b>${esc(x.who)}</b>：${esc(x.insight)}</li>`).join('')}</ul>` : ''}
    ${reading ? `<h4>延伸阅读</h4>${reading}` : ''}
  `;
}

$('summary').onclick = (e) => {
  const b = e.target.closest('.quiz-opt');
  if (!b) return;
  const item = b.closest('.quiz-item');
  const ans = Number(item.dataset.a);
  item.querySelectorAll('.quiz-opt').forEach((x, j) => {
    x.classList.remove('right', 'wrong');
    if (j === ans) x.classList.add('right');
  });
  if (Number(b.dataset.j) !== ans) b.classList.add('wrong');
  item.querySelector('.quiz-explain').hidden = false;
};

$('btnExport').onclick = async () => {
  if (!state.session) return;
  try {
    const id = state.session.id;
    const name = `session-${id}.md`;
    const md = window.StaticAPI
      ? await window.StaticAPI.exportText(id)
      : await fetch(`/api/sessions/${id}/export`).then((r) => r.text());
    if (window.AndroidBridge) {
      window.AndroidBridge.saveFile(name, md);
      return;
    }
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    alert(e.message);
  }
};

/* ---------- 弹窗 ---------- */
function openModal(title, html) {
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = html;
  $('modal').hidden = false;
}
function closeModal() {
  $('modal').hidden = true;
  if ($('settingsBlock').parentElement !== $('settingsView')) {
    $('settingsView').appendChild($('settingsBlock'));
  }
}
$('modalClose').onclick = closeModal;
$('modal').onclick = (e) => {
  if (e.target.id === 'modal') closeModal();
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

function openSettings() {
  if (isNarrow()) {
    setTab('settings');
    return;
  }
  $('modalTitle').textContent = '设置';
  $('modalBody').innerHTML = '';
  $('modalBody').appendChild($('settingsBlock'));
  fillSettingsForm();
  renderInstall();
  $('modal').hidden = false;
}

$('btnSettings').onclick = openSettings;

$('s_save').onclick = async () => {
  try {
    const d = await api('/api/settings', { method: 'POST', body: collectSettings() });
    state.settings = d.settings;
    fillSettingsForm();
    $('s_msg').textContent = '已保存';
  } catch (e) {
    $('s_msg').textContent = e.message;
  }
};
$('s_test').onclick = async () => {
  $('s_msg').textContent = '测试中……';
  try {
    await api('/api/settings', { method: 'POST', body: collectSettings() });
    const d = await api('/api/test', { method: 'POST' });
    $('s_msg').textContent = '连通：' + d.reply;
    state.settings = (await api('/api/data')).settings;
    fillSettingsForm();
  } catch (e) {
    $('s_msg').textContent = e.message;
  }
};
$('s_personas').onclick = () => openPersonas();
$('s_editGroup').onclick = () => {
  const g = currentGroup();
  if (g) groupModal(g);
  else alert('先在「群聊」里选一个群');
};
$('s_newGroup').onclick = () => groupModal(null);

/* ---------- 群编辑 ---------- */
function groupModal(g) {
  const isNew = !g;
  const cur = g || { name: '', theme: '', hostName: '主持人', hostStyle: '', members: [], rules: '每人不超过350字。允许直接反驳他者，可 @姓名 点名。', topics: [] };
  const picks = state.personas
    .map(
      (p) => `<label><input type="checkbox" value="${esc(p.id)}" ${cur.members.includes(p.id) ? 'checked' : ''}/>${esc(p.name)}<span class="hint">${esc(p.field)}</span></label>`
    )
    .join('');
  openModal(
    isNew ? '新建群聊' : '编辑群聊',
    `
    <label>群名</label>
    <input id="g_name" value="${esc(cur.name)}" />
    <label>主线（本群始终围绕的大问题）</label>
    <input id="g_theme" value="${esc(cur.theme)}" />
    <label>主持人名称</label>
    <input id="g_host" value="${esc(cur.hostName)}" />
    <label>主持人风格与职责</label>
    <textarea id="g_hoststyle" rows="2">${esc(cur.hostStyle)}</textarea>
    <label>成员</label>
    <div class="member-pick">${picks}</div>
    <label>群规</label>
    <input id="g_rules" value="${esc(cur.rules)}" />
    <label>预置议题（每行一个）</label>
    <textarea id="g_topics" rows="4">${esc((cur.topics || []).join('\n'))}</textarea>
    <div class="row">
      <button class="primary" id="g_save">保存</button>
      ${isNew ? '' : '<button id="g_del">删除群</button>'}
    </div>`
  );
  $('g_save').onclick = async () => {
    const members = [...document.querySelectorAll('.member-pick input:checked')].map((x) => x.value);
    try {
      await api('/api/groups', {
        method: 'POST',
        body: {
          id: cur.id,
          name: $('g_name').value,
          theme: $('g_theme').value,
          hostName: $('g_host').value,
          hostStyle: $('g_hoststyle').value,
          members,
          rules: $('g_rules').value,
          topics: $('g_topics').value,
        },
      });
      closeModal();
      await load();
      if (!isNew) openGroup(cur.id);
    } catch (e) {
      alert(e.message);
    }
  };
  if (!isNew) {
    $('g_del').onclick = async () => {
      if (!confirm('删除这个群聊？历史场次仍会保留。')) return;
      await api('/api/groups/' + cur.id, { method: 'DELETE' });
      closeModal();
      state.groupId = null;
      await load();
      $('groupName').textContent = '选择一个群聊';
      $('groupTheme').textContent = '';
      $('btnEditGroup').hidden = true;
      show('empty');
    };
  }
}

/* ---------- 人物库 ---------- */
$('btnPersonas').onclick = () => openPersonas();

function openPersonas() {
  const items = state.personas
    .map(
      (p) => `<div class="persona-item">
        <div><b>${esc(p.name)}</b> <span class="hint">${esc(p.field)} · ${esc(p.era)}</span><small>${esc(p.oneLine)}</small></div>
        <div class="ops"><button class="link" data-edit="${esc(p.id)}">编辑</button><button class="link" data-del="${esc(p.id)}">删除</button></div>
      </div>`
    )
    .join('');
  openModal('人物库', `<div class="row" style="margin-top:10px"><button class="primary" id="p_new">新增人物</button></div>${items}`);
  $('p_new').onclick = () => personaModal(null);
  $('modalBody').onclick = async (e) => {
    const ed = e.target.dataset?.edit;
    const del = e.target.dataset?.del;
    if (ed) return personaModal(persona(ed));
    if (del) {
      if (!confirm('删除该人物？')) return;
      await api('/api/personas/' + del, { method: 'DELETE' });
      await load();
      openPersonas();
    }
  };
}

function personaModal(p) {
  const cur = p || { name: '', field: '', era: '', oneLine: '', life: '', claims: [], works: [], blind: '', style: '', taboo: '' };
  openModal(
    p ? '编辑人物：' + p.name : '新增人物',
    `
    <label>姓名</label><input id="p_name" value="${esc(cur.name)}" />
    <label>领域</label><input id="p_field" value="${esc(cur.field)}" placeholder="儒 / 道 / 释 / 墨家 / 法家 / 哲学家 / 心理学家 / 文学家 / 其他" />
    <label>时代</label><input id="p_era" value="${esc(cur.era)}" />
    <label>一句话定位</label><input id="p_one" value="${esc(cur.oneLine)}" />
    <label>生平</label><textarea id="p_life" rows="3">${esc(cur.life)}</textarea>
    <label>核心主张（每行一条）</label><textarea id="p_claims" rows="5">${esc((cur.claims || []).join('\n'))}</textarea>
    <label>代表作（每行一个）</label><textarea id="p_works" rows="2">${esc((cur.works || []).join('\n'))}</textarea>
    <label>局限与盲点</label><textarea id="p_blind" rows="2">${esc(cur.blind)}</textarea>
    <label>说话方式</label><textarea id="p_style" rows="2">${esc(cur.style)}</textarea>
    <label>语言禁忌</label><input id="p_taboo" value="${esc(cur.taboo)}" />
    <div class="row"><button class="primary" id="p_save">保存</button></div>`
  );
  $('p_save').onclick = async () => {
    try {
      await api('/api/personas', {
        method: 'POST',
        body: {
          id: cur.id,
          name: $('p_name').value,
          field: $('p_field').value,
          era: $('p_era').value,
          oneLine: $('p_one').value,
          life: $('p_life').value,
          claims: $('p_claims').value,
          works: $('p_works').value,
          blind: $('p_blind').value,
          style: $('p_style').value,
          taboo: $('p_taboo').value,
        },
      });
      closeModal();
      await load();
      if (state.groupId && !state.session) openGroup(state.groupId);
    } catch (e) {
      alert(e.message);
    }
  };
}

function showDossier(id) {
  const p = persona(id);
  if (!p) return;
  openModal(
    p.name,
    `<div class="dossier">
      <div class="meta">${esc(p.field)} · ${esc(p.era)}</div>
      <p class="lead">${esc(p.oneLine)}</p>
      <h4>生平</h4><p>${esc(p.life)}</p>
      <h4>核心主张</h4><ul>${(p.claims || []).map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      ${(p.works || []).length ? `<h4>代表作</h4><ul>${(p.works || []).map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
      <h4>局限与盲点</h4><p>${esc(p.blind)}</p>
      <h4>说话方式</h4><p>${esc(p.style)}</p>
      <h4>语言禁忌</h4><p>${esc(p.taboo)}</p>
      <div class="row"><button id="d_edit">编辑档案</button></div>
    </div>`
  );
  $('d_edit').onclick = () => personaModal(p);
}

/* ---------- 启动 ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

load()
  .then(() => {
    if (!state.groupId && state.groups.length) openGroup(state.groups[0].id);
    setTab('chat');
  })
  .catch((e) => alert(e.message));
