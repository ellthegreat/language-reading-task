// core.js - pure, testable logic (no DOM, no jsPsych).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RTCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function hashString(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    var b = arr.slice();
    for (var i = b.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = b[i]; b[i] = b[j]; b[j] = t; }
    return b;
  }
  function kindOf(it) {
    if (it.item_type.indexOf('TARGET') === 0) return 'T';
    if (it.item_type === 'CONTROL_OBJ') return 'C';
    if (it.item_type === 'FILLER_YES_PROBE') return 'F';
    return 'X';
  }
  function trailing(seq, fn) {
    var n = 0;
    for (var i = seq.length - 1; i >= 0; i--) { if (fn(seq[i])) n++; else break; }
    return n;
  }
  function okToAppend(seq, cand, o) {
    var n = seq.length, k = kindOf(cand);
    if (k === 'F') {
      if (n < o.minFillerPos) return false;
      if (n > 0 && kindOf(seq[n - 1]) === 'F') return false;
    }
    if (k === 'T' || k === 'C') {
      if (trailing(seq, function (x) { return kindOf(x) === k; }) >= o.maxKindRun) return false;
    }
    if (trailing(seq, function (x) { return x.correct === cand.correct; }) >= o.maxAnswerRun) return false;
    return true;
  }
  // Pseudo-random order: no filler in first 3 positions, no adjacent fillers,
  // max 2 consecutive targets or controls, max 3 consecutive identical correct answers.
  function orderItems(items, seedStr, opts) {
    var o = Object.assign({ maxKindRun: 2, maxAnswerRun: 3, minFillerPos: 3 }, opts || {});
    var rng = mulberry32(hashString(seedStr));
    for (var attempt = 0; attempt < 2000; attempt++) {
      var pool = shuffle(items, rng), seq = [], ok = true;
      while (pool.length) {
        var idxs = [];
        for (var i = 0; i < pool.length; i++) if (okToAppend(seq, pool[i], o)) idxs.push(i);
        if (!idxs.length) { ok = false; break; }
        var pick = idxs[Math.floor(rng() * idxs.length)];
        seq.push(pool.splice(pick, 1)[0]);
      }
      if (ok) return seq;
    }
    throw new Error('ordering_failed');
  }
  function detectDevice(ua, opts) {
    opts = opts || {};
    var browser = 'Other';
    if (/Edg\//.test(ua)) browser = 'Edge';
    else if (/OPR\/|Opera/.test(ua)) browser = 'Opera';
    else if (/SamsungBrowser/.test(ua)) browser = 'Samsung Internet';
    else if (/Firefox\/|FxiOS/.test(ua)) browser = 'Firefox';
    else if (/Chrome\/|CriOS/.test(ua)) browser = 'Chrome';
    else if (/Safari\//.test(ua)) browser = 'Safari';
    var os = 'Other';
    if (/Windows/.test(ua)) os = 'Windows';
    else if (/Android/.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
    else if (/Mac OS X/.test(ua)) os = (opts.maxTouchPoints > 1 ? 'iPadOS' : 'macOS');
    else if (/Linux|CrOS/.test(ua)) os = 'Linux';
    var type = 'desktop';
    if (/iPhone|iPod/.test(ua) || (/Android/.test(ua) && /Mobile/.test(ua))) type = 'mobile';
    else if (/iPad/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) || (/Mac OS X/.test(ua) && opts.maxTouchPoints > 1)) type = 'tablet';
    return { browser: browser, os: os, device_type: type };
  }
  var OBJ = { P: 'Present', F: 'Filler', A: 'Absent' };
  // Rebuild one of the four lists (A1, A2, B1, B2) from the per-form item table. Version 1 uses the stored comma
  // assignment, version 2 swaps it.
  function buildList(stim, listId) {
    var ver = listId.charAt(1), items = stim.forms[listId.charAt(0)];
    return items.map(function (x) {
      var comma = ver === '1' ? !!x.c1 : !x.c1;
      return { stimulus_key: listId + '_' + x.item_id, item_id: x.item_id, item_type: x.item_type, transfer_structure: '', sentence: x['s' + ver],
        question: x.question, correct: x.correct, object_condition: OBJ[x.obj], comma_condition: comma ? 'Comma' : 'NoComma', item_status: x.item_status,
        verb_type: x.verb_type || '', semantic_plausibility: x.semantic_plausibility || '', subordinator: x.subordinator || '' };
    });
  }
  function simpleItems(list) {
    return list.map(function (x) {
      return Object.assign({ object_condition: 'n/a', comma_condition: 'n/a', verb_type: 'n/a', semantic_plausibility: 'n/a', subordinator: '', transfer_structure: '' }, x);
    });
  }
  function buildKey(pid, session, form, block, itemId) {
    return [pid, session, form, block, itemId].join('_');
  }
  return { hashString: hashString, mulberry32: mulberry32, shuffle: shuffle, kindOf: kindOf, orderItems: orderItems, detectDevice: detectDevice, buildKey: buildKey, buildList: buildList, simpleItems: simpleItems };
});
