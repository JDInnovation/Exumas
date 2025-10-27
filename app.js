
// ===== Utilities =====
function load(key){ try{ return JSON.parse(localStorage.getItem(key)); }catch{ return null; } }
function save(key, val){ localStorage.setItem(key, JSON.stringify(val)); }
function uid(){ return ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16)); }
function todayISO(){ const d = new Date(); const tzOffset = d.getTimezoneOffset()*60000; return new Date(Date.now()-tzOffset).toISOString().slice(0,10); }
function fmtDate(iso){ if(!iso) return "-"; const d=new Date(iso+"T00:00:00"); return d.toLocaleDateString(); }
function toast(msg){ const el=document.getElementById("toast"); if(!el) return; el.textContent = msg; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"), 1800); }
const ROLES = { ADMIN:"admin", GESTOR:"gestor", CLIENTE:"cliente", ARMAZEM:"armazem", FATURACAO:"faturacao", COMPRAS:"compras", ROTAS:"rotas", MOTORISTA:"motorista" };
const ORDER_STATUS = { ESPERA:"em_espera", PREP:"em_preparacao", A_FATURAR:"a_faturar", FALTAS:"aguarda_reposicao", EXPEDIDA:"expedida", EM_ROTA:"em_rota", ENTREGUE:"entregue", PARCIAL:"parcial_entregue", N_ENTREGUE:"nao_entregue" };

// ===== Seed & Migrations =====
const SEED_VERSION = 12;
function seedIfNeeded(){
  const ver = load("__seed_version__");
  if (!ver){
    const users = [
      { id: uid(), username:"admin", password:"1234", name:"Admin", role:ROLES.ADMIN, active:true },
      { id: uid(), username:"gestor", password:"1234", name:"Gestor", role:ROLES.GESTOR, active:true },
      { id: uid(), username:"cliente", password:"1234", name:"Cliente Demo", role:ROLES.CLIENTE, active:true, nif:"", email:"", telefone:"" },
      { id: uid(), username:"armazem", password:"1234", name:"Armazém", role:ROLES.ARMAZEM, active:true },
      { id: uid(), username:"faturacao", password:"1234", name:"Faturação", role:ROLES.FATURACAO, active:true },
      { id: uid(), username:"compras", password:"1234", name:"Compras", role:ROLES.COMPRAS, active:true },
      { id: uid(), username:"rotas",   password:"1234", name:"Rotas", role:ROLES.ROTAS, active:true },
      { id: uid(), username:"motorista", password:"1234", name:"Motorista", role:ROLES.MOTORISTA, active:true },
    ];
    save("users", users);
    const client = users.find(u=>u.role===ROLES.CLIENTE);
    const contracts = [ { id: uid(), clientId: client.id, nome:"Contrato A", inicio:todayISO(), fim:todayISO(), compromisso:"", cabimento:"", regime:"" } ];
    const locations = [ { id: uid(), contractId: contracts[0].id, nome:"Cantina Central", morada:"Rua A, 100" } ];
    const products = [
      { id: uid(), contractId: contracts[0].id, nome:"Arroz", unidade:"kg", preco:1.2 },
      { id: uid(), contractId: contracts[0].id, nome:"Massa", unidade:"kg", preco:1.1 },
      { id: uid(), contractId: contracts[0].id, nome:"Leite", unidade:"lt", preco:0.7 }
    ];
    // Seed a few orders in different states, including A_FATURAR and EXPEDIDA
    const orders = [
      { id: uid(), clientId: client.id, contractId: contracts[0].id, locationId: locations[0].id, date: todayISO(), status: ORDER_STATUS.ESPERA, clientName: client.name, items:[
        { productId: products[0].id, productName:"Arroz", unidade:"kg", preco:1.2, qty:10, preparedQty:0 },
        { productId: products[1].id, productName:"Massa", unidade:"kg", preco:1.1, qty:5, preparedQty:0 },
      ], history: []},
      { id: uid(), clientId: client.id, contractId: contracts[0].id, locationId: locations[0].id, date: todayISO(), status: ORDER_STATUS.PREP, clientName: client.name, items:[
        { productId: products[2].id, productName:"Leite", unidade:"lt", preco:0.7, qty:20, preparedQty:5 },
      ], history: []},
      // Ready to invoice
      { id: uid(), clientId: client.id, contractId: contracts[0].id, locationId: locations[0].id, date: todayISO(), status: ORDER_STATUS.A_FATURAR, clientName: client.name, items:[
        { productId: products[0].id, productName:"Arroz", unidade:"kg", preco:1.2, qty:3, preparedQty:3 },
      ], history: []},
      // Already invoiced and marked EXPEDIDA to allow Rotas demo
      { id: uid(), clientId: client.id, contractId: contracts[0].id, locationId: locations[0].id, date: todayISO(), status: ORDER_STATUS.EXPEDIDA, clientName: client.name, items:[
        { productId: products[1].id, productName:"Massa", unidade:"kg", preco:1.1, qty:8, preparedQty:8 },
      ], history: [], invoice: { number:"FT-2025-0001", date: todayISO(), total: 8*1.1 } },
    ];
    save("contracts", contracts); save("locations", locations); save("products", products); save("orders", orders);
    save("stock", {}); save("shortages", []); save("routes", []);
    save("inv_seq", 2); // since FT-2025-0001 is used
    // Seed a route for the EXPEDIDA order
    const motorista = users.find(u=>u.role===ROLES.MOTORISTA);
    const exp = orders.filter(o=>o.status===ORDER_STATUS.EXPEDIDA);
    if (motorista && exp.length){
      const stops = exp.map(o=>{
        const loc = locations.find(l=>l.id===o.locationId);
        return { orderId:o.id, clientName:o.clientName, address: loc?.morada||loc?.nome||"", status:"pendente", delivered:false, deliveredAt:null, notes:"", pod:null };
      });
      const routes = load("routes")||[];
      routes.push({ id: uid(), date: todayISO(), driver: motorista.name, driverUserId: motorista.id, vehicle: "Furgão 1", status:"planeada", stops });
      save("routes", routes);
    }
    save("__seed_version__", SEED_VERSION);
  }else if (ver < SEED_VERSION){
    // Simple migration: ensure new role exists in demo users and new status is recognized
    const users = load("users")||[];
    if(!users.find(u=>u.role===ROLES.FATURACAO)){
      users.push({ id: uid(), username:"faturacao", password:"1234", name:"Faturação", role:ROLES.FATURACAO, active:true });
      save("users", users);
    }
    if(load("inv_seq")==null) save("inv_seq",1);
    save("__seed_version__", SEED_VERSION);
  }
}

// ===== Auth & Header =====
function currentUser(){ return load("currentUser"); }
function setCurrentUser(u){ save("currentUser", u); }
function logout(){ localStorage.removeItem("currentUser"); location.href="login.html"; }
function initHeader(){ const u=currentUser(); document.getElementById("currentUser")?.append(u?`${u.name} (${u.role})`:"(desconhecido)"); document.getElementById("btnLogout")?.addEventListener("click", logout); }

// ===== Common helpers =====
function between(dateISO, fromISO, toISO){
  if (!fromISO && !toISO) return true;
  const d = new Date(dateISO+"T00:00:00").getTime();
  if (fromISO && d < new Date(fromISO+"T00:00:00").getTime()) return false;
  if (toISO && d > new Date(toISO+"T00:00:00").getTime()) return false;
  return true;
}
function getLocationsByContract(contractId){ return (load("locations")||[]).filter(l=>l.contractId===contractId); }
function getProductsByContract(contractId){ return (load("products")||[]).filter(p=>p.contractId===contractId); }
function getOrderContract(o){ const c=(load("contracts")||[]).find(x=>x.id===o.contractId); return c?.nome||"-"; }
function getOrderLocation(o){ const l=(load("locations")||[]).find(x=>x.id===o.locationId); return l?.nome||"-"; }

// ===== Invoice helpers =====
function nextInvoiceNumber(){
  const seq = load("inv_seq")||1;
  const year = new Date().getFullYear();
  const s = `FT-${year}-${String(seq).padStart(4,"0")}`;
  save("inv_seq", seq+1);
  return s;
}
function computeInvoiceForOrder(o){
  const items = o.items.map(it=>{
    const qty = (it.preparedQty>0 ? it.preparedQty : it.qty);
    const price = parseFloat(it.preco||0) || 0;
    const line = qty*price;
    return { productName: it.productName, unidade: it.unidade, qty, preco: price, total: line };
  });
  const total = items.reduce((s, i)=>s+i.total, 0);
  return { items, total };
}
function printHTML(title, html){
  const tpl = `<!doctype html><html><head><meta charset='utf-8'><title>${title}</title><style>
    body{{font-family:Arial,sans-serif;padding:20px}} h1{{font-size:18px}} table{{width:100%;border-collapse:collapse}} th,td{{border:1px solid #888;padding:6px;text-align:left}} .muted{{color:#666}}
  </style></head><body>${html}<script>window.print()</script></body></html>`;
  const blob=new Blob([tpl],{type:"text/html"}); const url=URL.createObjectURL(blob); const w=window.open(url,"_blank"); if(!w){ alert("Permita popups para imprimir."); } else { setTimeout(()=>URL.revokeObjectURL(url), 10000); }
}
function printInvoice(orderId){
  const orders=load("orders")||[]; const o=orders.find(x=>x.id===orderId); if(!o) return;
  const loc=(load("locations")||[]).find(l=>l.id===o.locationId);
  const c=(load("contracts")||[]).find(k=>k.id===o.contractId);
  const inv = o.invoice;
  const rows = inv.items.map(it=>`<tr><td>${it.productName}</td><td>${it.unidade}</td><td>${it.qty}</td><td>${it.preco.toFixed(2)}€</td><td>${it.total.toFixed(2)}€</td></tr>`).join("");
  const html = `<h1>Fatura ${inv.number}</h1>
      <div class="muted">Data: ${fmtDate(inv.date)} • Cliente: ${o.clientName}</div>
      <div class="muted">Contrato: ${(c?.nome||"-")} • Local: ${(loc?.nome||"-")} — ${loc?.morada||""}</div>
      <table style="margin-top:10px"><thead><tr><th>Item</th><th>Unid.</th><th>Qtd</th><th>Preço</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
      <h3>Total: ${inv.total.toFixed(2)}€</h3>`;
  printHTML(`Fatura ${inv.number}`, html);
}

// ===== Login =====
function initLogin(){
  document.querySelector("[data-reset-demo]")?.addEventListener("click", ()=>{ localStorage.clear(); alert("Dados locais limpos."); location.reload(); });
  const demos = { admin:["admin","1234"], gestor:["gestor","1234"], cliente:["cliente","1234"], armazem:["armazem","1234"], faturacao:["faturacao","1234"], compras:["compras","1234"], rotas:["rotas","1234"], motorista:["motorista","1234"] };
  document.querySelectorAll("[data-demo]").forEach(btn=>btn.addEventListener("click",()=>{
    const who = btn.getAttribute("data-demo"); const [u,p]=demos[who]; document.getElementById("lgUser").value=u; document.getElementById("lgPass").value=p;
  }));
  document.getElementById("loginForm")?.addEventListener("submit",(e)=>{
    e.preventDefault();
    const u = document.getElementById("lgUser").value.trim(); const p = document.getElementById("lgPass").value;
    const users = (load("users")||[]).filter(x=>x.active!==false); // only active accounts
    const me = users.find(x=>x.username===u && x.password===p);
    if(!me){ alert("Credenciais inválidas"); return; }
    setCurrentUser(me);
    if (me.role===ROLES.ADMIN) location.href="admin.html";
    else if (me.role===ROLES.GESTOR) location.href="gestor.html";
    else if (me.role===ROLES.CLIENTE) location.href="dashboard.html";
    else if (me.role===ROLES.ARMAZEM) location.href="warehouse.html";
    else if (me.role===ROLES.FATURACAO) location.href="faturacao.html";
    else if (me.role===ROLES.COMPRAS) location.href="compras.html";
    else if (me.role===ROLES.ROTAS) location.href="rotas.html";
    else if (me.role===ROLES.MOTORISTA) location.href="motorista.html";
  });
}

// ===== Dashboard (Cliente) =====
function initDashboard(){
  const u = currentUser(); if(!u || u.role!==ROLES.CLIENTE) return;
  const orders = (load("orders")||[]).filter(o=>o.clientId===u.id);
  const tbody = document.getElementById("dbOrders");
  const search = document.getElementById("dbSearch"); const filter = document.getElementById("dbFilter");
  function render(){
    const term = (search.value||"").toLowerCase();
    const status = filter.value;
    const list = orders.filter(o=> (status==="todos"||o.status===status) && (`${getOrderContract(o)} ${getOrderLocation(o)} ${o.clientName}`.toLowerCase().includes(term)));
    tbody.innerHTML = list.map((o,i)=>`<tr><td>#${String(i+1).padStart(3,"0")}</td><td>${getOrderContract(o)}</td><td>${getOrderLocation(o)}</td><td>${fmtDate(o.date)}</td><td><span class="badge">${o.status}</span></td></tr>`).join("");
  }
  search.addEventListener("input", render); filter.addEventListener("change", render); render();

  const coContrato = document.getElementById("coContrato"); const coLocal = document.getElementById("coLocal"); const coProd = document.getElementById("coProd");
  const coQty = document.getElementById("coQty"); const coItems = document.getElementById("coItems"); const coSum = document.getElementById("coSum"); const coDate = document.getElementById("coDate");
  const contracts = (load("contracts")||[]).filter(c=>c.clientId===u.id);
  coContrato.innerHTML = `<option value="">— contrato —</option>` + contracts.map(c=>`<option value="${c.id}">${c.nome}</option>`).join("");
  coContrato.addEventListener("change", ()=>{
    const locs = getLocationsByContract(coContrato.value);
    const prods = getProductsByContract(coContrato.value);
    coLocal.innerHTML = `<option value="">— local —</option>` + locs.map(l=>`<option value="${l.id}">${l.nome}</option>`).join("");
    coProd.innerHTML = `<option value="">— produto —</option>` + prods.map(p=>`<option value="${p.id}" data-preco="${p.preco}" data-un="${p.unidade}">${p.nome} (${p.unidade})</option>`).join("");
  });
  const basket=[];
  document.getElementById("coAdd").addEventListener("click",(e)=>{
    e.preventDefault();
    const opt = coProd.options[coProd.selectedIndex]; if(!opt?.value) return;
    const it = { productId:opt.value, productName:opt.textContent, unidade:opt.getAttribute("data-un")||"un", preco:parseFloat(opt.getAttribute("data-preco")||"0")||0, qty:parseFloat(coQty.value||"0")||0, preparedQty:0 };
    if(!it.qty) return; basket.push(it); renderBasket(); coProd.value=""; coQty.value="";
  });
  function renderBasket(){
    coItems.innerHTML = basket.map((it,i)=>`<tr><td>${it.productName}</td><td>${it.unidade}</td><td>${it.preco.toFixed(2)}€</td><td>${it.qty}</td><td style="text-align:right"><button class="btn-ghost" data-rm="${i}">Remover</button></td></tr>`).join("");
    coItems.querySelectorAll("[data-rm]").forEach(btn=>btn.addEventListener("click",()=>{ basket.splice(+btn.getAttribute("data-rm"),1); renderBasket(); }));
    coSum.textContent = (basket.reduce((s,it)=>s+it.qty*it.preco,0)).toFixed(2)+"€";
  }
  document.getElementById("clientOrderForm").addEventListener("submit",(e)=>{
    e.preventDefault();
    if(!coContrato.value || !coLocal.value || !basket.length){ alert("Preencha contrato, local e itens."); return; }
    const orders = load("orders")||[];
    orders.push({ id:uid(), clientId:u.id, contractId:coContrato.value, locationId:coLocal.value, date: coDate.value||todayISO(), status: ORDER_STATUS.ESPERA, clientName:u.name, items: JSON.parse(JSON.stringify(basket)), history: [] });
    save("orders", orders); toast("Encomenda criada!"); location.reload();
  });
}

// ===== Gestor =====
function initGestor(){
  const u=currentUser(); if(!u || u.role!==ROLES.GESTOR) return;
  const tabBtns=document.querySelectorAll("[data-tab]"); const sections=document.querySelectorAll("[data-section]");
  tabBtns.forEach(b=>b.addEventListener("click",()=>{ const t=b.getAttribute("data-tab"); sections.forEach(s=>s.style.display=(s.getAttribute("data-section")===t)?"block":"none"); tabBtns.forEach(x=>x.classList.remove("active")); b.classList.add("active"); }));
  tabBtns[0]?.click();

  const search = document.getElementById("gstSearch"); const filter=document.getElementById("gstStatusFilter"); const tbody=document.getElementById("gstPipelineTbody");
  const kTotal=document.getElementById("kpiTotal"); const kPrep=document.getElementById("kpiPrep"); const kExp=document.getElementById("kpiExp");
  function renderPipeline(){
    const all = load("orders")||[];
    const term=(search.value||"").toLowerCase(); const status=filter.value;
    const list = all.filter(o=> (status==="todos"||o.status===status) && (`${o.clientName} ${getOrderContract(o)} ${getOrderLocation(o)}`.toLowerCase().includes(term)));
    kTotal.textContent = `Total: ${all.length}`; kPrep.textContent = `Em prep: ${all.filter(o=>o.status===ORDER_STATUS.PREP).length}`; kExp.textContent = `Expedidas: ${all.filter(o=>o.status===ORDER_STATUS.EXPEDIDA).length}`;
    tbody.innerHTML = list.map((o,i)=>{
      const actions = [
        o.status===ORDER_STATUS.ESPERA ? `<button class="btn-secondary" data-move="${o.id}" data-to="${ORDER_STATUS.PREP}">Enviar p/ preparação</button>` : "",
        o.status===ORDER_STATUS.PREP ? `<button class="btn-secondary" data-move="${o.id}" data-to="${ORDER_STATUS.A_FATURAR}">Enviar p/ faturação</button>` : "",
        o.status===ORDER_STATUS.FALTAS ? `<span class="badge">aguarda compras</span>` : "",
        o.status===ORDER_STATUS.A_FATURAR ? `<span class="badge">a faturar</span>` : "",
        o.status===ORDER_STATUS.EXPEDIDA ? `<span class="badge">pronta p/ Rotas</span>` : "",
      ].join(" ");
      return `<tr><td>#${String(i+1).padStart(3,"0")}</td><td>${o.clientName}</td><td>${getOrderContract(o)}</td><td>${getOrderLocation(o)}</td><td>${fmtDate(o.date)}</td><td><span class="badge">${o.status}</span></td><td style="text-align:right">${actions}</td></tr>`;
    }).join("");
    tbody.querySelectorAll("[data-move]").forEach(btn=>btn.addEventListener("click",()=>{ const orders=load("orders")||[]; const o=orders.find(x=>x.id===btn.getAttribute("data-move")); if(o){ o.status=btn.getAttribute("data-to"); save("orders", orders); renderPipeline(); } }));
  }
  search.addEventListener("input", renderPipeline); filter.addEventListener("change", renderPipeline); renderPipeline();
}

// ===== ADMIN =====
function ordersInRange(from,to){ return (load("orders")||[]).filter(o=> between(o.date, from, to)); }
function routesInRange(from,to){ return (load("routes")||[]).filter(r=> between(r.date, from, to)); }
function computeKPIs(from,to){
  const orders = ordersInRange(from,to);
  const statuses = ["em_espera","em_preparacao","a_faturar","aguarda_reposicao","expedida","em_rota","entregue","parcial_entregue","nao_entregue"];
  const byStatus = Object.fromEntries(statuses.map(s=>[s, orders.filter(o=>o.status===s).length]));
  const delivered = byStatus["entregue"]||0;
  const shortages = (load("shortages")||[]).length;
  const routes = routesInRange(from,to);
  const completedRoutes = routes.filter(r=>r.status==="concluida").length;
  const byClient = {}; orders.forEach(o=>{ byClient[o.clientName]=(byClient[o.clientName]||0)+1; });
  return { total: orders.length, byStatus, delivered, inPrep: byStatus["em_preparacao"]||0, toInvoice: byStatus["a_faturar"]||0, expedidas: byStatus["expedida"]||0, emRota: byStatus["em_rota"]||0, shortages, routes: routes.length, completedRoutes, topClients: Object.entries(byClient).sort((a,b)=>b[1]-a[1]).slice(0,10) };
}
function initAdmin(){
  const u=currentUser(); if(!u || u.role!==ROLES.ADMIN) return;
  const tabs=document.querySelectorAll("[data-tab]"); const sections=document.querySelectorAll("[data-section]");
  tabs.forEach(b=>b.addEventListener("click",()=>{ const t=b.getAttribute("data-tab"); sections.forEach(s=>s.style.display=(s.getAttribute("data-section")===t)?"block":"none"); tabs.forEach(x=>x.classList.remove("active")); b.classList.add("active"); }));
  tabs[0]?.click();

  // Dashboard
  const from=document.getElementById("adFrom"); const to=document.getElementById("adTo"); const apply=document.getElementById("adApply");
  const elOrders=document.getElementById("adKpiOrders"); const elDelivered=document.getElementById("adKpiDelivered"); const elInPrep=document.getElementById("adKpiInPrep");
  const elToInvoice=document.getElementById("adKpiToInvoice"); const elExp=document.getElementById("adKpiExp"); const elInRoute=document.getElementById("adKpiInRoute"); const elShortages=document.getElementById("adKpiShortages"); const elRoutes=document.getElementById("adKpiRoutes"); const elCRoutes=document.getElementById("adKpiCompletedRoutes");
  const tbByStatus=document.getElementById("adOrdersByStatus"); const tbTopClients=document.getElementById("adTopClients");
  function renderKPIs(){
    const k=computeKPIs(from.value, to.value);
    elOrders.textContent = `Encomendas: ${k.total}`; elDelivered.textContent = `Entregues: ${k.delivered}`; elInPrep.textContent = `Em prep: ${k.inPrep}`; elToInvoice.textContent = `A faturar: ${k.toInvoice}`; elExp.textContent = `Expedidas: ${k.expedidas}`; elInRoute.textContent = `Em rota: ${k.emRota}`; elShortages.textContent = `Faltas: ${k.shortages}`; elRoutes.textContent = `Rotas: ${k.routes}`; elCRoutes.textContent = `Rotas concl.: ${k.completedRoutes}`;
    tbByStatus.innerHTML = Object.entries(k.byStatus).map(([s,n])=>`<tr><td>${s}</td><td>${n}</td></tr>`).join("");
    tbTopClients.innerHTML = k.topClients.map(([c,n])=>`<tr><td>${c}</td><td>${n}</td></tr>`).join("") || "<tr><td colspan='2' class='muted'>Sem dados.</td></tr>";
  }
  apply.addEventListener("click", renderKPIs); renderKPIs();
  document.getElementById("adPrintKPI").addEventListener("click", ()=>{
    const k=computeKPIs(from.value,to.value);
    const html = `<h1>KPIs Globais</h1>
      <div>Período: <strong>${from.value||"-"}</strong> a <strong>${to.value||"-"}</strong></div>
      <h3>Resumo</h3>
      <ul>
        <li>Encomendas: ${k.total}</li>
        <li>Entregues: ${k.delivered}</li>
        <li>Em preparação: ${k.inPrep}</li>
        <li>A faturar: ${k.toInvoice}</li>
        <li>Expedidas: ${k.expedidas}</li>
        <li>Em rota: ${k.emRota}</li>
        <li>Faltas em aberto: ${k.shortages}</li>
        <li>Rotas criadas: ${k.routes} (Concluídas: ${k.completedRoutes})</li>
      </ul>
      <h3>Encomendas por Estado</h3>
      <table><thead><tr><th>Estado</th><th>#</th></tr></thead><tbody>${Object.entries(k.byStatus).map(([s,n])=>`<tr><td>${s}</td><td>${n}</td></tr>`).join("")}</tbody></table>
      <h3>Top Clientes</h3>
      <table><thead><tr><th>Cliente</th><th>#</th></tr></thead><tbody>${k.topClients.map(([c,n])=>`<tr><td>${c}</td><td>${n}</td></tr>`).join("")}</tbody></table>`;
    printHTML("KPIs", html);
  });

  // Operações
  const adSearch=document.getElementById("adSearch"); const adStatusFilter=document.getElementById("adStatusFilter"); const adPipeline=document.getElementById("adPipeline");
  function renderOps(){
    const term=(adSearch.value||"").toLowerCase(); const st=adStatusFilter.value; const all=load("orders")||[];
    const list=all.filter(o=> (st==="todos"||o.status===st) && (`${o.clientName} ${getOrderContract(o)} ${getOrderLocation(o)}`.toLowerCase().includes(term)) );
    adPipeline.innerHTML = list.map((o,i)=>{
      const actions = [
        o.status===ORDER_STATUS.ESPERA ? `<button class="btn-secondary" data-move="${o.id}" data-to="${ORDER_STATUS.PREP}">p/ preparação</button>` : "",
        o.status===ORDER_STATUS.PREP ? `<button class="btn-secondary" data-move="${o.id}" data-to="${ORDER_STATUS.A_FATURAR}">p/ faturação</button>` : "",
        o.status===ORDER_STATUS.FALTAS ? `<span class="badge">aguarda compras</span>` : "",
      ].join(" ");
      return `<tr><td>#${String(i+1).padStart(3,"0")}</td><td>${o.clientName}</td><td>${getOrderContract(o)}</td><td>${getOrderLocation(o)}</td><td>${fmtDate(o.date)}</td><td><span class="badge">${o.status}</span></td><td style="text-align:right">${actions}</td></tr>`;
    }).join("");
    adPipeline.querySelectorAll("[data-move]").forEach(btn=>btn.addEventListener("click",()=>{ const orders=load("orders")||[]; const o=orders.find(x=>x.id===btn.getAttribute("data-move")); if(o){ o.status=btn.getAttribute("data-to"); save("orders", orders); renderOps(); } }));
  }
  adSearch.addEventListener("input", renderOps); adStatusFilter.addEventListener("change", renderOps); renderOps();

  // Users (unchanged except new role appears)
  const adUsersList=document.getElementById("adUsersList"); const adUserSearch=document.getElementById("adUserSearch");
  const form=document.getElementById("adUserForm");
  const auId=document.getElementById("auId"), auName=document.getElementById("auName"), auUsername=document.getElementById("auUsername"), auPassword=document.getElementById("auPassword"), auActive=document.getElementById("auActive"), auRole=document.getElementById("auRole"), auEmail=document.getElementById("auEmail"), auTelefone=document.getElementById("auTelefone"), auNif=document.getElementById("auNif");
  function renderUsers(){
    const list=(load("users")||[]); const term=(adUserSearch.value||"").toLowerCase();
    const show=list.filter(u=> `${u.name} ${u.username} ${u.role}`.toLowerCase().includes(term));
    adUsersList.innerHTML = show.map(u=>`<button class="row" data-uid="${u.id}"><div><strong>${u.name}</strong> <small class="muted">(${u.role}) ${u.active===false?"• inativo":""}</small><br/><small class="muted">${u.username}</small></div></button>`).join("");
    adUsersList.querySelectorAll("[data-uid]").forEach(btn=>btn.addEventListener("click",()=> selectUser(btn.getAttribute("data-uid")) ));
  }
  function selectUser(id){
    const u=(load("users")||[]).find(x=>x.id===id); if(!u) return;
    auId.value=u.id; auName.value=u.name||""; auUsername.value=u.username||""; auPassword.value=u.password||""; auActive.value = (u.active!==false) ? "true" : "false"; auRole.value=u.role; auEmail.value=u.email||""; auTelefone.value=u.telefone||""; auNif.value=u.nif||"";
  }
  document.getElementById("adNewUser").addEventListener("click", ()=>{ form.reset(); auId.value=""; auActive.value="true"; });
  document.getElementById("adSaveUser").addEventListener("click",(e)=>{
    e.preventDefault();
    const users=load("users")||[];
    if(auId.value){
      const u=users.find(x=>x.id===auId.value); if(!u) return;
      u.name=auName.value; u.username=auUsername.value; u.password=auPassword.value; u.active=(auActive.value==="true"); u.role=auRole.value; u.email=auEmail.value; u.telefone=auTelefone.value; u.nif=auNif.value;
    }else{
      if(users.some(x=>x.username===auUsername.value)){ alert("Username já existe."); return; }
      users.push({ id:uid(), name:auName.value, username:auUsername.value, password:auPassword.value||"1234", active:(auActive.value==="true"), role:auRole.value, email:auEmail.value||"", telefone:auTelefone.value||"", nif:auNif.value||"" });
    }
    save("users", users); toast("Utilizador guardado"); renderUsers();
  });
  document.getElementById("adDeleteUser").addEventListener("click",(e)=>{
    e.preventDefault(); if(!auId.value) return;
    const users=(load("users")||[]).filter(u=>u.id!==auId.value); save("users", users); toast("Utilizador removido"); form.reset(); renderUsers();
  });
  adUserSearch.addEventListener("input", renderUsers); renderUsers();

  // Reports remain as in v1.1
  const rpFrom=document.getElementById("rpFrom"); const rpTo=document.getElementById("rpTo");
  document.getElementById("rpOrders").addEventListener("click", ()=>{
    const list=ordersInRange(rpFrom.value,rpTo.value);
    const html = `<h1>Relatório de Encomendas</h1><div>Período: ${rpFrom.value||"-"} a ${rpTo.value||"-"}</div>
      <table><thead><tr><th>Cliente</th><th>Contrato</th><th>Local</th><th>Data</th><th>Estado</th><th># Itens</th></tr></thead>
      <tbody>${list.map(o=>`<tr><td>${o.clientName}</td><td>${getOrderContract(o)}</td><td>${getOrderLocation(o)}</td><td>${fmtDate(o.date)}</td><td>${o.status}</td><td>${o.items.length}</td></tr>`).join("")}</tbody></table>`;
    printHTML("Relatório de Encomendas", html);
  });
  document.getElementById("rpShortages").addEventListener("click", ()=>{
    const list=load("shortages")||[];
    const html = `<h1>Relatório de Faltas</h1>
      <table><thead><tr><th>Produto</th><th>Unid.</th><th>Qtd</th><th>Encomenda</th><th>Cliente</th><th>Data</th></tr></thead>
      <tbody>${list.map(s=>`<tr><td>${s.productName}</td><td>${s.unidade}</td><td>${s.missingQty}</td><td>${s.orderId.slice(0,6)}</td><td>${s.clientName}</td><td>${new Date(s.createdAt).toLocaleDateString()}</td></tr>`).join("")}</tbody></table>`;
    printHTML("Relatório de Faltas", html);
  });
  document.getElementById("rpRoutes").addEventListener("click", ()=>{
    const list=routesInRange(rpFrom.value,rpTo.value);
    const html = `<h1>Relatório de Rotas</h1>
      <table><thead><tr><th>Data</th><th>Viatura</th><th>Motorista</th><th>Status</th><th># Paragens</th></tr></thead>
      <tbody>${list.map(r=>`<tr><td>${fmtDate(r.date)}</td><td>${r.vehicle}</td><td>${r.driver}</td><td>${r.status}</td><td>${r.stops.length}</td></tr>`).join("")}</tbody></table>`;
    printHTML("Relatório de Rotas", html);
  });
  document.getElementById("rpExportCSV").addEventListener("click", ()=>{
    const list=ordersInRange(rpFrom.value,rpTo.value);
    const csv="cliente,contrato,local,data,estado,itens\n" + list.map(o=>[o.clientName, getOrderContract(o), getOrderLocation(o), fmtDate(o.date), o.status, o.items.length].join(",")).join("\n");
    const blob = new Blob([csv], {type:"text/csv"}); const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download="encomendas.csv"; a.click(); URL.revokeObjectURL(url);
  });

  // Settings
  document.getElementById("stReset").addEventListener("click", ()=>{ if(confirm("Isto vai limpar todos os dados e recriar a demo. Continuar?")){ localStorage.clear(); seedIfNeeded(); toast("Dados recriados."); location.reload(); } });
}

// ===== Warehouse =====
function initWarehouse(){
  const u=currentUser(); if(!u || u.role!==ROLES.ARMAZEM) return;
  const listWrap=document.getElementById("whList"); const search=document.getElementById("whSearch"); const filter=document.getElementById("whFilter");
  const btnReload=document.getElementById("whReload"); const btnBulkFull=document.getElementById("whBulkFull"); const btnBulkClose=document.getElementById("whBulkClose");
  const selected = new Set();
  function itemRow(o){
    const rows = o.items.map(it=>`
      <tr>
        <td>${it.productName}</td>
        <td>${it.qty}</td>
        <td>
          <div class="flex">
            <button class="btn-secondary" data-dec data-oid="${o.id}" data-pid="${it.productId}">−</button>
            <input type="number" step="0.01" min="0" value="${it.preparedQty||0}" data-qty data-oid="${o.id}" data-pid="${it.productId}" style="width:110px" />
            <button class="btn-secondary" data-inc data-oid="${o.id}" data-pid="${it.productId}">+</button>
            <button class="btn-ghost" data-fill data-oid="${o.id}" data-pid="${it.productId}">100%</button>
          </div>
        </td>
      </tr>`).join("");
    const prog = Math.round(100 * (o.items.reduce((s,it)=> s+(it.preparedQty||0),0) / o.items.reduce((s,it)=> s+it.qty,0)));
    return `<div class="card">
      <label class="row">
        <div><input type="checkbox" data-sel="${o.id}" ${selected.has(o.id)?"checked":""}/> <strong>${o.clientName}</strong> — ${getOrderLocation(o)} • <small>${fmtDate(o.date)}</small></div>
        <div><span class="badge">${o.status}</span> • ${prog}%</div>
      </label>
      <div class="hr"></div>
      <table class="table"><thead><tr><th>Item</th><th>Pedido</th><th>Preparado</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="flex" style="justify-content:flex-end;margin-top:8px">
        <button class="btn-secondary btn-big" data-full="${o.id}">Preparar 100%</button>
        <button class="btn btn-big" data-close="${o.id}">Fechar preparação</button>
      </div>
    </div>`;
  }
  function render(){
    const term=(search.value||"").toLowerCase(); const st=filter.value;
    const all=(load("orders")||[]).filter(o=>[ORDER_STATUS.PREP, ORDER_STATUS.FALTAS].includes(o.status));
    const list=all.filter(o=> (st==="todos"||o.status===st) && (`${o.clientName} ${getOrderLocation(o)}`.toLowerCase().includes(term)) );
    listWrap.innerHTML = ""; const chunk = 5; let i=0;
    function renderChunk(){ const frag = document.createElement("div"); for(let c=0;c<chunk && i<list.length;c++,i++){ frag.insertAdjacentHTML("beforeend", itemRow(list[i])); } listWrap.appendChild(frag); if(i<list.length) requestIdleCallback(renderChunk); else wire(); }
    renderChunk();
  }
  function wire(){
    listWrap.querySelectorAll("[data-sel]").forEach(chk=>chk.addEventListener("change",()=>{ if(chk.checked) selected.add(chk.getAttribute("data-sel")); else selected.delete(chk.getAttribute("data-sel")); }));
    listWrap.querySelectorAll("[data-qty]").forEach(inp=>inp.addEventListener("change",()=>{
      const orders=load("orders")||[]; const o=orders.find(x=>x.id===inp.getAttribute("data-oid")); const it=o.items.find(i=>i.productId===inp.getAttribute("data-pid")); it.preparedQty = parseFloat(inp.value||"0")||0; save("orders", orders);
    }));
    listWrap.querySelectorAll("[data-inc]").forEach(btn=>btn.addEventListener("click",()=>{ const oid=btn.getAttribute("data-oid"); const pid=btn.getAttribute("data-pid"); const orders=load("orders")||[]; const o=orders.find(x=>x.id===oid); const it=o.items.find(i=>i.productId===pid); it.preparedQty = (it.preparedQty||0)+1; save("orders", orders); render(); }));
    listWrap.querySelectorAll("[data-dec]").forEach(btn=>btn.addEventListener("click",()=>{ const oid=btn.getAttribute("data-oid"); const pid=btn.getAttribute("data-pid"); const orders=load("orders")||[]; const o=orders.find(x=>x.id===oid); const it=o.items.find(i=>i.productId===pid); it.preparedQty = Math.max(0,(it.preparedQty||0)-1); save("orders", orders); render(); }));
    listWrap.querySelectorAll("[data-fill]").forEach(btn=>btn.addEventListener("click",()=>{ const oid=btn.getAttribute("data-oid"); const pid=btn.getAttribute("data-pid"); const orders=load("orders")||[]; const o=orders.find(x=>x.id===oid); const it=o.items.find(i=>i.productId===pid); it.preparedQty = it.qty; save("orders", orders); render(); }));
    listWrap.querySelectorAll("[data-full]").forEach(btn=>btn.addEventListener("click",()=>{ const orders=load("orders")||[]; const o=orders.find(x=>x.id===btn.getAttribute("data-full")); o.items.forEach(it=>it.preparedQty=it.qty); save("orders", orders); render(); }));
    listWrap.querySelectorAll("[data-close]").forEach(btn=>btn.addEventListener("click",()=>closePreparation([btn.getAttribute("data-close")])));
  }
  function closePreparation(orderIds){
    const orders=load("orders")||[]; const shortages=load("shortages")||[]; let any=false;
    for (const id of orderIds){
      const o=orders.find(x=>x.id===id); if(!o) continue; let missing=false;
      for (const it of o.items){ const miss=(it.qty-(it.preparedQty||0)); if(miss>0){ missing=true; shortages.push({ id:uid(), productId:it.productId, productName:it.productName, unidade:it.unidade, missingQty:miss, orderId:o.id, clientName:o.clientName, createdAt:new Date().toISOString() }); } }
      o.status = missing ? ORDER_STATUS.FALTAS : ORDER_STATUS.A_FATURAR; any=true;
    }
    save("orders", orders); save("shortages", shortages); if(any) toast("Preparação fechada"); render(); renderShortages();
  }
  document.getElementById("whReload").addEventListener("click", render); search.addEventListener("input", render); filter.addEventListener("change", render);
  document.getElementById("whBulkFull").addEventListener("click", ()=>{ if(!selected.size) return; const orders=load("orders")||[]; orders.filter(o=>selected.has(o.id)).forEach(o=>o.items.forEach(it=>it.preparedQty=it.qty)); save("orders", orders); render(); });
  document.getElementById("whBulkClose").addEventListener("click", ()=>{ if(!selected.size) return; closePreparation(Array.from(selected)); selected.clear(); });
  const shWrap=document.getElementById("whShortages");
  function renderShortages(){ const list=load("shortages")||[]; if(!list.length){ shWrap.innerHTML="<small class='muted'>Sem faltas.</small>"; return; } const rows=list.map(s=>`<tr><td>${s.productName}</td><td>${s.unidade}</td><td>${s.missingQty}</td><td class="muted">#${s.orderId.slice(0,5)}</td></tr>`).join(""); shWrap.innerHTML = `<table class="table"><thead><tr><th>Produto</th><th>Unid.</th><th>Qtd</th><th>Encomenda</th></tr></thead><tbody>${rows}</tbody></table>`; }
  document.getElementById("whExportCSV").addEventListener("click", ()=>{ const list=load("shortages")||[]; const csv="produto,unidade,quantidade,orderId,cliente,createdAt\n" + list.map(s=>[s.productName,s.unidade,s.missingQty,s.orderId,s.clientName,s.createdAt].join(",")).join("\n"); const blob=new Blob([csv],{type:"text/csv"}); const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download="faltas.csv"; a.click(); URL.revokeObjectURL(url); });
  render(); renderShortages();
}

// ===== Compras =====
function initCompras(){
  const u=currentUser(); if(!u || u.role!==ROLES.COMPRAS) return;
  const cpAgg=document.getElementById("cpAgg"); const cpProd=document.getElementById("cpProd"); const cpQty=document.getElementById("cpQty"); const cpEntrada=document.getElementById("cpEntrada"); const cpPreview=document.getElementById("cpPreview");
  function aggFaltas(){
    const list=load("shortages")||[]; const map=new Map();
    for(const s of list){ const key=s.productId; const val=map.get(key)||{ productId:s.productId, productName:s.productName, unidade:s.unidade, qty:0 }; val.qty+=s.missingQty; map.set(key,val); }
    return Array.from(map.values());
  }
  function render(){
    const rows = aggFaltas().map(a=>`<tr><td>${a.productName}</td><td>${a.unidade}</td><td>${a.qty}</td></tr>`).join("");
    cpAgg.innerHTML = rows || "<tr><td colspan='3' class='muted'>Sem faltas.</td></tr>";
    const products = load("products")||[]; cpProd.innerHTML = `<option value=''>— produto —</option>` + products.map(p=>`<option value='${p.id}'>${p.nome} (${p.unidade})</option>`).join("");
  }
  document.getElementById("cpRefresh").addEventListener("click", render);
  cpProd.addEventListener("change", ()=>{ previewUnlock(); });
  cpQty.addEventListener("input", ()=>{ previewUnlock(); });
  function previewUnlock(){
    const productId = cpProd.value; const qty=parseFloat(cpQty.value||"0")||0;
    const shortages = (load("shortages")||[]).filter(s=>s.productId===productId);
    let can=0; let leftover=qty;
    for(const s of shortages){ const take=Math.min(s.missingQty, leftover); leftover-=take; can += take; if(leftover<=0) break; }
    cpPreview.textContent = productId ? `Esta entrada pode cobrir cerca de ${can} unidades em falta.` : "";
  }
  cpEntrada.addEventListener("submit",(e)=>{
    e.preventDefault();
    const productId=cpProd.value; const qty=parseFloat(cpQty.value||"0")||0; if(!productId||!qty) return;
    const stock=load("stock")||{}; stock[productId]=(stock[productId]||0)+qty; save("stock", stock);
    const orders=load("orders")||[]; const shortages=load("shortages")||[];
    for(const o of orders){
      if(o.status!==ORDER_STATUS.FALTAS) continue;
      let canResume=true;
      for(const it of o.items){ const missing = (it.qty - (it.preparedQty||0)); if(missing>0 && (stock[it.productId]||0) < missing){ canResume=false; break; } }
      if(canResume){
        for(const it of o.items){ const missing=(it.qty-(it.preparedQty||0)); if(missing>0){ stock[it.productId]-=missing; it.preparedQty=it.qty; } }
        o.status=ORDER_STATUS.A_FATURAR;
      }
    }
    const still = shortages.filter(s=> (stock[s.productId]||0) < s.missingQty );
    save("orders", orders); save("shortages", still); save("stock", stock); toast("Entrada registada"); render(); cpPreview.textContent="";
  });
  render();
}

// ===== Rotas =====
function startRoute(routeId){
  const routes=load("routes")||[]; const r=routes.find(x=>x.id===routeId); if(!r) return;
  r.status="em_rota"; const orders=load("orders")||[]; r.stops.forEach(s=>{ const o=orders.find(x=>x.id===s.orderId); if(o) o.status=ORDER_STATUS.EM_ROTA; });
  save("routes", routes); save("orders", orders);
}
function createRoute({ date, driver, driverUserId, vehicle, orderIds }){
  const orders=load("orders")||[];
  const stops = orderIds.map(id=>{ const o=orders.find(x=>x.id===id); const loc=(load("locations")||[]).find(l=>l.id===o.locationId); return { orderId:o.id, clientName:o.clientName, address: loc?.morada||loc?.nome||"", delivered:false, deliveredAt:null, status:"pendente", notes:"", pod:null }; });
  const routes=load("routes")||[]; const r={ id:uid(), date, driver, driverUserId:driverUserId||null, vehicle, status:"planeada", stops }; routes.push(r); save("routes", routes); return r;
}
function printManifest(orderIds){
  const orders=(load("orders")||[]).filter(o=>orderIds.includes(o.id));
  const html = `<!doctype html><html><head><meta charset='utf-8'><title>Manifesto</title><style>body{font-family:Arial,sans-serif;padding:20px}h1{font-size:18px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:6px;text-align:left}</style></head><body>
    <h1>Manifesto de Encomendas</h1>
    ${orders.map(o=>`<h3>#${o.id.slice(0,6)} • ${o.clientName} • ${new Date(o.date).toLocaleDateString()}</h3>
      <div>Local: ${(load("locations")||[]).find(l=>l.id===o.locationId)?.nome||"-"}</div>
      <table><thead><tr><th>Item</th><th>Unid.</th><th>Qtd</th></tr></thead><tbody>${o.items.map(it=>`<tr><td>${it.productName}</td><td>${it.unidade}</td><td>${it.qty}</td></tr>`).join("")}</tbody></table>`).join("<hr/>")}
    <script>window.print()</script></body></html>`;
  const blob=new Blob([html],{type:"text/html"}); const url=URL.createObjectURL(blob); const w=window.open(url,"_blank"); if(!w){ alert("Permita popups para imprimir."); } else { setTimeout(()=>URL.revokeObjectURL(url), 10000); }
}
function initRotas(){
  const u=currentUser(); if(!u || u.role!==ROLES.ROTAS) return;
  const fDate=document.getElementById("rDate"); const fVehicle=document.getElementById("rVehicle"); const fDriverUser=document.getElementById("rDriverUser");
  const expedidasWrap=document.getElementById("rtExpedidas"); const listWrap=document.getElementById("rtList"); const btnRefresh=document.getElementById("rtRefresh"); const btnPrint=document.getElementById("rtPrint");
  fDate.value=todayISO();
  function renderExpedidas(){
    const users=load("users")||[]; const drivers=users.filter(x=>x.role===ROLES.MOTORISTA);
    fDriverUser.innerHTML = `<option value=''>— motorista —</option>` + drivers.map(d=>`<option value='${d.id}'>${d.name}</option>`).join("");
    const orders=(load("orders")||[]).filter(o=>o.status===ORDER_STATUS.EXPEDIDA);
    expedidasWrap.innerHTML = orders.map(o=>`<label class="row"><div><input type="checkbox" value="${o.id}" /> <strong>${o.clientName}</strong> • ${getOrderLocation(o)} • ${fmtDate(o.date)}</div><div>${o.items.length} itens</div></label>`).join("") || "<small class='muted'>Sem encomendas expedidas.</small>";
  }
  function selectedOrderIds(){ return Array.from(expedidasWrap.querySelectorAll("input[type=checkbox]:checked")).map(i=>i.value); }
  document.getElementById("rtForm").addEventListener("submit",(e)=>{
    e.preventDefault(); const orderIds=selectedOrderIds(); if(!orderIds.length){ alert("Selecione pelo menos uma encomenda."); return; }
    const users=load("users")||[]; const driverUserId=fDriverUser.value||null; const driverName=users.find(u=>u.id===driverUserId)?.name || "Motorista";
    createRoute({ date:fDate.value||todayISO(), driver:driverName, driverUserId, vehicle:fVehicle.value||"Viatura", orderIds }); toast("Rota criada"); renderExpedidas(); renderRoutes();
  });
  btnPrint.addEventListener("click", ()=>{ const ids=selectedOrderIds(); if(!ids.length){ alert("Selecione encomendas para imprimir."); return; } printManifest(ids); });
  function renderRoutes(){
    const routes=load("routes")||[];
    listWrap.innerHTML = routes.map(r=>`<div class="card"><div class="flex" style="justify-content:space-between"><div>${fmtDate(r.date)} • ${r.vehicle} • Motorista: ${r.driver}</div><div><span class="badge">${r.status}</span> ${r.status==="planeada"?`<button class="btn-secondary" data-start="${r.id}">Iniciar</button>`:""}</div></div><div class="muted">${r.stops.length} paragens</div></div>`).join("");
    listWrap.querySelectorAll("[data-start]").forEach(btn=>btn.addEventListener("click",()=>{ startRoute(btn.getAttribute("data-start")); renderRoutes(); }));
  }
  btnRefresh.addEventListener("click", ()=>{ renderExpedidas(); renderRoutes(); });
  renderExpedidas(); renderRoutes();
}

// ===== Motorista =====
function getDriverRoutesForDate(driverUserId, dateISO){ return (load("routes")||[]).filter(r=>r.driverUserId===driverUserId && r.date===dateISO); }
function setStopOutcome(routeId, orderId, outcome, notes, pod){
  const routes=load("routes")||[]; const orders=load("orders")||[];
  const r=routes.find(x=>x.id===routeId); if(!r) return; const s=r.stops.find(z=>z.orderId===orderId); if(!s) return;
  s.status=outcome; s.notes=notes||""; s.pod = pod || s.pod || null;
  if(outcome==="entregue"){ s.delivered=true; s.deliveredAt=new Date().toISOString(); }
  const o=orders.find(k=>k.id===orderId);
  if(o){ if(outcome==="entregue") o.status=ORDER_STATUS.ENTREGUE; else if(outcome==="parcial") o.status=ORDER_STATUS.PARCIAL; else if(outcome==="nao_entregue") o.status=ORDER_STATUS.N_ENTREGUE; }
  const terminal = new Set(["entregue","parcial","nao_entregue"]); if(r.stops.every(x=>terminal.has(x.status))) r.status="concluida";
  save("routes", routes); save("orders", orders);
}
function initMotorista(){
  const u=currentUser(); if(!u || u.role!==ROLES.MOTORISTA) return;
  const list=document.getElementById("mtRoutes"); const details=document.getElementById("mtRouteDetails"); const stopsEl=document.getElementById("mtStops"); const pane=document.getElementById("mtPane");
  const paneTitle=document.getElementById("mtPaneTitle"); const paneBody=document.getElementById("mtPaneBody"); const btnClose=document.getElementById("mtPaneClose"); const btnRefresh=document.getElementById("mtRefresh");
  let currentRouteId=null; let currentOrderId=null;
  function renderRoutes(){
    const routes=getDriverRoutesForDate(u.id, todayISO());
    list.innerHTML = routes.map(r=>`<div class="card"><div class="flex" style="justify-content:space-between"><div><strong>${fmtDate(r.date)}</strong> • ${r.vehicle}</div><div><span class="badge">${r.status}</span> ${r.status==="planeada" ? `<button class="btn-secondary" data-start="${r.id}">Iniciar</button>` : ""}</div></div><small class="muted">Motorista: ${r.driver}</small></div>`).join("") || "<small class='muted'>Sem rotas hoje.</small>";
    list.querySelectorAll("[data-start]").forEach(btn=>btn.addEventListener("click",()=>{ startRoute(btn.getAttribute("data-start")); renderRoutes(); if(currentRouteId===btn.getAttribute("data-start")) renderStops(); }));
    if(!currentRouteId && routes.length){ currentRouteId=routes[0].id; renderStops(); }
  }
  function renderStops(){
    const routes=load("routes")||[]; const r=routes.find(x=>x.id===currentRouteId); if(!r){ stopsEl.innerHTML="<small class='muted'>Sem rota.</small>"; return; }
    details.innerHTML = `<div class="flex" style="justify-content:space-between"><div><strong>Rota</strong>: ${fmtDate(r.date)} • ${r.vehicle}</div><div><span class="badge">${r.status}</span></div></div>`;
    const tag = s => s.status==="entregue" ? "✅ entregue" : (s.status==="parcial" ? "⚠️ parcial" : (s.status==="nao_entregue" ? "⛔ não entregue" : "—"));
    stopsEl.innerHTML = r.stops.map(s=>`<div class="card"><div class="flex" style="justify-content:space-between"><div>#${s.orderId.slice(0,5)} — ${s.clientName} — ${s.address}</div><div>${tag(s)} ${r.status==="em_rota" && !["entregue","parcial","nao_entregue"].includes(s.status) ? `<button class="btn" data-open="${s.orderId}">Abrir</button>` : ""}</div></div></div>`).join("");
    stopsEl.querySelectorAll("[data-open]").forEach(btn=>btn.addEventListener("click",()=>openStop(btn.getAttribute("data-open"))));
  }
  function openStop(orderId){
    currentOrderId=orderId;
    const orders=load("orders")||[]; const o=orders.find(x=>x.id===orderId);
    paneTitle.textContent = `Encomenda #${orderId.slice(0,5)}`;
    const items=(o?.items||[]).map(it=>`<tr><td>${it.productName}</td><td>${it.qty} ${it.unidade}</td></tr>`).join("");
    paneBody.innerHTML = `<div class="card">
      <div class="muted">Cliente: ${o?.clientName||"-"} • Local: ${o ? ((load("locations")||[]).find(l=>l.id===o.locationId)?.nome || "—") : "—"}</div>
      <table class="table" style="margin-top:6px"><thead><tr><th>Item</th><th>Qtd</th></tr></thead><tbody>${items}</tbody></table>
      <div class="grid" style="margin-top:8px"><div class="field span-12"><label>Notas (opcional)</label><textarea id="mtNotes" rows="3" placeholder="Observações da entrega"></textarea></div></div>
      <div class="flex" style="justify-content:space-between;margin-top:8px">
        <button class="btn" id="mtDeliver">Entregue</button>
        <button class="btn-secondary" id="mtPartial">Parcial</button>
        <button class="btn-danger" id="mtFail">Não entregue</button>
      </div>
      <div class="hr"></div>
      <div class="flex" style="justify-content:space-between;align-items:center">
        <small class="muted">POD: recolher assinatura do recetor (opcional).</small>
        <button class="btn-secondary" id="openSig">Assinatura</button>
      </div>
      </div>`;
    pane.style.display="flex";
    document.getElementById("mtDeliver").onclick=()=>finish("entregue");
    document.getElementById("mtPartial").onclick=()=>finish("parcial");
    document.getElementById("mtFail").onclick=()=>finish("nao_entregue");
    document.getElementById("openSig").onclick=()=>openSignature();
  }
  function openSignature(){
    const modal=document.getElementById("sigModal"); const canvas=document.getElementById("sigCanvas"); const ctx=canvas.getContext("2d"); ctx.lineWidth=2; ctx.lineCap="round";
    let drawing=false, last=null;
    function pos(e){ const r=canvas.getBoundingClientRect(); const x=(e.touches?e.touches[0].clientX:e.clientX)-r.left; const y=(e.touches?e.touches[0].clientY:e.clientY)-r.top; return {x,y}; }
    function down(e){ drawing=true; last=pos(e); }
    function move(e){ if(!drawing) return; const p=pos(e); ctx.beginPath(); ctx.moveTo(last.x,last.y); ctx.lineTo(p.x,p.y); ctx.stroke(); last=p; }
    function up(){ drawing=false; }
    canvas.onmousedown=down; canvas.onmousemove=move; window.onmouseup=up;
    canvas.ontouchstart=(e)=>{down(e);}; canvas.ontouchmove=(e)=>{move(e);}; canvas.ontouchend=up;
    document.getElementById("sigClear").onclick=()=>{ ctx.clearRect(0,0,canvas.width,canvas.height); };
    document.getElementById("sigSave").onclick=()=>{ const name=(document.getElementById("sigName").value||""); const pod={ name, image: canvas.toDataURL("image/png"), ts: new Date().toISOString() }; window.__currentPod = pod; document.getElementById("sigModal").style.display="none"; toast("Assinatura guardada"); };
    modal.style.display="flex";
  }
  function finish(outcome){
    const notes=(document.getElementById("mtNotes").value||""); setStopOutcome(currentRouteId, currentOrderId, outcome, notes, window.__currentPod||null); document.getElementById("mtPane").style.display="none"; renderStops(); toast("Registado");
  }
  document.getElementById("mtPaneClose").addEventListener("click", ()=>{ document.getElementById("mtPane").style.display="none"; });
  btnRefresh.addEventListener("click", ()=>{ renderRoutes(); });
  renderRoutes();
}

// ===== Faturação =====
function initFaturacao(){
  const u=currentUser(); if(!u || u.role!==ROLES.FATURACAO) return;
  const list=document.getElementById("ftList"); const search=document.getElementById("ftSearch"); const refresh=document.getElementById("ftRefresh");
  const tbInvoices=document.getElementById("ftInvoices");
  function render(){
    const term=(search.value||"").toLowerCase();
    const orders=(load("orders")||[]).filter(o=>o.status===ORDER_STATUS.A_FATURAR);
    const show=orders.filter(o=>`${o.clientName} ${getOrderContract(o)} ${getOrderLocation(o)}`.toLowerCase().includes(term));
    list.innerHTML = show.map(o=>{
      const loc=(load("locations")||[]).find(l=>l.id===o.locationId);
      const c=(load("contracts")||[]).find(k=>k.id===o.contractId);
      const sums = computeInvoiceForOrder(o);
      const rows = o.items.map(it=>`<tr><td>${it.productName}</td><td>${it.unidade}</td><td>${(it.preparedQty>0?it.preparedQty:it.qty)}</td><td>${(it.preco||0).toFixed(2)}€</td><td>${(((it.preparedQty>0?it.preparedQty:it.qty))* (it.preco||0)).toFixed(2)}€</td></tr>`).join("");
      return `<div class="card">
        <div class="flex" style="justify-content:space-between;align-items:center">
          <div><strong>#${o.id.slice(0,6)}</strong> • ${o.clientName} • ${fmtDate(o.date)}<br/><small class="muted">Contrato: ${c?.nome||"-"} • Local: ${loc?.nome||"-"} — ${loc?.morada||""}</small></div>
          <div><span class="badge">a faturar</span></div>
        </div>
        <div class="hr"></div>
        <table class="table"><thead><tr><th>Item</th><th>Unid.</th><th>Qtd</th><th>Preço</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="flex" style="justify-content:flex-end;margin-top:6px"><strong>Total: ${sums.total.toFixed(2)}€</strong></div>
        <div class="flex" style="justify-content:flex-end;gap:8px;margin-top:6px">
          <button class="btn" data-invoice="${o.id}">Emitir Fatura</button>
        </div>
      </div>`;
    }).join("") || "<small class='muted'>Sem encomendas a faturar.</small>";
    wire();
    renderInvoicesTable();
  }
  function wire(){
    list.querySelectorAll("[data-invoice]").forEach(btn=>btn.addEventListener("click",()=>{
      const id=btn.getAttribute("data-invoice");
      const orders=load("orders")||[]; const o=orders.find(x=>x.id===id); if(!o) return;
      const invNum = nextInvoiceNumber();
      const invData = computeInvoiceForOrder(o);
      o.invoice = { number: invNum, date: todayISO(), items: invData.items, total: invData.total };
      o.status = ORDER_STATUS.EXPEDIDA; // now available for Rotas
      save("orders", orders); toast(`Fatura ${invNum} emitida`); render();
    }));
  }
  function renderInvoicesTable(){
    const orders=(load("orders")||[]).filter(o=>o.invoice);
    tbInvoices.innerHTML = orders.map(o=>{
      const c=(load("contracts")||[]).find(k=>k.id===o.contractId); const loc=(load("locations")||[]).find(l=>l.id===o.locationId);
      return `<tr><td>${o.invoice.number}</td><td>${fmtDate(o.invoice.date)}</td><td>${o.clientName}</td><td>${c?.nome||"-"}</td><td>${loc?.nome||"-"}</td><td>${(o.invoice.total||0).toFixed(2)}€</td><td style="text-align:right"><button class="btn-secondary" data-print="${o.id}">Imprimir</button></td></tr>`;
    }).join("") || "<tr><td colspan='7' class='muted'>Sem faturas emitidas.</td></tr>";
    tbInvoices.querySelectorAll("[data-print]").forEach(btn=>btn.addEventListener("click",()=> printInvoice(btn.getAttribute("data-print")) ));
  }
  search.addEventListener("input", render); refresh.addEventListener("click", render);
  render();
}

// ===== Boot =====
document.addEventListener("DOMContentLoaded", ()=>{
  seedIfNeeded();
  const page=document.body.getAttribute("data-page");
  if(page!=="login") initHeader();
  if(page==="login") initLogin();
  if(page==="dashboard") initDashboard();
  if(page==="gestor") initGestor();
  if(page==="warehouse") initWarehouse();
  if(page==="compras") initCompras();
  if(page==="faturacao") initFaturacao();
  if(page==="rotas") initRotas();
  if(page==="motorista") initMotorista();
  if(page==="admin") initAdmin();
});
