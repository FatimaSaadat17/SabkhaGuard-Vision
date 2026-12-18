// Motion across the site, after the team's reference: smooth scrolling, headings that
// rise word by word, blocks that ease in as they arrive, a header that steps aside while
// reading down, and photographs that drift with the scroll. Nothing here hides content
// for good: every state ends fully visible, and with reduced motion none of it runs.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const root = document.documentElement;
const header = document.querySelector('.site-header');
const story = document.querySelector('[data-page="story"]');
const descent = document.querySelector('.descent');
const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => 1 - (1 - value) ** 3;

// 1. Smooth scrolling. Maps, 3D views, the guide, dialogs, menus and wide tables keep
// their own wheel and drag.
let lenis = null;
if (!calm && fine && typeof globalThis.Lenis === 'function') {
  lenis = new globalThis.Lenis({
    lerp: .11,
    prevent: node => Boolean(node.closest?.('.map3d, .journey-scene, .water-scene, .guide-drawer, dialog, .table-scroll, #site-nav')),
  });
  const frame = time => {
    const locked = document.body.classList.contains('guide-locked') || Boolean(document.querySelector('dialog[open]'));
    if (locked && !lenis.isStopped) lenis.stop();
    else if (!locked && lenis.isStopped) lenis.start();
    lenis.raf(time);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // dashboard.js changes view and jumps to anchors at once. Keep the smoothing in step.
  addEventListener('hashchange', () => requestAnimationFrame(() => {
    // The previous page can be much shorter. Refresh before clamping the new scroll position.
    lenis.resize();
    lenis.scrollTo(scrollY, { immediate: true, force: true });
  }));
  // Chapter links on the island glide to their stop instead of jumping.
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href^="#"]');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const stop = document.getElementById(link.hash.slice(1));
    if (!stop?.closest('.descent') || story.hidden) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    lenis.scrollTo(stop, { offset: -parseFloat(getComputedStyle(stop).scrollMarginTop) || 0, duration: 1.6 });
  }, true);
}

// 2. The header steps aside while reading down and returns on the way up. On the
// island it stays put; below the island it takes a backing so it reads on light pages.
let lastY = scrollY;
function tuck() {
  const y = scrollY;
  const onStory = document.body.dataset.view === 'story';
  const pastIsland = onStory && descent.getBoundingClientRect().bottom < header.offsetHeight;
  header.classList.toggle('past-island', pastIsland);
  const menuOpen = Boolean(header.querySelector('details[open], .open')) || header.contains(document.activeElement);
  if ((onStory && !pastIsland) || y < 140 || menuOpen) header.classList.remove('tucked');
  else if (y > lastY + 6) header.classList.add('tucked');
  else if (y < lastY - 6) header.classList.remove('tucked');
  if (Math.abs(y - lastY) > 6) lastY = y;
}
header.addEventListener('focusin', () => header.classList.remove('tucked'));

if (!calm) {
  root.classList.add('js-motion');

  // 3. Headings rise word by word. Elements inside a heading, such as a count that
  // another script updates, move as one word and keep their identity.
  function split(heading) {
    let index = 0;
    const word = content => {
      const outer = document.createElement('span');
      const inner = document.createElement('span');
      outer.className = 'w';
      outer.style.setProperty('--i', index++);
      inner.append(content);
      outer.append(inner);
      return outer;
    };
    for (const node of [...heading.childNodes]) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (!node.data.trim()) continue;
        // Keep the complete phrase available when the language changes.
        const group = document.createElement('span');
        group.dataset.original = '';
        group.style.display = 'contents';
        node.replaceWith(group);
        const render = () => {
          const parts = window.sabkhaLocale.text(node.data).split(/(\s+)/);
          group.replaceChildren(...parts.map(part => part.trim() ? word(part) : part));
        };
        render();
        window.addEventListener('sabkha:language', () => { index = 0; render(); });
      } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName !== 'BR') {
        const holder = word('');
        node.replaceWith(holder);
        holder.firstChild.append(node);
      }
    }
  }
  const headings = [...document.querySelectorAll('main h2')].filter(heading => !heading.closest('.descent'));
  headings.forEach(split);
  // The way on: wrap the step's words so they can rise like the headings.
  for (const band of document.querySelectorAll('.continue')) {
    const words = [...band.childNodes].filter(node => node.nodeType === Node.TEXT_NODE && node.data.trim());
    if (!words.length) continue;
    const line = document.createElement('span');
    line.className = 'next-line';
    words[0].before(line);
    line.append(...words);
    split(line);
    headings.push(line);
  }

  // 4. Blocks ease in as they arrive, a beat after their neighbours.
  const blocks = [
    '.section-head > :not(h2)', '.evidence-intro > p', '.problem-lead > p', '.observations article > :not(h2)',
    '.farm-plan-stages > li', '.visit-checks > li', '.reality > div', '.kpis > div', '.chart-grid > figure', '.chart-pair > *',
    '.later-list > article', '.farm-list', '.farm-terrain', '.farm-facts', '.map-stage', '.salt-scale', '.lab-controls', '.lab-result',
    '.eco-risks > figure', '.honest-note', '.before-trying', '.scene-copy', '.two-col > section', '.three-col > section',
    '.compare > div', '.topics', '.salt-cycle > li', '.wx-action-bar', '.alloc-controls > section', '.journey-body > *',
    '.blend-intro .eco-figure', '.farm-plan-details', '.reality-block > h3', '.visit > h3', '.later-section > h2',
    '.directory > *', '.continue > span:not(.next-line)', '.continue > i',
    '.home-salt-copy > :not(h2)', '.home-cycle > li', '.home-tools-head > :not(h2)', '.home-cards > a', '.home-tech-copy > :not(h2)',
    '.home-scan', '.home-figures > div', '.home-shortlist > *', '.home-compare > div', '.home-honest',
  ].join(', ');
  const risers = [...document.querySelectorAll(blocks)].filter(element => !element.closest('.descent'));
  for (const element of risers) {
    const neighbours = [...element.parentElement.children].filter(child => risers.includes(child));
    element.style.setProperty('--d', Math.min(neighbours.indexOf(element), 5) * 80 + 'ms');
    element.classList.add('rise');
  }

  // Elements animate each time their view opens, and stay put while it is open.
  const watcher = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) target.classList.add('in');
      else if (target.closest('[data-page]')?.hidden) target.classList.remove('in');
    }
  }, { rootMargin: '0px 0px -6% 0px' });
  [...risers, ...headings].forEach(element => watcher.observe(element));
}

// 5. Photographs drift with the scroll, the satellite picture is read by a scan line
// as it passes, and the name in the footer rises into place.
const drifters = [...document.querySelectorAll('.continue, .home-salt')];
const scan = document.querySelector('.home-scan');
const footer = document.querySelector('.end');
const wordmark = footer?.querySelector('.wordmark');
function drift() {
  for (const band of drifters) {
    const box = band.getBoundingClientRect();
    if (!box.height || box.bottom < 0 || box.top > innerHeight) continue;
    band.style.setProperty('--shift', ((box.top + box.height / 2 - innerHeight / 2) / innerHeight).toFixed(3));
  }
  if (scan) {
    const box = scan.getBoundingClientRect();
    if (box.height && box.bottom > 0 && box.top < innerHeight) {
      scan.style.setProperty('--scan', ease(clamp((innerHeight * .92 - box.top) / (innerHeight * .78))).toFixed(4));
    }
  }
  if (wordmark) {
    const box = footer.getBoundingClientRect();
    const shown = ease(clamp((innerHeight - box.top) / Math.max(1, box.height)));
    wordmark.style.setProperty('--rise', ((1 - shown) * 46).toFixed(1) + '%');
  }
}

let pending = false;
function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    tuck();
    if (!calm) drift();
  });
}
addEventListener('scroll', schedule, { passive: true });
addEventListener('resize', schedule);
addEventListener('hashchange', () => { header.classList.remove('tucked'); lastY = scrollY; schedule(); });
schedule();
