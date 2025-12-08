import type { FrameGroup, Frame, Phase } from './flamechart';

export interface EventTimingEntry {
  name: string;
  startTime: number;
  duration: number;
  processingStart: number;
  processingEnd: number;
  inputDelay: number;
  processingTime: number;
  presentationDelay: number;
  presentationEnd: number;
  interactionId: number;
}


interface PerformanceEventTiming extends PerformanceEntry {
  processingStart: number;
  processingEnd: number;
  interactionId: number;
  target: Element | null;
}

export function startEventTimingCollection() {
  const entries: EventTimingEntry[] = [];
  
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.name !== 'pointerdown' && entry.name !== 'pointerup' && entry.name !== 'click') continue;
      console.log("entry", entry);
      if (!isValidEntry(entry as PerformanceEventTiming)) continue;
      
      entries.push(parseEntry(entry as PerformanceEventTiming));
    }
  });
  
  observer.observe({ 
    type: 'event', 
    buffered: false,
    durationThreshold: 0 
  } as PerformanceObserverInit);
  
  return function getFrameGroup(interactionStart: number, interactionEnd: number) {
    const filteredEntries = filterByTimeRange(entries, interactionStart, interactionEnd);
    return {
      inp: Math.max(...filteredEntries.map(e => e.duration)),
      expanded: formatData(filteredEntries, 0, true),
      collapsed: formatData(filteredEntries, 0, false),
    }
  };
}

function filterByTimeRange(entries: EventTimingEntry[], interactionStart: number, interactionEnd: number): EventTimingEntry[] {
  return entries.filter(event => {
    return event.startTime >= interactionStart && event.startTime <= interactionEnd;
  });
}

function isValidEntry(entry: PerformanceEventTiming): boolean {
  const target = entry.target;
  if (!target) return false;
  
  const validEvents = ['pointerdown', 'pointerup', 'click'];
  if (!validEvents.includes(entry.name)) return false;
  if (!entry.interactionId) return false;
  
  return true;
}

function parseEntry(entry: PerformanceEventTiming): EventTimingEntry {
  const duration = entry.duration;
  const processingStart = entry.processingStart;
  const inputDelay = processingStart - entry.startTime;
  const processingTime = entry.processingEnd - processingStart;
  const presentationDelay = Math.max(0, duration - inputDelay - processingTime);
  
  return {
    name: entry.name,
    startTime: entry.startTime,
    duration,
    processingStart,
    processingEnd: entry.processingEnd,
    inputDelay,
    processingTime,
    presentationDelay,
    presentationEnd: entry.startTime + duration,
    interactionId: entry.interactionId
  };
}

const COLORS = {
  inputDelay: '#e5e7eb',      // light gray - waiting for processing
  processing: '#f59e0b',      // orange - active work
  presentation: '#d1d5db',    // medium gray - render delay
};

function trimPhases(current: EventTimingEntry, next?: EventTimingEntry) {
  if (!next) return;

  // remove input delay
  if (current.processingEnd > next.startTime) {
    next.startTime = current.processingEnd;
    next.duration = next.duration - next.inputDelay;
    next.inputDelay = 0;
  }

  // remove presentation delay
  if (current.presentationEnd > next.processingStart) {
    current.processingStart = current.processingEnd;
    current.duration = current.duration - current.presentationDelay
    current.presentationDelay = 0;
  }
}


export function formatData(entries: EventTimingEntry[], depth: number = 0, isExpanded: boolean = true): FrameGroup {


  const frames: Frame[] = entries.map((event, index) => {
    const phases: Phase[] = [];
    const start = event.startTime;
    const metadata = {
      duration: event.duration,
      inputDelay: event.inputDelay,
      processingTime: event.processingTime,
      presentationDelay: event.presentationDelay,
      startTime: event.startTime,
      interactionId: event.interactionId
    };

    if (!isExpanded) {
      trimPhases(event, entries[index + 1]);
    }
    
    // Input Delay phase
    if (event.inputDelay > 0) {
      phases.push({
        start: start,
        end: start + event.inputDelay,
        color: COLORS.inputDelay,
        label: 'ID'
      });
    }

    // Processing Time phase
    if (event.processingTime > 0) {
      phases.push({
        start: start + event.inputDelay,
        end: start + event.inputDelay + event.processingTime,
        color: COLORS.processing,
        label: 'PT'
      });
    }

    // Presentation Delay phase
    if (event.presentationDelay > 0) {
      phases.push({
        start: start + event.inputDelay + event.processingTime,
        end: start + event.duration,
        color: COLORS.presentation,
        label: 'PD'
      });
    }

    return {
      label: event.name,
      depth: isExpanded ? index + depth : depth,
      phases,
      metadata
    };
  });

  return {
    name: 'Events',
    frames
  };
}
