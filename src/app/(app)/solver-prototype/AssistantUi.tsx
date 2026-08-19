"use client";

/*
  PROTOTYPE — THROWAWAY. Variant B: assistant-ui (@assistant-ui/react,
  useExternalStoreRuntime).

  The same SolverEvents are converted to ThreadMessageLike: statuses become
  assistant text messages, each surface becomes a `tool-call` content part, and
  the five surfaces are registered as tool UIs via makeAssistantToolUI.

  FINDING WIRED IN, NOT ASSUMED: the external-store adapter's types expose no
  onAddToolResult / addToolResult, so the tool UI's own `addResult` has nowhere
  to land — resolution is threaded through our own context instead, which is
  half the library bypassed.
*/

import { createContext, useContext } from "react";
import {
  AssistantRuntimeProvider,
  useExternalStoreRuntime,
  ThreadPrimitive,
  MessagePrimitive,
  ComposerPrimitive,
  makeAssistantToolUI,
  type ThreadMessageLike,
  type AppendMessage,
} from "@assistant-ui/react";
import {
  useSolverRun,
  SUGGESTED_REQUEST,
  type SolverEvent,
  type SurfaceSpec,
} from "@/lib/solver/prototype/model";
import { SurfaceView } from "./Surfaces";

const ResolveContext = createContext<(surfaceId: string, value: string) => void>(() => {});

type SurfaceArgs = { spec: SurfaceSpec; decisionPoint: string; surfaceId: string };

/* One tool UI per surface kind. All five render the shared SurfaceView. */
function surfaceToolUI(kind: SurfaceSpec["kind"]) {
  return makeAssistantToolUI<SurfaceArgs, string>({
    toolName: kind,
    render: ({ args, result }) => {
      const resolve = useContext(ResolveContext);
      return (
        <SurfaceView
          spec={args.spec}
          decisionPoint={args.decisionPoint}
          resolution={result ?? undefined}
          onResolve={(v) => resolve(args.surfaceId, v)}
        />
      );
    },
  });
}

const PrototypesToolUI = surfaceToolUI("prototypes");
const SliderToolUI = surfaceToolUI("slider");
const OptionsToolUI = surfaceToolUI("options");
const IncidentToolUI = surfaceToolUI("incident");
const AcceptanceToolUI = surfaceToolUI("acceptance");

function convertMessage(e: SolverEvent): ThreadMessageLike {
  if (e.kind === "user") {
    return { id: String(e.seq), role: "user", content: [{ type: "text", text: e.text }] };
  }
  if (e.kind === "status") {
    return { id: String(e.seq), role: "assistant", content: [{ type: "text", text: e.text }] };
  }
  return {
    id: String(e.seq),
    role: "assistant",
    content: [
      {
        type: "tool-call",
        toolCallId: e.surfaceId,
        toolName: e.spec.kind,
        args: { spec: e.spec, decisionPoint: e.decisionPoint, surfaceId: e.surfaceId },
        result: e.resolution?.value,
      },
    ],
  };
}

export function AssistantUi() {
  const { events, phase, start, resolve } = useSolverRun();

  const runtime = useExternalStoreRuntime<SolverEvent>({
    messages: events,
    isRunning: phase === "advancing",
    convertMessage,
    onNew: async (message: AppendMessage) => {
      const part = message.content[0];
      if (part?.type !== "text") throw new Error("text only");
      start(part.text);
    },
  });

  return (
    <ResolveContext.Provider value={resolve}>
      <AssistantRuntimeProvider runtime={runtime}>
        <PrototypesToolUI />
        <SliderToolUI />
        <OptionsToolUI />
        <IncidentToolUI />
        <AcceptanceToolUI />
        <div className="max-w-3xl mx-auto">
          <ThreadPrimitive.Root>
            <ThreadPrimitive.Viewport className="space-y-2 min-h-64">
              <ThreadPrimitive.Empty>
                <p className="text-sm k-muted">
                  One request goes in; you reappear only where a decision needs you.
                </p>
              </ThreadPrimitive.Empty>
              <ThreadPrimitive.Messages
                components={{ UserMessage, AssistantMessage }}
              />
            </ThreadPrimitive.Viewport>
            <Composer disabled={phase !== "idle"} />
          </ThreadPrimitive.Root>
        </div>
      </AssistantRuntimeProvider>
    </ResolveContext.Provider>
  );
}

function UserMessage() {
  return (
    <MessagePrimitive.Root className="flex justify-end">
      <div className="k-card px-3 py-2 text-sm max-w-[85%]">
        <MessagePrimitive.Parts />
      </div>
    </MessagePrimitive.Root>
  );
}

function AssistantMessage() {
  return (
    <MessagePrimitive.Root className="text-xs">
      <MessagePrimitive.Parts
        components={{
          Text: ({ text }: { text: string }) => (
            <p className="text-xs k-muted pl-1">
              <span style={{ color: "var(--verify)" }}>●</span> {text}
            </p>
          ),
        }}
      />
    </MessagePrimitive.Root>
  );
}

function Composer({ disabled }: { disabled: boolean }) {
  return (
    <ComposerPrimitive.Root className="flex gap-2 mt-3">
      <ComposerPrimitive.Input
        className="k-card flex-1 px-3 py-2 text-sm"
        placeholder={SUGGESTED_REQUEST}
        disabled={disabled}
      />
      <ComposerPrimitive.Send className="k-btn text-sm" disabled={disabled}>
        Send
      </ComposerPrimitive.Send>
    </ComposerPrimitive.Root>
  );
}
