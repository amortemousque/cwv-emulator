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

interface Options {
  selector?: string;
  onEntry?: ((entry: EventTimingEntry) => void) | null;
}

interface PerformanceEventTiming extends PerformanceEntry {
  processingStart: number;
  processingEnd: number;
  interactionId: number;
  target: Element | null;
}

export function startEventTimingCollection({ selector = '.experiment-button', onEntry = null }: Options = {}): () => EventTimingEntry[] {
  const entries: EventTimingEntry[] = [];
  
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!isValidEntry(entry as PerformanceEventTiming, selector)) continue;
      
      const parsed = parseEntry(entry as PerformanceEventTiming);
      entries.push(parsed);
      
      if (onEntry) {
        onEntry(parsed);
      }
    }
  });
  
  observer.observe({ 
    type: 'event', 
    buffered: false,
    durationThreshold: 0 
  } as PerformanceObserverInit);
  
  return function stop() {
    observer.disconnect();
    return entries;
  };
}

function isValidEntry(entry: PerformanceEventTiming, selector: string): boolean {
  const target = entry.target;
  if (!target) return false;
  if (!target.matches(selector)) return false;
  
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

