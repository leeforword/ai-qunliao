// 创建 GitHub Release 并上传 APK
const fs = require('fs');
const path = require('path');
const OWNER = process.env.GH_OWNER || 'leeforword';
const REPO = process.env.GH_REPO || 'ai-qunliao';
const TOKEN = process.env.GITHUB_TOKEN;
const TAG = 'v1.0.0';
const APK = path.join(__dirname, '..', 'android', 'build', 'ai-qunliao.apk');

async function gh(method, url, body, headers = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      authorization: 'Bearer ' + TOKEN,
      accept: 'application/vnd.github+json',
      'user-agent': 'ai-qunliao-release',
      ...headers,
    },
    body,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok && res.status !== 422) throw new Error(`${method} ${url} -> ${res.status}: ${text.slice(0, 300)}`);
  return { status: res.status, data };
}

(async () => {
  const rel = await gh('POST', `https://api.github.com/repos/${OWNER}/${REPO}/releases`, JSON.stringify({
    tag_name: TAG,
    name: TAG + ' · 安卓安装包',
    body: 'AI 群聊安卓安装包（WebView 外壳，独立运行、无浏览器边框）。安装：下载 ai-qunliao.apk → 手机上点开 → 允许安装未知应用 → 安装。',
  }), { 'content-type': 'application/json' });
  const release = rel.data;
  let id = release.id;
  if (rel.status === 422) {
    const list = await gh('GET', `https://api.github.com/repos/${OWNER}/${REPO}/releases/tags/${TAG}`);
    id = list.data.id;
  }
  console.log('release id:', id);
  // 删除同名旧资产
  const assets = (await gh('GET', `https://api.github.com/repos/${OWNER}/${REPO}/releases/${id}/assets`)).data;
  for (const a of assets.filter((x) => x.name === 'ai-qunliao.apk')) {
    await gh('DELETE', `https://api.github.com/repos/${OWNER}/${REPO}/releases/assets/${a.id}`);
  }
  const buf = fs.readFileSync(APK);
  const up = await gh('POST', `https://uploads.github.com/repos/${OWNER}/${REPO}/releases/${id}/assets?name=ai-qunliao.apk`, buf, {
    'content-type': 'application/vnd.android.package-archive',
    'content-length': String(buf.length),
  });
  console.log('上传完成:', up.data.browser_download_url, up.data.size + ' bytes');
})().catch((e) => { console.error('失败:', e.message); process.exit(1); });
