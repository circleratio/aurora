import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

/** Emits sw.js with the list of every file the app needs offline. */
function serviceWorker(): Plugin {
  return {
    name: 'aurora-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const publicDir = path('./src/mobile/public');
      const publicFiles = readdirSync(publicDir);
      const hash = createHash('sha256');
      for (const name of Object.keys(bundle).sort()) {
        const item = bundle[name];
        hash.update(name).update(item.type === 'chunk' ? item.code : item.source);
      }
      const template = readFileSync(path('./src/mobile/sw.js'), 'utf8');
      hash.update(template);
      for (const name of publicFiles) hash.update(name).update(readFileSync(`${publicDir}/${name}`));
      const files = ['./', ...Object.keys(bundle), ...publicFiles];
      const source = template
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace("['__FILES__']", JSON.stringify([...new Set(files)]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// "--mode mobile" selects the smartphone app; every other mode selects the web app.
export default defineConfig(({ mode }) => {
  const target = mode === 'mobile' ? 'mobile' : 'web';
  return {
    root: path(`./src/${target}`),
    // Relative base so the build can be hosted under any path.
    base: './',
    build: { outDir: path(`./dist/${target}`), emptyOutDir: true },
    server: { fs: { allow: [path('.')] } },
    plugins: target === 'mobile' ? [serviceWorker()] : [],
  };
});
