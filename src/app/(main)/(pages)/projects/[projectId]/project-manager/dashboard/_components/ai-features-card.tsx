'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, Users, ArrowRight, Gauge, ChevronDown, ChevronUp, Settings } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { cn } from '@/lib/utils';

interface AIFeaturesCardProps {
  projectId: string;
}

export default function AIFeaturesCard({ projectId }: AIFeaturesCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <Card className="col-span-full border-dashed">
      <CardHeader className="pb-3 cursor-pointer" onClick={() => setIsExpanded(!isExpanded)}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base font-semibold">Advanced Tools</CardTitle>
            <Badge variant="outline" className="text-xs">
              Optional
            </Badge>
          </div>
          <Button variant="ghost" size="sm">
            {isExpanded ? (
              <>
                Hide <ChevronUp className="ml-2 h-4 w-4" />
              </>
            ) : (
              <>
                Show More <ChevronDown className="ml-2 h-4 w-4" />
              </>
            )}
          </Button>
        </div>
        {!isExpanded && (
          <p className="text-sm text-muted-foreground">
            Access smart features for task automation and team planning
          </p>
        )}
      </CardHeader>
      
      <CardContent className={cn("space-y-4", !isExpanded && "hidden")}>
        <div className="grid gap-4 md:grid-cols-3">
          {/* Team Workload Feature */}
          <Card className="border hover:border-primary/50 transition-all">
            <CardContent className="pt-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/10">
                  <Users className="h-5 w-5 text-blue-500" />
                </div>
                <div className="flex-1 space-y-2">
                  <div>
                    <h3 className="text-base font-medium">Team Workload</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Smart system balances work across your team and suggests task assignments
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <Badge variant="secondary" className="text-xs">
                      Workload Balancing
                    </Badge>
                  </div>
                  <Link href={`/projects/${projectId}/project-manager/agent-collaboration`}>
                    <Button variant="outline" size="sm" className="w-full mt-3">
                      View Dashboard
                      <ArrowRight className="ml-2 h-3 w-3" />
                    </Button>
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Delivery Predictions Feature */}
          <Card className="border hover:border-primary/50 transition-all">
            <CardContent className="pt-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-green-500/10">
                  <TrendingUp className="h-5 w-5 text-green-500" />
                </div>
                <div className="flex-1 space-y-2">
                  <div>
                    <h3 className="text-base font-medium">Delivery Predictions</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Predicts project completion dates based on your team's progress and velocity
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <Badge variant="secondary" className="text-xs">
                      High Confidence
                    </Badge>
                  </div>
                  <Link href={`/projects/${projectId}/project-manager/delivery-engine`}>
                    <Button variant="outline" size="sm" className="w-full mt-3">
                      View Predictions
                      <ArrowRight className="ml-2 h-3 w-3" />
                    </Button>
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Resource Planning Feature */}
          <Card className="border hover:border-primary/50 transition-all">
            <CardContent className="pt-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-purple-500/10">
                  <Gauge className="h-5 w-5 text-purple-500" />
                </div>
                <div className="flex-1 space-y-2">
                  <div>
                    <h3 className="text-base font-medium">Resource Planning</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Optimizes task assignments by matching skills and preventing team burnout
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <Badge variant="secondary" className="text-xs">
                      Smart Matching
                    </Badge>
                  </div>
                  <Link href={`/projects/${projectId}/project-manager/resource-planning`}>
                    <Button variant="outline" size="sm" className="w-full mt-3">
                      Open Planner
                      <ArrowRight className="ml-2 h-3 w-3" />
                    </Button>
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </CardContent>
    </Card>
  );
}
