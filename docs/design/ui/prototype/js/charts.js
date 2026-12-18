/* 辰光 Agent · Lightweight SVG chart renderers (no external deps) */
(function () {
  'use strict';

  var uid = 0;

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function fmt(v) {
    if (Math.abs(v) >= 1000000) return (v / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (Math.abs(v) >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    if (Math.abs(v) >= 100) return Math.round(v).toLocaleString('en-US');
    if (Math.abs(v) >= 10) return String(Math.round(v * 10) / 10);
    return String(Math.round(v * 100) / 100);
  }

  function niceMax(v) {
    if (v <= 0) return 10;
    var exp = Math.floor(Math.log(v) / Math.LN10);
    var base = Math.pow(10, exp);
    var f = v / base;
    var nice = f <= 1 ? 1 : f <= 1.2 ? 1.2 : f <= 1.5 ? 1.5 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 3 ? 3 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 6 ? 6 : f <= 8 ? 8 : 10;
    return nice * base;
  }

  function smoothPath(pts) {
    if (!pts.length) return '';
    if (pts.length === 1) return 'M' + pts[0][0] + ',' + pts[0][1];
    var d = 'M' + pts[0][0] + ',' + pts[0][1];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i];
      var p1 = pts[i];
      var p2 = pts[i + 1];
      var p3 = pts[i + 2] || p2;
      var c1x = p1[0] + (p2[0] - p0[0]) / 6;
      var c1y = p1[1] + (p2[1] - p0[1]) / 6;
      var c2x = p2[0] - (p3[0] - p1[0]) / 6;
      var c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ' C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ',' + c2y.toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
    }
    return d;
  }

  function applySwatches(root) {
    root.querySelectorAll('[data-color]').forEach(function (el) {
      el.style.backgroundColor = el.getAttribute('data-color');
    });
  }

  function legendHtml(items) {
    if (!items || !items.length) return '';
    return '<div class="chart-legend">' + items.map(function (it) {
      return '<span class="lg-item"><i class="lg-swatch' + (it.type === 'line' ? ' line' : '') + '" data-color="' + esc(it.color) + '"></i>' + esc(it.name) + '</span>';
    }).join('') + '</div>';
  }

  function line(el, o) {
    var W = Math.max(240, Math.round(el.clientWidth || 640));
    var H = o.height || 220;
    var labels = o.labels || [];
    var series = o.series || [];
    var pad = { t: o.padTop || 12, r: 14, b: 24, l: o.padLeft || 42 };
    var maxVal = 0;
    series.forEach(function (s) { s.values.forEach(function (v) { if (v > maxVal) maxVal = v; }); });
    var minVal = o.min != null ? o.min : 0;
    var max = o.max != null ? o.max : niceMax(maxVal * 1.08);
    var iw = W - pad.l - pad.r;
    var ih = H - pad.t - pad.b;
    var ticks = o.yTicks || 4;
    var id = 'cg-line-' + (++uid);
    var svg = '';
    var i, k;

    for (k = 0; k <= ticks; k++) {
      var val = minVal + (max - minVal) * k / ticks;
      var y = pad.t + ih - (val - minVal) / (max - minVal) * ih;
      svg += '<line x1="' + pad.l + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.r) + '" y2="' + y.toFixed(1) + '" stroke="#E8F1FA" stroke-width="1"/>';
      svg += '<text x="' + (pad.l - 8) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" font-size="10.5" fill="#8EA3BB">' + (o.yFormat ? o.yFormat(val) : fmt(val)) + '</text>';
    }

    var step = Math.max(1, Math.ceil(labels.length / (o.maxLabels || 7)));
    labels.forEach(function (lb, idx) {
      if (idx % step !== 0 && idx !== labels.length - 1) return;
      var x = labels.length === 1 ? pad.l + iw / 2 : pad.l + iw * idx / (labels.length - 1);
      svg += '<text x="' + x.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10.5" fill="#8EA3BB">' + esc(lb) + '</text>';
    });

    series.forEach(function (s) {
      var pts = s.values.map(function (v, idx) {
        var x = labels.length === 1 ? pad.l + iw / 2 : pad.l + iw * idx / (labels.length - 1);
        var y = pad.t + ih - (v - minVal) / (max - minVal) * ih;
        return [x, y];
      });
      var d = o.smooth === false ? ('M' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' L')) : smoothPath(pts);
      if (s.area) {
        svg += '<defs><linearGradient id="' + id + '-' + s.name.replace(/\W/g, '') + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="' + s.color + '" stop-opacity="0.24"/>' +
          '<stop offset="100%" stop-color="' + s.color + '" stop-opacity="0.01"/></linearGradient></defs>';
        svg += '<path d="' + d + ' L' + pts[pts.length - 1][0].toFixed(1) + ',' + (pad.t + ih) + ' L' + pts[0][0].toFixed(1) + ',' + (pad.t + ih) + ' Z" fill="url(#' + id + '-' + s.name.replace(/\W/g, '') + ')"/>';
      }
      svg += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="' + (s.width || 2.2) + '" stroke-linecap="round" stroke-linejoin="round"' + (s.dashed ? ' stroke-dasharray="5 5"' : '') + '/>';
      if (o.dots !== false && s.dots !== false) {
        pts.forEach(function (p, idx) {
          if (labels.length > 10 && idx !== pts.length - 1 && idx % 2 !== 0) return;
          svg += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (idx === pts.length - 1 ? 3.9 : 3) + '" fill="#fff" stroke="' + s.color + '" stroke-width="2"/>';
        });
      }
    });

    var lg = o.legend === false ? '' : legendHtml(series.map(function (s) { return { name: s.name, color: s.color, type: 'line' }; }));
    el.innerHTML = lg + '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img">' + svg + '</svg>';
    applySwatches(el);
  }

  function bars(el, o) {
    var W = Math.max(240, Math.round(el.clientWidth || 640));
    var H = o.height || 220;
    var labels = o.labels || [];
    var series = o.series || [];
    var stacked = !!o.stacked;
    var pad = { t: 12, r: 12, b: 26, l: o.padLeft || 42 };
    var maxVal = 0;
    if (stacked) {
      labels.forEach(function (_, idx) {
        var sum = 0;
        series.forEach(function (s) { sum += s.values[idx] || 0; });
        if (sum > maxVal) maxVal = sum;
      });
    } else {
      series.forEach(function (s) { s.values.forEach(function (v) { if (v > maxVal) maxVal = v; }); });
    }
    var max = o.max != null ? o.max : niceMax(maxVal * 1.12);
    var iw = W - pad.l - pad.r;
    var ih = H - pad.t - pad.b;
    var ticks = o.yTicks || 4;
    var svg = '';
    var k;
    for (k = 0; k <= ticks; k++) {
      var val = max * k / ticks;
      var y = pad.t + ih - val / max * ih;
      svg += '<line x1="' + pad.l + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.r) + '" y2="' + y.toFixed(1) + '" stroke="#E8F1FA" stroke-width="1"/>';
      svg += '<text x="' + (pad.l - 8) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" font-size="10.5" fill="#8EA3BB">' + (o.yFormat ? o.yFormat(val) : fmt(val)) + '</text>';
    }
    var band = iw / labels.length;
    var groupW = Math.min(o.maxBarWidth || 26, band * 0.58);
    var barW = stacked ? groupW : groupW / series.length;
    labels.forEach(function (lb, idx) {
      var cx = pad.l + band * idx + band / 2;
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10.5" fill="#8EA3BB">' + esc(lb) + '</text>';
      if (stacked) {
        var acc = 0;
        series.forEach(function (s) {
          var v = s.values[idx] || 0;
          var h = v / max * ih;
          var yTop = pad.t + ih - (acc + v) / max * ih;
          var r = Math.min(3, h / 2);
          svg += '<path d="M' + (cx - barW / 2).toFixed(1) + ',' + (yTop + h).toFixed(1) + ' V' + (yTop + r).toFixed(1) + ' q0,-' + r + ' ' + r + ',-' + r + ' h' + (barW - 2 * r).toFixed(1) + ' q' + r + ',0 ' + r + ',' + r + ' V' + (yTop + h).toFixed(1) + ' Z" fill="' + s.color + '"/>';
          acc += v;
        });
      } else {
        series.forEach(function (s, si) {
          var v = s.values[idx] || 0;
          var h = Math.max(2, v / max * ih);
          var x = cx - groupW / 2 + si * barW;
          var yTop = pad.t + ih - h;
          var r = Math.min(3, barW / 2, h / 2);
          svg += '<path d="M' + x.toFixed(1) + ',' + (pad.t + ih) + ' V' + (yTop + r).toFixed(1) + ' q0,-' + r + ' ' + r + ',-' + r + ' h' + (barW - 2 * r).toFixed(1) + ' q' + r + ',0 ' + r + ',' + r + ' V' + (pad.t + ih) + ' Z" fill="' + s.color + '"/>';
        });
      }
    });
    var lg = o.legend === false || series.length < 2 ? '' : legendHtml(series.map(function (s) { return { name: s.name, color: s.color }; }));
    el.innerHTML = lg + '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img">' + svg + '</svg>';
    applySwatches(el);
  }

  function arcPath(cx, cy, r1, r2, a0, a1) {
    var large = (a1 - a0) > Math.PI ? 1 : 0;
    var x0 = cx + r1 * Math.cos(a0), y0 = cy + r1 * Math.sin(a0);
    var x1 = cx + r1 * Math.cos(a1), y1 = cy + r1 * Math.sin(a1);
    var x2 = cx + r2 * Math.cos(a1), y2 = cy + r2 * Math.sin(a1);
    var x3 = cx + r2 * Math.cos(a0), y3 = cy + r2 * Math.sin(a0);
    return 'M' + x0.toFixed(2) + ' ' + y0.toFixed(2) + ' A' + r1 + ' ' + r1 + ' 0 ' + large + ' 1 ' + x1.toFixed(2) + ' ' + y1.toFixed(2) +
      ' L' + x2.toFixed(2) + ' ' + y2.toFixed(2) + ' A' + r2 + ' ' + r2 + ' 0 ' + large + ' 0 ' + x3.toFixed(2) + ' ' + y3.toFixed(2) + ' Z';
  }

  function donut(el, o) {
    var size = o.size || 168;
    var cx = size / 2, cy = size / 2;
    var r1 = size / 2 - 4, r2 = r1 - (o.thickness || 18);
    var items = o.items || [];
    var total = items.reduce(function (a, b) { return a + b.value; }, 0) || 1;
    var angle = -Math.PI / 2;
    var gap = items.length > 1 ? 0.028 : 0;
    var svg = '';
    items.forEach(function (it) {
      var sweep = (it.value / total) * Math.PI * 2;
      var a0 = angle + gap / 2;
      var a1 = angle + sweep - gap / 2;
      if (a1 > a0) svg += '<path d="' + arcPath(cx, cy, r1, r2, a0, a1) + '" fill="' + it.color + '"/>';
      angle += sweep;
    });
    if (o.centerValue) {
      svg += '<text x="' + cx + '" y="' + (cy + (o.centerLabel ? -1 : 5)) + '" text-anchor="middle" font-family="Bahnschrift, DIN Alternate, Segoe UI, sans-serif" font-size="' + (o.centerSize || 21) + '" font-weight="600" fill="#0C2036">' + esc(o.centerValue) + '</text>';
    }
    if (o.centerLabel) {
      svg += '<text x="' + cx + '" y="' + (cy + 16) + '" text-anchor="middle" font-size="10.5" fill="#8EA3BB">' + esc(o.centerLabel) + '</text>';
    }
    var legend = items.map(function (it) {
      var pct = o.showPct === false ? '' : ' <span class="lg-val">' + Math.round(it.value / total * 100) + '%</span>';
      return '<li><i class="swatch" data-color="' + esc(it.color) + '"></i><span class="lg-name">' + esc(it.label) + '</span>' + pct + '</li>';
    }).join('');
    el.innerHTML = '<div class="donut-wrap"><svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" role="img">' + svg + '</svg><ul class="donut-legend">' + legend + '</ul></div>';
    applySwatches(el);
  }

  function radar(el, o) {
    var size = o.size || 250;
    var cx = size / 2, cy = size / 2 + 2;
    var R = size / 2 - 34;
    var axes = o.axes || [];
    var n = axes.length;
    var rings = 4;
    var i, j;
    var svg = '';
    function pt(idx, ratio) {
      var a = -Math.PI / 2 + idx * Math.PI * 2 / n;
      return [cx + R * ratio * Math.cos(a), cy + R * ratio * Math.sin(a)];
    }
    for (j = 1; j <= rings; j++) {
      var pts = [];
      for (i = 0; i < n; i++) { var p = pt(i, j / rings); pts.push(p[0].toFixed(1) + ',' + p[1].toFixed(1)); }
      svg += '<polygon points="' + pts.join(' ') + '" fill="' + (j === rings ? '#F8FBFF' : 'none') + '" stroke="#DDE9F6" stroke-width="1"/>';
    }
    for (i = 0; i < n; i++) {
      var e = pt(i, 1);
      svg += '<line x1="' + cx + '" y1="' + cy + '" x2="' + e[0].toFixed(1) + '" y2="' + e[1].toFixed(1) + '" stroke="#DDE9F6" stroke-width="1"/>';
      var lp = pt(i, 1.22);
      var anchor = Math.abs(lp[0] - cx) < 6 ? 'middle' : lp[0] > cx ? 'start' : 'end';
      svg += '<text x="' + lp[0].toFixed(1) + '" y="' + (lp[1] + 3.5).toFixed(1) + '" text-anchor="' + anchor + '" font-size="11" fill="#647C97">' + esc(axes[i]) + '</text>';
    }
    (o.series || []).forEach(function (s) {
      var pts = s.values.map(function (v, idx) { var p = pt(idx, Math.max(0, Math.min(100, v)) / 100); return p[0].toFixed(1) + ',' + p[1].toFixed(1); });
      svg += '<polygon points="' + pts.join(' ') + '" fill="' + s.fill + '" stroke="' + s.color + '" stroke-width="2"' + (s.dashed ? ' stroke-dasharray="5 4"' : '') + ' stroke-linejoin="round"/>';
      if (s.dots !== false) {
        s.values.forEach(function (v, idx) {
          var p = pt(idx, Math.max(0, Math.min(100, v)) / 100);
          svg += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.8" fill="#fff" stroke="' + s.color + '" stroke-width="1.8"/>';
        });
      }
    });
    el.innerHTML = '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" role="img">' + svg + '</svg>';
  }

  function spark(el, o) {
    var W = o.w || 84, H = o.h || 30;
    var vals = o.values || [];
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    var span = (max - min) || 1;
    var pad = 3;
    var pts = vals.map(function (v, idx) {
      return [pad + idx * (W - pad * 2) / (vals.length - 1), H - pad - (v - min) / span * (H - pad * 2)];
    });
    var color = o.color || '#1B6FE3';
    var id = 'cg-sp-' + (++uid);
    var d = smoothPath(pts);
    var svg = '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + color + '" stop-opacity="0.22"/><stop offset="100%" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + d + ' L' + pts[pts.length - 1][0].toFixed(1) + ',' + H + ' L' + pts[0][0].toFixed(1) + ',' + H + ' Z" fill="url(#' + id + ')"/>' +
      '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="1.7" stroke-linecap="round"/>';
    el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true">' + svg + '</svg>';
  }

  window.Charts = {
    line: line,
    bars: bars,
    donut: donut,
    radar: radar,
    spark: spark,
    fmt: fmt,
    niceMax: niceMax
  };
})();
