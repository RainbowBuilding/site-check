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
    gutterPack: function (code) { return /^(Quad(LH|RH)SE|QuadBrackets|SquarelineStopend|SquarelineBracket|DP90Pop|PVCDownpipe90_Clip)/.test(String(code)); }
  };
})();
