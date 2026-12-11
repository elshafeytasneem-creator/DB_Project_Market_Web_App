import { useEffect, useRef, useState } from 'react';

export default function SoundControl() {
  const [enabled, setEnabled] = useState(false);
  const audio = useRef(null);
  const enabledRef = useRef(false);
  enabledRef.current = enabled;
  function play(success = false) {
    if (!enabledRef.current) return;
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      const context = audio.current || (audio.current = new Context());
      if (context.state === 'suspended') context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(success ? 620 : 460, context.currentTime);
      if (success) oscillator.frequency.exponentialRampToValueAtTime(830, context.currentTime + 0.12);
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.8, context.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + (success ? 0.22 : 0.08));
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(); oscillator.stop(context.currentTime + (success ? 0.23 : 0.09));
    } catch { /* Sound is an optional enhancement. */ }
  }
  useEffect(() => {
    const onClick = (event) => { if (event.target.closest('button, a') && !event.target.closest('.sound-control')) play(); };
    const observer = new MutationObserver((mutations) => {
      if (mutations.some((mutation) => Array.from(mutation.addedNodes).some((node) => node.nodeType === 1 && (node.matches?.('.alert-success') || node.querySelector?.('.alert-success'))))) play(true);
    });
    document.addEventListener('click', onClick);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => { document.removeEventListener('click', onClick); observer.disconnect(); };
  }, []);
  return <button className="sound-control" type="button" onClick={() => setEnabled((value) => !value)} aria-pressed={enabled} aria-label={enabled ? 'Mute interface sounds' : 'Enable interface sounds'} title={enabled ? 'Mute interface sounds' : 'Enable interface sounds'}><span aria-hidden="true">{enabled ? '♫' : '♪'}</span><span>Sound {enabled ? 'on' : 'off'}</span></button>;
}
