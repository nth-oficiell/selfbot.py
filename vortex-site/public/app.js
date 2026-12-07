'use strict';

(function () {
  const COMMANDS = Array.isArray(window.COMMANDS) ? window.COMMANDS : [];
  const MODULES = Array.isArray(window.MODULES) ? window.MODULES : [];

  const DETAILS = {
    moderation: {
      blurb: 'Sanctions, historique paginé, verrous de salon et purge ciblée.',
      icon: '<path d="M3 21h10"/><path d="M8.5 17.5L15 11"/><path d="M13 4.5l6.5 6.5"/><path d="M15.5 3l5.5 5.5-2.5 2.5L13 5.5z"/>',
    },
    security: {
      blurb: 'Anti-raid, anti-spam, anti-invite, raidmode et contrôles vérifiables.',
      icon: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-4.5"/>',
    },
    tickets: {
      blurb: 'Panneau, claim, transcription HTML et statistiques de support.',
      icon: '<path d="M4 9V7h16v2a3 3 0 000 6v2H4v-2a3 3 0 000-6z"/><path d="M12 7.5v1.5M12 11v2M12 15v1.5"/>',
    },
    administration: {
      blurb: 'Setup guidé, configuration clé par clé, sauvegardes et giveaways.',
      icon: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="7" cy="17" r="2"/>',
    },
    automation: {
      blurb: 'Bienvenue, rôles par boutons, réponses automatiques et planifications.',
      icon: '<path d="M13 2L4 13h6l-1 9 9-11h-6z"/>',
    },
    utilities: {
      blurb: "Aide filtrable, fiches détaillées et diagnostic de latence.",
      icon: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 113.5 2.3c-.7.4-1 .9-1 1.7"/><circle cx="12" cy="17" r="0.7" fill="currentColor" stroke="none"/>',
    },
  };

  const grid = document.getElementById('module-grid');
  const commandGrid = document.getElementById('command-grid');
  const chips = document.getElementById('chips');
  const countLabel = document.getElementById('count');
  const empty = document.getElementById('empty');
  const search = document.getElementById('q');
  const nav = document.getElementById('nav');
  const toast = document.getElementById('toast');

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[ch]);
  }

  function normalize(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function countOf(id) {
    return COMMANDS.filter((c) => c.category === id).length;
  }

  /* ---------- Modules ---------- */

  if (grid) {
    grid.innerHTML = MODULES.map((mod) => {
      const details = DETAILS[mod.id] || { blurb: '', icon: '' };
      const names = COMMANDS.filter((c) => c.category === mod.id).slice(0, 4);
      const tags = names.map((c) => `<span class="tag">+${escapeHtml(c.name)}</span>`);
      if (countOf(mod.id) > names.length) {
        tags.push(`<span class="tag">+${countOf(mod.id) - names.length}</span>`);
      }
      return `
        <article class="module rise">
          <div class="module-top">
            <span class="module-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${details.icon}</svg></span>
            <span class="module-count">${countOf(mod.id)} cmds</span>
          </div>
          <h3>${escapeHtml(mod.label)}</h3>
          <p>${escapeHtml(details.blurb)}</p>
          <div class="module-tags">${tags.join('')}</div>
        </article>`;
    }).join('');
  }

  /* ---------- Commandes ---------- */

  let activeCategory = 'all';
  let query = '';

  const CATEGORY_LABELS = {};
  MODULES.forEach((m) => { CATEGORY_LABELS[m.id] = m.label; });

  function renderChips() {
    if (!chips) return;
    const all = `<button class="chip" type="button" data-cat="all" aria-pressed="true">Toutes <span class="n">${COMMANDS.length}</span></button>`;
    const rest = MODULES.map((m) => {
      const n = countOf(m.id);
      return `<button class="chip" type="button" data-cat="${escapeHtml(m.id)}" aria-pressed="false">${escapeHtml(m.label)} <span class="n">${n}</span></button>`;
    });
    chips.innerHTML = all + rest.join('');
  }

  function copyValue(command) {
    const usage = String(command.usage || '').trim();
    return usage.startsWith('+') ? usage : `+${usage}`;
  }

  function matches(command) {
    if (activeCategory !== 'all' && command.category !== activeCategory) return false;
    if (!query) return true;
    const haystack = normalize([
      command.name,
      command.description,
      command.usage,
      CATEGORY_LABELS[command.category] || '',
    ].join(' '));
    return query.split(/\s+/).every((token) => haystack.includes(token));
  }

  function renderCommands() {
    if (!commandGrid) return;
    const list = COMMANDS.filter(matches);
    commandGrid.innerHTML = list.map((c) => `
      <button class="cmd" type="button" data-copy="${escapeHtml(copyValue(c))}" aria-label="Copier ${escapeHtml(copyValue(c))}" title="Copier l'usage">
        <span class="cmd-head">
          <span class="cmd-name"><span class="p">+</span>${escapeHtml(c.name)}</span>
          <span class="cmd-cat">${escapeHtml(CATEGORY_LABELS[c.category] || c.category)}</span>
        </span>
        <span class="cmd-desc">${escapeHtml(c.description)}</span>
        <span class="cmd-usage">${escapeHtml(c.usage)}</span>
      </button>`).join('');

    if (empty) empty.hidden = list.length > 0;
    if (countLabel) {
      countLabel.textContent = list.length === 1 ? '1 commande' : `${list.length} commandes`;
    }
  }

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove('show'), 2200);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy') ? resolve() : reject(new Error('copy failed'));
      } catch (error) {
        reject(error);
      } finally {
        document.body.removeChild(area);
      }
    });
  }

  if (chips) {
    chips.addEventListener('click', (event) => {
      const button = event.target.closest('.chip');
      if (!button) return;
      activeCategory = button.dataset.cat || 'all';
      chips.querySelectorAll('.chip').forEach((chip) => {
        chip.setAttribute('aria-pressed', String(chip === button));
      });
      renderCommands();
    });
  }

  if (search) {
    search.addEventListener('input', () => {
      query = normalize(search.value);
      renderCommands();
    });
    search.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        search.value = '';
        query = '';
        renderCommands();
        search.blur();
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      event.preventDefault();
      search.focus();
    });
  }

  if (commandGrid) {
    commandGrid.addEventListener('click', (event) => {
      const card = event.target.closest('[data-copy]');
      if (!card) return;
      copyText(card.dataset.copy)
        .then(() => showToast(`« ${card.dataset.copy} » copié`))
        .catch(() => showToast('Copie impossible — sélectionne le texte à la main'));
    });
  }

  /* ---------- Navigation et apparition ---------- */

  function onScroll() {
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 8);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const targets = document.querySelectorAll('.rise');
  if (reduce || !('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('in'));
  } else {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    targets.forEach((el) => observer.observe(el));
  }

  renderChips();
  renderCommands();
})();
