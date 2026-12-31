import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
const url = new URL(process.env.CROW_PUBLIC_URL || 'https://crowhub.pages.dev');
if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username || url.password)
  throw Error('CROW_PUBLIC_URL must be a canonical HTTPS origin');
const root = new URL('../', import.meta.url);
const out = new URL('dist-public/', root);
await mkdir(new URL('branding/', out), {recursive:true});
const html = (await readFile(new URL('release/index.html',root),'utf8')).replaceAll('__SITE_URL__',url.origin);
await writeFile(new URL('index.html',out),html);
for (const file of ['site.css','site.js']) await copyFile(new URL('release/'+file,root),new URL(file,out));
await copyFile(new URL('public/branding/logoCROW.jpeg',root),new URL('branding/logoCROW.jpeg',out));
await writeFile(new URL('robots.txt',out),`User-agent: *\nAllow: /\nSitemap: ${url.origin}/sitemap.xml\n`);
await writeFile(new URL('sitemap.xml',out),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${url.origin}/</loc></url></urlset>\n`);
await writeFile(new URL('_headers',out),`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: default-src 'self'; img-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'\n  X-Frame-Options: DENY\n`);
console.log('Public release built for '+url.origin);
