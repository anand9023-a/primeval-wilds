const STORAGE_KEY = 'primeval_hud_layout_v1';

export function initHudEditor({ onToast }) {
  const hudEditBtn = document.getElementById('hudEditBtn');
  const editorBar = document.getElementById('hudEditorBar');
  const selectedLabel = document.getElementById('selectedHudLabel');
  const sizeSlider = document.getElementById('hudSizeSlider');
  const opacitySlider = document.getElementById('hudOpacitySlider');
  const resetBtn = document.getElementById('hudResetBtn');
  const saveBtn = document.getElementById('hudSaveBtn');

  const items = Array.from(document.querySelectorAll('[data-hud-id]'));
  let layout = loadLayout();
  let editing = false;
  let selectedEl = null;
  let dragState = null;

  applyLayout();

  function loadLayout() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function applyLayout() {
    for (const el of items) {
      const id = el.dataset.hudId;
      const cfg = layout[id];
      if (!cfg) {
        el.style.left = '';
        el.style.top = '';
        el.style.right = '';
        el.style.bottom = '';
        el.style.transform = '';
        el.style.opacity = '';
        continue;
      }
      if (typeof cfg.x === 'number' && typeof cfg.y === 'number') {
        el.style.left = `${cfg.x}px`;
        el.style.top = `${cfg.y}px`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
      }
      const scale = typeof cfg.scale === 'number' ? cfg.scale : 1;
      const opacity = typeof cfg.opacity === 'number' ? cfg.opacity : 1;
      el.style.transform = `scale(${scale})`;
      el.style.opacity = String(opacity);
    }
  }

  function selectElement(el) {
    items.forEach((n) => n.classList.remove('hud-selected'));
    selectedEl = el;
    if (!el) {
      selectedLabel.textContent = 'None';
      return;
    }
    el.classList.add('hud-selected');
    selectedLabel.textContent = el.dataset.hudLabel || el.dataset.hudId;
    const cfg = layout[el.dataset.hudId] || {};
    sizeSlider.value = String(cfg.scale ?? 1);
    opacitySlider.value = String(cfg.opacity ?? 1);
  }

  function setEditing(active) {
    editing = active;
    document.body.classList.toggle('hud-editing', editing);
    editorBar.classList.toggle('hidden', !editing);
    if (!editing) {
      selectElement(null);
      dragState = null;
    } else if (items[0]) {
      selectElement(items[0]);
    }
  }

  hudEditBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setEditing(!editing);
  });

  sizeSlider.addEventListener('input', () => {
    if (!selectedEl) return;
    const id = selectedEl.dataset.hudId;
    const scale = Number(sizeSlider.value);
    layout[id] = { ...(layout[id] || {}), scale };
    applyLayout();
  });

  opacitySlider.addEventListener('input', () => {
    if (!selectedEl) return;
    const id = selectedEl.dataset.hudId;
    const opacity = Number(opacitySlider.value);
    layout[id] = { ...(layout[id] || {}), opacity };
    applyLayout();
  });

  resetBtn.addEventListener('click', () => {
    layout = {};
    localStorage.removeItem(STORAGE_KEY);
    applyLayout();
    sizeSlider.value = '1';
    opacitySlider.value = '1';
    onToast('HUD layout reset to default');
  });

  saveBtn.addEventListener('click', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
    setEditing(false);
    onToast('HUD layout saved!');
  });

  for (const el of items) {
    el.addEventListener('pointerdown', (e) => {
      if (!editing) return;
      e.preventDefault();
      e.stopPropagation();
      selectElement(el);
      const rect = el.getBoundingClientRect();
      dragState = {
        el,
        id: el.dataset.hudId,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
      };
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (!editing || !dragState || dragState.el !== el) return;
      e.preventDefault();
      e.stopPropagation();
      const maxX = Math.max(0, window.innerWidth - el.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - el.offsetHeight);
      const x = Math.min(maxX, Math.max(0, e.clientX - dragState.offsetX));
      const y = Math.min(maxY, Math.max(0, e.clientY - dragState.offsetY));
      layout[dragState.id] = {
        ...(layout[dragState.id] || {}),
        x,
        y,
      };
      applyLayout();
    });

    el.addEventListener('pointerup', (e) => {
      if (!editing || !dragState || dragState.el !== el) return;
      e.stopPropagation();
      dragState = null;
    });
  }

  return {
    isEditing: () => editing,
  };
}
