// 把 public/ + shared.js 组装成可部署的静态站点目录 docs/
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'public');
const OUT = path.join(ROOT, 'docs');

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    const a = path.join(from, name);
    const b = path.join(to, name);
    if (fs.statSync(a).isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
copyDir(SRC, OUT);
fs.copyFileSync(path.join(ROOT, 'shared.js'), path.join(OUT, 'shared.js'));
// 种子数据以 seed/ 为准，避免 public/seed 副本过期
fs.mkdirSync(path.join(OUT, 'seed'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'seed/personas.json'), path.join(OUT, 'seed/personas.json'));
fs.copyFileSync(path.join(ROOT, 'seed/groups.json'), path.join(OUT, 'seed/groups.json'));
// 静态站点不需要服务器文件
fs.rmSync(path.join(OUT, 'server.js'), { force: true });
console.log('docs/ 构建完成：', fs.readdirSync(OUT).join(', '));
