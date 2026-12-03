let context: AudioContext | null = null;
/** Browser audio must be unlocked by a real user gesture; no external media is used. */
export async function unlockNotificationSound(): Promise<boolean> {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') await context.resume();
    return context.state === 'running';
  } catch { return false; }
}
export async function playNotificationSound(): Promise<boolean> {
  if (!context || context.state !== 'running') return false;
  try {
    const now = context.currentTime;
    for (const [index, frequency] of [659.25, 830.61, 987.77].entries()) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = now + index * 0.15;
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(start); oscillator.stop(start + 0.45);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    }
    return true;
  } catch { return false; }
}
