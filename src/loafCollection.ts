import type { FrameGroup, Frame, Phase } from './flamechart';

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
  forcedStyleAndLayoutDuration: number;
}

export function startLoafCollection(): (interactionStart: number, interactionEnd: number) => { expanded: FrameGroup; collapsed: FrameGroup } {
  const entries: LoafEntry[] = [];
  
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const parsed = parseEntry(entry as PerformanceLongAnimationFrameTiming);
      entries.push(parsed);
    }
  });
  
  observer.observe({
    type: 'long-animation-frame',
    buffered: false
  } as PerformanceObserverInit);
  
  return function getFrameGroup(interactionStart: number, interactionEnd: number) {
    const filteredEntries = filterByTimeRange(entries, interactionStart, interactionEnd);
    return  {
     expanded: formatData(filteredEntries, true),
     collapsed: formatData(filteredEntries, false)
    }
  };
}

export function filterByTimeRange(entries: LoafEntry[], interactionStart: number, interactionEnd: number): LoafEntry[] {
  return entries.filter(loaf => {
    const loafEnd = loaf.startTime + loaf.duration;
    return loafEnd >= interactionStart && loaf.startTime <= interactionEnd;
  });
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


const LOAF_COLORS = {
  work: '#a855f7',           // purple - work duration
  preLayout: '#c084fc',      // lighter purple - pre-layout
  styleLayout: '#e9d5ff'     // very light purple - style and layout
};
const SCRIPT_COLOR = '#bb78fa';

export function formatData(entries: LoafEntry[], isExpended: boolean = false): FrameGroup {
 
  const frames: Frame[] = [];
  // let currentDepth = 0;

  for (let loafIndex = 0; loafIndex < entries.length; loafIndex++) {
    const loaf = entries[loafIndex];
    
    // Build phases for LoAF
    const phases: Phase[] = [];
    const start = loaf.startTime;
    
    // Work Duration phase
    if (loaf.workDuration > 0) {
      phases.push({
        start: start,
        end: start + loaf.workDuration,
        color: LOAF_COLORS.work,
        label: 'Work'
      });
    }
    
    // Pre-layout Duration phase
    if (loaf.preLayoutDuration > 0) {
      phases.push({
        start: start + loaf.workDuration,
        end: start + loaf.workDuration + loaf.preLayoutDuration,
        color: LOAF_COLORS.preLayout,
        label: 'Pre-layout'
      });
    }
    
    // Style and Layout Duration phase
    if (loaf.styleAndLayoutDuration > 0) {
      phases.push({
        start: start + loaf.workDuration + loaf.preLayoutDuration,
        end: start + loaf.duration,
        color: LOAF_COLORS.styleLayout,
        label: 'Style+Layout'
      });
    }
    
    // Add the LoAF frame with phases
    frames.push({
      label: `LoAF ${loafIndex + 1}`,
      depth: 0,
      phases,
      metadata: {
        duration: loaf.duration,
        workDuration: loaf.workDuration,
        preLayoutDuration: loaf.preLayoutDuration,
        renderDuration: loaf.renderDuration,
        styleAndLayoutDuration: loaf.styleAndLayoutDuration,
        blockingDuration: loaf.blockingDuration,
        scripts: loaf.scripts.length,
        startTime: loaf.startTime
      }
    });

    if (isExpended) {
      // Add script frames as children
      if (loaf.scripts && loaf.scripts.length > 0) {
        for (let scriptIndex = 0; scriptIndex < loaf.scripts.length; scriptIndex++) {
          const script = loaf.scripts[scriptIndex];
          const scriptLabel = script.sourceFunctionName || script.invoker || 'anonymous';
          const scriptStart = script.executionStart;
          const scriptEnd = scriptStart + script.duration;

          frames.push({
            label: scriptLabel,
            depth: 1,
            start: scriptStart,
            end: scriptEnd,
            color: SCRIPT_COLOR,
            metadata: {
              function: scriptLabel,
              invoker: script.invoker,
              invokerType: script.invokerType,
              duration: script.duration,
              forcedStyleAndLayoutDuration: script.forcedStyleAndLayoutDuration,
              sourceURL: script.sourceURL,
              startTime: scriptStart
            }
          });
        }
      }
    }
  }

  return {
    name: 'LoAF',
    frames
  };
  
}
