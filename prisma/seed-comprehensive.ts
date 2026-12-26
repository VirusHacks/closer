/**
 * COMPREHENSIVE SEED FILE - Populates ALL Database Tables
 * 
 * Creates 2-3 realistic projects with complete data for:
 * - Team management
 * - Issues & Sprints
 * - Resource Planning
 * - Delivery Engine
 * - Agent Collaboration
 * - Finance & Budgets
 * - Workflow Configuration
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Helper to generate dates
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
const daysFromNow = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
const weeksAgo = (weeks: number) => daysAgo(weeks * 7);
const weeksFromNow = (weeks: number) => daysFromNow(weeks * 7);

async function main() {
  console.log('🌱 Starting comprehensive database seed...\n');

  // Clean existing data (optional - comment out if you want to preserve existing data)
  console.log('🧹 Cleaning existing seed data...');
  try {
    console.log('   Cleaning budget data...');
    await prisma.budgetAlert.deleteMany({});
    await prisma.costHistory.deleteMany({});
    await prisma.expense.deleteMany({});
    await prisma.budget.deleteMany({});
    
    console.log('   Cleaning agent data...');
    await prisma.agentDecision.deleteMany({});
    await prisma.agentMessage.deleteMany({});
    await prisma.agentProfile.deleteMany({});
    
    console.log('   Cleaning delivery data...');
    await prisma.dependencyChain.deleteMany({});
    await prisma.deliveryScenario.deleteMany({});
    await prisma.deliveryCommitment.deleteMany({});
    await prisma.deliveryPrediction.deleteMany({});
    await prisma.velocitySnapshot.deleteMany({});
    
    console.log('   Cleaning resource data...');
    await prisma.recommendationOutcome.deleteMany({});
    await prisma.recommendation.deleteMany({});
    await prisma.planningCycleSnapshot.deleteMany({});
    await prisma.resourceAuditLog.deleteMany({});
    await prisma.resourceConfig.deleteMany({});
    await prisma.resourceAllocation.deleteMany({});
    
    console.log('   Cleaning workflow data...');
    await prisma.workflowTransition.deleteMany({});
    await prisma.workflowStatus.deleteMany({});
    await prisma.projectWorkflow.deleteMany({});
    
    console.log('   Cleaning core project data...');
    await prisma.issue.deleteMany({});
    await prisma.sprint.deleteMany({});
    await prisma.projectMember.deleteMany({});
    await prisma.projectSetup.deleteMany({});
    await prisma.project.deleteMany({ where: { key: { in: ['ECP', 'MBA', 'CRM'] } } });
    
    console.log('✅ Cleanup complete\n');
  } catch (error) {
    console.log('⚠️  Cleanup had some issues, continuing anyway...\n');
  }

  // Get or create main user (virustechhacks)
  const mainUser = await getOrCreateMainUser();

  // Create team members
  const teamMembers = await createTeamMembers();
  const allUsers = [mainUser, ...teamMembers];

  // Create projects (only create ONE for speed)
  const projects = await createProjects(mainUser.clerkId);
  
  // Only populate the FIRST project with complete data
  const project = projects[0];
  console.log(`\n📦 Populating ${project.name} (${project.key})...\n`);

  // 1. Team & Members
  const members = await createProjectMembers(project.id, mainUser.clerkId, teamMembers);

  // 2. Sprints
  const sprints = await createSprints(project.id, project.key);

  // 3. Issues
  const issues = await createIssues(project.id, project.key, sprints, allUsers);

  // 4. Workflow
  await createWorkflow(project.id);

  // 5. Resource Planning
  await createResourcePlanning(project.id, allUsers);

  // 6. Delivery Engine
  await createDeliveryEngine(project.id, sprints, issues);

  // 7. Agent Collaboration
  await createAgentCollaboration(project.id, allUsers);

  // 8. Finance & Budget
  await createFinanceData(project.id, mainUser.clerkId);

  console.log('\n\n✅ Comprehensive seed completed successfully! 🎉\n');
  console.log('📊 Summary:');
  console.log(`   - Projects: ${projects.length}`);
  console.log(`   - Users: ${allUsers.length}`);
  console.log(`   - All tables populated with realistic data`);
  console.log('\n🚀 You can now explore all pages in the project manager!\n');
}

// ============================================
// USER MANAGEMENT
// ============================================

async function getOrCreateMainUser() {
  console.log('👤 Setting up main user (virustechhacks)...');
  
  // Use the actual existing user from database
  const mainUser = await prisma.user.upsert({
    where: { clerkId: 'user_37WoBjtLBxW0BCi7H3cBtJja6RV' },
    update: {
      // Update to Pro tier for better features
      tier: 'Pro',
      credits: '1000',
    },
    create: {
      clerkId: 'user_37WoBjtLBxW0BCi7H3cBtJja6RV',
      email: 'virustechhacks@gmail.com',
      name: 'Vi-rusHacks',
      profileImage: 'https://img.clerk.com/eyJ0eXBlIjoicHJveHkiLCJzcmMiOiJodHRwczovL2ltYWdlcy5jbGVyay5kZXYvb2F1dGhfZ29vZ2xlL2ltZ18zN1dvQmtnbmdjaHdHQ2JkSzlNTkplelZFRDAifQ',
      tier: 'Pro',
      credits: '1000',
    },
  });

  console.log(`   ✅ Main user: ${mainUser.name}\n`);
  return mainUser;
}

async function createTeamMembers() {
  console.log('👥 Creating team members...');

  const members = [
    {
      clerkId: 'user_seed_dev1',
      email: 'sarah.chen@company.com',
      name: 'Sarah Chen',
      profileImage: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah',
    },
    {
      clerkId: 'user_seed_dev2',
      email: 'marcus.johnson@company.com',
      name: 'Marcus Johnson',
      profileImage: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Marcus',
    },
    {
      clerkId: 'user_seed_dev3',
      email: 'priya.kumar@company.com',
      name: 'Priya Kumar',
      profileImage: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Priya',
    },
    {
      clerkId: 'user_seed_qa1',
      email: 'alex.rodriguez@company.com',
      name: 'Alex Rodriguez',
      profileImage: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alex',
    },
    {
      clerkId: 'user_seed_designer',
      email: 'emma.wilson@company.com',
      name: 'Emma Wilson',
      profileImage: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Emma',
    },
    {
      clerkId: 'user_seed_pm',
      email: 'david.park@company.com',
      name: 'David Park',
      profileImage: 'https://api.dicebear.com/7.x/avataaars/svg?seed=David',
    },
    {
      clerkId: 'user_seed_dev4',
      email: 'lisa.anderson@company.com',
      name: 'Lisa Anderson',
      profileImage: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Lisa',
    },
  ];

  const createdMembers = [];
  for (const member of members) {
    const user = await prisma.user.upsert({
      where: { clerkId: member.clerkId },
      update: {},
      create: member,
    });
    createdMembers.push(user);
    console.log(`   ✅ ${user.name}`);
  }

  return createdMembers;
}

// ============================================
// PROJECT CREATION
// ============================================

async function createProjects(ownerId: string) {
  console.log('\n📁 Creating projects...');

  const projectData = [
    {
      name: 'E-Commerce Platform Redesign',
      key: 'ECP',
      description: 'Complete overhaul of customer-facing e-commerce platform with modern UI/UX, improved performance, AI-powered recommendations, and real-time inventory management. Target: 40% increase in conversion rate.',
      ownerId,
      totalBudget: 250000,
      laborBudget: 162500,
      expenseBudget: 62500,
      fiscalPeriod: 'Q1 2026',
      budgetStartDate: weeksAgo(6),
      budgetEndDate: weeksFromNow(10),
    },
    {
      name: 'Mobile Banking App',
      key: 'MBA',
      description: 'Secure mobile banking application with biometric authentication, instant transfers, bill payments, investment tracking, and personal finance management. Must comply with SOC 2 and PCI DSS standards.',
      ownerId,
      totalBudget: 180000,
      laborBudget: 117000,
      expenseBudget: 45000,
      fiscalPeriod: 'Q1 2026',
      budgetStartDate: weeksAgo(4),
      budgetEndDate: weeksFromNow(8),
    },
  ];

  const projects = [];
  for (const data of projectData) {
    const project = await prisma.project.create({ data });
    
    // Create ProjectSetup
    await prisma.projectSetup.create({
      data: {
        projectId: project.id,
        startDate: data.budgetStartDate,
        endDate: data.budgetEndDate,
        teamSize: 7,
        techStack: 'React, Next.js, TypeScript, PostgreSQL, Prisma, TailwindCSS, AWS',
        vision: project.description,
        githubRepoUrl: `https://github.com/virustechhacks/${project.key.toLowerCase()}`,
        githubRepoName: project.key.toLowerCase(),
        githubRepoOwner: 'virustechhacks',
      },
    });

    projects.push(project);
    console.log(`   ✅ ${project.name} (${project.key}) - $${project.totalBudget?.toLocaleString() || '0'}`);
  }

  return projects;
}

// ============================================
// TEAM MEMBERS
// ============================================

async function createProjectMembers(projectId: string, ownerId: string, teamMembers: any[]) {
  console.log('   👥 Adding team members...');

  const roles: Array<{userId: string, role: any, dept: any}> = [
    { userId: ownerId, role: 'OWNER', dept: 'PROJECT_MANAGER' },
    { userId: teamMembers[0].clerkId, role: 'ADMIN', dept: 'DEVELOPER' },
    { userId: teamMembers[1].clerkId, role: 'MEMBER', dept: 'DEVELOPER' },
    { userId: teamMembers[2].clerkId, role: 'MEMBER', dept: 'DEVELOPER' },
    { userId: teamMembers[3].clerkId, role: 'MEMBER', dept: 'QA_TESTER' },
    { userId: teamMembers[4].clerkId, role: 'MEMBER', dept: null },
    { userId: teamMembers[5].clerkId, role: 'ADMIN', dept: 'PROJECT_MANAGER' },
  ];

  for (const { userId, role, dept } of roles) {
    await prisma.projectMember.create({
      data: {
        projectId,
        userId,
        role,
        departmentRole: dept,
        joinedAt: weeksAgo(Math.floor(Math.random() * 6)),
      },
    });
  }

  console.log(`      ✅ ${roles.length} members added`);
  return roles;
}

// ============================================
// SPRINTS
// ============================================

async function createSprints(projectId: string, projectKey: string) {
  console.log('   🏃 Creating sprints...');

  const sprints = [
    {
      name: 'Sprint 1 - Foundation',
      goal: 'Project setup, authentication, and database architecture',
      status: 'COMPLETED' as const,
      startDate: weeksAgo(6),
      endDate: weeksAgo(4),
      projectId,
    },
    {
      name: 'Sprint 2 - Core Features',
      goal: 'Implement primary user workflows and business logic',
      status: 'COMPLETED' as const,
      startDate: weeksAgo(4),
      endDate: weeksAgo(2),
      projectId,
    },
    {
      name: 'Sprint 3 - Integration & Polish',
      goal: 'Third-party integrations, testing, and UI refinement',
      status: 'ACTIVE' as const,
      startDate: weeksAgo(2),
      endDate: weeksFromNow(1),
      projectId,
    },
    {
      name: 'Sprint 4 - Launch Preparation',
      goal: 'Performance optimization, security audit, and deployment',
      status: 'PLANNED' as const,
      startDate: weeksFromNow(1),
      endDate: weeksFromNow(3),
      projectId,
    },
  ];

  const created = [];
  for (const sprint of sprints) {
    const s = await prisma.sprint.create({ data: sprint });
    created.push(s);
    console.log(`      ✅ ${s.name} (${s.status})`);
  }

  return created;
}

// ============================================
// ISSUES
// ============================================

async function createIssues(projectId: string, projectKey: string, sprints: any[], users: any[]) {
  console.log('   📝 Creating issues...');

  const [sprint1, sprint2, sprint3, sprint4] = sprints;
  let counter = 0;

  const getAssignee = () => users[Math.floor(Math.random() * Math.min(6, users.length))].clerkId;
  const getReporter = () => users[0].clerkId; // Main user reports most issues

  // Helper to create issue
  const createIssue = async (data: any) => {
    counter++;
    return await prisma.issue.create({
      data: {
        ...data,
        projectId,
        number: counter,
        reporterId: getReporter(),
      },
    });
  };

  const issues = [];

  // SPRINT 1 (COMPLETED) - All DONE
  const s1Issues = [
    await createIssue({ title: 'Setup project repository and CI/CD pipeline', type: 'TASK', status: 'DONE', priority: 'HIGH', sprintId: sprint1.id, assigneeId: getAssignee(), dueDate: weeksAgo(5) }),
    await createIssue({ title: 'Implement authentication with OAuth 2.0', type: 'STORY', status: 'DONE', priority: 'CRITICAL', sprintId: sprint1.id, assigneeId: getAssignee(), dueDate: weeksAgo(5) }),
    await createIssue({ title: 'Design database schema and relationships', type: 'TASK', status: 'DONE', priority: 'HIGH', sprintId: sprint1.id, assigneeId: getAssignee(), dueDate: weeksAgo(4.5) }),
    await createIssue({ title: 'Setup Prisma ORM and migrations', type: 'TASK', status: 'DONE', priority: 'MEDIUM', sprintId: sprint1.id, assigneeId: getAssignee(), dueDate: weeksAgo(4) }),
    await createIssue({ title: 'Create base UI components library', type: 'STORY', status: 'DONE', priority: 'MEDIUM', sprintId: sprint1.id, assigneeId: getAssignee(), dueDate: weeksAgo(4) }),
    await createIssue({ title: 'Bug: Login redirect loop on Safari', type: 'BUG', status: 'DONE', priority: 'HIGH', sprintId: sprint1.id, assigneeId: getAssignee(), dueDate: weeksAgo(4) }),
  ];
  issues.push(...s1Issues);

  // SPRINT 2 (COMPLETED) - Mostly DONE, some IN_REVIEW
  const s2Issues = [
    await createIssue({ title: 'Build product catalog with search and filters', type: 'STORY', status: 'DONE', priority: 'HIGH', sprintId: sprint2.id, assigneeId: getAssignee(), dueDate: weeksAgo(3) }),
    await createIssue({ title: 'Implement shopping cart functionality', type: 'STORY', status: 'DONE', priority: 'CRITICAL', sprintId: sprint2.id, assigneeId: getAssignee(), dueDate: weeksAgo(3) }),
    await createIssue({ title: 'Create user profile and preferences page', type: 'STORY', status: 'DONE', priority: 'MEDIUM', sprintId: sprint2.id, assigneeId: getAssignee(), dueDate: weeksAgo(2.5) }),
    await createIssue({ title: 'Integrate payment gateway (Stripe)', type: 'TASK', status: 'IN_REVIEW', priority: 'CRITICAL', sprintId: sprint2.id, assigneeId: getAssignee(), dueDate: weeksAgo(2) }),
    await createIssue({ title: 'Build order management dashboard', type: 'STORY', status: 'DONE', priority: 'HIGH', sprintId: sprint2.id, assigneeId: getAssignee(), dueDate: weeksAgo(2) }),
    await createIssue({ title: 'Implement email notifications', type: 'TASK', status: 'DONE', priority: 'MEDIUM', sprintId: sprint2.id, assigneeId: getAssignee(), dueDate: weeksAgo(2) }),
    await createIssue({ title: 'Bug: Cart total calculation incorrect with discounts', type: 'BUG', status: 'DONE', priority: 'CRITICAL', sprintId: sprint2.id, assigneeId: getAssignee(), dueDate: weeksAgo(2.5) }),
  ];
  issues.push(...s2Issues);

  // SPRINT 3 (ACTIVE) - Mix of statuses
  const s3Issues = [
    await createIssue({ title: 'Integrate AI recommendation engine', type: 'STORY', status: 'IN_PROGRESS', priority: 'HIGH', sprintId: sprint3.id, assigneeId: getAssignee(), dueDate: daysFromNow(3) }),
    await createIssue({ title: 'Build analytics dashboard for admins', type: 'STORY', status: 'IN_PROGRESS', priority: 'MEDIUM', sprintId: sprint3.id, assigneeId: getAssignee(), dueDate: daysFromNow(4) }),
    await createIssue({ title: 'Implement real-time inventory sync', type: 'TASK', status: 'IN_PROGRESS', priority: 'HIGH', sprintId: sprint3.id, assigneeId: getAssignee(), dueDate: daysFromNow(5) }),
    await createIssue({ title: 'Add automated testing suite (E2E)', type: 'TASK', status: 'IN_REVIEW', priority: 'HIGH', sprintId: sprint3.id, assigneeId: getAssignee(), dueDate: daysFromNow(2) }),
    await createIssue({ title: 'Optimize database queries for performance', type: 'TASK', status: 'IN_REVIEW', priority: 'MEDIUM', sprintId: sprint3.id, assigneeId: getAssignee(), dueDate: daysFromNow(3) }),
    await createIssue({ title: 'Create mobile-responsive design', type: 'STORY', status: 'IN_PROGRESS', priority: 'HIGH', sprintId: sprint3.id, assigneeId: getAssignee(), dueDate: daysFromNow(6) }),
    await createIssue({ title: 'Bug: Product images not loading on mobile', type: 'BUG', status: 'TODO', priority: 'HIGH', sprintId: sprint3.id, assigneeId: getAssignee(), dueDate: daysFromNow(1) }),
    await createIssue({ title: 'Setup CDN for static assets', type: 'TASK', status: 'TODO', priority: 'MEDIUM', sprintId: sprint3.id, assigneeId: getAssignee(), dueDate: daysFromNow(7) }),
  ];
  issues.push(...s3Issues);

  // BACKLOG - Not assigned to sprint
  const backlogIssues = [
    await createIssue({ title: 'Implement wishlist functionality', type: 'STORY', status: 'TODO', priority: 'MEDIUM', assigneeId: null, dueDate: weeksFromNow(2) }),
    await createIssue({ title: 'Add social sharing for products', type: 'TASK', status: 'TODO', priority: 'LOW', assigneeId: null, dueDate: weeksFromNow(3) }),
    await createIssue({ title: 'Build customer reviews and ratings', type: 'STORY', status: 'TODO', priority: 'MEDIUM', assigneeId: null, dueDate: weeksFromNow(2) }),
    await createIssue({ title: 'Implement advanced search with AI', type: 'STORY', status: 'TODO', priority: 'LOW', assigneeId: null, dueDate: weeksFromNow(4) }),
    await createIssue({ title: 'Add multi-currency support', type: 'TASK', status: 'TODO', priority: 'LOW', assigneeId: null, dueDate: weeksFromNow(5) }),
    await createIssue({ title: 'Create promotional banners system', type: 'TASK', status: 'TODO', priority: 'MEDIUM', assigneeId: getAssignee(), dueDate: weeksFromNow(2) }),
    await createIssue({ title: 'Implement referral program', type: 'STORY', status: 'TODO', priority: 'LOW', assigneeId: null, dueDate: weeksFromNow(6) }),
    await createIssue({ title: 'Add gift card functionality', type: 'STORY', status: 'TODO', priority: 'MEDIUM', assigneeId: null, dueDate: weeksFromNow(3) }),
  ];
  issues.push(...backlogIssues);

  // Create EPICs with subtasks
  const epic1 = await createIssue({
    title: 'Complete Payment Processing System',
    type: 'EPIC',
    status: 'IN_PROGRESS',
    priority: 'CRITICAL',
    sprintId: sprint3.id,
    assigneeId: getAssignee(),
    dueDate: weeksFromNow(1),
  });
  issues.push(epic1);

  const epic1Subtasks = [
    await createIssue({ title: 'Integrate Stripe payment gateway', type: 'SUBTASK', status: 'DONE', priority: 'CRITICAL', parentId: epic1.id, sprintId: sprint3.id, assigneeId: getAssignee() }),
    await createIssue({ title: 'Add PayPal payment option', type: 'SUBTASK', status: 'IN_PROGRESS', priority: 'HIGH', parentId: epic1.id, sprintId: sprint3.id, assigneeId: getAssignee() }),
    await createIssue({ title: 'Implement refund processing', type: 'SUBTASK', status: 'TODO', priority: 'HIGH', parentId: epic1.id, sprintId: sprint3.id, assigneeId: getAssignee() }),
  ];
  issues.push(...epic1Subtasks);

  console.log(`      ✅ ${issues.length} issues created (${counter} total)`);
  return issues;
}

// ============================================
// WORKFLOW
// ============================================

async function createWorkflow(projectId: string) {
  console.log('   ⚙️  Creating workflow...');

  const workflow = await prisma.projectWorkflow.create({
    data: {
      name: 'Standard Workflow',
      description: 'Default workflow for project issues',
      isDefault: true,
      projectId,
    },
  });

  // Create statuses
  const statuses = await Promise.all([
    prisma.workflowStatus.create({
      data: {
        workflowId: workflow.id,
        status: 'TODO',
        displayName: 'To Do',
        order: 0,
        color: '#6B7280',
        positionX: 100,
        positionY: 200,
      },
    }),
    prisma.workflowStatus.create({
      data: {
        workflowId: workflow.id,
        status: 'IN_PROGRESS',
        displayName: 'In Progress',
        order: 1,
        color: '#3B82F6',
        positionX: 350,
        positionY: 200,
      },
    }),
    prisma.workflowStatus.create({
      data: {
        workflowId: workflow.id,
        status: 'IN_REVIEW',
        displayName: 'In Review',
        order: 2,
        color: '#F59E0B',
        positionX: 600,
        positionY: 200,
      },
    }),
    prisma.workflowStatus.create({
      data: {
        workflowId: workflow.id,
        status: 'DONE',
        displayName: 'Done',
        order: 3,
        color: '#10B981',
        positionX: 850,
        positionY: 200,
      },
    }),
  ]);

  // Create transitions
  await Promise.all([
    // Forward transitions
    prisma.workflowTransition.create({
      data: {
        workflowId: workflow.id,
        fromStatusId: statuses[0].id,
        toStatusId: statuses[1].id,
        name: 'Start Work',
        requiresAssignee: true,
      },
    }),
    prisma.workflowTransition.create({
      data: {
        workflowId: workflow.id,
        fromStatusId: statuses[1].id,
        toStatusId: statuses[2].id,
        name: 'Submit for Review',
      },
    }),
    prisma.workflowTransition.create({
      data: {
        workflowId: workflow.id,
        fromStatusId: statuses[2].id,
        toStatusId: statuses[3].id,
        name: 'Approve',
      },
    }),
    // Backward transitions
    prisma.workflowTransition.create({
      data: {
        workflowId: workflow.id,
        fromStatusId: statuses[1].id,
        toStatusId: statuses[0].id,
        name: 'Pause Work',
      },
    }),
    prisma.workflowTransition.create({
      data: {
        workflowId: workflow.id,
        fromStatusId: statuses[2].id,
        toStatusId: statuses[1].id,
        name: 'Request Changes',
      },
    }),
    prisma.workflowTransition.create({
      data: {
        workflowId: workflow.id,
        fromStatusId: statuses[3].id,
        toStatusId: statuses[2].id,
        name: 'Reopen',
      },
    }),
  ]);

  console.log(`      ✅ Workflow with 4 statuses and 6 transitions`);
}

// ============================================
// RESOURCE PLANNING
// ============================================

async function createResourcePlanning(projectId: string, users: any[]) {
  console.log('   📊 Creating resource planning data...');

  // Resource Config
  await prisma.resourceConfig.create({
    data: {
      projectId,
      deliverySlippageWeight: 0.4,
      costOverrunWeight: 0.2,
      overworkWeight: 0.25,
      onTimeBonusWeight: 0.15,
      planningCycleType: 'WEEKLY',
      maxChangesPerCycle: 5,
      learningEnabled: true,
      burnoutThreshold: 70,
      overworkHoursWeekly: 50,
      idleThresholdPercent: 30,
    },
  });

  // Resource Allocations (varied utilization)
  const allocations = [
    { userId: users[0].clerkId, allocated: 45, rate: 120, burnout: 75, weeks: 2, skills: ['fullstack', 'leadership'] },
    { userId: users[1].clerkId, allocated: 52, rate: 95, burnout: 82, weeks: 3, skills: ['backend', 'database'] },
    { userId: users[2].clerkId, allocated: 38, rate: 90, burnout: 25, weeks: 0, skills: ['frontend', 'react'] },
    { userId: users[3].clerkId, allocated: 41, rate: 85, burnout: 35, weeks: 0, skills: ['frontend', 'ui/ux'] },
    { userId: users[4].clerkId, allocated: 28, rate: 75, burnout: 15, weeks: 0, skills: ['qa', 'testing'] },
    { userId: users[5].clerkId, allocated: 35, rate: 100, burnout: 30, weeks: 0, skills: ['design', 'figma'] },
  ];

  // Create all resource allocations in batch
  await prisma.resourceAllocation.createMany({
    data: allocations.map(alloc => ({
      projectId,
      userId: alloc.userId,
      totalCapacityHours: 40,
      allocatedHours: alloc.allocated,
      availableHours: 40 - alloc.allocated,
      hourlyRate: alloc.rate,
      costThisSprint: alloc.allocated * alloc.rate * 2,
      velocityScore: 0.85 + Math.random() * 0.3,
      skillTags: alloc.skills,
      burnoutRiskScore: alloc.burnout,
      consecutiveOvertimeWeeks: alloc.weeks,
      averageWeeklyHours: alloc.allocated,
    })),
  });

  // Planning Snapshots (reduced to 4 for speed)
  const snapshots = [];
  for (let i = 3; i >= 0; i--) {
    const snapshot = await prisma.planningCycleSnapshot.create({
      data: {
        projectId,
        taskBacklog: {
          totalTasks: 45 - i * 5,
          byStatus: { TODO: 20, IN_PROGRESS: 15, IN_REVIEW: 7, DONE: 3 + i * 5 },
        },
        currentAssignments: {
          [users[0].clerkId]: ['task-1', 'task-2'],
          [users[1].clerkId]: ['task-3', 'task-4', 'task-5'],
        },
        capacityMap: {
          [users[0].clerkId]: { available: 35, used: 45, max: 40 },
          [users[1].clerkId]: { available: 28, used: 52, max: 40 },
        },
        sprintDeadlines: { 'sprint-3': weeksFromNow(1).toISOString() },
        costRates: {
          [users[0].clerkId]: 120,
          [users[1].clerkId]: 95,
        },
        overworkIndicators: {
          [users[0].clerkId]: { score: 75, hoursThisWeek: 45 },
          [users[1].clerkId]: { score: 82, hoursThisWeek: 52 },
        },
        deliveryConfidence: 65 + i * 8,
        cycleType: 'WEEKLY',
        createdAt: weeksAgo(i),
      },
    });
    snapshots.push(snapshot);

    // Only add recommendations for most recent snapshot
    if (i === 0) {
      await prisma.recommendation.create({
        data: {
          snapshotId: snapshot.id,
          type: 'REASSIGN_TASK',
          status: 'PENDING',
          title: 'Reassign payment integration to less loaded developer',
          description: 'Marcus Johnson is over-allocated (52h/week). Suggest reassigning payment integration task to Priya Kumar who has capacity.',
          reason: 'Prevent burnout and balance workload',
          actionPayload: { taskId: 'task-payment', fromUserId: users[1].clerkId, toUserId: users[2].clerkId },
          deliveryProbabilityChange: 12.5,
          costImpactPercent: 2.3,
          burnoutRiskChange: -18,
          impactScore: 8.7,
        },
      });
    }
  }

  // Audit logs
  await prisma.resourceAuditLog.create({
    data: {
      projectId,
      action: 'RECOMMENDATION_GENERATED',
      actorId: 'system',
      entityType: 'RECOMMENDATION',
      entityId: 'rec-001',
      details: { type: 'REASSIGN_TASK', reason: 'Overallocation detected' },
    },
  });

  console.log(`      ✅ ${allocations.length} resource allocations, ${snapshots.length} snapshots, 1 recommendation`);
}

// ============================================
// DELIVERY ENGINE
// ============================================

async function createDeliveryEngine(projectId: string, sprints: any[], issues: any[]) {
  console.log('   🚀 Creating delivery engine data...');

  // Velocity Snapshots (10 weeks)
  const velocityData = [
    { week: 10, points: 15, tasks: 7, burnout: 0.18 },
    { week: 9, points: 18, tasks: 9, burnout: 0.22 },
    { week: 8, points: 22, tasks: 11, burnout: 0.25 },
    { week: 7, points: 24, tasks: 12, burnout: 0.28 },
    { week: 6, points: 21, tasks: 10, burnout: 0.32 },
    { week: 5, points: 23, tasks: 11, burnout: 0.29 },
    { week: 4, points: 26, tasks: 13, burnout: 0.35 },
    { week: 3, points: 20, tasks: 10, burnout: 0.31 },
    { week: 2, points: 22, tasks: 11, burnout: 0.27 },
    { week: 1, points: 24, tasks: 12, burnout: 0.24 },
  ];

  for (const v of velocityData) {
    await prisma.velocitySnapshot.create({
      data: {
        projectId,
        sprintId: v.week <= 2 ? sprints[2].id : v.week <= 4 ? sprints[1].id : sprints[0].id,
        weekStart: weeksAgo(v.week),
        weekEnd: weeksAgo(v.week - 1),
        storyPoints: v.points,
        tasksCompleted: v.tasks,
        teamSize: 6,
        avgUtilization: 0.75 + Math.random() * 0.15,
        avgBurnout: v.burnout,
        bugsCreated: Math.floor(Math.random() * 3),
        reworkHours: Math.random() * 8,
      },
    });
  }

  // Delivery Predictions
  const predictions = [
    {
      targetId: issues[0]?.id || 'issue-1',
      targetType: 'ISSUE',
      targetTitle: 'AI Recommendation Engine Integration',
      p50Date: weeksFromNow(2),
      p70Date: weeksFromNow(3),
      p85Date: weeksFromNow(4),
      p90Date: weeksFromNow(5),
      confidence: 'HIGH' as const,
      historicalVelocity: 22.5,
      currentTeamCapacity: 240,
      remainingComplexity: 13,
      dependencyCount: 2,
      criticalPathLength: 8,
      teamBurnoutRisk: 0.28,
      bestCase: weeksFromNow(1.5),
      worstCase: weeksFromNow(6),
      mostLikely: weeksFromNow(2.5),
      validUntil: weeksFromNow(4),
    },
    {
      targetId: sprints[3].id,
      targetType: 'SPRINT',
      targetTitle: 'Sprint 4 - Launch Preparation',
      p50Date: weeksFromNow(3),
      p70Date: weeksFromNow(3.5),
      p85Date: weeksFromNow(4),
      p90Date: weeksFromNow(5),
      confidence: 'MEDIUM' as const,
      historicalVelocity: 22.5,
      currentTeamCapacity: 240,
      remainingComplexity: 34,
      dependencyCount: 5,
      criticalPathLength: 15,
      teamBurnoutRisk: 0.32,
      bestCase: weeksFromNow(2),
      worstCase: weeksFromNow(7),
      mostLikely: weeksFromNow(3),
      validUntil: weeksFromNow(6),
    },
  ];

  for (const pred of predictions) {
    await prisma.deliveryPrediction.create({
      data: {
        ...pred,
        projectId,
        assumptions: {
          teamSize: 6,
          avgVelocity: 22.5,
          workingDays: 5,
          uncertaintyFactor: 1.2,
        },
      },
    });
  }

  // Delivery Commitments
  const commitments = [
    {
      commitmentType: 'FEATURE',
      targetId: 'feature-payment',
      targetTitle: 'Payment Processing System',
      committedDate: weeksFromNow(1),
      committedTo: 'Acme Corp (Client)',
      committedBy: 'Sales Team',
      status: 'ON_TRACK' as const,
      initialConfidence: 82.5,
      currentConfidence: 78.3,
      riskLevel: 'MEDIUM',
      riskFactors: ['Team member on vacation', 'Stripe API changes pending'],
      revenueImpact: 150000,
    },
    {
      commitmentType: 'MILESTONE',
      targetId: 'milestone-beta',
      targetTitle: 'Beta Launch',
      committedDate: weeksFromNow(3),
      committedTo: 'Executive Team',
      committedBy: 'Product Manager',
      status: 'AT_RISK' as const,
      initialConfidence: 75.0,
      currentConfidence: 58.5,
      riskLevel: 'HIGH',
      riskFactors: ['2 critical bugs unresolved', 'Performance testing pending', 'Backend developer over-allocated'],
      earlyWarningIssued: true,
      warningIssuedAt: daysAgo(5),
      daysBeforeMiss: 14,
      penaltyClause: 25000,
    },
    {
      commitmentType: 'RELEASE',
      targetId: 'release-v1',
      targetTitle: 'Version 1.0 Production Release',
      committedDate: weeksFromNow(6),
      committedTo: 'Stakeholders & Investors',
      committedBy: 'CTO',
      status: 'PENDING' as const,
      initialConfidence: 68.0,
      currentConfidence: 68.0,
      riskLevel: 'MEDIUM',
      riskFactors: ['Security audit not scheduled', 'Load testing infrastructure pending'],
      revenueImpact: 500000,
    },
  ];

  for (const comm of commitments) {
    await prisma.deliveryCommitment.create({
      data: {
        ...comm,
        projectId,
      },
    });
  }

  // Delivery Scenarios
  const scenarios = [
    {
      name: 'Add 2 Senior Developers',
      description: 'Hire 2 additional senior developers to accelerate development',
      changes: { addDevelopers: 2, costIncrease: 40000, assumedRampTime: '2 weeks' },
      originalP70Date: weeksFromNow(3.5),
      scenarioP70Date: weeksFromNow(2.2),
      daysSaved: 9,
      confidenceChange: 12.5,
      costImpact: 40000,
      riskImpact: 'May increase coordination overhead initially',
      createdBy: 'Project Manager',
      isActive: false,
    },
    {
      name: 'Reduce Scope by 20%',
      description: 'Move non-critical features to Phase 2',
      changes: { removedFeatures: ['Wishlist', 'Social Sharing', 'Reviews'], scopeReduction: 0.2 },
      originalP70Date: weeksFromNow(3.5),
      scenarioP70Date: weeksFromNow(2),
      daysSaved: 10,
      confidenceChange: 18.0,
      costImpact: 0,
      riskImpact: 'Reduced feature set may impact user satisfaction',
      createdBy: 'Product Owner',
      isActive: false,
    },
  ];

  for (const scenario of scenarios) {
    await prisma.deliveryScenario.create({
      data: {
        ...scenario,
        projectId,
      },
    });
  }

  // Dependency Chains
  const chains = [
    {
      rootIssueId: 'issue-auth',
      rootIssueTitle: 'OAuth Authentication System',
      chainLength: 5,
      totalDaysAtRisk: 25,
      blockedIssues: [
        { issueId: 'issue-profile', title: 'User Profile Page', estimatedDelay: 5 },
        { issueId: 'issue-settings', title: 'Account Settings', estimatedDelay: 5 },
        { issueId: 'issue-dashboard', title: 'User Dashboard', estimatedDelay: 8 },
        { issueId: 'issue-notifications', title: 'Notification Preferences', estimatedDelay: 7 },
      ],
      criticalPath: true,
      riskScore: 85.5,
      impactRadius: 8,
    },
    {
      rootIssueId: 'issue-payment',
      rootIssueTitle: 'Payment Gateway Integration',
      chainLength: 3,
      totalDaysAtRisk: 12,
      blockedIssues: [
        { issueId: 'issue-checkout', title: 'Checkout Flow', estimatedDelay: 5 },
        { issueId: 'issue-refunds', title: 'Refund Processing', estimatedDelay: 4 },
        { issueId: 'issue-invoices', title: 'Invoice Generation', estimatedDelay: 3 },
      ],
      criticalPath: true,
      riskScore: 72.0,
      impactRadius: 5,
    },
  ];

  for (const chain of chains) {
    await prisma.dependencyChain.create({
      data: {
        ...chain,
        projectId,
      },
    });
  }

  console.log(`      ✅ 10 velocity snapshots, 2 predictions, 3 commitments, 2 scenarios, 2 dependencies`);
}

// ============================================
// AGENT COLLABORATION
// ============================================

async function createAgentCollaboration(projectId: string, users: any[]) {
  console.log('   🤖 Creating agent collaboration data...');

  // Agent Profiles
  const agents = [
    { userId: users[0].clerkId, type: 'DEVELOPER' as const, trust: 0.82 },
    { userId: users[1].clerkId, type: 'DEVELOPER' as const, trust: 0.75 },
    { userId: users[2].clerkId, type: 'DEVELOPER' as const, trust: 0.68 },
    { userId: users[3].clerkId, type: 'QA' as const, trust: 0.71 },
    { userId: users[5].clerkId, type: 'MANAGER' as const, trust: 0.85 },
    { userId: users[0].clerkId, type: 'OPTIMIZER' as const, trust: 0.79 },
  ];

  const createdAgents = [];
  for (const agent of agents) {
    const a = await prisma.agentProfile.create({
      data: {
        projectId,
        userId: agent.userId,
        agentType: agent.type,
        status: 'ACTIVE',
        currentState: {
          activeGoals: ['Complete sprint tasks', 'Reduce technical debt'],
          blockers: [],
          mood: 'focused',
        },
        memory: ['Recent context about project status'],
        preferences: { autoAcceptThreshold: 0.8, communicationStyle: 'concise' },
        trustScore: agent.trust,
        decisionsProposed: Math.floor(Math.random() * 15) + 5,
        decisionsAccepted: Math.floor(Math.random() * 10) + 3,
        totalInteractions: Math.floor(Math.random() * 50) + 20,
        lastRunAt: daysAgo(Math.random() * 2),
        nextRunAt: daysFromNow(Math.random() * 0.5),
        runInterval: 600,
      },
    });
    createdAgents.push(a);
  }

  // Agent Messages (create conversation threads)
  const thread1Id = 'thread-help-request-1';
  const thread2Id = 'thread-negotiation-1';

  const messages = [
    // Thread 1: Help Request
    {
      fromAgentId: createdAgents[0].id,
      toAgentId: createdAgents[1].id,
      messageType: 'HELP_REQUEST' as const,
      status: 'RESOLVED' as const,
      priority: 3,
      subject: 'Need assistance with payment gateway integration',
      payload: {
        issue: 'Stripe webhook validation failing',
        blockedTask: 'Payment Processing',
        urgency: 'high',
      },
      threadId: thread1Id,
      createdAt: daysAgo(3),
    },
    {
      fromAgentId: createdAgents[1].id,
      toAgentId: createdAgents[0].id,
      messageType: 'TASK_OFFER' as const,
      status: 'ACKNOWLEDGED' as const,
      priority: 3,
      subject: 'Can help with Stripe integration',
      payload: {
        availability: '4 hours today',
        expertise: 'Payment systems',
      },
      threadId: thread1Id,
      parentId: null,
      createdAt: daysAgo(2.9),
    },
    // Thread 2: Workload Negotiation
    {
      fromAgentId: createdAgents[4].id, // Manager
      toAgentId: null, // Broadcast
      messageType: 'BROADCAST' as const,
      status: 'ACKNOWLEDGED' as const,
      priority: 5,
      subject: 'Sprint 3 capacity concerns',
      payload: {
        message: 'Team is over-allocated. Need to rebalance workload.',
        capacityIssue: true,
      },
      threadId: thread2Id,
      createdAt: daysAgo(2),
    },
    {
      fromAgentId: createdAgents[5].id, // Optimizer
      toAgentId: createdAgents[4].id,
      messageType: 'NEGOTIATION_PROPOSAL' as const,
      status: 'PENDING' as const,
      priority: 4,
      subject: 'Proposed task reassignments',
      payload: {
        reassignments: [
          { task: 'Analytics Dashboard', from: users[1].clerkId, to: users[2].clerkId },
        ],
        expectedImpact: 'Reduce burnout risk by 15%',
      },
      threadId: thread2Id,
      createdAt: daysAgo(1.8),
    },
    // Status Updates
    {
      fromAgentId: createdAgents[0].id,
      toAgentId: createdAgents[4].id,
      messageType: 'STATUS_UPDATE' as const,
      status: 'ACKNOWLEDGED' as const,
      priority: 7,
      subject: 'AI recommendation feature: 80% complete',
      payload: {
        progress: 0.8,
        blockers: [],
        eta: weeksFromNow(0.5).toISOString(),
      },
      createdAt: daysAgo(1),
    },
    {
      fromAgentId: createdAgents[3].id, // QA
      toAgentId: createdAgents[4].id,
      messageType: 'ALERT' as const,
      status: 'PENDING' as const,
      priority: 2,
      subject: 'Critical bug found in checkout flow',
      payload: {
        severity: 'critical',
        issue: 'Payment confirmation not working on mobile',
        affectedUsers: 'All mobile users',
      },
      createdAt: daysAgo(0.5),
    },
  ];

  for (const msg of messages) {
    await prisma.agentMessage.create({
      data: {
        ...msg,
        projectId,
      },
    });
  }

  // Agent Decisions
  const decisions = [
    {
      agentId: createdAgents[5].id, // Optimizer
      decisionType: 'TASK_REASSIGNMENT' as const,
      status: 'APPROVED_BY_HUMAN' as const,
      title: 'Reassign analytics dashboard to Priya',
      description: 'Move analytics dashboard task from Marcus (over-allocated) to Priya (under-utilized)',
      reasoning: 'Marcus is at 52h/week with burnout risk 82%. Priya has capacity at 38h/week. This balances the workload and reduces risk.',
      confidence: 0.87,
      actionPayload: {
        taskId: 'task-analytics-123',
        fromUserId: users[1].clerkId,
        toUserId: users[2].clerkId,
        estimatedHours: 12,
      },
      impactEstimate: {
        deliveryChange: 8.5,
        costChange: 0,
        burnoutChange: -15.0,
      },
      reviewedBy: users[0].clerkId,
      reviewedAt: daysAgo(2),
      reviewNote: 'Approved. Good call to balance the team.',
      wasExecuted: true,
      executedAt: daysAgo(1.5),
      actualOutcome: {
        deliveryImprovement: 9.2,
        teamMorale: 'improved',
      },
      createdAt: daysAgo(3),
    },
    {
      agentId: createdAgents[4].id, // Manager
      decisionType: 'DEADLINE_EXTENSION' as const,
      status: 'PENDING_HUMAN' as const,
      title: 'Request 3-day extension for payment integration',
      description: 'Stripe API changes require additional testing time',
      reasoning: 'Stripe released breaking changes to webhook signatures. Need extra time to update integration and run regression tests.',
      confidence: 0.92,
      actionPayload: {
        taskId: 'task-payment-integration',
        currentDeadline: daysFromNow(2).toISOString(),
        requestedDeadline: daysFromNow(5).toISOString(),
        extensionDays: 3,
      },
      impactEstimate: {
        deliveryChange: -4.0,
        qualityImprovement: 25.0,
      },
      createdAt: daysAgo(1),
    },
    {
      agentId: createdAgents[0].id, // Developer
      decisionType: 'WORKLOAD_REBALANCE' as const,
      status: 'AUTO_EXECUTED' as const,
      title: 'Distribute code review tasks',
      description: 'Automatically assign code reviews to available team members',
      reasoning: 'Code review queue has 8 pending items. Distributing across 3 reviewers with availability.',
      confidence: 0.75,
      actionPayload: {
        reviews: [
          { prId: 'PR-42', assignee: users[1].clerkId },
          { prId: 'PR-43', assignee: users[2].clerkId },
          { prId: 'PR-44', assignee: users[3].clerkId },
        ],
      },
      impactEstimate: {
        reviewSpeed: 'improved',
        teamUtilization: 2.5,
      },
      wasExecuted: true,
      executedAt: daysAgo(0.5),
      createdAt: daysAgo(0.6),
    },
  ];

  for (const decision of decisions) {
    await prisma.agentDecision.create({
      data: {
        ...decision,
        projectId,
      },
    });
  }

  console.log(`      ✅ 6 agents, ${messages.length} messages, ${decisions.length} decisions`);
}

// ============================================
// FINANCE & BUDGET
// ============================================

async function createFinanceData(projectId: string, createdBy: string) {
  console.log('   💰 Creating finance & budget data...');

  // Budget
  const budget = await prisma.budget.create({
    data: {
      projectId,
      totalBudget: 250000,
      laborBudget: 162500,
      expenseBudget: 62500,
      contingency: 25000,
      fiscalPeriod: 'Q1 2026',
      startDate: weeksAgo(6),
      endDate: weeksFromNow(10),
      status: 'ACTIVE',
      notes: 'Initial project budget approved by finance team',
      createdBy,
    },
  });

  // Expenses
  const expenses = [
    { category: 'LABOR' as const, amount: 48000, desc: 'Developer salaries - Sprint 1 & 2', date: weeksAgo(4), status: 'APPROVED' as const },
    { category: 'SOFTWARE' as const, amount: 2500, desc: 'GitHub Enterprise subscription (annual)', date: weeksAgo(5), status: 'APPROVED' as const },
    { category: 'INFRASTRUCTURE' as const, amount: 3200, desc: 'AWS hosting - 2 months', date: weeksAgo(3), status: 'APPROVED' as const },
    { category: 'SOFTWARE' as const, amount: 1200, desc: 'Figma Professional plan', date: weeksAgo(4), status: 'APPROVED' as const },
    { category: 'LABOR' as const, amount: 52000, desc: 'Developer salaries - Sprint 3', date: weeksAgo(1), status: 'APPROVED' as const },
    { category: 'CONSULTING' as const, amount: 8500, desc: 'Security audit consultation', date: weeksAgo(2), status: 'APPROVED' as const },
    { category: 'INFRASTRUCTURE' as const, amount: 1800, desc: 'CDN and caching services', date: weeksAgo(1), status: 'APPROVED' as const },
    { category: 'SOFTWARE' as const, amount: 800, desc: 'Testing tools (Cypress, Jest)', date: weeksAgo(3), status: 'APPROVED' as const },
    { category: 'TRAINING' as const, amount: 2000, desc: 'Team training - React advanced patterns', date: weeksAgo(2), status: 'PENDING' as const },
    { category: 'HARDWARE' as const, amount: 3500, desc: 'Development workstations upgrade', date: weeksAgo(1), status: 'PENDING' as const },
  ];

  for (const exp of expenses) {
    await prisma.expense.create({
      data: {
        projectId,
       budgetId: budget.id,
        category: exp.category,
        amount: exp.amount,
        description: exp.desc,
        date: exp.date,
        status: exp.status,
        approvedBy: exp.status === 'APPROVED' ? createdBy : null,
        approvedAt: exp.status === 'APPROVED' ? exp.date : null,
        createdBy,
      },
    });
  }

  // Cost History (weekly snapshots)
  for (let i = 6; i >= 0; i--) {
    const weekDate = weeksAgo(i);
    const weekNum = 6 - i + 1;
    
    await prisma.costHistory.create({
      data: {
        projectId,
        budgetId: budget.id,
        period: weekDate,
        weekNumber: weekNum,
        monthNumber: weekDate.getMonth() + 1,
        estimatedCost: 20000 + weekNum * 3000,
        actualCost: 18500 + weekNum * 3500 + (Math.random() - 0.5) * 2000,
        laborCost: 15000 + weekNum * 2500,
        expenseCost: 3500 + weekNum * 1000,
        variance: -1500 + weekNum * 500,
        burnRate: 3500 + weekNum * 200,
        utilization: 0.72 + Math.random() * 0.18,
        efficiency: 0.85 + Math.random() * 0.15,
      },
    });
  }

  // Budget Alerts
  const alerts = [
    {
      type: 'HIGH_BURN_RATE' as const,
      severity: 'HIGH' as const,
      message: 'Burn rate increased to $4,200/day, 18% above target',
      threshold: 3500,
      currentValue: 4200,
      resolved: false,
    },
    {
      type: 'BUDGET_OVERRUN' as const,
      severity: 'MEDIUM' as const,
      message: 'Labor budget at 67% utilization with 40% of timeline remaining',
      threshold: 162500,
      currentValue: 108800,
      resolved: false,
    },
    {
      type: 'COST_ANOMALY' as const,
      severity: 'LOW' as const,
      message: 'Infrastructure costs 22% higher than previous week',
      threshold: 1600,
      currentValue: 1952,
      resolved: true,
      resolvedBy: createdBy,
      resolvedAt: daysAgo(3),
    },
  ];

  for (const alert of alerts) {
    await prisma.budgetAlert.create({
      data: {
        ...alert,
        projectId,
        budgetId: budget.id,
        triggeredAt: daysAgo(Math.random() * 7),
      },
    });
  }

  console.log(`      ✅ 1 budget, ${expenses.length} expenses, 7 cost history records, ${alerts.length} alerts`);
}

// ============================================
// MAIN EXECUTION
// ============================================

main()
  .catch((e) => {
    console.error('\n❌ Error during seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
