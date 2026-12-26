import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const githubUrl = 'https://github.com/VirusHacks/test-kaizen.git'
  const githubRepoOwner = 'VirusHacks'
  const githubRepoName = 'test-kaizen'

  console.log('Updating all projects with GitHub URL...')

  // First, get all projects
  const projects = await prisma.project.findMany({
    select: { id: true, name: true }
  })

  console.log(`Found ${projects.length} projects`)

  for (const project of projects) {
    // Check if ProjectSetup exists
    const existingSetup = await prisma.projectSetup.findUnique({
      where: { projectId: project.id }
    })

    if (existingSetup) {
      // Update existing setup
      await prisma.projectSetup.update({
        where: { projectId: project.id },
        data: {
          githubRepoUrl: githubUrl,
          githubRepoName: githubRepoName,
          githubRepoOwner: githubRepoOwner,
        }
      })
      console.log(`✓ Updated project "${project.name}" (${project.id})`)
    } else {
      // Create new setup
      await prisma.projectSetup.create({
        data: {
          projectId: project.id,
          githubRepoUrl: githubUrl,
          githubRepoName: githubRepoName,
          githubRepoOwner: githubRepoOwner,
        }
      })
      console.log(`✓ Created setup for project "${project.name}" (${project.id})`)
    }
  }

  console.log('\n✅ All projects updated successfully!')
}

main()
  .catch((e) => {
    console.error('Error:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
