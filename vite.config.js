import { defineConfig, loadEnv } from 'vite';
import { runtimeConfig } from './src/lib/runtimeConfig.js';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function briefingFixtures() {
  return {name:'crow-development-video-fixtures',apply:'serve',configureServer(server) {
    server.middlewares.use((req,res,next)=>{
      const match=/^\/@crow-fixtures\/(book|circuit|court|curve|house|ports)\.webm$/.exec(req.url||'');
      if(!match)return next();
      const file=fileURLToPath(new URL('./fixtures/briefings/'+match[1]+'.webm',import.meta.url));
      const size=statSync(file).size;
      const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
      res.setHeader('Content-Type','video/webm');res.setHeader('Accept-Ranges','bytes');
      if(range){
        const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),size-1):size-1;
        if(start>end||start>=size){res.statusCode=416;res.setHeader('Content-Range','bytes */'+size);return res.end();}
        res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size);
        res.setHeader('Content-Length',end-start+1);return createReadStream(file,{start,end}).pipe(res);
      }
      res.setHeader('Content-Length',size);return createReadStream(file).pipe(res);
    });
  }};
}

export default defineConfig(({ mode, command }) => ({
  // Never pass through arbitrary VITE_* values. Tests always use isolated seeds.
  envPrefix: [],
  define: {
    __CROW_RUNTIME__: JSON.stringify(runtimeConfig(
      process.env.VITEST || (command==='serve' && mode!=='production' && process.env.CROW_LOCAL_DEMO==='1')
        ? {} : loadEnv(mode, process.cwd(), 'VITE_'),
      command === 'serve' && mode !== 'production'
    )),
  },
  plugins: [react(), tailwindcss(), briefingFixtures()],
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    css: false,
  },
}));
