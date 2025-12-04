import type { EventTimingEntry } from './eventTimingCollection';
import type { LoafEntry } from './loafCollection';

export type ExperimentName = 'eventTiming' | 'loaf' | 'profiling';

export interface TimeSpan {
  starting_time: number;
  ending_time: number;
  color: string;
  label: string;
  eventName?: string;
  loafIndex?: number;
}

export interface ScriptSpan {
  starting_time: number;
  ending_time: number;
  color: string;
  functionName: string;
  invoker: string;
  sourceURL: string;
  duration: number;
}

export interface TimelineRow {
  label: string;
  times: TimeSpan[];
}

export type TimelineData = TimelineRow[];

export interface TimelineResult {
  merged: TimelineData;
  expanded: TimelineData | null;
  scripts: ScriptSpan[] | null;
}

export interface INPStatus {
  status: string;
  className: string;
}

const EXPERIMENTS_WITH_LOAF: ExperimentName[] = ['loaf', 'profiling'];
const EXPERIMENTS_WITH_EXPANDED: ExperimentName[] = ['eventTiming'];
const EXPERIMENTS_WITH_SCRIPTS: ExperimentName[] = ['loaf', 'profiling'];

const COLORS = {
  input: '#ef4444',
  processing: '#22c55e',
  presentation: '#eab308',
  work: '#a855f7',
  preLayout: '#3b82f6',
  styleLayout: '#14b8a6'
};

const SCRIPT_COLOR = '#c4b5fd'; // faded purple (like LoAF work but lighter)

interface EventPhases {
  inputStart: number;
  inputEnd: number;
  processingStart: number;
  processingEnd: number;
  presentationStart: number;
  presentationEnd: number;
}

function getEventPhases(event: EventTimingEntry, minTime: number): EventPhases {
  const start = event.startTime - minTime;
  return {
    inputStart: start,
    inputEnd: start + event.inputDelay,
    processingStart: start + event.inputDelay,
    processingEnd: start + event.inputDelay + event.processingTime,
    presentationStart: start + event.inputDelay + event.processingTime,
    presentationEnd: start + event.duration
  };
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

function getScriptColor(_index: number): string {
  return SCRIPT_COLOR;
}

function getShortFunctionName(script: { sourceFunctionName: string; invoker: string; sourceURL: string }): string {
  if (script.sourceFunctionName) {
    return script.sourceFunctionName;
  }
  if (script.invoker) {
    // Extract function name from invoker like "BUTTON#experiment.onclick"
    const match = script.invoker.match(/\.(\w+)$/);
    if (match) return match[1];
    return script.invoker.split('.').pop() || script.invoker;
  }
  if (script.sourceURL) {
    // Extract filename from URL
    const filename = script.sourceURL.split('/').pop()?.split('?')[0];
    return filename || 'anonymous';
  }
  return 'anonymous';
}

export function buildTimelineData(events: EventTimingEntry[], loafs: LoafEntry[], experiment: ExperimentName): TimelineResult {
  const includeLoaf = EXPERIMENTS_WITH_LOAF.includes(experiment);
  const includeExpanded = EXPERIMENTS_WITH_EXPANDED.includes(experiment);
  const includeScripts = EXPERIMENTS_WITH_SCRIPTS.includes(experiment);
  
  const minTime = Math.min(
    ...events.map(e => e.startTime),
    ...loafs.map(l => l.startTime)
  );
  
  const pointerdown = events.find(e => e.name === 'pointerdown');
  const pointerup = events.find(e => e.name === 'pointerup');
  const click = events.find(e => e.name === 'click');
  
  const pdPhases = pointerdown ? getEventPhases(pointerdown, minTime) : null;
  const puPhases = pointerup ? getEventPhases(pointerup, minTime) : null;
  const clickPhases = click ? getEventPhases(click, minTime) : null;
  
  // Calculate skip flags based on overlaps
  const pdSkipPresentation = pdPhases && puPhases && 
    overlaps(pdPhases.presentationStart, pdPhases.presentationEnd, puPhases.processingStart, puPhases.processingEnd);
  
  const puSkipInput = puPhases && pdPhases && 
    overlaps(puPhases.inputStart, puPhases.inputEnd, pdPhases.processingStart, pdPhases.processingEnd);
  
  const puSkipPresentation = puPhases && clickPhases && 
    overlaps(puPhases.presentationStart, puPhases.presentationEnd, clickPhases.processingStart, clickPhases.processingEnd);
  
  const clickSkipInput = clickPhases && puPhases && 
    overlaps(clickPhases.inputStart, clickPhases.inputEnd, puPhases.processingStart, puPhases.processingEnd);
  
  // Build merged view
  const mergedEventTimes: TimeSpan[] = [];
  
  if (pointerdown) {
    addEventSegments(mergedEventTimes, pointerdown, minTime, false, !!pdSkipPresentation);
  }
  
  if (pointerup) {
    addEventSegments(mergedEventTimes, pointerup, minTime, !!puSkipInput, !!puSkipPresentation);
  }
  
  if (click) {
    addEventSegments(mergedEventTimes, click, minTime, !!clickSkipInput, false);
  }
  
  const merged: TimelineData = [{ label: 'Events', times: mergedEventTimes }];
  
  // Build expanded view (only for eventTiming)
  let expanded: TimelineData | null = null;
  
  if (includeExpanded) {
    expanded = [];
    
    if (pointerdown) {
      const times: TimeSpan[] = [];
      addEventSegments(times, pointerdown, minTime);
      expanded.push({ label: 'pointerdown', times });
    }
    
    if (pointerup) {
      const times: TimeSpan[] = [];
      addEventSegments(times, pointerup, minTime);
      expanded.push({ label: 'pointerup', times });
    }
    
    if (click) {
      const times: TimeSpan[] = [];
      addEventSegments(times, click, minTime);
      expanded.push({ label: 'click', times });
    }
  }
  
  // Add LoAF to merged view
  if (includeLoaf && loafs.length > 0) {
    const loafTimes: TimeSpan[] = [];
    
    loafs.forEach((loaf, loafIndex) => {
      let offset = loaf.startTime - minTime;
      
      if (loaf.workDuration > 0) {
        loafTimes.push({ starting_time: offset, ending_time: offset + loaf.workDuration, color: COLORS.work, label: 'Work', loafIndex });
        offset += loaf.workDuration;
      }
      if (loaf.preLayoutDuration > 0) {
        loafTimes.push({ starting_time: offset, ending_time: offset + loaf.preLayoutDuration, color: COLORS.preLayout, label: 'Pre-layout', loafIndex });
        offset += loaf.preLayoutDuration;
      }
      if (loaf.styleAndLayoutDuration > 0) {
        loafTimes.push({ starting_time: offset, ending_time: offset + loaf.styleAndLayoutDuration, color: COLORS.styleLayout, label: 'Style+Layout', loafIndex });
      }
    });
    
    merged.push({ label: 'LoAF', times: loafTimes });
  }
  
  // Build scripts data (only for profiling)
  let scripts: ScriptSpan[] | null = null;
  
  if (includeScripts && loafs.length > 0) {
    scripts = [];
    let colorIndex = 0;
    
    for (const loaf of loafs) {
      for (const script of loaf.scripts) {
        if (script.duration > 0) {
          const startOffset = script.executionStart - minTime;
          scripts.push({
            starting_time: startOffset,
            ending_time: startOffset + script.duration,
            color: getScriptColor(colorIndex++),
            functionName: getShortFunctionName(script),
            invoker: script.invoker || '',
            sourceURL: script.sourceURL || '',
            duration: script.duration
          });
        }
      }
    }
    
    // Sort by start time
    scripts.sort((a, b) => a.starting_time - b.starting_time);
  }
  
  return { merged, expanded, scripts };
}

function addEventSegments(times: TimeSpan[], event: EventTimingEntry, minTime: number, skipInput = false, skipPresentation = false): void {
  const start = event.startTime - minTime;
  const eventName = event.name;
  
  if (event.inputDelay > 0 && !skipInput) {
    times.push({
      starting_time: start,
      ending_time: start + event.inputDelay,
      color: COLORS.input,
      label: 'Input',
      eventName
    });
  }
  
  if (event.processingTime > 0) {
    times.push({
      starting_time: start + event.inputDelay,
      ending_time: start + event.inputDelay + event.processingTime,
      color: COLORS.processing,
      label: 'Processing',
      eventName
    });
  }
  
  if (event.presentationDelay > 0 && !skipPresentation) {
    times.push({
      starting_time: start + event.inputDelay + event.processingTime,
      ending_time: start + event.duration,
      color: COLORS.presentation,
      label: 'Presentation',
      eventName
    });
  }
}

export function getINPStatus(inp: number): INPStatus {
  if (inp < 200) return { status: 'Good', className: 'good' };
  if (inp < 500) return { status: 'Needs Improvement', className: 'needs-improvement' };
  return { status: 'Poor', className: 'poor' };
}
