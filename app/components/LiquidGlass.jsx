'use client';

import { useEffect } from 'react';

/**
 * 液态玻璃（Liquid Glass）折射滤镜
 *
 * 参考：
 *  - shuding/liquid-glass：用 canvas 生成圆角矩形 SDF 位移贴图，塞进 feImage，
 *    再用 feDisplacementMap 作为 backdrop-filter 的折射层；
 *  - rdev/liquid-glass-react、JUEMING-006/skill-liquid-glass：同样的 SVG 位移 + 高光叠加思路；
 *  - iLucasLiu/liquid_glass_vivid：真实玻璃的厚度感——边缘强折射、面板中心轻放大、上沿镜面高光。
 *
 * 浏览器不支持 `backdrop-filter: url(#id)` 时直接跳过，由 CSS 里的 blur 兜底。
 */

let uid = 0;

const smoothstep = (a, b, t) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

/** 生成折射位移贴图：R 通道 = x 位移，G 通道 = y 位移（128 为 0） */
function buildDisplacement(w, h, radius, strength) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(w, h);
  const data = img.data;
  const halfW = w / 2;
  const halfH = h / 2;
  const r = Math.max(0, Math.min(radius, halfW, halfH));
  // 折射带宽度：只让靠近边缘的一圈产生明显弯折，中间保持几乎不扭曲
  const band = Math.max(8, Math.min(halfH * 0.55, 16));
  const lens = 0.014; // 面板整体的轻微凸透镜放大

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const dx = x + 0.5 - halfW;
      const dy = y + 0.5 - halfH;
      const qx = Math.abs(dx) - (halfW - r);
      const qy = Math.abs(dy) - (halfH - r);
      const sdf = Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r; // <0 在内部
      const inside = smoothstep(-band, 0, sdf); // 0 = 边缘, 1 = 内部
      const edge = 1 - inside;
      const mag = strength * edge * edge; // 越靠边折射越强
      const nx = halfW > 0 ? dx / halfW : 0;
      const ny = halfH > 0 ? dy / halfH : 0;
      const len = Math.hypot(nx, ny) || 1;
      // 边缘向内收缩采样（放大边缘），中心整体微微放大
      let ox = -(nx / len) * mag - dx * lens;
      let oy = -(ny / len) * mag - dy * lens;
      if (Math.abs(ox) > strength) ox = Math.sign(ox) * strength;
      if (Math.abs(oy) > strength) oy = Math.sign(oy) * strength;

      const i = (y * w + x) * 4;
      data[i] = Math.round((ox / strength / 2 + 0.5) * 255);
      data[i + 1] = Math.round((oy / strength / 2 + 0.5) * 255);
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { url: canvas.toDataURL(), strength };
}

function supportsBackdropUrl() {
  try {
    return typeof CSS !== 'undefined' && CSS.supports && CSS.supports('backdrop-filter', 'url(#lg)');
  } catch {
    return false;
  }
}

/**
 * 把液态玻璃滤镜挂到指定元素上：元素自身只需给出半透明底色，折射/模糊由本 hook 注入。
 * @param {string} selector 目标元素选择器（PC 顶栏 `.navbar`、移动端底栏 `.mobile-bottom-nav-bar`）
 * @param {{radius?: number, strength?: number, blur?: number, saturate?: number, brightness?: number, deps?: unknown[]}} options
 */
export function useLiquidGlass(selector, options = {}) {
  const { radius = 24, strength = 14, blur = 12, saturate = 185, brightness = 1.06, deps = [] } = options;

  useEffect(() => {
    if (typeof window === 'undefined' || !supportsBackdropUrl()) return undefined;
    const el = document.querySelector(selector);
    if (!el) return undefined;

    const id = `liquid-glass-${(uid += 1)}`;
    const NS = 'http://www.w3.org/2000/svg';
    let svg = null;
    let feImage = null;
    let feDisp = null;
    let filter = null;
    let lastW = 0;
    let lastH = 0;
    let raf = 0;

    const ensureNodes = () => {
      if (svg) return;
      svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none;z-index:-1;';
      const defs = document.createElementNS(NS, 'defs');
      filter = document.createElementNS(NS, 'filter');
      filter.setAttribute('id', id);
      filter.setAttribute('filterUnits', 'userSpaceOnUse');
      filter.setAttribute('colorInterpolationFilters', 'sRGB');
      filter.setAttribute('x', '0');
      filter.setAttribute('y', '0');
      feImage = document.createElementNS(NS, 'feImage');
      feImage.setAttribute('preserveAspectRatio', 'none');
      feDisp = document.createElementNS(NS, 'feDisplacementMap');
      feDisp.setAttribute('in', 'SourceGraphic');
      feDisp.setAttribute('in2', `${id}-map`);
      feDisp.setAttribute('xChannelSelector', 'R');
      feDisp.setAttribute('yChannelSelector', 'G');
      feImage.setAttribute('id', `${id}-map`);
      filter.appendChild(feImage);
      filter.appendChild(feDisp);
      defs.appendChild(filter);
      svg.appendChild(defs);
      document.body.appendChild(svg);
    };

    const apply = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(2, Math.round(rect.width));
      const h = Math.max(2, Math.round(rect.height));
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      ensureNodes();
      const map = buildDisplacement(w, h, radius, strength);
      if (!map) return;
      filter.setAttribute('width', String(w));
      filter.setAttribute('height', String(h));
      feImage.setAttribute('width', String(w));
      feImage.setAttribute('height', String(h));
      feImage.setAttributeNS('http://www.w3.org/1999/xlink', 'href', map.url);
      feDisp.setAttribute('scale', String(map.strength));
      const value = `url(#${id}) blur(${blur}px) saturate(${saturate}%) brightness(${brightness})`;
      el.style.setProperty('backdrop-filter', value);
      el.style.setProperty('-webkit-backdrop-filter', value);
      el.dataset.liquidGlass = 'on';
    };

    const schedule = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        raf = 0;
        apply();
      });
    };

    apply();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    ro?.observe(el);
    window.addEventListener('resize', schedule);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', schedule);
      el.style.removeProperty('backdrop-filter');
      el.style.removeProperty('-webkit-backdrop-filter');
      delete el.dataset.liquidGlass;
      svg?.remove();
    };
  }, [selector, radius, strength, blur, saturate, brightness, deps]);
}

export default useLiquidGlass;
