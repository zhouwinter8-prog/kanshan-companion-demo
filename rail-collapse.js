(() => {
  const rail = document.querySelector('#guideRail');
  const shell = document.querySelector('.app-shell');
  if (!rail || !shell) return;

  const KEY = 'railCollapsed';
  const AVATAR = '/assets/kanshan/breath-kanshan-clear.png';
  let collapsed = localStorage.getItem(KEY) === 'true';

  // Collapse control inside the rail
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'rail-toggle';
  toggle.id = 'railToggle';
  toggle.title = '收起刘看山栏';
  toggle.setAttribute('aria-label', '收起刘看山栏');
  toggle.setAttribute('aria-expanded', 'true');
  toggle.setAttribute('aria-controls', 'guideRail');
  toggle.innerHTML = '<span aria-hidden="true">&#8249;</span>';
  rail.prepend(toggle);

  // Floating 刘看山 handle shown while the rail is collapsed
  const dock = document.createElement('button');
  dock.type = 'button';
  dock.className = 'rail-dock';
  dock.id = 'railDock';
  dock.title = '展开刘看山栏';
  dock.setAttribute('aria-label', '展开刘看山栏');
  dock.setAttribute('aria-expanded', 'false');
  dock.setAttribute('aria-controls', 'guideRail');
  dock.innerHTML = '<span class="rail-dock-face"><img src="' + AVATAR + '" alt="刘看山"></span>'
    + '<span class="rail-dock-copy"><b>刘看山</b><small>展开陪伴栏</small></span>'
    + '<span class="rail-dock-arrow" aria-hidden="true">&#8250;</span>';
  document.body.append(dock);

  // Keep the handle in sync with the character currently shown in the rail
  const face = dock.querySelector('img');
  const syncFace = () => {
    const current = document.querySelector('#guideCharacter');
    const src = current?.getAttribute('src');
    if (src && face.getAttribute('src') !== src) face.setAttribute('src', src);
  };

  // The pomodoro route hides the rail entirely; the handle must not appear there
  const syncDockVisibility = () => {
    document.body.classList.toggle('rail-dock-hidden', rail.classList.contains('hidden'));
  };

  const apply = (animate = true) => {
    document.body.classList.toggle('rail-collapsed', collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    dock.setAttribute('aria-expanded', String(!collapsed));
    syncDockVisibility();
    if (collapsed) syncFace();
    // Let canvas / layout-sensitive widgets re-measure the new content width
    const notify = () => window.dispatchEvent(new Event('resize'));
    animate ? setTimeout(notify, 300) : notify();
  };

  // Move focus to the control that replaces the one being hidden, so keyboard users
  // are not stranded. Pointer users must not get a lingering focus ring, so the
  // visible ring is limited to :focus-visible and mouse presses are blurred.
  const setCollapsed = (next, viaPointer = false) => {
    collapsed = next;
    localStorage.setItem(KEY, String(collapsed));
    apply();
    const target = collapsed ? dock : toggle;
    target.focus({ preventScroll: true });
    if (viaPointer) target.blur();
  };

  toggle.addEventListener('click', e => setCollapsed(true, e.detail > 0));
  dock.addEventListener('click', e => setCollapsed(false, e.detail > 0));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !collapsed && document.activeElement === toggle) setCollapsed(true);
  });

  new MutationObserver(() => { syncDockVisibility(); if (collapsed) syncFace(); })
    .observe(rail, { attributes: true, attributeFilter: ['class'] });
  const character = document.querySelector('#guideCharacter');
  if (character) new MutationObserver(() => { if (collapsed) syncFace(); })
    .observe(character, { attributes: true, attributeFilter: ['src'] });

  window.railCollapse = {
    collapse: () => setCollapsed(true),
    expand: () => setCollapsed(false),
    toggle: () => setCollapsed(!collapsed),
    get collapsed() { return collapsed; }
  };

  apply(false);
})();
