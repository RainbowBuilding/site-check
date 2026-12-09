// Packs a job's Bill of Materials into the part of a web link after the "#", and unpacks it again.
// Everything after the "#" stays in the browser: it is never sent to the server that hosts the page, so the
// checklist page itself holds no customer or job information. Used by the designer, site-check-make.html and
// site-check.html.
//
// A link may also be written uncompressed, as "j" followed by the base64url of the JSON text, which is what an
// automation without a deflate library can produce.
//
// Shape: { p: project number, c: customer, a: site address, o: email address the finished report is sent to, s: [[supplier, [[code, qty, length, description,
// colour, flag], ...]], ...] }   flag: 'g' = in the gutter accessories bag, 'w' = comes with a roller door.
(function () {
  function b64u(bytes) {
    var s = '', i;
    for (i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var bin = atob(s), out = new Uint8Array(bin.length), i;
    for (i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function pipe(bytes, stream) { return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  window.SiteCheckCodec = {
    encode: function (obj) {
      var bytes = new TextEncoder().encode(JSON.stringify(obj));
      if (!window.CompressionStream) return Promise.resolve('j' + b64u(bytes));
      return pipe(bytes, new CompressionStream('deflate-raw')).then(function (z) { return 'z' + b64u(z); });
    },
    decode: function (s) {
      var kind = s.charAt(0), bytes = unb64u(s.slice(1));
      function parse(b) { return JSON.parse(new TextDecoder().decode(b)); }
      if (kind === 'j') return Promise.resolve(parse(bytes));
      if (kind !== 'z') return Promise.reject(new Error('This link is not a site checklist link.'));
      if (!window.DecompressionStream) return Promise.reject(new Error('This phone\'s browser is too old to open the checklist. Update the browser, or use Chrome.'));
      return pipe(bytes, new DecompressionStream('deflate-raw')).then(parse);
    },
    // Gutter brackets, stop ends, pops and downpipe clips arrive in one bag or box.
    gutterPack: function (code) { return /^(Quad(LH|RH)SE|QuadBrackets|SquarelineStopend|SquarelineBracket|DP90Pop|PVCDownpipe90_Clip)/.test(String(code)); },
    // Every roller door arrives with a pair of tracks, a pair of brackets (or a hardware box) and a parts bag.
    // A BOM made in the designer lists them (flag 'w'); a BOM from the older system lists the door only. Where a
    // job has roller doors and no such rows, they are worked out here from each door's series and height and added
    // to the end of the door's supplier, so the person on site ticks them off with every door (Nick, 9 Dec 2026).
    // Same codes and wording as the designer, from Steel-Line's Track and Bracket ID Chart:
    //   Series A: BK2P brackets, blue parts bag. Tape on track: 2100 yellow, 2200 red, 2400 dark green, 2600 light blue, 2700/3000 orange.
    //   Series AA: BK5 brackets, green parts bag, aluminium tracks. Tape: 2200/2400 dark blue, 2600/2700/3000 pink.
    //   Series B: hardware box 36B (to 3600, black tape), 42B (4200, grey) or 51C (4800/5100, purple), green parts bag, aluminium tracks.
    doorKit: function (series, h) {
      var tape = series === 'A' ? (h <= 2100 ? 'YELLOW' : h <= 2200 ? 'RED' : h <= 2400 ? 'DARK GREEN' : h <= 2600 ? 'LIGHT BLUE' : 'ORANGE')
        : series === 'AA' ? (h < 2200 ? '' : h <= 2400 ? 'DARK BLUE' : 'PINK')
        : (h <= 3600 ? 'BLACK' : h <= 4200 ? 'GREY' : 'PURPLE');
      var metal = series === 'A' ? '' : 'ALUMINIUM ';
      var out = [['RD-Track-' + series + '-' + h, 2, 'Series ' + series + ' ' + metal + 'door track to suit ' + h + 'H door - ' + (tape ? tape + ' tape on track' : 'tape colour not on the Steel-Line chart, check') + ' (pair, comes with the door)']];
      if (series === 'B') { var box = h <= 3600 ? '36B' : h <= 4200 ? '42B' : '51C'; out.push(['RD-HardwareBox-' + box, 1, 'Series B roller door hardware box ' + box + ' - brackets (comes with the door)']); }
      else { var bk = series === 'A' ? 'BK2P' : 'BK5'; out.push(['RD-Bracket-' + bk, 2, bk + ' bracket, Series ' + series + ' (pair, comes with the door)']); }
      var bag = series === 'A' ? 'Blue' : 'Green';
      out.push(['RD-PartsBag-' + bag, 1, bag + ' parts bag, Series ' + series + ' (attached inside the door)']);
      return out;
    },
    addDoorKits: function (job) {
      var self = this, has = false;
      (job.s || []).forEach(function (sup) { (sup[1] || []).forEach(function (l) { if (l[5] === 'w' || /^RD-(Track|Bracket|HardwareBox|PartsBag)-/.test(String(l[0]))) has = true; }); });
      if (has) return job;
      (job.s || []).forEach(function (sup) {
        var extra = [], by = {};
        (sup[1] || []).forEach(function (l) {
          var m = /(\d{4})\s*H\s*x\s*\d{3,4}\s*W.*\bSeries\s+(AA|A|B)\b.*Roller Door/i.exec(String(l[3] || '')), n = parseFloat(l[1]);
          if (!m || !(n > 0)) return;
          self.doorKit(m[2].toUpperCase(), +m[1]).forEach(function (k) {
            if (by[k[0]]) by[k[0]][1] += k[1] * n; else extra.push(by[k[0]] = [k[0], k[1] * n, '', k[2], '', 'w']);
          });
        });
        extra.forEach(function (k) { sup[1].push(k); });
      });
      return job;
    }
  };
})();
