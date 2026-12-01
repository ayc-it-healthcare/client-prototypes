/* ============================================================
   Tiny helpers for writing low-fidelity wireframes as nested
   function calls. Each helper returns an HTML string.
   Used by the wireframes.html files; styles are in wire.css.
   ============================================================ */
(function (g) {
  'use strict';
  var j = function (x) { return Array.isArray(x) ? x.join('') : (x == null ? '' : String(x)); };
  var st = function (h, extra) {
    var s = (h ? 'height:' + h + 'px;' : '') + (extra || '');
    return s ? ' style="' + s + '"' : '';
  };

  var W = {
    /* grey block with a label */
    B: function (label, h, cls) { return '<div class="b ' + (cls || '') + '"' + st(h) + '>' + j(label) + '</div>'; },
    /* image placeholder (crossed box) */
    I: function (label, h) { return '<div class="img"' + st(h) + '><span>' + j(label) + '</span></div>'; },
    /* heading text; size: 'xl' | 'sm' */
    H: function (text, size) { return '<div class="h ' + (size || '') + '">' + text + '</div>'; },
    /* small uppercase label */
    L: function (text) { return '<div class="lbl">' + text + '</div>'; },
    /* n lines of body text; w = width % */
    P: function (n, w) {
      var s = ''; for (var i = 0; i < (n || 2); i++) s += '<i></i>';
      return '<div class="p"' + (w ? ' style="width:' + w + '%"' : '') + '>' + s + '</div>';
    },
    BTN: function (label, kind) { return '<span class="btn ' + (kind || '') + '">' + label + '</span>'; },
    /* row / column; cls adds modifiers such as 'ctr', 'sb', 'f' */
    R: function (kids, cls) { return '<div class="r ' + (cls || '') + '">' + j(kids) + '</div>'; },
    C: function (kids, cls) { return '<div class="c ' + (cls || '') + '">' + j(kids) + '</div>'; },
    /* bordered group */
    PAD: function (kids, cls) { return '<div class="c pad ' + (cls || '') + '">' + j(kids) + '</div>'; },
    SP: function () { return '<div class="sp"></div>'; },
    HR: function () { return '<div class="hr"></div>'; },
    CHIPS: function (items, on) {
      return '<div class="chiprow">' + items.map(function (t, i) {
        return '<span class="chip ' + ((on || []).indexOf(i) !== -1 ? 'on' : '') + '">' + t + '</span>';
      }).join('') + '</div>';
    },
    CK: function (label, on) { return '<div class="ck ' + (on ? 'on' : '') + '">' + label + '</div>'; },
    SW: function () { return '<span class="sw"></span>'; },
    RING: function () { return '<span class="ring"></span>'; },
    BAR: function (pct) { return '<div class="bar"><i style="width:' + pct + '%"></i></div>'; },
    TABS: function (items, on) {
      return '<div class="tabs">' + items.map(function (t, i) { return '<span class="' + (i === on ? 'on' : '') + '">' + t + '</span>'; }).join('') + '</div>';
    },
    /* numbered callout on top of a block */
    M: function (n, kids, cls) { return '<div class="mk ' + (cls || '') + '"><span class="n">' + n + '</span>' + j(kids) + '</div>'; },

    /* frames */
    desk: function (caption, kids, cls) {
      return '<figure class="frame desk ' + (cls || '') + '" style="margin:0"><div class="screen">' + j(kids) + '</div><figcaption>' + caption + '</figcaption></figure>';
    },
    phone: function (caption, kids, cls) {
      return '<figure class="frame phone ' + (cls || '') + '" style="margin:0"><div class="screen">' + j(kids) + '</div><figcaption>' + caption + '</figcaption></figure>';
    },
    notes: function (items, extra) {
      return '<aside class="notes"><h2>Notes</h2><ol>' + items.map(function (t) { return '<li><span>' + t + '</span></li>'; }).join('') + '</ol>' + (extra || '') + '</aside>';
    },
    req: function (title, text) { return '<div class="req"><b>' + title + '</b>' + text + '</div>'; },

    /* one page */
    sheet: function (o) {
      return '<section class="sheet"><header class="sheet-hd"><div><div class="k">' + o.kicker + '</div><h1>' + o.title + '</h1></div>' +
             (o.sub ? '<p>' + o.sub + '</p>' : '') + '</header>' +
             '<div class="body ' + (o.notes ? '' : 'wide') + (o.stack ? ' stack' : '') + '">' + (o.html || '<div class="frames ' + (o.spread ? 'spread' : '') + '">' + j(o.frames) + '</div>') + (o.notes || '') + '</div>' +
             '<footer class="sheet-ft"><span>' + o.project + '</span><span>' + o.footer + '</span></footer></section>';
    },
    mount: function (sheets, project, footer) {
      var total = sheets.length;
      document.body.innerHTML = sheets.map(function (s, i) {
        s.project = project; s.footer = footer + ' · ' + (i + 1) + ' / ' + total;
        return W.sheet(s);
      }).join('');
    }
  };
  g.W = W;
})(window);
