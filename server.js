const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const core = require('./shared.js');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const SESS = path.join(DATA, 'sessions');
const SEED = path.join(ROOT, 'seed');

for (const d of [DATA, SESS]) fs.mkdirSync(d, { recursive: true });

const F = {
  personas: path.join(DATA, 'personas.json'),
  groups: path.join(DATA, 'groups.json'),
  settings: path.join(DATA, 'settings.json'),
};

function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

function ensureSeed() {
  for (const key of ['personas', 'groups']) {
    if (!fs.existsSync(F[key])) {
      writeJSON(F[key], readJSON(path.join(SEED, key + '.json'), []));
    }
  }
  if (!fs.existsSync(F.settings)) {
    writeJSON(F.settings, {
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: '',
      model: 'gpt-4o-mini',
      temperature: 0.8,
    });
  }
}
ensureSeed();

const getPersonas = () => readJSON(F.personas, []);
const getGroups = () => readJSON(F.groups, []);
const getSettings = () => readJSON(F.settings, {});

function sessionPath(id) {
  return path.join(SESS, id.replace(/[^\w-]/g, '') + '.json');
}
function readSession(id) {
  return readJSON(sessionPath(id), null);
}

async function callLLM(messages, opts) {
  return core.callLLM(getSettings(), messages, opts);
}

const { buildHistory, personaPrompt, hostPrompt, summaryPrompt } = core;

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let buf = '';
    req.on('data', (c) => {
      buf += c;
      if (buf.length > 2e6) reject(new Error('请求体过大'));
    });
    req.on('end', () => {
      try {
        resolve(buf ? JSON.parse(buf) : {});
      } catch {
        reject(new Error('JSON 解析失败'));
      }
    });
    req.on('error', reject);
  });
}

const parseJSONLoose = core.parseSummary;

async function api(req, res, url) {
  const p = url.pathname;
  const method = req.method;

  if (p === '/api/data' && method === 'GET') {
    const s = getSettings();
    const sessions = fs
      .readdirSync(SESS)
      .filter((f) => f.endsWith('.json'))
      .map((f) => readJSON(path.join(SESS, f), null))
      .filter(Boolean)
      .map((x) => ({
        id: x.id,
        groupId: x.groupId,
        groupName: x.groupName,
        topic: x.topic,
        createdAt: x.createdAt,
        count: x.messages.length,
        hasSummary: !!x.summary,
      }))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return send(res, 200, {
      personas: getPersonas(),
      groups: getGroups(),
      settings: { ...s, apiKey: s.apiKey ? '已设置' : '' },
      sessions,
      lan: lanUrls(),
    });
  }

  if (p === '/api/settings' && method === 'POST') {
    const body = await readBody(req);
    const cur = getSettings();
    const next = {
      provider: body.provider ?? cur.provider,
      baseUrl: (body.baseUrl ?? cur.baseUrl ?? '').trim(),
      model: (body.model ?? cur.model ?? '').trim(),
      temperature: Number(body.temperature ?? cur.temperature ?? 0.8),
      apiKey: body.apiKey && body.apiKey !== '已设置' ? body.apiKey.trim() : cur.apiKey,
    };
    writeJSON(F.settings, next);
    return send(res, 200, { ok: true, settings: { ...next, apiKey: next.apiKey ? '已设置' : '' } });
  }

  if (p === '/api/test' && method === 'POST') {
    const out = await callLLM([{ role: 'user', content: '请只回复两个字：连通' }], { maxTokens: 20 });
    return send(res, 200, { ok: true, reply: out });
  }

  if (p === '/api/personas' && method === 'POST') {
    const body = await readBody(req);
    const list = getPersonas();
    const item = {
      id: body.id || 'p_' + Date.now(),
      name: body.name || '未命名',
      field: body.field || '其他',
      era: body.era || '',
      oneLine: body.oneLine || '',
      life: body.life || '',
      claims: Array.isArray(body.claims) ? body.claims : String(body.claims || '').split('\n').map((x) => x.trim()).filter(Boolean),
      works: Array.isArray(body.works) ? body.works : String(body.works || '').split('\n').map((x) => x.trim()).filter(Boolean),
      blind: body.blind || '',
      style: body.style || '',
      taboo: body.taboo || '',
    };
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = item;
    else list.push(item);
    writeJSON(F.personas, list);
    return send(res, 200, { ok: true, persona: item });
  }

  if (p.startsWith('/api/personas/') && method === 'DELETE') {
    const id = decodeURIComponent(p.split('/').pop());
    writeJSON(F.personas, getPersonas().filter((x) => x.id !== id));
    return send(res, 200, { ok: true });
  }

  if (p === '/api/groups' && method === 'POST') {
    const body = await readBody(req);
    const list = getGroups();
    const item = {
      id: body.id || 'g_' + Date.now(),
      name: body.name || '新群聊',
      theme: body.theme || '',
      hostName: body.hostName || '主持人',
      hostStyle: body.hostStyle || '',
      members: Array.isArray(body.members) ? body.members : [],
      rules: body.rules || '',
      topics: Array.isArray(body.topics) ? body.topics : String(body.topics || '').split('\n').map((x) => x.trim()).filter(Boolean),
    };
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = item;
    else list.push(item);
    writeJSON(F.groups, list);
    return send(res, 200, { ok: true, group: item });
  }

  if (p.startsWith('/api/groups/') && method === 'DELETE') {
    const id = decodeURIComponent(p.split('/').pop());
    writeJSON(F.groups, getGroups().filter((x) => x.id !== id));
    return send(res, 200, { ok: true });
  }

  if (p === '/api/sessions' && method === 'POST') {
    const body = await readBody(req);
    const g = getGroups().find((x) => x.id === body.groupId);
    if (!g) return send(res, 400, { error: '群聊不存在' });
    const s = {
      id: 's_' + Date.now(),
      groupId: g.id,
      groupName: g.name,
      topic: (body.topic || '').trim() || g.topics[0] || g.theme,
      createdAt: new Date().toISOString(),
      messages: [],
      summary: null,
    };
    writeJSON(sessionPath(s.id), s);
    return send(res, 200, { session: s });
  }

  const m = p.match(/^\/api\/sessions\/([\w-]+)(\/.*)?$/);
  if (m) {
    const s = readSession(m[1]);
    if (!s) return send(res, 404, { error: '会话不存在' });
    const sub = m[2] || '';
    const g = getGroups().find((x) => x.id === s.groupId) || { name: s.groupName, theme: '', members: [], rules: '', hostName: '主持人' };
    const personas = getPersonas();
    const members = (g.members || []).map((id) => personas.find((x) => x.id === id)).filter(Boolean);

    if (sub === '' && method === 'GET') return send(res, 200, { session: s, group: g, members });
    if (sub === '' && method === 'DELETE') {
      fs.unlinkSync(sessionPath(s.id));
      return send(res, 200, { ok: true });
    }

    if (sub === '/message' && method === 'POST') {
      const body = await readBody(req);
      const text = (body.content || '').trim();
      if (!text) return send(res, 400, { error: '内容为空' });
      s.messages.push({ role: 'user', name: '你', content: text, at: new Date().toISOString() });
      writeJSON(sessionPath(s.id), s);
      return send(res, 200, { session: s });
    }

    if (sub === '/turn' && method === 'POST') {
      const body = await readBody(req);
      const kind = body.kind || 'member';
      const note = (body.note || '').trim();
      const history = buildHistory(s);
      let msgs, name, personaId = null, role;

      if (kind === 'member') {
        const p = personas.find((x) => x.id === body.personaId);
        if (!p) return send(res, 400, { error: '成员不存在' });
        msgs = [{ role: 'system', content: personaPrompt(p, g, s) }, ...history];
        msgs.push({
          role: 'user',
          content: `现在请你以「${p.name}」的身份发言。${note ? '补充要求：' + note : ''}`,
        });
        name = p.name;
        personaId = p.id;
        role = 'member';
      } else if (kind === 'host') {
        msgs = [{ role: 'system', content: hostPrompt(g, s, members) }, ...history];
        msgs.push({
          role: 'user',
          content: s.messages.length
            ? `现在请你串场：指出刚才发言中的分歧或漏洞，并点名请下一位成员发言（用 @姓名）。${note ? '补充要求：' + note : ''}`
            : `现在请你开场：用两三句点明本场核心争议，并请一位成员先发言。${note ? '补充要求：' + note : ''}`,
        });
        name = g.hostName || '主持人';
        role = 'host';
      } else if (kind === 'summary') {
        msgs = [{ role: 'system', content: summaryPrompt(g, s, members) }, ...history];
        msgs.push({ role: 'user', content: '现在请输出本场纪要的 JSON。' });
        const raw = await callLLM(msgs, { maxTokens: 2000, json: true });
        s.summary = parseJSONLoose(raw);
        s.summaryAt = new Date().toISOString();
        writeJSON(sessionPath(s.id), s);
        return send(res, 200, { session: s });
      } else {
        return send(res, 400, { error: '未知动作' });
      }

      const content = await callLLM(msgs, { maxTokens: 1200 });
      s.messages.push({ role, personaId, name, content, at: new Date().toISOString() });
      writeJSON(sessionPath(s.id), s);
      return send(res, 200, { session: s });
    }

    if (sub === '/export' && method === 'GET') {
      const md = core.exportMarkdown(s, g);
      res.writeHead(200, {
        'content-type': 'text/markdown; charset=utf-8',
        'content-disposition': `attachment; filename="session-${s.id}.md"`,
      });
      return res.end(md);
    }
  }

  return send(res, 404, { error: '未找到接口' });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const it of list || []) {
      if (it.family === 'IPv4' && !it.internal) out.push(`http://${it.address}:${PORT}`);
    }
  }
  return out;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/' || rel === '') rel = '/index.html';
    const file = rel === '/shared.js' ? path.join(ROOT, 'shared.js') : path.join(PUBLIC, path.normalize(rel).replace(/^([/\\])+/, ''));
    const allowed = file.startsWith(PUBLIC) || file === path.join(ROOT, 'shared.js');
    if (!allowed || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('404');
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    send(res, 500, { error: e.message || String(e) });
  }
});

const PORT = Number(process.env.PORT || 5173);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`AI 群聊已启动： http://localhost:${PORT}`);
  for (const u of lanUrls()) console.log(`手机访问（同一 Wi-Fi）： ${u}`);
});
