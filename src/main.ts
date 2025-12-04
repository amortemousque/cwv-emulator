import { startEventTimingCollection, EventTimingEntry } from './eventTimingCollection';
import { startLoafCollection, filterByTimeRange, LoafEntry } from './loafCollection';
import { buildTimelineData, getINPStatus, ExperimentName } from './dataProcessor';
import { renderTimelines, updateINPDisplay } from './timelineRenderer';

const COLLECTION_STOP_DELAY = 100;

function init(): void {
  setupExperiment('eventTiming');
  setupExperiment('loaf');
  setupExperiment('profiling');
}

function setupExperiment(experiment: ExperimentName): void {
  const button = document.querySelector<HTMLButtonElement>(`[data-experiment="${experiment}"]`);
  if (!button || button.disabled) return;
  
  let stopEventCollection: (() => EventTimingEntry[]) | null = null;
  let stopLoafCollection: (() => LoafEntry[]) | null = null;
  

  function onPointerDown(): void {
    stopEventCollection = startEventTimingCollection({ selector: `[data-experiment="${experiment}"]` });
    stopLoafCollection = startLoafCollection();
    simulateWork('pointerdown', experiment);
  }
  
  function onPointerUp(): void {
    simulateWork('pointerup', experiment);
  }
  
  function onClick(): void {
    simulateWork('click', experiment);
    
    setTimeout(() => {
      if (stopEventCollection && stopLoafCollection) {
        finalizeInteraction(experiment, stopEventCollection(), stopLoafCollection());
        stopEventCollection = null;
        stopLoafCollection = null;
      }
    }, COLLECTION_STOP_DELAY);
  }
  
  button.addEventListener('pointerdown', onPointerDown);
  button.addEventListener('pointerup', onPointerUp);
  
  button.addEventListener('click', onClick);
}

function finalizeInteraction(experiment: ExperimentName, eventEntries: EventTimingEntry[], loafEntries: LoafEntry[]): void {
  if (eventEntries.length === 0) {
    console.warn('No event entries collected');
    return;
  }
  
  eventEntries.sort((a, b) => a.startTime - b.startTime);
  
  const inp = Math.max(...eventEntries.map(e => e.duration));
  const firstStart = Math.min(...eventEntries.map(e => e.startTime));
  const lastEnd = Math.max(...eventEntries.map(e => e.presentationEnd));
  const relevantLoAFs = filterByTimeRange(loafEntries, firstStart, lastEnd);
  
  const container = document.getElementById(`timeline-${experiment}`);
  if (!container) return;
  
  const timelineResult = buildTimelineData(eventEntries, relevantLoAFs, experiment);
  renderTimelines(container, timelineResult, experiment);
  updateINPDisplay(experiment, inp, getINPStatus(inp));
  
  console.log(`🎯 ${experiment} INP: ${inp.toFixed(0)}ms`);
  if (relevantLoAFs.length > 0) {
    console.log(`📈 LoAF: ${relevantLoAFs.map(l => `${l.duration.toFixed(0)}ms`).join(', ')}`);
  }
}

type EventType = 'pointerdown' | 'pointerup' | 'click';

function simulateWork(eventType: EventType, experiment: ExperimentName): void {
  const workTimes: Record<EventType, { delay: number; processing: number; paint: number }> = {
    pointerdown: { delay: 10, processing: 50, paint: 20 },
    pointerup: { delay: 8, processing: 80, paint: 25 },
    click: { delay: 5, processing: 100, paint: 30 }
  };
  
  const times = workTimes[eventType];
  
  if (times.delay > 0) blockMainThread(times.delay);
  if (times.processing > 0) blockMainThread(times.processing);
  if (times.paint > 0) triggerLayoutWork(times.paint, experiment);
}

function blockMainThread(ms: number): void {
  const start = performance.now();
  while (performance.now() - start < ms) {}
}

function triggerLayoutWork(ms: number, experiment: ExperimentName): void {
  const target = document.querySelector<HTMLElement>(`#timeline-${experiment}`);
  if (target) {
    target.style.minHeight = `${120 + Math.random()}px`;
    void target.offsetHeight;
    blockMainThread(ms);
  }
}

document.addEventListener('DOMContentLoaded', init);
