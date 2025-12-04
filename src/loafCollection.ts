export interface LoafEntry {
  startTime: number;
  duration: number;
  renderStart: number;
  styleAndLayoutStart: number;
  blockingDuration: number;
  workDuration: number;
  renderDuration: number;
  preLayoutDuration: number;
  styleAndLayoutDuration: number;
  scripts: PerformanceScriptTiming[];
}

interface Options {
  onEntry?: ((entry: LoafEntry) => void) | null;
}

interface PerformanceLongAnimationFrameTiming extends PerformanceEntry {
  renderStart: number;
  styleAndLayoutStart: number;
  blockingDuration: number;
  scripts: PerformanceScriptTiming[];
}

interface PerformanceScriptTiming {
  invoker: string;
  invokerType: string;
  sourceURL: string;
  sourceFunctionName: string;
  sourceCharPosition: number;
  executionStart: number;
  duration: number;
}

export function startLoafCollection({ onEntry = null }: Options = {}): () => LoafEntry[] {
  const entries: LoafEntry[] = [];
  
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const parsed = parseEntry(entry as PerformanceLongAnimationFrameTiming);
      entries.push(parsed);
      
      if (onEntry) {
        onEntry(parsed);
      }
    }
  });
  
  observer.observe({
    type: 'long-animation-frame',
    buffered: false
  } as PerformanceObserverInit);
  
  return function stop() {
    observer.disconnect();
    return entries;
  };
}

function parseEntry(entry: PerformanceLongAnimationFrameTiming): LoafEntry {
  const duration = entry.duration;
  const renderStart = entry.renderStart;
  const styleAndLayoutStart = entry.styleAndLayoutStart;
  
  const workDuration = renderStart ? renderStart - entry.startTime : duration;
  const renderDuration = renderStart ? (entry.startTime + duration) - renderStart : 0;
  const preLayoutDuration = styleAndLayoutStart && renderStart ? styleAndLayoutStart - renderStart : 0;
  const styleAndLayoutDuration = styleAndLayoutStart ? (entry.startTime + duration) - styleAndLayoutStart : 0;
  
  return {
    startTime: entry.startTime,
    duration,
    renderStart,
    styleAndLayoutStart,
    blockingDuration: entry.blockingDuration,
    workDuration,
    renderDuration,
    preLayoutDuration,
    styleAndLayoutDuration,
    scripts: entry.scripts || []
  };
}

export function filterByTimeRange(entries: LoafEntry[], startTime: number, endTime: number): LoafEntry[] {
  return entries.filter(loaf => {
    const loafEnd = loaf.startTime + loaf.duration;
    return loafEnd >= startTime && loaf.startTime <= endTime;
  });
}

