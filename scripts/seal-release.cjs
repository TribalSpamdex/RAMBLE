const fs=require('node:fs'),crypto=require('node:crypto');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const html=fs.readFileSync('index.html','utf8');
const assets=[...html.matchAll(/(?:href|src)="([^"#?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
const files={};
for(const p of [...new Set(['index.html',...assets,'data/local-guides.json','data/published-walks.json','data/cornwall-guides.json','data/cornwall-paths.json','data/council-returns.json',...require('../data/council-returns.json').indexes.map(x=>'data/'+x),'data/dorset-guides.json','data/paths/outlines.json','assets/image-credit.json'])].sort())files[p]=hash(fs.readFileSync(p));
const version=require('../package.json').version, build=hash(JSON.stringify(files));
fs.writeFileSync('release.json',JSON.stringify({version,build})+'\n');
fs.writeFileSync('sw.js',fs.readFileSync('sw.js','utf8').replace(/^const RELEASE = .*; \/\/ release$/m,'const RELEASE = '+JSON.stringify({version,build,files})+'; // release'));
