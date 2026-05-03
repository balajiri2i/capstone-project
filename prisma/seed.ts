import { PrismaClient, Role } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const SEED_BCRYPT_COST = 4

async function main() {
  console.log('Seeding database...')

  const [adminPassword, editorPassword, viewerPassword] = await Promise.all([
    bcrypt.hash('admin-password', SEED_BCRYPT_COST),
    bcrypt.hash('editor-password', SEED_BCRYPT_COST),
    bcrypt.hash('viewer-password', SEED_BCRYPT_COST),
  ])

  const admin = await prisma.user.upsert({
    where: { email: 'admin@teamwiki.local' },
    update: {},
    create: {
      email: 'admin@teamwiki.local',
      passwordHash: adminPassword,
      role: Role.ADMIN,
    },
  })

  const editor = await prisma.user.upsert({
    where: { email: 'editor@teamwiki.local' },
    update: {},
    create: {
      email: 'editor@teamwiki.local',
      passwordHash: editorPassword,
      role: Role.EDITOR,
    },
  })

  const viewer = await prisma.user.upsert({
    where: { email: 'viewer@teamwiki.local' },
    update: {},
    create: {
      email: 'viewer@teamwiki.local',
      passwordHash: viewerPassword,
      role: Role.VIEWER,
    },
  })

  console.log(`  users: ${admin.email}, ${editor.email}, ${viewer.email}`)

  const tagNames = ['onboarding', 'infrastructure', 'security', 'postmortem', 'runbook'] as const
  const tags = await Promise.all(
    tagNames.map((name) =>
      prisma.tag.upsert({
        where: { name },
        update: {},
        create: { name },
      }),
    ),
  )
  const tagByName = Object.fromEntries(tags.map((t) => [t.name, t]))
  console.log(`  tags: ${tags.map((t) => t.name).join(', ')}`)

  const articleSeeds: Array<{
    slug: string
    title: string
    content: string
    authorId: string
    tagNames: string[]
    revisions: Array<{ content: string; diff: string; createdById: string }>
  }> = [
    {
      slug: 'kubernetes-onboarding',
      title: 'Kubernetes Onboarding Guide',
      content:
        '# Kubernetes Onboarding\n\nThis guide walks new engineers through provisioning a kubernetes cluster, deploying their first pod, and configuring kubectl access.',
      authorId: admin.id,
      tagNames: ['onboarding', 'infrastructure'],
      revisions: [
        {
          content: '# Kubernetes Onboarding\n\nDraft.',
          diff: '',
          createdById: admin.id,
        },
        {
          content:
            '# Kubernetes Onboarding\n\nThis guide walks new engineers through provisioning a kubernetes cluster, deploying their first pod, and configuring kubectl access.',
          diff: '@@ -1,3 +1,3 @@\n # Kubernetes Onboarding\n\n-Draft.\n+This guide walks new engineers through provisioning a kubernetes cluster, deploying their first pod, and configuring kubectl access.',
          createdById: editor.id,
        },
      ],
    },
    {
      slug: 'incident-postmortem-q3',
      title: 'Incident Postmortem Q3 2025',
      content:
        '# Postmortem: Auth Outage\n\nOn 2025-09-14 the authentication service was unavailable for 47 minutes. Root cause was a stale JWT signing key after a Vault rotation.',
      authorId: editor.id,
      tagNames: ['postmortem', 'security'],
      revisions: [
        {
          content: '# Postmortem: Auth Outage\n\n(in progress)',
          diff: '',
          createdById: editor.id,
        },
        {
          content:
            '# Postmortem: Auth Outage\n\nOn 2025-09-14 the authentication service was unavailable for 47 minutes. Root cause was a stale JWT signing key after a Vault rotation.',
          diff: '@@ -1,3 +1,3 @@\n # Postmortem: Auth Outage\n\n-(in progress)\n+On 2025-09-14 the authentication service was unavailable for 47 minutes. Root cause was a stale JWT signing key after a Vault rotation.',
          createdById: editor.id,
        },
      ],
    },
    {
      slug: 'database-backup-runbook',
      title: 'Database Backup Runbook',
      content:
        '# Database Backups\n\nNightly base backups land in s3://teamwiki-backups/. WAL archiving is continuous via pgbackrest.',
      authorId: admin.id,
      tagNames: ['runbook', 'infrastructure'],
      revisions: [
        {
          content:
            '# Database Backups\n\nNightly base backups land in s3://teamwiki-backups/. WAL archiving is continuous via pgbackrest.',
          diff: '',
          createdById: admin.id,
        },
      ],
    },
    {
      slug: 'security-review-checklist',
      title: 'Security Review Checklist',
      content:
        '# Security Review\n\nBefore shipping a new service: threat model, dependency audit, secret scanning, and a CORS configuration review.',
      authorId: admin.id,
      tagNames: ['security'],
      revisions: [
        {
          content:
            '# Security Review\n\nBefore shipping a new service: threat model, dependency audit, secret scanning, and a CORS configuration review.',
          diff: '',
          createdById: admin.id,
        },
      ],
    },
    {
      slug: 'new-hire-onboarding',
      title: 'New Hire Onboarding',
      content:
        '# New Hire Onboarding\n\nWeek 1: laptop setup, GitHub access, on-call shadowing. Week 2: pair on a starter ticket.',
      authorId: editor.id,
      tagNames: ['onboarding'],
      revisions: [
        {
          content:
            '# New Hire Onboarding\n\nWeek 1: laptop setup, GitHub access, on-call shadowing. Week 2: pair on a starter ticket.',
          diff: '',
          createdById: editor.id,
        },
      ],
    },
    {
      slug: 'oncall-runbook',
      title: 'On-call Runbook',
      content:
        '# On-call\n\nAlerts route through PagerDuty. Acknowledge within 5 minutes; escalate to secondary if not resolved in 30.',
      authorId: editor.id,
      tagNames: ['runbook'],
      revisions: [
        {
          content:
            '# On-call\n\nAlerts route through PagerDuty. Acknowledge within 5 minutes; escalate to secondary if not resolved in 30.',
          diff: '',
          createdById: editor.id,
        },
      ],
    },
    {
      slug: 'terraform-conventions',
      title: 'Terraform Conventions',
      content:
        '# Terraform\n\nOne module per AWS service. State lives in s3://teamwiki-tfstate. Always run plan in CI before apply.',
      authorId: admin.id,
      tagNames: ['infrastructure'],
      revisions: [
        {
          content:
            '# Terraform\n\nOne module per AWS service. State lives in s3://teamwiki-tfstate. Always run plan in CI before apply.',
          diff: '',
          createdById: admin.id,
        },
      ],
    },
    {
      slug: 'incident-response-protocol',
      title: 'Incident Response Protocol',
      content:
        '# Incident Response\n\nDeclare an incident in #incidents. Assign IC, scribe, and comms lead. Postmortem within 5 business days.',
      authorId: admin.id,
      tagNames: ['runbook', 'postmortem'],
      revisions: [
        {
          content:
            '# Incident Response\n\nDeclare an incident in #incidents. Assign IC, scribe, and comms lead. Postmortem within 5 business days.',
          diff: '',
          createdById: admin.id,
        },
      ],
    },
  ]

  for (const seed of articleSeeds) {
    const existing = await prisma.article.findFirst({
      where: { title: seed.title },
      include: { revisions: true },
    })

    const article = existing
      ? await prisma.article.update({
          where: { id: existing.id },
          data: {
            content: seed.content,
            tags: { set: seed.tagNames.map((n) => ({ id: tagByName[n]!.id })) },
          },
        })
      : await prisma.article.create({
          data: {
            title: seed.title,
            content: seed.content,
            authorId: seed.authorId,
            tags: { connect: seed.tagNames.map((n) => ({ id: tagByName[n]!.id })) },
          },
        })

    if (!existing || existing.revisions.length === 0) {
      for (const rev of seed.revisions) {
        await prisma.revision.create({
          data: {
            articleId: article.id,
            content: rev.content,
            diff: rev.diff,
            createdById: rev.createdById,
          },
        })
      }
    }
  }

  console.log(`  articles: ${articleSeeds.length} (with revisions)`)
  console.log('Seeding complete.')
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
