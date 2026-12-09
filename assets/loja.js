/* ============================================================
   IDE Preparação Familiar — motor da loja (catálogo, produto, carrinho)
   Lê /data/produtos.json e renderiza. Carrinho no localStorage.
   Uma mesma função roteia pela presença de #catalogo / #produto / #carrinho-app.
   ============================================================ */
(function () {
  "use strict";
  var WA = "5561993461237";                 // WhatsApp de contato/suporte
  var DATA_URL = "/data/produtos.json";
  var CART_KEY = "ide_cart";
  var _cache = null;

  // ---------- utilidades ----------
  function brl(n) { return (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function waLink(nome) { return "https://wa.me/" + WA + "?text=" + encodeURIComponent("Olá! Tenho interesse no produto: " + nome + ". Pode me passar valores e prazo de entrega?"); }

  // ---------- carrinho (localStorage) ----------
  function getCart() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; } }
  function saveCart(c) { try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch (e) {} updateBadge(); }
  function cartCount() { return getCart().reduce(function (s, i) { return s + (i.qty || 0); }, 0); }
  function addToCart(slug, qty) {
    qty = qty || 1; var c = getCart(); var f = null;
    for (var i = 0; i < c.length; i++) if (c[i].slug === slug) f = c[i];
    if (f) f.qty += qty; else c.push({ slug: slug, qty: qty });
    saveCart(c);
  }
  function setQty(slug, qty) {
    var c = getCart(); var out = [];
    for (var i = 0; i < c.length; i++) { if (c[i].slug === slug) { if (qty > 0) out.push({ slug: slug, qty: qty }); } else out.push(c[i]); }
    saveCart(out);
  }
  function removeFromCart(slug) { saveCart(getCart().filter(function (i) { return i.slug !== slug; })); }
  function updateBadge() {
    var n = cartCount();
    document.querySelectorAll(".cart-count").forEach(function (el) { el.textContent = n; el.hidden = n <= 0; });
  }

  // ---------- frete (estimativa por região, pelo 1º dígito do CEP) ----------
  var FRETE_KEY = "ide_frete";
  function digitsOnly(s) { return String(s == null ? "" : s).replace(/\D/g, ""); }
  function cepMask(v) { var c = digitsOnly(v).slice(0, 8); return c.length > 5 ? c.slice(0, 5) + "-" + c.slice(5) : c; }
  function getFrete() { try { return JSON.parse(localStorage.getItem(FRETE_KEY)) || null; } catch (e) { return null; } }
  function saveFrete(f) { try { f ? localStorage.setItem(FRETE_KEY, JSON.stringify(f)) : localStorage.removeItem(FRETE_KEY); } catch (e) {} }
  function calcFrete(data, cep, subtotal) {
    var c = digitsOnly(cep);
    if (c.length !== 8) return { ok: false, error: "cep_invalido" };
    var conf = (data && data.frete) || {};
    if (conf.gratis_acima_de != null && subtotal >= conf.gratis_acima_de) return { ok: true, cep: c, faixa: "Frete grátis", valor: 0 };
    var d = parseInt(c.charAt(0), 10), faixa = null, valor = null;
    (conf.tabela || []).forEach(function (t) { if (t.digitos && t.digitos.indexOf(d) > -1) { faixa = t.faixa; valor = t.valor; } });
    if (valor == null) return { ok: false, error: "regiao" };
    return { ok: true, cep: c, faixa: faixa, valor: valor };
  }

  // ---------- dados ----------
  function load() {
    if (_cache) return Promise.resolve(_cache);
    return fetch(DATA_URL).then(function (r) { return r.json(); }).then(function (d) { _cache = d; return d; });
  }
  function bySlug(data, slug) {
    var ps = (data && data.produtos) || [];
    for (var i = 0; i < ps.length; i++) if (ps[i].slug === slug && !ps[i].oculto) return ps[i]; // oculto = fora da loja
    return null;
  }
  function currentSlug() {
    var q = new URLSearchParams(location.search).get("p");
    if (q) return q;
    var parts = location.pathname.replace(/\/+$/, "").split("/");
    var last = parts[parts.length - 1];
    return (last && last !== "produto") ? last : null;
  }

  // ícone genérico para produtos sem foto
  function placeholderIcon() {
    return '<div class="ph-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg></div>';
  }
  // preço cobrado: o promocional, quando existe e é menor
  function precoFinal(p) {
    return (p.preco_promo != null && (p.preco == null || p.preco_promo < p.preco)) ? p.preco_promo : p.preco;
  }
  function precoHTML(p) {
    var v = precoFinal(p);
    if (v == null) return p.checkout === "hubla" ? "" : '<span class="price-consulta">Sob consulta</span>';
    var cents = (v % 1 === 0) ? ",00" : ("," + v.toFixed(2).split(".")[1]);
    var reais = Math.floor(v);
    var de = (v !== p.preco && p.preco != null) ? '<span class="price-old">' + brl(p.preco) + "</span>" : "";
    var suf = p.preco_sufixo ? '<span class="price-suf">' + esc(p.preco_sufixo) + "</span>" : "";
    return de + '<span class="price" style="font-size:1.7rem"><span class="cur">R$</span>' + reais.toLocaleString("pt-BR") + '<span style="font-size:.6em;vertical-align:top">' + cents + "</span>" + suf + "</span>";
  }

  // ---------- CATÁLOGO (/loja) ----------
  // HTML do catálogo — usado no navegador e pelo gerador das páginas estáticas
  function catalogHTML(data) {
    var cats = data.categorias || [];
    var ps = (data.produtos || []).slice();
    // destaque primeiro dentro de cada categoria
    var html = "", n = 0;
    cats.forEach(function (cat) {
      var items = ps.filter(function (p) { return p.categoria === cat && !p.oculto; });
      if (!items.length) return;
      items.sort(function (a, b) { return (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0); });
      html += '<section class="cat"><h2 class="cat-title">' + esc(cat) + "</h2><div class=\"prod-grid\">";
      items.forEach(function (p) { html += cardHTML(p, n++); });
      html += "</div></section>";
    });
    return html || "<p>Catálogo em breve.</p>";
  }
  function renderCatalog() {
    var host = document.getElementById("catalogo");
    load().then(function (data) {
      host.innerHTML = catalogHTML(data);
    }).catch(function () { if (!host.querySelector(".cat")) host.innerHTML = "<p>Não foi possível carregar o catálogo agora.</p>"; });
  }
  // ordem = posição no catálogo; as primeiras imagens carregam sem esperar a rolagem
  function cardHTML(p, ordem) {
    var href = p.pagina || ("/produto/" + p.slug);
    var carga = ordem < 2 ? (ordem === 0 ? ' fetchpriority="high"' : "") : ' loading="lazy"';
    var media = (p.imagens && p.imagens[0])
      ? '<img' + carga + ' src="' + esc(p.imagens[0]) + '" width="1200" height="750" alt="' + esc(p.imagem_alt || p.nome) + '">'
      : placeholderIcon();
    var badges = "";
    if (p.selo) badges += '<span class="badge badge-orange card-badge">' + esc(p.selo) + "</span>";
    else if (p.destaque) badges += '<span class="badge badge-orange card-badge">Carro-chefe</span>';
    else if (!p.disponivel) badges += '<span class="badge badge-soon card-badge">Em breve</span>';
    else if (p.sob_encomenda) badges += '<span class="badge badge-encomenda card-badge">Sob encomenda</span>';
    var cta = !p.disponivel ? '<span class="card-cta muted">Em breve</span>'
      : '<span class="card-cta">' + (p.pagina ? "Conhecer →" : "Ver produto →") + "</span>";
    return '<a class="prod-card" href="' + href + '">' +
      '<div class="prod-media">' + media + badges + "</div>" +
      '<div class="prod-info"><h3>' + esc(p.nome) + "</h3>" +
      '<p class="prod-resumo">' + esc(p.resumo || "") + "</p>" +
      '<div class="prod-foot">' + precoHTML(p) + cta + "</div></div></a>";
  }

  // ---------- PRODUTO (/produto/:slug) ----------
  // HTML da página de produto — usado no navegador e pelo gerador das páginas estáticas
  function productHTML(p) {
      // galeria
      var gallery;
      if (p.imagens && p.imagens.length) {
        var main = '<img id="pmain" src="' + esc(p.imagens[0]) + '" width="1200" height="750" fetchpriority="high" alt="' + esc(p.imagem_alt || p.nome) + '">';
        var thumbs = "";
        if (p.imagens.length > 1) {
          thumbs = '<div class="thumbs">' + p.imagens.map(function (src, i) {
            return '<button class="thumb' + (i === 0 ? " active" : "") + '" data-src="' + esc(src) + '" aria-label="Foto ' + (i + 1) + '"><img src="' + esc(src) + '" alt=""></button>';
          }).join("") + "</div>";
        }
        gallery = '<div class="p-gallery"><div class="p-main">' + main + "</div>" + thumbs + "</div>";
      } else {
        gallery = '<div class="p-gallery"><div class="p-main ph">' + placeholderIcon() + "</div></div>";
      }

      // selos
      var selos = "";
      if (p.destaque) selos += '<span class="badge badge-orange">Carro-chefe da IDE</span> ';
      if (p.sob_encomenda) selos += '<span class="badge badge-encomenda">Sob encomenda</span> ';
      if (p.tipo === "digital") selos += '<span class="badge badge-blue">Material digital</span> ';

      // aviso de produção
      var aviso = p.sob_encomenda
        ? '<div class="aviso"><strong>Feito sob encomenda.</strong> Cada peça é confeccionada à mão e enviada em até ' + (p.prazo_producao_dias || 10) + ' dias após a confirmação do pagamento.</div>'
        : (p.tipo === "digital" ? '<div class="aviso ok"><strong>Acesso imediato.</strong> Assim que o pagamento é aprovado, o material fica liberado na sua área de compras da Hubla.</div>' : "");

      // características
      var carac = (p.caracteristicas && p.caracteristicas.length)
        ? '<ul class="carac">' + p.caracteristicas.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>" : "";

      // preço
      var precoBloco = p.preco != null
        ? '<div class="p-price">' + precoHTML(p) + (p.sob_encomenda ? '<span class="p-price-note">+ frete a combinar</span>' : "") + "</div>"
        : (p.checkout === "hubla"
            ? '<div class="p-price"><span class="p-price-note">Veja o preço na página de pagamento segura.</span></div>'
            : '<div class="p-price"><span class="price-consulta">Valor sob consulta</span></div>');

      // CTA conforme tipo de checkout
      var cta = "";
      if (!p.disponivel || p.checkout === "soon") {
        cta = '<span class="btn btn-disabled btn-block">Em breve</span>';
      } else if (p.checkout === "mercadopago") {
        cta = '<div class="qty"><button class="qbtn" id="qminus" aria-label="Menos">−</button><span id="qval">1</span><button class="qbtn" id="qplus" aria-label="Mais">+</button></div>' +
          '<button class="btn btn-accent btn-block" id="addcart">Adicionar ao carrinho</button>' +
          '<a class="btn btn-ghost btn-block" href="' + waLink(p.nome) + '" target="_blank" rel="noopener">Tirar dúvida no WhatsApp</a>';
      } else if (p.checkout === "hubla") {
        cta = '<a class="btn btn-accent btn-block" href="' + esc(p.link || "#") + '">Comprar agora</a>';
        if (p.tipo === "fisico") cta += '<a class="btn btn-ghost btn-block" href="' + waLink(p.nome) + '" target="_blank" rel="noopener">Tirar dúvida no WhatsApp</a>';
      } else { // whatsapp
        cta = '<a class="btn btn-wa btn-block" href="' + waLink(p.nome) + '" target="_blank" rel="noopener">Comprar pelo WhatsApp</a>' +
          '<p class="p-price-note" style="margin-top:8px">Peça feita sob encomenda — combinamos valor, frete e prazo no WhatsApp.</p>';
      }

      return '<nav class="crumbs"><a href="/loja">Loja</a> <span>/</span> <span>' + esc(p.categoria) + "</span></nav>" +
        '<div class="p-layout">' +
          gallery +
          '<div class="p-buy">' +
            '<div class="p-selos">' + selos + "</div>" +
            "<h1>" + esc(p.nome) + "</h1>" +
            '<p class="p-resumo">' + esc(p.resumo || "") + "</p>" +
            precoBloco +
            '<div class="p-cta">' + cta + "</div>" +
            aviso +
          "</div>" +
        "</div>" +
        '<div class="p-detail"><h2>Descrição</h2><p>' + esc(p.descricao || "") + "</p>" + (carac ? "<h2>Características</h2>" + carac : "") + "</div>";
  }

  function renderProduct() {
    var host = document.getElementById("produto");
    var slug = currentSlug();
    load().then(function (data) {
      var p = bySlug(data, slug);
      if (!p) { host.innerHTML = '<div class="wrap" style="padding:60px 24px;text-align:center"><h1>Produto não encontrado</h1><p style="margin-top:12px"><a href="/loja">← Voltar ao catálogo</a></p></div>'; return; }
      document.title = p.nome + " | IDE Preparação Familiar";
      host.innerHTML = productHTML(p);

      // interações
      var thumbBtns = host.querySelectorAll(".thumb");
      thumbBtns.forEach(function (b) {
        b.addEventListener("click", function () {
          document.getElementById("pmain").src = b.getAttribute("data-src");
          thumbBtns.forEach(function (t) { t.classList.remove("active"); });
          b.classList.add("active");
        });
      });
      if (p.checkout === "mercadopago" && p.disponivel) {
        var q = 1, qval = document.getElementById("qval");
        document.getElementById("qminus").addEventListener("click", function () { if (q > 1) { q--; qval.textContent = q; } });
        document.getElementById("qplus").addEventListener("click", function () { q++; qval.textContent = q; });
        document.getElementById("addcart").addEventListener("click", function () {
          addToCart(p.slug, q);
          this.textContent = "Adicionado ✓";
          var self = this; setTimeout(function () { self.textContent = "Adicionar ao carrinho"; }, 1400);
        });
      }
    }).catch(function () { if (!host.querySelector("h1")) host.innerHTML = '<div class="wrap" style="padding:60px 24px"><p>Não foi possível carregar o produto.</p></div>'; });
  }

  // ---------- CARRINHO (/carrinho) ----------
  function renderCart() {
    var host = document.getElementById("carrinho-app");
    load().then(function (data) {
      var cart = getCart();
      var items = cart.map(function (i) { var p = bySlug(data, i.slug); return p ? { p: p, qty: i.qty } : null; }).filter(Boolean);
      if (!items.length) {
        host.innerHTML = '<div class="cart-empty"><h1>Seu carrinho está vazio</h1><p>Explore o catálogo e adicione os itens que quiser.</p><a class="btn btn-accent" href="/loja">Ver produtos</a></div>';
        return;
      }
      var subtotal = 0, temEncomenda = false;
      var rows = items.map(function (it) {
        var line = (precoFinal(it.p) || 0) * it.qty; subtotal += line;
        if (it.p.sob_encomenda) temEncomenda = true;
        var media = (it.p.imagens && it.p.imagens[0]) ? '<img src="' + esc(it.p.imagens[0]) + '" alt="">' : placeholderIcon();
        return '<div class="cart-row" data-slug="' + esc(it.p.slug) + '">' +
          '<a class="cart-thumb" href="/produto/' + esc(it.p.slug) + '">' + media + "</a>" +
          '<div class="cart-mid"><a class="cart-name" href="/produto/' + esc(it.p.slug) + '">' + esc(it.p.nome) + "</a>" +
            '<div class="cart-unit">' + brl(precoFinal(it.p)) + " cada</div>" +
            '<button class="cart-remove" data-slug="' + esc(it.p.slug) + '">Remover</button></div>' +
          '<div class="cart-right"><div class="qty"><button class="qbtn" data-act="minus" data-slug="' + esc(it.p.slug) + '">−</button>' +
            '<span>' + it.qty + '</span><button class="qbtn" data-act="plus" data-slug="' + esc(it.p.slug) + '">+</button></div>' +
            '<div class="cart-line">' + brl(line) + "</div></div></div>";
      }).join("");

      // frete guardado (revalida contra o subtotal atual)
      var frete = getFrete();
      if (frete && frete.cep) { var rc = calcFrete(data, frete.cep, subtotal); frete = rc.ok ? rc : null; saveFrete(frete); }
      var total = subtotal + (frete ? frete.valor : 0);
      var freteLinha = frete
        ? (frete.valor === 0 ? '<span style="color:var(--green-600);font-weight:700">Grátis</span>' : brl(frete.valor))
        : '<span class="muted">calcule abaixo</span>';

      host.innerHTML =
        '<div class="cart-grid"><div class="cart-list"><h1>Seu carrinho</h1>' + rows + "</div>" +
        '<aside class="cart-summary"><h2>Resumo</h2>' +
          '<div class="sum-row"><span>Subtotal</span><span>' + brl(subtotal) + "</span></div>" +
          '<div class="frete-calc"><label for="cep">Calcular frete</label>' +
            '<div class="frete-input"><input id="cep" inputmode="numeric" maxlength="9" placeholder="Digite seu CEP" value="' + (frete ? cepMask(frete.cep) : "") + '">' +
            '<button class="btn btn-ghost btn-sm" id="calc-frete" type="button">Calcular</button></div>' +
            '<div id="frete-result" class="frete-result"' + (frete ? "" : " hidden") + ">" + (frete ? "Entrega para " + esc(frete.faixa) : "") + "</div>" +
          "</div>" +
          '<div class="sum-row"><span>Frete</span><span>' + freteLinha + "</span></div>" +
          '<div class="sum-total"><span>Total</span><span>' + brl(total) + "</span></div>" +
          (temEncomenda ? '<div class="aviso">Há itens <strong>feitos sob encomenda</strong> — produção e envio em até 10 dias após o pagamento.</div>' : "") +
          '<button class="btn btn-accent btn-block" id="checkout">Finalizar compra</button>' +
          '<div id="checkout-msg" class="checkout-msg" hidden></div>' +
          '<a class="btn btn-ghost btn-block" href="/loja">Continuar comprando</a>' +
        "</aside></div>";

      host.querySelectorAll(".qbtn").forEach(function (b) {
        b.addEventListener("click", function () {
          var slug = b.getAttribute("data-slug"), act = b.getAttribute("data-act");
          var cur = 0; getCart().forEach(function (i) { if (i.slug === slug) cur = i.qty; });
          setQty(slug, act === "plus" ? cur + 1 : cur - 1);
          renderCart();
        });
      });
      host.querySelectorAll(".cart-remove").forEach(function (b) {
        b.addEventListener("click", function () { removeFromCart(b.getAttribute("data-slug")); renderCart(); });
      });
      // frete
      var cepInput = document.getElementById("cep"), freteResult = document.getElementById("frete-result");
      if (cepInput) cepInput.addEventListener("input", function () { cepInput.value = cepMask(cepInput.value); });
      function doCalc() {
        var r = calcFrete(data, cepInput.value, subtotal);
        if (r.ok) { saveFrete(r); renderCart(); return; }
        freteResult.hidden = false;
        freteResult.className = "frete-result erro";
        freteResult.textContent = r.error === "cep_invalido"
          ? "Digite um CEP válido (8 números)."
          : "Não atendemos esse CEP pelo cálculo automático — fale no WhatsApp.";
      }
      var calcBtn = document.getElementById("calc-frete");
      if (calcBtn) calcBtn.addEventListener("click", doCalc);
      if (cepInput) cepInput.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); doCalc(); } });
      document.getElementById("checkout").addEventListener("click", startCheckout);
    }).catch(function () { host.innerHTML = "<p>Não foi possível carregar o carrinho.</p>"; });
  }

  function startCheckout() {
    var btn = document.getElementById("checkout");
    var msg = document.getElementById("checkout-msg");
    btn.disabled = true; btn.textContent = "Preparando pagamento...";
    fetch("/api/checkout", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itens: getCart(), cep: (getFrete() || {}).cep || "" })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (res && res.init_point) { location.href = res.init_point; return; }
      msg.hidden = false;
      msg.innerHTML = res && res.error === "nao_configurado"
        ? "O pagamento online ainda está sendo configurado. Por enquanto, finalize pelo WhatsApp: <a href=\"https://wa.me/" + WA + "\" target=\"_blank\" rel=\"noopener\">falar agora</a>."
        : "Não foi possível iniciar o pagamento agora. Tente novamente ou fale no <a href=\"https://wa.me/" + WA + "\" target=\"_blank\" rel=\"noopener\">WhatsApp</a>.";
      btn.disabled = false; btn.textContent = "Finalizar compra";
    }).catch(function () {
      msg.hidden = false;
      msg.innerHTML = "Falha de conexão. Fale no <a href=\"https://wa.me/" + WA + "\" target=\"_blank\" rel=\"noopener\">WhatsApp</a>.";
      btn.disabled = false; btn.textContent = "Finalizar compra";
    });
  }

  // ---------- gerador de páginas estáticas (Node: scripts/gerar-paginas-loja.js) ----------
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { catalogHTML: catalogHTML, productHTML: productHTML, precoFinal: precoFinal, esc: esc };
    return;
  }

  // ---------- roteador ----------
  document.addEventListener("DOMContentLoaded", function () {
    updateBadge();
    if (document.getElementById("catalogo")) renderCatalog();
    if (document.getElementById("produto")) renderProduct();
    if (document.getElementById("carrinho-app")) renderCart();
  });
})();
