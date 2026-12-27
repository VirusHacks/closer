"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Bot, AlertCircle } from "lucide-react";

export default function TavusChatbot() {
  const params = useParams<{ projectId: string }>();
  const projectId = params?.projectId;
  const [conversationUrl, setConversationUrl] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");

  const startConversation = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError("");

    try {
      let conversationalContext: string | undefined;
      try {
        const contextResponse = await fetch("/tavus-context/current-context.json");
        if (contextResponse.ok) {
          const data = await contextResponse.json();
          if (data.knowledgeBase) {
            conversationalContext = `You are an AI sales assistant integrated into a professional CRM platform.\n\n${data.knowledgeBase}\n\n${data.scrapedContent || ""}`;
          }
        }
      } catch {
        // Server route uses default CRM sales context
      }

      const response = await fetch(`/api/projects/${projectId}/sales/assistant`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context: conversationalContext }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        conversationUrl?: string;
        error?: string;
      };

      if (!response.ok || !payload.conversationUrl) {
        setError(payload.error || "Failed to start assistant session.");
        return;
      }

      setConversationUrl(payload.conversationUrl);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to start conversation"
      );
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    startConversation();
  }, [startConversation]);

  return (
    <div className="w-full min-h-screen bg-black space-y-8 pb-12">
      <div className="relative">
        <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-2">
          <Bot className="h-8 w-8 text-white/80" />
          AI Sales Assistant
        </h1>
        <p className="text-gray-400 text-sm">
          Talk to your sales data and get AI-powered insights in real-time
        </p>
      </div>

      <Card className="bg-[#0a0a0a] border border-gray-800">
        <CardHeader className="border-b border-gray-800">
          <CardTitle className="text-lg font-semibold text-white flex items-center gap-2">
            <Bot className="h-4 w-4 text-white/80" />
            Meet Your AI Assistant
          </CardTitle>
          <CardDescription className="text-gray-400 text-sm">
            Your assistant for sales questions
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="relative bg-black overflow-hidden" style={{ minHeight: "600px" }}>
            <div
              className="absolute inset-0 opacity-10 pointer-events-none"
              style={{
                backgroundImage:
                  "linear-gradient(#333 1px, transparent 1px), linear-gradient(90deg, #333 1px, transparent 1px)",
                backgroundSize: "40px 40px",
              }}
            />

            {loading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center z-20">
                <Loader2 className="h-12 w-12 animate-spin text-white mb-4" />
                <p className="text-gray-400 text-sm uppercase tracking-wider">
                  Connecting to AI Assistant...
                </p>
              </div>
            )}

            {error && (
              <div className="absolute inset-0 flex items-center justify-center z-20 p-12">
                <Card className="bg-[#0a0a0a] border border-gray-800 max-w-md">
                  <CardContent className="p-6">
                    <div className="flex items-center gap-3 mb-4">
                      <AlertCircle className="h-5 w-5 text-red-400" />
                      <p className="text-red-400 font-medium">Connection Error</p>
                    </div>
                    <p className="text-gray-400 text-sm mb-6">{error}</p>
                    <Button
                      onClick={startConversation}
                      className="w-full bg-[#0a0a0a] border-gray-700 text-white hover:bg-gray-900"
                    >
                      Retry Connection
                    </Button>
                  </CardContent>
                </Card>
              </div>
            )}

            {conversationUrl && !loading && !error && (
              <iframe
                src={conversationUrl}
                title="Sales AI Assistant"
                className="absolute inset-0 w-full h-full"
                allow="camera; microphone; display-capture"
              />
            )}

            <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-black to-transparent pointer-events-none" />
          </div>

          {conversationUrl && !loading && !error && (
            <div className="h-12 border-t border-gray-800 bg-[#0a0a0a] flex items-center px-6 justify-between">
              <div className="flex items-center gap-6 text-xs text-gray-400">
                <span>Status: Connected</span>
                <span>Voice: Active</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 bg-green-500 rounded-full" />
                <span className="text-xs font-medium text-green-400">
                  Online
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
