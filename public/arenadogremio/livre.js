/* Modo livre: voo por toda a Arena, por dentro e por fora. Acrescentado em gustavobit.com; não faz parte do projeto original.
   app.js chama voa() e situa() a cada quadro e lê daqui onde a câmera está (dentro, sala, nela, rente) para decidir o que desenhar. */
window.CriarLivre = function (A) {
  'use strict';
  var T = A.T, AR = A.AR, INT = A.INT, cam = A.cam, olhar = A.olhar, lim = A.lim, $ = function (s) { return document.querySelector(s); }, V = function (x, y, z) { return new T.Vector3(x, y, z); };
  // a esplanada, o gramado e as salas de baixo ficam 7 m acima da rua
  var BASE = 7, FUNDO = 54, RAIO = 2600, TETO = 900;
  // dentro: não se vê a cidade; nela: sala onde a câmera está; sala: a que precisa ser desenhada; rente: baixo, na esplanada
  var LV = { dentro: false, bacia: false, nela: '', sala: '', rente: false };

  // ---- onde dá para voar
  var borda = AR.dados.borda;
  function naEsplanada(x, z) {
    var d = false;
    for (var i = 0, j = borda.length - 1; i < borda.length; j = i++) {
      var a = borda[i], b = borda[j];
      if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) d = !d;
    }
    return d;
  }
  // contorno da fachada: menor que 1 é dentro do estádio
  function contorno(x, z) { return Math.pow(Math.pow(Math.abs(x) / 128, 2.5) + Math.pow(Math.abs(z) / 114, 2.5), .4); }
  // anel de arquibancada mais baixo neste ponto e a altura do degrau
  function degrau(q) {
    var m = null;
    AR.ANEIS.forEach(function (_, t) {
      var b = AR.blocoEm(t, q.u); if (!AR.existe(t, b)) return;
      var a = AR.anelDe(t, b); if (q.r < a.r0 || q.r > a.r1) return;
      var y = a.y0 + (a.y1 - a.y0) * (q.r - a.r0) / (a.r1 - a.r0); if (!m || y < m.y) m = { y: y, t: t, b: b };
    });
    return m;
  }
  // altura mínima da câmera. Atrás da última fila o estádio é tratado como maciço até o alto da cobertura, que desce para a borda
  function chao(x, z) {
    if (!naEsplanada(x, z)) return 1.2;
    if (contorno(x, z) > 1) return BASE + .9;
    var q = AR.inversa(x, z); if (!q || q.r < 13.6) return BASE + .5;
    var d = q.r <= FUNDO ? degrau(q) : null; if (d) return BASE + d.y + 1.9;
    var f = lim((q.r - FUNDO) / 26, 0, 1); return BASE + 45.8 - 7.5 * f * f;
  }

  // ---- salas: entra-se por onde se entra de verdade. boca: ponto de entrada, para carregar e mostrar a sala antes de chegar
  var SALAS = {
    tunel: { alto: 2.6, boca: [V(7.656, 8.5, -42)], ve: 48, fora: false, passa: [[5.9, 9.4, -41, -39.5]] },
    saguao: { alto: 4.7, boca: [V(-8, 9, -112), V(8, 9, -112)], ve: 70, fora: true, passa: [[-13.6, 13.6, -117.5, -109]] },
    corredor: { alto: 3.1, boca: [], ve: 26, fora: false, passa: [] }
  };
  INT.piso('corredor').r.slice(1).forEach(function (r) { SALAS.corredor.boca.push(V((r[0] + r[1]) / 2, BASE + INT.piso('corredor').y + 1.5, r[3])); });
  function pronta(n) { return !!(INT.S[n] && INT.S[n].piso && INT.S[n].piso.length && (n !== 'tunel' || (INT.S.vest && INT.S.vest.piso && INT.S.vest.piso.length))); }
  function em(l, x, z) { return l.some(function (r) { return x > r[0] && x < r[1] && z > r[2] && z < r[3]; }); }
  function emSala(x, y, z) {
    for (var n in SALAS) {
      var s = SALAS[n], c = INT.piso(n), h = y - BASE - c.y;
      if (h > -.5 && h < s.alto + .6 && (em(c.r, x, z) || em(s.passa, x, z)) && pronta(n)) return n;
    }
    return '';
  }
  var pedidas = {};
  function pede(n) { if (!pedidas[n]) pedidas[n] = INT.abrir(n).catch(function (e) { pedidas[n] = null; throw e; }); return pedidas[n]; }

  // ---- movimento
  var NIVEIS = [['Lento', 7], ['Normal', 22], ['Rápido', 65]], nivel = 1, vel = V(0, 0, 0), quer = V(0, 0, 0), sobe = 0, lente = 0, folga = 10;
  // um passo com colisão: desliza na parede e, se insistir contra ela, sobe por ela. As catracas do saguão são baixas e dá para passar por cima
  function passo(p, dx, dy, dz) {
    var n = emSala(p.x, p.y, p.z), y = p.y + dy;
    var livre = function (x, z) {
      if (n) { var c = INT.piso(n), h = y - BASE - c.y; if (em(c.o.filter(function (r) { return h < 1.45 || r[1] - r[0] > .8; }), x, z)) return false; if (em(c.r, x, z) || em(SALAS[n].passa, x, z)) return true; return chao(x, z) - y < 1.6; }
      return !!emSala(x, y, z) || chao(x, z) - y < 1.6;
    };
    var bateu = false;
    if (livre(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; } else if (livre(p.x + dx, p.z)) { p.x += dx; bateu = Math.abs(dz) > Math.abs(dx); } else if (livre(p.x, p.z + dz)) { p.z += dz; bateu = Math.abs(dx) > Math.abs(dz); } else bateu = true;
    if (bateu && !n) y += Math.hypot(dx, dz) * .8;
    n = emSala(p.x, y, p.z);
    if (n) { var b = BASE + INT.piso(n).y; p.y = lim(y, b + .4, b + SALAS[n].alto); return; }
    var c = chao(p.x, p.z); if (y < c) y = Math.min(c, Math.max(y, p.y) + .35);       // degrau baixo: sobe macio
    p.y = Math.min(y, TETO);
  }
  function apertou() { var t = A.tec(), j = A.joy(); return t.w || t.s || t.a || t.d || t.e || t.q || t.c || t[' '] || sobe || j[0] || j[1]; }
  LV.voa = function (dt) {
    var t = A.tec(), j = A.joy(), fr = (t.w ? 1 : 0) - (t.s ? 1 : 0) - j[1], la = (t.d ? 1 : 0) - (t.a ? 1 : 0) + j[0], al = lim((t.e || t[' '] ? 1 : 0) - (t.q || t.c ? 1 : 0) + sobe, -1, 1);
    var cp = Math.cos(olhar.pitch), sy = Math.sin(olhar.yaw), cy = Math.cos(olhar.yaw);
    quer.set(sy * cp * fr - cy * la, Math.sin(olhar.pitch) * fr + al, cy * cp * fr + sy * la); if (quer.lengthSq() > 1) quer.normalize();
    // nas salas anda devagar; longe do estádio, quanto mais distante, mais rápido
    var v = LV.nela ? Math.min(NIVEIS[nivel][1], 5) * (t.shift ? 2 : 1) : NIVEIS[nivel][1] * lim(folga / 70, 1, 7) * (t.shift ? 3 : 1);
    vel.lerp(quer.multiplyScalar(v), 1 - Math.exp(-dt * 6)); if (vel.lengthSq() < 1e-4) vel.set(0, 0, 0);
    if (lente > 0) { lente -= dt; cam.fov += (abertura() - cam.fov) * (1 - Math.exp(-dt * 6)); cam.updateProjectionMatrix(); }
    var d = vel.length() * dt; if (!d) return;
    var n = Math.min(40, Math.ceil(d / 1.2)), k = dt / n, p = cam.position; while (n--) passo(p, vel.x * k, vel.y * k, vel.z * k);
    var r = Math.hypot(p.x, p.z); if (r > RAIO) { p.x *= RAIO / r; p.z *= RAIO / r; }
  };
  function abertura() { return A.retrato() ? 74 : 62; }
  LV.lente = function () { lente = 1.2; };
  LV.entra = function () {
    vel.set(0, 0, 0); sobe = 0; LV.lente(); LV.nela = LV.sala = ''; LV.dentro = false; if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    var p = cam.position; if (!emSala(p.x, p.y, p.z)) p.y = Math.max(p.y, chao(p.x, p.z)); situa(true);
    if (A.compacto.matches || matchMedia('(pointer:coarse)').matches) A.aviso('Arraste para olhar e voe com o botão redondo');
  };

  // ---- em que parte da Arena a câmera está
  var nome = '';
  function situa(quieto) {
    if (!quieto && A.viajando() && apertou()) A.parar();                                 // mexer durante a viagem devolve o comando
    var p = cam.position, n = emSala(p.x, p.y, p.z), k = contorno(p.x, p.z), q = AR.inversa(p.x, p.z), esp = naEsplanada(p.x, p.z);
    var nela = n === 'tunel' ? INT.qual('tunel', p) : n, bacia = !n && k < 1 && (!q || q.r <= FUNDO) && p.y < BASE + 40;
    var alto = A.teto() ? 47 : 28, dentro = n ? n !== 'saguao' : bacia && p.y < (LV.dentro ? alto + 2 : alto), sala = nela;
    // sala vizinha: carrega ao se aproximar e aparece pela porta
    if (!n) { var perto = 1; for (var m in SALAS) { var s = SALAS[m]; if (s.fora === bacia) continue; s.boca.forEach(function (b) { var d = p.distanceTo(b) / s.ve; if (d < 1.8) pede(m).catch(function () {}); if (d < perto && pronta(m)) { perto = d; sala = m; } }); } }
    LV.bacia = bacia; folga = Math.min(p.y - (esp ? BASE : 0), Math.max((k - 1) * 120, p.y - 52)); LV.sala = sala; LV.rente = !dentro && !n && esp && p.y < 22;
    var novo = nela ? INT.LISTA[nela] : bacia ? !q || q.r < 14 ? 'Gramado' : setor(q, p.y) : k < 1 ? 'Cobertura' : esp ? 'Esplanada' : 'Bairro Humaitá';
    if (nela !== LV.nela || dentro !== LV.dentro) { LV.nela = nela; LV.dentro = dentro; nome = novo; if (!quieto) A.ambiente(); } else if (novo !== nome) { nome = novo; if (!quieto) $('#dica').innerHTML = LV.dica(); }
    // torcida e jogo só são desenhados de onde dá para ver: de dentro, por cima da abertura ou sem a cobertura
    if (!quieto) AR.torcida.visible = A.JG.grupo.visible = n ? nela === 'tunel' || nela === 'corredor' : bacia || ((p.y > 54 || !A.teto()) && Math.hypot(p.x, p.z) < 420);
  }
  LV.situa = function () { situa(false); };
  function setor(q, y) { var m = null; AR.ANEIS.forEach(function (_, t) { var b = AR.blocoEm(t, q.u); if (!AR.existe(t, b)) return; var a = AR.anelDe(t, b), h = a.y0 + (a.y1 - a.y0) * (q.r - a.r0) / (a.r1 - a.r0); if (q.r >= a.r0 && q.r <= a.r1 && (m === null || h + BASE < y)) m = AR.setor(t, b); }); return m || 'Arquibancada'; }
  LV.dica = function () { return nome + '<small>W A S D para voar, arraste para olhar<br>E sobe, Q desce, Shift acelera</small>'; };
  // plano de corte da câmera: curto perto das coisas, longo no alto, para o chão distante não tremer
  LV.corte = function () { return LV.nela ? .09 : LV.dentro ? .2 : lim(folga * .04, .15, 8); };

  // ---- viagens até os lugares
  function noAnel(num, r, y) { var tb = AR.acharNumero(num), p = AR.P(AR.ub(tb[0], tb[1]), r, 0); return V(p.x, BASE + y, p.z); }
  var DEST = [
    ['Gramado', function () { return { p: V(-24, 9, 14), a: V(30, 13, -8) }; }],
    ['Torcida da Geral', function () { return { p: V(40, 13, -3), a: V(74, 17, 3) }; }],
    ['Última fila', function () { return { p: noAnel(428, 52.5, 36), a: V(0, 6, 0) }; }],
    ['Cobertura', function () { return { p: V(-104, 66, -78), a: V(10, 14, 6) }; }],
    ['Vestiário', 'vest'], ['Túnel', 'tunel'], ['Saguão', 'saguao'], ['Corredor de cima', 'corredor'],
    ['Vamos Grêmio!', function () { return A.alvoDe('esplanada'); }],
    ['Estátua do Renato', function () { return A.alvoDe('estatua'); }],
    ['Bairro', function () { return { p: V(-330, 92, 380), a: V(20, 10, -30) }; }]
  ];
  var vez = 0;
  function vai(i) {
    var d = DEST[i], id = ++vez; menu(false); vel.set(0, 0, 0);
    if (typeof d[1] === 'string') {
      if (!pronta(d[1] === 'vest' ? 'tunel' : d[1])) A.aviso('Abrindo ' + d[0].toLowerCase());
      pede(d[1] === 'vest' ? 'tunel' : d[1]).then(function () { if (id !== vez || A.modo() !== 'livre') return; A.corte(function () { if (A.modo() !== 'livre') return; if (A.viajando()) A.parar(); var o = INT.inicio(d[1]); A.mirar(o.p, o.a, abertura()); }); }, function () { A.aviso('Não foi possível abrir. Tente de novo.'); });
      return;
    }
    var o = d[1](), c = cam.position, chega = { p: o.p, a: o.a, f: o.f || abertura(), o: 0 };
    if (LV.nela) return A.corte(function () { if (id === vez && A.modo() === 'livre') A.mirar(o.p, o.a, chega.f); });
    var ha = bacia(c), hb = bacia(o.p), L = c.distanceTo(o.p), meio = [];
    if (hb && !ha) meio = [V(o.p.x * .25, Math.max(95, c.y * .5), o.p.z * .25 + 1), V(o.p.x * .5, 46, o.p.z * .5)];
    else if (ha && !hb) meio = [V(c.x * .45, 56, c.z * .45), V(o.p.x * .3, 120, o.p.z * .3)];
    else if (!ha && L > 90) meio = [V((c.x + o.p.x) / 2, Math.max(105, (c.y + o.p.y) / 2 + 30), (c.z + o.p.z) / 2)];
    A.voar(chega, lim(1.2 + L / 130, 1.2, 4), meio, function () { A.mirar(o.p, o.a); });
  }
  function bacia(p) { var q = AR.inversa(p.x, p.z); return contorno(p.x, p.z) < 1 && (!q || q.r <= FUNDO) && p.y < BASE + 40; }

  // ---- botões
  var bIr = $('#l-ir'), bVel = $('#l-vel'), mn = $('#l-menu');
  function menu(v) { mn.hidden = !v; bIr.setAttribute('aria-expanded', String(v)); }
  function rotulo() { bVel.lastElementChild.textContent = NIVEIS[nivel][0]; }
  DEST.forEach(function (d, i) { var b = document.createElement('button'); b.textContent = d[0]; b.onclick = function () { b.blur(); vai(i); }; mn.appendChild(b); });
  bIr.onclick = function () { menu(mn.hidden); }; bVel.onclick = function () { nivel = (nivel + 1) % NIVEIS.length; rotulo(); bVel.blur(); }; rotulo();
  $('#cena').addEventListener('pointerdown', function () { menu(false); });
  [].forEach.call(document.querySelectorAll('#l-altura button'), function (b) {
    var solta = function () { sobe = 0; b.classList.remove('on'); };
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* sem captura */ } sobe = +b.dataset.y; b.classList.add('on'); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { b.addEventListener(n, solta); });
    b.addEventListener('touchstart', function (e) { e.preventDefault(); }, { passive: false }); b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });
  // a barra de espaço sobe: não pode acionar o botão que ficou com o foco
  addEventListener('keydown', function (e) {
    if (A.modo() !== 'livre' || (e.target.closest && e.target.closest('dialog,input'))) return;
    if (e.key === ' ') { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); }
    if (e.key === 'Escape' && !mn.hidden) { e.stopImmediatePropagation(); menu(false); }
  }, true);
  addEventListener('keyup', function (e) { if (e.key === ' ' && A.modo() === 'livre') e.preventDefault(); }, true);
  LV.painel = function (v) { if (!v) { menu(false); sobe = 0; vez++; } };

  // ---- etiquetas que aparecem no voo: as de fora só fora, as de dentro só dentro, e somem de perto
  function marca(t, x, y, z, dentro, i) { var k = A.pino(t, x, y, z, ['livre'], i === undefined ? null : function () { this.blur(); vai(i); }), c = V(x, y, z); k.s = function () { return !LV.nela && LV.bacia === dentro && cam.position.distanceTo(c) > (dentro ? 14 : 30); }; }
  var es = AR.dados.estatua, le = A.letreiro;
  marca('Túnel', 7.656, 11, -43, true, 5); marca('Geral', 66, 20, 0, true, 1);
  marca('Estátua do Renato', es[0], 13.5, es[1], false, 9); marca('Vamos Grêmio!', le.x, 17, le.z, false, 8); marca('Portão Oeste', 0, 14.5, -114, false, 6);
  marca('Freeway', 245, 14, -262, false); marca('Rio Gravataí', 800, 10, 300, false); marca('Delta do Jacuí', -980, 10, -690, false);
  return LV;
};
