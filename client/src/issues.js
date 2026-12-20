// The issues sheet: what the island is dealing with, as ontology.monster reads it once a day from the last ninety days
// of what its sources said. Each issue lists the claims it rests on, with the source to check each against. A claim
// with a point on the map can be flown to; most have none, which is why they are listed here and not only drawn.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = (u) => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/.test(u) ? u : '#');
const day = (d) => { const t = d ? new Date(d) : null; return t && !isNaN(t) ? t.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : ''; };

export function createIssues({ el, linkEl, from, onShow = () => {} }) {
  const body = el.querySelector('.issues-body');
  const open = () => el.classList.remove('hidden');
  const close = () => el.classList.add('hidden');
  linkEl.addEventListener('click', open);
  el.querySelector('.close').addEventListener('click', close);
  el.addEventListener('click', (e) => { if (e.target === el) close(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  body.addEventListener('click', (e) => { const b = e.target.closest('[data-fact]'); if (b) { close(); onShow(`fact:${b.dataset.fact}`); } });

  function set(list, read) {
    linkEl.hidden = !list.length;
    linkEl.textContent = `issues · ${list.length}`;
    body.innerHTML = `
      <p class="about-lede">${list.length} standing matters, as a model grouped them${read ? ` on ${esc(day(read))}` : ''} from what the island's sources said in the last ninety days. Each claim means "this source said this"; follow it to check.</p>
      ${list.map((x) => `
        <h3>${esc(x.title)}</h3>
        <p>${esc(x.summary)}</p>
        <ul class="issue-facts">${x.facts.slice(0, 12).map((f) => `
          <li><a href="${safe(f.url)}" target="_blank" rel="noopener">${esc(f.headline || f.claim)}</a>
            <span class="when">${esc([day(f.at || f.published), f.source].filter(Boolean).join(' · '))}</span>
            ${f.lat != null ? `<button data-fact="${esc(f.id)}" title="show on the island">◍</button>` : ''}</li>`).join('')}
        </ul>${x.facts.length > 12 ? `<p class="when">and ${x.facts.length - 12} more</p>` : ''}`).join('')}
      <p class="when">Read by <a href="${safe(from)}" target="_blank" rel="noopener">ontology.monster</a>, which collects the island's news, sightings and photographs for this page.</p>`;
  }
  return { set, open, close };
}
