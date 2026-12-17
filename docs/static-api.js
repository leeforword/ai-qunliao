(function () {
  var isStatic = location.hostname.endsWith('.github.io') || new URLSearchParams(location.search).has('static');
  if (!isStatic) return;

  var NS = 'aiqun.';
  var LS = {
    get: function (k, d) {
      try {
        var v = localStorage.getItem(NS + k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set: function (k, v) {
      localStorage.setItem(NS + k, JSON.stringify(v));
    },
  };
  var core = window.AIQunCore;
  var DEFAULT_SETTINGS = { provider: 'openai', baseUrl: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat', temperature: 0.8 };
  var seedCache = null;

  async function seeds() {
    if (!seedCache) {
      var pair = await Promise.all([
        fetch('./seed/personas.json').then(function (r) { return r.json(); }),
        fetch('./seed/groups.json').then(function (r) { return r.json(); }),
      ]);
      seedCache = { personas: pair[0], groups: pair[1] };
    }
    return seedCache;
  }
  async function getPersonas() {
    var v = LS.get('personas', null);
    if (!v) { v = (await seeds()).personas; LS.set('personas', v); }
    return v;
  }
  async function getGroups() {
    var v = LS.get('groups', null);
    if (!v) { v = (await seeds()).groups; LS.set('groups', v); }
    return v;
  }
  function getSettings() {
    var v = LS.get('settings', null);
    if (!v) { v = Object.assign({}, DEFAULT_SETTINGS); LS.set('settings', v); }
    return v;
  }
  function getSessionsMap() {
    return LS.get('sessions', {});
  }
  function saveSession(s) {
    var all = getSessionsMap();
    all[s.id] = s;
    LS.set('sessions', all);
  }
  function lines(v) {
    return Array.isArray(v) ? v : String(v || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function fail(msg) {
    throw new Error(msg);
  }

  async function request(path, options) {
    options = options || {};
    var method = options.method || 'GET';
    var body = options.body || {};
    var m;

    if (path === '/api/data' && method === 'GET') {
      var s = getSettings();
      var map = getSessionsMap();
      var sessions = Object.keys(map).map(function (k) {
        var x = map[k];
        return { id: x.id, groupId: x.groupId, groupName: x.groupName, topic: x.topic, createdAt: x.createdAt, count: x.messages.length, hasSummary: !!x.summary };
      }).sort(function (a, b) { return (b.createdAt || '').localeCompare(a.createdAt || ''); });
      return {
        personas: await getPersonas(),
        groups: await getGroups(),
        settings: Object.assign({}, s, { apiKey: s.apiKey ? '已设置' : '' }),
        sessions: sessions,
        lan: [],
      };
    }

    if (path === '/api/settings' && method === 'POST') {
      var cur = getSettings();
      var next = {
        provider: body.provider != null ? body.provider : cur.provider,
        baseUrl: String(body.baseUrl != null ? body.baseUrl : cur.baseUrl || '').trim(),
        model: String(body.model != null ? body.model : cur.model || '').trim(),
        temperature: Number(body.temperature != null ? body.temperature : cur.temperature != null ? cur.temperature : 0.8),
        apiKey: body.apiKey && body.apiKey !== '已设置' ? String(body.apiKey).trim() : cur.apiKey,
      };
      LS.set('settings', next);
      return { ok: true, settings: Object.assign({}, next, { apiKey: next.apiKey ? '已设置' : '' }) };
    }

    if (path === '/api/test' && method === 'POST') {
      var out = await core.callLLM(getSettings(), [{ role: 'user', content: '请只回复两个字：连通' }], { maxTokens: 20 });
      return { ok: true, reply: out };
    }

    if (path === '/api/personas' && method === 'POST') {
      var personas = await getPersonas();
      var item = {
        id: body.id || 'p_' + Date.now(),
        name: body.name || '未命名',
        field: body.field || '其他',
        era: body.era || '',
        oneLine: body.oneLine || '',
        life: body.life || '',
        claims: lines(body.claims),
        works: lines(body.works),
        blind: body.blind || '',
        style: body.style || '',
        taboo: body.taboo || '',
      };
      var i = personas.findIndex(function (x) { return x.id === item.id; });
      if (i >= 0) personas[i] = item; else personas.push(item);
      LS.set('personas', personas);
      return { ok: true, persona: item };
    }

    if (path.indexOf('/api/personas/') === 0 && method === 'DELETE') {
      var pid = decodeURIComponent(path.split('/').pop());
      LS.set('personas', (await getPersonas()).filter(function (x) { return x.id !== pid; }));
      return { ok: true };
    }

    if (path === '/api/groups' && method === 'POST') {
      var groups = await getGroups();
      var g = {
        id: body.id || 'g_' + Date.now(),
        name: body.name || '新群聊',
        theme: body.theme || '',
        hostName: body.hostName || '主持人',
        hostStyle: body.hostStyle || '',
        members: Array.isArray(body.members) ? body.members : [],
        rules: body.rules || '',
        topics: lines(body.topics),
      };
      var gi = groups.findIndex(function (x) { return x.id === g.id; });
      if (gi >= 0) groups[gi] = g; else groups.push(g);
      LS.set('groups', groups);
      return { ok: true, group: g };
    }

    if (path.indexOf('/api/groups/') === 0 && method === 'DELETE') {
      var gid = decodeURIComponent(path.split('/').pop());
      LS.set('groups', (await getGroups()).filter(function (x) { return x.id !== gid; }));
      return { ok: true };
    }

    if (path === '/api/sessions' && method === 'POST') {
      var gs = await getGroups();
      var grp = gs.find(function (x) { return x.id === body.groupId; });
      if (!grp) fail('群聊不存在');
      var sNew = {
        id: 's_' + Date.now(),
        groupId: grp.id,
        groupName: grp.name,
        topic: String(body.topic || '').trim() || (grp.topics || [])[0] || grp.theme,
        createdAt: new Date().toISOString(),
        messages: [],
        summary: null,
      };
      saveSession(sNew);
      return { session: sNew };
    }

    m = path.match(/^\/api\/sessions\/([\w-]+)(\/.*)?$/);
    if (m) {
      var sid = m[1];
      var sub = m[2] || '';
      var sessionsMap = getSessionsMap();
      var s = sessionsMap[sid];
      if (!s) fail('会话不存在');
      var allG = await getGroups();
      var group = allG.find(function (x) { return x.id === s.groupId; }) || { name: s.groupName, theme: '', members: [], rules: '', hostName: '主持人' };
      var personas = await getPersonas();
      var members = (group.members || []).map(function (id) { return personas.find(function (x) { return x.id === id; }); }).filter(Boolean);

      if (sub === '' && method === 'GET') return { session: s, group: group, members: members };
      if (sub === '' && method === 'DELETE') {
        delete sessionsMap[sid];
        LS.set('sessions', sessionsMap);
        return { ok: true };
      }
      if (sub === '/message' && method === 'POST') {
        var txt = String(body.content || '').trim();
        if (!txt) fail('内容为空');
        s.messages.push({ role: 'user', name: '你', content: txt, at: new Date().toISOString() });
        saveSession(s);
        return { session: s };
      }
      if (sub === '/turn' && method === 'POST') {
        var kind = body.kind || 'member';
        var note = String(body.note || '').trim();
        var history = core.buildHistory(s);
        var msgs, name, personaId = null, role;
        if (kind === 'member') {
          var p = personas.find(function (x) { return x.id === body.personaId; });
          if (!p) fail('成员不存在');
          msgs = [{ role: 'system', content: core.personaPrompt(p, group, s) }].concat(history);
          msgs.push({ role: 'user', content: '现在请你以「' + p.name + '」的身份发言。' + (note ? '补充要求：' + note : '') });
          name = p.name; personaId = p.id; role = 'member';
        } else if (kind === 'host') {
          msgs = [{ role: 'system', content: core.hostPrompt(group, s, members) }].concat(history);
          msgs.push({
            role: 'user',
            content: s.messages.length
              ? '现在请你串场：指出刚才发言中的分歧或漏洞，并点名请下一位成员发言（用 @姓名）。' + (note ? '补充要求：' + note : '')
              : '现在请你开场：用两三句点明本场核心争议，并请一位成员先发言。' + (note ? '补充要求：' + note : ''),
          });
          name = group.hostName || '主持人'; role = 'host';
        } else if (kind === 'summary') {
          msgs = [{ role: 'system', content: core.summaryPrompt(group, s, members) }].concat(history);
          msgs.push({ role: 'user', content: '现在请输出本场纪要的 JSON。' });
          var raw = await core.callLLM(getSettings(), msgs, { maxTokens: 2000, json: true });
          s.summary = core.parseSummary(raw);
          s.summaryAt = new Date().toISOString();
          saveSession(s);
          return { session: s };
        } else {
          fail('未知动作');
        }
        var content = await core.callLLM(getSettings(), msgs, { maxTokens: 1200 });
        s.messages.push({ role: role, personaId: personaId, name: name, content: content, at: new Date().toISOString() });
        saveSession(s);
        return { session: s };
      }
    }
    fail('未找到接口');
  }

  async function exportText(sid) {
    var s = getSessionsMap()[sid];
    if (!s) fail('会话不存在');
    var groups = await getGroups();
    var group = groups.find(function (x) { return x.id === s.groupId; }) || { theme: '' };
    return core.exportMarkdown(s, group);
  }

  window.StaticAPI = { request: request, exportText: exportText };
})();
