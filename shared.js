(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AIQunCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function buildHistory(session, limit) {
    limit = limit || 24;
    return session.messages.slice(-limit).map(function (m) {
      var who = m.role === 'user' ? '用户（真实提问者）' : m.name;
      return { role: 'user', content: '【' + who + '】：' + m.content };
    });
  }

  function personaPrompt(p, g, s) {
    return '你现在扮演「' + p.name + '」（' + p.era + '，' + p.field + '）。\n\n' +
      '一句话定位：' + p.oneLine + '\n' +
      '生平：' + p.life + '\n' +
      '核心主张：\n' + (p.claims || []).map(function (c) { return '- ' + c; }).join('\n') + '\n' +
      '局限与盲点：' + (p.blind || '（未填）') + '\n' +
      '说话方式：' + (p.style || '') + '\n' +
      '语言禁忌：' + (p.taboo || '') + '\n\n' +
      '【所在群聊】' + g.name + '｜主线：' + g.theme + '\n' +
      '【本场议题】' + s.topic + '\n' +
      (g.rules ? '【群规】' + g.rules : '') + '\n\n' +
      '【发言守则】\n' +
      '1. 只说你本人会说的话，保持时代、立场与人格一致，绝不出戏，绝不自称AI或角色扮演者。\n' +
      '2. 直接进入观点，不寒暄、不客套、不做全局总结。\n' +
      '3. 有不同意见就直指其人，可写「@姓名」点名交锋；不必人人赞同。\n' +
      '4. 篇幅 150—400 字。\n' +
      '5. 不要在开头写「' + p.name + '：」这类署名。';
  }

  function hostPrompt(g, s, members) {
    return '你是这场群聊的「' + (g.hostName || '主持人') + '」。' + (g.hostStyle || '') + '\n\n' +
      '【所在群聊】' + g.name + '｜主线：' + g.theme + '\n' +
      '【本场议题】' + s.topic + '\n' +
      '【在场成员】' + members.map(function (m) { return m.name; }).join('、') + '\n\n' +
      '你的职责只有一件：推进讨论。开场时点明本场核心争议并请一位成员先发言；过程中指出分歧、追问、或点名请下一位（用 @姓名）；收束时点出尚未解决的问题。\n' +
      '不超过150字，不写署名，不重复别人说过的话，不替成员总结立场。';
  }

  function summaryPrompt(g, s, members) {
    return '你是这场群聊的「' + (g.hostName || '主持人') + '」，负责撰写本场纪要。\n\n' +
      '【群聊】' + g.name + '｜主线：' + g.theme + '\n' +
      '【本场议题】' + s.topic + '\n' +
      '【在场成员】' + members.map(function (m) { return m.name; }).join('、') + '\n\n' +
      '请只输出一个 JSON 对象，结构如下，不要输出任何其他文字：\n' +
      '{\n' +
      '  "core": "用两三句话概括本场讨论的核心推进",\n' +
      '  "consensus": ["达成共识的点，最多3条"],\n' +
      '  "disputes": [{"issue": "分歧点", "sides": "谁持什么立场，一句话"}],\n' +
      '  "quotes": [{"who": "姓名", "text": "本场中最值得记住的一句原话或要点"}],\n' +
      '  "open": ["尚未解决、值得下一场继续的问题，最多3条"],\n' +
      '  "portraits": [{"who": "姓名", "insight": "通过本场讨论，可以补充到该人物档案里的一条新认识"}],\n' +
      '  "takeaways": ["本场最值得带走的学习要点，3条，每条一句话"],\n' +
      '  "terms": [{"term": "本场涉及的关键概念或术语", "plain": "用一句大白话解释它"}],\n' +
      '  "quiz": [{"q": "检测是否真听懂的选择题（考本场讨论的核心分歧或概念）", "options": ["选项1", "选项2", "选项3", "选项4"], "answer": 0, "explain": "为什么选它，并说明其余选项错在哪"}],\n' +
      '  "reading": [{"title": "真实存在的书或篇目名", "author": "作者", "why": "一句话说明为什么推荐读它"}]\n' +
      '}\n' +
      '数量要求：terms 2—4 条；quiz 恰好 3 题，answer 为正确选项的下标 0—3，选项要有迷惑性；reading 2—3 条，只推荐真实出版过的作品；takeaways 3 条。所有内容必须紧扣本场发言，不要编造。';
  }

  function parseSummary(text) {
    var cleaned = String(text).replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    var start = cleaned.indexOf('{');
    var end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1) throw new Error('纪要解析失败');
    return JSON.parse(cleaned.slice(start, end + 1));
  }

  function exportMarkdown(s, g) {
    var lines = [
      '# ' + s.groupName + '｜' + s.topic,
      '',
      '主线：' + ((g && g.theme) || ''),
      '时间：' + new Date(s.createdAt).toLocaleString('zh-CN'),
      '',
    ];
    s.messages.forEach(function (msg) { lines.push('**' + msg.name + '**：' + msg.content, ''); });
    if (s.summary) {
      var sm = s.summary;
      lines.push('---', '', '## 纪要', '', sm.core || '', '');
      if ((sm.consensus || []).length) lines.push('### 共识', ...sm.consensus.map(function (x) { return '- ' + x; }), '');
      if ((sm.disputes || []).length) lines.push('### 分歧', ...sm.disputes.map(function (x) { return '- ' + x.issue + '：' + x.sides; }), '');
      if ((sm.quotes || []).length) lines.push('### 值得记住', ...sm.quotes.map(function (x) { return '> ' + x.text + ' —— ' + x.who; }), '');
      if ((sm.open || []).length) lines.push('### 待续', ...sm.open.map(function (x) { return '- ' + x; }), '');
      if ((sm.portraits || []).length) lines.push('### 人物档案补记', ...sm.portraits.map(function (x) { return '- ' + x.who + '：' + x.insight; }), '');
      if ((sm.takeaways || []).length) lines.push('', '## 带走', ...sm.takeaways.map(function (x) { return '- ' + x; }), '');
      if ((sm.terms || []).length) lines.push('## 概念', ...sm.terms.map(function (t) { return '- **' + t.term + '**：' + t.plain; }), '');
      if ((sm.quiz || []).length) {
        lines.push('## 自测', '');
        sm.quiz.forEach(function (q, i) {
          lines.push((i + 1) + '. ' + q.q);
          (q.options || []).forEach(function (o, j) { lines.push('   ' + ('ABCD'[j] || j) + '. ' + o); });
          lines.push('   答案：' + ('ABCD'[q.answer] != null ? 'ABCD'[q.answer] : q.answer) + '。' + (q.explain || ''), '');
        });
      }
      if ((sm.reading || []).length) lines.push('## 延伸阅读', ...sm.reading.map(function (r) { return '- 《' + r.title + '》 — ' + r.author + '：' + r.why; }), '');
    }
    return lines.join('\n');
  }

  async function callLLM(settings, messages, opts) {
    opts = opts || {};
    var maxTokens = opts.maxTokens || 1200;
    var base = (settings.baseUrl || '').trim().replace(/\/+$/, '');
    var key = (settings.apiKey || '').trim();
    var model = (settings.model || '').trim();
    if (!base || !key || !model) throw new Error('请先在「设置」中填写 API 地址、密钥和模型');

    var url, headers, body;
    if (settings.provider === 'anthropic') {
      url = base.endsWith('/messages') ? base : base + '/v1/messages';
      var system = messages.filter(function (m) { return m.role === 'system'; }).map(function (m) { return m.content; }).join('\n\n');
      var rest = messages.filter(function (m) { return m.role !== 'system'; }).map(function (m) {
        return { role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content };
      });
      headers = {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      };
      body = { model: model, max_tokens: maxTokens, system: system, messages: rest, temperature: Number(settings.temperature != null ? settings.temperature : 0.8) };
    } else {
      url = base.endsWith('/chat/completions') ? base : base + '/chat/completions';
      headers = { 'content-type': 'application/json', authorization: 'Bearer ' + key };
      body = { model: model, messages: messages, max_tokens: maxTokens, temperature: Number(settings.temperature != null ? settings.temperature : 0.8) };
      if (opts.json) body.response_format = { type: 'json_object' };
    }

    var res;
    try {
      res = await fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(body) });
    } catch (e) {
      throw new Error('无法连接模型接口（也可能是该厂商不允许浏览器直接调用，可改用本地版）：' + e.message);
    }
    var text = await res.text();
    if (!res.ok) throw new Error('模型接口返回 ' + res.status + '：' + text.slice(0, 400));
    var data = JSON.parse(text);
    var out;
    if (settings.provider === 'anthropic') {
      out = (data.content || []).filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join('\n');
    } else {
      out = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
    }
    if (!out.trim()) throw new Error('模型返回内容为空');
    return out.trim();
  }

  return {
    buildHistory: buildHistory,
    personaPrompt: personaPrompt,
    hostPrompt: hostPrompt,
    summaryPrompt: summaryPrompt,
    parseSummary: parseSummary,
    exportMarkdown: exportMarkdown,
    callLLM: callLLM,
  };
});
