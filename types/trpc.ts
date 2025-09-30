// Client-safe type definitions for tRPC
// This file should not import any server-side code
// All types are kept generic to avoid bundling server dependencies

// Generic router type - actual types inferred at runtime by tRPC
export type AppRouter = any;

// Generic input/output types - actual types inferred at runtime
export type RouterInputs = any;
export type RouterOutputs = any;

// Re-export common tRPC client types for convenience
export type { TRPCClientError } from '@trpc/client';