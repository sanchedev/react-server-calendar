const express = require('express')

const app = express()

const router = require('./dist/server.js').default
const scriptContent = require('./dist/script-content.js')

// Served from the function bundle: generated files in public/ are gitignored,
// so they never reach Vercel's Static Files.
app.get('/script.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
  res.send(scriptContent)
})

app.use(express.static('public/'))
app.use(router)

if (process.env.VERCEL_ENV == null || process.env.VERCEL_ENV === 'development') {
  app.listen(3000, () => {
    console.log('http://localhost:3000')
  })
}

module.exports = app // To use with vercel
