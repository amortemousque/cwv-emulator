# INP Emulator - Core Web Vitals Interaction Visualizer

An interactive educational tool for understanding and visualizing **Interaction to Next Paint (INP)**, one of Google's Core Web Vitals metrics.

![INP Emulator](https://img.shields.io/badge/Core%20Web%20Vitals-INP-blue)

## What is INP?

Interaction to Next Paint (INP) measures how quickly a web page responds to user interactions. It captures the time from when a user interacts with a page (e.g., clicks a button) until the browser presents the visual response.

**INP Thresholds:**
- 🟢 **Good**: < 200ms
- 🟡 **Needs Improvement**: 200-500ms
- 🔴 **Poor**: > 500ms

## Features

### 🎯 Interactive Visualization
- Real-time timeline showing the breakdown of click interactions
- Visual representation of mousedown, mouseup, and click events
- Color-coded segments for Input Delay, Processing Time, and Presentation Delay

### 📊 Performance Metrics
- Live INP calculation using the native PerformanceObserver API
- Detailed breakdown of each event's contribution
- Real PerformanceEntry data from the browser

### 🎛️ Scenario Controls
- **Preset Scenarios:**
  - ⚡ Fast (< 100ms)
  - ⏱️ Normal (100-200ms)
  - 🐌 Slow (200-500ms)
  - ❌ Poor (> 500ms)
- **Custom Controls:**
  - Adjustable processing time
  - Configurable layout operations

### 📚 Educational
- Helps developers understand what contributes to INP
- Demonstrates the relationship between user actions and browser rendering
- Shows real Performance API data

## Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd cwv-emulator

# Install dependencies
npm install

# Start the development server
npm run dev
```

The application will open at `http://localhost:3000`

## Usage

1. **Click the Button**: Click the "CLICK ME!" button to trigger an interaction
2. **View Timeline**: See the visual breakdown of mousedown, mouseup, and click events
3. **Check Metrics**: Review the final INP value and status (Good/Needs Improvement/Poor)
4. **Experiment**: Try different scenarios to see how processing time affects INP
5. **Customize**: Adjust the sliders to create custom scenarios

## How It Works

### Performance Observer Integration

The emulator uses the native [PerformanceObserver API](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceObserver) to capture real event timing data:

```javascript
const observer = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    // Process event entries
    console.log(entry.duration, entry.processingStart);
  }
});

observer.observe({ 
  type: 'event',
  durationThreshold: 0 
});
```

### INP Calculation

INP is calculated as the **longest duration** among all events in an interaction:

```
User Click (interactionId: 12345)
  ├─> pointerdown event (duration: 145ms)
  ├─> pointerup event   (duration: 287ms) ← This is the INP!
  └─> click event       (duration: 89ms)

Final INP = 287ms (longest duration in the interaction)
```

### interactionId and Event Grouping

The emulator uses the `interactionId` property from PerformanceEntry to properly group events:

```javascript
// interactionId is only available for pointer events
// pointerdown, pointerup, and click share the same interactionId
const entry = {
  name: 'pointerdown',
  interactionId: 12345,  // Same ID for all events in this interaction
  duration: 145,
  // ...
}
```

Events with the same `interactionId` are grouped together, and INP is calculated as the **longest duration** among them.

### Event Breakdown

Each event is broken down into three phases:

1. **Input Delay** (🔴): Time from user action to event handler start
2. **Processing Time** (🔵): Event handler execution duration
3. **Presentation Delay** (🟡): Time from handler end to next paint

```
PerformanceEntry Properties:
- startTime: When the user interacted
- processingStart: When the handler started
- processingEnd: When the handler finished
- duration: Total time until next paint
- interactionId: Groups related events together
```

## Project Structure

```
cwv-emulator/
├── index.html          # Main HTML structure
├── src/
│   ├── main.js        # Core application logic
│   └── styles.css     # Styling
├── package.json       # Dependencies
├── vite.config.js     # Vite configuration
├── PLAN.md           # Project plan and roadmap
└── README.md         # This file
```

## Technology Stack

- **Vanilla JavaScript** - No framework dependencies for maximum performance
- **Vite** - Fast build tool and dev server
- **PerformanceObserver API** - Native browser performance monitoring
- **CSS Grid & Flexbox** - Modern responsive layout

## Browser Support

The emulator works best in modern browsers that support:
- PerformanceObserver API
- Event Timing API
- CSS Grid

Tested in:
- Chrome/Edge 90+
- Firefox 89+
- Safari 15+

## Build for Production

```bash
npm run build
```

The built files will be in the `dist/` directory.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## Resources

- [Web.dev - INP](https://web.dev/inp/)
- [MDN - PerformanceEntry.duration](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceEntry/duration)
- [Chrome DevTools - Performance Insights](https://developer.chrome.com/docs/devtools/performance-insights/)
- [Web Vitals Library](https://github.com/GoogleChrome/web-vitals)

## License

MIT License - feel free to use this for educational purposes!

## Author

Built as an educational tool to help developers understand Core Web Vitals.

