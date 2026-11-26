import './character.css';

/** Small corner chip shown while the character model loads. Created from JS so index.html is untouched. */
export function createCharacterLoadingUI(onFallbackMessage) {
  const el = document.createElement('div');
  el.className = 'char-loading hidden';
  el.setAttribute('role', 'status');
  el.innerHTML = '<span class="char-loading-spinner"></span><span class="char-loading-text">Loading character…</span>';
  document.body.appendChild(el);
  const text = el.querySelector('.char-loading-text');

  return function onStatus({ phase, progress, message }) {
    if (phase === 'loading') {
      el.classList.remove('hidden');
      text.textContent = progress == null ? 'Loading character…' : `Loading character… ${Math.round(progress * 100)}%`;
    } else {
      el.classList.add('hidden');
      if (phase === 'fallback' && onFallbackMessage) onFallbackMessage(message);
    }
  };
}
