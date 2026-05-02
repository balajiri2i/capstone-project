const path = require('node:path')
const { execSync } = require('node:child_process')

module.exports = async function globalSetup() {
  require('dotenv').config({ path: path.resolve(process.cwd(), '.env.test') })
  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.includes('teamwiki_test')) {
    throw new Error('Refusing to run tests: DATABASE_URL must point to teamwiki_test')
  }
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
  })
}
