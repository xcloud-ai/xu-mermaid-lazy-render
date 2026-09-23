/* XU Mermaid Lazy Render — 流程图懒加载：接管 window.mermaid.render，阅读模式与实时预览双模式生效. */
'use strict';

const obsidianApi = require('obsidian');
const { Plugin, Notice, Setting, PluginSettingTab, setIcon } = obsidianApi;

const PLUGIN_ID = 'mermaid-lazy-render';
const REPO_URL = 'https://github.com/xcloud-ai/xu-mermaid-lazy-render';

// ================================================================
//  i18n (Bilingual support)  中英双语
// ================================================================
const I18N = {
  zh: {
    cmd_render_all: '渲染当前笔记中所有流程图',
    cmd_render_visible: '渲染当前视口内的流程图',
    ph_render: '点击渲染流程图',
    ph_rendering: '正在渲染…',
    ph_auto: '滚动到此处自动渲染',
    ph_error: '渲染失败，点击重试',
    ph_mermaid_missing: 'Mermaid 未启用，请在 Obsidian 设置 → 编辑器 中开启 Mermaid',
    setting_title: 'XU Mermaid Lazy Render（流程图懒加载）',
    setting_header_desc: '接管 Mermaid 渲染，视口外的流程图延迟渲染，打开含大量图表的笔记不再卡顿。阅读模式与实时预览均生效。',
    setting_language: '界面语言',
    setting_language_desc: '选择设置面板的显示语言',
    lang_zh: '中文',
    lang_en: 'English',
    sec_general: '通用',
    setting_enabled: '启用懒加载',
    setting_enabled_desc: '关闭后恢复 Obsidian 原生渲染（所有流程图打开即渲染）。',
    setting_trigger: '渲染触发方式',
    setting_trigger_desc: '自动：滚动到视口附近时渲染；手动：点击占位符才渲染。',
    trigger_auto: '自动（滚动到视口）',
    trigger_click: '手动（点击渲染）',
    setting_root_margin: '预渲染边距',
    setting_root_margin_desc: '距离视口多少像素内开始渲染，越大越提前渲染。',
    setting_show_type: '占位符显示图表类型',
    setting_show_type_desc: '在占位符上显示流程图类型（如 flowchart / sequenceDiagram）。',
    setting_rerender_theme: '主题切换时重新渲染',
    setting_rerender_theme_desc: '切换明暗主题后，自动重新渲染已显示的流程图。',
    setting_docs: '使用文档',
    setting_docs_desc: '在 GitHub 查看完整使用说明',
    btn_github: 'GitHub',
    setting_reset: '恢复默认设置',
    setting_reset_desc: '将所有设置恢复为默认值（界面语言选择会被保留）',
    btn_reset: '重置',
    notice_reset: '设置已恢复为默认值',
    notice_rendered_all: '已渲染当前笔记中所有流程图',
    notice_no_mermaid: '当前笔记没有未渲染的流程图',
    notice_mermaid_missing: '未检测到 window.mermaid，懒加载未生效',
    lb_zoom_out: '缩小',
    lb_zoom_in: '放大',
    lb_fit: '适应屏幕',
    lb_close: '关闭 (Esc)',
    lb_open_tip: '点击看大图',
  },
  en: {
    cmd_render_all: 'Render all diagrams in current note',
    cmd_render_visible: 'Render diagrams in current viewport',
    ph_render: 'Click to render diagram',
    ph_rendering: 'Rendering\u2026',
    ph_auto: 'Scroll here to auto-render',
    ph_error: 'Render failed, click to retry',
    ph_mermaid_missing: 'Mermaid is disabled. Enable it in Settings \u2192 Editor.',
    setting_title: 'XU Mermaid Lazy Render',
    setting_header_desc: 'Intercepts Mermaid rendering so off-screen diagrams load on demand. Works in both Reading view and Live Preview.',
    setting_language: 'UI Language',
    setting_language_desc: 'Select the display language for settings panel',
    lang_zh: '\u4e2d\u6587',
    lang_en: 'English',
    sec_general: 'General',
    setting_enabled: 'Enable lazy loading',
    setting_enabled_desc: 'When off, restores Obsidian native rendering.',
    setting_trigger: 'Render trigger',
    setting_trigger_desc: 'Auto: render near viewport. Manual: click to render.',
    trigger_auto: 'Auto (near viewport)',
    trigger_click: 'Manual (click to render)',
    setting_root_margin: 'Pre-render margin',
    setting_root_margin_desc: 'Pixels from viewport to start rendering. Larger = earlier.',
    setting_show_type: 'Show diagram type on placeholder',
    setting_show_type_desc: 'Display the diagram type on the placeholder.',
    setting_rerender_theme: 'Re-render on theme change',
    setting_rerender_theme_desc: 'Auto re-render visible diagrams on light/dark theme switch.',
    setting_docs: 'Documentation',
    setting_docs_desc: 'View the full usage guide on GitHub',
    btn_github: 'GitHub',
    setting_reset: 'Reset to defaults',
    setting_reset_desc: 'Restore all settings to defaults (UI language preserved)',
    btn_reset: 'Reset',
    notice_reset: 'Settings reset to defaults',
    notice_rendered_all: 'Rendered all diagrams in current note',
    notice_no_mermaid: 'No unrendered diagrams in current note',
    notice_mermaid_missing: 'window.mermaid not found, lazy loading inactive',
    lb_zoom_out: 'Zoom out',
    lb_zoom_in: 'Zoom in',
    lb_fit: 'Fit to screen',
    lb_close: 'Close (Esc)',
    lb_open_tip: 'Click to view large',
  },
};

const DEFAULT_SETTINGS = {
  language: 'zh',
  enabled: true,
  trigger: 'auto',
  rootMargin: '200px',
  showType: true,
  rerenderOnThemeChange: true,
};

// ================================================================
//  工具函数
// ================================================================

function detectDiagramType(source) {
  const lines = String(source || '').split('\n');
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith('%%') || t.startsWith('---')) continue;
    const first = t.split(/\s+/)[0];
    if (first) return first;
  }
  return 'mermaid';
}

function sanitizeSvg(svg) {
  if (typeof svg !== 'string') return '';
  return svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
    .replace(/\son\w+\s*=\s*[^\s>]+/gi, '')
    .replace(/javascript:/gi, '');
}

let _idCounter = 0;
function nextRenderId() {
  _idCounter = (_idCounter + 1) % 1e9;
  return 'mlr-' + Date.now().toString(36) + '-' + _idCounter;
}

// ================================================================
//  插件主体
// ================================================================
class MermaidLazyRender extends Plugin {
  t(key, params) {
    const lang = this.settings ? this.settings.language : 'zh';
    const dict = I18N[lang] || I18N.zh;
    let text = dict[key] || key;
    if (params) {
      for (const k of Object.keys(params)) {
        text = text.replace(new RegExp('\\{' + k + '\\}', 'g'), params[k]);
      }
    }
    return text;
  }

  async onload() {
    await this.loadSettings();
    this.addSettingTab(new MermaidLazyRenderSettingTab(this.app, this));

    this._originalRender = null;
    this._pendingRenders = new Map(); // id -> { source, timestamp }
    this._activeIos = new Set(); // IntersectionObservers for cleanup
    this._lightbox = null;

    this.patchMermaid();
    this.startMutationObserver();

    // 点击已渲染流程图 → 全屏灯箱看大图
    this.registerDomEvent(document, 'click', (ev) => {
      if (!this.settings.enabled || !ev.target || !ev.target.closest) return;
      const box = ev.target.closest('.mlr-rendered');
      if (!box) return;
      const svg = box.querySelector('svg');
      if (svg) this.openLightbox(svg);
    });

    this.addCommand({
      id: 'render-all',
      name: this.t('cmd_render_all'),
      checkCallback: (checking) => {
        const active = this.app.workspace.getActiveFile();
        if (checking) return !!active;
        this.renderAllInActiveNote();
        return true;
      },
    });

    this.addCommand({
      id: 'render-visible',
      name: this.t('cmd_render_visible'),
      checkCallback: (checking) => {
        const active = this.app.workspace.getActiveFile();
        if (checking) return !!active;
        this.renderVisibleInActiveNote();
        return true;
      },
    });

    if (this.settings.rerenderOnThemeChange) {
      this.registerThemeChangeListener();
    }
  }

  onunload() {
    // 恢复原始 mermaid.render
    const w = typeof window !== 'undefined' ? window : globalThis;
    if (this._originalRender && w.mermaid) {
      w.mermaid.render = this._originalRender;
    }
    if (this._domObserver) { this._domObserver.disconnect(); this._domObserver = null; }
    for (const io of this._activeIos) { try { io.disconnect(); } catch {} }
    this._activeIos.clear();
    this._pendingRenders.clear();
    this.closeLightbox();
  }

  // ================================================================
  //  核心：接管 window.mermaid.render
  // ================================================================
  getMermaid() {
    const w = typeof window !== 'undefined' ? window : globalThis;
    return w && w.mermaid ? w.mermaid : null;
  }

  patchMermaid() {
    const mermaid = this.getMermaid();
    if (!mermaid || typeof mermaid.render !== 'function') {
      // Mermaid 未启用（Obsidian 1.13+ 默认关闭），延迟重试
      setTimeout(() => this.patchMermaid(), 1000);
      return;
    }
    if (this._originalRender) return; // 已 patch 过

    this._originalRender = mermaid.render.bind(mermaid);
    const self = this;

    mermaid.render = function lazyRender(id, text) {
      if (!self.settings || !self.settings.enabled) {
        // 懒加载关闭：走原生渲染
        return self._originalRender(id, text);
      }
      // 立即返回占位符 SVG，不做任何耗时解析/布局
      self._pendingRenders.set(id, { source: text, ts: Date.now() });
      const ph = '<svg class="mlr-lazy" data-mlr-id="' + id +
        '" xmlns="http://www.w3.org/2000/svg" style="min-height:60px;width:100%;display:block"></svg>';
      return Promise.resolve({ svg: ph, bindFunctions: function () {} });
    };

    console.log('[' + PLUGIN_ID + '] window.mermaid.render patched, lazy loading active');
  }

  // ================================================================
  //  DOM 监听：捕获占位符 SVG 并替换为懒加载 UI
  // ================================================================
  startMutationObserver() {
    if (typeof document === 'undefined') return;
    const self = this;

    // 先处理已存在的占位符
    this.processExistingPlaceholders();

    this._domObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          // 直接添加的占位符
          if (node.classList && node.classList.contains('mlr-lazy')) {
            self.handlePlaceholder(node);
          }
          // 子树中的占位符
          const inner = node.querySelectorAll ? node.querySelectorAll('.mlr-lazy') : [];
          inner.forEach((el) => self.handlePlaceholder(el));
        }
      }
    });

    this._domObserver.observe(document.body, { childList: true, subtree: true });
  }

  processExistingPlaceholders() {
    if (typeof document === 'undefined') return;
    const els = document.querySelectorAll('.mlr-lazy');
    els.forEach((el) => this.handlePlaceholder(el));
  }

  /** 将占位符 SVG 替换为懒加载 UI + IntersectionObserver */
  handlePlaceholder(svgEl) {
    const id = svgEl.getAttribute('data-mlr-id');
    const pending = this._pendingRenders.get(id);
    if (!pending) {
      // 没有待渲染数据（可能已清理），直接跳过
      return;
    }
    const source = pending.source;

    // 用 div 占位符替换 svg
    const placeholder = document.createElement('div');
    placeholder.className = 'mlr-placeholder';
    placeholder.setAttribute('data-mlr-id', id);

    const type = detectDiagramType(source);
    if (this.settings.showType) {
      const typeEl = document.createElement('div');
      typeEl.className = 'mlr-type';
      typeEl.textContent = 'Mermaid \u00b7 ' + type;
      placeholder.appendChild(typeEl);
    }

    const btn = document.createElement('button');
    btn.className = 'mlr-render-btn';
    btn.textContent = this.settings.trigger === 'click'
      ? this.t('ph_render')
      : this.t('ph_auto');
    btn.addEventListener('click', () => this.doRender(placeholder, id, source));
    placeholder.appendChild(btn);

    svgEl.parentNode.replaceChild(placeholder, svgEl);

    if (this.settings.trigger === 'auto') {
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            this.doRender(placeholder, id, source);
            io.disconnect();
            this._activeIos.delete(io);
            break;
          }
        }
      }, { rootMargin: this.settings.rootMargin || '200px', threshold: 0 });
      io.observe(placeholder);
      this._activeIos.add(io);
    }
  }

  /** 实际渲染流程图 */
  async doRender(container, id, source) {
    if (container.classList.contains('mlr-rendered')) return;
    container.classList.add('mlr-rendered', 'mlr-rendering');
    container.innerHTML = '<div class="mlr-loading">' + this.t('ph_rendering') + '</div>';

    try {
      const result = await this._originalRender(nextRenderId(), source);
      const svg = result && result.svg;
      container.classList.remove('mlr-rendering');
      container.innerHTML = sanitizeSvg(svg);
      // 悬停放大入口（点击事件由 document 委托统一打开灯箱）
      const zoomBtn = document.createElement('button');
      zoomBtn.className = 'mlr-zoom-btn clickable-icon';
      zoomBtn.setAttribute('aria-label', this.t('lb_open_tip'));
      zoomBtn.title = this.t('lb_open_tip');
      setIcon(zoomBtn, 'maximize');
      container.appendChild(zoomBtn);
      // 存储源码供主题切换重渲染
      container.setAttribute('data-mlr-source', this.encodeSource(source));
      this._pendingRenders.delete(id);
    } catch (err) {
      console.error('[' + PLUGIN_ID + '] render error:', err);
      container.classList.remove('mlr-rendering');
      container.classList.add('mlr-error');
      container.innerHTML = '<div style="cursor:pointer">' + this.t('ph_error') + '</div>';
      container.querySelector('div').addEventListener('click', () => {
        container.classList.remove('mlr-rendered', 'mlr-error');
        this.doRender(container, id, source);
      });
    }
  }

  encodeSource(source) {
    try { return btoa(unescape(encodeURIComponent(source))); } catch { return ''; }
  }
  decodeSource(b64) {
    try { return decodeURIComponent(escape(atob(b64))); } catch { return ''; }
  }

  // ================================================================
  //  主题切换监听
  // ================================================================
  registerThemeChangeListener() {
    if (typeof document === 'undefined' || !document.body) return;
    if (typeof MutationObserver === 'undefined') return;
    if (this._themeObserver) return;
    const body = document.body;
    if (!body.classList) return;
    let lastTheme = body.classList.contains('theme-dark') ? 'dark' : 'light';
    this._themeObserver = new MutationObserver(() => {
      const cur = body.classList.contains('theme-dark') ? 'dark' : 'light';
      if (cur !== lastTheme) {
        lastTheme = cur;
        this.rerenderAllVisible();
      }
    });
    this._themeObserver.observe(body, { attributes: true, attributeFilter: ['class'] });
    this.register(() => {
      if (this._themeObserver) { this._themeObserver.disconnect(); this._themeObserver = null; }
    });
  }

  rerenderAllVisible() {
    if (typeof document === 'undefined') return;
    const containers = document.querySelectorAll('.mlr-rendered[data-mlr-source]');
    containers.forEach((c) => {
      const b64 = c.getAttribute('data-mlr-source');
      if (!b64) return;
      const source = this.decodeSource(b64);
      if (source) this.doRender(c, c.getAttribute('data-mlr-id') || 'theme', source);
    });
  }

  // ================================================================
  //  命令：渲染全部 / 渲染可见
  // ================================================================
  renderAllInActiveNote() {
    if (typeof document === 'undefined') return;
    const placeholders = document.querySelectorAll('.mlr-placeholder');
    if (placeholders.length === 0) {
      new Notice(this.t('notice_no_mermaid'), 2500);
      return;
    }
    let count = 0;
    placeholders.forEach((p) => {
      if (!p.classList.contains('mlr-rendered')) {
        const btn = p.querySelector('.mlr-render-btn');
        if (btn) { btn.click(); count++; }
      }
    });
    if (count > 0) new Notice(this.t('notice_rendered_all'), 2500);
    else new Notice(this.t('notice_no_mermaid'), 2500);
  }

  renderVisibleInActiveNote() {
    if (typeof document === 'undefined') return;
    const placeholders = document.querySelectorAll('.mlr-placeholder');
    const vh = window.innerHeight;
    let count = 0;
    placeholders.forEach((p) => {
      const rect = p.getBoundingClientRect();
      if (rect.bottom >= 0 && rect.top <= vh && !p.classList.contains('mlr-rendered')) {
        const btn = p.querySelector('.mlr-render-btn');
        if (btn) { btn.click(); count++; }
      }
    });
    if (count === 0) new Notice(this.t('notice_no_mermaid'), 2500);
  }

  // ================================================================
  //  大图灯箱：全屏 + 拖动平移 + 滚轮缩放
  // ================================================================
  openLightbox(sourceSvg) {
    this.closeLightbox();
    const overlay = document.createElement('div');
    overlay.className = 'mlr-lightbox';
    const stage = overlay.createDiv({ cls: 'mlr-lightbox-stage' });
    const content = stage.createDiv({ cls: 'mlr-lightbox-content' });

    // 克隆 SVG，按 viewBox 还原原始矢量尺寸（放大不糊）
    const svg = sourceSvg.cloneNode(true);
    let vbW = sourceSvg.clientWidth || 900;
    let vbH = sourceSvg.clientHeight || 600;
    const vb = svg.getAttribute('viewBox');
    if (vb) {
      const p = vb.trim().split(/[\s,]+/).map(Number);
      if (p.length === 4 && p[2] > 0 && p[3] > 0) { vbW = p[2]; vbH = p[3]; }
    }
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.style.width = vbW + 'px';
    svg.style.height = vbH + 'px';
    svg.style.maxWidth = 'none';
    content.appendChild(svg);
    document.body.appendChild(overlay);
    // 先让灯箱进入显示状态，后续 clientWidth 才能测到真实尺寸
    overlay.classList.add('is-open');

    let scale = 1;
    let tx = 0;
    let ty = 0;
    let fitted = true;
    let pctEl = null;

    const apply = () => {
      content.style.transform = 'translate(' + tx + 'px, ' + ty + 'px) scale(' + scale + ')';
      pctEl.setText(Math.round(scale * 100) + '%');
    };
    const fit = () => {
      const sw = stage.clientWidth;
      const sh = stage.clientHeight;
      scale = Math.min(sw / vbW, sh / vbH, 1);
      tx = (sw - vbW * scale) / 2;
      ty = (sh - vbH * scale) / 2;
      fitted = true;
      apply();
    };
    const actual = () => {
      scale = 1;
      tx = (stage.clientWidth - vbW) / 2;
      ty = (stage.clientHeight - vbH) / 2;
      fitted = false;
      apply();
    };
    const zoomBy = (factor, cx, cy) => {
      const next = Math.min(10, Math.max(0.05, scale * factor));
      if (cx === undefined) { cx = stage.clientWidth / 2; cy = stage.clientHeight / 2; }
      tx = cx - (cx - tx) * (next / scale);
      ty = cy - (cy - ty) * (next / scale);
      scale = next;
      fitted = false;
      apply();
    };

    const close = () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      overlay.remove();
      if (this._lightbox === overlay) this._lightbox = null;
    };

    // 工具条
    const bar = overlay.createDiv({ cls: 'mlr-lightbox-bar' });
    const mkBtn = (icon, label, onClick) => {
      const b = bar.createEl('button', {
        cls: 'mlr-lightbox-btn clickable-icon',
        attr: { 'aria-label': label, title: label },
      });
      setIcon(b, icon);
      b.addEventListener('click', onClick);
      return b;
    };
    mkBtn('zoom-out', this.t('lb_zoom_out'), () => zoomBy(0.8));
    pctEl = bar.createSpan({ cls: 'mlr-lightbox-pct', text: '100%' });
    mkBtn('zoom-in', this.t('lb_zoom_in'), () => zoomBy(1.25));
    mkBtn('maximize', this.t('lb_fit'), fit);
    mkBtn('x', this.t('lb_close'), close);

    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const onResize = () => fit();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    this._lightbox = overlay;

    // 滚轮 / 触控板双指：以光标为中心缩放
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    // 拖动平移
    let downX = 0;
    let downY = 0;
    let startTx = 0;
    let startTy = 0;
    let moved = false;
    stage.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      stage.setPointerCapture(e.pointerId);
      downX = e.clientX;
      downY = e.clientY;
      startTx = tx;
      startTy = ty;
      moved = false;
      stage.classList.add('is-dragging');
      const onMove = (ev) => {
        const dx = ev.clientX - downX;
        const dy = ev.clientY - downY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
        tx = startTx + dx;
        ty = startTy + dy;
        apply();
      };
      const onUp = () => {
        stage.removeEventListener('pointermove', onMove);
        stage.classList.remove('is-dragging');
      };
      stage.addEventListener('pointermove', onMove);
      stage.addEventListener('pointerup', onUp, { once: true });
    });

    // 双击：适应屏幕 <-> 原始尺寸
    stage.addEventListener('dblclick', () => { if (fitted) actual(); else fit(); });
    // 单击空白处关闭（拖动产生的 click 不算）
    stage.addEventListener('click', (e) => { if (!moved && e.target === stage) close(); });

    fit();
  }

  closeLightbox() {
    if (this._lightbox) {
      this._lightbox.remove();
      this._lightbox = null;
    }
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, (await this.loadData()) || {});
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

// ================================================================
//  设置面板
// ================================================================
class MermaidLazyRenderSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  t(key) { return this.plugin.t(key); }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName(this.t('setting_title')).setHeading();
    containerEl.createDiv({ cls: 'mlr-hint', text: this.t('setting_header_desc') });

    new Setting(containerEl)
      .setName(this.t('setting_language'))
      .setDesc(this.t('setting_language_desc'))
      .addDropdown((dd) =>
        dd.addOption('zh', this.t('lang_zh'))
          .addOption('en', this.t('lang_en'))
          .setValue(this.plugin.settings.language)
          .onChange(async (v) => {
            this.plugin.settings.language = v;
            await this.plugin.saveSettings();
            this.display();
          }));

    containerEl.createEl('hr', { cls: 'mlr-divider' });
    new Setting(containerEl).setName(this.t('sec_general')).setHeading();

    new Setting(containerEl)
      .setName(this.t('setting_enabled'))
      .setDesc(this.t('setting_enabled_desc'))
      .addToggle((t) =>
        t.setValue(this.plugin.settings.enabled).onChange(async (v) => {
          this.plugin.settings.enabled = v;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName(this.t('setting_trigger'))
      .setDesc(this.t('setting_trigger_desc'))
      .addDropdown((dd) =>
        dd.addOption('auto', this.t('trigger_auto'))
          .addOption('click', this.t('trigger_click'))
          .setValue(this.plugin.settings.trigger)
          .onChange(async (v) => {
            this.plugin.settings.trigger = v;
            await this.plugin.saveSettings();
          }));

    new Setting(containerEl)
      .setName(this.t('setting_root_margin'))
      .setDesc(this.t('setting_root_margin_desc'))
      .addText((text) =>
        text.setValue(this.plugin.settings.rootMargin)
          .onChange(async (v) => {
            this.plugin.settings.rootMargin = v || '0px';
            await this.plugin.saveSettings();
          }));

    new Setting(containerEl)
      .setName(this.t('setting_show_type'))
      .setDesc(this.t('setting_show_type_desc'))
      .addToggle((t) =>
        t.setValue(this.plugin.settings.showType).onChange(async (v) => {
          this.plugin.settings.showType = v;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName(this.t('setting_rerender_theme'))
      .setDesc(this.t('setting_rerender_theme_desc'))
      .addToggle((t) =>
        t.setValue(this.plugin.settings.rerenderOnThemeChange).onChange(async (v) => {
          this.plugin.settings.rerenderOnThemeChange = v;
          await this.plugin.saveSettings();
        }));

    containerEl.createEl('hr', { cls: 'mlr-divider' });
    new Setting(containerEl)
      .setName(this.t('setting_docs'))
      .setDesc(this.t('setting_docs_desc'))
      .addButton((btn) =>
        btn.setButtonText(this.t('btn_github')).onClick(() => {
          window.open(REPO_URL, '_blank');
        }));

    containerEl.createEl('hr', { cls: 'mlr-divider' });
    new Setting(containerEl)
      .setName(this.t('setting_reset'))
      .setDesc(this.t('setting_reset_desc'))
      .addButton((btn) =>
        btn.setButtonText(this.t('btn_reset')).setWarning().onClick(async () => {
          const savedLang = this.plugin.settings.language;
          this.plugin.settings = Object.assign({}, DEFAULT_SETTINGS, { language: savedLang });
          await this.plugin.saveSettings();
          this.display();
          new Notice(this.t('notice_reset'), 2000);
        }));
  }
}

module.exports = MermaidLazyRender;
