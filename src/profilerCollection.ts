// JS Self-Profiling API Types
// See: https://wicg.github.io/js-self-profiling/

import type { FrameGroup, Frame } from './flamechart';

export interface ProfilerTrace {
  samples: ProfilerSample[];
  stacks: ProfilerStack[];
  frames: ProfilerFrame[];
  resources: string[];
}

export interface ProfilerSample {
  timestamp: number;    // DOMHighResTimeStamp relative to profiler start
  stackId?: number;     // Index into stacks[] (undefined if no JS was executing)
}

export interface ProfilerStack {
  parentId?: number;    // Index of parent stack (for walking up call chain)
  frameId: number;      // Index into frames[]
}

export interface ProfilerFrame {
  name: string;         // Function name (empty string for anonymous)
  resourceId?: number;  // Index into resources[] (undefined for native code)
  line?: number;        // 1-based line number
  column?: number;      // 1-based column number
}

// Global profiler interface (available in Chrome with flags/origin trial)
interface Profiler {
  new(options: { sampleInterval: number; maxBufferSize: number }): ProfilerInstance;
}

interface ProfilerInstance {
  stop(): Promise<ProfilerTrace>;
  readonly sampleInterval: number;
}

declare global {
  interface Window {
    Profiler?: Profiler;
  }
}

const DEFAULT_SAMPLE_INTERVAL = 10; // 10ms sampling
const DEFAULT_MAX_BUFFER_SIZE = 10000;



export async function startProfilerCollection(
  sampleInterval: number = DEFAULT_SAMPLE_INTERVAL
) {
  let profiler = new window.Profiler!({
    sampleInterval,
    maxBufferSize: DEFAULT_MAX_BUFFER_SIZE
  });

  return async function getFrameGroup(start: number, end: number) {
    const trace = await profiler.stop();
    const orderedTrace = orderSamples(trace);
    const filteredTrace = filterSamples(orderedTrace, start, end);
    const formattedData = formatData(filteredTrace, true);
    const formattedDataCollapsed = formatData(filteredTrace, false);
    profiler = new window.Profiler!({
      sampleInterval,
      maxBufferSize: DEFAULT_MAX_BUFFER_SIZE
    });
    
    return {
      collapsed: formattedDataCollapsed ,
      expanded: formattedData
    }
  }
}

function orderSamples(filteredTrace: ProfilerTrace): ProfilerTrace {
  return {
    ...filteredTrace,
    samples: filteredTrace.samples.sort((a, b) => a.timestamp - b.timestamp)
  };
} 

function filterSamples(
  trace: ProfilerTrace,
  start: number,
  end: number
): ProfilerTrace {  
  return {
    ...trace,
    samples: trace.samples.filter(
      sample => sample.timestamp >= start && sample.timestamp <= end
    )
  };
}

/**
 * Format profiler trace into a FrameGroup for flame CHART rendering.
 * 
 * Since JS Self-Profiling is a SAMPLING profiler:
 * - We approximate function execution time by sample frequency
 * - Aggregation considers the FULL call path hierarchy (all ancestors)
 * - Duration = sum of all sample intervals for the same complete call path
 */
export function formatData(
  trace: ProfilerTrace,
  isExpended: boolean = true
): FrameGroup {
  if (!trace.samples || trace.samples.length === 0) {
    return { name: 'Profiler', frames: [] };
  }

  const PROFILER_COLOR = '#3b82f6'; // blue
  const relevantSamples = trace.samples;

  if (isExpended) {
    // Expanded mode: Show individual samples without aggregation
    const frames: Frame[] = [];
    
    for (let i = 0; i < relevantSamples.length; i++) {
      const sample = relevantSamples[i];
      const sampleStart = sample.timestamp;
      const sampleDuration = i < relevantSamples.length - 1 
        ? relevantSamples[i + 1].timestamp - sampleStart
        : 1; // Default 1ms for last sample

      // Get current stack (or empty if no JS executing)
      const currentStack = sample.stackId !== undefined 
        ? reconstructStack(trace, sample.stackId)
        : [];
      
      // Create a frame for each function in the call stack at this sample
      for (let depth = 0; depth < currentStack.length; depth++) {
        const frameId = currentStack[depth];
        const parentFrameId = depth > 0 ? currentStack[depth - 1] : -1;
        const profilerFrame = trace.frames[frameId];
        
        if (profilerFrame) {
          frames.push(createFrame(
            profilerFrame,
            {
              frameId,
              depth,
              start: sampleStart,
              end: sampleStart + sampleDuration,
              parentFrameId
            },
            trace.resources,
            PROFILER_COLOR
          ));
        }
      }
    }

    return {
      name: 'Profiler',
      frames
    };
  }

  
  // Aggregate frames by full call path: frameId at depth with all ancestors
  const aggregatedFrames = new Map<string, {
    frameId: number;
    depth: number;
    start: number;
    totalDuration: number;  // Sum of sample intervals
    parentFrameId: number;
  }>();

  for (let i = 0; i < relevantSamples.length; i++) {
    const sample = relevantSamples[i];
    const sampleStart = sample.timestamp;
    const sampleDuration = i < relevantSamples.length - 1 
      ? relevantSamples[i + 1].timestamp - sampleStart
      : 1; // Default 1ms for last sample

    // Get current stack (or empty if no JS executing)
    const currentStack = sample.stackId !== undefined 
      ? reconstructStack(trace, sample.stackId)
      : [];
    
    for (let depth = 0; depth < currentStack.length; depth++) {
      const frameId = currentStack[depth];
      const parentFrameId = depth > 0 ? currentStack[depth - 1] : -1;
      
      // Key includes ENTIRE call path up to this depth (all ancestors)
      // This ensures we only merge frames with identical full call hierarchies
      const callPath = currentStack.slice(0, depth + 1).join('-');
      const key = `${callPath}-${depth}`;
      
      const existing = aggregatedFrames.get(key);

      if (existing) {
        // Accumulate duration: add this sample's duration to total
        existing.totalDuration += sampleDuration;
        existing.start = Math.min(existing.start, sampleStart);
      } else {
        // First time seeing this exact call path
        aggregatedFrames.set(key, {
          frameId,
          parentFrameId,
          depth: depth ,
          start: sampleStart,
          totalDuration: sampleDuration
        });
      }
    }
  }
  
  // Convert aggregated frames to Frame[]
  const frames: Frame[] = [];
  for (const [, frame] of aggregatedFrames.entries()) {
    const profilerFrame = trace.frames[frame.frameId];
    if (profilerFrame) {
      frames.push(createFrame(
        profilerFrame,
        {
          frameId: frame.frameId,
          depth: frame.depth,
          start: frame.start,
          end: frame.start + frame.totalDuration,  // end = start + accumulated duration
          parentFrameId: frame.parentFrameId
        },
        trace.resources,
        PROFILER_COLOR
      ));
    }
  }

  return {
    name: 'Profiler',
    frames
  };
}

/**
 * Helper to create a Frame from profiler data
 */
function createFrame(
  profilerFrame: ProfilerFrame,
  timing: { frameId: number; depth: number; start: number; end: number, parentFrameId: number },
  resources: string[],
  color: string
): Frame {
  // Build frame label
  let label = profilerFrame.name || '(anonymous)';
  if (profilerFrame.resourceId !== undefined && resources[profilerFrame.resourceId]) {
    const url = resources[profilerFrame.resourceId];
    const filename = url.split('/').pop() || url;
    label = `${label} (${filename})`;
  }

  return {
    label,
    depth: timing.depth,
    start: timing.start,
    end: timing.end,
    color,
    metadata: {
      function: profilerFrame.name || '(anonymous)',
      line: profilerFrame.line,
      column: profilerFrame.column,
      duration: timing.end - timing.start,
      startTime: timing.start,
      frameId: timing.frameId,
      parentFrameId: timing.parentFrameId,
      url: profilerFrame.resourceId !== undefined ? resources[profilerFrame.resourceId] : undefined
    }
  };
}

/**
 * Reconstruct the full call stack from a stackId by walking up parent links.
 * Returns array of frameIds from root (top of stack) to leaf (current function).
 */
function reconstructStack(trace: ProfilerTrace, stackId: number): number[] {
  const stack: number[] = [];
  let currentId: number | undefined = stackId;

  while (currentId !== undefined) {
    const stackEntry: ProfilerStack | undefined = trace.stacks[currentId];
    if (!stackEntry) break;
    
    stack.unshift(stackEntry.frameId); // Add to front (reverse order)
    currentId = stackEntry.parentId;
  }

  return stack;
}
