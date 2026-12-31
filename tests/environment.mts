import { Window } from 'happy-dom';

const testWindow = new Window({ url: 'http://localhost/' });
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = testWindow;
globals.document = testWindow.document;
globals.matchMedia = () => ({ matches: false, media: '', addListener() {}, removeListener() {} });
globals.ImageData = testWindow.ImageData;
globals.KeyboardEvent = testWindow.KeyboardEvent;
globals.addEventListener = testWindow.addEventListener.bind(testWindow);

export { testWindow };
