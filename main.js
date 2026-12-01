/* XU Mermaid Lazy Render 1.2.1 — 阅读视图 Mermaid 懒加载（Obsidian 1.15+） */
'use strict';

const obsidianApi = require('obsidian');
const { Plugin, Notice, Setting, PluginSettingTab, setIcon, MarkdownRenderChild } = obsidianApi;

const PLUGIN_ID = 'mermaid-lazy-render';
const REPO_URL = 'https://github.com/xcloud-ai/xu-mermaid-lazy-render';

// 必须小于 Obsidian 内置 mermaid post processor 的 sortOrder（默认 0），
// 才能在其之前把 code.language-mermaid 换成占位块。
const POSTPROCESSOR_PRIORITY = -100;
const DEFAULT_ROOT_MARGIN = '200px';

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
    ph_engine_missing: '未找到 Mermaid 渲染引擎（需 Obsidian 1.15 及以上）',
    setting_title: 'XU Mermaid Lazy Render（流程图懒加载）',
    setting_header_desc: '在阅读视图中接管 Mermaid 渲染，视口外的流程图延迟渲染。实时预览由 Obsidian 原生渲染，本插件不干预。',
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
    ph_engine_missing: 'Mermaid renderer unavailable (requires Obsidian 1.15+)',
    setting_title: 'XU Mermaid Lazy Render',
    setting_header_desc: 'Takes over Mermaid rendering in Reading view so off-screen diagrams load on demand. Live Preview keeps native rendering and is not affected.',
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
  rootMargin: DEFAULT_ROOT_MARGIN,
  showType: true,
  rerenderOnThemeChange: true,
};

// ================================================================
//  工具函数
// ================================================================

function normalizeSettings(raw) {
  const s = Object.assign({}, DEFAULT_SETTINGS);
  if (!raw || typeof raw !== 'object') return s;
  if (raw.language === 'zh' || raw.language === 'en') s.language = raw.language;
  if (typeof raw.enabled === 'boolean') s.enabled = raw.enabled;
  if (raw.trigger === 'auto' || raw.trigger === 'click') s.trigger = raw.trigger;
  if (typeof raw.rootMargin === 'string' && raw.rootMargin.trim()) {
    s.rootMargin = raw.rootMargin.trim();
  }
  if (typeof raw.showType === 'boolean') s.showType = raw.showType;
  if (typeof raw.rerenderOnThemeChange === 'boolean') {
    s.rerenderOnThemeChange = raw.rerenderOnThemeChange;
  }
  return s;
}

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

function encodeSource(source) {
  try { return btoa(unescape(encodeURIComponent(source))); } catch { return ''; }
}

function decodeSource(b64) {
  try { return decodeURIComponent(escape(atob(b64))); } catch { return ''; }
}

let _idCounter = 0;
function nextRenderId() {
  _idCounter = (_idCounter + 1) % 1e9;
  return 'mlr-' + Date.now().toString(36) + '-' + _idCounter;
}

// ================================================================
//  单个流程图块（占位 / 渲染 / 生命周期）
// ================================================================
class MermaidLazyBlock extends MarkdownRenderChild {
  constructor(containerEl, plugin, id, source) {
    super(containerEl);
    this.plugin = plugin;
    this.id = id;
    this.source = source;
    this.state = 'idle'; // idle | rendering | done | error | closed
    this.box = null;
    this._active = true;

    containerEl.classList.add('mlr-block');
    containerEl.setAttribute('data-mlr-id', id);
    containerEl.setAttribute('data-mlr-source', encodeSource(source));
  }

  onload() {
    this.plugin.registerBlock(this);
    this.mountPlaceholder();
    this.plugin.observeBlock(this);
  }

  onunload() {
    this._active = false;
    this.state = 'closed';
    this.plugin.unobserveBlock(this);
    this.plugin.unregisterBlock(this);
    this.source = '';
  }

  mountPlaceholder() {
    const el = this.containerEl;
    el.empty();
    const box = el.createDiv({ cls: 'mlr-placeholder' });
    this.box = box;

    if (this.plugin.settings.showType) {
      box.createDiv({ cls: 'mlr-type', text: 'Mermaid \u00b7 ' + detectDiagramType(this.source) });
    }

    const btn = box.createEl('button', { cls: 'mlr-render-btn' });
    btn.type = 'button';
    btn.textContent = this.plugin.settings.trigger === 'click'
      ? this.plugin.t('ph_render')
      : this.plugin.t('ph_auto');
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this._active) this.render();
    });

    // 占位块整体可点：自动模式下也允许手动提前渲染
    box.addEventListener('click', () => {
      if (!this._active) return;
      if (this.state === 'idle' || this.state === 'error') this.render();
    });
  }

  updateLabel() {
    if (!this.box || this.state !== 'idle') return;
    const btn = this.box.querySelector('.mlr-render-btn');
    if (!btn) return;
    btn.textContent = this.plugin.settings.trigger === 'click'
      ? this.plugin.t('ph_render')
      : this.plugin.t('ph_auto');
  }

  async render(force) {
    if (!this._active) return;
    if (this.state === 'rendering') return;
    if (this.state === 'done' && !force) return;
    if (!this.plugin.settings.enabled && !force) return;

    this.state = 'rendering';
    this.plugin.unobserveBlock(this);

    const box = this.box;
    if (!box) {
      this.state = 'error';
      return;
    }

    box.empty();
    box.classList.remove('mlr-error', 'mlr-rendered', 'mermaid');
    box.classList.add('mlr-rendering');
    box.createDiv({ cls: 'mlr-loading', text: this.plugin.t('ph_rendering') });

    try {
      const svg = await this.plugin.renderSvg(this.source);
      if (!svg) throw new Error(this.plugin.t('ph_engine_missing'));
      if (!this._active) return;

      box.empty();
      box.classList.remove('mlr-rendering', 'mlr-placeholder');
      box.classList.add('mlr-rendered', 'mermaid');
      box.innerHTML = sanitizeSvg(svg);

      const zoomBtn = box.createEl('button', { cls: 'mlr-zoom-btn clickable-icon' });
      zoomBtn.type = 'button';
      zoomBtn.setAttribute('aria-label', this.plugin.t('lb_open_tip'));
      zoomBtn.title = this.plugin.t('lb_open_tip');
      setIcon(zoomBtn, 'maximize');
      zoomBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const svgEl = box.querySelector('svg');
        if (svgEl) this.plugin.openLightbox(svgEl);
      });

      box.setAttribute('data-mlr-source', encodeSource(this.source));
      this.state = 'done';
    } catch (err) {
      console.error('[' + PLUGIN_ID + '] render error:', err);
      if (!this._active) return;
      box.empty();
      box.classList.remove('mlr-rendering');
      box.classList.add('mlr-error');
      box.createDiv({ cls: 'mlr-error-msg', text: this.plugin.t('ph_error') });
      const detail = err && err.message ? String(err.message) : '';
      if (detail) box.createDiv({ cls: 'mlr-error-detail', text: detail });
      this.state = 'error';
    }
  }

  rerender() {
    if (this.state === 'done') this.render(true);
  }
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

    this._blocks = new Map(); // id -> block
    this._blockByEl = new Map(); // containerEl -> block
    this._autoTargets = new Map(); // containerEl -> block（共享一个 IntersectionObserver）
    this._autoObserver = null;
    this._themeObserver = null;
    this._lightbox = null;
    this._lightboxClose = null;
    this._mermaidPromise = null;

    // 抢在 Obsidian 内置 mermaid post processor 之前接管 code.language-mermaid
    this.registerMarkdownPostProcessor((el, ctx) => this.processSection(el, ctx), POSTPROCESSOR_PRIORITY);

    this.initAutoObserver();

    // 点击已渲染流程图（本插件渲染的 .mlr-rendered 或原生 .mermaid）→ 灯箱
    this.registerDomEvent(document, 'click', (ev) => this.onDocumentClick(ev));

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

    this.registerThemeObserver();
  }

  onunload() {
    if (this._autoObserver) {
      try { this._autoObserver.disconnect(); } catch {}
      this._autoObserver = null;
    }
    if (this._themeObserver) {
      try { this._themeObserver.disconnect(); } catch {}
      this._themeObserver = null;
    }
    this._autoTargets.clear();
    for (const block of this._blocks.values()) {
      try { block._active = false; } catch {}
    }
    this._blocks.clear();
    this._blockByEl.clear();
    this._mermaidPromise = null;
    this.closeLightbox();
  }

  // ================================================================
  //  阅读视图接管：先于内置 mermaid 处理器替换代码块
  // ================================================================
  processSection(el, ctx) {
    if (!this.settings.enabled) return;

    // Obsidian 1.15 的 mermaid recycler 在 post processor 之前运行，会把
    // code.language-mermaid 直接换成池里已渲染的 .mermaid。因此这里同时接管
    // 两类节点：源码 code 块，以及已被 recycler 替换出来的原生 .mermaid。
    const nodes = Array.from(el.querySelectorAll('code.language-mermaid, .mermaid'))
      .filter((n) => !n.closest('.mlr-block'));
    if (nodes.length === 0) return;

    const sources = this.getSectionMermaidSources(el, ctx);
    const canIndex = Array.isArray(sources) && sources.length === nodes.length;

    let index = 0;
    for (const node of nodes) {
      const isCode = node.tagName === 'CODE';

      let source;
      if (isCode) source = node.textContent || '';
      else if (canIndex) source = sources[index];
      index++;

      if (!source || !source.trim()) continue; // 空块交给原生处理
      if (isCode && node.dataset.mlrTaken === '1') continue;

      if (isCode) {
        node.dataset.mlrTaken = '1';
        node.classList.remove('language-mermaid');
      }

      const host = document.createElement('div');
      host.className = 'mlr-block';

      const target = isCode ? (node.closest('pre') || node) : node;
      const parent = target.parentNode;
      if (!parent) continue;
      parent.replaceChild(host, target);

      const block = new MermaidLazyBlock(host, this, nextRenderId(), source);
      if (ctx && typeof ctx.addChild === 'function') ctx.addChild(block);
      else block.load();
    }
  }

  /**
   * 从当前 section 的原文里按顺序提取 ```mermaid 代码块。
   * recycler 还原出来的 .mermaid 不携带源码，只能靠 section 原文配对。
   */
  getSectionMermaidSources(el, ctx) {
    if (!ctx || typeof ctx.getSectionInfo !== 'function') return null;
    let info;
    try { info = ctx.getSectionInfo(el); } catch { return null; }
    if (!info || typeof info.text !== 'string') return null;

    const lines = info.text.split('\n');
    const start = Math.max(0, info.lineStart || 0);
    const end = Math.min(lines.length - 1, info.lineEnd == null ? lines.length - 1 : info.lineEnd);

    const sources = [];
    let buf = null;
    for (let i = start; i <= end; i++) {
      const line = lines[i];
      if (buf === null) {
        if (/^\s*```+\s*mermaid\s*$/i.test(line)) buf = [];
      } else if (/^\s*```+\s*$/.test(line)) {
        sources.push(buf.join('\n'));
        buf = null;
      } else {
        buf.push(line);
      }
    }
    return sources;
  }

  registerBlock(block) {
    this._blocks.set(block.id, block);
    this._blockByEl.set(block.containerEl, block);
  }

  unregisterBlock(block) {
    this._blocks.delete(block.id);
    this._blockByEl.delete(block.containerEl);
  }

  // ================================================================
  //  共享 IntersectionObserver（一个实例监听全部占位块）
  // ================================================================
  initAutoObserver() {
    if (typeof IntersectionObserver === 'undefined') return;
    if (this._autoObserver) {
      try { this._autoObserver.disconnect(); } catch {}
      this._autoObserver = null;
    }
    this._autoTargets.clear();

    const margin = this._safeRootMargin();
    const handler = (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const block = this._autoTargets.get(entry.target);
        this._autoTargets.delete(entry.target);
        try { this._autoObserver.unobserve(entry.target); } catch {}
        if (block && block.state === 'idle') block.render();
      }
    };

    let observer;
    try {
      observer = new IntersectionObserver(handler, { rootMargin: margin, threshold: 0 });
    } catch {
      observer = new IntersectionObserver(handler, { rootMargin: DEFAULT_ROOT_MARGIN, threshold: 0 });
    }
    this._autoObserver = observer;

    for (const block of this._blocks.values()) {
      block.updateLabel();
      this.observeBlock(block);
    }
  }

  _safeRootMargin() {
    const v = this.settings && this.settings.rootMargin;
    return typeof v === 'string' && v.trim() ? v.trim() : DEFAULT_ROOT_MARGIN;
  }

  observeBlock(block) {
    if (!this._autoObserver) return;
    if (!this.settings.enabled || this.settings.trigger !== 'auto') return;
    if (block.state !== 'idle') return;
    const el = block.containerEl;
    if (this._autoTargets.has(el)) return;
    this._autoTargets.set(el, block);
    this._autoObserver.observe(el);
  }

  unobserveBlock(block) {
    const el = block.containerEl;
    this._autoTargets.delete(el);
    if (this._autoObserver) {
      try { this._autoObserver.unobserve(el); } catch {}
    }
  }

  // ================================================================
  //  渲染：优先使用 Obsidian 1.15 的 pele 引擎
  // ================================================================
  async getMermaid() {
    if (this._mermaidPromise) return this._mermaidPromise;
    this._mermaidPromise = (async () => {
      const w = typeof window !== 'undefined' ? window : globalThis;

      // 1.15 的真实渲染引擎是 pele：render(source, {idPrefix}) 返回 {svg, width, height, links}，
      // 语法错误时抛出 PeleError。优先用它，避免旧版插件残留的 window.mermaid.render 补丁
      // （该补丁不抛错、只返回空占位 SVG，会把失败伪装成成功）。
      if (w.pele && typeof w.pele.render === 'function') {
        return {
          render: async (id, source) => w.pele.render(source, { idPrefix: id }),
        };
      }

      // 兼容写法：loadMermaid() 在 1.15 会返回内部 shim；但它走 window.mermaid ??= ...，
      // 若 window.mermaid 已被旧版补丁占用则拿到的仍是补丁，因此仅在没有 pele 时使用。
      if (typeof obsidianApi.loadMermaid === 'function') {
        const mermaid = await obsidianApi.loadMermaid();
        if (mermaid && typeof mermaid.render === 'function') return mermaid;
      }
      if (w.mermaid && typeof w.mermaid.render === 'function') return w.mermaid;
      throw new Error(this.t('ph_engine_missing'));
    })();
    try {
      return await this._mermaidPromise;
    } catch (err) {
      this._mermaidPromise = null;
      throw err;
    }
  }

  hasDrawableSvg(svgText) {
    if (typeof svgText !== 'string' || !svgText.trim()) return false;
    if (typeof DOMParser === 'undefined') return true;
    let doc;
    try { doc = new DOMParser().parseFromString(svgText, 'image/svg+xml'); } catch { return false; }
    const root = doc && doc.documentElement;
    if (!root || root.nodeName.toLowerCase() !== 'svg') return false;
    // 有实际图形才算渲染成功；旧补丁返回的空 <svg> 会被判为失败。
    return !!root.querySelector('g, path, rect, circle, ellipse, polygon, polyline, line, text, foreignObject');
  }

  async renderSvg(source) {
    const mermaid = await this.getMermaid();
    const result = await mermaid.render(nextRenderId(), source);
    const svg = typeof result === 'string' ? result : result && result.svg;
    if (!svg) throw new Error(this.t('ph_engine_missing'));
    // 引擎未抛错但产出空 SVG（补丁/兼容层常见）时也按失败处理，避免占位块留白。
    if (!this.hasDrawableSvg(String(svg))) throw new Error('');
    return svg;
  }

  // ================================================================
  //  点击委托：本插件渲染块 + 原生 .mermaid 都能打开灯箱
  // ================================================================
  onDocumentClick(ev) {
    if (!this.settings.enabled) return;
    const target = ev.target;
    if (!target || typeof target.closest !== 'function') return;

    if (target.closest('.mlr-lightbox')) return; // 灯箱内部不重复打开
    if (target.closest('.mlr-zoom-btn')) return; // 由按钮自身处理
    if (target.closest('a, button')) return; // 图内链接/按钮不劫持

    const box = target.closest('.mlr-rendered, .mermaid');
    if (!box) return;
    if (box.classList.contains('mlr-placeholder')) return;

    const svg = box.querySelector('svg');
    if (svg) this.openLightbox(svg);
  }

  // ================================================================
  //  主题切换监听
  // ================================================================
  registerThemeObserver() {
    if (typeof document === 'undefined' || !document.body) return;
    if (typeof MutationObserver === 'undefined') return;
    const body = document.body;
    if (!body.classList) return;

    let lastTheme = body.classList.contains('theme-dark') ? 'dark' : 'light';
    this._themeObserver = new MutationObserver(() => {
      const cur = body.classList.contains('theme-dark') ? 'dark' : 'light';
      if (cur === lastTheme) return;
      lastTheme = cur;
      if (!this.settings.rerenderOnThemeChange) return;
      for (const block of this._blocks.values()) block.rerender();
    });
    this._themeObserver.observe(body, { attributes: true, attributeFilter: ['class'] });
  }

  // ================================================================
  //  命令：渲染全部 / 渲染可见
  // ================================================================
  getActivePreviewBlocks() {
    if (typeof document === 'undefined') return [];
    const activeLeaf = document.querySelector('.workspace-leaf.mod-active');
    const root = activeLeaf ? activeLeaf.querySelector('.markdown-preview-view') : null;
    if (!root) return [];
    const out = [];
    root.querySelectorAll('.mlr-block').forEach((el) => {
      const block = this._blockByEl.get(el);
      if (block) out.push(block);
    });
    return out;
  }

  renderAllInActiveNote() {
    const blocks = this.getActivePreviewBlocks();
    let count = 0;
    for (const block of blocks) {
      if (block.state === 'idle' || block.state === 'error') {
        block.render();
        count++;
      }
    }
    new Notice(count > 0 ? this.t('notice_rendered_all') : this.t('notice_no_mermaid'), 2500);
  }

  renderVisibleInActiveNote() {
    const blocks = this.getActivePreviewBlocks();
    const vh = window.innerHeight;
    let count = 0;
    for (const block of blocks) {
      if (block.state !== 'idle' && block.state !== 'error') continue;
      const rect = block.containerEl.getBoundingClientRect();
      if (rect.bottom >= 0 && rect.top <= vh) {
        block.render();
        count++;
      }
    }
    if (count === 0) new Notice(this.t('notice_no_mermaid'), 2500);
  }

  renderAllExisting() {
    for (const block of this._blocks.values()) {
      if (block.state === 'idle' || block.state === 'error') block.render(true);
    }
  }

  // ================================================================
  //  大图灯箱：全屏 + 拖动平移 + 滚轮缩放
  // ================================================================
  openLightbox(sourceSvg) {
    if (!sourceSvg) return;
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
      if (pctEl) pctEl.setText(Math.round(scale * 100) + '%');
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
      svg.remove();
      stage.empty();
      overlay.remove();
      if (this._lightbox === overlay) this._lightbox = null;
      if (this._lightboxClose === close) this._lightboxClose = null;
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
    this._lightboxClose = close;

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
    if (this._lightboxClose) {
      try { this._lightboxClose(); } catch {}
      this._lightboxClose = null;
    } else if (this._lightbox) {
      this._lightbox.remove();
      this._lightbox = null;
    }
  }

  async loadSettings() {
    this.settings = normalizeSettings(await this.loadData());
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

  // 版本号以 manifest.json 为唯一来源，升级时无需改代码
  getVersion() {
    const v = this.plugin.manifest && this.plugin.manifest.version;
    return v ? String(v) : '';
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    const version = this.getVersion();
    const title = version ? this.t('setting_title') + ' v' + version : this.t('setting_title');
    new Setting(containerEl).setName(title).setHeading();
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
          if (!v) this.plugin.renderAllExisting();
          this.plugin.initAutoObserver();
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
            this.plugin.initAutoObserver();
          }));

    new Setting(containerEl)
      .setName(this.t('setting_root_margin'))
      .setDesc(this.t('setting_root_margin_desc'))
      .addText((text) =>
        text.setValue(this.plugin.settings.rootMargin)
          .onChange(async (v) => {
            this.plugin.settings.rootMargin = v || DEFAULT_ROOT_MARGIN;
            await this.plugin.saveSettings();
            this.plugin.initAutoObserver();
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
          this.plugin.initAutoObserver();
          this.display();
          new Notice(this.t('notice_reset'), 2000);
        }));
  }
}

module.exports = MermaidLazyRender;

/* nosourcemap */
