const esbuild = require('esbuild')
const fs = require('fs')

async function main() {
  await Promise.all([
    // Client
    esbuild.build({
      entryPoints: ['src/client/script.tsx'],
      jsx: 'automatic',
      loader: {
        '.tsx': 'tsx',
        '.ts': 'ts',
      },
      platform: 'browser',
      format: 'esm',
      bundle: true,
      outfile: 'public/script.js',
    }),
    // Server
    esbuild.build({
      entryPoints: ['src/server/server.tsx'],
      jsx: 'automatic',
      loader: {
        '.tsx': 'tsx',
        '.ts': 'ts',
      },
      platform: 'node',
      format: 'cjs',
      bundle: true,
      outfile: 'dist/server.js',
    }),
  ])

  // Wrap the client bundle in a CJS module so Vercel's file tracer includes it
  // in the function bundle via require() (static files are not served from
  // generated, gitignored files in public/).
  const code = fs.readFileSync('public/script.js', 'utf8')
  fs.writeFileSync('dist/script-content.js', 'module.exports = ' + JSON.stringify(code))
}

main().catch(() => process.exit(1))
