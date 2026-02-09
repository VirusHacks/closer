import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('Verifying GitHub URLs...\n')

  const projects = await prisma.project.findMany({
    include: {
      setup: true
    },
    take: 5 // Just show first 5 for verification
  })

  projects.forEach((project) => {
    console.log(`Project: ${project.name}`)
    console.log(`  GitHub URL: ${project.setup?.githubRepoUrl || 'NOT SET'}`)
    console.log(`  Repo: ${project.setup?.githubRepoOwner}/${project.setup?.githubRepoName || 'N/A'}`)
    console.log()
  })
}

main()
  .catch((e) => {
    console.error('Error:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
