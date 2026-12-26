import React, { Suspense } from 'react';
import {
  Loader2,
  LayoutDashboard,
  ArrowLeft,
  ListTodo,
  LayoutGrid,
  Users,
  CalendarDays,
  TrendingUp,
  Network,
  Settings,
  Plus,
} from 'lucide-react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { getProjectDashboardData } from './dashboard/_actions/dashboard-actions';
import DashboardClient from './dashboard/_components/dashboard-client';
import PMAssistantChat from '@/components/pm-assistant-chat';
import { Badge } from '@/components/ui/badge';
import AdditionalToolsSection from './_components/additional-tools-section';
import { getNetworkSnapshot } from '@/lib/network';
import { ProjectNetworkWidget } from '@/components/network/role-cards';

type Props = {
  params: { projectId: string };
};

const DashboardContent = async ({ projectId }: { projectId: string }) => {
  const result = await getProjectDashboardData(projectId);

  if (result.error || !result.data) {
    if (result.error === 'Project not found or access denied') {
      notFound();
    }
    return (
      <div className="p-6 text-center text-muted-foreground">
        Failed to load dashboard: {result.error}
      </div>
    );
  }

  return (
    <>
      <DashboardClient data={result.data} />
      <PMAssistantChat
        projectId={projectId}
        projectName={result.data.project.name}
      />
    </>
  );
};

const ProjectDetailPage = async ({ params }: Props) => {
  // Get basic project info for the header
  const [result, networkSnap] = await Promise.all([
    getProjectDashboardData(params.projectId),
    getNetworkSnapshot(params.projectId).catch(() => null),
  ]);
  const project = result.data?.project;

  return (
    <div className="flex flex-col relative">
      {/* Header */}
      <div className="sticky top-0 z-[10] p-6 bg-background/50 backdrop-blur-lg border-b">
        <div className="flex items-center gap-4">
          <Link href="/projects">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
              <LayoutDashboard className="h-5 w-5 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-semibold">
                  {project?.name || 'Project Dashboard'}
                </h1>
                {project?.key && (
                  <Badge variant="secondary" className="font-mono text-xs">
                    {project.key}
                  </Badge>
                )}
                {project?.isArchived && (
                  <Badge
                    variant="outline"
                    className="text-muted-foreground text-xs"
                  >
                    Archived
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                {project?.description ||
                  'Overview of project progress and activity'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Quick actions: delivery forecast & agent network first, then day-to-day tools */}
      <div className="p-6 pb-2">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Link
            href={`/projects/${params.projectId}/project-manager/delivery-engine`}
            className="rounded-lg border p-4 hover:border-primary/50 transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 group-hover:bg-white/15 transition-colors">
                <TrendingUp className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-semibold">Delivery forecast</p>
                <p className="text-sm text-muted-foreground">Dates, odds and cost</p>
              </div>
            </div>
          </Link>

          <Link
            href={`/projects/${params.projectId}/project-manager/network`}
            className="rounded-lg border border-[#338ced]/40 bg-[#338ced]/5 p-4 hover:border-[#338ced]/70 transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#338ced]/15 group-hover:bg-[#338ced]/25 transition-colors">
                <Network className="h-5 w-5 text-[#7ab8ff]" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-semibold">Agent network</p>
                <p className="text-sm text-muted-foreground">Who knows what, and what&apos;s waiting on you</p>
              </div>
            </div>
          </Link>

          <Link
            href={`/projects/${params.projectId}/project-manager/issues`}
            className="rounded-lg border p-4 hover:border-primary/50 transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 group-hover:bg-white/15 transition-colors">
                <ListTodo className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="text-base font-semibold">My Tasks</p>
                <p className="text-sm text-muted-foreground">
                  View & manage work
                </p>
              </div>
            </div>
          </Link>

          <Link
            href={`/projects/${params.projectId}/project-manager/board`}
            className="rounded-lg border p-4 hover:border-primary/50 transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 group-hover:bg-white/15 transition-colors">
                <LayoutGrid className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="text-base font-semibold">Team Board</p>
                <p className="text-sm text-muted-foreground">
                  Task management
                </p>
              </div>
            </div>
          </Link>

          <Link
            href={`/projects/${params.projectId}/project-manager/timeline`}
            className="rounded-lg border p-4 hover:border-primary/50 transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 group-hover:bg-white/15 transition-colors">
                <CalendarDays className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="text-base font-semibold">Calendar</p>
                <p className="text-sm text-muted-foreground">
                  Deadlines & schedule
                </p>
              </div>
            </div>
          </Link>

          <Link
            href={`/projects/${params.projectId}/project-manager/settings/team`}
            className="rounded-lg border p-4 hover:border-primary/50 transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 group-hover:bg-white/15 transition-colors">
                <Users className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="text-base font-semibold">Team</p>
                <p className="text-sm text-muted-foreground">Manage members</p>
              </div>
            </div>
          </Link>
        </div>
      </div>

      {/* Compact Agent Network status widget */}
      {networkSnap && (
        <div className="px-6 pt-3">
          <ProjectNetworkWidget
            projectId={params.projectId}
            latestStatus={networkSnap.latestStatus}
            pendingCount={networkSnap.pendingDecisions.length}
          />
        </div>
      )}

      {/* Additional Tools - Collapsible */}
      <AdditionalToolsSection projectId={params.projectId} />

      {/* Dashboard Content */}
      <Suspense
        fallback={
          <div className="flex items-center justify-center flex-1 py-20">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        }
      >
        <DashboardContent projectId={params.projectId} />
      </Suspense>

      {/* Floating Action Button - Quick Add Task */}
      <Link href={`/projects/${params.projectId}/project-manager/issues/new`}>
        <Button
          size="lg"
          className="fixed bottom-8 right-8 h-14 w-14 rounded-full shadow-lg hover:shadow-xl transition-all"
        >
          <Plus className="h-6 w-6" />
        </Button>
      </Link>
    </div>
  );
};

export default ProjectDetailPage;
