// 通过 GitHub REST API 把项目部署到仓库并开启 GitHub Pages（无需 git push）
// 用法：GITHUB_TOKEN=xxx node tools/deploy-github.js
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OWNER = process.env.GH_OWNER || 'leeforword';
const REPO = process.env.GH_REPO || 'ai-qunliao';
const TOKEN = process.env.GITHUB_TOKEN;
const API = 'https://api.github.com';
if (!TOKEN) throw new Error('缺少 GITHUB_TOKEN');

async function gh(method, p, body, tries = 3) {
  let res;
  for (let i = 0; i < tries; i++) {
    try {
      res = await fetch(API + p, {
    method,
    headers: {
      authorization: 'Bearer ' + TOKEN,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'content-type': 'application/json',
      'user-agent': 'ai-qunliao-deploy',
    },
        body: body ? JSON.stringify(body) : undefined,
      });
      break;
    } catch (err) {
      if (i === tries - 1) throw err;
      console.log('  重试', i + 1, p.slice(0, 60));
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const err = new Error(`${method} ${p} -> ${res.status}: ${text.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function walk(dir, base, out, skip) {
  for (const name of fs.readdirSync(dir)) {
    if (skip.includes(name)) continue;
    const abs = path.join(dir, name);
    const rel = path.relative(base, abs).split(path.sep).join('/');
    if (fs.statSync(abs).isDirectory()) walk(abs, base, out, skip);
    else out.push({ rel, abs });
  }
  return out;
}

function collect() {
  const files = [];
  for (const f of ['README.md', 'server.js', 'shared.js', 'package.json', '.gitignore', '启动.bat']) {
    files.push({ rel: f, abs: path.join(ROOT, f) });
  }
  walk(path.join(ROOT, 'seed'), ROOT, files, []);
  walk(path.join(ROOT, 'tools'), ROOT, files, []);
  walk(path.join(ROOT, 'public'), ROOT, files, ['seed']);
  walk(path.join(ROOT, 'docs'), ROOT, files, []);
  walk(path.join(ROOT, 'android'), ROOT, files, ['build']);
  return files.filter((f) => fs.existsSync(f.abs));
}

(async () => {
  const me = await gh('GET', '/user');
  console.log('账号:', me.login);

  let repoExists = true;
  try {
    await gh('GET', `/repos/${me.login}/${REPO}`);
  } catch (e) {
    if (e.status !== 404) throw e;
    repoExists = false;
  }
  if (!repoExists) {
    await gh('POST', '/user/repos', {
      name: REPO,
      description: 'AI 群聊 — 跨时空的思想对谈：85 位思想家与文学家，10 个主线群聊，自动生成纪要、概念卡与自测题',
      private: false,
      has_issues: false,
      has_wiki: false,
      auto_init: false,
    });
    console.log('仓库已创建:', `${me.login}/${REPO}`);
  } else {
    console.log('仓库已存在:', `${me.login}/${REPO}`);
  }

  const files = collect();
  console.log('待提交文件数:', files.length);

  // 空仓库无法直接创建 blob：先用 Contents API 放一个 README 初始化 main 分支
  let parents = [];
  try {
    const ref = await gh('GET', `/repos/${me.login}/${REPO}/git/ref/heads/main`);
    parents = [ref.object.sha];
  } catch (e) {
    if (e.status !== 404 && e.status !== 409) throw e;
    const readme = files.find((f) => f.rel === 'README.md');
    const content = fs.readFileSync(readme.abs).toString('base64');
    await gh('PUT', `/repos/${me.login}/${REPO}/contents/README.md`, { message: '初始化仓库', content });
    const ref = await gh('GET', `/repos/${me.login}/${REPO}/git/ref/heads/main`);
    parents = [ref.object.sha];
    console.log('已初始化 main 分支');
  }

  const tree = [];
  for (const f of files) {
    const content = fs.readFileSync(f.abs).toString('base64');
    const blob = await gh('POST', `/repos/${me.login}/${REPO}/git/blobs`, { content, encoding: 'base64' });
    tree.push({ path: f.rel, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const newTree = await gh('POST', `/repos/${me.login}/${REPO}/git/trees`, { tree });

  const commit = await gh('POST', `/repos/${me.login}/${REPO}/git/commits`, {
    message: repoExists ? '更新：静态部署版与文档' : '初始化：AI 群聊（本地版 + GitHub Pages 静态版）',
    tree: newTree.sha,
    parents,
  });
  if (parents.length) {
    await gh('PATCH', `/repos/${me.login}/${REPO}/git/refs/heads/main`, { sha: commit.sha, force: true });
  } else {
    await gh('POST', `/repos/${me.login}/${REPO}/git/refs`, { ref: 'refs/heads/main', sha: commit.sha });
  }
  console.log('已提交:', commit.sha.slice(0, 10));

  // 开启 GitHub Pages（来源 main 分支 /docs）
  try {
    await gh('POST', `/repos/${me.login}/${REPO}/pages`, { source: { branch: 'main', path: '/docs' } });
    console.log('GitHub Pages 已开启');
  } catch (e) {
    if (e.status === 409) console.log('GitHub Pages 此前已开启');
    else throw e;
  }
  const pages = await gh('GET', `/repos/${me.login}/${REPO}/pages`);
  console.log('Pages 地址:', pages.html_url, '状态:', pages.status, '来源:', pages.source?.branch, pages.source?.path);
  console.log('仓库地址:', `https://github.com/${me.login}/${REPO}`);
})().catch((e) => {
  console.error('部署失败:', e.message);
  process.exit(1);
});
