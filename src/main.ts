import { startEventTimingCollection } from './eventTimingCollection';
import { startLoafCollection } from './loafCollection';
import { drawflamechart, FrameGroup, updateINPDisplay } from './flamechart';
import { startProfilerCollection } from './profilerCollection';
import { COLLECTION_STOP_DELAY, ExperimentName, INP_STATUS, INPStatus } from './types';



async function init(): Promise<void> {
  startProfilerCollection();
  setupExperiment('eventTiming');
  setupExperiment('loaf');
  setupExperiment('profiling');
}

async function setupExperiment(experiment: ExperimentName): Promise<void> {
  const button = document.querySelector<HTMLButtonElement>(`[data-experiment="${experiment}"]`);
  if (!button || button.disabled) return;
  
  let getEventFrameGroup = startEventTimingCollection();
  let getLoafFrameGroup = startLoafCollection();
  let getProfilerFrameGroup = await startProfilerCollection();
  
  let pointerDownTime = 0;
  let pointerUpTime = 0;
  let clickTime = 0;
  
  // Store last data for redrawing when filters change
  let lastData: {
    formattedEvents: { expanded: FrameGroup; collapsed: FrameGroup; inp: number };
    formattedLoafs: { expanded: FrameGroup; collapsed: FrameGroup };
    formattedProfiler: { expanded: FrameGroup; collapsed: FrameGroup };
  } | null = null;

  function onPointerDown(event: MouseEvent): void {
    pointerDownTime = event.timeStamp;
    simulateWork100ms();
  }
  
  function onPointerUp(event: MouseEvent): void {
    pointerUpTime = event.timeStamp;
    simulateWork100ms();
    simulateWork50ms();
  }

  function onRequestAnimationFrame() {
      blockMainThread(50);
  }
  
  async function onClick(event: MouseEvent): Promise<void> {
    clickTime = event.timeStamp;
    simulateWork100ms();
    
    // Add work in requestAnimationFrame to increase pre-layout time
    requestAnimationFrame(onRequestAnimationFrame);
    
    setTimeout(async () => {
        const start = pointerDownTime - 10;
        const end = clickTime + 800;
        const formattedEvents = await getEventFrameGroup(start, end);
        const formattedLoafs = await getLoafFrameGroup(start, end);
        const formattedProfiler = await getProfilerFrameGroup(start, end);

        lastData = { formattedEvents, formattedLoafs, formattedProfiler };
        finalizeInteraction(experiment, formattedEvents, formattedLoafs, formattedProfiler);
    }, COLLECTION_STOP_DELAY);
  }
  
  button.addEventListener('pointerdown', onPointerDown);
  button.addEventListener('pointerup', onPointerUp);
  button.addEventListener('click', onClick);
  
  // Setup filter checkbox listeners
  const filtersContainer = document.getElementById(`filters-${experiment}`);
  if (filtersContainer) {
    const checkboxes = filtersContainer.querySelectorAll<HTMLInputElement>('.filter-input');
    checkboxes.forEach(checkbox => {
      checkbox.addEventListener('change', () => {
        if (lastData) {
          finalizeInteraction(experiment, lastData.formattedEvents, lastData.formattedLoafs, lastData.formattedProfiler);
        }
      });
    });
  }
}

function finalizeInteraction(
  experiment: ExperimentName, 
  formattedEvents: { expanded: FrameGroup; collapsed: FrameGroup, inp: number }, 
  formattedLoafs: { expanded: FrameGroup; collapsed: FrameGroup },
  formattedProfiler: { expanded: FrameGroup; collapsed: FrameGroup }
): void {  
  const container = document.getElementById(`flamechart-${experiment}`)!;  
  drawflamechart(container, [formattedEvents, formattedLoafs, formattedProfiler], experiment);
  updateINPDisplay(experiment, formattedEvents.inp, getINPStatus(formattedEvents.inp));
}


function simulateWork100ms(): void {
  blockMainThread(200)
}


function simulateWork50ms(): void {
  blockMainThread(200)
}


function blockMainThread(ms: number): void {
  const start = performance.now();
  while (performance.now() - start < ms) {}
}



document.addEventListener('DOMContentLoaded', () => void init());


function getINPStatus(inp: number): INPStatus { 
  if (inp < 200) return { status: INP_STATUS.GOOD, className: 'good' };
  if (inp < 500) return { status: INP_STATUS.NEEDS_IMPROVEMENT, className: 'needs-improvement' };
  return { status: INP_STATUS.POOR, className: 'poor' };
}