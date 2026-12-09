/* Letters to the Stars – hide-show.js (add-on)
   Hide your wishes from THIS browser's sky, and bring them back any time.
   Nothing is deleted from the shared sky; other visitors still see every wish.
   Load AFTER scene.js:  <script src="js/hide-show.js?v=8"></script> */
(() => {
  const $ = s => document.querySelector(s);
  const HID = 'lts-hidden';
  const S = window.__LTS;
  if (!S || !window.Store) return;
  const hiddenIds = () => { try { return JSON.parse(localStorage.getItem(HID)) || []; } catch { return []; } };
  const toast = msg => { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 3000); };

  // 1) "Hide my wishes from this sky" (replaces "Let all my wishes go")
  const hideBtn = $('#btnClear');
  hideBtn.textContent = Store.cloud ? 'Hide my wishes from this sky' : 'Let all my wishes go';
  hideBtn.onclick = () => {
    $('#menu').hidden = true;
    const mine = S.letters.filter(l => l.mine && !l.old);
    if (!mine.length) { toast('You have no wishes in this sky yet.'); return; }
    const msg = Store.cloud
      ? `Hide your ${mine.length} wish${mine.length > 1 ? 'es' : ''} from this browser?\nThey stay in the shared sky for everyone else, and you can show them again any time.`
      : `Let your ${mine.length} wish${mine.length > 1 ? 'es' : ''} go? Private wishes cannot be brought back.`;
    if (!confirm(msg)) return;
    mine.forEach(l => Store.remove(l));
    S.letters = S.letters.filter(l => !(l.mine && !l.old)); S.threadsDirty = true;
    toast(Store.cloud ? 'Hidden from this sky. Use "Show hidden wishes" to bring them back.' : 'The sky is quiet again.');
    refresh();
  };

  // 2) "Show hidden wishes (N)"
  const showBtn = document.createElement('button');
  showBtn.id = 'btnShowHidden';
  hideBtn.after(showBtn);
  showBtn.onclick = () => {
    const n = hiddenIds().length; if (!n) return;
    localStorage.removeItem(HID);
    toast(`Bringing back ${n} hidden wish${n > 1 ? 'es' : ''}…`);
    setTimeout(() => location.reload(), 600);
  };
  function refresh() {
    const n = hiddenIds().length;
    showBtn.textContent = `Show hidden wishes (${n})`;
    showBtn.hidden = !Store.cloud || n === 0;
  }
  refresh();
  $('#btnMore').addEventListener('click', refresh);

  // 3) single star: clearer wording in the letter view
  const rel = $('#rRelease');
  new MutationObserver(() => {
    if (Store.cloud && !$('#reader').hidden && /Let this star go/.test(rel.textContent)) rel.textContent = 'Hide this star from my sky';
  }).observe($('#reader'), { attributes: true, attributeFilter: ['hidden'] });
  rel.addEventListener('click', () => setTimeout(refresh, 50));
})();
