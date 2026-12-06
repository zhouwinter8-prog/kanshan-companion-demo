(() => {
  const colors = ['#65ceff', '#a892ff', '#64e5c5', '#ffc184', '#f58cca', '#8eaaff', '#d0df85', '#85e0ff'];
  const defaultView = { yaw: 0, pitch: 0, zoom: 1 };

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  window.mountKnowledgeMap = function (host, { title, description, branches, path = [], view, openBranch, goTo, sourceCount = 0 }) {
    if (!host || !branches.length) return;
    const toolbar = element('div', 'knowledge-map-toolbar');
    const hint = element('p', 'knowledge-map-hint', '拖动旋转 · 点亮节点查看方向');
    const controls = element('div', 'knowledge-map-controls');
    const stage = element('div', 'knowledge-map-stage');
    const canvas = element('canvas', 'knowledge-map-canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const details = element('div', 'knowledge-map-detail');
    const detailTitle = element('b', '', title);
    const detailBody = element('p', '', description);
    details.append(detailTitle, detailBody);
    if (sourceCount) {
      const referenceLink = element('a', 'knowledge-map-reference-link', `查看当前页的 ${sourceCount} 条知乎参考资料 ↓`);
      referenceLink.href = '#topic-references';
      details.append(referenceLink);
    }
    const trail = element('nav', 'knowledge-map-trail');
    trail.setAttribute('aria-label', '星图探索路径');
    path.forEach(({ label, depth }) => {
      const link = element('button', '', label);
      link.type = 'button';
      link.addEventListener('click', () => goTo(depth));
      trail.append(link, element('span', '', '›'));
    });
    const current = element('span', 'knowledge-map-current', title);
    current.setAttribute('aria-current', 'page');
    trail.append(current);

    toolbar.append(hint, controls);
    stage.append(canvas);
    host.append(trail, toolbar, stage, details);
    const widget = host.closest('.knowledge-map-widget');
    widget.classList.add('map-mounted');
    widget.querySelector('details').open = false;
    const root = element('div', 'knowledge-map-center');
    root.append(element('span', 'knowledge-map-center-dot'), element('strong', '', title));
    stage.append(root);
    if (path.length) {
      const parent = path.at(-1);
      const back = element('button', 'knowledge-map-parent', `‹ ${parent.label}`);
      back.type = 'button';
      back.title = `返回 ${parent.label}`;
      back.addEventListener('click', () => goTo(parent.depth));
      stage.append(back);
    }
    const nodes = branches.map((branch, index) => {
      const button = element('button', 'knowledge-map-node');
      const color = colors[index % colors.length];
      button.type = 'button';
      button.title = branch.title;
      if (branch.explored) {
        button.classList.add('is-explored');
        button.setAttribute('aria-label', `${branch.title}（已探索）`);
      }
      button.style.setProperty('--node-color', color);
      button.append(element('span', 'knowledge-map-node-dot'), element('span', 'knowledge-map-node-label', branch.title));
      const showDetails = () => {
        detailTitle.textContent = branch.title;
        detailBody.textContent = branch.description || branch.desc || '';
        details.style.setProperty('--detail-color', color);
      };
      button.addEventListener('focus', showDetails);
      button.addEventListener('pointerenter', showDetails);
      button.addEventListener('click', () => openBranch(branch.title));
      stage.append(button);
      const angle = -Math.PI / 2 + Math.PI / branches.length + index * 2 * Math.PI / branches.length;
      return { button, color, x: Math.cos(angle), y: Math.sin(angle) * 0.78, z: Math.cos(angle * 2) * 0.21 };
    });

    function updateZoom(factor) {
      view.zoom = Math.min(1.42, Math.max(0.72, view.zoom * factor));
      draw();
    }
    for (const [label, accessibleLabel, action] of [
      ['−', '缩小星图', () => updateZoom(0.88)],
      ['+', '放大星图', () => updateZoom(1.13)],
      ['重置视角', '重置星图视角', () => { Object.assign(view, defaultView); draw(); }]
    ]) {
      const button = element('button', '', label);
      button.type = 'button';
      button.setAttribute('aria-label', accessibleLabel);
      button.addEventListener('click', action);
      controls.append(button);
    }

    let width = 0, height = 0;
    function draw() {
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);
      const cx = width / 2, cy = height / 2;
      const radius = Math.min(width * 0.32, height * 0.37) * view.zoom;
      ctx.fillStyle = '#bad9ff';
      for (let i = 0; i < 68; i++) {
        ctx.globalAlpha = 0.07 + (i % 7) * 0.021;
        ctx.beginPath();
        ctx.arc(((i * 137.508) % 360) * width / 360, ((i * 73.19) % 360) * height / 360, i % 5 === 0 ? 1.2 : 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.setLineDash([3, 7]);
      ctx.strokeStyle = '#8ab7eb25';
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * 0.97, radius * 0.77, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (path.length) {
        const parentX = width * 0.13, parentY = height * 0.14;
        ctx.strokeStyle = '#88bde480';
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(parentX, parentY);
        ctx.lineTo(cx, cy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const cyaw = Math.cos(view.yaw), syaw = Math.sin(view.yaw);
      const cpitch = Math.cos(view.pitch), spitch = Math.sin(view.pitch);
      const projected = nodes.map(node => {
        const x = node.x * cyaw - node.z * syaw;
        const rotatedZ = node.x * syaw + node.z * cyaw;
        const y = node.y * cpitch - rotatedZ * spitch;
        const z = node.y * spitch + rotatedZ * cpitch;
        const size = 3.5 / (3.5 - z);
        return { ...node, z, x: cx + x * radius * size, y: cy + y * radius * size };
      }).sort((a, b) => a.z - b.z);
      projected.forEach(({ button, color, x, y }, index) => {
        ctx.strokeStyle = color + '65';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(x, y);
        ctx.stroke();
        button.style.left = `${Math.min(width - 48, Math.max(48, x))}px`;
        button.style.top = `${Math.min(height - 52, Math.max(18, y))}px`;
        button.style.zIndex = index + 1;
      });
    }

    function resize() {
      width = stage.clientWidth;
      height = stage.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    }
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    const removalObserver = new MutationObserver(() => {
      if (!stage.isConnected) { resizeObserver.disconnect(); removalObserver.disconnect(); }
    });
    removalObserver.observe(host.closest('#app'), { childList: true });
    resize();

    let drag;
    stage.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.target.closest('button')) return;
      stage.setPointerCapture(event.pointerId);
      stage.classList.add('is-dragging');
      drag = { x: event.clientX, y: event.clientY, id: event.pointerId };
    });
    stage.addEventListener('pointermove', event => {
      if (event.pointerId !== drag?.id) return;
      view.yaw += (event.clientX - drag.x) * 0.008;
      view.pitch = Math.max(-0.85, Math.min(0.85, view.pitch + (event.clientY - drag.y) * 0.008));
      drag.x = event.clientX;
      drag.y = event.clientY;
      draw();
    });
    for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      stage.addEventListener(eventName, () => { drag = undefined; stage.classList.remove('is-dragging'); });
    }
  };
})();
